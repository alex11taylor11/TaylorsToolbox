/* OKR Progress Rings: one set of concentric rings per objective, one ring per key result. */
(function () {
  'use strict';
  const { colors, esc, num, ink } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Delight customers', 'NPS to 45', 72], ['Delight customers', 'Support wait < 2 min', 55], ['Delight customers', 'Churn below 3%', 80],
      ['Grow revenue', 'ARR to $40m', 64], ['Grow revenue', '3 new markets', 33], ['Grow revenue', 'Upsell rate 15%', 58],
      ['Ship faster', 'Lead time < 5 days', 85], ['Ship faster', 'Deploy daily', 92], ['Ship faster', 'Zero P1 escapes', 40],
      ['Build a great team', 'Engagement 80%', 70], ['Build a great team', 'Hire 12 engineers', 50],
    ],
  };

  const W = 1000;

  Toolbox.init({
    storageKey: 'toolbox-okr-v1',
    filename: 'okr-rings',
    sample: SAMPLE,
    slide: {
      title: "Two key results need urgent attention: new markets and P1 escapes",
      subtitle: "OKR progress at week 8 of 13 (expected progress 60%)",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Objective', placeholder: 'e.g. Grow revenue' },
      { label: 'Key result', placeholder: 'e.g. ARR to $40m' },
      { label: 'Progress %', placeholder: '0–100', cls: 'narrow num' },
    ],
    options: ['palette', 'expected', 'show-expected'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const objs = new Map();
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [o, kr, p] = r.values;
      if (!o) return tb.invalid(r, 0, 'Objective is required', errs);
      if (!kr) return tb.invalid(r, 1, 'Key result is required', errs);
      const pct = num(p);
      if (!(pct >= 0)) return tb.invalid(r, 2, 'Progress must be a number (0–100, can exceed 100)', errs);
      if (!objs.has(o)) objs.set(o, []);
      objs.get(o).push({ r, kr, pct });
    });
    if (tb.errors(errs)) return;
    if (!objs.size) { tb.setStatus('Add at least one key result.', true); tb.drawEmpty(); return; }

    const expected = Math.max(0, Math.min(100, num(document.getElementById('expected').value) || 0));
    const showExp = document.getElementById('show-expected').checked && expected > 0;
    const list = [...objs.entries()].map(([name, krs]) => ({ name, krs, avg: d3.mean(krs, (k) => Math.min(k.pct, 100)) }));
    const maxKr = d3.max(list, (o) => o.krs.length);
    const pal = colors(tb.palette(), maxKr);

    const cols = list.length <= 2 ? list.length : list.length === 4 ? 2 : 3;
    const cw = W / cols;
    const R = Math.min(cw * 0.36, 150);
    const ringW = Math.max(9, Math.min(22, (R * 0.62) / maxKr - 4));
    const listH = maxKr * 24 + 10;
    const ch = R * 2 + 90 + listH;
    const rowsN = Math.ceil(list.length / cols);
    const H = rowsN * ch + 60;

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');

    list.forEach((o, i) => {
      const cx = (i % cols) * cw + cw / 2;
      const top = Math.floor(i / cols) * ch + 20;
      const cy = top + 56 + R;
      o.krs.forEach((k) => tb.swatch(k.r.tr, pal[o.krs.indexOf(k)]));

      const statusCol = o.avg >= expected ? '#2a9d8f' : o.avg >= expected * 0.8 ? '#f4a261' : '#e63946';
      svg.append('text').attr('x', cx).attr('y', top + 18).attr('text-anchor', 'middle').attr('font-size', 17)
        .attr('font-weight', 800).attr('fill', '#1d1d1f').text(trunc(o.name, Math.floor(cw / 9.5)));
      if (expected > 0) {
        svg.append('text').attr('x', cx).attr('y', top + 40).attr('text-anchor', 'middle').attr('font-size', 12)
          .attr('font-weight', 750).attr('letter-spacing', 0.6).attr('fill', statusCol)
          .text(o.avg >= expected ? 'ON TRACK' : o.avg >= expected * 0.8 ? 'AT RISK' : 'BEHIND');
      }

      o.krs.forEach((k, j) => {
        const r1 = R - j * (ringW + 5), r0 = r1 - ringW;
        if (r0 < 10) return;
        const col = pal[j];
        const g = svg.append('g').attr('transform', `translate(${cx},${cy})`).attr('class', 'mark-hover')
          .on('mousemove', (e) => tb.tip(e, `<div class="path">${esc(o.name)}</div><div><b>${esc(k.kr)}</b></div><div class="val">${Math.round(k.pct)}%</div>` +
            (expected ? `<div class="path">${k.pct >= expected ? 'At or ahead of' : 'Behind'} expected ${expected}%</div>` : '')))
          .on('mouseleave', tb.hideTip);
        g.append('path').attr('d', d3.arc()({ innerRadius: r0, outerRadius: r1, startAngle: 0, endAngle: 2 * Math.PI }))
          .attr('fill', col).attr('fill-opacity', 0.14);
        const p = Math.min(k.pct, 100) / 100;
        if (p > 0) {
          g.append('path').attr('d', d3.arc().cornerRadius(ringW / 2)({ innerRadius: r0, outerRadius: r1, startAngle: 0, endAngle: p * 2 * Math.PI }))
            .attr('fill', col);
        }
        if (k.pct > 100) {
          g.append('path').attr('d', d3.arc().cornerRadius(ringW / 2)({ innerRadius: r0, outerRadius: r1, startAngle: 0, endAngle: Math.min(k.pct - 100, 100) / 100 * 2 * Math.PI }))
            .attr('fill', ink(col, 0.3)).attr('fill-opacity', 0.6);
        }
      });
      if (showExp) {
        const a = (expected / 100) * 2 * Math.PI - Math.PI / 2;
        const rIn = R - o.krs.length * (ringW + 5) + 2, rOut = R + 8;
        svg.append('line').attr('x1', cx + rIn * Math.cos(a)).attr('y1', cy + rIn * Math.sin(a))
          .attr('x2', cx + rOut * Math.cos(a)).attr('y2', cy + rOut * Math.sin(a))
          .attr('stroke', '#1d1d1f').attr('stroke-width', 2).attr('stroke-dasharray', '3 3').attr('stroke-opacity', 0.6);
      }
      // centre
      const inner = R - o.krs.length * (ringW + 5);
      svg.append('text').attr('x', cx).attr('y', cy - 2).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
        .attr('font-size', Math.max(16, Math.min(34, inner * 0.55))).attr('font-weight', 900).attr('fill', '#1d1d1f')
        .text(Math.round(o.avg) + '%');
      if (inner > 40) {
        svg.append('text').attr('x', cx).attr('y', cy + Math.min(26, inner * 0.42)).attr('text-anchor', 'middle').attr('font-size', 11)
          .attr('fill', '#6b6b72').text('average');
      }
      // KR list
      const ly = cy + R + 30;
      o.krs.forEach((k, j) => {
        const yy = ly + j * 24;
        const lx = cx - Math.min(cw / 2 - 20, 140);
        svg.append('circle').attr('cx', lx + 6).attr('cy', yy).attr('r', 6).attr('fill', pal[j]);
        svg.append('text').attr('x', lx + 20).attr('y', yy).attr('dominant-baseline', 'central').attr('font-size', 13.5)
          .attr('fill', '#1d1d1f').text(trunc(k.kr, Math.floor((Math.min(cw - 40, 280) - 70) / 7.4)));
        svg.append('text').attr('x', cx + Math.min(cw / 2 - 20, 140)).attr('y', yy).attr('text-anchor', 'end')
          .attr('dominant-baseline', 'central').attr('font-size', 13.5).attr('font-weight', 800)
          .attr('fill', expected && k.pct < expected * 0.8 ? '#e63946' : '#1d1d1f').text(Math.round(k.pct) + '%');
      });
    });

    if (showExp) {
      svg.append('text').attr('x', W / 2).attr('y', H - 18).attr('text-anchor', 'middle').attr('font-size', 13).attr('fill', '#6b6b72')
        .text(`Dashed marker = where you should be now (${expected}%)`);
    }

    tb.setSvg(svg.node());
    const krs = list.flatMap((o) => o.krs);
    const behind = expected ? krs.filter((k) => k.pct < expected).length : 0;
    tb.setStatus(`${list.length} objectives · ${krs.length} key results · average ${Math.round(d3.mean(krs, (k) => Math.min(k.pct, 100)))}%` +
      (expected ? ` · ${behind} behind expected` : ''));
  }
  function trunc(s, n) { return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
})();
