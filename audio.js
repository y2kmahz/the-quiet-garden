
(() => {
  let ac;
  let noise;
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

  function layer(type, freq, volume, out) {
    const src = ac.createBufferSource();
    const filter = ac.createBiquadFilter();

    src.buffer = noise;
    src.loop = true;

    filter.type = type;
    filter.frequency.value = freq;

    src.connect(filter).connect(gain(volume, out));
    src.start(0, between(0, noise.duration));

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

    nature = gain(0, ac.destination);
    rain = gain(0, ac.destination);

    // Gentle wind
    const breeze = layer('lowpass', 380, 0.11, nature);

    sway(breeze.frequency, 0.06, 140);
    sway(breeze.frequency, 0.023, 70);

    // Very soft leaves
    layer('bandpass', 950, 0.03, nature);

    // Rain ambience
    layer('bandpass', 1700, 0.025, rain);
layer('lowpass', 650, 0.035, rain);

    // Nature ambience fades in gently
    nature.gain.setTargetAtTime(
      1,
      ac.currentTime,
      1.2
    );
  }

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
    // distant, rounded thunder a moment after the light
    thunder() {
      if (!ac || ac.state !== 'running') return;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
      const at = ac.currentTime + 1.5;
      src.buffer = noise; src.loop = true; f.type = 'lowpass'; f.frequency.value = 130;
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
