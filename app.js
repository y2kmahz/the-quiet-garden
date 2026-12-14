
(() => {
  const $ = id => document.getElementById(id);
  const data = QG.data;

  let snap;
  let syncedAt = 0;
  let last = 0;
  let planted = 0;
  let warned = false;
  let hasInitialSnapshot = false;
  let knownSeedIds = new Set();

  const PAYMENT_URL = 'https://reymit.ir/donationss?int';

  const now = () =>
    snap.clock.now + (performance.now() - syncedAt) * data.speed;


  // Shared day/night cycle, a pure function of server time.
  // 15-minute cycle, four phases of 3:45. Slots are counted from the Unix epoch,
  // so morning starts at :00, :15, :30 and :45. Change OFFSET_MS if your slots differ.
  const CYCLE_MS = 15 * 60000;
  const OFFSET_MS = 0;
  const ORDER = ['morning', 'day', 'sunset', 'night']; // equal quarters

  // [position in cycle, sky hour]
  const SKY = [
    [0, 5.5], [0.125, 7.5], [0.25, 10], [0.375, 13], [0.5, 16.5],
    [0.625, 18.5], [0.75, 20.3], [0.875, 25], [1, 29.5]
  ];

  const position = ms =>
    ((((ms - OFFSET_MS) % CYCLE_MS) + CYCLE_MS) % CYCLE_MS) / CYCLE_MS;

  const scheduled = ms => ORDER[Math.floor(position(ms) * ORDER.length)];

  const skyHour = u => { // u = position in the cycle, 0..1
    const i = SKY.findIndex(k => k[0] > u);
    const [a, x] = SKY[i - 1];
    const [b, y] = SKY[i];
    return (x + (y - x) * (u - a) / (b - a)) % 24;
  };

  // Console diagnostic only: the animation never freezes or jumps.
  function checkSchedule() {
    const phase = String(snap.clock.phase || '').toLowerCase();
    const t = snap.clock.now;
    if (warned || !phase) return;

    if (![-3000, 0, 3000].some(d => scheduled(t + d) === phase)) {
      warned = true;
      console.warn(
        `garden_clock says "${phase}" but the 15-minute slot gives ` +
        `"${scheduled(t)}". Check OFFSET_MS in app.js.`
      );
    }
  }

  // Shared rain schedule, calculated from server time.
  const FADE = 20000;

  
// One shared rain decision per 15-minute cycle (about one in three).
  const spell = ms => {
    let h = Math.imul(Math.floor(ms / 900000) ^ 0x5bd1e995, 0x9e3779b1) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 0x85ebca77) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    if (h % 2 !== 0) return null; // about every other cycle, at an irregular minute
    const begin = (1 + (h >>> 8) % 7) * 60000;
    return { h, at: ms % 900000, begin, end: begin + (3 + (h >>> 16) % 4) * 60000 };
  };
  const unit = v => Math.max(0, Math.min(1, v));
  const shower = ms => {
    const c = spell(ms);
    return c ? unit(Math.min((c.at - c.begin) / FADE, (c.end - c.at) / FADE)) : 0;
  };

  // Test switch in any mode: ?rain=1 or ?rain=0 (changes only your own view).
  const forced = new URLSearchParams(location.search).get('rain');

  // Mushrooms stay for 20 minutes after each shower, the same for every visitor.
  const sproutsAt = ms => {
    if (forced === '1') return [{ seed: 'preview', age: performance.now() }];
    const list = [], block = Math.floor(ms / 900000);
    for (let b = block - 2; b <= block; b++) {
      const c = spell(b * 900000), age = c ? ms - (b * 900000 + c.end) : -1;
      if (age >= 0 && age < 1200000) list.push({ seed: 'r' + b, age });
    }
    return list;
  };

  // Rainbow around the end of a shower; soft lightning in some showers.
  const events = ms => {
    const c = spell(ms);
    if (!c || forced !== null || snap.clock.rain !== undefined) return { bow: 0 };
    const d = c.at - c.end, slot = Math.floor(ms / 9000);
    const strike = (c.h >>> 20) % 3 === 0 && shower(ms) >= 1 && (Math.imul(slot, 2654435761) >>> 0) % 100 < 35;
    return {
      bow: unit(Math.min((d + 30000) / 20000, (90000 - d) / 20000)),
      flash: strike ? unit(1 - (ms % 9000) / 800) : 0,
      slot
    };
  };

  // Flowers planted from this browser. After a purchase, return to ?mine=ITEM_ID.
  const mine = new Set();
  try { JSON.parse(localStorage.getItem('qg-mine') || '[]').forEach(id => mine.add(id)); } catch {}
  const claim = id => {
    mine.add(id);
    try { localStorage.setItem('qg-mine', JSON.stringify([...mine])); } catch {}
  };
  const given = new URLSearchParams(location.search).get('mine');
  if (given) claim(given);

  const WORDS = {
    Daisy: ['Small beginnings are still beginnings. Yours is a lovely one.', 'May today feel light, simple and kind to you.'],
    Poppy: ['Your courage shows, even on the quiet days.', 'Rest is not stopping. It is how you bloom again.'],
    Tulip: ['You planted something gentle. May gentleness find you too.', 'A new season is already on its way to you.'],
    Lavender: ['Breathe out. Nothing needs to be solved this minute.', 'May your mind be as calm as an evening field.'],
    Sunflower: ['Turn toward what warms you. You deserve that light.', 'Someone’s day is brighter because you are in it.'],
    Cornflower: ['Hope can be small and blue and still fill a field.', 'You are allowed to grow at your own pace.']
  };

  const card = document.createElement('div');
  card.id = 'card'; card.hidden = true; card.setAttribute('role', 'status');
  document.body.append(card);

  // Small, temporary announcement. No donor details are shown unless the API
  // supplies a verified opt-in field; the current public API response does not.
  const toastStyle = document.createElement('style');
  toastStyle.textContent = `
    #qg-donation-toast {
      position: fixed; z-index: 10000; left: 50%; bottom: max(24px, env(safe-area-inset-bottom));
      transform: translate(-50%, 18px); opacity: 0; pointer-events: none;
      width: min( min(92vw, 430px), calc(100vw - 28px) );
      padding: 14px 18px; border: 1px solid rgba(255,255,255,.35);
      border-radius: 18px; background: rgba(25, 45, 34, .88); color: #fff;
      box-shadow: 0 12px 40px rgba(0,0,0,.2); text-align: center;
      font: 500 15px/1.45 Figtree, sans-serif;
      backdrop-filter: blur(12px); transition: opacity .35s ease, transform .35s ease;
    }
    #qg-donation-toast.qg-visible { opacity: 1; transform: translate(-50%, 0); }
    @media (prefers-reduced-motion: reduce) {
      #qg-donation-toast { transition: none; }
    }
  `;
  document.head.append(toastStyle);
  const donationToast = document.createElement('div');
  donationToast.id = 'qg-donation-toast';
  donationToast.setAttribute('role', 'status');
  donationToast.setAttribute('aria-live', 'polite');
  donationToast.textContent = 'A new seed has been planted in the garden.';
  document.body.append(donationToast);
  let toastTimer;
  const showDonationToast = () => {
    donationToast.textContent = 'A new seed has been planted in the garden.';
    donationToast.classList.add('qg-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => donationToast.classList.remove('qg-visible'), 6500);
  };

  const line = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

  $('scene').addEventListener('click', e => {
    const hit = QG.scene.hit(e.clientX, e.clientY);
    card.hidden = !hit;
    if (!hit) return;
    const { item, kind, age, wilt } = hit;
    const words = WORDS[kind][[...item.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 2];
    const hours = Math.ceil((item.bloomsAt - now() - (QG.lab?.offset() || 0)) / 36e5);
    const state = wilt ? 'Saying a gentle goodbye' : age >= 1 ? 'In full bloom' : `Blooms in about ${hours} h`;
    card.replaceChildren(
      line('h2', mine.has(item.id) ? `Your ${kind}` : kind),
      line('p', words),
      line('small', item.name === 'Wildflower' ? state : `${item.name} · ${state}`));
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') card.hidden = true; });
  let struck;

  const rainAt = ms =>
  forced !== null ? Number(forced === '1') :
  snap.clock.rain === undefined
    ? shower(ms)
    : Number(snap.clock.rain);

  async function sync() {
    try {
      const next = await data.fetch();

      const nextIds = new Set(next.items.map(it => String(it.id)));
      if (hasInitialSnapshot) {
        const hasNewSeed = [...nextIds].some(id => !knownSeedIds.has(id));
        if (hasNewSeed) showDonationToast();
      }
      knownSeedIds = nextIds;
      hasInitialSnapshot = true;

      snap = next;
      syncedAt = performance.now();
      checkSchedule();

      // Plant a Seed opens the external donation page in production.
      $('plant').disabled = false;
      $('note').textContent = data.preview
        ? 'Preview garden with sample data, not yet shared'
        : '';

      ui();
    } catch (e) {
      console.error(e);
      $('note').textContent =
        'The garden can’t be reached. Trying again shortly.';
    }
  }

  // What this browser shows right now. Test Mode (if opened) may adjust it locally.
  const view = () => {
    const t = now() + (QG.lab?.offset() || 0);
    const state = {
      ...events(t), now: t, cycle: position(t), wet: rainAt(t),
      sprouts: sproutsAt(t), items: snap.items, mine
    };
    QG.lab?.apply(state);
    state.hour = skyHour(state.cycle);
    return state;
  };

  function ui() {
    if (!snap) return;

    const { cycle, wet } = view();
    const phase = ['Morning', 'Daytime', 'Sunset', 'Night'][Math.floor(cycle * 4)];

    $('sky').textContent =
      phase +
      (wet > 0 ? ', raining' : ', clear');

    QG.audio.tick(wet);
  }

  function frame(ms) {
    requestAnimationFrame(frame);

    if (!snap || ms - last < 30) return;

    last = ms;

    const state = view();
    if (state.flash && struck !== state.slot) { struck = state.slot; QG.audio.thunder(); }

    QG.scene.draw(state, ms / 1000);
  }

  QG.audio.start();

  // The click on "Enter" is the interaction browsers need before playing sound.
  const welcome = $('welcome');
  welcome.showModal();
  welcome.addEventListener('cancel', e => e.preventDefault());
  $('enter').onclick = () => {
    welcome.classList.add('leaving');
    setTimeout(() => welcome.close(), 600);
  };

  $('plant').onclick = () => {
    // Test Mode remains local to this browser and never opens a payment page.
    if (QG.lab?.active) return QG.lab.plant();
    if (data.preview) {
      data.plant().then(sync).catch(e => {
        $('note').textContent = e.message;
      });
      return;
    }
    window.location.assign(PAYMENT_URL);
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync();
  });

  setInterval(sync, QG.config.refreshMs);
  setInterval(ui, 1000);

  sync();
  requestAnimationFrame(frame);
})();
