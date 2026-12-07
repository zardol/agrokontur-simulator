/* Общий интерфейс автономной учебной лаборатории. */
(() => {
  'use strict';
  const home = document.body.dataset.page === 'index';
  const currentPage = () => home && location.hash === '#learning' ? 'learning' : document.body.dataset.page;
  const page = currentPage(), data = window.AgroData;
  document.body.classList.toggle('cockpit-page', page === 'index');
  if (page === 'learning') document.title = 'Обучение на столкновениях · Агроконтур';
  const $ = id => document.getElementById(id);
  const num = (v,n=1) => Number(v).toLocaleString('ru-RU',{minimumFractionDigits:n,maximumFractionDigits:n});
  const steps = ['Подготовка данных','Генерация траектории','Управление полётом','Обнаружение объектов','Построение карты','Преобразование координат','Принятие решений'];
  const descriptions = [
    'Изучите источник данных и сравните исходный кадр с результатом обработки.',
    'Сравните три траектории на одном участке и проверьте, как планировщик учитывает зону покоя.',
    'Запустите полёт и проследите, как виртуальная точка следует за заданной траекторией.',
    'Сопоставьте исходный кадр, разметку и результат распознавания полевой метки.',
    'Проследите, как повторные наблюдения уточняют положение дрона и карту ориентиров.',
    'Переведите широту и долготу в расстояние от начала учебного маршрута.',
    'Сравните методы на отложенных данных и перейдите от прогноза к разбору решения.'
  ];
  const paths={overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',flow:'M9 3h6v4H9z M3 16h6v5H3z M15 16h6v5h-6z M12 7v5 M6 16v-4h12v4',layer:'m3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16',pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z M14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',play:'m7 4 13 8-13 8z',pause:'M8 4v16 M16 4v16',reset:'M4 11a8 8 0 1 1 2 7 M4 4v7h7',route:'M3 18h4l3-10 4 7 3-9h4',time:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2',position:'M3 12h18 M12 3v18 M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0',file:'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6',lab:'M9 3h6 M10 3v7l-6 9q0 2 2 2h12q2 0 2-2l-6-9V3 M7 15h10'};
  const ico = id=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[id]+'"/></svg>';
  const step = page.startsWith('stage-')?Number(page.slice(6)):0;
  const title = step ? steps[step-1] : ({index:'Полётная панель',field:'Обследование поля',learning:'Обучение на столкновениях',decision:'Алгоритм и тесты',ndvi:'Анализ NDVI'})[page];
  const link=(id,txt,icon)=>'<a href="'+(id==='learning'?'index.html#learning':id+'.html')+'"'+(page===id?' aria-current="page"':'')+'>'+icon+'<span>'+txt+'</span></a>';
  const labLinks='<div class="twocol"><a class="lablink" href="decision.html"><strong>'+ico('flow')+' Алгоритм и тесты</strong><small>Рисунок 2 · Ветвления, код и результаты проверки</small></a><a class="lablink" href="ndvi.html"><strong>'+ico('layer')+' Анализ NDVI</strong><small>Рисунок 3 · Спектральные каналы и решение о съёмке</small></a></div>';
  const stat=(key,value)=>'<div class="statline"><span>'+key+'</span><b>'+value+'</b></div>';
  const metric=(icon,key,val,id)=>'<div class="metric"><span class="cap">'+ico(icon)+key+'</span><b id="'+id+'">'+val+'</b></div>';
  const btn=(id,txt,primary=false)=>'<button type="button" class="btn'+(primary?' primary':'')+'" id="'+id+'">'+txt+'</button>';
  const ref=n=>'<details class="figref"><summary>Посмотреть рисунок '+n+' из задания</summary><img class="fitimg" src="assets/figure-'+n+'.jpg" alt="Исходная схема из ТЗ, рисунок '+n+'"></details>';
  const localField='Окрестности Кызылорды, Казахстан';
  const desc=step?descriptions[step-1]:page==='index'?'Виртуальный агрополигон':page==='learning'?'Соберите примеры в полёте, обучите классификатор и проверьте его на независимых сценах.':page==='field'?'Выберите маршрут, запустите учебный полёт и изучите данные обследования.':page==='decision'?'Пройдите блок-схему по шагам. Сопоставьте фрагменты кода с фактическим результатом каждого действия.':'Сравните красный и ближний инфракрасный каналы. Измените порог и проверьте решение для выбранной делянки.';
  const place=step?'Этап '+step:({index:'Кабина',field:'Карта участка',learning:'Обучение',decision:'Практикум',ndvi:'Практикум'})[page];
  const category=step?'Этап '+String(step).padStart(2,'0')+' / 07':({index:'',field:'Полевой мониторинг',learning:'Лаборатория ИИ',decision:'Практикум · Рисунок 2',ndvi:'Практикум · Рисунок 3'})[page];
  const navigation=link('index','Полётная панель',ico('position'))+link('learning','Обучение на контактах',ico('flow'))+link('field','Карта участка',ico('map'))+'<div class="nav-label">Этапы обследования</div>'+steps.map((s,i)=>link('stage-'+(i+1),s,'<span class="step-no">'+String(i+1).padStart(2,'0')+'</span>')).join('')+'<div class="nav-label">Практикум</div>'+link('decision','Алгоритм и тесты',ico('flow'))+link('ndvi','Анализ NDVI',ico('layer'));
  $('app').innerHTML='<div class="shell"><aside class="side" id="sidebar"><a class="brand" href="index.html"><img width="39" height="39" src="assets/icon.svg" alt="">Агроконтур</a><button class="mobile-menu" type="button" aria-controls="nav" aria-expanded="false" id="menub">Меню</button><nav id="nav" aria-label="Основное меню">'+navigation+'</nav><div class="nav-foot">'+ico('lab')+' Учебный тренажёр БПЛА</div></aside><main class="main" id="content"><div class="top"><div class="crumb">'+ico('lab')+'<strong>Лаборатория управления</strong><span class="sep">/</span><span>'+place+'</span></div><span class="localtag">Локальная симуляция</span></div><header class="hero">'+(category?'<div class="kicker">'+category+'</div>':'')+'<h1>'+title+'</h1><p>'+desc+'</p></header><div id="view"></div><footer id="pagefoot" class="pagefoot"></footer></main></div>';
  $('menub').onclick=()=>{const b=$('sidebar').classList.toggle('open');$('menub').setAttribute('aria-expanded',String(b));};
  const view=$('view');
  const footItems=step?[step===1?['field','Обзор участка']:['stage-'+(step-1),'Предыдущий этап'],step===7?['decision','Открыть алгоритм']:['stage-'+(step+1),'Следующий этап']]:page==='decision'?[['stage-7','К этапу 7'],['ndvi','Перейти к NDVI']]:page==='ndvi'?[['decision','Алгоритм и тесты'],['field','К обзору участка']]:[null,['stage-1','Начать с этапа 1']];
  $('pagefoot').innerHTML=(footItems[0]?'<a class="smalllink" href="'+footItems[0][0]+'.html">'+footItems[0][1]+'</a>':'<span class="note">Проектирование интеллектуальных систем управления</span>')+'<a class="btn primary" href="'+footItems[1][0]+'.html">'+footItems[1][1]+'</a>';
  if(page==='index'||page==='learning')$('pagefoot').hidden=true;
  const heading=(t,s='')=>'<div class="rowtitle"><h2>'+t+'</h2>'+s+'</div>';
  const edu=(t,p)=>'<article class="card pad"><h2>'+t+'</h2>'+p+'</article>';
  function storage(key,value){try{if(value===undefined)return sessionStorage.getItem('agrokontur.'+key);sessionStorage.setItem('agrokontur.'+key,value);}catch{}return null;}
  function routeView(){
    const mode=page==='stage-5'?'slam':page==='stage-2'?'plan':page==='stage-3'?'flight':'home';
    const savedRoute=storage('route');
    let route=Object.hasOwn(FieldMap.routes,savedRoute)?savedRoute:'circle', p=mode==='slam'?1:0, speed=8, playing=false, last=null, raf=0;
    const ctrl='<aside class="card pad"><h2>Параметры симуляции</h2><div class="form"><label>Траектория<select id="route">'+Object.entries(FieldMap.routes).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>Скорость воспроизведения<select id="rate"><option value="1">1× · реальное время модели</option><option value="4">4×</option><option value="8" selected>8×</option><option value="16">16×</option></select></label></div><div class="rule"></div><div class="pstate"><b id="runstate"></b><output id="pct" for="progress"></output></div><input aria-label="Прогресс симуляции" type="range" id="progress" min="0" max="1000" step="1"><div class="actions">'+btn('run',ico('play')+'Запустить',true)+'<button class="btn icononly" id="reset" aria-label="Сбросить полёт" title="Сбросить полёт">'+ico('reset')+'</button></div></aside>';
    const map='<section class="card"><div class="head"><h2>'+ico('map')+' Карта участка</h2><span class="tag">Учебная схема</span></div><div class="mapwrap"><canvas class="mapcan" id="map" aria-label="Карта участка, план маршрута и текущее положение виртуального дрона"></canvas></div><div class="maplegend"><span><i class="sw"></i>План</span><span><i class="sw track"></i>Пройдено</span><span><i class="sw zone"></i>Зона покоя</span></div></section>';
    view.innerHTML='<div class="workgrid">'+map+ctrl+'</div><div class="metricbar">'+metric('route','Длина плана','—','length')+metric('position','Пройдено','—','dist')+metric('time','Время модели','—','clock')+metric('layer',mode==='flight'?'Ошибка слежения':'Ориентиры','—','extra')+'</div><div id="sub"></div>';
    const siteNotes='<p>'+localField+'. Поля, оросительный канал и зона покоя нанесены условно. Начало локальной системы координат — 44,85° с. ш., 65,50° в. д.</p>';
    if(mode==='home') $('sub').innerHTML=heading('План работы','<span class="note">7 этапов</span>')+'<div class="road">'+steps.map((s,i)=>'<a href="stage-'+(i+1)+'.html"><span class="rnum">ЭТАП '+String(i+1).padStart(2,'0')+'</span>'+s+'</a>').join('')+'</div>'+heading('Практические задания')+labLinks+ref(1)+'<p class="note">'+localField+' · Условная карта и синтетические измерения.</p>';
    if(mode==='plan') $('sub').innerHTML=heading('Проверка маршрута')+'<div class="twocol">'+edu('Как выбран путь',siteNotes+'<p>Для участка траектории, пересекающего зону покоя, алгоритм строит граф обхода и выбирает кратчайший из допустимых вариантов. Цель учебного полёта — обследовать участок и вернуться к началу маршрута.</p>')+edu('Результат планирования','<div id="planstat"></div>')+'</div>';
    if(mode==='flight') $('sub').innerHTML=heading('Управление виртуальной точкой')+'<div class="twocol">'+edu('Как работает PID','<p>Заданная точка движется по маршруту. На каждом такте регулятор учитывает текущую ошибку, её накопленное значение и скорость изменения. Поправка меняет скорость точки на учебной карте.</p><p>Перемещайте ползунок, чтобы сравнить плановые и фактические координаты в один момент.</p>')+edu('Телеметрия модели','<div id="flightstat"></div>')+'</div>';
    if(mode==='slam') $('sub').innerHTML=heading('Карта по наблюдениям')+'<div class="twocol">'+edu('Учебная модель SLAM','<p>Дрон накапливает смещение по зашумлённым измерениям. При повторной встрече с опознанным ориентиром модель уточняет оценку положения и координаты ориентира. Ромбы на карте отмечают уже нанесённые ориентиры.</p><p>На экране открыт итог полёта. Передвиньте ползунок к началу, чтобы увидеть построение карты.</p>')+edu('Результат картирования','<div id="slamstat"></div>')+'</div>';
    let prevUiAt=0;
    function paint(now=performance.now(),force=true){
      const t=FieldMap.draw($('map'),{route,progress:p,layers:{landmarks:mode==='slam',track:true,zone:true,route:true}});
      if(!force && now-prevUiAt<85 && playing)return;prevUiAt=now;
      $('route').value=route;$('progress').value=Math.round(p*1000);$('pct').textContent=num(p*100,0)+' %';$('length').textContent=num(t.totalDistance)+' м';$('dist').textContent=num(t.distance)+' м';
      $('clock').textContent=Math.floor(t.time/60)+' мин '+String(Math.floor(t.time%60)).padStart(2,'0')+' с';$('extra').textContent=mode==='flight'?num(t.error,2)+' м':String(t.landmarks);
      $('runstate').textContent=playing?'Полёт идёт':p>=1?'Полёт завершён':p>0?'Пауза':'К запуску готов';
      $('run').innerHTML=playing?ico('pause')+'Пауза':p>=1?ico('play')+'Повторить':p>0?ico('play')+'Продолжить':ico('play')+'Запустить';
      if($('planstat')) $('planstat').innerHTML=stat('Участков с обходом',t.detours)+stat('Запас до границы зоны',num(t.minClearance,1)+' м')+stat('Длительность модели',num(t.totalTime,1)+' с');
      if($('flightstat')) $('flightstat').innerHTML=stat('План X / Y',num(t.targetX)+' / '+num(t.targetY)+' м')+stat('Положение X / Y',num(t.x)+' / '+num(t.y)+' м')+stat('Скорость',num(t.speed,2)+' м/с');
      if($('slamstat')) $('slamstat').innerHTML=stat('Ориентиров на карте',t.landmarks)+stat('Всего наблюдений',t.observationCount)+stat('Ошибка локализации',num(t.slamError,2)+' м');
    }
    function stop(){playing=false;cancelAnimationFrame(raf);last=null;}
    function tick(now){if(!playing)return;if(last!==null)p=Math.min(1,p+Math.max(0,now-last)*speed/(1000*FieldMap.sample(route,0).totalTime));last=now;if(p>=1)stop();paint(now,false);if(playing)raf=requestAnimationFrame(tick);}
    $('run').onclick=()=>{if(playing)stop();else{if(p>=1)p=0;playing=true;last=null;raf=requestAnimationFrame(tick);}paint();};
    $('reset').onclick=()=>{stop();p=0;paint();};$('progress').oninput=e=>{stop();p=Number(e.target.value)/1000;paint();};
    $('rate').onchange=e=>{speed=Number(e.target.value);};$('route').onchange=e=>{stop();route=e.target.value;p=mode==='slam'?1:0;storage('route',route);paint();};new ResizeObserver(()=>paint()).observe($('map'));paint();
  }
  function prep(){
    const a=window.PrepExample;
    view.innerHTML='<div class="twocol">'+edu('Исходный кадр','<img class="sourceimg" src="assets/prep/raw.png" alt="Синтетический кадр рядов посевов с импульсным шумом"><p class="note gap">Учебный кадр с шумом. Светлые и тёмные точки имитируют ошибки измерения.</p>')+edu('После обработки','<img class="sourceimg" src="assets/prep/clean.png" alt="Тот же учебный кадр после фильтрации"><p class="note gap">OpenCV применяет медианный фильтр и приводит яркость к общей шкале.</p>')+'</div>'+heading('Что изменилось')+'<div class="twocol">'+edu('Ошибка яркости',stat('До обработки',num(a.noisyMAE,2))+stat('После обработки',num(a.cleanMAE,2))+'<p class="note gap">Средняя абсолютная ошибка (MAE) в уровнях яркости относительно чистого эталона.</p><a class="smalllink" href="assets/prep/prepare.py" download>Скачать код обработки</a>')+edu('Откуда поступают данные','<p>Кадры модели камеры и показания положения синтезируются в проекте. Карта задаёт исходную позицию и цель. Поправки по повторным наблюдениям видны на этапе 5, перевод GPS в метры — на этапе 6.</p>')+'</div>'+heading('Спектральный набор данных','<a class="smalllink" href="assets/model/samples.csv" download>Скачать CSV</a>')+'<article class="card pad"><p>'+data.dataset.description+' Всего '+data.dataset.plots+' делянок × '+data.dataset.days+' дней. Обучающая и тестовая части содержат разные делянки.</p><div class="form gap"><label>Показать измерения делянки<select id="plotSel"></select></label></div><div id="sampleTable" class="tablewrap gap"></div></article>';
    const gpsSeries=[[44.85048,65.50102],[44.85051,65.50099],[44.862,65.512],[44.85050,65.50101],[44.85052,65.50100]];
    const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
    const corrected=[0,1].map(j=>median(gpsSeries.map(v=>v[j])));
    view.insertAdjacentHTML('beforeend','<details class="figref"><summary>Пример коррекции GPS</summary><p class="gap">Пять синтетических пар координат одной неподвижной точки содержат один выброс. Медиана вычисляется отдельно для широты и долготы.</p><div class="tablewrap"><table><thead><tr><th>Замер</th><th>Широта</th><th>Долгота</th></tr></thead><tbody>'+gpsSeries.map((v,i)=>'<tr><td>'+(i+1)+'</td><td>'+num(v[0],5)+'</td><td>'+num(v[1],5)+'</td></tr>').join('')+'</tbody></table></div><p class="resultbox">После фильтрации: '+num(corrected[0],5)+'°, '+num(corrected[1],5)+'°.</p></details>');
    const plots=[...new Set(data.samples.map(s=>s.plot))];$('plotSel').innerHTML=plots.map(x=>'<option>'+x+'</option>').join('');
    function show(){const group=data.samples.filter(x=>x.plot===$('plotSel').value);$('sampleTable').innerHTML='<table><caption class="note">Первые пять дней · '+(group[0].split==='train'?'обучающая':'тестовая')+' часть</caption><thead><tr><th>День</th><th>Red</th><th>NIR</th><th>NDVI</th><th>Метка стресса</th></tr></thead><tbody>'+group.slice(0,5).map(r=>'<tr><td>'+r.day+'</td><td>'+num(r.red,4)+'</td><td>'+num(r.nir,4)+'</td><td>'+num(r.ndvi,4)+'</td><td>'+(r.stress?'Да':'Нет')+'</td></tr>').join('')+'</tbody></table>';} $('plotSel').onchange=show;show();
  }
  function detection(){
    const d=data.detection;
    const path=s=>s.startsWith('assets/')?s:'assets/model/'+s;
    view.innerHTML='<div class="twocol">'+edu('Исходный кадр','<img class="sourceimg" src="'+path(d.image)+'" alt="Синтетический тестовый кадр с полевой меткой">')+edu('Выход YOLOv8','<img class="sourceimg" src="'+path(d.overlay)+'" alt="Результат детекции с рамками и оценкой уверенности">')+'</div>'+heading('Как прочитать результат')+'<div class="twocol">'+edu('Распознавание','<p>'+d.description+'</p><p class="note">Показан сохранённый результат инференса на тестовом кадре. Координаты рамки измеряются в пикселях от верхнего левого угла.</p>')+edu('Найденные объекты',d.boxes.map((b,i)=>stat('Объект '+(i+1),b.label)+stat('Уверенность модели',num(b.score*100,1)+' %')+stat('Левый верхний угол',num(b.x,0)+' / '+num(b.y,0)+' пкс')+stat('Ширина / высота',num(b.w,0)+' / '+num(b.h,0)+' пкс')).join('')||'<p>На этом кадре детектор не выделил объектов.</p>')+'</div><div id="detmetric" class="gap"></div><p class="note gap">В модели полёта препятствие представлено зоной покоя на карте. Пиксельные координаты детектора относятся только к изображению.</p>';
    if(typeof d.metric==='string')$('detmetric').innerHTML=edu('Проверка на отложенных кадрах','<p>Обучение — '+d.trainFrames+' кадров, валидация — '+d.validationFrames+', тест — '+d.testFrames+'. Детектор правильно отметил '+d.tp+' меток. Ложных срабатываний — '+d.fp+', пропусков — '+d.fn+'. '+d.metric+'. Совпадение засчитывалось при IoU от '+num(d.iou,2)+' и уверенности от '+num(d.threshold,2)+'.</p><p class="note">Все кадры синтетические. Класс модели — инертная калибровочная метка.</p><p><a href="lab/train_detector.py" download>Код обучения и проверки YOLOv8n</a></p>');
    if(d.negative)view.insertAdjacentHTML('beforeend','<details class="figref"><summary>Проверить кадр без метки</summary><img class="sourceimg gap" src="'+path(d.negative.overlay)+'" alt="Пустой тестовый кадр обследования"><p>Кадр '+d.negative.frameId+'. Эталонных меток — 0, обнаруженных объектов — '+d.negative.boxes.length+'.</p></details>');
  }
  function coords(){
    view.innerHTML='<div class="twocol">'+edu('GPS → локальные метры','<form id="gform" class="form"><label>Широта, °<input id="lat" type="number" lang="en" step="any" min="-90" max="90" required value="44.8505"></label><label>Долгота, °<input id="lon" type="number" lang="en" step="any" min="-180" max="180" required value="65.501"></label><div class="buttons"><button class="btn primary" type="submit">Рассчитать</button>'+btn('origin','Начало отсчёта')+'</div></form>')+edu('Локальные координаты','<div id="localres" aria-live="polite"></div><p class="note gap">Ось X направлена на восток, Y — на север. Начало отсчёта находится в точке 44,85° с. ш., 65,50° в. д.</p>')+'</div>'+heading('Способ преобразования')+edu('Приближение для небольшого участка','<p>Разность долгот переводится в метры с поправкой на широту. Для широты масштаб определяется радиусом Земли. Углы в формулах измеряются в радианах.</p><code class="sourcecode gap">X = R · (λ − λ₀) · cos(φ₀)\nY = R · (φ − φ₀)\nR = 6 371 008,8 м</code><p class="note gap">Обратное преобразование проверяет согласованность вычислений. Точность исходного GPS-измерения оценивают отдельно.</p>');
    function calc(){const lat=$('lat').valueAsNumber,lon=$('lon').valueAsNumber;const r=FieldMap.local(lat,lon),b=FieldMap.geo(r.x,r.y);$('localres').innerHTML=stat('X · восток',num(r.x,2)+' м')+stat('Y · север',num(r.y,2)+' м')+stat('Обратный перевод',num(b.lat,6)+'°, '+num(b.lon,6)+'°')+(Math.abs(r.x)>2000||Math.abs(r.y)>2000?'<p class="note gap">Точка за пределами учебного участка. Приближение рассчитано на короткие расстояния.</p>':'');}
    $('gform').onsubmit=e=>{e.preventDefault();calc();};$('origin').onclick=()=>{$('lat').value=FieldMap.origin.lat;$('lon').value=FieldMap.origin.lon;calc();};calc();
  }
  function chart(series){const W=780,H=220,lo=Math.min(...series.flatMap(s=>[s.actual,s.linear,s.hybrid]))-.025,hi=Math.max(...series.flatMap(s=>[s.actual,s.linear,s.hybrid]))+.025;
    const x=i=>49+i*(W-78)/(series.length-1),y=v=>18+(hi-v)*(H-55)/(hi-lo);
    let out='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Линейный график фактического NDVI и двух моделей прогноза">';
    for(let i=0;i<4;i++){const v=lo+i*(hi-lo)/3;out+='<path d="M49 '+y(v)+'H760" stroke="#334951"/><text x="0" y="'+(y(v)+4)+'" font-size="13" fill="#b5cbd1">'+num(v,2)+'</text>';}
    for(const [key,color] of [['linear','#e6af6d'],['hybrid','#8aaff5'],['actual','#62d7bd']])out+='<polyline fill="none" stroke="'+color+'" stroke-width="3" points="'+series.map((a,i)=>x(i)+','+y(a[key])).join(' ')+'"/>';
    for(let i=0;i<series.length;i+=5)out+='<text x="'+x(i)+'" y="209" font-size="13" fill="#b5cbd1">'+series[i].day+'</text>';return out+'</svg>';
  }
  function decisions(){
    const t=data.training, series=data.forecast.filter(f=>f.plot===data.forecast[0].plot);
    view.innerHTML=labLinks+heading('Прогноз на следующий день','<span class="tag">Тестовая делянка '+series[0].plot+'</span>')+'<section class="card pad">'+chart(series)+'<div class="note"><span class="key" style="background:#62d7bd"></span>Факт <span class="key" style="background:#e6af6d"></span>Регрессия <span class="key" style="background:#8aaff5"></span>CNN–LSTM + EKF · по горизонтали — день, по вертикали — NDVI</div><div class="form gap"><label>Разобрать день<select id="fday">'+series.map((v,i)=>'<option value="'+i+'">День '+v.day+'</option>').join('')+'</select></label></div><p id="fdetail" class="resultbox"></p></section>'+heading('Результаты обучения и проверки')+'<article class="card pad"><p>Модели обучены на '+data.dataset.trainPlots+' делянках, проверены на '+data.dataset.testPlots+' других. Для прогноза использованы окна по '+t.window+' дней: '+t.forecastTrain+' обучающих и '+t.forecastTest+' тестовых примеров.</p><div class="tablewrap gap"><table><thead><tr><th>Метод</th><th>Задача</th><th>Метрика на тесте</th></tr></thead><tbody>'+data.models.map(m=>'<tr><td><strong>'+m.name+'</strong></td><td>'+m.task+'</td><td>'+m.metric+' '+num(m.value,m.unit==='%'?2:4)+' '+m.unit+'</td></tr>').join('')+'</tbody></table></div><p class="note gap">Для MAE меньшее значение лучше. Для точности классификации лучше большее значение. На этом наборе добавление EKF к прогнозу CNN–LSTM увеличило среднюю ошибку. Результаты описывают синтетический эксперимент.</p><details class="figref"><summary>Параметры эксперимента и ход обучения</summary>'+data.models.map(m=>'<p class="gap"><strong>'+m.name+'.</strong> '+m.method+'. '+m.detail+'</p>').join('')+'<div class="tablewrap gap"><table><thead><tr><th>Эпоха</th><th>MSE на обучении</th></tr></thead><tbody>'+t.loss.map(l=>'<tr><td>'+l.epoch+'</td><td>'+num(l.trainMSE,6)+'</td></tr>').join('')+'</tbody></table></div></details><a class="smalllink" download href="lab/train.py">Скачать код эксперимента</a></article>';
    function explain(){const row=series[Number($('fday').value)];$('fdetail').textContent='День '+row.day+'. Фактический NDVI '+num(row.actual,3)+', прогноз регрессии '+num(row.linear,3)+', прогноз гибридной модели '+num(row.hybrid,3)+'. Абсолютная ошибка гибридной модели — '+num(Math.abs(row.hybrid-row.actual),3)+'.';}$('fday').onchange=explain;explain();
  }
  if(page==='field'||[2,3,5].includes(step))routeView();
  if(home){
    const flight=document.createElement('div'),training=document.createElement('div');
    view.append(flight,training);
    let cockpit,lab;
    const activate=()=>{
      const learning=currentPage()==='learning';
      flight.hidden=learning;training.hidden=!learning;
      document.body.classList.toggle('cockpit-page',!learning);
      const hero=document.querySelector('.hero');
      hero.innerHTML=(learning?'<div class="kicker">Лаборатория ИИ</div>':'')+'<h1>'+(learning?'Обучение на столкновениях':'Полётная панель')+'</h1><p>'+(learning?'Соберите примеры в полёте, обучите классификатор и проверьте его на независимых сценах.':'Виртуальный агрополигон')+'</p>';
      document.title=hero.querySelector('h1').textContent+' · Агроконтур';
      document.querySelector('.crumb span:last-child').textContent=learning?'Обучение':'Кабина';
      document.querySelectorAll('#nav a').forEach(a=>{
        if(a.getAttribute('href')===(learning?'index.html#learning':'index.html'))a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      });
      if(learning){cockpit?.suspend();if(!lab)lab=window.CollisionLab.mount(training);}
      else if(cockpit)cockpit.resume();else cockpit=window.Cockpit.mount(flight);
      $('sidebar').classList.remove('open');$('menub').setAttribute('aria-expanded','false');
    };
    document.querySelector('.skip').onclick=e=>{e.preventDefault();const main=$('content');main.tabIndex=-1;main.focus();main.scrollIntoView();};
    document.addEventListener('click',e=>{
      if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      const href=e.target.closest('a')?.getAttribute('href');
      if(href!=='index.html'&&href!=='index.html#learning')return;
      e.preventDefault();
      const hash=href.endsWith('#learning')?'#learning':'#cockpit';
      if(location.hash!==hash)location.hash=hash;else activate();
    });
    activate();window.addEventListener('hashchange',()=>{activate();window.scrollTo(0,0);});
  }
  if(step===1)prep();if(step===4)detection();if(step===6)coords();if(step===7)decisions();
  if(page==='decision'){view.innerHTML='<div id="decision-lab"></div>'+ref(2);window.Decision.mount($('decision-lab'));}
  if(page==='ndvi'){window.Ndvi.mount(view,data);view.insertAdjacentHTML('beforeend',ref(3));}
})();
