"""Учебный пример «кадр с камеры → медианный фильтр → нормализация».

Запуск: python prepare.py
Зависимости: numpy и opencv-python-headless. Файлы сохраняются рядом со скриптом.
Кадр и эталон синтетические. Проценты шума характеризуют эту модель датчика.
"""
import json
from pathlib import Path

import cv2
import numpy as np


WIDTH, HEIGHT = 480, 300
BLACK, WHITE = 16, 231       # учебная калибровка датчика по чёрной и белой мишеням
SEED = 730
DEST = Path(__file__).resolve().parent


def reference_field(rng):
    """Эталонный вид сверху: полосы посева, технологическая дорожка и метка."""
    y, x = np.mgrid[:HEIGHT, :WIDTH].astype(np.float32)
    u = 0.89*x + 0.46*y + 1.8*np.sin(y/83)
    v = -0.46*x + 0.89*y
    ridge = (1 + np.cos(2*np.pi*u/17))/2
    canopy = np.clip((ridge-0.23)/0.65, 0, 1)
    texture = cv2.resize(rng.normal(size=(44, 60)).astype(np.float32),
                         (WIDTH, HEIGHT), interpolation=cv2.INTER_CUBIC)
    fine = cv2.GaussianBlur(rng.normal(size=(HEIGHT,WIDTH)).astype(np.float32), (3,3), 0)
    track = np.exp(-((v-40)/10)**4)
    canopy *= 1 - track
    ground = np.array([139, 128, 79], dtype=np.float32)
    foliage = np.array([67, 109, 60], dtype=np.float32)
    light = 8.8*texture + 4.7*fine + 4*np.sin(u/38) + 5*np.sin(v/83)
    rgb = ground + (foliage-ground)*canopy[:,:,None] + light[:,:,None]
    field = np.ascontiguousarray(np.uint8(np.clip(rgb,0,255))[..., ::-1])
    # Низкая контрастная разметка закреплена на учебном участке.
    marker = ((295, 112), (43, 43), -27)
    corners = np.rint(cv2.boxPoints(marker)).astype(np.int32)
    cv2.fillConvexPoly(field, corners + np.array([2,3],dtype=np.int32), (65,72,59), lineType=cv2.LINE_AA)
    cv2.fillConvexPoly(field, corners, (213,229,238), lineType=cv2.LINE_AA)
    inset = np.rint(cv2.boxPoints(((295,112),(32,32),-27))).astype(np.int32)
    cv2.fillConvexPoly(field, inset, (70,103,183), lineType=cv2.LINE_AA)
    cv2.circle(field, (295,112), 6, (222,234,240), -1, cv2.LINE_AA)
    return field


def normalize(sensor_frame):
    # Одна шкала яркости для исходного кадра, эталона и обработанного результата.
    levels = np.arange(256, dtype=np.float32)
    lut = np.rint(np.clip((levels-BLACK)*255/(WHITE-BLACK), 0, 255)).astype(np.uint8)
    return cv2.LUT(sensor_frame, lut)


def mae(image, reference):
    return float(np.mean(cv2.absdiff(image, reference)))  # все пиксели и три канала


def write_png(name, frame):
    ok, encoded = cv2.imencode(".png", frame, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    if not ok:
        raise OSError(f"Не удалось создать {name}")
    (DEST/name).write_bytes(encoded.tobytes())


def main():
    rng = np.random.default_rng(SEED)
    scene = reference_field(rng)
    sensor = np.rint(BLACK + scene.astype(np.float32)*(WHITE-BLACK)/255).astype(np.uint8)
    raw = sensor.copy()
    impulses = rng.random((HEIGHT, WIDTH))
    raw[impulses < 0.035] = 0
    raw[impulses > 0.965] = 255
    clean = normalize(cv2.medianBlur(raw, 3))
    target = normalize(sensor)
    raw_mae = mae(normalize(raw), target)
    clean_mae = mae(clean, target)
    assert 0 <= clean_mae < raw_mae
    write_png("raw.png",raw)
    write_png("clean.png",clean)
    data = dict(width=WIDTH, height=HEIGHT, noisyMAE=round(raw_mae,3),
                cleanMAE=round(clean_mae,3), pixels=WIDTH*HEIGHT,
                corruptedPixels=int(np.count_nonzero((impulses<0.035)|(impulses>0.965))),
                maeUnits="уровня яркости на канал (шкала 0–255)",
                description="Учебный кадр посевных борозд и полевой метки. Импульсный шум "
                "подавлен медианным фильтром OpenCV 3×3. Яркость нормализована по двум "
                "калибровочным уровням датчика: 16 и 231. MAE до и после обработки "
                "рассчитана относительно чистого эталона в общей шкале 0–255.")
    (DEST/"prep.js").write_text("window.PrepExample = Object.freeze(" +
        json.dumps(data, ensure_ascii=False,indent=2) + ");\n", encoding="utf-8")
    print(f"{WIDTH}x{HEIGHT}: MAE {raw_mae:.3f} -> {clean_mae:.3f}; damaged={data['corruptedPixels']}")


if __name__ == "__main__":
    main()
