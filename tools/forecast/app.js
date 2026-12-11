/* Delivery Forecast: burn-up chart with a best/worst case cone projected from recent velocity. */
(function () {
  'use strict';
  const { colors, num, withUnit, fmt, ink } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Sprint 1', 300, 18], ['Sprint 2', 300, 40], ['Sprint 3', 310, 61], ['Sprint 4', 320, 79],
      ['Sprint 5', 320, 104], ['Sprint 6', 335, 122], ['Sprint 7', 340, 150], ['Sprint 8', 345, 171],
      ['Sprint 9', 350, 189], ['Sprint 10', 355, 214],
    ],
  };

  const W = 1000, H = 620;
  const M = { top: 80, right: 40, bottom: 80, left: 70 };
  const MAX_AHEAD = 40;

  Toolbox.init({
    storageKey: 'toolbox-forecast-v1',
    filename: 'delivery-forecast',
    sample: SAMPLE,
    slide: {
      title: "Likely finish is Sprint 17, two sprints later if velocity dips",
      subtitle: "Burn-up of story points with best and worst case from the last 3 sprints",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Sprint / period', placeholder: 'e.g. Sprint 4' },
      { label: 'Total scope', placeholder: '0', cls: 'num' },
      { label: 'Done (cumulative)', placeholder: '0', cls: 'num' },
    ],
    options: ['palette', 'window', 'scope-trend', 'unit'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const rows = [];
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [p, s, d] = r.values;
      if (!p) return tb.invalid(r, 0, 'Sprint name is required', errs);
      const scope = num(s), done = num(d);
      if (!(scope >= 0)) return tb.invalid(r, 1, 'Scope must be a number', errs);
      if (!(done >= 0)) return tb.invalid(r, 2, 'Done must be a number', errs);
      rows.push({ r, p, scope, done });
    });
    if (tb.errors(errs)) return;
    if (rows.length < 2) { tb.setStatus('Add at least two sprints.', true); tb.drawEmpty(); return; }

    const unit = document.getElementById('unit').value;
    const f = (v) => withUnit(Math.round(v), unit, fmt);
    const [doneCol, scopeCol] = colors(tb.palette(), 2);
    rows.forEach((d) => tb.swatch(d.r.tr, doneCol));

    // velocities
    const vel = rows.slice(1).map((d, i) => d.done - rows[i].done);
    const win = document.getElementById('window').value;
    const recent = win === 'all' ? vel : vel.slice(-+win);
    const avg = d3.mean(recent), best = d3.max(recent), worst = Math.max(d3.min(recent), 0);
    const last = rows[rows.length - 1];
    const scopeGrowth = document.getElementById('scope-trend').value === 'trend'
      ? Math.max(0, (last.scope - rows[Math.max(0, rows.length - 1 - recent.length)].scope) / recent.length) : 0;
    const remaining = last.scope - last.done;

    // sprints needed: done + v*k >= scope + g*k  → k >= remaining / (v - g)
    const need = (v) => (remaining <= 0 ? 0 : v - scopeGrowth > 0 ? Math.ceil(remaining / (v - scopeGrowth)) : Infinity);
    const kBest = need(best), kAvg = need(avg), kWorst = need(worst);
    const ahead = Math.min(MAX_AHEAD, isFinite(kWorst) ? kWorst + 2 : isFinite(kAvg) ? Math.ceil(kAvg * 1.6) : MAX_AHEAD);

    const n = rows.length;
    const labelFor = (k) => {
      if (k < n) return rows[k].p;
      const m = last.p.match(/^(.*?)(\d+)$/);
      return m ? m[1] + (+m[2] + (k - n + 1)) : `+${k - n + 1}`;
    };
    const total = n + ahead;
    const x = d3.scaleLinear().domain([0, total - 1]).range([M.left, W - M.right]);
    const yMax = Math.max(d3.max(rows, (d) => d.scope), last.scope + scopeGrowth * ahead) * 1.08;
    const y = d3.scaleLinear().domain([0, yMax]).nice().range([H - M.bottom, M.top]);

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    y.ticks(6).forEach((t) => {
      svg.append('line').attr('x1', M.left).attr('x2', W - M.right).attr('y1', y(t)).attr('y2', y(t))
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', t === 0 ? 0.3 : 0.07);
      svg.append('text').attr('x', M.left - 10).attr('y', y(t)).attr('text-anchor', 'end').attr('dominant-baseline', 'central')
        .attr('font-size', 12.5).attr('fill', '#6b6b72').text(f(t));
    });
    const step = Math.ceil(total / 12);
    for (let k = 0; k < total; k += step) {
      svg.append('text').attr('x', x(k)).attr('y', H - M.bottom + 22).attr('text-anchor', 'middle')
        .attr('font-size', 12).attr('fill', k < n ? '#4b4b52' : '#9a9aa0').text(labelFor(k));
    }
    // future zone
    svg.append('rect').attr('x', x(n - 1)).attr('y', M.top).attr('width', W - M.right - x(n - 1)).attr('height', H - M.bottom - M.top)
      .attr('fill', '#1d1d1f').attr('fill-opacity', 0.025);
    svg.append('text').attr('x', x(n - 1) + 8).attr('y', M.top - 12).attr('font-size', 12).attr('font-weight', 700).attr('fill', '#6b6b72').text('FORECAST →');

    // scope line (history + projection)
    const scopePts = rows.map((d, i) => [x(i), y(d.scope)]);
    svg.append('path').attr('d', d3.line().curve(d3.curveStepAfter)(scopePts)).attr('fill', 'none').attr('stroke', scopeCol).attr('stroke-width', 3);
    svg.append('path').attr('d', d3.line()([[x(n - 1), y(last.scope)], [x(total - 1), y(last.scope + scopeGrowth * ahead)]]))
      .attr('fill', 'none').attr('stroke', scopeCol).attr('stroke-width', 3).attr('stroke-dasharray', '6 6');

    // cone
    const proj = (v) => d3.range(0, ahead + 1).map((k) => [x(n - 1 + k), y(Math.min(last.done + v * k, last.scope + scopeGrowth * k + (k ? 0 : 0)))]);
    const cone = d3.range(0, ahead + 1).map((k) => ({ k, hi: Math.min(last.done + best * k, last.scope + scopeGrowth * k), lo: Math.min(last.done + worst * k, last.scope + scopeGrowth * k) }));
    svg.append('path').attr('d', d3.area().x((d) => x(n - 1 + d.k)).y0((d) => y(d.lo)).y1((d) => y(d.hi))(cone))
      .attr('fill', doneCol).attr('fill-opacity', 0.15);
    svg.append('path').attr('d', d3.line()(proj(avg))).attr('fill', 'none').attr('stroke', doneCol).attr('stroke-width', 2.5).attr('stroke-dasharray', '3 6').attr('stroke-linecap', 'round');

    // done line
    const grad = svg.append('defs').append('linearGradient').attr('id', 'dg').attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
    grad.append('stop').attr('offset', '0%').attr('stop-color', doneCol).attr('stop-opacity', 0.3);
    grad.append('stop').attr('offset', '100%').attr('stop-color', doneCol).attr('stop-opacity', 0.02);
    svg.append('path').attr('d', d3.area().x((d, i) => x(i)).y0(y(0)).y1((d) => y(d.done)).curve(d3.curveMonotoneX)(rows)).attr('fill', 'url(#dg)');
    svg.append('path').attr('d', d3.line().x((d, i) => x(i)).y((d) => y(d.done)).curve(d3.curveMonotoneX)(rows))
      .attr('fill', 'none').attr('stroke', doneCol).attr('stroke-width', 4);
    rows.forEach((d, i) => {
      svg.append('circle').attr('cx', x(i)).attr('cy', y(d.done)).attr('r', 4.5).attr('fill', doneCol).attr('stroke', '#fff').attr('stroke-width', 2)
        .on('mousemove', (e) => tb.tip(e, `<div><b>${d.p}</b></div><div class="row"><span>Done</span><span>${f(d.done)}</span></div>` +
          `<div class="row"><span>Scope</span><span>${f(d.scope)}</span></div>` +
          (i ? `<div class="row"><span>Velocity</span><span>${f(d.done - rows[i - 1].done)}</span></div>` : '') +
          `<div class="row"><span>Complete</span><span>${d3.format('.0%')(d.done / (d.scope || 1))}</span></div>`))
        .on('mouseleave', tb.hideTip);
    });

    // finish markers
    const marks = [['Best', kBest], ['Likely', kAvg], ['Worst', kWorst]].filter(([, k]) => isFinite(k) && k <= ahead);
    marks.forEach(([name, k], i) => {
      const xx = x(n - 1 + k);
      const yy = y(last.scope + scopeGrowth * k);
      svg.append('line').attr('x1', xx).attr('x2', xx).attr('y1', yy).attr('y2', H - M.bottom).attr('stroke', ink(doneCol, 0.4))
        .attr('stroke-opacity', name === 'Likely' ? 0.7 : 0.35).attr('stroke-dasharray', '2 4');
      svg.append('circle').attr('cx', xx).attr('cy', yy).attr('r', name === 'Likely' ? 8 : 5.5)
        .attr('fill', name === 'Likely' ? doneCol : '#fff').attr('stroke', doneCol).attr('stroke-width', 2.5);
      const ty = yy - 16 - i * 22;
      svg.append('text').attr('x', xx).attr('y', ty).attr('text-anchor', 'middle').attr('font-size', 12.5).attr('font-weight', name === 'Likely' ? 800 : 650)
        .attr('fill', ink(doneCol, 0.35)).attr('stroke', '#fff').attr('stroke-width', 3.5).attr('paint-order', 'stroke')
        .text(`${name}: ${labelFor(n - 1 + k)}`);
    });

    // legend
    const lg = svg.append('g').attr('transform', `translate(${M.left},${H - 26})`).attr('font-size', 13);
    [['Done', doneCol, null, 4], ['Scope', scopeCol, null, 3], ['Likely path', doneCol, '3 6', 2.5]].forEach(([nm, c, dash, w], i) => {
      const g = lg.append('g').attr('transform', `translate(${i * 130},0)`);
      g.append('line').attr('x2', 28).attr('stroke', c).attr('stroke-width', w).attr('stroke-dasharray', dash).attr('stroke-linecap', 'round');
      g.append('text').attr('x', 36).attr('dominant-baseline', 'central').attr('fill', '#1d1d1f').text(nm);
    });
    const cg = lg.append('g').attr('transform', 'translate(390,0)');
    cg.append('rect').attr('y', -7).attr('width', 28).attr('height', 14).attr('rx', 3).attr('fill', doneCol).attr('fill-opacity', 0.2);
    cg.append('text').attr('x', 36).attr('dominant-baseline', 'central').attr('fill', '#1d1d1f').text('Best to worst case');
    lg.append('text').attr('x', W - M.left - M.right).attr('text-anchor', 'end').attr('dominant-baseline', 'central').attr('fill', '#6b6b72')
      .text(`Velocity ${f(worst)}–${f(best)} (avg ${f(avg)}) per sprint`);

    tb.setSvg(svg.node());
    if (remaining <= 0) tb.setStatus('All scope is done. 🎉');
    else if (!isFinite(kAvg)) tb.setStatus('At this velocity the work never finishes: scope is growing as fast as delivery.', true);
    else tb.setStatus(`${f(remaining)} left · likely finish ${labelFor(n - 1 + kAvg)}` +
      (isFinite(kBest) ? ` · best ${labelFor(n - 1 + kBest)}` : '') +
      (isFinite(kWorst) ? ` · worst ${labelFor(n - 1 + kWorst)}` : ' · worst case: no finish in sight'));
  }
})();
