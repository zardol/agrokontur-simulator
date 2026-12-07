"""Учебный эксперимент с двумя спектральными каналами. Запуск: python train.py"""
import csv
import json
from pathlib import Path

import numpy as np
import torch
from sklearn.linear_model import LinearRegression
from sklearn.metrics import accuracy_score, mean_absolute_error, confusion_matrix
from sklearn.tree import DecisionTreeClassifier
from torch import nn


SEED = 37
PLOTS, TRAIN_PLOTS, DAYS, WINDOW = 40, 30, 28, 6
ASSETS = Path(__file__).resolve().parents[1] / "assets" / "model"


def numbers(values):
    return [round(float(v), 5) for v in values]


def synthetic_fields():
    """Случайный почвенный фон, освещение и независимый латентный стресс."""
    rng = np.random.default_rng(SEED)
    rows = []
    for plot in range(1, PLOTS + 1):
        floor = rng.uniform(.035, .29)
        pulse = rng.uniform(.18, .89)
        peak = rng.uniform(6, 27)
        width = rng.uniform(3.5, 7.8)
        soil_bias = rng.normal(0, .012)
        for day in range(1, DAYS + 1):
            stress = np.clip(floor + pulse * np.exp(-.5 * ((day-peak)/width)**2), 0, 1)
            light = rng.uniform(.83, 1.04)
            red = light * (.082 + .15 * stress + soil_bias) + rng.normal(0, .009)
            nir = light * (.51 - .237 * stress + soil_bias) + rng.normal(0, .015)
            red, nir = numbers((red, nir))
            ndvi = round((nir-red)/(nir+red), 5)
            rows.append(dict(plot=f"P{plot:02d}", day=day, red=red, nir=nir,
                             ndvi=ndvi, stress=bool(stress >= .54),
                             split="train" if plot <= TRAIN_PLOTS else "test"))
    return rows


class ForecastNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv = nn.Conv1d(2, 8, 3, padding=1)
        self.lstm = nn.LSTM(8, 12, batch_first=True)
        self.output = nn.Linear(12, 1)

    def forward(self, x):
        features = torch.tanh(self.conv(x.transpose(1, 2))).transpose(1, 2)
        sequence, _ = self.lstm(features)
        return self.output(sequence[:, -1]).squeeze(1)


def mamdani(ndvi):
    """Два плечевых терма на входе и на выходе. Центр тяжести, 101 узел."""
    low = np.clip((.51-ndvi)/.12, 0, 1)
    grid = np.linspace(0, 1, 101)
    high_priority = np.clip((grid-.30)/.48, 0, 1)
    low_priority = np.clip((.70-grid)/.48, 0, 1)
    result = np.maximum(np.minimum(low[:, None], high_priority),
                        np.minimum(1-low[:, None], low_priority))
    return np.sum(result * grid, axis=1) / np.sum(result, axis=1)


def corrected_forecast(predictions, actual, noise):
    """EKF остаточного смещения. На каждом шаге прогноз сохраняется до коррекции."""
    bias, covariance = 0., .002
    group = []
    for raw_forecast, observation in zip(predictions, actual):
        # Нелинейная динамика ограничивает перенос остатка с предыдущего дня.
        derivative = .80 * (1-np.tanh(bias/.13)**2)
        bias = .80*.13*np.tanh(bias/.13)
        covariance = derivative**2 * covariance + noise*.16
        group.append(raw_forecast + bias)
        gain = covariance / (covariance + noise)
        bias += gain*(observation - raw_forecast - bias)
        covariance *= 1-gain
    return np.asarray(group)


