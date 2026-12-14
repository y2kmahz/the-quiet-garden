// Private Test Mode. It only changes what THIS browser draws:
// it never talks to Supabase, and test flowers live in localStorage only.
(() => {
  const H = 36e5, D = 864e5, KEY = 'qg-test-flowers';
  const KINDS = ['Daisy', 'Poppy', 'Tulip', 'Lavender', 'Sunflower', 'Cornflower'];
  const AGES = [['بذر تازه', 0], ['۶ ساعته', 6 * H], ['۱۲ ساعته (کامل)', 12 * H], ['روز ۲۹ (نزدیک پژمردگی)', 29 * D], ['در حال پژمردن', 29.6 * D]];
  let flowers = [], panel, style, chip, ticker, plantWas, play;
  let offset = 0, phase = null, rain = null, storm = false, bow = false, sprouts = 0, show = true;
  let now = 0, level = 0, stamp = 0, kind = 0, age = 0, mine = true, amount = 5, unit = 6e4;

  // saved without the time offset, so ages stay right after a reload
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(flowers.map(f => ({ ...f, plantedAt: f.plantedAt - offset })))); } catch {} };
  const load = () => { try { flowers = JSON.parse(localStorage.getItem(KEY)) || []; } catch { flowers = []; } };
  const resetTime = () => { flowers.forEach(f => { f.plantedAt -= offset; }); offset = 0; };
  const backToReal = () => { resetTime(); phase = rain = null; storm = bow = false; sprouts = 0; play = null; show = false; };
  const advance = ms => { offset += ms; };

  function create(startAge) {
    if (!now) return;
    show = true;
    flowers.push({
      id: 'test-' + Math.random().toString(36).slice(2, 8), kind, mine,
      plantedAt: now - startAge, x: .12 + Math.random() * .55, y: Math.random()
    });
    save(); render();
  }
  const setAge = (f, ms) => { play = null; f.plantedAt = now - Math.max(0, ms); show = true; save(); };
  const ageText = ms => ms >= 30 * D ? 'حذف‌شده (۳۰ روز)' : ms >= D ? `${Math.floor(ms / D)} روز و ${Math.floor(ms % D / H)} ساعت`
    : ms >= H ? `${Math.floor(ms / H)} ساعت و ${Math.floor(ms % H / 6e4)} دقیقه` : `${Math.floor(Math.max(0, ms) / 6e4)} دقیقه`;

  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const button = (text, run, on = false) => el('button', { type: 'button', textContent: text, className: on ? 'on' : '', onclick: () => { run(); render(); } });
  const row = (...children) => el('div', { className: 'r' }, ...children);
  const select = (options, value, change) => {
    const s = el('select', { onchange: () => change(+s.value) }, ...options.map(([text, v]) => el('option', { textContent: text, value: v })));
    s.value = value;
    return s;
  };

  function render() {
    if (!panel) return;
    const top = panel.scrollTop;
    const number = el('input', { type: 'number', min: 1, value: amount, oninput: () => { amount = +number.value || 0; } });
    const phases = [['خودکار', null], ['صبح', .125], ['روز', .375], ['غروب', .625], ['شب', .875]];
    panel.replaceChildren(
      row(el('b', { textContent: 'Test Mode (فقط همین مرورگر)' }), button('کوچک‌کردن', () => { panel.hidden = true; chip.hidden = false; })),
      el('h3', { textContent: 'زمان روز' }),
      row(...phases.map(([text, v]) => button(text, () => { phase = v; }, phase === v))),
      el('h3', { textContent: `جلو بردن زمان (اکنون +${ageText(offset)})` }),
      row(number, select([['دقیقه', 6e4], ['ساعت', H], ['روز', D]], unit, v => { unit = v; }), button('جلو ببر', () => advance(amount * unit)), button('زمان واقعی', resetTime)),
      el('h3', { textContent: 'آب‌وهوا' }),
      row(button('خودکار', () => { rain = null; storm = false; }, rain === null && !storm), button('باران', () => { rain = 1; storm = false; }, rain === 1 && !storm),
        button('صاف', () => { rain = 0; storm = false; }, rain === 0 && !storm), button('طوفان', () => { storm = !storm; }, storm)),
      row(button('رنگین‌کمان', () => { bow = !bow; if (bow) phase = .375; }, bow), button('قارچ‌ها', () => { sprouts = sprouts ? 0 : performance.now(); }, !!sprouts),
        button('شهاب (شب)', () => { phase = .875; QG.scene.trigger('star'); }), button('پرش ماهی', () => QG.scene.trigger('fish'))),
      el('h3', { textContent: 'گل آزمایشی' }),
      row(select(KINDS.map((k, i) => [k, i]), kind, v => { kind = v; }), select(AGES, age, v => { age = v; })),
      row(el('label', {}, el('input', { type: 'checkbox', checked: mine, onchange: e => { mine = e.target.checked; } }), ' گل خودم (نور ماه)'),
        button('بکار', () => create(age))),
      ...flowers.map(f => el('div', { className: 'f' },
        row(el('b', { textContent: KINDS[f.kind] }), el('small', { textContent: ageText(now - f.plantedAt) }), button('حذف', () => { flowers = flowers.filter(x => x !== f); save(); })),
        row(button('بذر', () => setAge(f, 0)), button('۱۲س', () => setAge(f, 12 * H)), button('+۱س', () => setAge(f, now - f.plantedAt + H)),
          button('+۱روز', () => setAge(f, now - f.plantedAt + D)), button('روز ۲۹', () => setAge(f, 29 * D)),
          button('چرخهٔ کامل', () => { play = { id: f.id, at: performance.now() }; show = true; })))),
      row(button('حذف همهٔ گل‌های آزمایشی', () => { flowers = []; play = null; save(); })),
      row(button('بازگشت به باغ واقعی', () => { backToReal(); save(); }), button('خروج از Test Mode', exit)));
    panel.scrollTop = top;
  }

  const CSS = `#lab{position:fixed;z-index:20;top:12px;right:12px;width:min(340px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:14px;direction:rtl;text-align:right;background:rgba(12,24,26,.92);color:#f6f3e8;border:1px solid #ffffff2e;border-radius:18px;font:13px/1.5 Tahoma,system-ui,sans-serif}
#lab[hidden]{display:none}#lab h3{font-size:12px;color:#f3d58a;margin:12px 0 4px}#lab .r{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:4px 0}
#lab button,#labchip{font:12px Tahoma,system-ui,sans-serif;padding:5px 10px;border-radius:9px;color:#f6f3e8;background:#ffffff14;border:1px solid #ffffff2e}
#lab button.on{background:#f3d58a;color:#1d2b22}#lab select,#lab input[type=number]{background:#1c2f30;color:#f6f3e8;border:1px solid #ffffff2e;border-radius:8px;padding:4px}
#lab input[type=number]{width:64px}#lab .f{border-top:1px solid #ffffff22;margin-top:6px;padding-top:4px}
#labchip{position:fixed;z-index:20;right:12px;bottom:12px;background:#10221ecc}#labchip[hidden]{display:none}
@media(max-width:600px){#lab{top:auto;bottom:8px;right:12px;max-height:55%}}`;

  function enter() {
    if (QG.lab.active) { panel.hidden = false; chip.hidden = true; return; }
    QG.lab.active = true; show = true; load();
    style = el('style', { textContent: CSS });
    panel = el('div', { id: 'lab' });
    chip = el('button', { id: 'labchip', type: 'button', textContent: 'TEST', hidden: true, onclick: enter });
    document.head.append(style); document.body.append(panel, chip);
    const plant = document.getElementById('plant');
    plantWas = plant.disabled; plant.disabled = false; // in Test Mode it only makes test flowers
    render();
    // refresh the age labels without rebuilding the controls
    ticker = setInterval(() => panel.querySelectorAll('.f small').forEach((s, i) => { if (flowers[i]) s.textContent = ageText(now - flowers[i].plantedAt); }), 1000);
  }
  function exit() {
    backToReal(); save();
    QG.lab.active = false;
    clearInterval(ticker);
    [panel, chip, style].forEach(n => n.remove());
    panel = chip = style = null;
    document.getElementById('plant').disabled = plantWas;
  }

  QG.lab = {
    active: false,
    offset: () => offset,
    plant: () => create(0),
    // called by app.js on every frame with the state it is about to show
    apply(st) {
      now = st.now;
      if (!QG.lab.active) return;
      const p = performance.now(), step = Math.min(1, (p - stamp) / 3000);
      stamp = p;
      if (phase !== null) st.cycle = phase;
      const target = storm ? 1 : rain;
      if (target === null) level = st.wet;
      else { level += Math.max(-step, Math.min(step, target - level)); st.wet = level; st.flash = 0; st.bow = 0; }
      if (storm) { st.flash = Math.max(0, 1 - (p % 6000) / 800); st.slot = 't' + Math.floor(p / 6000); }
      if (bow) st.bow = 1;
      if (sprouts) st.sprouts = [{ seed: 'test', age: p - sprouts }];
      if (play) {
        const f = flowers.find(x => x.id === play.id), k = Math.min(1, (p - play.at) / 45000);
        if (f) f.plantedAt = now - (k < .45 ? k / .45 * 12 * H : k < .65 ? 12 * H + (k - .45) / .2 * (29 * D - 12 * H) : 29 * D + (k - .65) / .35 * D);
        if (!f || k === 1) { play = null; save(); }
      }
      if (!show) return;
      st.items = st.items.concat(flowers.map(f => ({ ...f, name: 'Test flower', bloomsAt: f.plantedAt + 12 * H })));
      st.mine = new Set([...st.mine, ...flowers.filter(f => f.mine).map(f => f.id)]);
    }
  };

  // Secret door: five quick clicks on the site title. Nothing is added to the page before that.
  let taps = [];
  addEventListener('click', e => {
    const box = document.querySelector('h1').getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) return;
    taps = [...taps.filter(t => e.timeStamp - t < 3000), e.timeStamp];
    if (taps.length >= 5) { taps = []; enter(); }
  }, true);
})();
