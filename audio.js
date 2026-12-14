
(() => {
  let ac;
  let noise;
  let soft; // pink noise: rounder than white, so rain does not hiss
  let nature;
  let rain;
  let level = 0;

  const between = (a, b) => a + Math.random() * (b - a);

  const gain = (value, out) => {
    const g = ac.createGain();
    g.gain.value = value;
    g.connect(out);
    return g;
  };

  function layer(type, freq, volume, out, buffer = noise) {
    const src = ac.createBufferSource();
    const filter = ac.createBiquadFilter();

    src.buffer = buffer;
    src.loop = true;

    filter.type = type;
    filter.frequency.value = freq;

    src.connect(filter).connect(gain(volume, out));
    src.start(0, between(0, buffer.duration));

    return filter;
  }

  function sway(param, rate, depth) {
    const osc = ac.createOscillator();
    const amount = ac.createGain();

    osc.frequency.value = rate;
    amount.gain.value = depth;

    osc.connect(amount).connect(param);
    osc.start();
  }

  function build() {
    noise = ac.createBuffer(
      1,
      ac.sampleRate * 8,
      ac.sampleRate
    );

    const d = noise.getChannelData(0);

    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1;
    }

    soft = ac.createBuffer(1, ac.sampleRate * 11, ac.sampleRate);
    const p = soft.getChannelData(0);
    for (let i = 0, b0 = 0, b1 = 0, b2 = 0; i < p.length; i++) {
      const w = d[i % d.length] * (i < d.length ? 1 : -1);
      b0 = .99765 * b0 + w * .099046;
      b1 = .963 * b1 + w * .2965164;
      b2 = .57 * b2 + w * 1.0526913;
      p[i] = (b0 + b1 + b2 + w * .1848) * .2;
    }

    nature = gain(0, ac.destination);
    rain = gain(0, ac.destination);

    // Gentle wind
    const breeze = layer('lowpass', 380, 0.11, nature);

    sway(breeze.frequency, 0.06, 140);
    sway(breeze.frequency, 0.023, 70);

    // Very soft leaves
    const leaves = layer('bandpass', 950, 0.04, nature);
    sway(leaves.frequency, 0.11, 260);

    // Rain ambience
    layer('bandpass', 1400, 0.07, rain, soft);
    layer('lowpass', 520, 0.08, rain, soft);

    // Water lapping softly at the shore, rising and falling
    const lap = ac.createGain();
    lap.gain.value = 0.02;
    lap.connect(nature);
    layer('bandpass', 520, 1, lap);
    sway(lap.gain, 0.17, 0.012);

    // Nature ambience fades in gently
    nature.gain.setTargetAtTime(
      1,
      ac.currentTime,
      1.2
    );
  }

  // Separate soft drops over the rain bed, a different scatter every second.
  function drops(amount) {
    if (!amount || ac.state !== 'running') return;
    for (let i = 0; i < Math.round(7 * amount); i++) {
      const osc = ac.createOscillator(), env = ac.createGain(), at = ac.currentTime + Math.random();
      const pitch = between(700, 1900);
      osc.frequency.setValueAtTime(pitch * 1.5, at);
      osc.frequency.exponentialRampToValueAtTime(pitch, at + 0.04);
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(between(0.004, 0.011), at + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
      osc.connect(env).connect(rain);
      osc.start(at);
      osc.stop(at + 0.08);
    }
  }

  // Short, quiet voices for the things a visitor touches.
  function voice(freq, to, delay, len, volume, type = 'sine') {
    const osc = ac.createOscillator(), env = ac.createGain(), at = ac.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + len);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(env).connect(ac.destination);
    osc.start(at);
    osc.stop(at + len + 0.02);
  }

  function hush(freq, delay, len, volume) {
    const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), env = ac.createGain();
    const at = ac.currentTime + delay;
    src.buffer = soft;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(volume, at + len * 0.3);
    env.gain.linearRampToValueAtTime(0, at + len);
    src.connect(filter).connect(env).connect(ac.destination);
    src.start(at, between(0, 8));
    src.stop(at + len);
  }

  const sounds = {
    flower: () => { voice(659, 659, 0, 1.3, 0.035); voice(988, 988, 0.13, 1.5, 0.022); voice(1319, 1319, 0.26, 1.2, 0.01); },
    water: () => { voice(420, 820, 0, 0.14, 0.05); voice(330, 600, 0.22, 0.16, 0.025); },
    splash: () => { sounds.water(); hush(1300, 0.45, 0.35, 0.2); hush(900, 1.75, 0.5, 0.25); voice(380, 700, 1.78, 0.15, 0.03); },
    tree: () => { hush(2600, 0, 0.9, 0.16); hush(1900, 0.25, 1.1, 0.12); },
    duck: () => { voice(360, 270, 0, 0.13, 0.018, 'triangle'); voice(340, 250, 0.19, 0.15, 0.015, 'triangle'); hush(800, 0.35, 0.5, 0.14); },
    star: () => { [1568, 1319, 1047, 880].forEach((f, i) => voice(f, f * 0.98, i * 0.14, 1.1, 0.016)); },
    tap: () => voice(523, 523, 0, 0.35, 0.03)
  };
  sounds.pine = sounds.tree;

  const gestures = [
    'pointerdown',
    'pointerup',
    'touchend',
    'click',
    'keydown'
  ];

  function unlock() {
    if (!ac || ac.state === 'running') return;
    ac.resume().catch(() => {});
  }

  QG.audio = {
    play(kind) {
      if (ac && ac.state === 'running') sounds[kind]?.();
    },
    // distant, rounded thunder a moment after the light
    thunder() {
      if (!ac || ac.state !== 'running') return;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
      const at = ac.currentTime + 1.5;
      src.buffer = noise; src.loop = true; f.type = 'lowpass'; f.frequency.value = 220; // low enough to feel distant, still audible on phones
      v.gain.setValueAtTime(0, at);
      v.gain.linearRampToValueAtTime(0.22, at + 0.9);
      v.gain.exponentialRampToValueAtTime(0.001, at + 5);
      src.connect(f).connect(v).connect(ac.destination);
      src.start(at); src.stop(at + 5);
    },
    start() {
      const Context =
        window.AudioContext ||
        window.webkitAudioContext;

      if (ac || !Context) return;

      try {
        ac = new Context();
      } catch (e) {
        console.warn('Audio is unavailable', e);
        return;
      }

      build();

      gestures.forEach(type => {
        addEventListener(type, unlock, {
          capture: true,
          passive: true
        });
      });

      unlock();
    },

    tick(wet) {
      if (!ac) return;
      drops(wet);

      if (wet !== level) {
        level = wet;

        const t = ac.currentTime;

        rain.gain.cancelScheduledValues(t);

        rain.gain.setTargetAtTime(
          wet,
          t,
          1.5
        );
      }
    }
  };
})();
