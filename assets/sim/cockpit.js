/* Приборы отображают состояние локального трёхмерного мира. */
(() => {
  'use strict';
  const symbols={
    cam:'M3 6h12v12H3z M15 10l6-3v10l-6-3z',cube:'m12 2 9 5v10l-9 5-9-5V7z M3 7l9 6 9-6 M12 13v9',
    play:'m7 5 12 7-12 7z', pause:'M8 5v14 M16 5v14',reset:'M3 11a9 9 0 1 1 2 7 M3 4v7h7',
    enlarge:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',photo:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    signal:'M4 17v4 M9 13v8 M14 8v13 M19 3v18',log:'M4 5h2 M9 5h12 M4 12h2 M9 12h12 M4 19h2 M9 19h12',
    sliders:'M3 7h8 M15 7h6 M3 17h3 M10 17h11 M11 4v6 M7 14v6',ai:'M6 6h12v12H6z M9 2v4 M15 2v4 M9 18v4 M15 18v4 M2 9h4 M2 15h4 M18 9h4 M18 15h4 M9 9h6v6H9z',
    field:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',height:'M7 20V4l-3 3 M7 4l3 3 M14 19h7 M14 14h4 M14 9h7 M14 4h4',
    speed:'M3 17a9 9 0 1 1 18 0 M12 15l5-5 M5 19h14',x:'M5 5l14 14 M19 5 5 19',
    turnL:'M4 12l4-4 M4 12l4 4 M4 12h10a5 5 0 0 1 5 5',turnR:'M20 12l-4-4 M20 12l-4 4 M20 12H10a5 5 0 0 0-5 5'
  };
  const icon=(id)=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+symbols[id]+'"></path></svg>';
  const cameras={fpv:'С борта',chase:'За дроном',map:'Сверху'};
  const scenarios={tour:'Облёт фермы',contact:'Проверка столкновения',manual:'Ручной полёт'};
  const number=(x,p=1)=>Number.isFinite(x)?x.toLocaleString('ru-RU',{minimumFractionDigits:p,maximumFractionDigits:p}):'—';
  const clock=x=>[Math.floor(x/3600),Math.floor(x%3600/60),Math.floor(x%60)].map(n=>String(n||0).padStart(2,'0')).join(':');
  const bearing=x=>String(Math.round((x%360+360)%360)%360).padStart(3,'0');
  const directions=['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'];
  const cameraName={fpv:'Бортовая камера',chase:'Камера сопровождения',map:'Вид сверху'};
  const axisKeys={KeyW:'front',ArrowUp:'front',KeyS:'back',ArrowDown:'back',KeyA:'left',KeyD:'right',KeyQ:'yawL',ArrowLeft:'yawL',KeyE:'yawR',ArrowRight:'yawR',KeyR:'up',KeyF:'down'};
  function mount(root){
    const cameraTabs=Object.entries(cameras).map(([k,v])=>'<button type="button" data-camera="'+k+'" aria-pressed="'+(k==='fpv')+'">'+v+'</button>').join('');
    const control=(key,label,sign)=>'<button type="button" class="stick" data-drive="'+key+'" aria-label="'+label+'" title="'+label+'">'+sign+'</button>';
    root.innerHTML=`<div class="flight-layout">
      <section class="instrument feed" id="feedPanel"><div class="instrument-head"><h2>${icon('cam')} Видеоканал</h2><div class="camera-tabs" role="group" aria-label="Положение камеры">${cameraTabs}</div></div>
      <div class="flight-screen" id="sceneFrame"><canvas id="flightCanvas" tabindex="0" aria-label="Трёхмерное окружение виртуальной фермы. Ручные команды доступны с клавиатуры и экранных кнопок."></canvas>
        <div class="visor" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <div class="cmp" aria-hidden="true"><div id="headingTape"></div><strong id="headingValue">000°</strong></div>
        <div class="hud-alt" aria-hidden="true"><small>ВЫС</small><b id="altTape">—</b><span>м</span></div>
        <div class="hud-level" aria-hidden="true"><span></span><i></i><span></span></div>
        <div class="feed-caption"><span id="feedLabel"></span><span id="feedTime">00:00:00</span></div>
        <div id="contactFlag" class="contact-flag" hidden></div>
      </div><div class="feed-tools"><span class="feed-state" id="feedState"></span><label id="tiltGroup" class="gimbal">Наклон <input id="camTilt" type="range" min="-65" max="15" step="1" value="0" aria-label="Наклон бортовой камеры в градусах"><output for="camTilt" id="tiltValue">0°</output></label><div><button type="button" id="snap" title="Скачать кадр из 3D-сцены">${icon('photo')} Кадр</button><button type="button" id="expand" aria-label="Развернуть видеоканал" title="Развернуть видеоканал">${icon('enlarge')}</button></div></div></section>
      <div class="flight-side"><section class="instrument"><div class="instrument-head"><h2>${icon('signal')} Телеметрия</h2></div>
      <div class="gauges"><div><small>${icon('height')} Высота</small><strong><b id="alt">—</b> <em>м</em></strong></div><div><small>${icon('speed')} Скорость</small><strong><b id="vel">—</b> <em>м/с</em></strong></div></div>
      <dl class="readings"><div><dt>Курс</dt><dd id="az">—</dd></div><div><dt>Пройдено</dt><dd id="trav">—</dd></div><div><dt id="nearName">Ближайшая поверхность</dt><dd id="clearance">—</dd></div><div><dt>Столкновения</dt><dd id="contacts">0</dd></div></dl></section>
      <section class="instrument command"><div class="instrument-head"><h2>${icon('sliders')} Управление</h2></div><div class="command-inner">
        <label class="select-label">Сценарий<select id="flightMode">${Object.entries(scenarios).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></label>
        <p class="mode-help" id="modeHint"></p>
        <div class="flight-actions"><button type="button" class="btn primary" id="flightRun"></button><button type="button" class="btn" id="flightReset" title="Сбросить текущий прогон" aria-label="Сбросить текущий прогон">${icon('reset')}</button></div>
      </div></section></div></div>
      <section class="instrument manual" id="manualPad" hidden><div class="instrument-head"><h2>Ручное управление</h2><span class="dim">Удерживайте клавишу или кнопку</span></div><div class="manual-groups">
      <div><b>Перемещение</b><div class="pad-btns">${control('left','Влево (A)','A · влево')}${control('front','Вперёд (W)','W · вперёд')}${control('back','Назад (S)','S · назад')}${control('right','Вправо (D)','D · вправо')}</div></div>
      <div><b>Поворот</b><div class="pad-btns">${control('yawL','Поворот влево (Q)',icon('turnL')+' Q')}${control('yawR','Поворот вправо (E)',icon('turnR')+' E')}</div></div>
      <div><b>Высота</b><div class="pad-btns">${control('up','Выше (R)','R · выше')}${control('down','Ниже (F)','F · ниже')}</div></div></div></section>
      <div class="flight-bottom"><section class="instrument logs"><div class="instrument-head"><h2>${icon('log')} Журнал полёта</h2><span class="dim" id="logTotal"></span></div><ol id="flightJournal" aria-label="События текущей сессии"></ol></section>
      <section class="instrument learning-link"><div class="instrument-head"><h2>${icon('ai')} Обучение на столкновениях</h2></div><div class="link-inner"><dl class="readings"><div><dt>Примеры полётов</dt><dd id="liveCount">0</dd></div><div><dt>Оценка контакта</dt><dd id="risk">Модель не обучена</dd></div></dl><a class="btn" href="index.html#learning">Открыть обучение</a></div></section></div>
      <div class="mission-link"><div>${icon('field')} <strong>Полевое обследование</strong><span>Семь этапов, блок-схема и NDVI</span></div><a href="field.html">К карте участка</a></div>`;
    const $=id=>document.getElementById(id);
    const canvas=$('flightCanvas');
    const world=window.SimWorld.create(canvas);
    let scenario='tour',camera='fpv',tilt=0,playing=false,first=true,raf=0,last=0,previousContacts=0,expanded=false;
    let frameTimer=0,lastInstruments=0;
    const down=new Set(),pointers=new Map(),buttonKeys=new Set(),messages=[];
    function log(text,t=world.state().time,kind='info'){
      messages.unshift({text,t,kind});if(messages.length>45)messages.pop();
      $('logTotal').textContent='Записей: '+messages.length;
      const list=$('flightJournal');list.replaceChildren();
      for(const m of messages){const li=document.createElement('li'),time=document.createElement('time'),message=document.createElement('span');li.className=m.kind;time.textContent=clock(m.t);message.textContent=m.text;li.append(time,message);list.append(li);}
      list.scrollTop=0;
    }
    function updateMode(){
      $('manualPad').hidden=scenario!=='manual';$('flightMode').value=scenario;
      $('modeHint').textContent={tour:'Демонстрационный маршрут над учебной фермой.',contact:'Прямой прогон к ангару для проверки контакта.',manual:'WASD — движение, Q/E — поворот, R/F — высота.'}[scenario];
    }
    function refresh(s=world.state()){
      const heading=Number.isFinite(s.heading)?s.heading:0;
      $('alt').textContent=number(s.height);$('vel').textContent=number(s.speed);$('az').textContent=bearing(heading)+'° · '+directions[(Math.round(heading/45)%8+8)%8];$('trav').textContent=number(s.distance)+' м';
      $('clearance').textContent=Number.isFinite(s.near)?number(Math.max(0,s.near),2)+' м':'—';
      $('nearName').textContent=s.nearest?'Зазор · '+s.nearest:'Ближайшая поверхность';
      $('contacts').textContent=s.contacts;$('contacts').classList.toggle('hot',s.contacts>0);
      $('altTape').textContent=number(s.height);$('headingValue').textContent=bearing(heading)+'°';$('feedTime').textContent=clock(s.time);
      const base=Math.round(heading/15)*15,delta=heading-base;
      const tape=$('headingTape');tape.style.setProperty('--tape-offset',(-delta*2.3)+'px');tape.replaceChildren();
      for(let n=-3;n<=3;n++){const value=(base+n*15+720)%360,span=document.createElement('span');span.textContent=value%90===0?['С','В','Ю','З'][value/90]:String(value).padStart(3,'0');tape.append(span);}
      const flag=$('contactFlag');flag.hidden=!s.contacts||(!s.finished && s.time-(s.lastContactTime??0)>2);
      if(!flag.hidden)flag.textContent='Контакт · '+(s.lastContact||'Препятствие');
      $('feedLabel').textContent=cameraName[camera];$('feedState').textContent=s.finished?(s.contacts?'Остановлен при контакте':'Прогон завершён'):playing?'Идёт симуляция':first?'Готов к запуску':'Пауза';
      $('feedState').className='feed-state '+(playing?'running':s.contacts?'warning':'');
      const run=$('flightRun'), action=playing?'pause':s.finished?'replay':first?'start':'resume';
      if(run.dataset.action!==action){run.dataset.action=action;run.innerHTML=icon(playing?'pause':'play')+' '+({pause:'Пауза',replay:'Повторить',start:'Запустить',resume:'Продолжить'})[action];}
      const lab=window.CollisionLab, info=lab.state();
      $('liveCount').textContent=info.liveCount;
      const result=info.trained&&s.lastAttempt?lab.predict(s.lastAttempt):null;
      $('risk').textContent=result?number(result.probability*100,0)+' %':info.trained?'Нет наблюдения':'Модель не обучена';
      $('risk').title='Оценка классификатора для последнего проверенного перемещения';
    }
    function eraseInput(){down.clear();pointers.clear();buttonKeys.clear();root.querySelectorAll('.stick.on').forEach(b=>b.classList.remove('on'));}
    function stop(){playing=false;cancelAnimationFrame(raf);last=0;frameTimer=0;eraseInput();}
    function input(){
      const names=new Set([...Array.from(down,k=>axisKeys[k]),...pointers.values(),...buttonKeys]);
      const direction=(a,b)=>Number(names.has(a))-Number(names.has(b));
      return {forward:direction('front','back'),side:direction('right','left'),turn:direction('yawR','yawL'),lift:direction('up','down')};
    }
    function frame(now){
      if(!playing)return;
      const dt=last?Math.max(0,Math.min((now-last)/1000,.16)):0;last=now;frameTimer+=dt;
      // Фиксированный шаг отделяет контакт и траекторию от частоты отрисовки.
      const command=input();
      while(frameTimer>=1/60){const state=world.advance(1/60,command);frameTimer-=1/60;if(state.finished)break;}
      world.render();const s=world.state();
      if(s.contacts>previousContacts){log('Контакт с препятствием: '+(s.lastContact||'объект')+'.',s.time,'warning');previousContacts=s.contacts;}
      if(s.finished){stop();log(s.contacts?'Движение остановлено. Образец контакта зарегистрирован.':'Облёт завершён.',s.time,s.contacts?'warning':'info');refresh(s);return;}
      if(now-lastInstruments>=180){refresh(s);lastInstruments=now;}
      raf=requestAnimationFrame(frame);
    }
    function start(){
      if(playing)return;
      if(world.state().finished){world.reset(scenario);world.setView(camera);previousContacts=0;first=true;}
      playing=true;last=0;first=false;frameTimer=0;log('Запущен сценарий «'+scenarios[scenario]+'».');refresh();raf=requestAnimationFrame(frame);
    }
    function toggle(){if(playing){stop();log('Полёт поставлен на паузу.');refresh();}else start();}
    function reset(){stop();first=true;previousContacts=0;tilt=0;$('camTilt').value=0;$('tiltValue').textContent='0°';world.reset(scenario);world.setView(camera);world.setTilt(tilt);world.render();refresh();}
    $('flightMode').onchange=e=>{scenario=e.target.value;reset();updateMode();log('Выбран сценарий «'+scenarios[scenario]+'».');};
    $('flightReset').onclick=()=>{reset();log('Начальное положение восстановлено.');};$('flightRun').onclick=toggle;
    root.querySelectorAll('[data-camera]').forEach(b=>b.onclick=()=>{camera=b.dataset.camera;root.querySelectorAll('[data-camera]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('tiltGroup').hidden=camera!=='fpv';world.setView(camera);world.setTilt(tilt);world.render();refresh();log('Камера: '+cameras[camera]+'.');});
    $('camTilt').oninput=e=>{tilt=Number(e.target.value);world.setTilt(tilt);$('tiltValue').textContent=tilt+'°';world.render();};
    const isForm=el=>el?.closest('input,select,textarea,[contenteditable="true"]');
    window.addEventListener('keydown',e=>{
      if(root.hidden||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||isForm(e.target))return;
      if(e.key==='Escape'&&expanded){setExpanded(false);return;}
      if(scenario!=='manual'||!axisKeys[e.code]||!playing)return;
      down.add(e.code);e.preventDefault();
    });
    window.addEventListener('keyup',e=>down.delete(e.code));
    root.querySelectorAll('[data-drive]').forEach(b=>{
      function press(){if(!playing)start();b.classList.add('on');}
      function release(){if(![...pointers.values(),...buttonKeys].includes(b.dataset.drive))b.classList.remove('on');}
      b.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);press();pointers.set(e.pointerId,b.dataset.drive);};
      b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{pointers.delete(e.pointerId);release();};
      b.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();press();buttonKeys.add(b.dataset.drive);}};
      b.onkeyup=e=>{if(e.key===' '||e.key==='Enter'){buttonKeys.delete(b.dataset.drive);release();}};
      b.onblur=()=>{buttonKeys.delete(b.dataset.drive);release();};
    });
    function setExpanded(flag){
      expanded=flag;$('feedPanel').classList.toggle('expanded',flag);document.body.classList.toggle('feed-max',flag);
      $('expand').setAttribute('aria-label',flag?'Свернуть видеоканал':'Развернуть видеоканал');$('expand').title=$('expand').getAttribute('aria-label');$('expand').innerHTML=icon(flag?'x':'enlarge');$('expand').setAttribute('aria-pressed',String(flag));world.render();
    }
    $('expand').onclick=()=>setExpanded(!expanded);
    $('snap').onclick=()=>{world.render();canvas.toBlob(blob=>{if(!blob){log('Браузеру не удалось сохранить кадр.');return;}const link=document.createElement('a'),url=URL.createObjectURL(blob);link.href=url;link.download='Агроконтур-'+camera+'-'+clock(world.state().time).replaceAll(':','-')+'.png';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);log('Кадр камеры сохранён в PNG.');},'image/png');};
    function suspend(){eraseInput();if(playing){stop();log('Пауза при потере фокуса.');refresh();}}
    window.addEventListener('blur',suspend);document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
    new ResizeObserver(()=>world.render()).observe(canvas);
    window.addEventListener('pagehide',()=>{stop();});
    window.addEventListener('pageshow',e=>{if(e.persisted){refresh();world.render();}});
    reset();updateMode();log('Полигон загружен. Готов сценарий «Облёт фермы».');
    return {suspend(){if(expanded)setExpanded(false);if(playing){stop();log('Пауза при переходе в лабораторию.');refresh();}},resume(){world.render();refresh();}};
  }
  window.Cockpit={mount};
})();
