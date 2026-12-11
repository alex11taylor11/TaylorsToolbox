/* Slope Chart: before → after for each item, rises in green and falls in red. */
(function () {
  'use strict';
  const { colors, esc, num, withUnit, fmt, spread, ink } = Toolbox;

  const SAMPLE = {
    headers: ['Item', 'FY25', 'FY26'],
    rows: [
      ['Customer satisfaction', 72, 81], ['Employee engagement', 68, 74], ['On-time delivery', 81, 76],
      ['Digital adoption', 44, 63], ['Cost efficiency', 59, 66], ['Staff turnover', 18, 12],
      ['Quality score', 77, 79], ['Market share', 21, 19],
    ],
  };

  const W = 900, H = 700;
  const M = { top: 80, bottom: 40 };
  const XL = 300, XR = 600;
  const UP = '#2a9d8f', DOWN = '#e63946', FLAT = '#9a9aa0';

  Toolbox.init({
    storageKey: 'toolbox-slope-v1',
    filename: 'slope-chart',
    sample: SAMPLE,
    slide: {
      title: "Digital adoption jumped 19 points while on-time delivery slipped",
      subtitle: "Key measures, FY25 vs FY26 (%)",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Item', placeholder: 'e.g. NPS' },
      { label: 'Before', placeholder: '0', cls: 'opt num', editable: true },
      { label: 'After', placeholder: '0', cls: 'opt num', editable: true },
    ],
    options: ['palette', 'color-mode', 'unit', 'show-change'],
    generate,
  });

  function generate(tb) {
    const heads = tb.headers();
    const errs = [];
    const items = [];
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [name, a, b] = r.values;
      if (!name) return tb.invalid(r, 0, 'Item name is required', errs);
      const before = num(a), after = num(b);
      if (!isFinite(before)) return tb.invalid(r, 1, 'Before must be a number', errs);
      if (!isFinite(after)) return tb.invalid(r, 2, 'After must be a number', errs);
      items.push({ r, name, before, after, d: after - before });
    });
    if (tb.errors(errs)) return;
    if (!items.length) { tb.setStatus('Add at least one item.', true); tb.drawEmpty(); return; }

    const unit = document.getElementById('unit').value;
    const f = (v) => withUnit(v, unit, (x) => fmt(Math.round(x * 100) / 100));
    const byPal = document.getElementById('color-mode').value === 'palette';
    const pal = colors(tb.palette(), items.length);
    items.forEach((d, i) => { d.col = byPal ? pal[i] : d.d > 0 ? UP : d.d < 0 ? DOWN : FLAT; tb.swatch(d.r.tr, d.col); });
    const showChange = document.getElementById('show-change').checked;

    const ext = d3.extent(items.flatMap((d) => [d.before, d.after]));
    const pad = (ext[1] - ext[0]) * 0.05 || 1;
    const y = d3.scaleLinear().domain([ext[0] - pad, ext[1] + pad]).range([H - M.bottom, M.top]);

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    [XL, XR].forEach((x, i) => {
      svg.append('line').attr('x1', x).attr('x2', x).attr('y1', M.top - 20).attr('y2', H - M.bottom + 10)
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.2).attr('stroke-width', 2);
      svg.append('text').attr('x', x).attr('y', M.top - 38).attr('text-anchor', 'middle').attr('font-size', 20)
        .attr('font-weight', 850).attr('fill', '#1d1d1f').text(heads[i + 1]);
    });

    const g = svg.append('g');
    const groups = items.map((d) => {
      const gg = g.append('g').style('transition', 'opacity .15s').style('cursor', 'default');
      gg.append('line').attr('x1', XL).attr('x2', XR).attr('y1', y(d.before)).attr('y2', y(d.after))
        .attr('stroke', d.col).attr('stroke-width', 4).attr('stroke-linecap', 'round');
      gg.append('circle').attr('cx', XL).attr('cy', y(d.before)).attr('r', 7).attr('fill', d.col).attr('stroke', '#fff').attr('stroke-width', 2.5);
      gg.append('circle').attr('cx', XR).attr('cy', y(d.after)).attr('r', 7).attr('fill', d.col).attr('stroke', '#fff').attr('stroke-width', 2.5);
      gg.on('mouseenter', () => groups.forEach((o) => o.style('opacity', o === gg ? 1 : 0.15)))
        .on('mousemove', (e) => tb.tip(e, `<div><b>${esc(d.name)}</b></div>` +
          `<div class="row"><span>${esc(heads[1])}</span><span>${f(d.before)}</span></div>` +
          `<div class="row"><span>${esc(heads[2])}</span><span>${f(d.after)}</span></div>` +
          `<div class="row"><span>Change</span><span>${d.d >= 0 ? '+' : ''}${f(d.d)}${d.before ? ' (' + d3.format('+.1%')(d.d / Math.abs(d.before)) + ')' : ''}</span></div>`))
        .on('mouseleave', () => { groups.forEach((o) => o.style('opacity', 1)); tb.hideTip(); });
      return gg;
    });

    // labels with collision avoidance
    const ly = spread(items.map((d) => y(d.before)), 22, M.top - 6, H - M.bottom + 6);
    const ry = spread(items.map((d) => y(d.after)), 22, M.top - 6, H - M.bottom + 6);
    items.forEach((d, i) => {
      const lt = svg.append('text').attr('x', XL - 16).attr('y', ly[i]).attr('text-anchor', 'end').attr('dominant-baseline', 'central')
        .attr('font-size', 14).attr('fill', '#1d1d1f');
      lt.append('tspan').attr('font-weight', 600).text(trunc(d.name, 26) + '  ');
      lt.append('tspan').attr('font-weight', 800).attr('fill', ink(d.col, 0.4)).text(f(d.before));
      const rt = svg.append('text').attr('x', XR + 16).attr('y', ry[i]).attr('dominant-baseline', 'central').attr('font-size', 14);
      rt.append('tspan').attr('font-weight', 800).attr('fill', ink(d.col, 0.4)).text(f(d.after));
      if (showChange) {
        rt.append('tspan').attr('font-weight', 700).attr('font-size', 12.5)
          .attr('fill', d.d > 0 ? UP : d.d < 0 ? DOWN : FLAT).text(`  ${d.d > 0 ? '▲' : d.d < 0 ? '▼' : '▶'} ${f(Math.abs(d.d))}`);
      }
      rt.append('tspan').attr('font-weight', 500).attr('fill', '#6b6b72').text('  ' + trunc(d.name, 22));
    });

    tb.setSvg(svg.node());
    const up = items.filter((d) => d.d > 0).length, down = items.filter((d) => d.d < 0).length;
    tb.setStatus(`${items.length} items · ${up} up · ${down} down · ${items.length - up - down} unchanged`);
  }
  function trunc(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }
})();
