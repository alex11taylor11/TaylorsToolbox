/* Waterfall Bridge: walk from a starting total to an end total through increases and decreases. */
(function () {
  'use strict';
  const { esc, num, withUnit, ink } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Approved budget', 12.0, 'start'],
      ['Scope added', 1.8, ''],
      ['Vendor savings', -0.9, ''],
      ['Delay costs', 0.6, ''],
      ['Risk drawdown', 0.4, ''],
      ['Q2 forecast', '', 'total'],
      ['Automation efficiencies', -1.2, ''],
      ['Contingency released', -0.5, ''],
      ['Final forecast', '', 'total'],
    ],
  };

  const W = 1000, H = 640;
  const M = { top: 50, right: 24, bottom: 110, left: 70 };
  const UP = '#2a9d8f', DOWN = '#e63946';
  // total-bar colour per palette, chosen to stay clear of the green/red changes
  const TOTAL = { vivid: '#1982c4', pastel: '#a0c4ff', ocean: '#023e8a', sunset: '#f8961e', forest: '#386641', rainbow: '#6a4c93', mono: '#393e46' };

  Toolbox.init({
    storageKey: 'toolbox-waterfall-v1',
    filename: 'waterfall-bridge',
    sample: SAMPLE,
    slide: {
      title: "The final forecast lands $0.2m above the approved budget",
      subtitle: "Budget bridge from approval to final forecast, FY27 ($m)",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Step', placeholder: 'e.g. Scope added' },
      { label: 'Amount', placeholder: '+/-', cls: 'num' },
      { label: 'Type', placeholder: 'change / total', cls: 'narrow' },
    ],
    options: ['palette', 'unit', 'show-connectors', 'show-labels'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const steps = [];
    let running = 0;
    tb.rows().filter((r) => !r.empty).forEach((r, i) => {
      const [name, a, t] = r.values;
      const type = (t || '').toLowerCase();
      if (!name) return tb.invalid(r, 0, 'Step name is required', errs);
      const isTotal = /^(total|subtotal|end|sub)/.test(type);
      const isStart = /^start/.test(type) || (i === 0 && !isTotal);
      if (isTotal) {
        steps.push({ r, name, kind: 'total', y0: 0, y1: running, value: running });
        return;
      }
      const v = num(a);
      if (!isFinite(v)) return tb.invalid(r, 1, 'Amount must be a number', errs);
      if (isStart) {
        running = v;
        steps.push({ r, name, kind: 'total', y0: 0, y1: v, value: v });
      } else {
        steps.push({ r, name, kind: v >= 0 ? 'up' : 'down', y0: running, y1: running + v, value: v });
        running += v;
      }
    });
    if (tb.errors(errs)) return;
    if (steps.length < 2) { tb.setStatus('Add a starting total and at least one change.', true); tb.drawEmpty(); return; }
    const last = steps[steps.length - 1];
    if (last.kind !== 'total') steps.push({ r: null, name: 'End', kind: 'total', y0: 0, y1: running, value: running, auto: true });

    const unit = document.getElementById('unit').value;
    const f = (v) => withUnit(v, unit, (x) => d3.format(',.4~f')(Math.round(x * 1000) / 1000));
    const b = tb.brand();
    const totalColor = b ? b.colors[0] : TOTAL[tb.palette()] || TOTAL.vivid;
    const colorOf = (d) => (d.kind === 'total' ? totalColor : d.kind === 'up' ? UP : DOWN);
    steps.forEach((d) => d.r && tb.swatch(d.r.tr, colorOf(d)));

    const x = d3.scaleBand().domain(steps.map((d, i) => i)).range([M.left, W - M.right]).padding(0.28);
    const lo = Math.min(0, d3.min(steps, (d) => Math.min(d.y0, d.y1)));
    const hi = d3.max(steps, (d) => Math.max(d.y0, d.y1));
    const y = d3.scaleLinear().domain([lo, hi * 1.08]).nice().range([H - M.bottom, M.top]);

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');

    // grid
    const g = svg.append('g').attr('font-size', 13).attr('fill', '#6b6b72');
    y.ticks(6).forEach((t) => {
      g.append('line').attr('x1', M.left).attr('x2', W - M.right).attr('y1', y(t)).attr('y2', y(t))
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', t === 0 ? 0.35 : 0.07);
      g.append('text').attr('x', M.left - 10).attr('y', y(t)).attr('text-anchor', 'end')
        .attr('dominant-baseline', 'central').text(f(t));
    });

    // connectors
    if (document.getElementById('show-connectors').checked) {
      steps.forEach((d, i) => {
        if (i === steps.length - 1) return;
        const yy = y(d.kind === 'total' ? d.y1 : d.y1);
        svg.append('line').attr('x1', x(i) + x.bandwidth()).attr('x2', x(i + 1)).attr('y1', yy).attr('y2', yy)
          .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.4).attr('stroke-dasharray', '3 3');
      });
    }

    // bars
    const showLabels = document.getElementById('show-labels').checked;
    steps.forEach((d, i) => {
      const top = y(Math.max(d.y0, d.y1)), bot = y(Math.min(d.y0, d.y1));
      const col = colorOf(d);
      const bar = svg.append('g').attr('class', 'mark-hover')
        .on('mousemove', (e) => tb.tip(e, `<div><b>${esc(d.name)}</b></div>` +
          (d.kind === 'total'
            ? `<div class="val">${f(d.value)}</div>`
            : `<div class="row"><span>Change</span><span>${d.value >= 0 ? '+' : ''}${f(d.value)}</span></div>` +
              `<div class="row"><span>Running total</span><span>${f(d.y1)}</span></div>`)))
        .on('mouseleave', tb.hideTip);
      bar.append('rect').attr('x', x(i)).attr('y', top).attr('width', x.bandwidth())
        .attr('height', Math.max(2, bot - top)).attr('rx', 5).attr('fill', col)
        .attr('fill-opacity', d.kind === 'total' ? 1 : 0.92);
      if (showLabels) {
        const txt = d.kind === 'total' ? f(d.value) : (d.value >= 0 ? '+' : '') + f(d.value);
        const above = d.kind !== 'down';
        svg.append('text').attr('x', x(i) + x.bandwidth() / 2)
          .attr('y', above ? top - 8 : bot + 18).attr('text-anchor', 'middle')
          .attr('font-size', 14.5).attr('font-weight', 750).attr('fill', ink(col, 0.35)).text(txt);
      }
      // wrapped category label
      const words = d.name.split(/\s+/);
      const lines = [];
      words.forEach((w) => {
        const l = lines[lines.length - 1];
        if (l && (l + ' ' + w).length <= Math.max(10, x.bandwidth() / 7.5)) lines[lines.length - 1] = l + ' ' + w;
        else lines.push(w);
      });
      const t = svg.append('text').attr('x', x(i) + x.bandwidth() / 2).attr('y', H - M.bottom + 22)
        .attr('text-anchor', 'middle').attr('font-size', 13.5)
        .attr('font-weight', d.kind === 'total' ? 750 : 500).attr('fill', '#1d1d1f');
      lines.slice(0, 3).forEach((l, k) => t.append('tspan').attr('x', x(i) + x.bandwidth() / 2).attr('dy', k ? '1.2em' : 0).text(l));
    });

    // legend
    const lg = svg.append('g').attr('transform', `translate(${M.left},${H - 22})`).attr('font-size', 13.5);
    [['Total', totalColor], ['Increase', UP], ['Decrease', DOWN]].forEach(([n, c], i) => {
      const gg = lg.append('g').attr('transform', `translate(${i * 120},0)`);
      gg.append('rect').attr('y', -7).attr('width', 14).attr('height', 14).attr('rx', 3).attr('fill', c);
      gg.append('text').attr('x', 20).attr('dominant-baseline', 'central').attr('fill', '#1d1d1f').text(n);
    });

    tb.setSvg(svg.node());
    const start = steps[0].value, end = steps[steps.length - 1].value;
    const diff = end - start;
    tb.setStatus(`${f(start)} → ${f(end)} · net ${diff >= 0 ? '+' : ''}${f(diff)}` +
      (start ? ` (${d3.format('+.1%')(diff / Math.abs(start))})` : ''));
  }
})();
