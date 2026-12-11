/* Benefits Realisation: cumulative planned vs actual benefit, forecast to completion, gap shaded. */
(function () {
  'use strict';
  const { colors, num, withUnit, short } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Q1 FY26', 0.5, 0.3, ''], ['Q2 FY26', 1.0, 0.7, ''], ['Q3 FY26', 1.5, 1.1, ''], ['Q4 FY26', 2.0, 1.6, ''],
      ['Q1 FY27', 2.5, 2.4, ''], ['Q2 FY27', 3.0, 3.3, ''], ['Q3 FY27', 3.0, '', 3.4], ['Q4 FY27', 3.0, '', 3.5],
      ['Q1 FY28', 2.5, '', 3.0], ['Q2 FY28', 2.0, '', 2.4],
    ],
  };

  const W = 1000, H = 620;
  const M = { top: 40, right: 150, bottom: 70, left: 80 };
  const BEHIND = '#e63946', AHEAD = '#2a9d8f';

  Toolbox.init({
    storageKey: 'toolbox-benefits-v1',
    filename: 'benefits-realisation',
    sample: SAMPLE,
    slide: {
      title: "Benefits are 10% behind plan today but forecast to finish 3% ahead",
      subtitle: "Cumulative benefits realised vs business case ($m)",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Period', placeholder: 'e.g. Q1 FY27' },
      { label: 'Planned', placeholder: '0', cls: 'num' },
      { label: 'Actual', placeholder: '–', cls: 'num' },
      { label: 'Forecast', placeholder: '–', cls: 'num' },
    ],
    options: ['palette', 'mode', 'unit', 'show-gap'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const rows = [];
    const opt = (s, r, c, msg) => { if (s === '') return null; const v = num(s); if (!isFinite(v)) { tb.invalid(r, c, msg, errs); return undefined; } return v; };
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [p, pl, ac, fc] = r.values;
      if (!p) return tb.invalid(r, 0, 'Period is required', errs);
      const plan = opt(pl, r, 1, 'Planned must be a number');
      const act = opt(ac, r, 2, 'Actual must be a number');
      const fore = opt(fc, r, 3, 'Forecast must be a number');
      if ([plan, act, fore].includes(undefined)) return;
      rows.push({ r, p, plan: plan || 0, act, fore });
    });
    if (tb.errors(errs)) return;
    if (rows.length < 2) { tb.setStatus('Add at least two periods.', true); tb.drawEmpty(); return; }

    const cum = document.getElementById('mode').value === 'period';
    const unit = document.getElementById('unit').value;
    const f = (v) => withUnit(v, unit, short);
    // build cumulative series
    let cp = 0, ca = 0;
    let lastActual = -1;
    rows.forEach((d, i) => {
      cp = cum ? cp + d.plan : d.plan;
      d.cPlan = cp;
      if (d.act != null) { ca = cum ? ca + d.act : d.act; d.cAct = ca; lastActual = i; } else d.cAct = null;
    });
    // forecast continues from the last actual
    let cf = ca;
    rows.forEach((d, i) => {
      if (i < lastActual) { d.cFore = null; return; }
      if (i === lastActual) { d.cFore = d.cAct; return; }
      const v = d.fore != null ? d.fore : (d.act != null ? d.act : null);
      if (v == null) { d.cFore = null; return; }
      cf = cum ? cf + v : v;
      d.cFore = cf;
    });
    const hasFore = rows.some((d, i) => i > lastActual && d.cFore != null);

    const planCol = '#7a7a82';
    const actCol = colors(tb.palette(), 2)[1];
    rows.forEach((d) => tb.swatch(d.r.tr, d.act != null ? actCol : planCol));

    const x = d3.scalePoint().domain(rows.map((d) => d.p)).range([M.left, W - M.right]).padding(0.1);
    const yMax = d3.max(rows, (d) => Math.max(d.cPlan, d.cAct || 0, d.cFore || 0));
    const y = d3.scaleLinear().domain([0, yMax * 1.1]).nice().range([H - M.bottom, M.top]);

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    y.ticks(6).forEach((t) => {
      svg.append('line').attr('x1', M.left).attr('x2', W - M.right).attr('y1', y(t)).attr('y2', y(t))
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', t === 0 ? 0.3 : 0.07);
      svg.append('text').attr('x', M.left - 10).attr('y', y(t)).attr('text-anchor', 'end').attr('dominant-baseline', 'central')
        .attr('font-size', 12.5).attr('fill', '#6b6b72').text(f(t));
    });
    const step = Math.ceil(rows.length / 12);
    rows.forEach((d, i) => {
      if (i % step) return;
      svg.append('text').attr('x', x(d.p)).attr('y', H - M.bottom + 22).attr('text-anchor', 'middle')
        .attr('font-size', 12.5).attr('fill', '#4b4b52').text(d.p);
    });
    if (lastActual >= 0 && lastActual < rows.length - 1) {
      const tx = x(rows[lastActual].p);
      svg.append('rect').attr('x', tx).attr('y', M.top).attr('width', W - M.right - tx).attr('height', H - M.bottom - M.top)
        .attr('fill', '#1d1d1f').attr('fill-opacity', 0.025);
      svg.append('line').attr('x1', tx).attr('x2', tx).attr('y1', M.top - 10).attr('y2', H - M.bottom)
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.35).attr('stroke-dasharray', '4 4');
      svg.append('text').attr('x', tx + 8).attr('y', M.top - 2).attr('font-size', 12).attr('font-weight', 700)
        .attr('fill', '#6b6b72').text('FORECAST →');
    }

    // gap shading between planned and (actual then forecast)
    const real = rows.map((d, i) => (i <= lastActual ? d.cAct : d.cFore));
    if (document.getElementById('show-gap').checked) {
      const pts = rows.map((d, i) => ({ x: x(d.p), p: d.cPlan, a: real[i] })).filter((d) => d.a != null);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        // split segment where lines cross
        const da = a.a - a.p, db = b.a - b.p;
        const segs = [];
        if (da * db < 0) {
          const t = da / (da - db);
          const m = { x: a.x + (b.x - a.x) * t, p: a.p + (b.p - a.p) * t, a: a.a + (b.a - a.a) * t };
          segs.push([a, m], [m, b]);
        } else segs.push([a, b]);
        segs.forEach(([s, e]) => {
          const ahead = (s.a - s.p) + (e.a - e.p) >= 0;
          svg.append('path').attr('d', `M${s.x},${y(s.p)}L${e.x},${y(e.p)}L${e.x},${y(e.a)}L${s.x},${y(s.a)}Z`)
            .attr('fill', ahead ? AHEAD : BEHIND).attr('fill-opacity', 0.16);
        });
      }
    }

    const line = d3.line().x((d) => x(d.p)).curve(d3.curveMonotoneX);
    svg.append('path').attr('d', line.y((d) => y(d.cPlan))(rows)).attr('fill', 'none').attr('stroke', planCol)
      .attr('stroke-width', 3).attr('stroke-dasharray', '9 6').attr('stroke-opacity', 0.85);
    const actRows = rows.filter((d, i) => i <= lastActual && d.cAct != null);
    if (actRows.length) {
      const grad = svg.append('defs').append('linearGradient').attr('id', 'ag').attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
      grad.append('stop').attr('offset', '0%').attr('stop-color', actCol).attr('stop-opacity', 0.25);
      grad.append('stop').attr('offset', '100%').attr('stop-color', actCol).attr('stop-opacity', 0);
      svg.append('path').attr('d', d3.area().x((d) => x(d.p)).y0(y(0)).y1((d) => y(d.cAct)).curve(d3.curveMonotoneX)(actRows))
        .attr('fill', 'url(#ag)');
      svg.append('path').attr('d', line.y((d) => y(d.cAct))(actRows)).attr('fill', 'none').attr('stroke', actCol).attr('stroke-width', 4);
    }
    const foreRows = rows.filter((d, i) => i >= lastActual && d.cFore != null);
    if (hasFore) {
      svg.append('path').attr('d', line.y((d) => y(d.cFore))(foreRows)).attr('fill', 'none').attr('stroke', actCol)
        .attr('stroke-width', 3.5).attr('stroke-dasharray', '2 7').attr('stroke-linecap', 'round');
    }
    // dots with hover
    rows.forEach((d, i) => {
      const yy = i <= lastActual ? d.cAct : d.cFore;
      const g = svg.append('g')
        .on('mousemove', (e) => tb.tip(e, `<div><b>${d.p}</b></div>` +
          `<div class="row"><span>Planned (cum.)</span><span>${f(d.cPlan)}</span></div>` +
          (d.cAct != null && i <= lastActual ? `<div class="row"><span>Actual (cum.)</span><span>${f(d.cAct)}</span></div>` : '') +
          (i > lastActual && d.cFore != null ? `<div class="row"><span>Forecast (cum.)</span><span>${f(d.cFore)}</span></div>` : '') +
          (yy != null ? `<div class="row"><span>Variance</span><span>${yy - d.cPlan >= 0 ? '+' : ''}${f(yy - d.cPlan)}</span></div>` : '')))
        .on('mouseleave', tb.hideTip);
      g.append('rect').attr('x', x(d.p) - x.step() / 2).attr('y', M.top).attr('width', x.step()).attr('height', H - M.top - M.bottom).attr('fill', 'transparent');
      if (yy != null) g.append('circle').attr('cx', x(d.p)).attr('cy', y(yy)).attr('r', i <= lastActual ? 5 : 4)
        .attr('fill', i <= lastActual ? actCol : '#fff').attr('stroke', actCol).attr('stroke-width', 2.5);
    });

    // end labels
    const last = rows[rows.length - 1];
    const endReal = real[rows.length - 1];
    const labels = [{ y: y(last.cPlan), t: 'Planned', v: last.cPlan, c: planCol }];
    if (endReal != null) labels.push({ y: y(endReal), t: hasFore ? 'Forecast' : 'Actual', v: endReal, c: actCol });
    const ys = Toolbox.spread(labels.map((l) => l.y), 46);
    labels.forEach((l, k) => {
      const tx = W - M.right + 14;
      svg.append('text').attr('x', tx).attr('y', ys[k] - 8).attr('font-size', 13).attr('font-weight', 700).attr('fill', Toolbox.ink(l.c, 0.4)).text(l.t);
      svg.append('text').attr('x', tx).attr('y', ys[k] + 12).attr('font-size', 17).attr('font-weight', 800).attr('fill', '#1d1d1f').text(f(l.v));
    });
    if (endReal != null) {
      const v = endReal - last.cPlan;
      svg.append('text').attr('x', W - M.right + 14).attr('y', Math.max(...ys) + 44).attr('font-size', 13.5).attr('font-weight', 800)
        .attr('fill', v >= 0 ? AHEAD : BEHIND).text(`${v >= 0 ? '▲ +' : '▼ '}${f(v)}`)
        .append('tspan').attr('x', W - M.right + 14).attr('dy', '1.2em').attr('font-weight', 500).attr('fill', '#6b6b72')
        .text(d3.format('+.1%')(v / (last.cPlan || 1)) + ' vs plan');
    }

    // legend
    const lg = svg.append('g').attr('transform', `translate(${M.left},${H - 22})`).attr('font-size', 13);
    [['Planned', planCol, '9 6', 3], ['Actual', actCol, null, 4], ['Forecast', actCol, '2 7', 3.5]].forEach(([n, c, dash, w], i) => {
      const g = lg.append('g').attr('transform', `translate(${i * 130},0)`);
      g.append('line').attr('x2', 30).attr('stroke', c).attr('stroke-width', w).attr('stroke-dasharray', dash).attr('stroke-linecap', 'round');
      g.append('text').attr('x', 38).attr('dominant-baseline', 'central').attr('fill', '#1d1d1f').text(n);
    });

    tb.setSvg(svg.node());
    const atNow = lastActual >= 0 ? rows[lastActual] : null;
    tb.setStatus(atNow ? `To ${atNow.p}: ${f(atNow.cAct)} realised vs ${f(atNow.cPlan)} planned (${d3.format('+.0%')((atNow.cAct - atNow.cPlan) / (atNow.cPlan || 1))})` : 'No actuals yet: showing the plan.');
  }
})();
