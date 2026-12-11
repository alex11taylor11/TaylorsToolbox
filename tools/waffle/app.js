/* Waffle Chart: shares shown as 100 squares, dots or people. */
(function () {
  'use strict';
  const { colors, esc, num, fmt, ink } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Promoters', 46], ['Passives', 31], ['Detractors', 23],
    ],
  };

  const W = 1000;
  // simple person icon, 20 × 28 box
  const PERSON = 'M10,0a5.2,5.2 0 1,1 0,10.4a5.2,5.2 0 1,1 0,-10.4Z M3,12.6h14a3,3 0 0 1 3,3V24a1.6,1.6 0 0 1-1.6,1.6H16V28H4v-2.4H1.6A1.6,1.6 0 0 1 0,24V15.6a3,3 0 0 1 3-3Z';

  Toolbox.init({
    storageKey: 'toolbox-waffle-v1',
    filename: 'waffle-chart',
    sample: SAMPLE,
    slide: {
      title: "Nearly half of customers are promoters",
      subtitle: "Net Promoter Score survey responses, Q4",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Category', placeholder: 'e.g. Promoters' },
      { label: 'Value', placeholder: '0', cls: 'num' },
    ],
    options: ['palette', 'shape', 'layout'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const cats = [];
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [name, v] = r.values;
      if (!name) return tb.invalid(r, 0, 'Category is required', errs);
      const value = num(v);
      if (!(value >= 0)) return tb.invalid(r, 1, 'Value must be 0 or more', errs);
      cats.push({ r, name, value });
    });
    if (tb.errors(errs)) return;
    const total = d3.sum(cats, (d) => d.value);
    if (!cats.length || !(total > 0)) { tb.setStatus('Add categories with values above 0.', true); tb.drawEmpty(); return; }

    // largest-remainder rounding to exactly 100 cells
    cats.forEach((d) => { d.share = d.value / total; d.raw = d.share * 100; d.cells = Math.floor(d.raw); });
    let left = 100 - d3.sum(cats, (d) => d.cells);
    [...cats].sort((a, b) => (b.raw - b.cells) - (a.raw - a.cells)).forEach((d) => { if (left > 0) { d.cells++; left--; } });

    const pal = colors(tb.palette(), cats.length);
    cats.forEach((d, i) => { d.col = pal[i]; tb.swatch(d.r.tr, d.col); });
    const shape = document.getElementById('shape').value;
    const multiples = document.getElementById('layout').value === 'multiples' && cats.length > 1;

    let svg;
    if (!multiples) {
      const cell = 46, gap = shape === 'person' ? 6 : 6;
      const gw = 10 * cell + 9 * gap;
      const H = gw + 80;
      svg = tb.svg(W, H);
      svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
      const owner = [];
      cats.forEach((d) => { for (let k = 0; k < d.cells; k++) owner.push(d); });
      const g = svg.append('g').attr('transform', `translate(40,40)`);
      // fill column-wise from bottom-left so blocks read naturally
      owner.forEach((d, k) => {
        const col = Math.floor(k / 10), row = 9 - (k % 10);
        drawCell(g, col * (cell + gap), row * (cell + gap), cell, d.col, shape, 1)
          .on('mousemove', (e) => tb.tip(e, tip(d)))
          .on('mouseleave', tb.hideTip);
      });
      // legend on the right
      const lx = 40 + gw + 50;
      const lg = svg.append('g').attr('transform', `translate(${lx},${40})`);
      const rowH = Math.min(110, gw / cats.length);
      cats.forEach((d, i) => {
        const y0 = i * rowH;
        lg.append('text').attr('y', y0 + 40).attr('font-size', Math.min(54, rowH * 0.55)).attr('font-weight', 900)
          .attr('fill', d.col).text(d3.format('.0%')(d.share));
        lg.append('text').attr('y', y0 + 40 + Math.min(30, rowH * 0.3)).attr('font-size', 16).attr('font-weight', 700)
          .attr('fill', '#1d1d1f').text(d.name)
          .append('tspan').attr('font-weight', 500).attr('fill', '#6b6b72').text(`  ·  ${fmt(d.value)}`);
      });
    } else {
      const per = Math.min(4, cats.length);
      const cw = (W - 40) / per;
      const cell = Math.min(24, (cw - 60) / 10.5), gap = cell * 0.18;
      const gw = 10 * cell + 9 * gap;
      const rowsN = Math.ceil(cats.length / per);
      const blockH = gw + 110;
      const H = rowsN * blockH + 30;
      svg = tb.svg(W, H);
      svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
      cats.forEach((d, i) => {
        const x0 = 20 + (i % per) * cw + (cw - gw) / 2, y0 = 20 + Math.floor(i / per) * blockH;
        svg.append('text').attr('x', x0).attr('y', y0 + 30).attr('font-size', 34).attr('font-weight', 900).attr('fill', d.col).text(d3.format('.0%')(d.share));
        svg.append('text').attr('x', x0).attr('y', y0 + 54).attr('font-size', 14.5).attr('font-weight', 700).attr('fill', '#1d1d1f')
          .text(trunc(d.name, Math.floor(gw / 8)));
        const g = svg.append('g').attr('transform', `translate(${x0},${y0 + 72})`)
          .on('mousemove', (e) => tb.tip(e, tip(d))).on('mouseleave', tb.hideTip);
        for (let k = 0; k < 100; k++) {
          const col = Math.floor(k / 10), row = 9 - (k % 10);
          drawCell(g, col * (cell + gap), row * (cell + gap), cell, k < d.cells ? d.col : '#e9e7e2', shape, 1);
        }
      });
    }

    tb.setSvg(svg.node());
    const topCat = [...cats].sort((a, b) => b.value - a.value)[0];
    const ratio = topCat.share > 0 ? Math.round(1 / topCat.share) : 0;
    tb.setStatus(`${cats.length} categories · total ${fmt(total)} · largest: ${topCat.name} (${d3.format('.0%')(topCat.share)}${ratio >= 2 && ratio <= 10 ? `, about 1 in ${ratio}` : ''})`);

    function tip(d) {
      return `<div><b>${esc(d.name)}</b></div><div class="val">${d3.format('.1%')(d.share)}</div>` +
        `<div class="row"><span>Value</span><span>${fmt(d.value)}</span></div><div class="row"><span>Squares</span><span>${d.cells} of 100</span></div>`;
    }
  }

  function drawCell(g, x, y, s, col, shape) {
    if (shape === 'circle') return g.append('circle').attr('cx', x + s / 2).attr('cy', y + s / 2).attr('r', s / 2).attr('fill', col);
    if (shape === 'person') {
      const k = s / 28;
      return g.append('path').attr('d', PERSON).attr('fill', col)
        .attr('transform', `translate(${x + (s - 20 * k) / 2},${y}) scale(${k})`);
    }
    return g.append('rect').attr('x', x).attr('y', y).attr('width', s).attr('height', s).attr('rx', s * 0.18).attr('fill', col);
  }
  function trunc(s, n) { return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
})();
