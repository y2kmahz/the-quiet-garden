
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

  // One sentence per flower: an opening from its species joined with a wish.
  const OPENINGS = {
    Daisy: ['Like a daisy opening to the morning', 'Simple and bright as these white petals', 'From one small and cheerful heart'],
    Poppy: ['Like a poppy glowing in open fields', 'Brave as red petals in the wind', 'Soft as silk yet standing tall'],
    Tulip: ['Like a tulip holding the first warmth of spring', 'Gentle as a cup filled with light', 'With the quiet grace of a new season'],
    Lavender: ['As calm as lavender at dusk', 'Carried on a slow, fragrant breeze', 'Where the purple spikes sway softly'],
    Sunflower: ['Like a sunflower turning to the sun', 'Golden as a long summer afternoon', 'Standing tall with an open face'],
    Cornflower: ['Blue as a clear sky after rain', 'Like a cornflower hiding among the wheat', 'Small, wild and wonderfully blue'],
    Rose: ['Like a rose unfolding one petal at a time', 'Deep as the colour at a rose’s heart', 'Wrapped in layers of quiet beauty'],
    Lily: ['Open as a lily beneath the stars', 'With the warm glow of an orange lily', 'Reaching outward in six bright petals'],
    Bluebell: ['Like bluebells nodding in the shade', 'With a chime only the meadow can hear', 'Bowing gently beside the path'],
    Cosmos: ['Light as cosmos dancing on thin stems', 'In the easy pink of a late summer day', 'Swaying freely under a wide sky'],
    Dandelion: ['Like dandelion seeds setting out on the air', 'Round and soft as a tiny moon', 'On the same breeze that carries wishes'],
    Iris: ['Like an iris lifting its violet flags', 'Elegant as evening by the water', 'With a streak of gold at the centre'],
    'Forget-me-not': ['Like forget-me-nots gathered close together', 'Tiny as these blue stars may be', 'As faithful as a flower that remembers']
  };
  const WISHES = [
    'may calm find its way to you', 'may today be gentle with you', 'you are doing better than you think',
    'may your heart feel a little lighter', 'something good is slowly growing for you', 'may you rest without any guilt',
    'your kindness matters more than you know', 'may hope meet you where you are', 'you are allowed to take your time',
    'may joy surprise you in small ways', 'the world is warmer with you in it', 'may your worries grow quiet tonight',
    'you are worthy of the care you give', 'may tomorrow open softly for you', 'every small step of yours counts',
    'may you feel at home in yourself', 'someone is grateful that you exist', 'may courage stay close beside you',
    'your light does not need to be loud', 'may peace settle around you', 'there is still so much beauty ahead of you',
    'may you find a reason to smile today', 'what you plant with love will not be wasted', 'may you breathe a little deeper',
    'you have come further than you can see', 'may gentle people find their way to you', 'it is alright to begin again',
    'may your dreams have room to bloom', 'you deserve the softness you wish for others', 'may good news travel to your door',
    'your presence is a quiet gift', 'may the heavy days pass kindly', 'trust the roots you cannot see',
    'may wonder return to your eyes', 'you are enough just as you are', 'may your path be lined with kindness',
    'let this be a moment that is only yours', 'may love come back to you in full', 'the best of your story is still unfolding',
    'may you always have somewhere to feel safe'
  ];

  // Flowers choose in planting order, so no two share a sentence (or, while
  // possible, a wish) and every visitor with the same garden sees the same one.
  const seedOf = text => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const sentenceFor = (target, targetKind) => {
    const items = snap.items.some(it => it.id === target.id) ? snap.items : [...snap.items, target];
    const used = new Set(), usedWishes = new Set();
    const order = [...items].sort((a, b) =>
      (a.id.startsWith('test-') - b.id.startsWith('test-')) || a.plantedAt - b.plantedAt || (a.id < b.id ? -1 : 1));
    for (const it of order) {
      const kind = it.id === target.id ? targetKind : QG.scene.flora(it.id);
      const openings = OPENINGS[kind], total = openings.length * WISHES.length;
      const start = seedOf(it.id) % total;
      let pick;
      for (let pass = 0; pass < 2 && pick === undefined; pass++) {
        for (let k = 0; k < total; k++) {
          const n = (start + k * 7) % total; // 7 visits every combination once
          const wish = Math.floor(n / openings.length);
          const text = `${openings[n % openings.length]}, ${WISHES[wish]}.`;
          if (used.has(text) || (pass === 0 && usedWishes.has(wish))) continue;
          pick = { text, wish };
          break;
        }
      }
      pick ??= { text: `${openings[0]}, ${WISHES[start % WISHES.length]}.`, wish: 0 };
      if (it.id === target.id) return pick.text;
      used.add(pick.text);
      usedWishes.add(pick.wish);
    }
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
  // Small flower card tucked into a corner, and the question before planting.
  toastStyle.textContent += `
    body #card { left: 16px; bottom: max(16px, env(safe-area-inset-bottom)); transform: none;
      width: min(240px, calc(100vw - 32px)); padding: 11px 14px; border-radius: 16px; text-align: left; }
    body #card h2 { font-size: 19px; }
    body #card p { margin: 4px 0 6px; font-size: 12.5px; line-height: 1.45; }
    body #card small { font-size: 11px; }
    @media (max-width: 900px) { body #card { left: 12px; bottom: calc(124px + env(safe-area-inset-bottom)); } }
    #confirm { margin: auto; width: min(320px, calc(100vw - 32px)); padding: 24px; text-align: center; color: #f6f3e8;
      background: rgba(16,34,30,.9); border: 1px solid rgba(246,243,232,.18); border-radius: 22px; }
    #confirm::backdrop { background: rgba(6,16,24,.4); }
    #confirm h2 { font: italic 500 26px/1.2 "Cormorant Garamond", Georgia, serif; }
    #confirm p { margin: 8px 0 18px; color: #d5ddd0; }
    #confirm div { display: flex; gap: 10px; justify-content: center; }
    #confirm .yes { background: #f3d58a; color: #243325; border: 0; }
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

  let cardTimer;
  $('scene').addEventListener('click', e => {
    const hit = QG.scene.hit(e.clientX, e.clientY);
    card.hidden = !hit;
    if (!hit) return;
    const { item, kind, age, wilt } = hit;
    const words = sentenceFor(item, kind);
    const hours = Math.ceil((item.bloomsAt - now() - (QG.lab?.offset() || 0)) / 36e5);
    const state = wilt ? 'Saying a gentle goodbye' : age >= 1 ? 'In full bloom' : `Blooms in about ${hours} h`;
    card.replaceChildren(
      line('h2', mine.has(item.id) ? `Your ${kind}` : kind),
      line('p', words),
      line('small', item.name === 'Wildflower' ? state : `${item.name} · ${state}`));
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { card.hidden = true; }, 9000);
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

  // Background music
  const backgroundMusic = new Audio('./music.mp3');
  backgroundMusic.loop = true;
  backgroundMusic.volume = 0.8;
  backgroundMusic.preload = 'auto';

  let musicStarted = false;

  const startBackgroundMusic = () => {
    if (musicStarted) return;

    backgroundMusic.play().then(() => {
      musicStarted = true;
      removeMusicListeners();
    }).catch(() => {
      // Autoplay blocked. Wait for the first user interaction.
    });
  };

  const removeMusicListeners = () => {
    document.removeEventListener('click', startBackgroundMusic);
    document.removeEventListener('touchstart', startBackgroundMusic);
    document.removeEventListener('keydown', startBackgroundMusic);
  };

  // Try autoplay immediately.
  startBackgroundMusic();

  // If blocked, start on the first interaction anywhere on the page.
  document.addEventListener('click', startBackgroundMusic);
  document.addEventListener('touchstart', startBackgroundMusic);
  document.addEventListener('keydown', startBackgroundMusic);

  const welcome = $('welcome');
  welcome.showModal();
  welcome.addEventListener('cancel', e => e.preventDefault());

  $('enter').onclick = () => {
    welcome.classList.add('leaving');
    setTimeout(() => welcome.close(), 600);
  };


  const confirmBox = document.createElement('dialog');
  confirmBox.id = 'confirm';
  confirmBox.setAttribute('aria-labelledby', 'confirmTitle');
  const choices = document.createElement('div');
  const no = Object.assign(line('button', 'Not now'), { type: 'button', autofocus: true });
  const yes = Object.assign(line('button', 'Yes, continue'), { type: 'button', className: 'yes' });
  choices.append(no, yes);
  const confirmText = line('p', '');
  confirmBox.append(Object.assign(line('h2', 'Plant a seed?'), { id: 'confirmTitle' }), confirmText, choices);
  document.body.append(confirmBox);
  no.onclick = () => confirmBox.close();

  const plantSeed = () => {
    if (data.preview) {
      data.plant().then(sync).catch(e => {
        $('note').textContent = e.message;
      });
      return;
    }
    window.location.assign(PAYMENT_URL);
  };
  yes.onclick = () => {
    confirmBox.close();
    plantSeed();
  };

  $('plant').onclick = () => {
    // Test Mode remains local to this browser and never opens a payment page.
    if (QG.lab?.active) return QG.lab.plant();
    confirmText.textContent = data.preview
      ? 'This adds a preview seed that only you can see.'
      : 'Are you sure? You will be taken to the donation page.';
    QG.audio.play?.('tap');
    confirmBox.showModal();
  };

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync();
  });

  setInterval(sync, QG.config.refreshMs);
  setInterval(ui, 1000);

  sync();
  requestAnimationFrame(frame);
})();
