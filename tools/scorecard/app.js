/* KPI Scorecard: tiles with the latest value, change, sparkline and RAG status against target. */
(function () {
  'use strict';
  const { esc, num, withUnit } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Monthly active users', 'k', 250, 'up', '182, 188, 195, 201, 214, 222, 231, 240, 246, 258'],
      ['Net revenue retention', '%', 110, 'up', '104, 105, 105, 106, 107, 106, 108, 108, 109, 108'],
      ['Customer satisfaction', '', 8.5, 'up', '7.9, 8.0, 7.8, 8.1, 8.2, 8.0, 8.3, 8.1, 8.2, 8.0'],
      ['Cost to serve', '$', 42, 'down', '51, 50, 49, 49, 47, 46, 46, 44, 43, 41'],
      ['Time to market', 'days', 30, 'down', '48, 46, 47, 44, 41, 40, 38, 37, 36, 35'],
      ['Critical incidents', '', 2, 'down', '3, 4, 2, 5, 3, 4, 6, 5, 6, 7'],
    ],
  };

  const W = 1000;
  const GREEN = '#2a9d8f', AMBER = '#f4a261', RED = '#e63946';

  Toolbox.init({
    storageKey: 'toolbox-scorecard-v1',
    filename: 'kpi-scorecard',
    sample: SAMPLE,
    slide: {
      title: "Growth KPIs are on track, but delivery speed and incidents need attention",
      subtitle: "Monthly KPI scorecard, last 10 months",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'KPI', placeholder: 'e.g. Active users' },
      { label: 'Unit', placeholder: '–', cls: 'narrow' },
      { label: 'Target', placeholder: '–', cls: 'narrow num' },
      { label: 'Better', placeholder: 'up / down', cls: 'narrow' },
      { label: 'Values (oldest → newest)', placeholder: '10, 12, 15, 14', cls: 'wide' },
    ],
    options: ['tolerance', 'columns', 'show-target'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const kpis = [];
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [name, unit, tg, better, vals] = r.values;
      if (!name) return tb.invalid(r, 0, 'KPI name is required', errs);
      const values = vals.split(/[,;\t]|\s{2,}/).map((s) => s.trim()).filter(Boolean).map(num);
      if (!values.length || values.some((v) => !isFinite(v))) return tb.invalid(r, 4, 'Values must be numbers separated by commas', errs);
      const target = tg === '' ? null : num(tg);
      if (tg !== '' && !isFinite(target)) return tb.invalid(r, 2, 'Target must be a number', errs);
      const b = (better || 'up').toLowerCase();
      if (!/^(up|down|higher|lower|high|low)$/.test(b)) return tb.invalid(r, 3, 'Better must be up or down', errs);
      kpis.push({ r, name, unit, target, up: /^(up|high)/.test(b), values });
    });
    if (tb.errors(errs)) return;
    if (!kpis.length) { tb.setStatus('Add at least one KPI.', true); tb.drawEmpty(); return; }

    const tol = +document.getElementById('tolerance').value / 100;
    const cols = Math.min(+document.getElementById('columns').value, kpis.length);
    const showTarget = document.getElementById('show-target').checked;

    kpis.forEach((k) => {
      k.last = k.values[k.values.length - 1];
      k.prev = k.values.length > 1 ? k.values[k.values.length - 2] : null;
      if (k.target == null) k.status = null;
      else {
        const good = k.up ? k.last >= k.target : k.last <= k.target;
        const gap = Math.abs(k.last - k.target) / Math.max(Math.abs(k.target), 1e-9);
        k.status = good ? 'green' : gap <= tol ? 'amber' : 'red';
      }
      k.color = { green: GREEN, amber: AMBER, red: RED }[k.status] || '#5b4bff';
      tb.swatch(k.r.tr, k.color);
    });

    const gap = 18, pad = 20;
    const tw = (W - pad * 2 - gap * (cols - 1)) / cols;
    const th = 200;
    const rows = Math.ceil(kpis.length / cols);
    const H = pad * 2 + rows * th + (rows - 1) * gap + 34;

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#f6f5f2');
    const defs = svg.append('defs');
    defs.append('filter').attr('id', 'tile-shadow').attr('x', '-10%').attr('y', '-10%').attr('width', '120%').attr('height', '130%')
      .append('feDropShadow').attr('dx', 0).attr('dy', 3).attr('stdDeviation', 5).attr('flood-opacity', 0.08);

    const big = tw < 260 ? 30 : 40;
    kpis.forEach((k, i) => {
      const x0 = pad + (i % cols) * (tw + gap), y0 = pad + Math.floor(i / cols) * (th + gap);
      const g = svg.append('g').attr('transform', `translate(${x0},${y0})`)
        .on('mousemove', (e) => tb.tip(e, tipHtml(k)))
        .on('mouseleave', tb.hideTip);
      g.append('rect').attr('width', tw).attr('height', th).attr('rx', 14).attr('fill', '#fff').attr('filter', 'url(#tile-shadow)');
      g.append('rect').attr('width', 6).attr('height', th - 28).attr('y', 14).attr('rx', 3).attr('fill', k.color);
      g.append('text').attr('x', 22).attr('y', 30).attr('font-size', 14.5).attr('font-weight', 700).attr('fill', '#4b4b52')
        .text(trunc(k.name, Math.floor(tw / 8.6) - (k.status ? 8 : 0)));
      if (k.status) {
        const label = { green: 'ON TRACK', amber: 'AT RISK', red: 'OFF TRACK' }[k.status];
        const pw = label.length * 7.4 + 18;
        g.append('rect').attr('x', tw - pw - 14).attr('y', 16).attr('width', pw).attr('height', 22).attr('rx', 11)
          .attr('fill', k.color).attr('fill-opacity', 0.15);
        g.append('text').attr('x', tw - pw / 2 - 14).attr('y', 27).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
          .attr('font-size', 11).attr('font-weight', 800).attr('letter-spacing', 0.6).attr('fill', k.color).text(label);
      }
      const valStr = withUnit(k.last, k.unit, fmtVal);
      g.append('text').attr('x', 22).attr('y', 82).attr('font-size', big).attr('font-weight', 800)
        .attr('letter-spacing', -0.5).attr('fill', '#1d1d1f').text(valStr);
      // change vs previous
      if (k.prev != null) {
        const d = k.last - k.prev;
        const good = d === 0 ? null : (d > 0) === k.up;
        const pct = k.prev ? d / Math.abs(k.prev) : 0;
        const col = good == null ? '#9a9aa0' : good ? GREEN : RED;
        g.append('text').attr('x', 22).attr('y', 108).attr('font-size', 13).attr('font-weight', 700).attr('fill', col)
          .text(`${d > 0 ? '▲' : d < 0 ? '▼' : '▶'} ${d3.format('+.1%')(pct)}`)
          .append('tspan').attr('font-weight', 500).attr('fill', '#9a9aa0').text('  vs last');
      }
      if (k.target != null) {
        g.append('text').attr('x', tw - 16).attr('y', 108).attr('text-anchor', 'end').attr('font-size', 12.5)
          .attr('fill', '#6b6b72').text(`Target ${withUnit(k.target, k.unit, fmtVal)}`);
      }
      // sparkline
      const sx = d3.scaleLinear().domain([0, Math.max(1, k.values.length - 1)]).range([22, tw - 18]);
      const ext = d3.extent(showTarget && k.target != null ? [...k.values, k.target] : k.values);
      const span = ext[1] - ext[0] || Math.abs(ext[0]) || 1;
      const sy = d3.scaleLinear().domain([ext[0] - span * 0.12, ext[1] + span * 0.12]).range([th - 16, 126]);
      const id = 'sg' + i;
      const grad = defs.append('linearGradient').attr('id', id).attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
      grad.append('stop').attr('offset', '0%').attr('stop-color', k.color).attr('stop-opacity', 0.28);
      grad.append('stop').attr('offset', '100%').attr('stop-color', k.color).attr('stop-opacity', 0);
      const pts = k.values.map((v, j) => [sx(j), sy(v)]);
      g.append('path').attr('d', d3.area().x((p) => p[0]).y0(th - 16).y1((p) => p[1]).curve(d3.curveMonotoneX)(pts))
        .attr('fill', `url(#${id})`);
      if (showTarget && k.target != null) {
        g.append('line').attr('x1', 22).attr('x2', tw - 18).attr('y1', sy(k.target)).attr('y2', sy(k.target))
          .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.35).attr('stroke-dasharray', '4 4');
      }
      g.append('path').attr('d', d3.line().curve(d3.curveMonotoneX)(pts)).attr('fill', 'none')
        .attr('stroke', k.color).attr('stroke-width', 2.5).attr('stroke-linecap', 'round');
      const lp = pts[pts.length - 1];
      g.append('circle').attr('cx', lp[0]).attr('cy', lp[1]).attr('r', 4.5).attr('fill', k.color).attr('stroke', '#fff').attr('stroke-width', 2);
    });

    // footer summary
    const counts = { green: 0, amber: 0, red: 0 };
    kpis.forEach((k) => { if (k.status) counts[k.status]++; });
    const fy = H - 24;
    let fx = pad;
    [['On track', counts.green, GREEN], ['At risk', counts.amber, AMBER], ['Off track', counts.red, RED]].forEach(([n, c, col]) => {
      svg.append('circle').attr('cx', fx + 6).attr('cy', fy).attr('r', 6).attr('fill', col);
      svg.append('text').attr('x', fx + 18).attr('y', fy).attr('dominant-baseline', 'central').attr('font-size', 13.5)
        .attr('fill', '#1d1d1f').text(`${c} ${n.toLowerCase()}`);
      fx += 130;
    });

    tb.setSvg(svg.node());
    tb.setStatus(`${kpis.length} KPIs · ${counts.green} on track · ${counts.amber} at risk · ${counts.red} off track`);
  }

  function fmtVal(v) {
    if (Math.abs(v) >= 1e6) return d3.format('.3~s')(v).replace('G', 'B');
    return d3.format(',.4~r')(Math.round(v * 100) / 100);
  }
  function tipHtml(k) {
    return `<div><b>${esc(k.name)}</b></div>` +
      `<div class="row"><span>Latest</span><span>${withUnit(k.last, k.unit, fmtVal)}</span></div>` +
      (k.target != null ? `<div class="row"><span>Target</span><span>${withUnit(k.target, k.unit, fmtVal)} (${k.up ? 'or higher' : 'or lower'})</span></div>` : '') +
      `<div class="row"><span>Range</span><span>${withUnit(d3.min(k.values), k.unit, fmtVal)} – ${withUnit(d3.max(k.values), k.unit, fmtVal)}</span></div>` +
      `<div class="row"><span>Periods</span><span>${k.values.length}</span></div>`;
  }
  function trunc(s, n) { return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
})();
