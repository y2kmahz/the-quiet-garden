// Pure rendering. Receives state, knows nothing about the backend.
(() => {
  const cv = document.getElementById('scene'), g = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let seedN = 7;
  const rnd = () => (seedN = (seedN * 16807) % 2147483647) / 2147483647;
  const make = n => Array.from({ length: n }, () => [rnd(), rnd(), rnd()]);
  const stars = make(260), blades = make(2600), tufts = make(170), drops = make(420), trees = make(22), flies = make(34), moreBlades = make(8200);
  let W, H, small;

  function resize() {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight; small = W < 700;
    cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
  }
  addEventListener('resize', resize); resize();

  // hour, sky top, horizon, daylight
  const keys = [
    [0,[14,24,54],[44,66,104],0], [4.5,[10,18,45],[40,52,90],.02],
    [5.6,[44,56,108],[190,112,128],.2], [6.6,[104,134,188],[250,180,140],.6],
    [8,[98,152,212],[238,220,196],.9], [10,[82,148,212],[205,232,242],1],
    [15.5,[88,144,204],[214,232,226],1], [17.3,[104,140,194],[250,206,130],.85],
    [18.3,[104,100,158],[255,150,92],.62], [19,[90,72,140],[232,116,130],.42],
    [19.8,[52,44,108],[140,84,140],.2], [21,[14,24,60],[44,54,100],.04],
    [22.5,[14,24,54],[44,66,104],0], [24,[14,24,54],[44,66,104],0]];
  const clamp = v => Math.max(0, Math.min(1, v));
  const ease = v => { const x = clamp(v); return x * x * (3 - 2 * x); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const rgb = (c, a = 1) => `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;

  function light(h, wet) {
    let i = 0; while (h >= keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], u = (h - a[0]) / (b[0] - a[0]);
    const t = u * .5 + ease(u) * .5; // gentle easing without stalling at each colour
    const L = a[3] + (b[3] - a[3]) * t;
    const gray = mix([30,36,48], [138,150,162], L);
    const warm = ease(Math.max(1 - Math.abs(h - 18.3) / 2, 1 - Math.abs(h - 6.5) / 1.8));
    return { top: mix(mix(a[1], b[1], t), gray, wet * .45), low: mix(mix(a[2], b[2], t), gray, wet * .4), L, warm };
  }
  // ground colour under the current light
  const tone = (s, day, haze = 0) => {
    let c = mix(mix(day, [22,42,70], .66), day, s.L); // moonlit, not black
    c = mix(c, [224,142,82], s.warm * .12);
    return mix(c, s.low, haze);
  };
  const glow = (x, y, r, c, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgb(c, a)); gr.addColorStop(1, rgb(c, 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const dot = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const ridge = (x, base, amp, p) =>
    H * base + H * amp * (Math.sin(x / W * 5 + p) + .4 * Math.sin(x / W * 13 + p * 3));

  let orb = null; // sun or moon on screen, for rays and reflection
  function sky(s, cycle, t, wet) {
    orb = null;
    const gr = g.createLinearGradient(0, 0, 0, H * .52);
    gr.addColorStop(0, rgb(mix(s.top, [20,34,82], .18))); gr.addColorStop(.42, rgb(s.top));
    gr.addColorStop(.75, rgb(mix(s.top, s.low, .55))); gr.addColorStop(1, rgb(s.low));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const night = Math.max(0, 1 - s.L * 2.5) * (1 - wet);
    if (night > 0) for (const [x, y, z] of stars) {
      g.globalAlpha = night * (.5 + .5 * Math.sin(t * (.4 + z) + x * 90));
      dot(x * W, y * H * .55, .4 + z * z * 1.3, '#fff');
    }
    g.globalAlpha = 1;
    if (night > 0) milkyWay(night);
    // Sun and moon rise and set behind the hills; neither ever swaps or jumps.
    const arc = (p, lift) => [W * (.08 + .84 * p), H * (.66 - lift * Math.sin(Math.PI * p))];
    // Sun: first three quarters of the cycle. Moon: the last quarter.
    const sunP = (cycle > .875 ? cycle - 1 : cycle) / .75;
    if (sunP > -.04 && sunP < 1.04) {
      const [x, y] = arc(sunP, .51);
      const high = ease(Math.sin(Math.PI * sunP) * 1.8);
      const c = mix([255,132,70], [255,246,214], high);
      g.globalAlpha = (1 - wet * .85) * ease((sunP + .04) / .08) * ease((1.04 - sunP) / .08);
      orb = { x, y, c, a: g.globalAlpha, sun: true };
      glow(x, y, H * .4, c, .55);
      dot(x, y, 34 - 6 * high, rgb(c));
    }
    const moonP = (cycle - .75) / .25;
    if (moonP > 0) {
      const [x, y] = arc(moonP, .5);
      g.globalAlpha = (1 - wet * .85) * ease(moonP / .16) * ease((1 - moonP) / .12);
      if (!orb || moonP > .1) orb = { x, y, c: [225,235,255], a: g.globalAlpha };
      glow(x, y, H * .2, [232,240,255], .28);
      dot(x, y, 22, '#e8f0ff');
      for (const [dx, dy, r] of [[-6,-4,5],[7,6,4],[4,-9,2.5]]) dot(x + dx, y + dy, r, 'rgba(150,165,195,.4)');
    }
    g.globalAlpha = 1;
    // low rain clouds
    if (wet > 0) for (let i = 0; i < 14; i++) {
      const cx = ((i * .09 * W + t * (6 + i % 4 * 2)) % (W + 600)) - 300;
      glow(cx, H * (.02 + (i % 4) * .05), 170, mix([22,28,40], [96,108,124], s.L), .32 * wet);
    }
    clouds(s, t, wet);
  }

  // Life on the water and in the air. Fish, ducks and birds follow shared time.
  let clock = 0, ducks = [], light_ = { L: 1 };
  const shoreAt = x => H * (.608 - .078 * Math.pow(Math.abs(x / W - .52) * 2, 1.8) + .007 * Math.sin(x / W * 21));
  const ring = (x, y, p, size) => {
    if (p <= 0 || p >= 1) return;
    g.save(); g.beginPath(); g.moveTo(0, H * .55);
    g.lineTo(W, H * .55);
    for (let k = W; k >= 0; k -= 12) g.lineTo(k, Math.max(H * .55, shoreAt(k) - 3));
    g.clip(); // nothing spreads past the banks
    g.strokeStyle = `rgba(225,240,250,${.5 * (1 - p)})`; g.lineWidth = 1;
    g.beginPath(); g.ellipse(x, y, size * p, size * p * .28, 0, 0, 7); g.stroke(); g.restore();
  };
  function lakeLife(s) {
    // lily pads with a few pale blooms near the banks
    for (let i = 0; i < 16; i++) {
      const [u, v, w] = flies[i], x = W * (i % 2 ? .33 + u * .09 : .62 + u * .09), y = H * (.575 + v * .022);
      const r = 4 + w * 6;
      g.fillStyle = rgb(tone(s, [70,132,84], .12)); g.beginPath(); g.ellipse(x, y, r, r * .36, 0, .5, 6.6); g.lineTo(x, y); g.fill();
      if (i % 4 === 0) for (const d of [-1, 0, 1]) leaf(x, y - 1, -Math.PI / 2 + d * .8, r * .8, r * .28, rgb(tone(s, [250,200,214], .08)));
    }
    // the fish: water rings go underneath the ducks, the fish itself above them
    const slot = Math.floor(clock / 11000), ms = clock % 11000, leaps = [];
    if (hash('fish' + slot) % 3 !== 0) leaps.push([W * (.4 + hash('fx' + slot) % 22 / 100), H * .59, ms, slot % 2 ? 1 : -1]);
    for (const e of fx) if (e.type === 'water') {
      const age = since(e) * 1000;
      for (const delay of [0, 350, 700]) ring(e.x, e.y, (age - delay) / 2400, 52 - delay * .025);
      if (e.fish) leaps.push([e.x, e.y, age - 500, e.x < W / 2 ? 1 : -1]);
    }
    for (const leap of leaps) fishRings(...leap);

    // two ducks gliding slowly; all wakes first, so no ring ever crosses a duck
    ducks = [0, 1].map(i => {
      const p = (clock / 90000 + i * .055) % 1;
      return { i, x: W * (.34 + p * .34), y: H * (.571 + i * .006), r: Math.max(4, H * .008), a: ease(Math.min(p, 1 - p) * 10) };
    });
    for (const { x, y, r, a } of ducks) {
      g.globalAlpha = a;
      for (const k of [1, 2, 3]) ring(x - k * r * 1.8, y + r * .4, k / 4, r * 2.4);
    }
    for (const { i, x, y, r, a } of ducks) {
      const e = find('duck', i), age = e ? since(e) : 9;
      const dive = ease(age / .5) * ease((2.4 - age) / .6); // 0 gliding, 1 head under water
      if (dive) { ring(x + r * 1.5, y + r * .5, (age - .3) / 1.4, r * 3.4); ring(x + r * 1.5, y + r * .5, (age - .9) / 1.4, r * 2.6); }
      g.globalAlpha = a;
      const body = rgb(tone(s, [244,238,222], .06)), beak = rgb(tone(s, [240,160,60]));
      g.save(); g.translate(x, y); g.rotate(dive * .55); // tail tips up as the head goes down
      g.fillStyle = body; g.beginPath(); g.ellipse(0, -dive * r * .2, r * 1.3, r * .6, 0, 0, 7); g.fill();
      leaf(-r, -dive * r * .2, Math.PI + .5, r * .8, r * .25, body);
      g.restore();
      if (dive < .75) {
        const hx = x + r * (1 + dive * .5), hy = y - r * .8 + dive * r * 1.5;
        g.strokeStyle = body; g.lineWidth = r * .45; g.beginPath(); g.moveTo(x + r * .7, y); g.lineTo(hx, hy); g.stroke();
        dot(hx, hy, r * .45, body);
        leaf(hx + r * .3, hy + r * .05, .15 + dive, r * .7, r * .2, beak);
      }
      g.globalAlpha = 1;
    }
    for (const leap of leaps) leapingFish(s, ...leap);
  }

  function air(s, t, wet) {
    if (wet > 0) return;
    // a distant flock in the soft light of morning and evening
    const flight = (clock % 75000) / 75000;
    if (s.warm > .15) {
      g.strokeStyle = rgb(tone(s, [40,44,66]), .55 * s.warm); g.lineWidth = 1.3;
      for (let i = 0; i < 7; i++) {
        const x = flight * (W + 300) - 150 - i * 22 - (i % 3) * 9, y = H * (.2 + .018 * Math.abs(i - 3)) + Math.sin(t * .5 + i) * 5;
        const flap = Math.sin(t * 3 + i) * 3;
        g.beginPath(); g.moveTo(x - 7, y - flap); g.quadraticCurveTo(x - 3, y - 3, x, y); g.quadraticCurveTo(x + 3, y - 3, x + 7, y - flap); g.stroke();
      }
    }
    // dandelion seeds drifting by
    if (s.L > .3) for (let i = 0; i < (small ? 14 : 28); i++) {
      const [u, v, w] = stars[60 + i];
      const x = ((u * W + t * (7 + w * 9)) % (W + 40)) - 20, y = H * (.5 + v * .42) + Math.sin(t * .4 + w * 20) * 22;
      g.strokeStyle = `rgba(255,252,238,${.55 * s.L})`; g.lineWidth = .7; g.beginPath();
      for (let k = 0; k < 6; k++) { g.moveTo(x, y); g.lineTo(x + Math.cos(k * 1.05 + t * .2) * 4, y + Math.sin(k * 1.05 + t * .2) * 4); }
      g.stroke();
    }
  }

  // Deep valley: two mountain ranges, a pine ridge, a lake, then the near banks.
  const land = (top, fill) => {
    g.fillStyle = fill; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 6; x += 6) g.lineTo(x, top(x));
    g.lineTo(W, H); g.fill();
  };
  const fade = (y0, y1, c0, c1) => {
    const gr = g.createLinearGradient(0, H * y0, 0, H * y1);
    gr.addColorStop(0, rgb(c0)); gr.addColorStop(1, rgb(c1));
    return gr;
  };
  function mist(s, y, t, a) {
    for (let i = 0; i < 4; i++) {
      const x = ((i * .31 * W + t * (2 + i)) % (W * 1.5)) - W * .25;
      g.save(); g.translate(x, H * y); g.scale(1, .12);
      glow(0, 0, W * .3, s.low, a); g.restore();
    }
  }
  function pines(top, from, count, height, color) {
    g.fillStyle = color; g.beginPath();
    for (let i = 0; i < count; i++) {
      const [u, v, w] = blades[from + i], x = u * W;
      if (Math.sin(u * 23 + from) > .55) continue; // clearings between groves
      const y = top(x) + 3 + v * H * .012, h = H * height * (.5 + w);
      const shake = from === 300 ? wobble('pine', i, 9) * h * .16 : 0;
      if (from === 300 && y > 0) pineSpots[i] = { type: 'pine', n: i, x, y, r: h / 3, wide: 1.2, tall: 3.1 };
      for (let k = 0; k < 5; k++) {
        const lean = shake * (1 - k / 5), ty = y - h + k * h * .17, half = h * (.07 + k * .05), low = ty + h * .27;
        g.moveTo(x + lean, ty); g.lineTo(x + lean + half, low); g.lineTo(x + lean + half * .35, low - h * .05); g.lineTo(x + lean + half * .1, low + h * .02);
        g.lineTo(x + lean - half * .4, low - h * .05); g.lineTo(x + lean - half * .95, low + h * .01);
      }
    }
    g.fill();
  }
  const peaks = (base, amp, f, p) => x => {
    const u = x / W * f + p;
    return H * (base - amp * (1 - Math.abs(Math.sin(u))) - amp * .3 * (1 - Math.abs(Math.sin(u * 2.7 + p))) - amp * .08 * Math.sin(u * 9));
  };

  // Mountains from layered noise: broken ridgelines, shaded faces, sunlit spurs.
  const rand = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
  const noise = (x, seed) => {
    const i = Math.floor(x), f = x - i;
    return lerp(rand(i + seed), rand(i + 1 + seed), f * f * (3 - 2 * f));
  };
  function mountain(s, base, amp, f, seed, color, haze, snowy) {
    const ridge = x => {
      const u = x / W * f;
      const n = .56 * noise(u, seed) + .27 * noise(u * 2.3, seed + 9) + .12 * noise(u * 5.3, seed + 23) + .05 * noise(u * 13, seed + 41);
      return H * (base - amp * 1.7 * Math.pow(n, 1.6));
    };
    const rock = tone(s, color, haze), foot = H * (base + .03);
    land(ridge, fade(base - amp, base + .04, rock, mix(rock, s.low, .7)));
    const side = 1; // fixed light direction, so the mountains never change shape
    const shade = rgb(mix(rock, [22,30,62], .45), .2), lit = rgb(mix(rock, s.low, .55), .32);
    for (let x = 0; x <= W; x += 6) {
      const top = ridge(x);
      if (top > ridge(x - 18) || top >= ridge(x + 18) || top > ridge(x - 6) || top >= ridge(x + 6)) continue;
      let end = x;
      while (Math.abs(end - x) < W * .12 && ridge(end + side * 6) >= ridge(end) - 1) end += side * 6;
      const reach = end - x, drop = foot - top;
      g.fillStyle = shade; g.beginPath(); g.moveTo(x, top);
      for (let k = x; side * (end - k) > 0; k += side * 6) g.lineTo(k, ridge(k));
      g.lineTo(end, ridge(end));
      g.lineTo(x + reach * .8 + drop * .25, top + drop * .8); g.lineTo(x + reach * .2 + drop * .55, foot);
      g.lineTo(x + reach * .12 + (rand(x) - .5) * 14, top + drop * .55);
      g.lineTo(x - side * 3, top + drop * .28); g.fill();
      g.strokeStyle = lit; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, top);
      let px = x;
      for (let k = 1; k <= 4; k++) { px -= side * (6 + rand(x + k) * 12); g.lineTo(px, top + drop * k * .16); }
      g.stroke();
    }
    g.strokeStyle = rgb(mix(rock, [20,28,56], .5), .08); g.lineWidth = 1;
    g.beginPath();
    for (let x = 4; x < W; x += 13) {
      let px = x + rand(x + seed) * 9, py = ridge(px) + 3;
      g.moveTo(px, py);
      for (let k = 0; k < 4; k++) { px += 3 + rand(px + k) * 8; py += 5 + rand(py + k) * H * .012; g.lineTo(px, py); }
    }
    g.stroke();
    if (snowy) {
      g.fillStyle = rgb(mix(rock, [244,248,255], .3 + .4 * s.L), .85);
      const line = H * (base - amp * .62);
      g.beginPath();
      for (let x = 0; x <= W; x += 6) g.lineTo(x, Math.min(ridge(x), line));
      for (let x = W; x >= 0; x -= 6) {
        const top = ridge(x), deep = Math.max(0, line - top);
        g.lineTo(x, Math.min(top, line) + deep * (.25 + .6 * noise(x / 17, seed)));
      }
      g.fill();
    }
    return ridge;
  }

  // Automatic lightness: if frames keep arriving late, draw less grass and rain.
  // It only steps down, so the meadow never flickers between two densities.
  let quality = 1, previous = 0, spent = 0, frames = 0, warmup = 60;
  function pace() {
    const time = performance.now(), gap = time - previous;
    previous = time;
    if (gap > 250) return; // hidden tab or first frame, not a slow device
    if (warmup > 0) { warmup--; return; }
    spent += gap; frames++;
    if (frames < 90) return;
    if (spent / frames > 45 && quality > .4) { quality = Math.max(.4, quality - .15); warmup = 30; }
    spent = frames = 0;
  }

  // Grass on the distant banks: the same clumps, blade shape and colours as in front, only smaller.
  function fur(s, top, floor, from, count, height, haze, t) {
    const at = i => blades[i % blades.length];
    for (let k = 0; k < SHADES; k++) {
      g.fillStyle = rgb(tone(s, [48 + k * 8, 92 + k * 9, 40 + k * 3], haze));
      g.beginPath();
      for (let c = k; c < count * quality / 5; c += SHADES) {
        const [u, v, w] = at(from + c), rx = ((u + c * .618034) % 1) * W;
        const ry = top(rx) + 3 + ((v + c * .381966) % 1) * Math.max(0, H * floor - top(rx));
        for (let j = 0; j < 5; j++) {
          const [a, b, d] = at(from + c * 5 + j + 7);
          const h = H * height * (.5 + d) * (.55 + w * 1.05), x = rx + (j - 2) * h * .1 + (a - .5) * 5, y = ry + (b - .5) * 3;
          const lean = (j - 2) * .24 + (d - .5) * .4, bend = (wind(x, t) * .24 + brushAt(x, y)) * h;
          const tip = x + lean * h * .45 + bend, mid = x + lean * h * .07 + bend * .28, half = .35 + H * height * .08;
          g.moveTo(x - half, y);
          g.quadraticCurveTo(mid - half * .6, y - h * .7, tip, y - h * (1 - Math.abs(lean) * .2));
          g.quadraticCurveTo(mid + half * .6, y - h * .7, x + half, y);
        }
      }
      g.fill();
    }
  }

  // Broadleaf tree: forked trunk and hundreds of leaves, dark underneath and lit on top.
  function tree(x, y, r, seed, s, t) {
    const sway = wind(x, t) * r * .06 + wobble('tree', seed, 9) * r * .55, bark = rgb(tone(s, [78,58,44], .06));
    g.fillStyle = bark; g.beginPath(); g.moveTo(x - r * .16, y); g.quadraticCurveTo(x - r * .05, y - r * .7, x - r * .05, y - r * 1.5);
    g.lineTo(x + r * .06, y - r * 1.5); g.quadraticCurveTo(x + r * .06, y - r * .7, x + r * .19, y); g.fill();
    g.strokeStyle = bark; g.lineWidth = Math.max(1, r * .06); g.beginPath();
    for (const [dx, dy] of [[-.7,1.7],[.7,1.8],[-.3,2.3],[.35,2.2]]) {
      g.moveTo(x, y - r * .9); g.quadraticCurveTo(x + dx * r * .3, y - r * 1.5, x + dx * r + sway, y - r * dy);
    }
    g.stroke();
    const clumps = [[0,2.55,.62],[-.6,2.15,.6],[.62,2.2,.58],[-.95,1.65,.45],[.95,1.7,.46],[-.3,1.75,.55],[.35,1.8,.55],[0,2.1,.66]];
    [[34,72,46],[58,104,54],[96,142,66]].forEach((shade, layer) => {
      g.fillStyle = rgb(tone(s, shade, .08)); g.beginPath();
      clumps.forEach(([cx, cy, cr], c) => {
        for (let k = 0; k < (small ? 8 : 15); k++) {
          const [a, b] = blades[(seed * 37 + c * 29 + k * 3 + layer * 211) % blades.length];
          const d = Math.sqrt(b) * cr * r * (1.05 - layer * .18);
          const lx = x + cx * r + Math.cos(a * 6.283) * d + sway * cy * .5;
          const ly = y - cy * r + Math.sin(a * 6.283) * d * .8 - (layer - 1) * r * .13;
          g.moveTo(lx, ly); g.ellipse(lx, ly, r * .13, r * .085, a * 9, 0, 6.29);
        }
      });
      g.fill();
    });
  }

  // Soft illustrated clouds: rounded tops, flat bases, lit from above, like the rest of the valley.
  function clouds(s, t, wet) {
    const lit = mix(mix(s.low, [255,255,255], .2 + .55 * s.L), [158,170,188], wet * .6);
    const shade = mix(mix(s.top, lit, .5), [96,108,132], wet * .5);
    const scale = Math.max(.6, Math.min(1.25, W / 1100));
    [[.04,.17,1.15,4,.62],[.3,.27,.7,2.6,.45],[.52,.12,.85,3.4,.55],[.73,.31,.55,2,.38],[.9,.2,1,4.4,.5]].forEach(([at, row, size, speed, alpha], n) => {
      const w = 270 * size * scale, x = ((at * (W + 600) + t * speed) % (W + 600)) - 300, y = H * row;
      const shape = (dy, k) => {
        g.beginPath();
        [[-.4,.07],[-.27,.11],[-.11,.13],[.06,.17],[.21,.11],[.33,.09],[.45,.05]].forEach(([dx, r], i) => {
          const rx = r * w * k * (.8 + rand(n * 11 + i) * .6), ry = rx * .66;
          const cx = x + dx * w * k, cy = y - ry * .4 + dy;
          g.moveTo(cx + rx, cy); g.ellipse(cx, cy, rx, ry, 0, 0, 6.29);
        });
        g.ellipse(x, y - w * .025 + dy, w * .5 * k, w * .055, 0, 0, 6.29);
        g.fill();
      };
      g.save(); g.beginPath(); g.rect(x - w, y - w, w * 2, w + w * .012); g.clip();
      const gr = g.createLinearGradient(0, y - w * .26, 0, y);
      gr.addColorStop(0, rgb(lit, alpha)); gr.addColorStop(1, rgb(shade, alpha * .75));
      g.fillStyle = gr; shape(0, 1);
      g.fillStyle = rgb(lit, alpha * .3); shape(-w * .012, .78);
      g.restore();
    });
  }

  // Little answers to a click. They are private to this visitor and last a few seconds.
  let fx = [], treeSpots = [], pineSpots = [];
  const since = e => (performance.now() - e.at) / 1000;
  const find = (type, id) => fx.find(e => e.type === type && e.id === id);
  // a gentle, fading wobble
  const wobble = (type, id, speed) => {
    const e = find(type, id);
    if (!e) return 0;
    const a = since(e);
    return Math.sin(a * speed) * Math.exp(-a * 1.3) * ease(a * 6);
  };
  function react(px, py) {
    fx = fx.filter(e => since(e) < 4.5);
    const at = performance.now(), add = (type, id, more) => {
      fx = fx.filter(e => !(e.type === type && e.id === id));
      fx.push({ type, id, at, ...more });
      QG.audio?.play?.(more?.fish ? 'splash' : type); // a small sound for each answer
    };
    const flower = QG.scene.hit(px, py);
    if (flower) return add('flower', flower.item.id);
    const duck = ducks.find(d => d.a > .3 && Math.hypot(px - d.x, py - d.y) < Math.max(22, d.r * 3));
    if (duck) return add('duck', duck.i);
    // of all trees under the finger, the one drawn in front; broadleaf trees stand before the pines
    const front = list => list.filter(Boolean).filter(p => (Math.abs(px - p.x) < p.r * p.wide && py > p.y - p.r * p.tall && py < p.y - p.r * .9)
      || (Math.abs(px - p.x) < Math.max(8, p.r * .5) && py >= p.y - p.r * .9 && py < p.y + 6)).sort((a, b) => b.y - a.y)[0];
    const tree = front(treeSpots) || front(pineSpots);
    if (tree) return add(tree.type, tree.n);
    if (py > H * .548 && py < shoreAt(px)) return add('water', at, { x: px, y: py, fish: Math.random() < .35 });
    if (py < H * .4 && light_.L < .25) add('star', at, { x: px, y: py, seed: Math.floor(Math.random() * 1000) });
  }
  function fallingLeaves(p, s) {
    const e = find('tree', p.n);
    if (!e) return;
    const a = since(e);
    for (let i = 0; i < 12; i++) {
      const k = a - i * .09;
      if (k <= 0) continue;
      const x = p.x + (rand(i + p.n) - .5) * p.r * 2.4 + Math.sin(k * 2.6 + i) * p.r * .5;
      const y = Math.min(p.y + 2, p.y - p.r * (1.5 + rand(i * 3) * 1.2) + k * k * p.r * .12 + k * p.r * .55);
      leaf(x, y, Math.sin(k * 3 + i) * 1.4, p.r * .34, p.r * .13, rgb(tone(s, i % 3 ? [142,184,72] : [214,178,80], .05), ease((4.5 - a) / 1.2)));
    }
  }
  function pollen(id, x, y, size) {
    const e = find('flower', id);
    if (!e) return;
    const a = since(e);
    for (let i = 0; i < 16; i++) {
      const angle = i * 2.4, out = (1 - Math.exp(-a * 1.4)) * size * (1.2 + rand(i) * 2);
      glow(x + Math.cos(angle) * out + Math.sin(a * 2 + i) * 3, y + Math.sin(angle) * out * .5 - a * size * (.5 + rand(i + 5)),
        3.5 + rand(i + 9) * 2.5, [255,226,130], .85 * ease((3.2 - a) / 1.6) * ease(a * 5));
    }
  }
  function fishRings(x0, y0, ms, dir) {
    const reach = H * .06;
    ring(x0, y0, ms / 2200, 34); ring(x0, y0, (ms - 350) / 2200, 24);
    ring(x0 + dir * reach, y0, (ms - 1300) / 2400, 40); ring(x0 + dir * reach, y0, (ms - 1650) / 2400, 26);
  }
  function leapingFish(s, x0, y0, ms, dir) {
    const reach = H * .06, p = ms / 1300;
    if (p <= 0 || p >= 1) return;
    const r = Math.max(6, H * .012), skin = rgb(tone(s, [236,158,92], .05));
    g.save(); g.translate(x0 + dir * reach * p, y0 - Math.sin(Math.PI * p) * H * .045);
    g.rotate(Math.atan2(-Math.cos(Math.PI * p) * H * .045 * Math.PI, dir * reach));
    g.fillStyle = skin; g.beginPath(); g.ellipse(0, 0, r, r * .38, 0, 0, 7); g.fill();
    for (const d of [-1, 1]) leaf(-r * .85, 0, Math.PI + d * .55, r * .7, r * .25, skin);
    dot(r * .55, -r * .08, r * .09, '#2a2018');
    g.restore();
  }

  // A shooting star that glides: soft start, long tapering tail, a few sparks left behind.
  function shootingStar(now) {
    const slot = Math.floor(now / 19000), p = (now % 19000) / 2600;
    if (p < 1 && !(hash('star' + slot) % 2)) {
      const dir = hash('d' + slot) % 2 ? 1 : -1;
      drawStar(p, W * (dir > 0 ? .08 : .58) + hash('x' + slot) % 100 / 100 * W * .3, H * (.04 + hash('y' + slot) % 14 / 100), dir, slot);
    }
  }
  function wishes() { // the ones a visitor asks for
    for (const e of fx) if (e.type === 'star' && since(e) < 2.2) drawStar(since(e) / 2.2, e.x, e.y, e.x < W / 2 ? 1 : -1, e.seed);
  }
  function drawStar(p, x0, y0, dir, slot) {
    const span_ = Math.max(200, W * .28);
    const at = q => {
      const e = 1 - Math.pow(1 - q, 1.7);
      return [x0 + dir * e * span_, y0 + e * H * .11 + e * e * H * .03];
    };
    const light = ease(p * 5) * ease((1 - p) * 2.2), tail = .34 * Math.sin(Math.PI * Math.min(1, p * .9 + .05));
    g.lineCap = 'round';
    for (let i = 0; i < 28; i++) {
      const a = at(Math.max(0, p - tail * i / 28)), b = at(Math.max(0, p - tail * (i + 1) / 28)), k = 1 - i / 28;
      g.strokeStyle = `rgba(${190 + 65 * k | 0},${210 + 45 * k | 0},255,${light * k * k})`; g.lineWidth = .3 + 2.6 * k;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    g.lineCap = 'butt';
    for (let i = 1; i < 12; i++) {
      const q = p - i * .035;
      if (q <= 0) break;
      const [sx, sy] = at(q);
      dot(sx + (rand(i + slot) - .5) * 14, sy + (rand(i * 7 + slot) - .5) * 10 + i, .9, `rgba(220,232,255,${light * (1 - i / 12) * .7})`);
    }
    const [hx, hy] = at(p);
    glow(hx, hy, 22, [205,222,255], .75 * light);
    dot(hx, hy, 2.1, `rgba(255,255,255,${light})`);
  }

  function hills(s, t) {
    mountain(s, .48, .15, 4.2, 3, [88,108,160], .6, true);
    mist(s, .44, t, .3);
    const foothills = mountain(s, .515, .085, 6.5, 57, [62,102,128], .34);
    pines(foothills, 800, small ? 50 : 100, .011, rgb(tone(s, [46,84,100], .4)));
    mist(s, .5, t * 1.4, .34);

    const ridge1 = x => H * (.515 + .022 * Math.sin(x / W * 7 + 1) + .008 * Math.sin(x / W * 19));
    land(ridge1, fade(.48, .6, tone(s, [70,116,100], .3), tone(s, [60,100,90], .4)));
    fur(s, ridge1, .556, 100, small ? 1300 : 3200, .009, .26, t);
    pines(ridge1, 0, small ? 90 : 190, .03, rgb(tone(s, [42,86,80], .3)));

    // lake holding the sky, with the sun or moon shimmering on it
    land(() => H * .548, fade(.548, .63, mix(s.low, s.top, .25), mix(s.top, tone(s, [30,84,96]), .45)));
    g.lineWidth = 1.2;
    for (let i = 0; i < 46; i++) {
      const [u, v, w] = stars[i], y = H * (.553 + v * .055);
      const x = u * W + Math.sin(t * .25 + w * 9) * 14, len = 8 + w * 30;
      g.strokeStyle = rgb(mix(s.low, [255,255,255], .5), .12 + .18 * Math.max(0, Math.sin(t * .7 + w * 30)));
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y); g.stroke();
    }
    if (orb) for (let i = 0; i < 16; i++) {
      const y = H * (.552 + i * .0036), half = (5 + i * 2.2) * (.7 + .3 * Math.sin(t * 1.3 + i * 2));
      const x = orb.x + Math.sin(t * .9 + i * 1.7) * (3 + i);
      g.strokeStyle = rgb(orb.c, .5 * orb.a * (1 - i / 18));
      g.beginPath(); g.moveTo(x - half, y); g.lineTo(x + half, y); g.stroke();
    }
    lakeLife(s);
    mist(s, .555, t * .7, .28);

    // banks that open onto the water
    const ridge2 = x => H * (.608 - .078 * Math.pow(Math.abs(x / W - .52) * 2, 1.8) + .007 * Math.sin(x / W * 21));
    land(ridge2, fade(.52, .72, tone(s, [96,142,82], .16), tone(s, [52,100,48])));
    pines(x => (x > W * .3 && x < W * .74 ? -H : ridge2(x)), 300, small ? 60 : 110, .055, rgb(tone(s, [34,76,58], .12)));
    fur(s, ridge2, .66, 900, small ? 2200 : 5500, .015, .08, t);
    [...trees].sort((a, b) => {
      const base = ([u, v], i) => ridge2((i % 2 ? u * .27 : .76 + u * .24) * W) + v * H * .03;
      return base(a, trees.indexOf(a)) - base(b, trees.indexOf(b));
    }).forEach(([u, v, w], n) => {
      const x = (trees.findIndex(q => q[0] === u) % 2 ? u * .27 : .76 + u * .24) * W;
      const spot = { type: 'tree', wide: 1.5, tall: 3.3, n, x, y: ridge2(x) + 8 + v * H * .03, r: H * .022 * (.55 + w * .75) };
      tree(x, spot.y, spot.r, n, s, t);
      treeSpots[n] = spot;
      fallingLeaves(spot, s);
    });
    for (const [u, v, w] of tufts)
      dot(u * W, ridge2(u * W) + 5 + v * v * H * .06, 1 + v * 2 + w, rgb(tone(s, [60 + w * 60, 112 + w * 40, 54], .1), .7));
    land(x => H * (.632 + .012 * Math.sin(x / W * 5 + 2)), fade(.62, 1, tone(s, [80,132,60], .05), tone(s, [30,70,34])));
  }

  // Low sun sends soft rays; a faint milky way crosses the night.
  function rays(s, t, wet) {
    if (!orb || !orb.sun || s.warm <= 0 || wet >= 1) return;
    g.save(); g.translate(orb.x, H * .42); g.scale(1, .34); // warm glow lying along the horizon
    glow(0, 0, W * .45, orb.c, .34 * s.warm * (1 - wet)); g.restore();
    const r = H * .85, glare = .018 * s.warm * orb.a * (1 - wet);
    const beam = g.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, r);
    beam.addColorStop(0, rgb(orb.c, glare)); beam.addColorStop(.45, rgb(orb.c, glare * .55)); beam.addColorStop(1, rgb(orb.c, 0));
    g.fillStyle = beam;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.08 + i * .14) + Math.sin(t * .08 + i) * .04;
      for (const wide of [.06, .04, .02]) { // stacked wedges feather the edges
        g.beginPath(); g.moveTo(orb.x, orb.y);
        g.arc(orb.x, orb.y, r, a - wide, a + wide); g.fill();
      }
    }
  }
  function milkyWay(night) {
    for (let i = 0; i < 420; i++) {
      const [u, v, w] = blades[600 + i], spread = (v - .5) * (w - .2) * .22;
      dot(u * W, H * (.04 + u * .24 + spread), .3 + w * .7, `rgba(215,225,255,${.45 * night * w})`);
    }
    for (let i = 0; i < 6; i++) glow(W * (i / 5), H * (.04 + i * .048), H * .14, [130,140,210], .07 * night);
  }

  const wind = (x, t) => still ? 0 : Math.sin(t * 1.1 + x * .008) * .6 + Math.sin(t * 2.3 + x * .021) * .25;

  const hash = str => [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

  const lerp = (a, b, k) => a + (b - a) * k;
  // eased 0..1 while the plant's age moves from `from` to `to`
  const span = (age, from, to) => ease((age - from) / (to - from));

  function leaf(x, y, angle, len, width, color) {
    if (len < .3) return;
    const c = Math.cos(angle), n = Math.sin(angle);
    const at = (a, b) => [x + a * c - b * n, y + a * n + b * c];
    g.fillStyle = color; g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(...at(len * .45, -width), ...at(len, 0));
    g.quadraticCurveTo(...at(len * .55, width), x, y);
    g.fill();
  }

  // Depth: whatever stands lower on screen is nearer, so it is drawn later.
  const BANDS = 24, SHADES = 6;
  const turf = Array.from({ length: BANDS }, () => Array.from({ length: SHADES }, () => []));
  // Most blades grow in small fanned clumps; the rest are short filler between them.
  const lawn = blades.concat(moreBlades);
  lawn.forEach(([u, v, w], i) => {
    const clumped = i % 7 < 5, [ru, rv] = lawn[i - i % 7];
    const x = clumped ? ru + (u - .5) * .006 : u;
    const y = clumped ? Math.max(0, Math.min(.999, rv + (v - .5) * .012)) : v;
    const lean = clumped ? (i % 7 - 2) * .24 + (w - .5) * .4 : (u - .5) * .7;
    const tuft = .55 + lawn[i - i % 7][2] * 1.05; // each clump has its own height
    turf[y * BANDS | 0][(clumped ? i / 7 | 0 : i) % SHADES].push([x, y, clumped ? w * tuft : w * .25, i, lean]);
  });

  function grass(s, t, band, beds) {
    const count = (small ? 4200 : lawn.length) * quality;
    turf[band].forEach((list, k) => {
      g.fillStyle = rgb(tone(s, [48 + k * 8, 92 + k * 9, 40 + k * 3], .18 * (1 - band / BANDS)));
      g.beginPath();
      for (const [u, v, w, i, lean] of list) {
        if (i >= count) continue;
        const x = u * W, y = H * (.62 + v * .4);
        let len = (11 + w * 32) * (.36 + v * 1.18);
        // grass just in front of a planted spot stays short, so a seed is not buried
        for (const [px, py, size] of beds.get(x / 48 | 0) || [])
          if (y > py - 2 && y < py + size * 7.5 && Math.abs(x - px) < size * 2.8)
            len = Math.min(len, 3 + Math.max(0, y - py) * .45 + Math.max(0, Math.abs(x - px) - size * 1.5) * 1.6);
        const hand = brushAt(x, y - len / 2);
        let bend = wind(x, t) * len * .24 * Math.max(0, 1 - Math.abs(hand) * 3);
        bend += hand * len * 1.3;
        bend = Math.max(-.68 * len, Math.min(.68 * len, bend)); // lean, never stretch
        const press = Math.max(-.22, Math.min(.65, brushAt(x, y - len / 2, 'ly')));
        const rise = Math.sqrt(len * len - bend * bend * .5) * (1 - press);
        // slender blade: rises from the root, then arches over to a fine tip
        const half = .45 + v * .85, reach = lean * len * .45;
        const tip = x + reach + bend, top = y - rise * (1 - Math.abs(lean) * .2);
        g.moveTo(x - half, y);
        const mid = x + reach * .15 + bend * .28;
        g.quadraticCurveTo(mid - half * .6, y - rise * .7, tip, top);
        g.quadraticCurveTo(mid + half * .6, y - rise * .7, x + half, y);
      }
      g.fill();
    });
  }

  // Quiet ground details, small and muted so planted flowers stay the focus.
  const bits = tufts.slice(0, 110).map(([u, v, w], i) => ({ u, v, w, i }));
  function litter(s, band, beds) {
    for (const { u, v, w, i } of bits) {
      if (Math.min(BANDS - 1, (.1 + v * .88) * BANDS | 0) !== band || (small && i % 2)) continue;
      const x = u * W, y = H * (.66 + v * .34), k = .5 + v * .9;
      if ((beds.get(x / 48 | 0) || []).some(([px, py]) => Math.abs(px - x) < 24 && Math.abs(py - y) < 18)) continue;
      const paint = (rx, ry, dx, dy, a, c) => { g.fillStyle = rgb(tone(s, c, .08)); g.beginPath(); g.ellipse(x + dx * k, y + dy * k, rx * k, ry * k, a, 0, 7); g.fill(); };
      const kind = i % 10;
      if (kind < 4) { // weathered pebbles with a soft lit edge
        paint(4 + w * 4, 2.4 + w * 2, 0, 0, w - .5, [112,120,104]);
        paint(2.5 + w * 2, 1 + w, -1, -1.4, w - .5, [142,148,128]);
        if (i % 3 === 0) paint(2.6, 1.7, 8, 1.5, 0, [104,110,96]);
      } else if (kind < 8) { // clover
        for (let n = 0; n < 4; n++) {
          const ox = Math.sin(n * 2.6 + i) * 8, oy = Math.cos(n * 1.9 + i) * 3;
          for (let p = 0; p < 3; p++) paint(2.4, 1.7, ox + Math.cos(p * 2.09) * 2.2, oy + Math.sin(p * 2.09) * 1.5, p * 2.09, [66, 120 + n * 6, 62]);
        }
      } else if (kind === 8) { // tiny mushrooms
        for (const [dx, q] of [[0, 1], [6, .7]]) {
          paint(1.1 * q, 3 * q, dx, -2 * q, 0, [198,188,162]);
          paint(3.6 * q, 2 * q, dx, -5 * q, 0, [168,122,96]);
        }
      } else { // a fallen leaf
        paint(5, 2.1, 0, 0, w * 3, [158,136,72]);
      }
    }
  }

  // name, petal colour, stem height, bee chance %, head scale, shape.
  // The first six keep their order, so Test Mode choices still match.
  const FLORA = [
    ['Daisy',[250,246,232],1,35,1.1,'ray'],
    ['Poppy',[226,62,48],1.1,25,1.2,'bowl'],
    ['Tulip',[236,96,140],.95,10,1.1,'cup'],
    ['Lavender',[150,112,208],1.15,60,1,'spike'],
    ['Sunflower',[252,190,30],1.45,55,1.35,'sun'],
    ['Cornflower',[82,116,232],1.05,30,1.05,'frill'],
    ['Rose',[204,42,74],1.1,20,1.2,'rose'],
    ['Lily',[255,158,70],1.25,30,1.2,'star'],
    ['Bluebell',[108,132,224],1.15,30,1,'bells'],
    ['Cosmos',[232,128,206],1.3,35,1.05,'cosmos'],
    ['Dandelion',[244,246,250],1.05,5,.95,'puff'],
    ['Iris',[132,100,206],1.25,25,1.05,'iris'],
    ['Forget-me-not',[132,190,250],.75,25,1,'cluster']];
  const flora = id => FLORA[hash(id) % FLORA.length];
  const oval = (x, y, rx, ry, a, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
  let spots = [];

  // The open flower head of each species. r is its size, o how far it has opened.
  // each plant has its own unhurried rhythm, with a slow gust passing across the meadow
  const breeze = (h, x, t) => still ? 0 : Math.sin(t * (.75 + (h % 7) * .03) + h) * (.34 + .2 * Math.sin(t * .21 - x * .004))
    + Math.sin(t * .37 - x * .006) * .3;
  // a rounded petal: narrow at the base, soft and wide at the tip
  function petal(x, y, angle, len, wid, fill) {
    const c = Math.cos(angle), n = Math.sin(angle), at = (u, v) => [x + u * c - v * n, y + u * n + v * c];
    g.fillStyle = fill; g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(...at(len * .35, -wid * .45), ...at(len * 1.04, -wid * .68), ...at(len, 0));
    g.bezierCurveTo(...at(len * 1.04, wid * .68), ...at(len * .35, wid * .45), x, y);
    g.fill();
  }

  function bloomHead(shape, x, y, r, o, color, wilt, s, dir) {
    const paint = c => rgb(tone(s, mix(c, [128,100,62], wilt * .8)));
    const main = paint(color), dark = paint(mix(color, [50,10,40], .28)), pale = paint(mix(color, [255,255,255], .35));
    const gold = paint([248,196,52]), green = paint([96,150,66]);
    const UP = -Math.PI / 2, keep = 1 - wilt * .5;
    // a petal lying on a tilted disc around the heart
    const spread = (a, len, wid, fill, pointed) => {
      const c = Math.cos(a), n = Math.sin(a) * .72, angle = Math.atan2(n, c), l = len * Math.hypot(c, n);
      if (pointed) leaf(x, y, angle, l, wid, fill);
      else oval(x + c * len / 2, y + n * len / 2, l / 2, wid / 2, angle, fill);
    };
    const ring = (count, turn, len, wid, fill, pointed) => {
      for (let i = 0; i < Math.ceil(count * keep); i++) spread(i * 6.283 / count + turn, len, wid, fill, pointed);
    };
    const line = (x1, y1, x2, y2, stroke, width) => {
      g.strokeStyle = stroke; g.lineWidth = width; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    };
    if (shape === 'ray') {
      ring(20, 0, r * 1.25, r * .2, main);
      oval(x, y, r * .42, r * .32, 0, gold); dot(x - r * .1, y - r * .08, r * .12, paint([255,228,120]));
    } else if (shape === 'bowl') {
      [[0,-.42],[-.5,0],[.5,0],[0,.3]].slice(0, Math.ceil(4 * keep)).forEach(([dx, dy], i) =>
        oval(x + dx * r, y + dy * r, r * .74, r * .58, dx * .5, i % 3 ? main : dark));
      oval(x, y, r * .3, r * .22, 0, paint([42,28,40]));
      for (let i = 0; i < 9; i++) dot(x + Math.cos(i * .7) * r * .38, y + Math.sin(i * .7) * r * .28, r * .06, paint([60,40,56]));
    } else if (shape === 'cup') {
      leaf(x, y + r * .5, UP, r * 1.75, r * .55, dark);
      for (const side of [-1, 1]) leaf(x + side * r * .18, y + r * .5, UP + side * (.22 + o * .18), r * 1.6, r * .55, main);
      oval(x, y + r * .08, r * .42, r * .55, 0, main); leaf(x, y + r * .55, UP, r * 1.15, r * .24, pale);
    } else if (shape === 'spike') {
      // three slender spikes of small florets, tapering to the tip
      for (const [dx, tall, lean] of [[-.75, .7, -.3], [.75, .78, .3], [0, 1, 0]]) {
        const bx = x + dx * r, top = y - r * 2.5 * tall;
        line(x, y + r * .9, bx + lean * r, top, green, Math.max(1.2, r * .14));
        for (let i = 0; i < Math.ceil(8 * keep); i++) {
          const q = i / 8, cx = bx + lean * r * (1 - q), cy = top + q * r * 2.15 * tall, w = r * (.07 + q * .13);
          oval(cx - w, cy + r * .05, r * .09, r * .15, -.5, dark);
          oval(cx + w, cy, r * .09, r * .15, .5, main);
          oval(cx, cy - r * .08, r * .08, r * .13, 0, i % 2 ? pale : main);
        }
      }
    } else if (shape === 'sun') {
      ring(18, .17, r * 1.5, r * .24, paint([226,140,20]), true);
      ring(18, 0, r * 1.3, r * .24, main, true);
      oval(x, y, r * .66, r * .52, 0, paint([92,56,30]));
      for (let i = 1; i < 26; i++) {
        const d = Math.sqrt(i / 26) * r * .55, a = i * 2.4;
        dot(x + Math.cos(a) * d, y + Math.sin(a) * d * .75, r * .055, paint([168,112,48]));
      }
    } else if (shape === 'frill') {
      for (let i = 0; i < Math.ceil(10 * keep); i++)
        for (const fork of [-.17, 0, .17]) spread(i * .6283 + fork, r * (fork ? 1.3 : .95), r * .11, fork ? main : dark, true);
      oval(x, y, r * .24, r * .2, 0, paint([60,44,120]));
    } else if (shape === 'rose') {
      for (const side of [-1, 1]) leaf(x, y + r * .4, Math.PI / 2 - side * 1.1, r * 1.1, r * .3, green);
      ring(6, .3, r * 1.15, r * .95, dark); ring(5, 1, r * .85, r * .8, main); ring(4, .2, r * .55, r * .6, pale);
      oval(x, y - r * .08, r * .34, r * .28, 0, main);
      g.strokeStyle = dark; g.lineWidth = Math.max(1.2, r * .14);
      for (const [rad, from] of [[.3,.3],[.19,2.4],[.09,4.4]]) { g.beginPath(); g.arc(x, y - r * .08, r * rad, from, from + 4.2); g.stroke(); }
    } else if (shape === 'star') {
      ring(6, .5, r * 1.6, r * .34, main, true);
      ring(6, .5, r * .9, r * .08, pale, true);
      for (let i = -2; i <= 2; i++) {
        line(x, y, x + i * r * .3, y - r * (.95 - Math.abs(i) * .15), paint([250,226,160]), Math.max(.7, r * .07));
        dot(x + i * r * .3, y - r * (.95 - Math.abs(i) * .15), r * .11, paint([150,60,30]));
      }
    } else if (shape === 'bells') {
      const pt = q => [x + 2 * q * (1 - q) * dir * r * .5 + q * q * dir * r * 2.1, y - 2 * q * (1 - q) * r * 1.5 - q * q * r * .55];
      g.strokeStyle = green; g.lineWidth = Math.max(1, r * .12);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dir * r * .5, y - r * 1.5, x + dir * r * 2.1, y - r * .55); g.stroke();
      for (let i = 0; i < Math.ceil(4 * keep); i++) {
        const [px, py] = pt(.34 + i * .22), k = r * (.95 - i * .12), bx = px, by = py + k * .25;
        line(px, py, bx, by, green, 1);
        g.fillStyle = i % 2 ? main : dark; g.beginPath(); g.moveTo(bx, by);
        g.bezierCurveTo(bx + k * .48, by, bx + k * .28, by + k * .75, bx + k * .46, by + k);
        g.quadraticCurveTo(bx + k * .2, by + k * .84, bx + k * .13, by + k * 1.03);
        g.quadraticCurveTo(bx, by + k * .84, bx - k * .13, by + k * 1.03);
        g.quadraticCurveTo(bx - k * .2, by + k * .84, bx - k * .46, by + k);
        g.bezierCurveTo(bx - k * .28, by + k * .75, bx - k * .48, by, bx, by); g.fill();
        line(bx - k * .06, by + k * .2, bx - k * .17, by + k * .75, pale, Math.max(.6, k * .08));
      }
    } else if (shape === 'cosmos') {
      for (let i = 0; i < Math.ceil(8 * keep); i++) {
        const a = i * .785 + .2, c = Math.cos(a), n = Math.sin(a) * .74, angle = Math.atan2(n, c), l = r * 1.35 * Math.hypot(c, n);
        petal(x, y, angle, l, r * .78, i % 2 ? main : pale);
        line(x, y, x + Math.cos(angle) * l * .7, y + Math.sin(angle) * l * .7, dark, Math.max(.5, r * .045));
      }
      oval(x, y, r * .26, r * .2, 0, gold);
      for (let i = 0; i < 7; i++) dot(x + Math.cos(i * .9) * r * .15, y + Math.sin(i * .9) * r * .11, r * .045, paint([176,110,36]));
    } else if (shape === 'puff') {
      glow(x, y, r * 1.4, mix(color, s.low, .2), .28 * keep);
      for (let i = 0; i < 90 * keep; i++) {
        const a = i * 2.39996, q = Math.sqrt((i + .5) / 90), d = r * 1.15 * q * (.88 + rand(i) * .24);
        const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, outer = q > .6;
        if (i % 2) line(x, y, px, py, rgb(tone(s, color), .2), .5);
        for (const spread of [-.7, 0, .7])
          line(px, py, px + Math.cos(a + spread) * r * .15, py + Math.sin(a + spread) * r * .15, rgb(tone(s, color), outer ? .8 : .45), .55);
      }
      dot(x, y, r * .2, paint([172,156,110]));
    } else if (shape === 'iris') {
      // three falls curve out and down, three standards rise and meet
      const curl = (ex, ey, lift, wide, fill) => {
        g.fillStyle = fill; g.beginPath(); g.moveTo(x, y);
        g.bezierCurveTo(x + ex * r * .2 - wide * r, y + lift * r, x + ex * r - wide * r, y + (ey + lift) * r, x + ex * r, y + ey * r);
        g.bezierCurveTo(x + ex * r + wide * r, y + (ey + lift * .5) * r, x + ex * r * .3 + wide * r, y + lift * r * .2, x, y);
        g.fill();
      };
      curl(-.5, -1.35, -.5, .42, main); curl(.5, -1.35, -.5, .42, main); curl(0, -1.6, -.8, .46, pale);
      curl(-1.3, .65, -.75, .34, dark); curl(1.3, .65, -.75, .34, dark);
      petal(x, y, Math.PI / 2, r * 1.15, r * .75, dark);
      for (const [ex, ey] of [[-.55, -.05], [.55, -.05], [0, .55]]) line(x, y + r * .06, x + ex * r, y + ey * r, gold, Math.max(.7, r * .11));
    } else { // a little cluster of tiny blooms
      [[0,-.9],[-.85,-.3],[.85,-.35],[-.4,.45],[.55,.4],[0,-.15]].slice(0, Math.ceil(6 * keep)).forEach(([dx, dy]) => {
        const cx = x + dx * r, cy = y + dy * r;
        line(x, y + r * 1.1, cx, cy, green, 1);
        for (let k = 0; k < 5; k++) dot(cx + Math.cos(k * 1.257) * r * .25, cy + Math.sin(k * 1.257) * r * .22, r * .2, main);
        dot(cx, cy, r * .13, gold);
      });
    }
  }

  // age 0..1 grows the plant (12 h); wilt 0..1 is its last day.
  function plant(x, y, size, F, age, wilt, s, t, h, nod = 0) {
    const [, color, height,, headScale, shape] = F, dir = h % 2 ? 1 : -1, brown = [128,100,62];
    const young = mix(mix([196,230,112], [128,188,76], span(age, .05, .6)), brown, wilt);
    const green = rgb(tone(s, young)), deep = rgb(tone(s, mix(young, [40,92,42], .3)));
    const open = span(age, .8, 1);
    g.globalAlpha = 1 - span(wilt, .85, 1);
    oval(x, y + 1, size * .95, size * .3, 0, rgb(tone(s, [112,78,50])));
    if (age < .16) {
      g.globalAlpha = 1 - span(age, .06, .16);
      oval(x - dir * size * .14, y - size * .12, size * .36, size * .23, dir * .5, rgb(mix(tone(s, [236,216,172]), [236,216,172], .3)));
      g.globalAlpha = 1;
    }
    // every part grows from a fixed spot on the stem; the hand bends flowers like the grass
    const k = clamp(age / .86), grow = .07 + .93 * (k + ease(k)) / 2;
    const full = size * 4 * height, tall = full * grow, hook = 1 - span(age, .02, .18);
    const sway = Math.max(-1.8, Math.min(1.8, breeze(h, x, t) + nod * 1.2 + brushAt(x, y - tall * .7) * 1.4));
    const bx = x + (((h % 9) - 4) * size * .07 + sway * size * .62) * grow + dir * (hook * .6 + wilt * .55) * tall;
    const by = y - tall * (1 - hook * .3 - wilt * .55 - nod * nod * .12), cy = y - tall * (.5 + hook * .6 + wilt * .35);
    const along = u => [(1 - u * u) * x + u * u * bx, (1 - u) * (1 - u) * y + 2 * u * (1 - u) * cy + u * u * by];
    g.strokeStyle = green; g.lineWidth = lerp(1.2, Math.max(1, size * .26), span(age, 0, .6));
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, cy, bx, by);
    const thick = g.lineWidth;
    g.strokeStyle = 'rgba(12,36,18,.6)'; g.lineWidth = thick + 1.8; g.stroke(); // dark edge lifts it off the grass
    g.strokeStyle = green; g.lineWidth = thick; g.stroke();
    const [sx, sy] = along(Math.min(1, full * .13 / tall));
    const sl = size * .65 * span(age, .025, .15);
    for (const side of [-1, 1]) leaf(sx, sy, -Math.PI / 2 + side * lerp(.15, 1.25, span(age, .04, .16)), sl, sl * .5, green);
    [[.2,-1], [.38,1], [.56,-1], [.72,1]].forEach(([f, side], i) => {
      const q = ease((tall - full * f) / (full * .3)); // unfolds once the stem has passed it
      if (!q) return;
      const [px, py] = along(full * f / tall), len = size * 1.8 * q * (1 - f * .35);
      leaf(px, py, -Math.PI / 2 + lerp(.2, 1.3 + wilt, q) * side * dir + sway * .07, len, len * .3, i % 2 ? green : deep);
    });
    // the bud swells, then the petals push out of it: everything stays solid
    const bud = span(age, .55, .82), r = size * lerp(.18, 1, bud), up = -Math.PI / 2;
    g.globalAlpha = 1 - span(wilt, .85, 1);
    if (open) {
      g.save(); g.translate(bx, by); g.rotate(sway * .13); g.translate(-bx, -by);
      bloomHead(shape, bx, by, size * headScale * lerp(.22, 1, open), open, color, wilt, s, dir);
      g.restore();
    }
    if (bud && open < 1) {
      const shut = 1 - ease(open * 1.8);
      if (shut) oval(bx, by - r * .45 * shut, r * .42 * shut, r * .62 * shut, sway * .1, rgb(tone(s, mix([138,176,82], color, span(age, .62, .86)))));
      for (const side of [-1, 1]) leaf(bx, by, up + side * lerp(.45, 2.3, open), r * 1.2 * (1 - open * .7), r * .42 * (1 - open), green);
    }
    if (open) {
      // fallen petals resting on the soil
      for (let i = 0; i < Math.floor(wilt * 7); i++)
        oval(x + Math.cos(i * 2.2) * size * 1.6, y + Math.sin(i * 2.2) * size * .35, size * .3, size * .14, i, rgb(tone(s, mix(color, [128,100,62], .7))));
    }
    g.globalAlpha = 1;
    return [bx, by];
  }

  // Visitors from the air. Timing comes from shared time, so everyone sees the same one.
  function visitor(x, y, size, F, h, now, s, wet) {
    if (s.L < .5 || wet > .05) return;
    for (const [every, chance, moth] of [[40000, F[3], false], [55000, 14, true]]) {
      const slot = Math.floor(now / every), k = (now % every) / every, sec = (now % 1e6) / 1000;
      if (hash(h + ':' + slot + moth) % 100 >= chance) continue;
      const away = 1 - ease(Math.min(k, 1 - k) * 4);
      const orbit = moth ? size * .5 : size * 1.5;
      const px = x + away * (h % 2 ? 1 : -1) * W * .2 + Math.sin(sec * (moth ? .7 : 2.6) + h) * orbit;
      const py = y - size * .7 - away * H * .12 + Math.cos(sec * (moth ? 1.1 : 3.7)) * orbit * .4;
      const flap = Math.abs(Math.sin(sec * (moth ? (away > .05 ? 9 : 2) : 40)));
      g.globalAlpha = ease(Math.min(k, 1 - k) * 12);
      if (moth) for (const d of [-1, 1]) {
        oval(px + d * size * .45 * flap, py - size * .2, size * .5 * flap + 1, size * .42, d * .5, rgb(tone(s, h % 3 ? [255,170,80] : [150,190,255])));
        oval(px + d * size * .3 * flap, py + size * .25, size * .3 * flap + 1, size * .26, -d * .4, rgb(tone(s, [255,222,150])));
      } else {
        oval(px, py - size * .3, size * .22, size * .3 * flap + 1, 0, 'rgba(235,245,255,.7)');
        oval(px, py, size * .34, size * .23, 0, rgb(tone(s, [250,190,40])));
        oval(px + size * .08, py, size * .07, size * .22, 0, '#3a2a18');
      }
      g.fillStyle = '#3a2a18'; if (moth) g.fillRect(px - 1, py - size * .3, 2, size * .6);
      g.globalAlpha = 1;
    }
  }

  // Rain fills the whole depth of the valley. Each drop has its own distance:
  // far ones are fine, short and slow, and land high up (on the lake); near ones are long and quick.
  let showers = [], slant = .13;
  function aimRain(t, wet) {
    showers = Array.from({ length: BANDS + 1 }, () => []);
    if (wet <= 0) return;
    slant = .12 + Math.sin(t * .17) * .045; // a slow change of breeze
    const count = Math.round((small ? 480 : 1100) * wet * (still ? .4 : 1) * quality);
    for (let i = 0; i < count; i++) {
      const [u, v, w] = blades[1200 + i];
      const d = w * Math.sqrt(w), ground = H * (.55 + .47 * d); // more drops far away, as in real perspective
      const layer = Math.max(0, Math.min(BANDS, Math.floor((ground / H - .62) / .4 * BANDS) + 1));
      showers[layer].push([u, (v + t * (.7 + d * .75)) % 1, d, ground]);
    }
  }
  function rainLayer(n, wet) {
    const list = showers[n];
    if (!list.length) return;
    const near = n / BANDS, len = 5 + near * near * 24;
    const streak = (from, to, alpha) => { // faint tail, brighter head: a little motion blur
      g.strokeStyle = `rgba(214,229,246,${alpha * wet})`; g.beginPath();
      for (const [u, p, , ground] of list) {
        if (p >= .86) continue;
        const y = p / .86 * ground, x = u * (W + 160) - y * slant;
        g.moveTo(x + len * slant * from, y - len * from); g.lineTo(x + len * slant * to, y - len * to);
      }
      g.stroke();
    };
    g.lineWidth = .55 + near * .9;
    streak(1, .45, .12 + near * .12);
    streak(.45, 0, .26 + near * .26);
    for (const [u, p, d, ground] of list) {
      if (p < .86) continue;
      const q = (p - .86) / .14, x = u * (W + 160) - ground * slant, r = (1.5 + d * 10) * q;
      g.strokeStyle = `rgba(224,238,252,${(1 - q) * (.34 + d * .24) * wet})`; g.lineWidth = .6 + d * .5;
      g.beginPath(); g.ellipse(x, ground, r, r * .28, 0, 0, 7); g.stroke();
      if (d > .35) for (const side of [-1, .8]) { // droplets thrown up by the impact
        const sx = x + side * r * .7, sy = ground - Math.sin(Math.PI * q) * d * 9;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + side * .6, sy - 1.6); g.stroke();
      }
    }
  }

  // Tiny mushrooms that come up after rain, in places picked by the shower itself.
  function mushrooms(sprouts, s, things, beds) {
    for (const { seed, age } of sprouts) {
      const grown = ease(age / 45000), left = ease((1200000 - age) / 90000);
      for (let i = 0; i < 14; i++) {
        const k = hash(seed + ':' + i), j = hash('m' + i + seed);
        const x = W * (.04 + (k % 92) / 100) + (i % 3) * 7, y = H * (.67 + (j % 27) / 100);
        const size = (1.6 + (y / H - .62) * 9) * grown * (.8 + (i % 3) * .2);
        if (size < .2) continue;
        things.push([y, () => {
          g.globalAlpha = left;
          for (const [dx, q] of i % 2 ? [[0, 1]] : [[0, 1], [2.1, .65]]) {
            const bx = x + dx * size, h = size * q * 1.5;
            g.fillStyle = rgb(tone(s, [222,212,188])); g.fillRect(bx - size * q * .22, y - h, size * q * .44, h);
            g.fillStyle = rgb(tone(s, k % 3 ? [184,128,96] : [216,190,150]));
            g.beginPath(); g.ellipse(bx, y - h, size * q, size * q * .75, 0, Math.PI, Math.PI * 2); g.fill();
          }
          g.globalAlpha = 1;
        }]);
        const c = x / 48 | 0; beds.set(c, [...(beds.get(c) || []), [x, y, 6]]);
      }
    }
  }

  function meadow({ items, now, mine, cycle, sprouts = [] }, s, t, wet) {
    const base = small ? 11 : 13.5, things = [], beds = new Map();
    spots = [];
    [...items].sort((a, b) => (a.id < b.id ? -1 : 1)).forEach(it => {
      const lived = now - it.plantedAt;
      if (lived >= 30 * 864e5) return;
      const h = hash(it.id), F = FLORA[it.kind] || flora(it.id), x = W * (it.x ?? .07 + (h % 87) / 100);
      const y = H * ((small ? .66 : .67) + (it.y ?? (h % 97) / 97) * (small ? .14 : .2));
      const size = base * (.55 + (y / H - .62) * 3) * (.88 + (h % 25) / 100);
      const age = clamp(lived / (it.bloomsAt - it.plantedAt) || 0), wilt = clamp((lived - 29 * 864e5) / 864e5);
      things.push([y, () => {
        const [bx, by] = plant(x, y, size, F, age, wilt, s, t, h, wobble('flower', it.id, 3.6));
        pollen(it.id, bx, by, size);
        spots.push({ item: it, kind: F[0], age, wilt, x: bx, y: by, size, depth: y });
        if (age >= 1 && !wilt) visitor(bx, by, size, F, h, now, s, wet);
      }]);
      for (let c = (x - size * 2.8) / 48 | 0; c <= ((x + size * 2.8) / 48 | 0); c++) beds.set(c, [...(beds.get(c) || []), [x, y, size]]);
    });
    if (s.L < .3 && wet < 1) for (const [u, v, w] of flies) things.push([H * (.66 + v * .28), () => {
      const x = u * W + Math.sin(t * .3 + w * 20) * 40, y = H * (.62 + v * .28) + Math.cos(t * .5 + u * 30) * 20;
      glow(x, y, 4 + v * 8, [220,255,140], Math.max(0, Math.sin(t + w * 40)) * (1 - s.L / .3) * (1 - wet));
    }]);
    mushrooms(sprouts, s, things, beds);
    things.sort((a, b) => a[0] - b[0]);
    let next = 0;
    const upTo = limit => { while (next < things.length && things[next][0] < limit) things[next++][1](); };
    upTo(H * .62);
    rainLayer(0, wet);
    for (let band = 0; band < BANDS; band++) {
      litter(s, band, beds);
      grass(s, t, band, beds);
      upTo(band === BANDS - 1 ? Infinity : H * (.62 + .4 * (band + 1) / BANDS));
      rainLayer(band + 1, wet);
    }
  }

  // Rainbow after rain, and now and then a shooting star.
  function wonders(s, hour, now, wet, bow) {
    const day = ease((hour - 6) / 1.5) * ease((18.5 - hour) / 1.5);
    if (bow * day > 0) {
      g.lineWidth = H * .012;
      [[232,90,90],[245,160,70],[245,225,100],[120,200,120],[100,160,230],[150,110,210]].forEach((c, i) => {
        g.strokeStyle = rgb(c, .26 * bow * day); g.beginPath();
        g.arc(W * .5, H * .78, H * .56 - i * H * .012, Math.PI, 0); g.stroke();
      });
    }
    light_ = s;
    if (s.L < .15 && !wet) shootingStar(now);
    wishes();
  }

  function rainfall(s, t, wet) {
    // wet atmosphere: cool veil, mist on the meadow, sheen on the ground
    g.fillStyle = `rgba(70,96,122,${.07 * wet})`; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) glow(W * (i * .33), H * .68, W * .28, s.low, .06 * wet);
  }

  // Move the mouse, or slide a finger, to brush the grass: it leans slowly and settles slowly.
  const pushes = new Map(); // cell -> { target: where the hand pushes, v: where the grass is }
  let drag = null, brushed = false, stepped = 0, lastX = null, lastY = null;

  cv.addEventListener('pointerdown', e => {
    lastX = e.clientX; lastY = e.clientY;
    drag = { startX: e.clientX, startY: e.clientY };
    brushed = false;
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    if (drag && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 18) brushed = true;
    // hovering is enough; the gentle spring keeps small wobbles small
    const move = lastX === null ? 0 : Math.max(-60, Math.min(60, e.clientX - lastX)) * .03;
    const rawY = lastY === null ? 0 : Math.max(-60, Math.min(60, e.clientY - lastY));
    lastX = e.clientX; lastY = e.clientY;
    const cx = e.clientX / 28 | 0, cy = e.clientY / 28 | 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const key = cx + i + (cy + j) * 1000, p = pushes.get(key) || { target: 0, v: 0, lift: 0, ly: 0 };
      p.target = Math.max(-1.8, Math.min(1.8, p.target + (move + rawY * .024 * i) / (1 + (i * i + j * j) * .6)));
      p.lift = Math.max(-1.6, Math.min(1.6, p.lift + rawY * .03 / (1 + (i * i + j * j) * .6)));
      pushes.set(key, p);
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(type, e => {
    drag = null;
    if (e.pointerType !== 'mouse' || type === 'pointerleave') lastX = lastY = null;
  });
  // a drag must not also open a flower message
  cv.addEventListener('click', e => {
    if (brushed) e.stopImmediatePropagation(); else react(e.clientX, e.clientY);
    brushed = false;
  });

  function settle() {
    const time = performance.now(), dt = Math.min(3, (time - stepped) / 33);
    stepped = time;
    for (const [key, p] of pushes) {
      p.target *= Math.pow(.88, dt);
      p.v += (p.target - p.v) * (1 - Math.pow(.87, dt));
      p.lift *= Math.pow(.88, dt);
      p.ly += (p.lift - p.ly) * (1 - Math.pow(.87, dt));
      if ([p.v, p.target, p.lift, p.ly].every(n => Math.abs(n) < .004)) pushes.delete(key);
    }
  }
  // blended between neighbouring cells, so there are no blocky edges
  function brushAt(x, y, key = 'v') {
    if (!pushes.size) return 0;
    const gx = x / 28 - .5, gy = y / 28 - .5, cx = Math.floor(gx), cy = Math.floor(gy), fx = gx - cx, fy = gy - cy;
    const at = (i, j) => pushes.get(i + j * 1000)?.[key] || 0;
    return (at(cx, cy) * (1 - fx) + at(cx + 1, cy) * fx) * (1 - fy) + (at(cx, cy + 1) * (1 - fx) + at(cx + 1, cy + 1) * fx) * fy;
  }

  QG.scene = {
    // used by Test Mode to show an effect on demand
    trigger(name) {
      const at = performance.now();
      if (name === 'star') fx.push({ type: 'star', id: at, at, x: W * .25, y: H * .1, seed: 7 });
      if (name === 'fish') fx.push({ type: 'water', id: at, at, x: W * .47, y: H * .585, fish: true });
    },
    quality: () => quality,
    // the nearest planted flower under a click or tap
    hit: (px, py) => spots.filter(p => Math.abs(px - p.x) < Math.max(22, p.size * 2) && py > p.y - Math.max(22, p.size * 2) && py < p.depth + 12).sort((a, b) => b.depth - a.depth)[0],
    flora: id => flora(id)[0],
    draw(state, t) {
      pace();
      settle();
      const { cycle, hour, wet, now, bow = 0, flash = 0 } = state, s = light(hour, wet);
      clock = now;
      sky(s, cycle, t, wet); rays(s, t, wet); wonders(s, hour, now, wet, bow); hills(s, t);
      aimRain(t, wet);
      meadow(state, s, t, wet);
      air(s, t, wet);
      if (wet > 0) rainfall(s, t, wet);
      if (flash > 0 && !still) { g.fillStyle = `rgba(214,226,255,${.16 * flash})`; g.fillRect(0, 0, W, H); }
    }
  };
})();
