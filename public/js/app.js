// Connects the page to rules.js and sizing.js.
(function () {
  const $ = (selector) => document.querySelector(selector);

  let lang = 'ja';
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
    copyFailed: { ja: 'コピーできません', en: 'Copy failed' }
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
    const { errors, warnings, result } = Sizing.calculate(values(sizingForm));
    Object.entries(errors).forEach(([field, message]) => {
      const node = sizingForm.querySelector('[data-error="' + field + '"]');
      node.textContent = t(message);
      node.closest('.form-group').classList.add('has-error');
    });
    $('#warnings').replaceChildren(...warnings.map((w) => el('div', 'alert alert-warning', t(w))));
    if (result) {
      $('#xmx').textContent = result.xmx;
      $('#yaml').textContent = Sizing.toYaml(result);
      $('#result').hidden = false;
    }
  }
  let calculated = false;
  sizingForm.addEventListener('submit', (event) => {
    event.preventDefault();
    calculated = true;
    calculate();
  });
  // Old output must not stay next to edited or cleared inputs.
  const discard = () => { calculated = false; clearOutput(); };
  sizingForm.addEventListener('input', discard);
  sizingForm.addEventListener('reset', discard);
  $('#copy').addEventListener('click', () => {
    navigator.clipboard.writeText($('#yaml').textContent)
      .then(() => { $('#copy').textContent = t(TEXT.copied); })
      .catch(() => { $('#copy').textContent = t(TEXT.copyFailed); });
  });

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
    if (calculated) calculate();
    else $('#copy').textContent = t(TEXT.copy);
  }
  languageButtons.forEach((b) => b.addEventListener('click', () => {
    localStorage.setItem('lang', b.dataset.setLang);
    setLanguage(b.dataset.setLang);
  }));
  const saved = localStorage.getItem('lang');
  setLanguage(saved === 'ja' || saved === 'en' ? saved : (navigator.language.startsWith('ja') ? 'ja' : 'en'));
})();
