/* Conversion Funnel: a smooth tapering funnel with step and overall conversion. */
(function () {
  'use strict';
  const { colors, esc, num, withUnit, short, textColorFor } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Visited site', 120000], ['Started sign-up', 42000], ['Created account', 26500],
      ['Activated', 15800], ['Subscribed', 6100], ['Renewed', 4700],
    ],
  };

  const W = 1100, H = 600;
  const M = { top: 150, right: 30, bottom: 80, left: 30 };

  Toolbox.init({
    storageKey: 'toolbox-funnel-v1',
    filename: 'conversion-funnel',
    sample: SAMPLE,
    slide: {
      title: "Two-thirds of visitors leave before starting sign-up",
      subtitle: "Customer acquisition funnel, last 90 days",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Stage', placeholder: 'e.g. Signed up' },
      { label: 'Value', placeholder: '0', cls: 'num' },
    ],
    options: ['palette', 'style', 'color-mode', 'unit'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const st = [];
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [name, v] = r.values;
      if (!name) return tb.invalid(r, 0, 'Stage name is required', errs);
      const value = num(v);
      if (!(value >= 0)) return tb.invalid(r, 1, 'Value must be 0 or more', errs);
      st.push({ r, name, value });
    });
    if (tb.errors(errs)) return;
    if (st.length < 2 || !(st[0].value > 0)) { tb.setStatus('Add at least two stages, starting above 0.', true); tb.drawEmpty(); return; }

    const unit = document.getElementById('unit').value;
    const f = (v) => withUnit(v, unit, short);
    const n = st.length;
    const smooth = document.getElementById('style').value === 'smooth';
    const mode = document.getElementById('color-mode').value;
    const base = colors(tb.palette(), n);
    const cols = mode === 'stages' ? base
      : st.map((_, i) => d3.interpolateLab(base[0], base[1] || base[0])(n === 1 ? 0 : i / (n - 1)));
    st.forEach((d, i) => tb.swatch(d.r.tr, cols[i]));

    const sw = (W - M.left - M.right) / n;
    const cy = M.top + (H - M.top - M.bottom) / 2;
    const maxH = H - M.top - M.bottom;
    const max = d3.max(st, (d) => d.value);
    const h = (v) => Math.max(6, (v / max) * maxH);

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    const defs = svg.append('defs');

    st.forEach((d, i) => {
      const x0 = M.left + i * sw, x1 = x0 + sw;
      const h0 = h(d.value), h1 = smooth && i < n - 1 ? h(st[i + 1].value) : h0;
      const id = 'fg' + i;
      const gr = defs.append('linearGradient').attr('id', id).attr('x1', 0).attr('x2', 1);
      gr.append('stop').attr('offset', '0%').attr('stop-color', cols[i]);
      gr.append('stop').attr('offset', '100%').attr('stop-color', smooth && i < n - 1 ? cols[i + 1] : cols[i]);
      let path;
      if (smooth) {
        const mx = (x0 + x1) / 2;
        path = `M${x0},${cy - h0 / 2} C${mx},${cy - h0 / 2} ${mx},${cy - h1 / 2} ${x1},${cy - h1 / 2}` +
          ` L${x1},${cy + h1 / 2} C${mx},${cy + h1 / 2} ${mx},${cy + h0 / 2} ${x0},${cy + h0 / 2} Z`;
      } else {
        path = `M${x0 + 3},${cy - h0 / 2} H${x1 - 3} V${cy + h0 / 2} H${x0 + 3} Z`;
      }
      const g = svg.append('g').attr('class', 'mark-hover')
        .on('mousemove', (e) => tb.tip(e, `<div><b>${esc(d.name)}</b></div><div class="val">${f(d.value)}</div>` +
          (i ? `<div class="row"><span>From previous</span><span>${d3.format('.1%')(d.value / st[i - 1].value)}</span></div>` : '') +
          `<div class="row"><span>Of first stage</span><span>${d3.format('.1%')(d.value / st[0].value)}</span></div>` +
          (i ? `<div class="row"><span>Lost</span><span>${f(st[i - 1].value - d.value)}</span></div>` : '')))
        .on('mouseleave', tb.hideTip);
      g.append('path').attr('d', path).attr('fill', `url(#${id})`);
      // value inside
      const bigEnough = h0 > 44;
      g.append('text').attr('x', x0 + (smooth ? 14 : sw / 2)).attr('y', bigEnough ? cy : cy - h0 / 2 - 12)
        .attr('text-anchor', smooth ? 'start' : 'middle').attr('dominant-baseline', 'central')
        .attr('font-size', Math.min(26, sw / 6)).attr('font-weight', 850)
        .attr('fill', bigEnough ? textColorFor(cols[i]) : '#1d1d1f').style('pointer-events', 'none').text(f(d.value));

      // header: stage name + share of first
      svg.append('text').attr('x', x0 + 4).attr('y', M.top - 78).attr('font-size', 16.5).attr('font-weight', 750)
        .attr('fill', '#1d1d1f').text(trunc(d.name, Math.floor(sw / 9.4)));
      svg.append('text').attr('x', x0 + 4).attr('y', M.top - 54).attr('font-size', 14).attr('fill', '#6b6b72')
        .text(i ? `${d3.format('.1%')(d.value / st[0].value)} of start` : 'Start');
      if (i) {
        svg.append('line').attr('x1', x0).attr('x2', x0).attr('y1', M.top - 90).attr('y2', H - M.bottom + 30)
          .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.08);
        // conversion pill on the boundary
        const conv = d.value / st[i - 1].value;
        const py = H - M.bottom + 30;
        svg.append('rect').attr('x', x0 - 40).attr('y', py - 15).attr('width', 80).attr('height', 30).attr('rx', 15)
          .attr('fill', conv >= 0.5 ? '#2a9d8f' : conv >= 0.25 ? '#f4a261' : '#e63946');
        svg.append('text').attr('x', x0).attr('y', py).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
          .attr('font-size', 14.5).attr('font-weight', 800).attr('fill', '#fff').text('→ ' + d3.format('.0%')(conv));
      }
    });

    // worst step
    let worst = 1;
    for (let i = 2; i < n; i++) if (st[i].value / st[i - 1].value < st[worst].value / st[worst - 1].value) worst = i;
    svg.append('text').attr('x', W - M.right).attr('y', 30).attr('text-anchor', 'end').attr('font-size', 15).attr('fill', '#6b6b72')
      .text('Overall conversion ').append('tspan').attr('font-weight', 850).attr('font-size', 22).attr('fill', '#1d1d1f')
      .text(d3.format('.1%')(st[n - 1].value / st[0].value));

    tb.setSvg(svg.node());
    tb.setStatus(`${n} stages · overall ${d3.format('.1%')(st[n - 1].value / st[0].value)} · biggest drop: ${st[worst - 1].name} → ${st[worst].name} (${d3.format('.0%')(st[worst].value / st[worst - 1].value)} convert)`);
  }
  function trunc(s, n) { return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
})();
