/* Практикум к рисунку 2. Все состояния принадлежат одному учебному прогону. */
(function (global) {
  'use strict';

  const presets = [
    { id: 'missing', name: 'Нет кадра', subtitle: 'Пропуск чтения' },
    { id: 'clear', name: 'Штатный кадр', subtitle: 'Ровная текстура' },
    { id: 'anomaly', name: 'Аномалия', subtitle: 'Перепад яркости' },
    { id: 'marker', name: 'Полевая метка', subtitle: 'Объект на кадре' }
  ];
  const captions = {
    start: 'Запуск потока', read: 'Получение кадра', frame: 'Проверка кадра',
    retry: 'Переход к следующему кадру', detect: 'Обнаружение объектов', texture: 'Проверка текстуры',
    gps: 'Чтение координат', event: 'Проверка события', packet: 'Формирование сообщения',
    branch: 'Выбор действия', report: 'Запись сообщения', handle: 'Выбор делянки',
    model: 'Анализ CNN–LSTM + EKF', decide: 'Решение по прогнозу', adapt: 'Настройка съёмки',
    feedback: 'Обратная связь', unavailable: 'Проверка архива'
  };
  const finishText = {
    RETRY: 'Повторить чтение', NEXT: 'Следующий кадр', REPORT: 'Записать аномалию',
    FEEDBACK: 'Обновить режим съёмки', NO_MODEL: 'Запросить данные модели'
  };
  const textureThreshold = 60;
  const photoThreshold = 0.35;
  const number = (value, digits = 3) => Number(value).toLocaleString('ru-RU', {
    minimumFractionDigits: digits, maximumFractionDigits: digits
  });
  const esc = (value) => String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);

  function buildFrame(id, data) {
    if (id === 'missing') return null;
    // Условная матрица интенсивностей 6 × 6, шкала 0…255.
    const pixels = Array.from({ length: 36 }, (_, i) => 99 + (i * 5) % 13);
    if (id === 'anomaly') pixels.splice(14, 3, 188, 203, 193);
    const archive = id === 'marker' ? data?.detection : data?.detection?.negative;
    const hasArchive = Array.isArray(archive?.boxes);
    const mask = Array(36).fill(0);
    if (id === 'marker') [14, 15, 20, 21].forEach(i => { mask[i] = 1; });
    return { pixels, mask, gps: [44.8502, 65.5003],
      detector: hasArchive ? 'archive' : 'mask',
      boxes: hasArchive ? archive.boxes : null,
      archive: hasArchive ? archive : null };
  }

  function countObjects(frame) {
    if (frame.detector === 'archive') return frame.boxes.length;
    return Number(frame.mask.filter(Boolean).length >= 4);
  }
  function textureRange(pixels) {
    return Math.max(...pixels) - Math.min(...pixels);
  }
  function getEpisode(data) {
    const valid = (data?.forecast || []).filter(p =>
      ['cnn', 'hybrid', 'actual', 'observed'].every(k => Number.isFinite(p[k])));
    return valid.find(p => Math.abs(p.hybrid - p.cnn) >= 0.001) || valid[0];
  }
  function cameraPeriod(ndvi, threshold) {
    return ndvi < threshold ? 2 : 5;
  }
  function step(id, input, code, explanation, output, result) {
    return { id, input, code, explanation, output, result };
  }
  function* iterate(id, data, overrides = {}) {
    if (!presets.some(item => item.id === id)) throw Error('Неизвестный пример');
    const sample = buildFrame(id, data);
    const stream = [sample];
    yield step('start', 'Один учебный пакет', 'const stream = [sample];',
      'Открываем конечный поток из одного пакета. Каждый пример показывает один цикл обработки.', 'Поток открыт · 1 пакет');
    const frame = stream.shift();
    yield step('read', 'Поток · 1 пакет', 'const frame = stream.shift();',
      'Извлекаем следующий пакет из потока. Потерю кадра моделирует пустое значение null.',
      frame ? 'Получен кадр · 6 × 6 значений яркости' : 'Получено значение null');
    yield step('frame', frame ? 'Кадр получен' : 'frame = null', 'if (!frame) { /* повторить чтение */ }',
      'Проверяем наличие кадра до обращения к пикселям и координатам.', frame ? 'Кадр доступен → обнаружение объектов' : 'Кадр отсутствует → повтор чтения');
    if (!frame) {
      yield step('retry', 'Кадр отсутствует', 'return "RETRY";',
        'В непрерывном потоке здесь стоит continue. В тесте завершаем один цикл и возвращаем команду повторного чтения.', 'RETRY · повторить чтение', 'RETRY');
      return;
    }
    const objects = countObjects(frame);
    yield step('detect', frame.detector === 'archive' ? 'YOLOv8n · тестовый кадр ' + frame.archive.frameId : 'Маска учебной метки · 36 элементов',
      countObjects.toString(),
      frame.detector === 'archive'
        ? 'Считаем рамки, сохранённые при прогоне YOLOv8n по кадру из отложенной выборки. Изображение с результатом доступно во входных данных ниже.'
        : 'Для автономного примера считаем четыре отмеченные соседние ячейки одной меткой. Это резервный учебный детектор.',
      'Объектов на кадре: ' + objects + (frame.boxes?.length ? ' · оценка уверенности: ' + number(frame.boxes[0].score, 3) : ''));
    const spread = textureRange(frame.pixels);
    const threshold = overrides.threshold ?? textureThreshold;
    const anomaly = spread > threshold;
    yield step('texture', 'Яркость: от ' + Math.min(...frame.pixels) + ' до ' + Math.max(...frame.pixels) + ' из 255',
      textureRange.toString() + '\nconst anomaly = spread > threshold;',
      'Вычитаем минимум яркости из максимума. Для этого учебного набора диапазон выше ' + threshold + ' уровней означает неоднородную текстуру.',
      'Перепад ' + spread + ' · ' + (anomaly ? 'обнаружена аномалия' : 'в пределах порога'));
    const coordinates = frame.gps;
    const location = coordinates.map(x => number(x, 4) + '°').join(', ');
    yield step('gps', 'Имитация GPS · учебный пакет', 'const coordinates = frame.gps;',
      'Берём широту и долготу из пакета симуляции. Они будут записаны вместе с наблюдением.', location);
    const event = objects > 0 || anomaly;
    yield step('event', 'Объекты: ' + objects + ' · аномалия: ' + (anomaly ? 'да' : 'нет'), 'const event = objects > 0 || anomaly;',
      'Для события достаточно любого из двух признаков. Если нет обоих, обработка кадра завершена.',
      event ? 'Есть событие → сформировать сообщение' : 'Событий нет → следующий кадр');
    if (!event) {
      yield step('retry', 'Штатный кадр', 'return "NEXT";',
        'Кадр успешно обработан. Система переходит к следующему кадру без регистрации события.', 'NEXT · следующий кадр', 'NEXT');
      return;
    }
    const packet = { objects, anomaly, coordinates };
    yield step('packet', 'Признаки и координаты', 'const packet = { objects, anomaly, coordinates };',
      'Собираем поля события в одну запись. По этим полям можно объяснить выбор ветви.',
      JSON.stringify(packet));
    yield step('branch', 'Объектов в записи: ' + packet.objects, 'if (packet.objects === 0) { /* записать аномалию */ }',
      'При наличии только аномалии записываем сообщение. Обнаруженная полевая метка открывает анализ делянки.',
      packet.objects === 0 ? 'Только аномалия → запись в журнал' : 'Есть полевая метка → анализ делянки');
    if (packet.objects === 0) {
      const journal = [];
      journal.push(packet);
      yield step('report', 'Событие с координатами', 'journal.push(packet);\nreturn "REPORT";',
        'Сохраняем сообщение в локальном журнале учебного запуска. Координаты указывают, где понадобилась проверка.',
        'REPORT · записей: ' + journal.length + ' · ' + location, 'REPORT');
      return;
    }
    const episode = getEpisode(data);
    yield step('handle', 'Полевая метка · ' + location, 'const episode = getEpisode(data);',
      'В сценарии метке сопоставлен тестовый эпизод с видимой поправкой EKF. Из него берём прогноз состояния растений.',
      episode ? 'Делянка ' + episode.plot + ' · день ' + episode.day : 'Эпизод отсутствует');
    if (!episode) {
      yield step('unavailable', 'Архив прогноза пуст', 'return "NO_MODEL";',
        'Для анализа нужны числовой прогноз и последующий замер. Повторяем попытку после загрузки набора.',
        'NO_MODEL · данных недостаточно', 'NO_MODEL');
      return;
    }
    const prediction = episode.hybrid;
    yield step('model', 'Делянка ' + episode.plot + ' · предыдущее наблюдение NDVI ' + number(episode.observed),
      'const prediction = episode.hybrid;',
      'Берём сохранённый прогноз из тестового прогона. CNN–LSTM анализирует последовательность измерений, а поправка EKF учитывает неопределённость. Здесь читается уже вычисленный результат.',
      'CNN–LSTM: ' + number(episode.cnn) + ' · с EKF: ' + number(prediction));
    const interval = cameraPeriod(prediction, photoThreshold);
    yield step('decide', 'Прогноз ' + number(prediction) + ' · учебный порог ' + number(photoThreshold, 2),
      cameraPeriod.toString(),
      'При прогнозе ниже порога чаще наблюдаем делянку. Интервалы 2 и 5 секунд заданы для демонстрации поведения виртуальной камеры.',
      prediction < photoThreshold ? 'Учащённая съёмка · каждые 2 с' : 'Штатная съёмка · каждые 5 с');
    const virtualCamera = { interval: 5 };
    virtualCamera.interval = interval;
    yield step('adapt', 'Исходный интервал 5 с', 'virtualCamera.interval = interval;',
      'Записываем новое значение в состояние виртуальной камеры данного прогона.', 'Интервал камеры: ' + virtualCamera.interval + ' с');
    const residual = episode.actual - prediction;
    const followup = cameraPeriod(episode.actual, photoThreshold);
    virtualCamera.interval = followup;
    yield step('feedback', 'Следующее наблюдение NDVI: ' + number(episode.actual),
      'const residual = episode.actual - prediction;\nconst followup = cameraPeriod(episode.actual, photoThreshold);\nvirtualCamera.interval = followup;',
      'Сравниваем следующий замер с прогнозом и повторно выбираем интервал по фактическому состоянию. Знак ошибки показывает, выше или ниже оказалось наблюдение.',
      'FEEDBACK · отклонение NDVI: ' + (residual > 0 ? '+' : '') + number(residual) + ' · следующий цикл: ' + followup + ' с', 'FEEDBACK');
  }

  function audit(data) {
    function last(items) { return items[items.length - 1]; }
    function check(name, expected, actual) { return { name, expected, actual, ok: expected === actual }; }
    const run = (id, source = data) => [...iterate(id, source)];
    const readable = code => finishText[code] || 'Нет результата';
    const tests = presets.map((p, i) => {
      const expected = ['RETRY', 'NEXT', 'REPORT', 'FEEDBACK'][i];
      return check(p.name, readable(expected), readable(last(run(p.id)).result));
    });
    const empty = last(run('marker', { forecast: [] })).result;
    tests.push(check('Нет архива прогноза', finishText.NO_MODEL, readable(empty)));
    tests.push(check('NDVI равен порогу', '5 с', cameraPeriod(photoThreshold, photoThreshold) + ' с'));
    tests.push(check('NDVI ниже порога', '2 с', cameraPeriod(photoThreshold - 0.01, photoThreshold) + ' с'));
    const clean = run('clear').some(s => s.id === 'packet');
    tests.push(check('Штатный кадр без сообщения', 'Записей нет', clean ? 'Есть запись' : 'Записей нет'));
    return tests;
  }

  const shapes = [
    ['start', 111, 25, 160, 'Запуск потока'],
    ['read', 111, 75, 160, 'Получить кадр'],
    ['frame', 111, 133, 172, 'Кадр', 'получен?'],
    ['detect', 111, 200, 166, 'Найти объекты'],
    ['texture', 111, 251, 166, 'Проверить текстуру'],
    ['gps', 111, 302, 166, 'Прочитать GPS'],
    ['event', 111, 365, 172, 'Есть объект', 'или аномалия?'],
    ['packet', 111, 428, 175, 'Собрать сообщение'],
    ['branch', 111, 490, 172, 'Есть', 'объект?'],
    ['report', 111, 553, 175, 'Записать сообщение'],
    ['retry', 310, 133, 155, 'Следующий кадр'],
    ['handle', 499, 133, 160, 'Выбрать делянку'],
    ['model', 499, 211, 177, 'CNN–LSTM + EKF'],
    ['decide', 499, 289, 160, 'Принять решение'],
    ['adapt', 499, 367, 174, 'Настроить съёмку'],
    ['feedback', 499, 445, 169, 'Обратная связь']
  ];
  const edges = [
    ['start','read','M111 43V55'], ['read','frame','M111 93V102'],
    ['frame','detect','M111 162V180'], ['frame','retry','M198 133H231'],
    ['retry','read','M310 115V75H193'], ['detect','texture','M111 218V231'],
    ['texture','gps','M111 269V282'], ['gps','event','M111 320V334'],
    ['event','retry','M198 365H224V159H310V153'], ['event','packet','M111 394V408'],
    ['packet','branch','M111 446V459'], ['branch','report','M111 519V533'],
    ['branch','handle','M198 490H350V177H400V133H417'], ['handle','model','M499 151V191'],
    ['model','decide','M499 229V269'], ['decide','adapt','M499 307V347'],
    ['adapt','feedback','M499 385V425'], ['feedback','model','M584 445H607V211H590']
  ];
  let serial = 0;
  function diagram(steps, index, uid) {
    const relevant = steps.slice(0, index + 1);
    const visited = new Set(relevant.map(s => s.id));
    const linked = new Set(relevant.slice(1).map((s, i) => relevant[i].id + '/' + s.id));
    const active = relevant[relevant.length - 1]?.id;
    const marks = ['base', 'hit'].map(type =>
      '<marker id="dc-' + uid + '-' + type + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="' + (type === 'hit' ? '#176243' : '#83938a') + '"/></marker>').join('');
    const lines = edges.map(([from, to, d]) => {
      const hit = linked.has(from + '/' + to);
      const loop = from === 'retry' || from === 'feedback';
      return '<path d="' + d + '" class="dc-line' + (hit ? ' is-done' : '') + (loop ? ' is-loop' : '') + '" marker-end="url(#dc-' + uid + '-' + (hit ? 'hit' : 'base') + ')"/>';
    }).join('');
    const nodes = shapes.map(([id, x, y, w, a, b]) => {
      const shape = b ? '<path d="M0 -29L' + (w / 2) + ' 0L0 29L-' + (w / 2) + ' 0z"/>'
        : '<rect x="' + (-w / 2) + '" y="-18" width="' + w + '" height="36" rx="' + (id === 'start' || id === 'retry' || id === 'report' ? 18 : 5) + '"/>';
      const label = b ? '<text y="-2">' + a + '</text><text y="13">' + b + '</text>' : '<text y="5">' + a + '</text>';
      return '<g transform="translate(' + x + ' ' + y + ')" class="dc-node' + (visited.has(id) ? ' is-done' : '') + (id === active ? ' is-active' : '') + '"><title>' + esc(captions[id]) + '</title>' + shape + label + '</g>';
    }).join('');
    const signs = [[211,123,'нет'],[123,174,'да'],[205,355,'нет'],[123,405,'да'],[128,529,'нет'],[211,482,'да']];
    return '<svg viewBox="0 0 625 580" role="img" aria-label="Блок-схема. Кадр проходит проверку, обнаружение объектов, анализ текстуры и чтение координат. Пустой или штатный кадр возвращает к чтению. Аномалия записывается в журнал, а объект ведёт к прогнозу и обратной связи."><defs>' + marks + '</defs>' + lines + signs.map(([x,y,s])=>'<text class="dc-sign" x="' + x + '" y="' + y + '">' + s + '</text>').join('') + nodes + '</svg>';
  }

  const icons = {
    next: '<path d="m8 5 10 7-10 7z"/>',
    all: '<path d="m3 6 8 6-8 6zm9 0 8 6-8 6z"/>',
    reset: '<path d="M4 11a8 8 0 1 1 2 6M4 5v6h6"/>',
    terminal: '<path d="m4 7 5 4-5 4m7 2h8"/>',
    test: '<path d="m4 6 2 2 4-4m3 3h7M4 15l2 2 4-4m3 3h7"/>'
  };
  function icon(name) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
  }

  function mount(container) {
    if (typeof container === 'string') container = document.querySelector(container);
    if (!container) throw Error('Для разбора схемы нужен DOM-контейнер');
    const uid = ++serial;
    const state = { preset: 'anomaly', steps: [], selected: 0, output: null, tests: null };
    const scope = document.createElement('div');
    scope.className = 'decision-lab';
    container.replaceChildren(scope);
    let execution;
    function begin() {
      execution = iterate(state.preset, global.AgroData);
      state.steps = [execution.next().value];
      state.selected = 0;
      state.output = null;
    }
    function advance() {
      if (state.output) return;
      const next = execution.next();
      if (!next.done) {
        state.steps.push(next.value);
        state.selected = state.steps.length - 1;
        state.output = next.value.result || null;
      }
    }
    function renderTests() {
      if (!state.tests) return '<p class="dc-note">Каждая проверка запускает алгоритм и сравнивает полученный результат с ожидаемым.</p>';
      const good = state.tests.filter(test => test.ok).length;
      const rows = state.tests.map(t => '<tr><th scope="row">' + esc(t.name) + '</th><td>' + esc(t.expected) + '</td><td>' + esc(t.actual) + '</td><td><span class="dc-verdict' + (t.ok ? '' : ' is-fail') + '">' + (t.ok ? 'Пройден' : 'Расхождение') + '</span></td></tr>').join('');
      return '<p class="dc-test-summary" role="status">Пройдено проверок: <strong>' + good + ' из ' + state.tests.length + '</strong></p><div class="dc-table-scroll"><table class="dc-tests"><thead><tr><th>Проверка</th><th>Ожидается</th><th>Получено</th><th>Итог</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }
    function render(focusKey) {
      const item = state.steps[state.selected];
      const caption = captions[item.id];
      const preset = presets.find(p => p.id === state.preset);
      const testedState = state.output ? finishText[state.output] : 'Шаг ' + state.steps.length;
      const current = 'Шаг ' + (state.selected + 1) + ' из ' + state.steps.length;
      const choices = presets.map(p=>'<button type="button" class="dc-choice' + (p.id === preset.id ? ' is-current' : '') + '" data-choice="' + p.id + '" aria-pressed="' + (p.id === preset.id) + '"><span>' + esc(p.name) + '</span><small>' + esc(p.subtitle) + '</small></button>').join('');
      const history = state.steps.map((s, i) => '<li><button type="button" data-history="' + i + '" class="' + (i === state.selected ? 'is-current' : '') + '" aria-current="' + (i === state.selected ? 'step' : 'false') + '"><span>' + String(i + 1).padStart(2, '0') + '</span>' + esc(captions[s.id]) + '</button></li>').join('');
      scope.innerHTML = '<section class="dc-scenario"><div class="dc-section-head"><h2>Тестовый сценарий</h2><span class="dc-status" aria-live="polite">' + esc(testedState) + '</span></div><div class="dc-choices" role="group" aria-label="Выберите тестовый сценарий">' + choices + '</div><div class="dc-controls"><button type="button" data-action="next" class="dc-primary"' + (state.output ? ' disabled' : '') + '>' + icon('next') + 'Следующий шаг</button><button type="button" data-action="finish"' + (state.output ? ' disabled' : '') + '>' + icon('all') + 'До результата</button><button type="button" data-action="reset" class="dc-quiet">' + icon('reset') + 'Сначала</button></div></section>' +
        '<div class="dc-workspace"><section class="dc-graph"><div class="dc-section-head"><h2>Блок-схема</h2><span class="dc-small">Рисунок 2</span></div><div class="dc-graph-view" tabindex="0" aria-label="Блок-схема, на узком экране доступна горизонтальная прокрутка">' + diagram(state.steps, state.selected, uid) + '</div><div class="dc-legend"><span><i></i>Текущий блок</span><span><i></i>Пройденный путь</span></div></section>' +
        '<section class="dc-detail"><div class="dc-section-head"><h2>Разбор шага</h2><span class="dc-small">' + esc(current) + '</span></div><h3 class="dc-stepname">' + esc(caption) + '</h3><p class="dc-explain">' + esc(item.explanation) + '</p><div class="dc-io"><span>Вход</span><p>' + esc(item.input) + '</p></div><div class="dc-source"><div>' + icon('terminal') + ' JavaScript</div><pre><code>' + esc(item.code) + '</code></pre></div><div class="dc-io dc-output"><span>Результат шага</span><p>' + esc(item.output) + '</p></div>' +
        '<details class="dc-packet"><summary>Посмотреть входные данные</summary>' + inputCard(preset.id, global.AgroData) + '</details></section></div>' +
        '<section class="dc-history"><div class="dc-section-head"><h2>Журнал выполнения</h2><span class="dc-small">Шагов: ' + state.steps.length + '</span></div><ol>' + history + '</ol></section>' +
        '<section class="dc-checks"><div class="dc-section-head"><h2>Контрольные тесты</h2><button type="button" data-action="test">' + icon('test') + (state.tests ? 'Повторить тесты' : 'Запустить тесты') + '</button></div>' + renderTests() + '</section>';
      if (focusKey) {
        let target = scope.querySelector(focusKey);
        if (target?.disabled) target = scope.querySelector('[data-action="reset"]');
        if (target) target.focus({ preventScroll: true });
      }
    }
    function inputCard(id, data) {
      const f = buildFrame(id, data);
      if (!f) return '<p class="dc-note">Источник вернул <code>null</code>. Пикселей, рамок и координат для обработки нет.</p>';
      const cells = f.pixels.map(v => '<span style="--dc-px:' + v + '">' + v + '</span>').join('');
      const detector = f.detector === 'archive' ? 'Рамки YOLOv8n: ' + f.boxes.length : 'Резервная маска метки. Отмечено ячеек: ' + f.mask.filter(Boolean).length;
      let picture = '';
      const overlay = f.archive?.overlay;
      if (typeof overlay === 'string' && /^assets\/model\/[a-z0-9-]+\.jpg$/i.test(overlay)) {
        picture = '<figure class="dc-archive"><img src="' + esc(overlay) + '" width="288" height="192" alt="Результат детекции на учебном тестовом кадре"><figcaption>' +
          esc(f.archive.frameId + ' · ' + detector) + '</figcaption></figure>';
      }
      return picture + '<p class="dc-note">Для проверки текстуры в пакет отдельно добавлена искусственная матрица яркости 6 × 6.</p><div class="dc-pixels" aria-label="Значения яркости от 0 до 255">' + cells + '</div>';
    }
    scope.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button || !scope.contains(button) || button.disabled) return;
      let focus;
      if (button.dataset.choice !== undefined) {
        state.preset = button.dataset.choice;
        begin();
        focus = '[data-choice="' + state.preset + '"]';
      } else if (button.dataset.history !== undefined) {
        state.selected = Number(button.dataset.history);
        focus = '[data-history="' + state.selected + '"]';
      } else {
        const action = button.dataset.action;
        if (action === 'next') advance();
        if (action === 'finish') { while (!state.output) advance(); }
        if (action === 'reset') begin();
        if (action === 'test') state.tests = audit(global.AgroData);
        focus = '[data-action="' + action + '"]';
      }
      render(focus);
    });
    begin();
    render();
  }
  global.Decision = Object.freeze({ mount, audit, run: (id, data = global.AgroData) => [...iterate(id, data)] });
})(window);
