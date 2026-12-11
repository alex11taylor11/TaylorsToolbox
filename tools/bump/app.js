/* Bump Chart: how rankings change from period to period. */
(function () {
  'use strict';
  const { colors, esc, num, fmt, ink, spread } = Toolbox;

  const SAMPLE = (() => {
    const v = {
      'Product A': [92, 88, 85, 80, 76, 74],
      'Product B': [70, 75, 82, 90, 95, 99],
      'Product C': [85, 84, 78, 72, 70, 66],
      'Product D': [60, 66, 74, 77, 84, 88],
      'Product E': [78, 72, 69, 65, 61, 58],
      'Product F': [50, 58, 62, 70, 73, 81],
      'Product G': [65, 62, 60, 58, 64, 69],
    };
    const periods = ['2021', '2022', '2023', '2024', '2025', '2026'];
    const rows = [];
    periods.forEach((p, i) => Object.entries(v).forEach(([k, a]) => rows.push([p, k, a[i]])));
    return { rows };
  })();

  const W = 1000;
  const M = { top: 60, right: 200, bottom: 30, left: 200 };

  Toolbox.init({
    storageKey: 'toolbox-bump-v1',
    filename: 'bump-chart',
    sample: SAMPLE,
    slide: {
      title: "Product B climbed from 4th to 1st in five years",
      subtitle: "Product ranking by annual revenue, 2021–2026",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Period', placeholder: 'e.g. 2026', cls: 'narrow' },
      { label: 'Item', placeholder: 'e.g. Product A' },
      { label: 'Value', placeholder: '0', cls: 'num' },
    ],
    options: ['palette', 'rank-mode', 'show-values'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const periods = [];
    const data = new Map();
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [p, item, v] = r.values;
      if (!p) return tb.invalid(r, 0, 'Period is required', errs);
      if (!item) return tb.invalid(r, 1, 'Item is required', errs);
      const value = num(v);
      if (!isFinite(value)) return tb.invalid(r, 2, 'Value must be a number', errs);
      if (!periods.includes(p)) periods.push(p);
      if (!data.has(item)) data.set(item, new Map());
      data.get(item).set(p, value);
    });
    if (tb.errors(errs)) return;
    if (periods.length < 2 || !data.size) { tb.setStatus('Add at least two periods of data.', true); tb.drawEmpty(); return; }

    const mode = document.getElementById('rank-mode').value;
    const items = [...data.keys()];
    // ranks per period
    const ranks = new Map(items.map((it) => [it, []]));
    periods.forEach((p, pi) => {
      const present = items.filter((it) => data.get(it).has(p));
      if (mode === 'rank') present.forEach((it) => { ranks.get(it)[pi] = data.get(it).get(p); });
      else {
        present.sort((a, b) => (mode === 'high' ? 1 : -1) * (data.get(b).get(p) - data.get(a).get(p)));
        present.forEach((it, i) => { ranks.get(it)[pi] = i + 1; });
      }
    });
    const maxRank = d3.max(items, (it) => d3.max(ranks.get(it).filter((x) => x != null))) || 1;

    const pal = colors(tb.palette(), items.length);
    const colorOf = new Map(items.map((it, i) => [it, pal[i]]));
    tb.rows().forEach((r) => tb.swatch(r.tr, colorOf.get(r.values[1])));

    const rowH = Math.max(46, Math.min(70, 560 / maxRank));
    const H = M.top + M.bottom + rowH * (maxRank - 1) + 40;
    const x = d3.scalePoint().domain(periods).range([M.left, W - M.right]);
    const y = (r) => M.top + 20 + (r - 1) * rowH;

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    periods.forEach((p) => {
      svg.append('line').attr('x1', x(p)).attr('x2', x(p)).attr('y1', M.top).attr('y2', H - M.bottom)
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.07);
      svg.append('text').attr('x', x(p)).attr('y', M.top - 22).attr('text-anchor', 'middle')
        .attr('font-size', 14.5).attr('font-weight', 700).attr('fill', '#4b4b52').text(p);
    });

    const showValues = document.getElementById('show-values').checked;
    const line = d3.line().curve(d3.curveBumpX);
    const lines = svg.append('g');
    const groups = items.map((it) => {
      const g = lines.append('g').attr('class', 'series').style('transition', 'opacity .15s').style('cursor', 'default');
      const col = colorOf.get(it);
      const rk = ranks.get(it);
      // break the line where an item is missing
      let seg = [];
      const segs = [];
      periods.forEach((p, pi) => {
        if (rk[pi] == null) { if (seg.length) segs.push(seg); seg = []; } else seg.push([x(p), y(rk[pi])]);
      });
      if (seg.length) segs.push(seg);
      segs.forEach((s) => {
        g.append('path').attr('d', line(s)).attr('fill', 'none').attr('stroke', col)
          .attr('stroke-width', 7).attr('stroke-linecap', 'round').attr('stroke-opacity', 0.9);
      });
      periods.forEach((p, pi) => {
        if (rk[pi] == null) return;
        g.append('circle').attr('cx', x(p)).attr('cy', y(rk[pi])).attr('r', 15).attr('fill', col)
          .attr('stroke', '#fff').attr('stroke-width', 3);
        g.append('text').attr('x', x(p)).attr('y', y(rk[pi])).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
          .attr('font-size', 12.5).attr('font-weight', 800).attr('fill', Toolbox.textColorFor(col)).text(rk[pi]);
        if (showValues && mode !== 'rank') {
          g.append('text').attr('x', x(p)).attr('y', y(rk[pi]) + 27).attr('text-anchor', 'middle')
            .attr('font-size', 11.5).attr('font-weight', 600).attr('fill', ink(col))
            .attr('stroke', '#fff').attr('stroke-width', 3).attr('paint-order', 'stroke').text(fmt(data.get(it).get(p)));
        }
      });
      g.on('mouseenter', () => groups.forEach((o) => o.style('opacity', o === g ? 1 : 0.15)))
        .on('mousemove', (e) => tb.tip(e, `<div><b>${esc(it)}</b></div>` + periods.map((p, pi) =>
          `<div class="row"><span>${esc(p)}</span><span>${rk[pi] != null ? '#' + rk[pi] : '–'}${mode !== 'rank' && data.get(it).has(p) ? ' · ' + fmt(data.get(it).get(p)) : ''}</span></div>`).join('')))
        .on('mouseleave', () => { groups.forEach((o) => o.style('opacity', 1)); tb.hideTip(); });
      return g;
    });

    // end labels
    const firstIdx = (it) => ranks.get(it).findIndex((r) => r != null);
    const lastIdx = (it) => { const r = ranks.get(it); for (let k = r.length - 1; k >= 0; k--) if (r[k] != null) return k; return -1; };
    const sideLabels = (side) => {
      const its = items.filter((it) => (side === 'left' ? firstIdx(it) === 0 : lastIdx(it) === periods.length - 1));
      const ys = spread(its.map((it) => y(ranks.get(it)[side === 'left' ? 0 : periods.length - 1])), 18);
      its.forEach((it, k) => {
        const r = ranks.get(it)[side === 'left' ? 0 : periods.length - 1];
        const xx = side === 'left' ? M.left - 28 : W - M.right + 28;
        const t = svg.append('text').attr('x', xx).attr('y', ys[k]).attr('dominant-baseline', 'central')
          .attr('text-anchor', side === 'left' ? 'end' : 'start').attr('font-size', 14.5).attr('font-weight', 700)
          .attr('fill', ink(colorOf.get(it), 0.36)).text(it);
        if (side === 'right') {
          const r0 = ranks.get(it)[firstIdx(it)];
          const d = r0 - r;
          t.append('tspan').attr('font-weight', 600).attr('font-size', 12.5)
            .attr('fill', d > 0 ? '#2a9d8f' : d < 0 ? '#e63946' : '#9a9aa0')
            .text(d > 0 ? `  ▲${d}` : d < 0 ? `  ▼${-d}` : '  ▶');
        }
      });
    };
    sideLabels('left');
    sideLabels('right');

    tb.setSvg(svg.node());
    const climbs = items.map((it) => ({ it, d: ranks.get(it)[firstIdx(it)] - ranks.get(it)[lastIdx(it)] })).sort((a, b) => b.d - a.d);
    tb.setStatus(`${items.length} items · ${periods.length} periods · biggest climber: ${climbs[0].it} (${climbs[0].d >= 0 ? '+' : ''}${climbs[0].d} places)`);
  }
})();
