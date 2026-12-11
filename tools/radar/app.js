/* Comparison Radar: up to four options scored across any number of criteria. */
(function () {
  'use strict';
  const { colors, fmt, esc, num } = Toolbox;

  const SAMPLE = {
    headers: ['Criterion', 'Vendor A', 'Vendor B', 'Build in-house', 'Option D'],
    rows: [
      ['Cost', 7, 5, 3, ''],
      ['Ease of use', 8, 6, 5, ''],
      ['Security', 6, 9, 8, ''],
      ['Integration', 5, 8, 9, ''],
      ['Support', 9, 6, 4, ''],
      ['Scalability', 6, 8, 7, ''],
      ['Time to value', 9, 6, 2, ''],
    ],
  };

  const W = 900, H = 860;
  const CX = W / 2, CY = 390, R = 280;

  Toolbox.init({
    storageKey: 'toolbox-radar-v1',
    filename: 'comparison-radar',
    sample: SAMPLE,
    slide: {
      title: "Vendor A leads overall, but Vendor B is stronger on security and integration",
      subtitle: "Option appraisal scored 1–10 by the evaluation panel",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Criterion', placeholder: 'e.g. Cost' },
      { label: 'Option A', placeholder: '–', cls: 'opt num', editable: true },
      { label: 'Option B', placeholder: '–', cls: 'opt num', editable: true },
      { label: 'Option C', placeholder: '–', cls: 'opt num', editable: true },
      { label: 'Option D', placeholder: '–', cls: 'opt num', editable: true },
    ],
    options: ['palette', 'scale-max', 'show-values', 'show-fill'],
    generate,
  });

  function generate(tb) {
    const heads = tb.headers();
    const errs = [];
    const crits = [];
    const rows = tb.rows().filter((r) => !r.empty);
    // which option columns hold any data at all
    const used = [1, 2, 3, 4].filter((c) => rows.some((r) => r.values[c] !== ''));
    rows.forEach((r) => {
      if (!r.values[0]) return tb.invalid(r, 0, 'Criterion name is required', errs);
      const vals = used.map((c) => {
        const v = r.values[c];
        if (v === '') return 0;
        const n = num(v);
        if (!(n >= 0)) { tb.invalid(r, c, 'Scores must be numbers 0 or above', errs); return 0; }
        return n;
      });
      crits.push({ name: r.values[0], vals, row: r });
    });
    if (tb.errors(errs)) return;
    if (crits.length < 3) { tb.setStatus('A radar needs at least 3 criteria (rows).', true); tb.drawEmpty(); return; }
    if (!used.length) { tb.setStatus('Add scores for at least one option.', true); tb.drawEmpty(); return; }

    const pal = colors(tb.palette(), used.length);
    const series = used.map((c, i) => ({
      name: heads[c], color: pal[i],
      values: crits.map((k) => k.vals[i]),
    }));
    crits.forEach((k) => tb.swatch(k.row.tr, null));

    const maxSel = document.getElementById('scale-max').value;
    const dataMax = d3.max(series, (s) => d3.max(s.values));
    const max = maxSel === 'auto' ? niceMax(dataMax) : Math.max(+maxSel, dataMax);
    const rs = d3.scaleLinear().domain([0, max]).range([0, R]);
    const n = crits.length;
    const ang = (i) => (i / n) * 2 * Math.PI - Math.PI / 2;
    const pt = (i, v) => [CX + rs(v) * Math.cos(ang(i)), CY + rs(v) * Math.sin(ang(i))];

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');

    // grid rings (polygons) with alternating tint
    const levels = 5;
    const grid = svg.append('g');
    for (let l = levels; l >= 1; l--) {
      const v = (max * l) / levels;
      grid.append('path').attr('d', 'M' + d3.range(n).map((i) => pt(i, v)).join('L') + 'Z')
        .attr('fill', l % 2 ? '#f6f5f2' : '#fff').attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.1);
    }
    d3.range(n).forEach((i) => {
      const [x, y] = pt(i, max);
      grid.append('line').attr('x1', CX).attr('y1', CY).attr('x2', x).attr('y2', y)
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.12);
    });
    for (let l = 1; l <= levels; l++) {
      const v = (max * l) / levels;
      grid.append('text').attr('x', CX + 5).attr('y', CY - rs(v) + 2).attr('dominant-baseline', 'hanging')
        .attr('font-size', 12).attr('fill', '#9a9aa0').text(fmt(Math.round(v * 100) / 100));
    }

    // criterion labels
    const lab = svg.append('g').attr('font-size', 17).attr('font-weight', 700).attr('fill', '#1d1d1f');
    crits.forEach((k, i) => {
      const a = ang(i);
      const [x, y] = [CX + (R + 26) * Math.cos(a), CY + (R + 26) * Math.sin(a)];
      const cos = Math.cos(a);
      lab.append('text').attr('x', x).attr('y', y)
        .attr('text-anchor', Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end')
        .attr('dominant-baseline', Math.sin(a) < -0.9 ? 'auto' : Math.sin(a) > 0.9 ? 'hanging' : 'central')
        .text(k.name);
    });

    // series shapes
    const showFill = document.getElementById('show-fill').checked;
    const showValues = document.getElementById('show-values').checked;
    const area = svg.append('g');
    const groups = series.map((s) => {
      const g = area.append('g').attr('class', 'series').style('transition', 'opacity .15s');
      const pts = s.values.map((v, i) => pt(i, v));
      g.append('path').attr('d', 'M' + pts.join('L') + 'Z')
        .attr('fill', s.color).attr('fill-opacity', showFill ? 0.16 : 0)
        .attr('stroke', s.color).attr('stroke-width', 3).attr('stroke-linejoin', 'round');
      pts.forEach((p, i) => {
        g.append('circle').attr('cx', p[0]).attr('cy', p[1]).attr('r', 5.5)
          .attr('fill', s.color).attr('stroke', '#fff').attr('stroke-width', 2)
          .on('mousemove', (e) => tb.tip(e, tipHtml(i)))
          .on('mouseleave', tb.hideTip);
        if (showValues) {
          g.append('text').attr('x', p[0]).attr('y', p[1] - 11).attr('text-anchor', 'middle')
            .attr('font-size', 12).attr('font-weight', 700).attr('fill', s.color)
            .attr('stroke', '#fff').attr('stroke-width', 3.5).attr('paint-order', 'stroke')
            .style('pointer-events', 'none').text(fmt(s.values[i]));
        }
      });
      return g;
    });

    function tipHtml(i) {
      return `<div><b>${esc(crits[i].name)}</b></div>` + series
        .map((s) => ({ s, v: s.values[i] })).sort((a, b) => b.v - a.v)
        .map(({ s, v }) => `<div class="row"><span><span style="color:${s.color}">●</span> ${esc(s.name)}</span><span>${fmt(v)}</span></div>`)
        .join('');
    }

    // legend with totals; hover to spotlight a series
    const totals = series.map((s) => d3.sum(s.values));
    const best = d3.max(totals);
    const lg = svg.append('g').attr('font-size', 16);
    const itemW = Math.min(230, (W - 80) / series.length);
    const lx0 = CX - (itemW * series.length) / 2;
    series.forEach((s, i) => {
      const g = lg.append('g').attr('transform', `translate(${lx0 + i * itemW},${H - 90})`).style('cursor', 'default')
        .on('mouseenter', () => groups.forEach((gg, j) => gg.style('opacity', j === i ? 1 : 0.12)))
        .on('mouseleave', () => groups.forEach((gg) => gg.style('opacity', 1)));
      g.append('rect').attr('x', 0).attr('y', 0).attr('width', itemW - 14).attr('height', 58).attr('rx', 10)
        .attr('fill', s.color).attr('fill-opacity', 0.1).attr('stroke', s.color).attr('stroke-opacity', 0.5);
      g.append('circle').attr('cx', 18).attr('cy', 20).attr('r', 7).attr('fill', s.color);
      g.append('text').attr('x', 32).attr('y', 20).attr('dominant-baseline', 'central').attr('font-weight', 700)
        .attr('fill', '#1d1d1f').text(truncate(s.name, Math.floor((itemW - 50) / 9.5)));
      g.append('text').attr('x', 18).attr('y', 42).attr('dominant-baseline', 'central').attr('font-size', 13.5)
        .attr('fill', '#6b6b72')
        .text(`Total ${fmt(totals[i])} · avg ${d3.format('.1f')(totals[i] / n)}${totals[i] === best && series.length > 1 ? '  ★' : ''}`);
    });

    tb.setSvg(svg.node());
    const leader = series[totals.indexOf(best)];
    tb.setStatus(`${n} criteria · ${series.length} options` + (series.length > 1 ? ` · highest total: ${leader.name}` : ''));
  }

  function niceMax(v) {
    for (const m of [5, 10, 20, 25, 50, 100]) if (v <= m) return m;
    return d3.nice(0, v, 5)[1];
  }
  function truncate(s, n) { return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
})();
