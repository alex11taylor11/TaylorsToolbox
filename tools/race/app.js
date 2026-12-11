/* Bar Chart Race: animated ranked bars over time, with play/pause and a scrubber. */
(function () {
  'use strict';
  const { colors, esc, num, withUnit, short, textColorFor } = Toolbox;

  const SAMPLE = (() => {
    const items = {
      'Mobile app': [12, 18, 27, 38, 52, 66, 80, 91],
      'Web portal': [40, 46, 51, 55, 58, 61, 63, 64],
      'Partner API': [5, 8, 14, 22, 33, 47, 63, 82],
      'Call centre': [60, 58, 55, 50, 46, 41, 37, 33],
      'Branches': [55, 50, 44, 38, 32, 27, 23, 20],
      'Chatbot': [0, 2, 6, 13, 22, 34, 47, 60],
      'Email': [30, 31, 31, 30, 29, 28, 27, 26],
      'Marketplace': [8, 10, 13, 17, 21, 26, 30, 36],
      'Kiosk': [10, 11, 11, 12, 12, 13, 13, 13],
      'Social': [3, 5, 8, 12, 15, 19, 24, 29],
    };
    const periods = ['Q1 25', 'Q2 25', 'Q3 25', 'Q4 25', 'Q1 26', 'Q2 26', 'Q3 26', 'Q4 26'];
    const rows = [];
    periods.forEach((p, i) => Object.entries(items).forEach(([k, v]) => rows.push([p, k, v[i]])));
    return { rows };
  })();

  const W = 1000, H = 640;
  const M = { top: 60, right: 90, bottom: 20, left: 190 };
  const STEPS = 12;           // interpolated frames between periods
  const FRAME_MS = 70;

  let state = null;           // { frames, draw, ... }
  let timer = null;

  const play = document.getElementById('play');
  const scrub = document.getElementById('scrub');

  const tb = Toolbox.init({
    storageKey: 'toolbox-race-v1',
    filename: 'bar-chart-race',
    sample: SAMPLE,
    slide: {
      title: "Mobile overtook every other channel in under two years",
      subtitle: "Customer interactions by channel (thousands per quarter)",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Period', placeholder: 'e.g. 2026', cls: 'narrow' },
      { label: 'Item', placeholder: 'e.g. Mobile app' },
      { label: 'Value', placeholder: '0', cls: 'num' },
    ],
    options: ['palette', 'top', 'speed', 'unit'],
    generate,
  });

  play.addEventListener('click', () => {
    if (!state) return;
    if (timer) { stop(); return; }
    if (+scrub.value >= state.frames.length - 1) scrub.value = 0;
    start();
  });
  // Space plays/pauses (handy when presenting)
  document.addEventListener('keydown', (e) => {
    if (e.key !== ' ' || e.target.matches('input, textarea, select, button')) return;
    e.preventDefault();
    play.click();
  });
  scrub.addEventListener('input', () => { if (!state) return; stop(); state.draw(+scrub.value, 0); });

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
    play.textContent = '▶ Play';
  }
  function start() {
    play.textContent = '❚❚ Pause';
    const speed = +document.getElementById('speed').value;
    const ms = FRAME_MS / speed;
    const tick = () => {
      const i = +scrub.value + 1;
      if (i >= state.frames.length) { stop(); return; }
      scrub.value = i;
      state.draw(i, ms);
      timer = setTimeout(tick, ms);
    };
    tick();
  }

  function generate(tbx) {
    stop();
    const errs = [];
    const periods = [];
    const data = new Map();   // item → Map(period → value)
    tbx.rows().filter((r) => !r.empty).forEach((r) => {
      const [p, item, v] = r.values;
      if (!p) return tbx.invalid(r, 0, 'Period is required', errs);
      if (!item) return tbx.invalid(r, 1, 'Item is required', errs);
      const value = num(v);
      if (!isFinite(value)) return tbx.invalid(r, 2, 'Value must be a number', errs);
      if (!periods.includes(p)) periods.push(p);
      if (!data.has(item)) data.set(item, new Map());
      data.get(item).set(p, (data.get(item).get(p) || 0) + value);
    });
    if (tbx.errors(errs)) return;
    if (!data.size) { tbx.setStatus('Add some rows: Period · Item · Value.', true); tbx.drawEmpty(); state = null; return; }

    const items = [...data.keys()];
    const pal = colors(tbx.palette(), items.length);
    const colorOf = new Map(items.map((it, i) => [it, pal[i]]));
    tbx.rows().forEach((r) => tbx.swatch(r.tr, colorOf.get(r.values[1])));
    const top = +document.getElementById('top').value;
    const unit = document.getElementById('unit').value;
    const f = (v) => withUnit(v, unit, short);

    // keyframes: interpolate values between periods; missing values carry forward
    const valAt = (it, pi) => {
      for (let k = pi; k >= 0; k--) { const v = data.get(it).get(periods[k]); if (v != null) return v; }
      return 0;
    };
    const frames = [];
    for (let pi = 0; pi < periods.length; pi++) {
      const steps = pi === periods.length - 1 ? 1 : STEPS;
      for (let s = 0; s < steps; s++) {
        const t = s / STEPS;
        const vals = items.map((it) => {
          const a = valAt(it, pi), b = pi + 1 < periods.length ? valAt(it, pi + 1) : a;
          return { name: it, value: a + (b - a) * t };
        });
        vals.sort((a, b) => b.value - a.value);
        vals.forEach((d, i) => { d.rank = i; });
        frames.push({ label: periods[t < 0.5 ? pi : Math.min(pi + 1, periods.length - 1)], pi, vals });
      }
    }

    const barH = (H - M.top - M.bottom) / top;
    const y = (rank) => M.top + rank * barH;

    const svg = tbx.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    const axisG = svg.append('g');
    const barsG = svg.append('g');
    const big = svg.append('text').attr('x', W - 30).attr('y', H - 40).attr('text-anchor', 'end')
      .attr('font-size', 72).attr('font-weight', 900).attr('fill', '#1d1d1f').attr('fill-opacity', 0.14)
      .attr('letter-spacing', -2);
    const totalT = svg.append('text').attr('x', W - 34).attr('y', H - 112).attr('text-anchor', 'end')
      .attr('font-size', 18).attr('font-weight', 700).attr('fill', '#6b6b72');
    // progress line under the axis
    svg.append('rect').attr('x', M.left).attr('y', 18).attr('width', W - M.left - M.right).attr('height', 4).attr('rx', 2).attr('fill', '#eeece8');
    const prog = svg.append('rect').attr('x', M.left).attr('y', 18).attr('height', 4).attr('rx', 2).attr('fill', '#5b4bff');

    const xMax = d3.max(frames, (fr) => fr.vals[0].value) || 1;

    function draw(i, ms) {
      const fr = frames[i];
      const shown = fr.vals.slice(0, top);
      const x = d3.scaleLinear().domain([0, Math.max(shown[0].value, xMax * 0.05)]).range([M.left, W - M.right]);
      const tr = svg.transition().duration(ms).ease(d3.easeLinear);

      // axis
      const ticks = x.ticks(5).filter((t) => t > 0);
      axisG.selectAll('g.tick').data(ticks, (t) => t).join(
        (enter) => {
          const g = enter.append('g').attr('class', 'tick').attr('opacity', 0);
          g.append('line').attr('y1', M.top - 8).attr('y2', H - M.bottom).attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.08);
          g.append('text').attr('y', M.top - 14).attr('text-anchor', 'middle').attr('font-size', 12.5).attr('fill', '#6b6b72');
          return g.attr('transform', (t) => `translate(${x(t)},0)`);
        },
        (update) => update,
        (exit) => exit.transition(tr).attr('opacity', 0).remove())
        .call((g) => g.select('text').text((t) => f(t)))
        .transition(tr).attr('opacity', 1).attr('transform', (t) => `translate(${x(t)},0)`);

      const sel = barsG.selectAll('g.bar').data(fr.vals.filter((d) => d.rank < top + 1), (d) => d.name);
      const enter = sel.enter().append('g').attr('class', 'bar')
        .attr('transform', `translate(0,${y(top)})`).attr('opacity', 0);
      enter.append('rect').attr('x', M.left).attr('height', barH * 0.8).attr('rx', 6)
        .attr('fill', (d) => colorOf.get(d.name));
      enter.append('text').attr('class', 'name').attr('x', M.left - 12).attr('y', barH * 0.4)
        .attr('text-anchor', 'end').attr('dominant-baseline', 'central')
        .attr('font-size', Math.min(17, barH * 0.38)).attr('font-weight', 700).attr('fill', '#1d1d1f').text((d) => d.name);
      enter.append('text').attr('class', 'val').attr('y', barH * 0.4).attr('dominant-baseline', 'central')
        .attr('font-size', Math.min(15, barH * 0.34)).attr('font-weight', 700).attr('font-variant-numeric', 'tabular-nums');
      const all = enter.merge(sel);
      all.on('mousemove', (e, d) => tbx.tip(e, `<div><b>${esc(d.name)}</b></div><div class="path">${esc(frames[+scrub.value].label)}</div><div class="val">${f(d.value)} · #${d.rank + 1}</div>`))
        .on('mouseleave', tbx.hideTip);
      all.transition(tr)
        .attr('opacity', (d) => (d.rank < top ? 1 : 0))
        .attr('transform', (d) => `translate(0,${y(Math.min(d.rank, top))})`);
      all.select('rect').transition(tr).attr('width', (d) => Math.max(0, x(d.value) - M.left));
      all.select('text.val').each(function (d) {
        const wBar = x(d.value) - M.left;
        const inside = wBar > 90;
        d3.select(this).text(f(d.value))
          .attr('text-anchor', inside ? 'end' : 'start')
          .attr('fill', inside ? textColorFor(colorOf.get(d.name)) : '#4b4b52');
      }).transition(tr).attr('x', (d) => (x(d.value) - M.left > 90 ? x(d.value) - 10 : x(d.value) + 8));
      sel.exit().transition(tr).attr('opacity', 0).remove();

      big.text(fr.label);
      totalT.text('Total ' + f(d3.sum(fr.vals, (d) => d.value)));
      prog.transition(tr).attr('width', (W - M.left - M.right) * (frames.length > 1 ? i / (frames.length - 1) : 1));
    }

    tbx.setSvg(svg.node());
    scrub.max = frames.length - 1;
    scrub.value = frames.length - 1;
    state = { frames, draw };
    draw(frames.length - 1, 0);
    const last = frames[frames.length - 1].vals[0];
    tbx.setStatus(`${periods.length} periods · ${items.length} items · leader at the end: ${last.name}. Press Play to watch.`);
  }
})();
