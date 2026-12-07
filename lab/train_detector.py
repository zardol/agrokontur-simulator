"""Обучение YOLOv8n на синтетических калибровочных табличках.
python train_detector.py --weights путь/к/yolov8n.pt --work каталог_эксперимента
Без аргумента --weights Ultralytics загрузит исходные веса при наличии сети.
"""
import argparse
import json
import os
import shutil
from pathlib import Path

import numpy as np
import cv2
from PIL import Image, ImageDraw
from ultralytics import YOLO


SEED = 48
W, H = 288, 192
ASSETS = Path(__file__).resolve().parents[1] / "assets" / "model"


def make_frame(rng, present):
    # Искусственные ряды растений: почва, шум и дрейф угла рядков.
    y, x = np.mgrid[:H,:W]
    slope = rng.uniform(-.38,.38)
    period = rng.uniform(9,18)
    wave = np.cos((x+slope*y+rng.uniform(0,20))/period * 2*np.pi)
    density = np.clip((wave+.35)*.84,0,1)
    soil = np.array([89,78,47])+rng.normal(0,8,3)
    green = np.array([76,114,53])+rng.normal(0,13,3)
    texture = rng.normal(0,7,(H,W,1))
    field = soil+(green-soil)*density[:,:,None]+texture
    frame = Image.fromarray(np.clip(field,0,255).astype("uint8"))
    rect = None
    if present:
        draw = ImageDraw.Draw(frame)
        size = int(rng.integers(43,64))
        left = int(rng.integers(7,W-size-8))
        top = int(rng.integers(8,H-size-8))
        right,bottom = left+size,top+size
        draw.rectangle((left+2,top+3,right+2,bottom+3),fill=(49,56,40))
        draw.rectangle((left,top,right,bottom),fill=(239,232,200))
        gap = size//9
        midx,midy=left+size//2,top+size//2
        coral = tuple(rng.integers([180,64,33],[235,104,56]).tolist())
        draw.rectangle((left+gap,top+gap,midx,midy),fill=coral)
        draw.rectangle((midx,midy,right-gap,bottom-gap),fill=coral)
        draw.rectangle((midx,top+gap,right-gap,midy-1),fill=(44,59,56))
        draw.rectangle((left+gap,midy,midx-1,bottom-gap),fill=(44,59,56))
        rect = [left,top,size,size]
    return frame,rect


def dataset(work):
    path = work/"marker-data"
    test = []
    for si,(split,count) in enumerate((("train",96),("val",16),("test",24))):
        rng = np.random.default_rng(SEED+si)
        images = path/"images"/split
        labels = path/"labels"/split
        images.mkdir(parents=True,exist_ok=True)
        labels.mkdir(parents=True,exist_ok=True)
        for i in range(count):
            frame,box = make_frame(rng,i%5!=0)
            file = images/f"{split}-{i:03d}.jpg"
            frame.save(file,quality=91)
            line = ""
            if box:
                x,y,w,h=box
                line=f"0 {(x+w/2)/W:.7f} {(y+h/2)/H:.7f} {w/W:.7f} {h/H:.7f}\n"
            (labels/(file.stem+".txt")).write_text(line,encoding="utf-8")
            if split=="test":
                test.append((file,box))
    yaml = path/"marker.yaml"
    yaml.write_text(f"path: '{path.as_posix()}'\ntrain: images/train\nval: images/val\ntest: images/test\nnames:\n  0: field_marker\n",encoding="utf-8")
    return yaml,test


def overlap(a,b):
    x,y,w,h=a
    xx,yy,ww,hh=b
    shared=max(0,min(x+w,xx+ww)-max(x,xx))*max(0,min(y+h,yy+hh)-max(y,yy))
    return shared/max(.001,w*h+ww*hh-shared)


def prepare_camera_frame(filename):
    """Контрольный эксперимент с известным чистым кадром, один seed, два измерения."""
    clean=cv2.imread(str(filename),cv2.IMREAD_COLOR)
    if clean is None:
        raise ValueError(f"Cannot load frame: {filename}")
    rng=np.random.default_rng(67)
    mask=rng.random(clean.shape[:2])
    noisy=clean.copy()
    noisy[mask<.035]=0
    noisy[mask>.965]=255
    filtered=cv2.medianBlur(noisy,3)
    for array, name in ((noisy,"camera-noisy"),(filtered,"camera-filtered")):
        ok,encoded=cv2.imencode(".png",array)
        if not ok:
            raise ValueError("PNG encoding failed")
        (ASSETS/f"{name}.png").write_bytes(encoded.tobytes())
    mae=lambda array: round(float(np.abs(array.astype(float)-clean.astype(float)).mean()),3)
    return dict(frameId=filename.stem,image="assets/model/marker.jpg",
                raw="assets/model/camera-noisy.png",filtered="assets/model/camera-filtered.png",
                width=clean.shape[1],height=clean.shape[0],method="cv2.medianBlur(noisy, 3)",
                noisePixels=int(np.count_nonzero((mask<.035)|(mask>.965))),
                maeRaw=mae(noisy),maeFiltered=mae(filtered),unit="из 255",
                description="К чистому учебному кадру добавлен импульсный шум. Медиана окна 3 × 3 удаляет одиночные чёрные и белые пиксели. MAE измеряет среднее отклонение канала яркости от чистого эталона.")


