// Connects the page to rules.js and sizing.js.
(function () {
  const $ = (selector) => document.querySelector(selector);

  let lang = 'en';
  const t = (message) => message[lang];
  const TEXT = {
    title: { ja: 'Apache Camel サイジングガイド', en: 'Apache Camel Sizing Guide' },
    none: { ja: '該当する落とし穴はありません。', en: 'No listed trap matches the selection.' },
    producer: { ja: 'Kafka producer バッファ', en: 'Kafka producer buffers' },
    consumer: { ja: 'Kafka consumer の fetch', en: 'Kafka consumer fetch' },
    threads: { ja: 'プラットフォームスレッドのスタック（概算）', en: 'Platform thread stacks (approx.)' },
    ceilings: { ja: '設定上の上限（想定使用量ではありません。合算しないでください）',
      en: 'Configured ceilings (not expected usage; do not add them up)' },
    copy: { ja: 'コピー', en: 'Copy' },
    copied: { ja: 'コピーしました', en: 'Copied' },
    copyFailed: { ja: 'コピーできません', en: 'Copy failed' },
    fuse7: { ja: '過去データ（Fuse 7）', en: 'Past data (Fuse 7)' },
    local: { ja: '手元の測定値（Camel 4.22 / Podman）', en: 'Local measurement (Camel 4.22 / Podman)' },
    cluster: { ja: 'クラスタ測定値（Camel 4.22 / OpenShift）', en: 'Cluster measurement (Camel 4.22 / OpenShift)' },
    custom: { ja: '手入力の値', en: 'Your own figures' }
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  const values = (form) => {
    const data = {};
    form.querySelectorAll('input').forEach((i) => {
      data[i.name] = i.type === 'checkbox' ? i.checked : i.value;
    });
    return data;
  };

  const tabs = document.querySelectorAll('[role=tab]');
  tabs.forEach((tab) => tab.addEventListener('click', (event) => {
    event.preventDefault();
    tabs.forEach((other) => {
      const active = other === tab;
      other.parentElement.classList.toggle('active', active);
      other.setAttribute('aria-selected', active);
      $(other.getAttribute('href')).hidden = !active;
    });
  }));

  const configForm = $('#configForm');
  function renderFindings() {
    const config = values(configForm);
    const findings = Rules.evaluate(config);
    $('#findings').replaceChildren(...(findings.length ? findings.map((f) => {
      const box = el('div', 'alert alert-warning');
      box.append(el('strong', '', f.id + ' ' + t(f.title) + ' (' + f.ref + '): '), t(f.advice));
      return box;
    }) : [el('p', 'text-muted', t(TEXT.none))]));

    const c = Rules.ceilings(config);
    const lines = [
      [t(TEXT.producer), c.producerBufferMB],
      [t(TEXT.consumer), c.consumerFetchMB],
      [t(TEXT.threads), c.threadStackMB]
    ].filter(([, mb]) => mb > 0).map(([label, mb]) => el('li', '', label + ': ' + mb + ' MB'));
    const list = el('ul');
    list.append(...lines);
    $('#ceilings').replaceChildren(...(lines.length
      ? [el('h4', '', t(TEXT.ceilings)), list] : []));
  }
  configForm.addEventListener('input', renderFindings);
  configForm.addEventListener('submit', (event) => event.preventDefault());

  const sizingForm = $('#sizingForm');

  function renderExplanation(r, basis, v) {
    const n = (x) => Math.round(x);
    const rows = [
      ['limits.memory', r.memoryLimit + 'Mi',
        { ja: 'コンテナが使えるメモリの上限。超えると強制終了（OOMKilled）されます。',
          en: 'Most memory the container may use. Above this it is killed (OOMKilled).' },
        { ja: '次の3つの最大値を 64 MiB 単位に切り上げ: ヒープ ÷ 0.75 = ' + n(basis.heapShare) +
            '、ヒープ + 非ヒープ = ' + n(basis.heapPlusNonHeap) + '、ピーク × 余裕率 = ' + n(basis.observedPeak),
          en: 'Largest of these, rounded up to 64 MiB: heap / 0.75 = ' + n(basis.heapShare) +
            ', heap + non-heap = ' + n(basis.heapPlusNonHeap) + ', peak x headroom = ' + n(basis.observedPeak) }],
      ['requests.memory', r.memoryRequest + 'Mi',
        { ja: 'Pod の配置時に確保されるメモリ量。', en: 'Memory reserved when the pod is scheduled.' },
        { ja: '定常メモリ ' + v.memSteady + ' を 64 MiB 単位に切り上げ',
          en: 'Steady memory ' + v.memSteady + ', rounded up to 64 MiB' }],
      ['requests.cpu', r.cpuRequest + 'm',
        { ja: 'Pod の配置時に確保される CPU。', en: 'CPU reserved when the pod is scheduled.' },
        { ja: '定常 CPU ' + v.cpuSteady + ' を 50m 単位に切り上げ',
          en: 'Steady CPU ' + v.cpuSteady + ', rounded up to 50m' }],
      ['limits.cpu', r.cpuLimit + 'm',
        { ja: 'コンテナが使える CPU の上限。超えると処理が遅くなります。',
          en: 'Most CPU the container may use. Above this it is throttled.' },
        { ja: 'ピーク CPU ' + v.cpuPeak + ' × 余裕率 ' + v.headroom + ' を 50m 単位に切り上げ',
          en: 'Peak CPU ' + v.cpuPeak + ' x headroom ' + v.headroom + ', rounded up to 50m' }],
      ['MaxRAMPercentage', r.maxRamPercentage + '%',
        { ja: 'limits.memory のうち Java ヒープに使う割合。', en: 'Share of limits.memory given to the Java heap.' },
        { ja: '必要ヒープ ' + r.xmx + ' MiB（GC 後ピーク ' + v.heapAfterGc + ' ÷ 0.70 を切り上げ）÷ limits.memory ' + r.memoryLimit,
          en: 'Required heap ' + r.xmx + ' MiB (after-GC peak ' + v.heapAfterGc + ' / 0.70, rounded up) / limits.memory ' + r.memoryLimit }]
    ];
    if (r.replicas) {
      rows.push(['replicas', String(r.replicas),
        { ja: '必要な Pod 数。メモリ内の集約など、水平スケールできない構成には使えません。',
          en: 'Number of pods needed. Not valid for designs that cannot scale out, such as in-memory aggregation.' },
        { ja: '想定ピーク ' + v.peakRate + ' 件/分 ÷ 1 Pod の実測 ' + v.podRate + ' 件/分 を切り上げ',
          en: 'Expected peak ' + v.peakRate + '/min / measured ' + v.podRate + '/min per pod, rounded up' }]);
    }
    $('#explain').replaceChildren(...rows.map(([name, value, meaning, how]) => {
      const row = el('tr');
      const head = el('td');
      head.append(el('code', '', name));
      const strong = el('td');
      strong.append(el('strong', '', value));
      row.append(head, strong, el('td', '', t(meaning)), el('td', '', t(how)));
      return row;
    }));
  }
  function clearOutput() {
    sizingForm.querySelectorAll('[data-error]').forEach((node) => {
      node.textContent = '';
      node.closest('.form-group').classList.remove('has-error');
    });
    $('#warnings').replaceChildren();
    $('#result').hidden = true;
    $('#copy').textContent = t(TEXT.copy);
  }
  function calculate() {
    clearOutput();
    const { errors, warnings, result, basis, values: measured } = Sizing.calculate(values(sizingForm));
    Object.entries(errors).forEach(([field, message]) => {
      const node = sizingForm.querySelector('[data-error="' + field + '"]');
      node.textContent = t(message);
      node.closest('.form-group').classList.add('has-error');
    });
    $('#warnings').replaceChildren(...warnings.map((w) => el('div', 'alert alert-warning', t(w))));
    if (result) {
      renderExplanation(result, basis, measured);
      $('#yaml').textContent = Sizing.toYaml(result);
      $('#result').hidden = false;
    }
  }
  let calculated = false;
  sizingForm.addEventListener('submit', (event) => {
    event.preventDefault();
    calculated = true;
    calculate();
    // The result is below the fold, so bring it into view.
    if (!$('#result').hidden) $('#result').scrollIntoView();
  });
  // Fictional measurements that show how the calculation behaves. Not recommendations.
  const SAMPLES = {
    api: { heapAfterGc: 150, nonHeap: 130, memPeak: 400, memSteady: 320, cpuSteady: 200, cpuPeak: 700, podRate: 6000, peakRate: 20000 },
    kafka: { heapAfterGc: 700, nonHeap: 200, memPeak: 1200, memSteady: 900, cpuSteady: 500, cpuPeak: 1200, podRate: 3000, peakRate: 10000 },
    file: { heapAfterGc: 1500, nonHeap: 250, memPeak: 2400, memSteady: 1600, cpuSteady: 600, cpuPeak: 1800, podRate: 20, peakRate: 50 }
  };
  document.querySelectorAll('[data-sample]').forEach((button) => button.addEventListener('click', () => {
    const sample = { ...SAMPLES[button.dataset.sample], headroom: 1.5, soakStart: '', soakEnd: '' };
    Object.entries(sample).forEach(([name, value]) => { sizingForm.elements[name].value = value; });
    // Only fill the form; the result appears when the user presses Calculate.
    discard();
    sizingForm.querySelector('[type=submit]').focus();
  }));
  // Old output must not stay next to edited or cleared inputs.
  const discard = () => { calculated = false; clearOutput(); };
  sizingForm.addEventListener('input', discard);
  sizingForm.addEventListener('reset', discard);
  $('#copy').addEventListener('click', () => {
    navigator.clipboard.writeText($('#yaml').textContent)
      .then(() => { $('#copy').textContent = t(TEXT.copied); })
      .catch(() => { $('#copy').textContent = t(TEXT.copyFailed); });
  });

  const estimateForm = $('#estimateForm');
  let estimated = false;
  const clearEstimate = () => {
    estimateForm.querySelectorAll('[data-est-error]').forEach((node) => {
      node.textContent = '';
      node.parentElement.classList.remove('has-error');
    });
    document.querySelectorAll('[data-load-error]').forEach((node) => { node.textContent = ''; });
    $('#estimateResult').hidden = true;
  };
  const dataSelect = $('#est-data');
  const loadInputs = document.querySelectorAll('[data-load]');
  const currentLoad = () => {
    if (dataSelect.value !== 'custom') return Estimate.DATASETS[dataSelect.value];
    const load = {};
    loadInputs.forEach((i) => { load[i.dataset.load] = i.value; });
    return load;
  };
  function showData() {
    const custom = dataSelect.value === 'custom';
    loadInputs.forEach((i) => {
      i.hidden = !custom;
      const text = document.querySelector('[data-load-text="' + i.dataset.load + '"]');
      text.hidden = custom;
      if (!custom) text.textContent = Estimate.DATASETS[dataSelect.value][i.dataset.load].toLocaleString('en-US');
    });
    document.querySelectorAll('[data-data-label]').forEach((node) => { node.textContent = t(TEXT[dataSelect.value]); });
    document.querySelectorAll('[data-source]').forEach((node) => { node.hidden = node.dataset.source !== dataSelect.value; });
  }
  function renderEstimate() {
    clearEstimate();
    const data = {};
    estimateForm.querySelectorAll('[name]').forEach((i) => { data[i.name] = i.value; });
    const { errors, result } = Estimate.estimate(data, currentLoad());
    Object.entries(errors).forEach(([field, message]) => {
      if (field.startsWith('load_')) {
        document.querySelector('[data-load-error="' + field.slice(5) + '"]').textContent = t(message);
        return;
      }
      const node = estimateForm.querySelector('[data-est-error="' + field + '"]');
      node.textContent = t(message);
      node.parentElement.classList.add('has-error');
    });
    if (!result) return;
    estimateForm.parentElement.querySelectorAll('[data-est]').forEach((cell) => {
      const [year, key] = cell.dataset.est.split('.');
      cell.textContent = result[year][key];
    });
    $('#estimateResult').hidden = false;
  }
  estimateForm.addEventListener('submit', (event) => {
    event.preventDefault();
    estimated = true;
    renderEstimate();
    if (!$('#estimateResult').hidden) $('#estimateResult').scrollIntoView();
  });
  const discardEstimate = () => { estimated = false; clearEstimate(); };
  estimateForm.addEventListener('input', discardEstimate);
  // The form's reset event fires before the values are restored.
  estimateForm.addEventListener('reset', () => { discardEstimate(); setTimeout(showData); });
  dataSelect.addEventListener('input', () => { discardEstimate(); showData(); });
  loadInputs.forEach((i) => i.addEventListener('input', discardEstimate));

  const languageButtons = document.querySelectorAll('[data-set-lang]');
  function setLanguage(next) {
    lang = next;
    document.documentElement.lang = lang;
    document.title = t(TEXT.title);
    languageButtons.forEach((b) => {
      const active = b.dataset.setLang === lang;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active);
    });
    renderFindings();
    showData();
    if (estimated) renderEstimate();
    if (calculated) calculate();
    else $('#copy').textContent = t(TEXT.copy);
  }
  languageButtons.forEach((b) => b.addEventListener('click', () => {
    localStorage.setItem('lang', b.dataset.setLang);
    setLanguage(b.dataset.setLang);
  }));
  const saved = localStorage.getItem('lang');
  setLanguage(saved === 'ja' ? 'ja' : 'en');
})();
