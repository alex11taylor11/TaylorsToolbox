/* Calendar Heatmap: one square per day, coloured by value, one band per year. */
(function () {
  'use strict';
  const { esc, num, parseDate, fmt } = Toolbox;

  const SAMPLE = (() => {
    const rand = Toolbox.rng(7);
    const rows = [];
    const d = new Date(2026, 0, 1);
    while (d.getFullYear() === 2026) {
      const dow = d.getDay();
      const m = d.getMonth();
      let v = dow === 0 || dow === 6 ? rand() * 1.2 : 2 + rand() * 6;
      if (m === 11 && d.getDate() > 20) v *= 0.2;                 // holiday freeze
      if (m >= 8 && m <= 10) v *= 1.35;                            // busy launch quarter
      if (rand() < 0.04) v += 8;                                    // big release days
      rows.push([d3.timeFormat('%Y-%m-%d')(d), Math.round(v)]);
      d.setDate(d.getDate() + 1);
    }
    return { rows };
  })();

  const W = 1000;
  const CELL = 14.5, GAP = 2.5;
  const SCHEMES = {
    blues: d3.interpolateBlues, greens: d3.interpolateGreens, purples: d3.interpolatePurples,
    oranges: d3.interpolateOranges, heat: d3.interpolateYlOrRd, viridis: (t) => d3.interpolateViridis(1 - t),
  };

  Toolbox.init({
    storageKey: 'toolbox-calendar-v1',
    filename: 'calendar-heatmap',
    sample: SAMPLE,
    slide: {
      title: "Deployments peaked in the September–November launch window",
      subtitle: "Production deployments per day, 2026",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Date', placeholder: 'YYYY-MM-DD', cls: 'date' },
      { label: 'Value', placeholder: '0', cls: 'num' },
    ],
    options: ['scheme', 'week-start', 'unit'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const byDay = new Map();
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const dt = parseDate(r.values[0]);
      if (!dt) return tb.invalid(r, 0, 'Date not recognised', errs);
      const v = r.values[1] === '' ? 1 : num(r.values[1]);
      if (!isFinite(v)) return tb.invalid(r, 1, 'Value must be a number', errs);
      const k = +dt;
      byDay.set(k, (byDay.get(k) || 0) + v);
    });
    if (tb.errors(errs)) return;
    if (!byDay.size) { tb.setStatus('Add some dated rows.', true); tb.drawEmpty(); return; }

    const unit = document.getElementById('unit').value.trim();
    const b = tb.brand();
    const interp = b ? d3.interpolateLab('#f1f3f5', b.colors[0]) : SCHEMES[document.getElementById('scheme').value] || SCHEMES.greens;
    const mon = document.getElementById('week-start').value === '1';
    const week = mon ? d3.timeMonday : d3.timeSunday;
    const dayIdx = (d) => (mon ? (d.getDay() + 6) % 7 : d.getDay());
    const vals = [...byDay.values()];
    const max = d3.quantile(vals.slice().sort(d3.ascending), 0.98) || d3.max(vals) || 1;
    const color = (v) => (v <= 0 ? '#ebedf0' : interp(0.15 + 0.85 * Math.min(1, v / max)));

    const years = [...new Set([...byDay.keys()].map((k) => new Date(k).getFullYear()))].sort();
    const left = 60;
    const yearH = 7 * (CELL + GAP) + 64;
    const H = 30 + years.length * yearH + 70;

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');

    years.forEach((yr, yi) => {
      const y0 = 30 + yi * yearH;
      const start = new Date(yr, 0, 1), end = new Date(yr + 1, 0, 1);
      const days = d3.timeDays(start, end);
      const g = svg.append('g').attr('transform', `translate(${left},${y0 + 34})`);
      const yrTotal = d3.sum(days, (d) => byDay.get(+d) || 0);
      svg.append('text').attr('x', left).attr('y', y0 + 4).attr('font-size', 20).attr('font-weight', 800)
        .attr('fill', '#1d1d1f').text(yr)
        .append('tspan').attr('dx', 12).attr('font-size', 13.5).attr('font-weight', 500).attr('fill', '#6b6b72')
        .text(`${fmt(Math.round(yrTotal * 100) / 100)}${unit ? ' ' + unit : ''} in total`);
      const wx = (d) => week.count(week.floor(start), d) * (CELL + GAP);
      // day labels
      (mon ? ['Mon', '', 'Wed', '', 'Fri', '', ''] : ['', 'Mon', '', 'Wed', '', 'Fri', '']).forEach((t, i) => {
        if (t) g.append('text').attr('x', -8).attr('y', i * (CELL + GAP) + CELL / 2).attr('text-anchor', 'end')
          .attr('dominant-baseline', 'central').attr('font-size', 11).attr('fill', '#6b6b72').text(t);
      });
      // month labels and separators
      d3.timeMonths(start, end).forEach((m) => {
        g.append('text').attr('x', wx(m)).attr('y', -10).attr('font-size', 12).attr('font-weight', 600)
          .attr('fill', '#6b6b72').text(d3.timeFormat('%b')(m));
      });
      g.selectAll('rect').data(days).join('rect')
        .attr('x', (d) => wx(d)).attr('y', (d) => dayIdx(d) * (CELL + GAP))
        .attr('width', CELL).attr('height', CELL).attr('rx', 3.5)
        .attr('fill', (d) => (byDay.has(+d) ? color(byDay.get(+d)) : '#f3f2ef'))
        .attr('stroke', (d) => (byDay.has(+d) ? 'none' : '#e8e6e1')).attr('stroke-width', 0.6)
        .on('mousemove', (e, d) => tb.tip(e, `<div class="path">${d3.timeFormat('%A')(d)}</div><div><b>${d3.timeFormat('%-d %B %Y')(d)}</b></div>` +
          `<div class="val">${byDay.has(+d) ? fmt(Math.round(byDay.get(+d) * 100) / 100) + (unit ? ' ' + esc(unit) : '') : 'No data'}</div>`))
        .on('mouseleave', tb.hideTip);
    });

    // legend
    const ly = H - 40;
    const lg = svg.append('g').attr('transform', `translate(${left},${ly})`).attr('font-size', 12.5).attr('fill', '#6b6b72');
    lg.append('text').attr('y', CELL / 2).attr('dominant-baseline', 'central').text('Less');
    [0, 0.2, 0.45, 0.7, 1].forEach((t, i) => {
      lg.append('rect').attr('x', 38 + i * (CELL + 4)).attr('width', CELL).attr('height', CELL).attr('rx', 3.5)
        .attr('fill', color(t * max));
    });
    lg.append('text').attr('x', 38 + 5 * (CELL + 4) + 4).attr('y', CELL / 2).attr('dominant-baseline', 'central').text('More');

    // stats
    const keys = [...byDay.keys()].sort((a, b) => a - b);
    const busiest = keys.reduce((a, b) => (byDay.get(b) > byDay.get(a) ? b : a));
    let best = 0, cur = 0, prev = null;
    keys.forEach((k) => {
      if (byDay.get(k) > 0) { cur = prev != null && Math.round((k - prev) / 864e5) === 1 && byDay.get(prev) > 0 ? cur + 1 : 1; best = Math.max(best, cur); }
      else cur = 0;
      prev = k;
    });
    const active = keys.filter((k) => byDay.get(k) > 0).length;
    const stats = [
      ['Busiest day', `${d3.timeFormat('%-d %b %Y')(new Date(busiest))} · ${fmt(Math.round(byDay.get(busiest) * 100) / 100)}`],
      ['Active days', `${active} of ${keys.length}`],
      ['Longest streak', `${best} days`],
    ];
    const sg = svg.append('g').attr('transform', `translate(${W - 30},${ly})`).attr('text-anchor', 'end');
    let sx = 0;
    stats.reverse().forEach(([k, v]) => {
      const t = sg.append('text').attr('x', -sx).attr('y', CELL / 2).attr('dominant-baseline', 'central').attr('font-size', 13);
      t.append('tspan').attr('fill', '#6b6b72').text(k + ' ');
      t.append('tspan').attr('font-weight', 750).attr('fill', '#1d1d1f').text(v);
      sx += (k.length + v.length) * 7.2 + 28;
    });

    tb.setSvg(svg.node());
    tb.setStatus(`${keys.length} days · ${years.length} year${years.length > 1 ? 's' : ''} · total ${fmt(Math.round(d3.sum(vals) * 100) / 100)}${unit ? ' ' + unit : ''}`);
  }
})();
