
// Data layer only. The scene and UI never talk to Supabase directly.
(() => {
  const cfg = QG.config;

  const mapClock = r => ({
    now: Date.parse(r.current_time),
    phase: r.current_phase,
    secondsUntilNextChange: r.seconds_until_next_change
  });

  const mapItem = r => {
    const plantedAt = Date.parse(r.planted_at);

    return {
      id: String(r.id),
      // Donor identity is public only when an explicit, verified opt-in is present.
      name: r.show_donor_name === true && r.donor_display_name
        ? String(r.donor_display_name)
        : 'Wildflower',
      donorMessage: r.show_donor_message === true && r.donor_display_message
        ? String(r.donor_display_message)
        : '',
      showInSupporters: r.show_in_supporters === true,
      isWilting: r.is_wilting === true,
      plantedAt,
      bloomsAt: plantedAt + 12 * 60 * 60 * 1000,
      stage: r.stage
    };
  };

  function mock() {
    const q = new URLSearchParams(location.search);
    const custom = q.has('t') || q.has('speed');
    const speed = Number(q.get('speed') ?? 1);

    let start = Date.UTC(2026, 5, 21) + Number(q.get('t') ?? 17.6) * 36e5;
    let t0 = performance.now();
    let seeds;

    const now = () => start + (performance.now() - t0) * speed;

    async function syncPreview() {
      if (custom || !location.protocol.startsWith('http')) return;

      const sent = performance.now();
      const res = await fetch(location.pathname + '?clock=' + sent, {
        method: 'HEAD',
        cache: 'no-store'
      });

      const date = Date.parse(res.headers.get('date'));
      if (!Number.isFinite(date)) return;

      t0 = performance.now();
      start = date + 500 + (t0 - sent) / 2;
    }

    const seed = (id, name, age, left, x, y) => ({
      id,
      name,
      plantedAt: start - age * 6e4,
      bloomsAt: start + left * 6e4,
      x,
      y
    });

    const sample = () => [
      seed('1', 'Poppy', 600, -30, .12, .45),
      seed('2', 'Cornflower', 500, -9, .27, .7),
      seed('3', 'Daisy', 400, -2, .46, .35),
      seed('4', 'Foxglove', 60, 4, .6, .65),
      seed('5', 'Lupine', 30, 75, .36, .55),
      seed('6', 'Buttercup', 2, 180, .7, .4)
    ];

    return {
      canPlant: true,
      preview: true,

      async fetch() {
        await syncPreview().catch(console.warn);
        seeds ??= sample();

        return {
          clock: {
            now: now(),
            phase: null,
            rain: q.has('rain')
              ? q.get('rain') === '1'
              : undefined
          },
          items: [...seeds]
        };
      },

      async plant() {
        const t = now();
        const n = seeds.length;

        seeds.push({
          id: 'preview-' + n,
          name: 'Your preview seed',
          plantedAt: t,
          bloomsAt: t + 12 * 60 * 60 * 1000,
          x: .15 + (n * .137) % .55,
          y: .3 + (n * .29) % .5
        });
      },

      speed
    };
  }

  function supabase() {
    let client;

    return {
      canPlant: false,
      preview: false,
      speed: 1,

      async fetch() {
        if (!client) {
          const { createClient } = await import(
            'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm'
          );

          client = createClient(
            cfg.supabaseUrl,
            cfg.supabaseAnonKey
          );
        }

        const sent = performance.now();

        const c = await client
          .from('garden_clock')
          .select('*')
          .single();

        if (c.error) throw c.error;

        const half = (performance.now() - sent) / 2;

        const g = await client
          .from('active_garden_items')
          .select('*');

        if (g.error) throw g.error;

        const clock = mapClock(c.data);

        if (!Number.isFinite(clock.now)) {
          throw new Error('Invalid garden clock time');
        }

        clock.now += performance.now() - sent - half;

        return {
          clock,
          items: g.data.map(mapItem)
        };
      },

      async plant() {
        throw new Error('Planting is not connected');
      }
    };
  }

  QG.data = cfg.mode === 'supabase' ? supabase() : mock();
})();
