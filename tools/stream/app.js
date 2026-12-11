/* Streamgraph: flowing stacked areas over time. */
(function () {
  'use strict';
  const { colors, esc, num, withUnit, short, textColorFor } = Toolbox;

  const SAMPLE = (() => {
    const s = {
      'Core platform': [30, 32, 33, 34, 34, 33, 31, 30, 29, 28, 27, 26],
      'Mobile': [8, 10, 13, 16, 20, 24, 27, 30, 32, 34, 35, 36],
      'AI features': [0, 1, 2, 4, 7, 11, 16, 21, 27, 33, 38, 44],
      'Integrations': [10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19],
      'Legacy support': [22, 21, 19, 17, 15, 13, 11, 9, 7, 6, 5, 4],
      'Security': [6, 6, 7, 8, 10, 12, 13, 13, 14, 14, 15, 15],
    };
    const periods = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const rows = [];
    periods.forEach((p, i) => Object.entries(s).forEach(([k, v]) => rows.push([p, k, v[i]])));
    return { rows };
  })();

  const W = 1000, H = 620;
  const M = { top: 30, right: 30, bottom: 80, left: 30 };

  Toolbox.init({
    storageKey: 'toolbox-stream-v1',
    filename: 'streamgraph',
    sample: SAMPLE,
    slide: {
      title: "AI features grew from nothing to the largest area of effort",
      subtitle: "Engineering effort by area (FTE), January – December",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Period', placeholder: 'e.g. Jan', cls: 'narrow' },
      { label: 'Series', placeholder: 'e.g. Mobile' },
      { label: 'Value', placeholder: '0', cls: 'num' },
    ],
    options: ['palette', 'offset', 'unit', 'show-labels'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const periods = [], series = [];
    const val = new Map();
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [p, s, v] = r.values;
      if (!p) return tb.invalid(r, 0, 'Period is required', errs);
      if (!s) return tb.invalid(r, 1, 'Series is required', errs);
      const value = num(v);
      if (!(value >= 0)) return tb.invalid(r, 2, 'Value must be 0 or more', errs);
      if (!periods.includes(p)) periods.push(p);
      if (!series.includes(s)) series.push(s);
      val.set(p + '\u0000' + s, (val.get(p + '\u0000' + s) || 0) + value);
    });
    if (tb.errors(errs)) return;
    if (periods.length < 2) { tb.setStatus('Add at least two periods.', true); tb.drawEmpty(); return; }

    const unit = document.getElementById('unit').value;
    const f = (v) => withUnit(v, unit, short);
    const pal = colors(tb.palette(), series.length);
    const colorOf = new Map(series.map((s, i) => [s, pal[i]]));
    tb.rows().forEach((r) => tb.swatch(r.tr, colorOf.get(r.values[1])));

    const table = periods.map((p) => Object.fromEntries(series.map((s) => [s, val.get(p + '\u0000' + s) || 0])));
    const offKey = document.getElementById('offset').value;
    const stack = d3.stack().keys(series)
      .order(offKey === 'wiggle' ? d3.stackOrderInsideOut : d3.stackOrderNone)
      .offset(offKey === 'wiggle' ? d3.stackOffsetWiggle : offKey === 'expand' ? d3.stackOffsetExpand : d3.stackOffsetNone);
    const layers = stack(table);

    const x = d3.scalePoint().domain(periods).range([M.left + 10, W - M.right - 10]);
    const y = d3.scaleLinear()
      .domain([d3.min(layers, (l) => d3.min(l, (d) => d[0])), d3.max(layers, (l) => d3.max(l, (d) => d[1]))])
      .range([H - M.bottom, M.top]);
    if (offKey !== 'wiggle') y.nice();
    const area = d3.area().x((d, i) => x(periods[i])).y0((d) => y(d[0])).y1((d) => y(d[1]))
      .curve(offKey === 'wiggle' ? d3.curveBasis : d3.curveMonotoneX);

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    periods.forEach((p) => {
      svg.append('line').attr('x1', x(p)).attr('x2', x(p)).attr('y1', M.top).attr('y2', H - M.bottom + 6)
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.06);
    });
    const step = Math.ceil(periods.length / 14);
    periods.forEach((p, i) => {
      if (i % step) return;
      svg.append('text').attr('x', x(p)).attr('y', H - M.bottom + 26).attr('text-anchor', 'middle')
        .attr('font-size', 13).attr('fill', '#4b4b52').text(p);
    });
    const guide = svg.append('line').attr('y1', M.top).attr('y2', H - M.bottom).attr('stroke', '#1d1d1f')
      .attr('stroke-opacity', 0).attr('stroke-width', 1.5).style('pointer-events', 'none');

    const paths = svg.append('g').selectAll('path').data(layers).join('path')
      .attr('d', area).attr('fill', (l) => colorOf.get(l.key)).attr('stroke', '#fff').attr('stroke-width', 1)
      .style('transition', 'opacity .15s')
      .on('mouseenter', (e, l) => paths.style('opacity', (o) => (o === l ? 1 : 0.35)))
      .on('mousemove', (e, l) => {
        const [mx] = d3.pointer(e, svg.node());
        const i = d3.minIndex(periods, (p) => Math.abs(x(p) - mx));
        guide.attr('x1', x(periods[i])).attr('x2', x(periods[i])).attr('stroke-opacity', 0.35);
        const v = table[i][l.key], tot = d3.sum(series, (s) => table[i][s]);
        tb.tip(e, `<div class="path">${esc(periods[i])}</div><div><b>${esc(l.key)}</b></div><div class="val">${f(v)} · ${d3.format('.0%')(tot ? v / tot : 0)}</div>`);
      })
      .on('mouseleave', () => { paths.style('opacity', 1); guide.attr('stroke-opacity', 0); tb.hideTip(); });

    // labels at each stream's thickest point
    if (document.getElementById('show-labels').checked) {
      layers.forEach((l) => {
        let best = -1, bi = 0;
        l.forEach((d, i) => { const t = y(d[0]) - y(d[1]); if (t > best && i > 0 && i < l.length - 1) { best = t; bi = i; } });
        if (best < 18) return;
        const d = l[bi];
        const fs = Math.max(11, Math.min(18, best * 0.4));
        if (l.key.length * fs * 0.56 > (x.step() * 2.2)) return;
        svg.append('text').attr('x', x(periods[bi])).attr('y', (y(d[0]) + y(d[1])) / 2)
          .attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
          .attr('font-size', fs).attr('font-weight', 800).attr('fill', textColorFor(colorOf.get(l.key)))
          .style('pointer-events', 'none').text(l.key);
      });
    }

    // legend
    const lg = svg.append('g').attr('transform', `translate(${M.left + 10},${H - 22})`).attr('font-size', 13.5);
    let lx = 0;
    series.forEach((s) => {
      lg.append('rect').attr('x', lx).attr('y', -7).attr('width', 14).attr('height', 14).attr('rx', 3).attr('fill', colorOf.get(s));
      lg.append('text').attr('x', lx + 20).attr('dominant-baseline', 'central').attr('fill', '#1d1d1f').text(s);
      lx += 20 + s.length * 8 + 22;
    });

    tb.setSvg(svg.node());
    const first = table[0], last = table[table.length - 1];
    const growth = series.map((s) => ({ s, d: last[s] - first[s] })).sort((a, b) => b.d - a.d);
    tb.setStatus(`${series.length} series · ${periods.length} periods · fastest growing: ${growth[0].s} (+${f(growth[0].d)})`);
  }
})();