def summarize(trained, test, training_dir):
    ASSETS.mkdir(parents=True,exist_ok=True)
    archive=[]
    tp=fp=fn=0
    for file,truth in test:
        results=trained.predict(str(file),imgsz=160,conf=.25,device="cpu",verbose=False)[0]
        boxes=[]
        matched=False
        for det in results.boxes:
            x,y,right,bottom=det.xyxy[0].tolist()
            rect = [x,y,right-x,bottom-y]
            boxes.append(dict(label="Калибровочная метка",score=round(float(det.conf.item()),4),
                              **dict(zip(("x","y","w","h"),[round(z,2) for z in rect]))))
            if truth and not matched and overlap(rect,truth)>=.5:
                tp+=1
                matched=True
            else:
                fp+=1
        if truth and not matched:
            fn+=1
        archive.append((file,truth,boxes,matched))
    sample=next((row for row in archive if row[3]),next(row for row in archive if row[1]))
    empty=next((row for row in archive if not row[1] and not row[2]),next(row for row in archive if not row[1]))
    def publish_frame(record,slug):
        file,truth,boxes,_=record
        image_name=f"assets/model/{slug}.jpg"
        output_name=f"assets/model/{slug}-boxes.jpg"
        shutil.copyfile(file,ASSETS/f"{slug}.jpg")
        im=Image.open(file).convert("RGB")
        draw=ImageDraw.Draw(im)
        for obj in boxes:
            x,y,w,h=(obj[k] for k in ("x","y","w","h"))
            draw.rectangle((x,y,x+w,y+h),outline=(255,220,54),width=3)
        im.save(ASSETS/f"{slug}-boxes.jpg",quality=95)
        return dict(image=image_name,overlay=output_name,width=W,height=H,boxes=boxes,
                    groundTruth=truth,frameId=file.stem)
    details=publish_frame(sample,"marker")
    prep=prepare_camera_frame(sample[0])
    (ASSETS/"preprocessing.json").write_text(json.dumps(prep,ensure_ascii=False,indent=2),encoding="utf-8")
    details["negative"]=publish_frame(empty,"empty")
    denom=2*tp+fp+fn
    details.update(name="YOLOv8n",threshold=.25,iou=.5,
                   metric=f"F1 = {2*tp/denom:.3f}",f1=round(2*tp/denom,5),tp=tp,fp=fp,fn=fn,
                   trainFrames=96,validationFrames=16,testFrames=24,
                   description="YOLOv8n дообучена на синтетических кадрах с одной калибровочной табличкой или без неё. Рамки получены отдельным прогоном на кадрах, исключённых из обучения и выбора эпохи.",
                   testPredictions=[dict(frameId=f.stem,groundTruth=truth,boxes=boxes) for f,truth,boxes,_ in archive])
    (ASSETS/"detector.json").write_text(json.dumps(details,ensure_ascii=False,indent=2),encoding="utf-8")
    shutil.copyfile(training_dir/"results.csv",ASSETS/"detector-training.csv")
    shutil.copyfile(training_dir/"weights"/"best.pt",ASSETS/"marker-yolov8n.pt")
    data_js=ASSETS/"data.js"
    if data_js.exists():
        payload=json.loads(data_js.read_text(encoding="utf-8").removeprefix("window.AgroData = ").strip().rstrip(";"))
        payload["detection"]=details
        payload["preprocessing"]=prep
        data_js.write_text("window.AgroData = "+json.dumps(payload,ensure_ascii=False,separators=(",",":"))+";\n",encoding="utf-8")
    print(json.dumps({k:details[k] for k in ("tp","fp","fn","f1","boxes")},ensure_ascii=True))


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--weights",default="yolov8n.pt")
    parser.add_argument("--work",type=Path,default=Path("marker-training"))
    parser.add_argument("--resume-results",type=Path)
    args=parser.parse_args()
    work=args.work.resolve()
    work.mkdir(parents=True,exist_ok=True)
    data,test=dataset(work)
    if args.resume_results:
        result_dir=args.resume_results.resolve()
    else:
        model=YOLO(args.weights)
        model.train(data=str(data),epochs=14,imgsz=160,batch=12,workers=0,device="cpu",seed=SEED,
                    project=str(work),name="fit",exist_ok=True,pretrained=True,patience=14,
                    freeze=6,optimizer="AdamW",lr0=.001,plots=False,amp=False,cache="ram",
                    mosaic=0,flipud=.3,translate=.05,scale=.12,verbose=False)
        result_dir=Path(model.trainer.save_dir)
    summarize(YOLO(str(result_dir/"weights"/"best.pt")),test,result_dir)


if __name__=="__main__":
    main()
