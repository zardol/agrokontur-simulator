/* Визуализация реальных строк синтетического набора, одна ячейка на делянку. */
(() => {
  'use strict';
  const clamp=x=>Math.max(0,Math.min(1,x));
  const format=(n,d=3)=>Number(n).toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d});
  const index=(red,nir)=>red+nir===0?null:(nir-red)/(nir+red);
  function fuzzy(ndvi) {
    const low=clamp((.51-ndvi)/.12);
    let weighted=0,area=0;
    for(let i=0;i<=100;i++){
      const x=i/100;
      const member=Math.max(Math.min(low,clamp((x-.30)/.48)),Math.min(1-low,clamp((.70-x)/.48)));
      area+=member;weighted+=member*x;
    }
    return weighted/area;
  }
  function calibrate(records){
    const train=records.filter(r=>r.split==='train');let best={threshold:.45,f1:-1};
    for(let i=20;i<=70;i++){
      let tp=0,fp=0,fn=0;
      for(const r of train){const detected=index(r.red,r.nir)<i/100;if(detected&&r.stress)tp++;else if(detected)fp++;else if(r.stress)fn++;}
      const f1=2*tp/(2*tp+fp+fn||1);if(f1>best.f1)best={threshold:i/100,f1};
    }
    return best;
  }
  const palette=[[168,92,68],[218,167,94],[216,213,125],[122,171,103],[37,94,65]];
  function color(v){const u=clamp(v/.80)*4,i=Math.min(3,Math.floor(u)),a=u-i;return 'rgb('+palette[i].map((x,j)=>Math.round(x*(1-a)+palette[i+1][j]*a)).join(',')+')';}
  const line=(k,v)=>'<div class="statline"><span>'+k+'</span><b>'+v+'</b></div>';
  function mount(el,data){
    const best=calibrate(data.samples), plots=[...new Set(data.samples.map(r=>r.plot))];
    let day=10, selected=35, layer='ndvi', threshold=best.threshold, bounds=[];
    el.innerHTML='<div class="workgrid"><section class="card"><div class="head"><h2>Карта делянок</h2><div class="seg" aria-label="Спектральный слой"><button data-band="ndvi">NDVI</button><button data-band="red">Red</button><button data-band="nir">NIR</button></div></div><canvas id="spectral" class="ndcanvas" aria-label="Схема 40 делянок. Выбор доступен также в списке рядом с картой."></canvas><div class="pad"><div class="ndlegend" id="scale"></div><div class="ndticks"><span id="legendLo"></span><span id="legendHi"></span></div><p class="note gap">Каждая ячейка соответствует одной делянке. Белая рамка отмечает выбранную, точка — запрос на съёмку.</p></div></section><section class="card pad"><h2>Параметры анализа</h2><div class="form"><label>День наблюдения<select id="ndday">'+Array.from({length:data.dataset.days},(_,i)=>'<option value="'+(i+1)+'">День '+(i+1)+'</option>').join('')+'</select></label><label>Делянка<select id="ndplot">'+plots.map((p,i)=>'<option value="'+i+'">'+p+'</option>').join('')+'</select></label><label>Порог NDVI <output id="thvalue" for="threshold"></output><input type="range" id="threshold" min="0.05" max="0.85" step="0.01"></label></div><button type="button" id="restore" class="btn gap">Вернуть расчётный порог</button><p class="note gap" id="thnote"></p></section></div><div class="metricbar"><div class="metric"><span class="cap">Делянок</span><b>40</b></div><div class="metric"><span class="cap">Средний NDVI за день</span><b id="avg"></b></div><div class="metric"><span class="cap">Ниже порога</span><b id="below"></b></div><div class="metric"><span class="cap">Запросов на съёмку</span><b id="req"></b></div></div><div class="rowtitle"><h2>От измерения к решению</h2></div><div class="twocol"><article class="card pad"><h2 id="selected-title"></h2><div id="bands"></div><code id="equation" class="sourcecode gap"></code></article><article class="card pad"><h2>Решение системы</h2><div id="outcome" aria-live="polite"></div></article></div><details class="figref"><summary>Как выбраны порог и признаки стресса</summary><p class="gap" id="calex"></p><p>Нечёткая система Мамдани оценивает выраженность спектрального признака. При NDVI от 0,39 до 0,51 плавно меняются степени принадлежности к низкому и высокому уровням. Выход — центр тяжести объединённых правил на сетке из 101 точки. Значение от 0,5 указывает на подозрение. Для дополнительного снимка требуются оба условия — индекс ниже выбранного порога и наличие признака.</p><p>Это учебная классификация. Низкий NDVI может иметь разные причины. Модель лишь выделяет участок для повторного наблюдения.</p></details><details class="figref"><summary>Проверить формулу на своих числах</summary><form id="customBands" class="form gap"><label>Red (от 0 до 1)<input id="customRed" type="number" min="0" max="1" step="any" required value="0.2"></label><label>NIR (от 0 до 1)<input id="customNir" type="number" min="0" max="1" step="any" required value="0.6"></label><button class="btn" type="submit">Вычислить индекс</button><output id="customIndex" aria-live="polite"></output></form></details>';
    const $=id=>document.getElementById(id),canvas=$('spectral');
    function values(){return data.samples.filter(r=>r.day===day).map(r=>{const v=index(r.red,r.nir),priority=fuzzy(v);return {...r,v,priority,shoot:v<threshold && priority>=.5};});}
    function map(rows){
      const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
      const dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#e1e5ca';c.fillRect(0,0,w,h);
      const margin=w<430?8:15, gap=w<430?2.5:4, cw=(w-2*margin-7*gap)/8,rh=(h-2*margin-4*gap)/5;
      bounds=[];
      rows.forEach((r,i)=>{
        const x=margin+i%8*(cw+gap),y=margin+Math.floor(i/8)*(rh+gap);bounds.push([x,y,cw,rh]);
        if(layer==='ndvi')c.fillStyle=color(r.v);
        else{const q=clamp(r[layer]/(layer==='red'?.32:.65));const grey=Math.round(q*220+12);c.fillStyle='rgb('+[grey,grey,grey].join(',')+')';}
        c.fillRect(x,y,cw,rh);c.save();c.beginPath();c.rect(x,y,cw,rh);c.clip();c.strokeStyle='rgba(30,45,33,.09)';c.lineWidth=1;
        for(let j=-rh;j<cw+rh;j+=6){c.beginPath();c.moveTo(x+j,y);c.lineTo(x+j+rh*.55,y+rh);c.stroke();}
        if(cw>32){c.font='600 '+(cw>58?13:10)+'px Segoe UI, sans-serif';c.textBaseline='middle';c.lineWidth=2.6;c.strokeStyle='rgba(255,255,245,.88)';c.strokeText(r.plot,x+5,y+rh*.5);c.fillStyle='#173825';c.fillText(r.plot,x+5,y+rh*.5);}
        if(r.shoot){c.beginPath();c.arc(x+cw-7,y+7,3,0,Math.PI*2);c.fillStyle='#59351d';c.fill();}
        if(i===selected){c.strokeStyle='#163e2f';c.lineWidth=5;c.strokeRect(x+2.5,y+2.5,cw-5,rh-5);c.strokeStyle='#fff';c.lineWidth=2;c.strokeRect(x+3,y+3,cw-6,rh-6);}c.restore();
      });
    }
    function render(){
      const rows=values(),r=rows[selected];$('ndday').value=day;$('ndplot').value=selected;$('threshold').value=threshold;$('thvalue').textContent=format(threshold,2);
      $('avg').textContent=format(rows.reduce((s,t)=>s+t.v,0)/rows.length);$('below').textContent=rows.filter(q=>q.v<threshold).length;$('req').textContent=rows.filter(q=>q.shoot).length;
      el.querySelectorAll('[data-band]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.band===layer)));
      $('legendLo').textContent=layer==='ndvi'?'0,00 · низкий индекс':'0,00 · слабое отражение';$('legendHi').textContent=layer==='ndvi'?'0,80 · высокий индекс':(layer==='red'?'0,32':'0,65')+' · сильное отражение';
      $('scale').style.background=layer==='ndvi'?'':'linear-gradient(90deg,#0c0c0c,#e8e8e8)';
      $('selected-title').textContent=r.plot+' · день '+r.day;
      $('bands').innerHTML=line('Red · красный канал',format(r.red,5))+line('NIR · ближний ИК',format(r.nir,5))+line('NDVI',format(r.v,4));
      $('equation').textContent='NDVI = (NIR − Red) / (NIR + Red)\n     = ('+format(r.nir,5)+' − '+format(r.red,5)+') / ('+format(r.nir,5)+' + '+format(r.red,5)+')\n     ≈ '+format(r.v,4);
      $('outcome').innerHTML='<p class="resultbox"><strong>'+(r.shoot?'Запланировать дополнительный снимок':'Продолжить плановое наблюдение')+'</strong></p>'+line('NDVI ниже порога',r.v<threshold?'Да':'Нет')+line('Оценка Мамдани',format(r.priority,3))+line('Признак стресса по модели',r.priority>=.5?'Есть':'Нет')+line('Эталонная метка в наборе',r.stress?'Стресс':'Норма');
      $('thnote').textContent='Стартовый порог '+format(best.threshold,2)+' подобран по обучающим делянкам.';$('calex').textContent='Порог перебирался от 0,20 до 0,70 с шагом 0,01. На 840 обучающих наблюдениях выбрано значение '+format(best.threshold,2)+' с наибольшей F1 для правила «NDVI ниже порога» (F1 = '+format(best.f1,3)+'). Порог можно изменить для сравнения решений.';map(rows);
    }
    el.querySelectorAll('[data-band]').forEach(b=>b.onclick=()=>{layer=b.dataset.band;render();});
    $('ndday').onchange=e=>{day=+e.target.value;render();};$('ndplot').onchange=e=>{selected=+e.target.value;render();};
    $('threshold').oninput=e=>{threshold=+e.target.value;render();};$('restore').onclick=()=>{threshold=best.threshold;render();};
    canvas.onclick=e=>{const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;const i=bounds.findIndex(([x,y,w,h])=>px>=x&&px<=x+w&&py>=y&&py<=y+h);if(i>=0){selected=i;render();}};
    $('customBands').onsubmit=e=>{e.preventDefault();const v=index($('customRed').valueAsNumber,$('customNir').valueAsNumber);$('customIndex').textContent=v===null?'Нет значения: сумма Red и NIR равна нулю.':'NDVI = '+format(v,4);};new ResizeObserver(()=>map(values())).observe(canvas);render();
  }
  window.Ndvi={mount,index,fuzzy,calibrate};
})();
