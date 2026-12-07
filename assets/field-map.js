/* Учебная схема сельхозучастка у Кызылорды. Локальные измерения, снимки и
   ориентиры синтетические. Этот автономный модуль рисует только модель. */
(() => {
  "use strict";
  const root = typeof window === "undefined" ? globalThis : window;
  const origin = Object.freeze({lat: 44.85, lon: 65.50});
  const routes = Object.freeze({circle: "Круговая", eight: "Восьмёрка", custom: "Произвольная"});
  const radians = Math.PI / 180;
  const earthRadius = 6371008.8;
  const cosLat = Math.cos(origin.lat * radians);
  const start = {x: 249, y: 316};
  const metres = 0.72;
  const zone = {x: 391, y: 190, radius: 30};
  const tau = Math.PI * 2;
  const hypot = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const interpolate = (a, b, fraction) => a + (b - a) * fraction;
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  function local(lat, lon) {
    return {x: (lon - origin.lon) * radians * earthRadius * cosLat,
            y: (lat - origin.lat) * radians * earthRadius};
  }
  function geo(x, y) {
    return {lat: origin.lat + y / earthRadius / radians,
            lon: origin.lon + x / earthRadius / cosLat / radians};
  }
  const toLocal = p => ({x: (p.x - start.x) * metres, y: (start.y - p.y) * metres});
  const toMap = p => ({x: start.x + p.x / metres, y: start.y - p.y / metres});
  function random(seed) {
    let state = seed >>> 0;
    return () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
  }
  const fieldPoints = [[271, 319],[313, 264],[389, 254],[466, 256],[536, 281],
    [557, 326],[475, 390],[384, 398],[306, 367],[488, 311],[337, 293],[418, 349]]
    .map(([x, y]) => toLocal({x, y}));

  function regularPath(name) {
    const custom = [[249,316],[280,240],[388,218],[512,245],[549,284],
      [341,306],[355,337],[572,317],[569,354],[389,403],[277,386],[249,316]];
    if (name === "custom") return custom.map(([x,y]) => ({x,y}));
    return Array.from({length: 161}, (_, i) => {
      const angle = tau * i / 160;
      if (name === "eight") {
        return {x: start.x + 167 * (1 - Math.cos(angle)), y: start.y - 72 * Math.sin(2 * angle)};
      }
      const radius = 153;
      return {x: start.x + radius * (1 - Math.cos(angle)), y: start.y - radius * Math.sin(angle)};
    });
  }
  function gap(a, b, p) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((p.x-a.x)*dx + (p.y-a.y)*dy) / (dx*dx+dy*dy || 1), 0, 1);
    return Math.hypot(a.x + t*dx - p.x, a.y + t*dy - p.y);
  }
  const margin = zone.radius + 5;
  const passable = (a,b) => gap(a,b,zone) >= margin - 0.000001;
  function detour(a, b) {
    // Кандидаты обхода учебной зоны образуют замкнутый граф.
    // Из видимых входов и выходов выбирается кратчайшая дуга графа.
    const ring = Array.from({length: 24}, (_, i) => ({
      x: zone.x + (margin+4)*Math.cos(i*tau/24), y: zone.y + (margin+4)*Math.sin(i*tau/24)
    }));
    let best = [], bestLength = Infinity;
    for (let i=0; i<ring.length; i++) {
      if (!passable(a,ring[i])) continue;
      for (const direction of [-1,1]) {
        const chain = [ring[i]];
        let length = hypot(a,ring[i]);
        for (let n=0; n<ring.length; n++) {
          const node = chain[chain.length-1];
          if (passable(node,b) && length + hypot(node,b) < bestLength) {
            bestLength = length + hypot(node,b);
            best = chain.slice();
          }
          const next = ring[(i+(n+1)*direction+ring.length*2)%ring.length];
          length += hypot(node,next);
          chain.push(next);
        }
      }
    }
    if (!best.length) throw new Error("Для учебной зоны не найден допустимый обход.");
    return best;
  }
  function plan(name) {
    const raw = regularPath(name), path = [raw[0]];
    let diversions = 0;
    for (let i=1; i<raw.length; i++) {
      const previous = path[path.length-1];
      if (!passable(previous,raw[i])) {
        while (i < raw.length-1 && hypot(raw[i],zone) < margin + 0.01) i++;
        path.push(...detour(previous,raw[i]));
        diversions++;
      }
      path.push(raw[i]);
    }
    const pathLocal = path.map(toLocal), lengths = [0];
    for (let i=1; i<pathLocal.length; i++) lengths.push(lengths[i-1]+hypot(pathLocal[i-1],pathLocal[i]));
    return {raw, path, pathLocal, lengths, total: lengths[lengths.length-1], diversions};
  }
  function along(plan, distance) {
    let lo=0, hi=plan.lengths.length-1;
    while (hi-lo>1) {
      const mid = (lo+hi)>>1;
      if (plan.lengths[mid] < distance) lo=mid;
      else hi=mid;
    }
    const a=plan.pathLocal[lo], b=plan.pathLocal[hi];
    const t=clamp((distance-plan.lengths[lo])/(plan.lengths[hi]-plan.lengths[lo] || 1),0,1);
    return {x:interpolate(a.x,b.x,t), y:interpolate(a.y,b.y,t)};
  }
  function simulate(name) {
    const path=plan(name), rand=random(20261207), dt=0.25, nominalSpeed=4;
    const noise=() => rand()+rand()+rand()-1.5;
    const totalTime=path.total/nominalSpeed+5;
    const count=Math.ceil(totalTime/dt);
    const samples=[], landmarks=new Map();
    const pt={x:0,y:0}, vel={x:0,y:0}, integral={x:0,y:0}, estimate={x:0,y:0};
    let prior={x:0,y:0}, previousError={x:0,y:0}, distance=0, observations=0, heading=0;
    for (let i=0; i<=count; i++) {
      const time=i*dt;
      const target=along(path,Math.min(path.total,time*nominalSpeed));
      const e={x:target.x-pt.x,y:target.y-pt.y};
      if (i>0) {
        // PID работает с координатами учебной точки. Его выход — скорость на карте.
        for (const axis of ["x","y"]) {
          integral[axis]=clamp(integral[axis]+e[axis]*dt,-8,8);
          const referenceVelocity=(target[axis]-prior[axis])/dt;
          const feedback=0.80*e[axis]+0.08*integral[axis]+0.10*(e[axis]-previousError[axis])/dt;
          const wanted=clamp(referenceVelocity+feedback,-5.2,5.2);
          vel[axis] += (wanted-vel[axis])*0.48;
          pt[axis] += vel[axis]*dt;
          // Одометрия с небольшим систематическим смещением и шумом.
          estimate[axis]+=vel[axis]*dt*1.008 + noise()*0.09;
        }
        distance+=Math.hypot(vel.x,vel.y)*dt;
        if (Math.hypot(vel.x,vel.y)>0.18) heading=(Math.atan2(vel.x,vel.y)/radians+360)%360;
      }
      // Дальномер модели возвращает относительный вектор к условному ориентиру.
      // При повторном наблюдении сначала уточняется положение точки, затем карта.
      if (i%4===0) {
        const obs=fieldPoints.map((p,id)=>({id, p, r:hypot(p,pt)})).filter(v=>v.r<48)
          .map(v=>({id:v.id, dx:v.p.x-pt.x+noise()*0.48, dy:v.p.y-pt.y+noise()*0.48}));
        const known=obs.filter(o=>landmarks.has(o.id));
        if (known.length) {
          let residualX=0, residualY=0;
          for (const o of known) {
            const lm=landmarks.get(o.id);
            residualX+=lm.x-o.dx-estimate.x;
            residualY+=lm.y-o.dy-estimate.y;
          }
          estimate.x+=0.4*residualX/known.length; estimate.y+=0.4*residualY/known.length;
        }
        for (const o of obs) {
          const measured={x:estimate.x+o.dx,y:estimate.y+o.dy};
          const lm=landmarks.get(o.id);
          if (lm) {
            lm.n++;
            lm.x+=(measured.x-lm.x)/lm.n;
            lm.y+=(measured.y-lm.y)/lm.n;
          } else landmarks.set(o.id,{...measured,n:1,id:o.id});
        }
        observations+=obs.length;
      }
      const mark=Array.from(landmarks.values(), v=>({...v}));
      samples.push({x:pt.x,y:pt.y,targetX:target.x,targetY:target.y,
        estimatedX:estimate.x,estimatedY:estimate.y, error:hypot(pt,target),slamError:hypot(pt,estimate),
        speed:Math.hypot(vel.x,vel.y), heading, distance, time, landmarks:mark.length, observationCount:observations, mark});
      prior=target;
      previousError=e;
    }
    const zoneLocal=toLocal(zone);
    const minClearance=Math.min(...samples.map(p=>hypot(p,zoneLocal)-zone.radius*metres));
    return {...path,samples,dt,totalTime:count*dt,minClearance};
  }
  const cache=new Map();
  function simulation(name) {
    const key=Object.hasOwn(routes,name) ? name : "circle";
    if (!cache.has(key)) cache.set(key,simulate(key));
    return cache.get(key);
  }
  function sample(name="circle", progress=0) {
    const sim=simulation(name);
    const position=clamp(finite(progress),0,1)*(sim.samples.length-1);
    const i=Math.floor(position), a=sim.samples[i], b=sim.samples[Math.min(i+1,sim.samples.length-1)];
    const t=position-i;
    const result={};
    for (const k of ["x","y","targetX","targetY","estimatedX","estimatedY","error","slamError","speed","distance","time"]) {
      result[k]=interpolate(a[k],b[k],t);
    }
    return {...result,...geo(result.x,result.y),heading:a.heading,landmarks:a.landmarks,
      observationCount:a.observationCount,totalDistance:sim.total,totalTime:sim.totalTime,
      detours:sim.diversions,minClearance:sim.minClearance};
  }
  /* Базовая картография в векторном холсте. Поля и направления борозд
     сохраняются при смене маршрута и масштаба. */
  const colors=[["#aec78d","#8fab73"],["#8faa72","#77975c"],["#acc18a","#8da676"],
    ["#cad49e","#b4bf86"],["#d3cb96","#bcaf79"],["#abbb82","#8eaa70"],
    ["#bdd2a4","#a5c090"],["#94b681","#79a36c"],["#c5cea3","#aab98e"]];
  function line(ctx,points,color,width, dash=[]) {
    if (!points.length) return;
    ctx.save(); ctx.strokeStyle=color; ctx.lineWidth=width; ctx.lineCap="round"; ctx.lineJoin="round"; ctx.setLineDash(dash);
    ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++) ctx.lineTo(points[i].x,points[i].y);
    ctx.stroke();ctx.restore();
  }
  function channel(ctx) {
    ctx.beginPath();ctx.moveTo(549,-600);
    ctx.bezierCurveTo(580,-165,550,5,617,95);
    ctx.bezierCurveTo(665,157,756,158,749,232);
    ctx.bezierCurveTo(744,290,678,309,685,381);
    ctx.bezierCurveTo(690,446,790,477,805,570);
    ctx.bezierCurveTo(829,657,768,751,901,1050);
  }
  function road(ctx) {
    ctx.beginPath();ctx.moveTo(-1000,627);ctx.lineTo(186,411);ctx.quadraticCurveTo(250,397,325,400);
    ctx.quadraticCurveTo(412,407,485,386);ctx.bezierCurveTo(602,352,659,349,741,336);
    ctx.lineTo(1650,166);
  }
  function landscape(ctx) {
    ctx.save();ctx.fillStyle="#d9ddc3";ctx.fillRect(-1600,-1000,4000,2600);
    const rand=random(4405);
    ctx.save();ctx.transform(1,-0.14,0.19,1,0,0);
    let y=-850, row=0;
    while(y<1280) {
      const height=64+rand()*53, shift=Math.floor(rand()*125);
      let x=-1550+shift;
      while(x<1960) {
        const width=70+rand()*136, [fill,furrow]=colors[Math.floor(rand()*colors.length)];
        const orchard=rand()<0.13, vertical=rand()<0.57, spacing=orchard?10:4+rand()*3;
        ctx.save();ctx.beginPath();ctx.rect(x+2.2,y+2.3,width-4.5,height-4.5);ctx.clip();
        ctx.fillStyle=fill;ctx.fillRect(x,y,width,height);
        if (orchard) {
          ctx.fillStyle=furrow;
          for(let yy=y+3; yy<y+height; yy+=spacing)
            for(let xx=x+2; xx<x+width; xx+=spacing) { ctx.beginPath();ctx.arc(xx,yy,2.3,0,tau);ctx.fill(); }
        } else {
          ctx.strokeStyle=furrow;ctx.globalAlpha=0.62;ctx.lineWidth=1.2;
          ctx.beginPath();
          if (vertical) for(let xx=x;xx<x+width;xx+=spacing){ctx.moveTo(xx,y);ctx.lineTo(xx,y+height);}
          else for(let yy=y;yy<y+height;yy+=spacing){ctx.moveTo(x,yy);ctx.lineTo(x+width,yy);}
          ctx.stroke();
          ctx.fillStyle="#edf1cd";ctx.globalAlpha=0.08;
          for(let xx=x;xx<x+width;xx+=22)ctx.fillRect(xx,y,7,height);
        }
        ctx.restore();x+=width;
      }
      row++; y+=height+(row%4===0?3:0);
    }
    ctx.restore();ctx.lineCap="round";ctx.lineJoin="round";
    for(const [width,color] of [[26,"#b6c6a0"],[19,"#8ba99a"],[16,"#a6c9c3"],[11,"#b8d8d1"]]){
      channel(ctx);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    }
    for(const [width,color] of [[9,"#a9ab8b"],[6,"#f4efce"],[1,"#e0cfab"]]){
      road(ctx);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    }
    // Параллельные кромки моста на пересечении канала и дороги.
    line(ctx,[{x:681,y:343},{x:709,y:338}],"#7a8873",1.8);
    line(ctx,[{x:683,y:350},{x:710,y:345}],"#7a8873",1.8);
    ctx.restore();
  }
  function label(ctx,str,x,y,size,color,angle=0) {
    ctx.save(); ctx.translate(x,y);ctx.rotate(angle);ctx.font="600 "+size+"px system-ui, sans-serif";
    ctx.fillStyle=color;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(str,0,0);ctx.restore();
  }
  const cacheLayers=new WeakMap();
  function getBackdrop(canvas, width, height, ratio, view) {
    const previous=cacheLayers.get(canvas);
    if(previous && previous.w===width && previous.h===height && previous.d===ratio) return previous.image;
    const bg=document.createElement("canvas");bg.width=canvas.width;bg.height=canvas.height;
    const ctx=bg.getContext("2d");ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle="#d9ddc3";ctx.fillRect(0,0,width,height);
    ctx.translate(view.ox,view.oy);ctx.scale(view.scale,view.scale);landscape(ctx);
    cacheLayers.set(canvas,{w:width,h:height,d:ratio,image:bg});
    return bg;
  }
  function drawZone(ctx,zoom,labels) {
    ctx.save();ctx.beginPath();ctx.arc(zone.x,zone.y,zone.radius,0,tau);
    ctx.fillStyle="rgba(222,154,96,0.24)";ctx.fill();ctx.save();ctx.clip();
    for(let k=-zone.radius*2;k<=zone.radius*2;k+=7){
      line(ctx,[{x:zone.x+k-zone.radius,y:zone.y+zone.radius},{x:zone.x+k+zone.radius,y:zone.y-zone.radius}],"rgba(131,71,44,0.45)",1/zoom);
    }
    ctx.restore();ctx.beginPath();ctx.arc(zone.x,zone.y,zone.radius,0,tau);ctx.strokeStyle="#915f49";ctx.lineWidth=1.1/zoom;ctx.setLineDash([3/zoom,3/zoom]);ctx.stroke();
    ctx.restore();
    if(labels) label(ctx,"Зона покоя",zone.x+zone.radius+34/zoom,zone.y+14/zoom,11/zoom,"#573e30");
  }
  function drone(ctx,x,y,heading) {
    // Контрастный маркер в пикселях экрана независимо от масштаба карты.
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle="rgba(33,69,48,.15)";ctx.beginPath();ctx.arc(0,0,18,0,tau);ctx.fill();
    ctx.fillStyle="#183f31";ctx.strokeStyle="#fff9e8";ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,12.5,0,tau);ctx.fill();ctx.stroke();
    ctx.rotate(heading*radians);ctx.strokeStyle="#fbf9e9";ctx.fillStyle="#fbf9e9";ctx.lineWidth=1.5;ctx.lineCap="round";
    for(const px of [-1,1])for(const py of [-1,1]){
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(px*4,py*4);ctx.stroke();
      ctx.beginPath();ctx.arc(px*4.5,py*4.5,2.3,0,tau);ctx.stroke();
    }
    ctx.fillRect(-1.85,-3,3.7,6);ctx.restore();
  }
  function adorn(ctx,w,h,view,showLabels) {
    const l=16, bottom=h-13;
    let distance=50;
    if (50/metres*view.scale<32) distance=100;
    const pixels=distance/metres*view.scale;
    ctx.save();
    ctx.fillStyle="rgba(247,248,228,.86)";ctx.fillRect(l-6,bottom-24,pixels+13,31);
    ctx.strokeStyle="#334b36";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(l,bottom-3);ctx.lineTo(l,bottom+1);
    ctx.lineTo(l+pixels,bottom+1);ctx.lineTo(l+pixels,bottom-3);ctx.stroke();
    ctx.font="600 11px system-ui,sans-serif";ctx.fillStyle="#334b36";ctx.textAlign="center";ctx.fillText(distance+" м",l+pixels/2,bottom-6);
    if(showLabels){
      const x=w-22,y=21;ctx.fillStyle="#294f3f";ctx.font="bold 12px system-ui,sans-serif";ctx.fillText("С",x,y-1);
      ctx.beginPath();ctx.moveTo(x,y+1);ctx.lineTo(x+4,y+14);ctx.lineTo(x,y+10);ctx.lineTo(x-4,y+14);ctx.closePath();ctx.fill();
    }ctx.restore();
  }
  function draw(canvas,opts={}) {
    if(!canvas || typeof canvas.getContext!=="function") return null;
    const name=opts.route ?? "circle", progress=clamp(finite(opts.progress),0,1);
    const telemetry=sample(name,progress), sim=simulation(name);
    const w=Math.max(1,Math.round(canvas.clientWidth || canvas.getBoundingClientRect().width || 720));
    const h=Math.max(1,Math.round(canvas.clientHeight || canvas.getBoundingClientRect().height || 370));
    const ratio=clamp(root.devicePixelRatio||1,1,2);
    if(canvas.width!==Math.round(w*ratio)) canvas.width=Math.round(w*ratio);
    if(canvas.height!==Math.round(h*ratio)) canvas.height=Math.round(h*ratio);
    const zoom=Math.min(w/620,h/365);
    const view={scale:zoom,ox:w/2-407*zoom,oy:h/2-314*zoom};
    const ctx=canvas.getContext("2d");
    const toggles={route:true,track:true,landmarks:false,zone:true,...opts.layers};
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(getBackdrop(canvas,w,h,ratio,view),0,0);
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.save();ctx.translate(view.ox,view.oy);ctx.scale(zoom,zoom);
    if(opts.labels!==false && w>390) {
      label(ctx,"УЧАСТОК А",198,229,11/zoom,"#3c543b",-0.14);
      label(ctx,"УЧАСТОК Б",583,395,11/zoom,"#425238",-0.14);
      if(w/h>1.3)label(ctx,"Оросительный канал",734,196,11/zoom,"#47645a",0.52);
    }
    if(toggles.zone) drawZone(ctx,zoom,opts.labels!==false && w>420);
    if(toggles.route) {
      line(ctx,sim.path,"rgba(255,255,235,.89)",3.8/zoom);
      line(ctx,sim.path,"#386150",2/zoom,[5/zoom,4/zoom]);
    }
    const index=Math.floor(progress*(sim.samples.length-1));
    if(toggles.track && progress>0) {
      const passed=[];
      for(let i=0;i<=index;i+=3) passed.push(toMap(sim.samples[i]));
      passed.push(toMap(telemetry));
      line(ctx,passed,"#fffbe5",4.7/zoom);
      line(ctx,passed,"#a9532d",2.7/zoom);
    }
    if(toggles.landmarks) {
      for(const p of sim.samples[index].mark) {
        const pos=toMap(p), d=3.6/zoom;
        ctx.beginPath();ctx.moveTo(pos.x,pos.y-d);ctx.lineTo(pos.x+d,pos.y);ctx.lineTo(pos.x,pos.y+d);ctx.lineTo(pos.x-d,pos.y);ctx.closePath();
        ctx.fillStyle="#fbf8df";ctx.strokeStyle="#425e84";ctx.lineWidth=1.6/zoom;ctx.fill();ctx.stroke();
      }
    }
    if(toggles.route && progress>0.025 && progress<0.975) {
      ctx.fillStyle="#fbf9eb";ctx.strokeStyle="#335344";ctx.lineWidth=1.5/zoom;ctx.beginPath();ctx.arc(start.x,start.y,4.2/zoom,0,tau);ctx.fill();ctx.stroke();
    }
    ctx.restore();
    const marker=toMap(telemetry);drone(ctx,view.ox+marker.x*zoom,view.oy+marker.y*zoom,telemetry.heading);
    adorn(ctx,w,h,view,opts.labels!==false);
    return telemetry;
  }
  root.FieldMap=Object.freeze({origin,routes,local,geo,draw,sample});
})();
