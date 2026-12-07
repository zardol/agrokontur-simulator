/* Виртуальный практикум: классификация контакта для одного заданного перемещения. */
(() => {
  "use strict";
  const MODEL_KEY = "agrolab:collision:model:v1";
  const LIVE_KEY = "agrolab:collision:observations:v1";
  const AXES = ["x", "y", "z"];
  const TRAIN_SCENES = 24, TEST_SCENES = 8, PER_SCENE = 24, LIVE_CAP = 160;
  const CUTOFF = 0.5, DIM = 5;
  const bound = (v, a, b) => Math.max(a, Math.min(b, v));
  const sigmoid = v => 1 / (1 + Math.exp(-bound(v, -35, 35)));
  const num = (v, digits = 2) => Number(v).toLocaleString("ru-RU", {maximumFractionDigits: digits, minimumFractionDigits: digits});
  let partition, model, tested = false, live = [], storageAvailable = true;

  function read(key) {
    try { return JSON.parse(window.localStorage.getItem(key) || "null"); }
    catch (_) { storageAvailable = false; return null; }
  }
  function save(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) { storageAvailable = false; return false; }
  }
  function notify(type) {
    if (typeof document !== "undefined") document.dispatchEvent(new CustomEvent("collision-lab:" + type));
  }
  function restoreModel() {
    const stored = read(MODEL_KEY);
    const candidate = stored && stored.model;
    if (candidate && ["weights","mean","scale"].every(key =>
      Array.isArray(candidate[key]) && candidate[key].length === DIM && candidate[key].every(Number.isFinite)) &&
      candidate.scale.every(s => s > 0) && Number.isFinite(candidate.bias) &&
      Array.isArray(candidate.history) && candidate.history.length > 0 &&
      candidate.history.every(Number.isFinite) && Number.isInteger(candidate.epochs)) {
      model = candidate; tested = Boolean(stored.tested);
    } else { model = null; tested = false; }
  }
  function restoreLive() {
    const stored = read(LIVE_KEY);
    if (Array.isArray(stored)) live = stored.filter(row =>
      typeof row.id === "string" && (row.y === 0 || row.y === 1) &&
      Array.isArray(row.x) && row.x.length === DIM && row.x.every(Number.isFinite)
    ).slice(-2 * LIVE_CAP);
    else if (storageAvailable) live = [];
  }
  restoreModel();
  restoreLive();
  if (typeof window.addEventListener === "function") window.addEventListener("storage", event => {
    if (event.key === MODEL_KEY || event.key === null) { restoreModel(); notify("model"); }
    if (event.key === LIVE_KEY || event.key === null) { restoreLive(); notify("samples"); }
  });

  function valid(input) {
    if (!input || !input.box || !Number.isFinite(input.radius) || input.radius <= 0) return false;
    return AXES.every(k => input.start && input.end && input.box.min && input.box.max &&
      [input.start[k], input.end[k], input.box.min[k], input.box.max[k]].every(Number.isFinite) &&
      input.box.min[k] <= input.box.max[k]);
  }
  // Пересечение отрезка с расширенным AABB по трём интервалам времени.
  function geometryHit(input) {
    let near = 0, far = 1;
    for (const axis of AXES) {
      const lo = input.box.min[axis] - input.radius;
      const hi = input.box.max[axis] + input.radius;
      const a = input.start[axis], delta = input.end[axis] - a;
      if (Math.abs(delta) < 1e-12) {
        if (a < lo || a > hi) return false;
        continue;
      }
      const t1 = (lo - a) / delta, t2 = (hi - a) / delta;
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
      if (near > far) return false;
    }
    return true;
  }
  function features(input) {
    // Три выборочных расстояния. Эталон проверяет весь отрезок отдельно.
    const distance = t => Math.max(...AXES.map(k => {
      const p = input.start[k] + t * (input.end[k] - input.start[k]);
      return Math.max(input.box.min[k] - p, p - input.box.max[k]) / input.radius - 1;
    }));
    const a = distance(0), b = distance(0.5), c = distance(1);
    const length = Math.hypot(...AXES.map(k => input.end[k] - input.start[k])) / input.radius;
    return [Math.min(a, b, c), a, b, c, length].map(v => bound(v, -8, 8));
  }
  function makeRandom(seed) {
    let s = seed >>> 0;
    return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function makeScene(seed, index) {
    const random = makeRandom(seed), between = (a,b) => a + (b-a) * random();
    const center = {}, half = {}, box = {min:{},max:{}};
    for (const k of AXES) {
      center[k] = between(-15,15);
      half[k] = between(0.45,4);
      box.min[k] = center[k] - half[k];
      box.max[k] = center[k] + half[k];
    }
    const rows = [], counts = [0,0];
    while (rows.length < PER_SCENE) {
      const radius = between(0.18,0.8), start = {}, end = {};
      const axis = AXES[Math.floor(random()*3)], side = random() < .5 ? -1 : 1;
      const speed = between(.10,6.5) * radius;
      for (const k of AXES) {
        if (k === axis) {
          start[k] = center[k] + side * (half[k] + radius * between(1.005,4.6));
          end[k] = start[k] - side * speed * between(-.2,1.9);
        } else {
          start[k] = center[k] + between(-1.35,1.35) * (half[k]+radius);
          end[k] = start[k] + between(-1.65,1.65) * speed;
        }
      }
      const input = {radius, box, start, end}, y = Number(geometryHit(input));
      if (counts[y] >= PER_SCENE/2) continue;
      counts[y]++;
      // Эталон и признаки вычисляются разными процедурами.
      rows.push({x:features(input), y, scene:index, position:rows.length+1});
    }
    return rows;
  }
  function data() {
    if (!partition) {
      const train = [], test = [];
      for (let i=0; i<TRAIN_SCENES; i++) train.push(...makeScene(151001+7919*i,i+1));
      for (let i=0; i<TEST_SCENES; i++) test.push(...makeScene(910019+6151*i,i+1));
      partition = {train,test};
    }
    return partition;
  }
  function record(input) {
    if (!valid(input) || typeof input.hit !== "boolean" || typeof input.episodeId !== "string" ||
      input.episodeId.trim().length === 0 || input.episodeId.length > 180) return false;
    if (storageAvailable) restoreLive();
    if (live.some(r => r.id === input.episodeId)) return false;
    const y = Number(input.hit);
    if (live.filter(row => row.y === y).length >= LIVE_CAP) live.splice(live.findIndex(row => row.y === y),1);
    live.push({id:input.episodeId,x:features(input),y});
    save(LIVE_KEY,live); notify("samples");
    return true;
  }
  function score(m,x) {
    let logit = m.bias;
    for (let i=0;i<DIM;i++) logit += m.weights[i] * (x[i]-m.mean[i])/m.scale[i];
    return sigmoid(logit);
  }
  function predict(input) {
    if (!model || !valid(input)) return null;
    const probability = score(model,features(input));
    return {probability,contact:probability >= CUTOFF,threshold:CUTOFF};
  }
  function initialize(epochs) {
    if (storageAvailable) restoreLive();
    const rows = data().train.concat(live), n = rows.length, mean = Array(DIM).fill(0), scale = Array(DIM).fill(0);
    for (const row of rows) row.x.forEach((v,i) => { mean[i] += v/n; });
    for (const row of rows) row.x.forEach((v,i) => { scale[i] += (v-mean[i])**2/n; });
    scale.forEach((v,i) => { scale[i] = Math.max(.0001,Math.sqrt(v)); });
    const positives = rows.reduce((sum,r) => sum+r.y,0);
    const samples = rows.map(r => ({x:r.x.map((v,i) => (v-mean[i])/scale[i]), y:r.y,
      mass:r.y ? .5/positives : .5/(n-positives)}));
    return {candidate:{bias:0,weights:Array(DIM).fill(0),mean,scale,epochs,history:[],trainCount:n,
      liveCount:live.length,liveHits:live.filter(r=>r.y===1).length},samples};
  }
  function epoch(job) {
    const m = job.candidate, grad = Array(DIM).fill(0);
    let gradBias = 0;
    for (const row of job.samples) {
      let logit = m.bias;
      for (let i=0;i<DIM;i++) logit += m.weights[i]*row.x[i];
      const error = (sigmoid(logit)-row.y)*row.mass;
      gradBias += error;
      for (let i=0;i<DIM;i++) grad[i] += error*row.x[i];
    }
    const rate=.6;
    m.bias -= rate*gradBias;
    for (let i=0;i<DIM;i++) m.weights[i] -= rate*(grad[i]+.0005*m.weights[i]);
    let loss=0;
    for (const row of job.samples) {
      let logit=m.bias;
      for(let i=0;i<DIM;i++) logit+=m.weights[i]*row.x[i];
      const p=bound(sigmoid(logit),1e-12,1-1e-12);
      loss -= row.mass*(row.y ? Math.log(p) : Math.log(1-p));
    }
    m.history.push(loss);
  }
  function commit(candidate) {
    model=candidate; tested=false;
    save(MODEL_KEY,{model,tested}); notify("model");
  }
  function evaluate(m) {
    let tp=0,tn=0,fp=0,fn=0;
    const cases=data().test.map(row => {
      const p=score(m,row.x), predicted=Number(p>=CUTOFF);
      if (row.y && predicted) tp++;
      else if (!row.y && !predicted) tn++;
      else if (predicted) fp++;
      else fn++;
      return {scene:row.scene,position:row.position,y:row.y,p,predicted};
    });
    return {tp,tn,fp,fn,f1:2*tp/(2*tp+fp+fn||1),accuracy:(tp+tn)/cases.length,cases};
  }
  function test() {
    if (!model) return null;
    tested=true; save(MODEL_KEY,{model,tested}); notify("test"); return evaluate(model);
  }
  function reset() {
    model=null; tested=false; save(MODEL_KEY,null); notify("model");
  }
  function state() {
    return {trained:Boolean(model),tested,epochs:model?.epochs || 0,liveCount:live.length,
      liveHits:live.filter(r => r.y === 1).length,trainCount:data().train.length+live.length,
      testCount:data().test.length,modelTrainCount:model?.trainCount || 0};
  }
  function train(options={}) {
    const epochs=Number(options.epochs ?? 80);
    if (!Number.isInteger(epochs) || epochs<1 || epochs>400) throw new RangeError("Допустимо от 1 до 400 эпох.");
    const job=initialize(epochs);
    for(let i=0;i<epochs;i++) epoch(job);
    commit(job.candidate);
    return {epochs,loss:model.history.at(-1),trainCount:model.trainCount};
  }
  function lossPlot(history) {
    if (!history.length) return '<div class="cl-nochart">После обучения здесь появится кривая ошибки.</div>';
    const W=440,H=132,x0=38,y0=9,r=11,b=23;
    const hi=Math.ceil(Math.max(.7,...history)*10)/10;
    const px=i=>x0 + i/(Math.max(1,history.length-1))*(W-x0-r);
    const py=v=>y0+(1-v/hi)*(H-y0-b);
    const path=history.map((loss,i)=>(i?"L":"M")+px(i).toFixed(1)+" "+py(loss).toFixed(1)).join(" ");
    const ticks=[0,hi/2,hi].map(v=>'<line x1="'+x0+'" x2="'+(W-r)+'" y1="'+py(v)+'" y2="'+py(v)+'"/><text x="1" y="'+(py(v)+4)+'">'+num(v,2)+'</text>').join("");
    return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Кросс-энтропия по эпохам"><g class="cl-ticks">'+ticks+
      '<text x="'+x0+'" y="'+(H-2)+'">1</text><text x="'+(W-r)+'" text-anchor="end" y="'+(H-2)+'">'+history.length+' эпох</text></g>'+
      '<path d="'+path+'" fill="none" stroke="var(--cl-teal)" stroke-width="3"/>'+
      '<circle cx="'+px(history.length-1)+'" cy="'+py(history.at(-1))+'" r="3" fill="var(--cl-teal)"/></svg>';
  }

  function mount(container) {
    if (typeof container === "string") container=document.querySelector(container);
    if (!container) throw new TypeError("Не найден контейнер практикума.");
    if (typeof container.__collisionDispose === "function") container.__collisionDispose();
    let running=null, animation=0, sampleIndex=0, pendingHint="";
    container.classList.add("collision-lab");
    container.innerHTML=`
      <div class="cl-workbench">
        <section class="cl-card cl-training"><div class="cl-kicker">Модель контакта</div>
          <h2>Обучение классификатора</h2>
          <p>Модель получает начало и конец заданного перемещения рядом с одним препятствием. Цель — оценить, пересечёт ли виртуальный объект его границу.</p>
          <dl class="cl-data"><div><dt>Для обучения</dt><dd data-cl="ntrain">—</dd></div><div><dt>Для теста</dt><dd data-cl="ntest">—</dd></div><div><dt>Из ваших полётов</dt><dd data-cl="nlive">—</dd></div></dl>
          <p class="cl-small" data-cl="livehelp"></p>
          <label class="cl-param">Число эпох <select data-cl="epochs"><option value="20">20</option><option value="80" selected>80</option><option value="180">180</option></select></label>
          <div class="cl-buttons"><button type="button" class="cl-primary" data-cl="train">Обучить модель</button><button type="button" data-cl="reset">Сбросить модель</button></div>
          <p class="cl-status" role="status" data-cl="status"></p>
        </section>
        <section class="cl-card cl-chart"><div class="cl-kicker">Сходимость</div><h2>Ошибка обучения</h2>
          <p>Кросс-энтропия учитывает оба класса с равным весом. Меньшее значение означает более точные оценки на обучающих примерах.</p>
          <div data-cl="plot"></div><div class="cl-caption" data-cl="change"></div>
        </section>
      </div>
      <section class="cl-card cl-validation"><div class="cl-testhead"><div><div class="cl-kicker">Независимая проверка</div><h2>Тестовые сцены</h2></div><button type="button" data-cl="test">Проверить модель</button></div>
        <p>Восемь сцен целиком зарезервированы для теста. Их примеры не участвуют в обучении и вычислении масштаба признаков. Порог решения фиксирован на 0,50.</p>
        <div data-cl="results"></div>
      </section>
      <details class="cl-method"><summary>Как устроен эксперимент</summary>
        <p>Генератор создаёт 24 обучающие и 8 тестовых сцен с разными начальными значениями. В каждой сцене 24 перемещения, поровну с контактом и без него. Для каждого отрезка эталон вычисляется непрерывной проверкой пересечения по трём осям. Корпус задан кубическим коллайдером, размер препятствия увеличен на полуширину корпуса.</p>
        <p>Логистическая регрессия использует пять признаков: нормированные зазоры в начале, середине и конце перемещения, минимум этих трёх зазоров и длину перемещения. Положительный зазор означает расстояние до расширенной границы, отрицательный — положение внутри. Три пробные точки могут пропустить касание между ними. Порог преобразует оценку модели в класс.</p>
        <p>Модель начинает каждое обучение с нулевых весов. Нормализация и обновление весов используют только обучающую выборку. Из кабины добавляются до 160 последних эпизодов каждого класса. Новые наблюдения влияют на модель после повторного обучения. После сброса собранные эпизоды сохраняются.</p></details>`;
    const el=k=>container.querySelector('[data-cl="'+k+'"]');
    const listen=(k,fn)=>el(k).addEventListener("click",fn);
    const root=container.firstElementChild;
    const onChange=()=>{
      if(!root.isConnected || !container.contains(root)) { destroy(); return; }
      if(!running) refresh();
    };
    function resultView() {
      if (!model || !tested || running) {
        el("results").innerHTML='<div class="cl-placeholder">'+(model && !running ? "Нажмите «Проверить модель», чтобы измерить качество на отложенных сценах." : "После обучения здесь появятся метрики независимой проверки.")+'</div>';
        return;
      }
      const e=evaluate(model);
      const failures=e.cases.filter(row => row.y!==row.predicted);
      const browse=failures.length ? failures : e.cases;
      const row=browse[sampleIndex % browse.length];
      el("results").innerHTML=`<div class="cl-metrics">
        <div><span>F1 контакта</span><strong>${num(e.f1,3)}</strong></div>
        <div><span>Точность</span><strong>${num(e.accuracy*100,1)} %</strong></div>
        <div><span>Пропуски</span><strong>${e.fn}</strong></div>
        <div><span>Ложные тревоги</span><strong>${e.fp}</strong></div></div>
        <div class="cl-detail"><div><h3>Матрица ошибок</h3>
          <table><caption>Число эпизодов. Строки — эталон, столбцы — прогноз.</caption><thead><tr><th scope="col">Эталон</th><th scope="col">Контакт</th><th scope="col">Свободно</th></tr></thead>
          <tbody><tr><th scope="row">Контакт</th><td class="cl-ok">${e.tp}</td><td>${e.fn}</td></tr>
          <tr><th scope="row">Свободно</th><td>${e.fp}</td><td class="cl-ok">${e.tn}</td></tr></tbody></table></div>
          <div class="cl-case"><h3>${failures.length ? "Разбор ошибки" : "Разбор результата"}</h3>
            <p>Сцена Т${String(row.scene).padStart(2,"0")} · эпизод ${row.position}. Оценка контакта <b>${num(row.p*100,1)} %</b>.</p>
            <p>Эталон — ${row.y ? "контакт" : "свободное перемещение"}. Прогноз — ${row.predicted ? "контакт" : "свободное перемещение"}.</p>
            <button type="button" data-cl="nextcase" ${browse.length<2 ? "disabled" : ""}>Следующий пример</button></div></div>`;
      el("nextcase").addEventListener("click",()=>{sampleIndex++;resultView();});
    }
    function refresh() {
      const s=state(), snapshot=running ? running.candidate : model;
      el("ntrain").textContent=s.trainCount; el("ntest").textContent=s.testCount; el("nlive").textContent=s.liveCount;
      el("livehelp").textContent="Из кабины: контакты — "+s.liveHits+", свободные перемещения — "+(s.liveCount-s.liveHits)+".";
      el("train").disabled=Boolean(running); el("epochs").disabled=Boolean(running);
      el("reset").disabled=!model&&!running; el("test").disabled=!model||Boolean(running);
      const history=snapshot?.history || [];
      el("plot").innerHTML=lossPlot(history);
      el("change").textContent=history.length ? "Первая эпоха: "+num(history[0],3)+" · Последняя: "+num(history.at(-1),3) : "";
      if(running) el("status").textContent="Обучение: "+history.length+" из "+snapshot.epochs+" эпох.";
      else {
        const base=model ? "Модель обучена: "+model.epochs+" эпох, "+model.trainCount+" примеров." : "Модель ожидает обучения.";
        el("status").textContent=(pendingHint || base)+(storageAvailable?"":" Хранилище недоступно: данные действуют на этой странице.");
      }
      resultView();
    }
    listen("train",()=>{
      pendingHint=""; sampleIndex=0; running=initialize(Number(el("epochs").value)); refresh();
      function advance() {
        if(!running) return;
        if(!root.isConnected || !container.contains(root)) { destroy(); return; }
        for(let i=0;i<5&&running.candidate.history.length<running.candidate.epochs;i++) epoch(running);
        if(running.candidate.history.length===running.candidate.epochs) {
          const finished=running.candidate; running=null; commit(finished); refresh(); return;
        }
        refresh(); animation=requestAnimationFrame(advance);
      }
      animation=requestAnimationFrame(advance);
    });
    listen("reset",()=>{
      cancelAnimationFrame(animation); running=null; pendingHint="Модель сброшена. Собранные эпизоды сохранены."; reset(); refresh();
    });
    listen("test",()=>{sampleIndex=0;pendingHint="Проверка завершена на "+data().test.length+" отложенных эпизодах.";test();refresh();});
    const events=["model","samples","test"];
    events.forEach(type=>document.addEventListener("collision-lab:"+type,onChange));
    function destroy() {
      cancelAnimationFrame(animation); running=null;
      events.forEach(type=>document.removeEventListener("collision-lab:"+type,onChange));
      delete container.__collisionDispose;
    }
    container.__collisionDispose=destroy;
    refresh(); return {destroy};
  }
  window.CollisionLab=Object.freeze({mount,record,predict,state,train,test,reset});
})();