def main():
    torch.set_num_threads(2)
    torch.manual_seed(SEED)
    torch.use_deterministic_algorithms(True)
    ASSETS.mkdir(parents=True, exist_ok=True)
    rows = synthetic_fields()
    with (ASSETS/"samples.csv").open("w",encoding="utf-8",newline="") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    channels = np.array([[r["red"],r["nir"]] for r in rows]).reshape(PLOTS,DAYS,2)
    ndvi = np.array([r["ndvi"] for r in rows]).reshape(PLOTS,DAYS)
    labels = np.array([r["stress"] for r in rows])
    windows, target = [], []
    for p in range(PLOTS):
        for t in range(WINDOW,DAYS):
            windows.append(channels[p,t-WINDOW:t])
            target.append(ndvi[p,t])
    windows, target = np.array(windows), np.array(target)
    cut = TRAIN_PLOTS*(DAYS-WINDOW)
    mean, std = windows[:cut].mean((0,1)), windows[:cut].std((0,1))
    normalized = (windows-mean)/std
    tensor = torch.tensor(normalized,dtype=torch.float32)
    y = torch.tensor(target,dtype=torch.float32)
    linear = LinearRegression().fit(windows[:cut].reshape(cut,-1),target[:cut])
    linear_pred = linear.predict(windows[cut:].reshape(len(windows)-cut,-1))
    cnn = ForecastNet()
    optimizer = torch.optim.Adam(cnn.parameters(),lr=.007)
    losses = []
    for epoch in range(90):
        for indices in torch.randperm(cut).split(64):
            optimizer.zero_grad()
            loss = nn.functional.mse_loss(cnn(tensor[indices]),y[indices])
            loss.backward()
            optimizer.step()
        if epoch in (0,9,29,59,89):
            with torch.no_grad():
                losses.append({"epoch":epoch+1,"trainMSE":round(float(nn.functional.mse_loss(cnn(tensor[:cut]),y[:cut])),7)})
    with torch.no_grad():
        raw = cnn(tensor).numpy()
    noise = max(float(np.var(raw[:cut]-target[:cut])),.0001)
    per_plot = DAYS-WINDOW
    test_actual = target[cut:]
    hybrid = np.concatenate([corrected_forecast(raw[start:start+per_plot],target[start:start+per_plot],noise)
                             for start in range(cut,len(target),per_plot)])
    gradients = np.diff(ndvi,axis=1,prepend=ndvi[:,:1]).ravel()
    X = np.column_stack((ndvi.ravel(),channels.reshape(-1,2),gradients))
    count = TRAIN_PLOTS*DAYS
    tree = DecisionTreeClassifier(max_depth=4,min_samples_leaf=12,random_state=SEED).fit(X[:count],labels[:count])
    predicted = tree.predict(X[count:])
    fuzzy = mamdani(X[count:,0])>=.5
    test_size = len(target)-cut
    def metric(name, id, task, method, score, measure, unit, detail):
        return dict(name=name,id=id,task=task,method=method,metric=measure,
                    value=round(float(score),4),unit=unit,detail=detail)
    models=[
        metric("Линейная регрессия","linear","Прогноз NDVI на следующий день","12 значений Red и NIR за 6 дней",
               mean_absolute_error(test_actual,linear_pred),"MAE","NDVI",
               f"Обучена на {cut} окнах. Ошибка рассчитана на {test_size} окнах других делянок."),
        metric("Дерево решений","tree","Классификация учебного стресса","Red, NIR, NDVI и суточное изменение NDVI",
               100*accuracy_score(labels[count:],predicted),"Точность","%",
               "Доля верных классов из 280 отложенных наблюдений. Максимальная глубина дерева — 4."),
        metric("Нечёткая логика Мамдани","fuzzy","Оценка признаков стресса","Два правила и центр тяжести",
               100*accuracy_score(labels[count:],fuzzy),"Точность","%",
               "Заданные вручную функции принадлежности оценены на тех же 280 наблюдениях. Обучения у правил нет."),
        metric("CNN–LSTM","cnn","Прогноз NDVI на следующий день","Временная свёртка и рекуррентная сеть",
               mean_absolute_error(test_actual,raw[cut:]),"MAE","NDVI",
               f"Окно — 6 дней, 90 эпох, {test_size} тестовых прогнозов. Ошибка выражена в единицах индекса."),
        metric("CNN–LSTM + EKF","hybrid","Прогноз NDVI с поправкой остатка","Расширенный фильтр Калмана",
               mean_absolute_error(test_actual,hybrid),"MAE","NDVI",
               "Фильтр использует известные ошибки прошлых дней. Факт текущего дня поступает после прогноза.")
    ]
    forecast=[]
    for i in range(per_plot):
        forecast.append(dict(plot=f"P{TRAIN_PLOTS+1:02d}",day=WINDOW+i+1,
                      **dict(zip(("actual","linear","cnn","hybrid","observed"),numbers((test_actual[i],linear_pred[i],raw[cut+i],hybrid[i],ndvi[TRAIN_PLOTS,WINDOW+i-1]))))))
    np.savez_compressed(ASSETS/"forecast-weights.npz",mean=mean,std=std,
                        **{key:value.detach().numpy() for key,value in cnn.state_dict().items()})
    sorted_test=sorted(rows[count:],key=lambda r:r["ndvi"])
    data={"dataset":{"name":"Посевы · спектральный ряд","seed":SEED,"plots":PLOTS,"days":DAYS,
                     "trainPlots":TRAIN_PLOTS,"testPlots":PLOTS-TRAIN_PLOTS,"rows":len(rows),
                     "description":"Синтетические наблюдения. Один ряд на делянку, одна запись в сутки. Класс задаётся скрытой интенсивностью стресса до внесения шума в спектральные каналы."},
          "samples":rows,"models":models,"forecast":forecast,"examples":[sorted_test[n] for n in (24,135,251)],
          "training":{"forecastTrain":cut,"forecastTest":test_size,"window":WINDOW,"epochs":90,"loss":losses,
                      "confusionTree":confusion_matrix(labels[count:],predicted).tolist(),
                      "confusionFuzzy":confusion_matrix(labels[count:],fuzzy).tolist(),
                      "maePersistence":round(float(mean_absolute_error(test_actual,ndvi[TRAIN_PLOTS:,WINDOW-1:-1].ravel())),5)}}
    # Детектор обучается отдельным сценарием. При повторном запуске данные объединяются.
    detector_file=ASSETS/"detector.json"
    if detector_file.exists():
        data["detection"]=json.loads(detector_file.read_text(encoding="utf-8"))
    processing_file=ASSETS/"preprocessing.json"
    if processing_file.exists():
        data["preprocessing"]=json.loads(processing_file.read_text(encoding="utf-8"))
    (ASSETS/"data.js").write_text("window.AgroData = "+json.dumps(data,ensure_ascii=False,separators=(",",":"))+";\n",encoding="utf-8")
    print(json.dumps({m["id"]:m["value"] for m in models}))
    print(json.dumps(forecast[0]))


if __name__ == "__main__":
    main()
