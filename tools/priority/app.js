/* Priority Matrix: impact vs effort bubble chart with the four classic quadrants. */
(function () {
  'use strict';
  const { colors, fmt, esc, num } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Self-serve onboarding', 'Growth', 9, 4, 800],
      ['Referral programme', 'Growth', 7, 3, 400],
      ['New pricing tiers', 'Growth', 8, 7, 900],
      ['Partner marketplace', 'Growth', 6, 9, 600],
      ['In-app help centre', 'Retention', 6, 2, 300],
      ['Usage health score', 'Retention', 8, 5, 500],
      ['Loyalty rewards', 'Retention', 4, 6, 250],
      ['Single sign-on', 'Platform', 7, 4, 450],
      ['Data platform rebuild', 'Platform', 8, 9, 1000],
      ['Dark mode', 'Platform', 3, 3, 150],
      ['Automated invoicing', 'Operations', 5, 3, 350],
      ['Legacy CRM migration', 'Operations', 3, 8, 400],
      ['Office wiki refresh', 'Operations', 2, 2, 80],
    ],
  };

  const W = 920, H = 800;
  const M = { top: 30, right: 30, bottom: 110, left: 76 };

  const QUADS = [
    { key: 'qw', name: 'Quick wins', sub: 'High impact · low effort', col: '#2a9d8f', qx: 0, qy: 1 },
    { key: 'bb', name: 'Big bets', sub: 'High impact · high effort', col: '#4361ee', qx: 1, qy: 1 },
    { key: 'fi', name: 'Fill-ins', sub: 'Low impact · low effort', col: '#e9a23b', qx: 0, qy: 0 },
    { key: 'ts', name: 'Time sinks', sub: 'Low impact · high effort', col: '#e63946', qx: 1, qy: 0 },
  ];

  Toolbox.init({
    storageKey: 'toolbox-priority-v1',
    filename: 'priority-matrix',
    sample: SAMPLE,
    slide: {
      title: "Five quick wins can be delivered without major investment",
      subtitle: "Initiatives scored on impact and effort (1–10); bubble size = annual value ($k)",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Initiative', placeholder: 'e.g. Referral programme' },
      { label: 'Theme', placeholder: 'e.g. Growth' },
      { label: 'Impact', placeholder: '1–10', cls: 'narrow num' },
      { label: 'Effort', placeholder: '1–10', cls: 'narrow num' },
      { label: 'Size', placeholder: 'opt.', cls: 'narrow num' },
    ],
    options: ['palette', 'scale-max', 'show-quadrants', 'show-labels'],
    generate,
  });

  function generate(tb) {
    const max = +document.getElementById('scale-max').value;
    const min = max === 100 ? 0 : 1;
    const errs = [];
    const items = [];
    tb.rows().forEach((r) => {
      if (r.empty) return;
      const [name, theme, im, ef, sz] = r.values;
      if (!name) return tb.invalid(r, 0, 'Initiative name is required', errs);
      const impact = num(im), effort = num(ef);
      if (!(impact >= min && impact <= max)) return tb.invalid(r, 2, `Impact must be ${min}–${max}`, errs);
      if (!(effort >= min && effort <= max)) return tb.invalid(r, 3, `Effort must be ${min}–${max}`, errs);
      const size = sz === '' ? null : num(sz);
      if (sz !== '' && !(size > 0)) return tb.invalid(r, 4, 'Size must be a positive number', errs);
      items.push({ row: r, name, theme: theme || 'General', impact, effort, size });
    });
    if (tb.errors(errs)) return;
    if (!items.length) { tb.setStatus('Add at least one initiative with impact and effort scores.', true); tb.drawEmpty(); return; }

    const themes = [...new Set(items.map((d) => d.theme))];
    const pal = colors(tb.palette(), themes.length);
    const colorOf = new Map(themes.map((t, i) => [t, pal[i]]));
    items.forEach((d) => tb.swatch(d.row.tr, colorOf.get(d.theme)));

    const pad = (max - min) * 0.04;
    const x = d3.scaleLinear().domain([min - pad, max + pad]).range([M.left, W - M.right]);
    const y = d3.scaleLinear().domain([min - pad, max + pad]).range([H - M.bottom, M.top]);
    const mid = (min + max) / 2;
    const sizes = items.filter((d) => d.size != null).map((d) => d.size);
    const r = sizes.length
      ? d3.scaleSqrt().domain([0, d3.max(sizes)]).range([0, 42])
      : () => 22;
    items.forEach((d) => { d.r = d.size == null ? 18 : Math.max(9, r(d.size)); });

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');

    // quadrants
    const showQ = document.getElementById('show-quadrants').checked;
    const qg = svg.append('g');
    QUADS.forEach((q) => {
      const x0 = q.qx ? x(mid) : x.range()[0], x1 = q.qx ? x.range()[1] : x(mid);
      const y0 = q.qy ? y.range()[1] : y(mid), y1 = q.qy ? y(mid) : y.range()[0];
      qg.append('rect').attr('x', x0).attr('y', y0).attr('width', x1 - x0).attr('height', y1 - y0)
        .attr('fill', q.col).attr('fill-opacity', 0.07);
      if (showQ) {
        const tx = q.qx ? x1 - 18 : x0 + 18, ty = q.qy ? y0 + 30 : y1 - 34;
        const anchor = q.qx ? 'end' : 'start';
        qg.append('text').attr('x', tx).attr('y', ty).attr('text-anchor', anchor)
          .attr('font-size', 21).attr('font-weight', 800).attr('letter-spacing', 0.5)
          .attr('fill', q.col).attr('fill-opacity', 0.9).text(q.name.toUpperCase());
        qg.append('text').attr('x', tx).attr('y', ty + 20).attr('text-anchor', anchor)
          .attr('font-size', 13.5).attr('fill', q.col).attr('fill-opacity', 0.8).text(q.sub);
      }
    });
    qg.append('line').attr('x1', x(mid)).attr('x2', x(mid)).attr('y1', y.range()[1]).attr('y2', y.range()[0])
      .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.25).attr('stroke-dasharray', '6 5');
    qg.append('line').attr('x1', x.range()[0]).attr('x2', x.range()[1]).attr('y1', y(mid)).attr('y2', y(mid))
      .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.25).attr('stroke-dasharray', '6 5');
    qg.append('rect').attr('x', x.range()[0]).attr('y', y.range()[1])
      .attr('width', x.range()[1] - x.range()[0]).attr('height', y.range()[0] - y.range()[1])
      .attr('fill', 'none').attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.15);

    // axes
    const ticks = max === 100 ? d3.range(0, 101, 20) : d3.range(min, max + 1, max === 5 ? 1 : 1);
    const ax = svg.append('g').attr('font-size', 13.5).attr('fill', '#6b6b72');
    ticks.forEach((t) => {
      ax.append('text').attr('x', x(t)).attr('y', y.range()[0] + 20).attr('text-anchor', 'middle').text(t);
      ax.append('text').attr('x', x.range()[0] - 12).attr('y', y(t)).attr('text-anchor', 'end').attr('dominant-baseline', 'central').text(t);
    });
    ax.append('text').attr('x', (x.range()[0] + x.range()[1]) / 2).attr('y', y.range()[0] + 48)
      .attr('text-anchor', 'middle').attr('font-size', 15).attr('font-weight', 700).attr('fill', '#1d1d1f')
      .text('EFFORT →');
    ax.append('text').attr('transform', `translate(${x.range()[0] - 46},${(y.range()[0] + y.range()[1]) / 2}) rotate(-90)`)
      .attr('text-anchor', 'middle').attr('font-size', 15).attr('font-weight', 700).attr('fill', '#1d1d1f')
      .text('IMPACT →');

    // keep bubbles near their true position but stop exact overlaps
    const nodes = items.map((d) => ({ d, x: x(d.effort), y: y(d.impact), tx: x(d.effort), ty: y(d.impact) }));
    d3.forceSimulation(nodes)
      .force('x', d3.forceX((n) => n.tx).strength(0.6))
      .force('y', d3.forceY((n) => n.ty).strength(0.6))
      .force('c', d3.forceCollide((n) => n.d.r + 2).iterations(3))
      .stop().tick(160);

    // bubbles, biggest first so small ones stay visible
    const showLabels = document.getElementById('show-labels').checked;
    const bg = svg.append('g');
    nodes.sort((a, b) => b.d.r - a.d.r).forEach((n) => {
      const d = n.d, col = colorOf.get(d.theme);
      const quad = QUADS.find((q) => q.qx === (d.effort > mid ? 1 : 0) && q.qy === (d.impact >= mid ? 1 : 0));
      const g = bg.append('g').attr('class', 'mark-hover')
        .on('mousemove', (e) => tb.tip(e,
          `<div class="path">${esc(d.theme)} · ${quad.name}</div><div><b>${esc(d.name)}</b></div>` +
          `<div class="row"><span>Impact</span><span>${fmt(d.impact)}</span></div>` +
          `<div class="row"><span>Effort</span><span>${fmt(d.effort)}</span></div>` +
          (d.size != null ? `<div class="row"><span>Size</span><span>${fmt(d.size)}</span></div>` : '') +
          `<div class="row"><span>Impact ÷ effort</span><span>${d3.format('.2~f')(d.impact / Math.max(d.effort, 0.01))}</span></div>`))
        .on('mouseleave', tb.hideTip);
      g.append('circle').attr('cx', n.x).attr('cy', n.y).attr('r', d.r)
        .attr('fill', col).attr('fill-opacity', 0.85).attr('stroke', '#fff').attr('stroke-width', 2.5);
    });
    if (showLabels) {
      const lg = svg.append('g').style('pointer-events', 'none').attr('text-anchor', 'middle')
        .attr('font-size', 12.5).attr('font-weight', 650);
      // greedy placement: try below, above, right, left of each bubble; avoid earlier labels and bubbles
      const placed = [];
      const FS = 13.5, CW = 7.4;
      const hits = (b) => placed.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0) ||
        nodes.some((m) => {
          const cx = Math.max(b.x0, Math.min(m.x, b.x1)), cy = Math.max(b.y0, Math.min(m.y, b.y1));
          return Math.hypot(m.x - cx, m.y - cy) < m.d.r;
        });
      [...nodes].sort((a, b) => a.y - b.y).forEach((n) => {
        const w = n.d.name.length * CW, h = FS + 2;
        const opts = [
          { x: n.x, y: n.y + n.d.r + 14, a: 'middle' },
          { x: n.x, y: n.y - n.d.r - 6, a: 'middle' },
          { x: n.x + n.d.r + 6, y: n.y + 5, a: 'start' },
          { x: n.x - n.d.r - 6, y: n.y + 5, a: 'end' },
        ];
        const box = (o) => {
          const x0 = o.a === 'middle' ? o.x - w / 2 : o.a === 'start' ? o.x : o.x - w;
          return { x0, x1: x0 + w, y0: o.y - h + 3, y1: o.y + 3 };
        };
        const pick = opts.find((o) => { const b = box(o); return b.x0 > 0 && b.x1 < W && !hits(b); }) || opts[0];
        placed.push(box(pick));
        n.lx = pick.x; n.ly = pick.y; n.la = pick.a;
      });
      lg.attr('font-size', FS);
      nodes.forEach((n) => {
        const col = d3.hsl(colorOf.get(n.d.theme)); col.l = Math.min(col.l, 0.3);
        lg.append('text').attr('x', n.lx).attr('y', n.ly).attr('text-anchor', n.la)
          .attr('fill', col.formatHex()).attr('stroke', '#fff').attr('stroke-width', 4)
          .attr('paint-order', 'stroke').attr('stroke-linejoin', 'round').text(n.d.name);
      });
    }

    // legend
    const lg = svg.append('g').attr('transform', `translate(${M.left},${H - 30})`).attr('font-size', 14.5);
    let lx = 0;
    themes.forEach((t) => {
      const g = lg.append('g').attr('transform', `translate(${lx},0)`);
      g.append('circle').attr('r', 7).attr('cy', 0).attr('fill', colorOf.get(t));
      const txt = g.append('text').attr('x', 13).attr('dominant-baseline', 'central').attr('fill', '#1d1d1f').text(t);
      lx += 13 + t.length * 8.4 + 26;
    });
    if (sizes.length) {
      lg.append('text').attr('x', W - M.left - M.right).attr('text-anchor', 'end').attr('dominant-baseline', 'central')
        .attr('fill', '#6b6b72').text('Bubble size = Size column');
    }

    tb.setSvg(svg.node());
    const counts = QUADS.map((q) => `${items.filter((d) => (d.effort > mid ? 1 : 0) === q.qx && (d.impact >= mid ? 1 : 0) === q.qy).length} ${q.name.toLowerCase()}`);
    tb.setStatus(`${items.length} initiatives · ${counts.join(' · ')}`);
  }
})();
