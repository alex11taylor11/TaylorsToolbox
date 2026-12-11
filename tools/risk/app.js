/* Risk Heatmap: 5×5 likelihood × impact grid with arrows from last period's position. */
(function () {
  'use strict';
  const { esc, num } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Key supplier insolvency', 'CFO', 2, 5, 3, 5],
      ['Data migration slips', 'CTO', 4, 4, 3, 4],
      ['Cyber incident', 'CISO', 3, 5, 3, 5],
      ['Benefits not realised', 'COO', 3, 4, 4, 4],
      ['Regulatory change', 'GC', 2, 3, 2, 4],
      ['Change fatigue in teams', 'CPO', 4, 3, 3, 2],
      ['Budget overrun', 'CFO', 3, 3, 4, 4],
      ['Key person dependency', 'CTO', 4, 2, 4, 3],
      ['AI model drift', 'CDO', 2, 3, '', ''],
    ],
  };

  const W = 1130, H = 660;
  const G = { x: 105, y: 30, size: 540 };   // grid
  const N = 5;
  const LIK = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'];
  const IMP = ['Minimal', 'Minor', 'Moderate', 'Major', 'Severe'];

  const band = (s) => (s >= 15 ? { name: 'Extreme', col: '#d62839' } : s >= 10 ? { name: 'High', col: '#f3722c' }
    : s >= 5 ? { name: 'Medium', col: '#f9c74f' } : { name: 'Low', col: '#43aa8b' });

  Toolbox.init({
    storageKey: 'toolbox-risk-v1',
    filename: 'risk-heatmap',
    sample: SAMPLE,
    slide: {
      title: "Two risks are worsening: data migration and change fatigue",
      subtitle: "Programme risk profile, this period vs last period",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Risk', placeholder: 'e.g. Supplier failure' },
      { label: 'Owner', placeholder: 'opt.', cls: 'narrow' },
      { label: 'Likelihood', placeholder: '1–5', cls: 'narrow num' },
      { label: 'Impact', placeholder: '1–5', cls: 'narrow num' },
      { label: 'Was L', placeholder: '–', cls: 'narrow num' },
      { label: 'Was I', placeholder: '–', cls: 'narrow num' },
    ],
    options: ['show-arrows', 'show-names'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const risks = [];
    const ok = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [name, owner, l, i, pl, pi] = r.values;
      if (!name) return tb.invalid(r, 0, 'Risk name is required', errs);
      const L = num(l), I = num(i);
      if (!ok(L)) return tb.invalid(r, 2, 'Likelihood must be a whole number 1–5', errs);
      if (!ok(I)) return tb.invalid(r, 3, 'Impact must be a whole number 1–5', errs);
      let PL = null, PI = null;
      if (pl !== '' || pi !== '') {
        PL = num(pl); PI = num(pi);
        if (!ok(PL)) return tb.invalid(r, 4, 'Was L must be 1–5 (or leave both blank)', errs);
        if (!ok(PI)) return tb.invalid(r, 5, 'Was I must be 1–5 (or leave both blank)', errs);
      }
      risks.push({ r, id: risks.length + 1, name, owner, L, I, PL, PI, score: L * I, prev: PL ? PL * PI : null });
    });
    if (tb.errors(errs)) return;
    if (!risks.length) { tb.setStatus('Add at least one risk.', true); tb.drawEmpty(); return; }
    risks.forEach((d) => tb.swatch(d.r.tr, band(d.score).col));

    const cs = G.size / N;
    const cx = (L) => G.x + (L - 0.5) * cs;           // likelihood → x
    const cy = (I) => G.y + (N - I + 0.5) * cs;       // impact → y (high at top)

    // spread dots that share a cell
    const placeIn = (list, key) => {
      const groups = d3.group(list, (d) => key(d).join(','));
      groups.forEach((g) => g.forEach((d, k) => {
        const n = g.length;
        const a = (k / n) * 2 * Math.PI - Math.PI / 2;
        const rr = n === 1 ? 0 : Math.min(cs * 0.28, 14 + n * 4);
        const [L, I] = key(d);
        d.pos = d.pos || {};
        d.pos[key.name] = [cx(L) + rr * Math.cos(a), cy(I) + rr * Math.sin(a)];
      }));
    };
    const now = function now(d) { return [d.L, d.I]; };
    const was = function was(d) { return [d.PL, d.PI]; };
    placeIn(risks, now);
    placeIn(risks.filter((d) => d.PL), was);

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    const defs = svg.append('defs');
    defs.append('marker').attr('id', 'arrow').attr('viewBox', '0 0 10 10').attr('refX', 9).attr('refY', 5)
      .attr('markerWidth', 7).attr('markerHeight', 7).attr('orient', 'auto-start-reverse')
      .append('path').attr('d', 'M0,0L10,5L0,10z').attr('fill', '#1d1d1f');

    // cells
    for (let L = 1; L <= N; L++) {
      for (let I = 1; I <= N; I++) {
        const b = band(L * I);
        svg.append('rect').attr('x', G.x + (L - 1) * cs + 2).attr('y', G.y + (N - I) * cs + 2)
          .attr('width', cs - 4).attr('height', cs - 4).attr('rx', 10)
          .attr('fill', b.col).attr('fill-opacity', 0.22 + (L * I) / 25 * 0.5);
        svg.append('text').attr('x', G.x + L * cs - 10).attr('y', G.y + (N - I) * cs + 20).attr('text-anchor', 'end')
          .attr('font-size', 11.5).attr('fill', '#1d1d1f').attr('fill-opacity', 0.45).text(L * I);
      }
    }
    // axes
    const ax = svg.append('g').attr('font-size', 12.5).attr('fill', '#4b4b52');
    LIK.forEach((t, i) => ax.append('text').attr('x', cx(i + 1)).attr('y', G.y + G.size + 22).attr('text-anchor', 'middle').text(`${i + 1} · ${t}`));
    IMP.forEach((t, i) => ax.append('text').attr('x', G.x - 12).attr('y', cy(i + 1)).attr('text-anchor', 'end')
      .attr('dominant-baseline', 'central').text(`${t} · ${i + 1}`).attr('font-size', 12));
    ax.append('text').attr('x', G.x + G.size / 2).attr('y', G.y + G.size + 52).attr('text-anchor', 'middle')
      .attr('font-size', 15).attr('font-weight', 750).attr('fill', '#1d1d1f').text('LIKELIHOOD →');
    ax.append('text').attr('transform', `translate(24,${G.y + G.size / 2}) rotate(-90)`).attr('text-anchor', 'middle')
      .attr('font-size', 15).attr('font-weight', 750).attr('fill', '#1d1d1f').text('IMPACT →');

    // arrows
    if (document.getElementById('show-arrows').checked) {
      const ag = svg.append('g').attr('fill', 'none');
      risks.filter((d) => d.PL && (d.PL !== d.L || d.PI !== d.I)).forEach((d) => {
        const [x0, y0] = d.pos.was, [x1, y1] = d.pos.now;
        const len = Math.hypot(x1 - x0, y1 - y0);
        const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
        const ex = x1 - ux * 17, ey = y1 - uy * 17;
        const mx = (x0 + ex) / 2 - uy * len * 0.18, my = (y0 + ey) / 2 + ux * len * 0.18;
        ag.append('circle').attr('cx', x0).attr('cy', y0).attr('r', 5).attr('fill', '#1d1d1f').attr('fill-opacity', 0.25);
        ag.append('path').attr('d', `M${x0},${y0}Q${mx},${my} ${ex},${ey}`)
          .attr('stroke', '#1d1d1f').attr('stroke-width', 2).attr('stroke-opacity', 0.65)
          .attr('stroke-dasharray', '5 3').attr('marker-end', 'url(#arrow)');
      });
    }

    // dots
    const showNames = document.getElementById('show-names').checked;
    risks.forEach((d) => {
      const [x, y] = d.pos.now;
      const b = band(d.score);
      const g = svg.append('g').attr('class', 'mark-hover')
        .on('mousemove', (e) => tb.tip(e, tipHtml(d)))
        .on('mouseleave', tb.hideTip);
      g.append('circle').attr('cx', x).attr('cy', y).attr('r', 15).attr('fill', '#1d1d1f')
        .attr('stroke', '#fff').attr('stroke-width', 3);
      g.append('text').attr('x', x).attr('y', y).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
        .attr('font-size', 13).attr('font-weight', 800).attr('fill', '#fff').text(d.id);
      if (showNames) {
        svg.append('text').attr('x', x).attr('y', y + 28).attr('text-anchor', 'middle').attr('font-size', 11.5)
          .attr('font-weight', 650).attr('fill', '#1d1d1f').attr('stroke', '#fff').attr('stroke-width', 3.5)
          .attr('paint-order', 'stroke').style('pointer-events', 'none').text(trunc(d.name, 22));
      }
    });

    // register list
    const lx = G.x + G.size + 40;
    const list = svg.append('g').attr('transform', `translate(${lx},${G.y})`);
    list.append('text').attr('y', 4).attr('font-size', 13.5).attr('font-weight', 800).attr('letter-spacing', 1).attr('fill', '#6b6b72').text('RISK REGISTER');
    const sorted = [...risks].sort((a, b) => b.score - a.score || a.id - b.id);
    const rowH = Math.min(58, (G.size - 20) / sorted.length);
    sorted.forEach((d, k) => {
      const yy = 30 + k * rowH;
      const b = band(d.score);
      const g = list.append('g').attr('transform', `translate(0,${yy})`);
      g.append('circle').attr('cx', 13).attr('cy', 14).attr('r', 13).attr('fill', '#1d1d1f');
      g.append('text').attr('x', 13).attr('y', 14).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
        .attr('font-size', 12).attr('font-weight', 800).attr('fill', '#fff').text(d.id);
      g.append('text').attr('x', 36).attr('y', 8).attr('dominant-baseline', 'central').attr('font-size', 16)
        .attr('font-weight', 650).attr('fill', '#1d1d1f').text(trunc(d.name, 27));
      g.append('text').attr('x', 36).attr('y', 28).attr('dominant-baseline', 'central').attr('font-size', 13)
        .attr('fill', '#6b6b72').text((d.owner ? d.owner + ' · ' : '') + `L${d.L} × I${d.I}`);
      g.append('rect').attr('x', 300).attr('y', 1).attr('width', 78).attr('height', 24).attr('rx', 12).attr('fill', b.col);
      g.append('text').attr('x', 339).attr('y', 14).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
        .attr('font-size', 13).attr('font-weight', 800).attr('fill', b.col === '#f9c74f' ? '#1d1d1f' : '#fff')
        .text(`${d.score} ${{ Extreme: 'EXT', High: 'HIGH', Medium: 'MED', Low: 'LOW' }[b.name]}`);
      const tr = trend(d);
      g.append('text').attr('x', 392).attr('y', 14).attr('dominant-baseline', 'central').attr('font-size', 18)
        .attr('font-weight', 800).attr('fill', tr.col).text(tr.sym);
    });

    tb.setSvg(svg.node());
    const worse = risks.filter((d) => d.prev != null && d.score > d.prev).length;
    const better = risks.filter((d) => d.prev != null && d.score < d.prev).length;
    const hi = risks.filter((d) => d.score >= 10).length;
    tb.setStatus(`${risks.length} risks · ${hi} high or extreme · ${worse} worsening · ${better} improving`);
  }

  function trend(d) {
    if (d.prev == null) return { sym: '★', col: '#5b4bff' };
    if (d.score > d.prev) return { sym: '▲', col: '#d62839' };
    if (d.score < d.prev) return { sym: '▼', col: '#2a9d8f' };
    return { sym: '▶', col: '#9a9aa0' };
  }

  function tipHtml(d) {
    const b = band(d.score);
    const t = d.prev == null ? 'New this period' : d.score > d.prev ? `Worse (was ${d.prev})` : d.score < d.prev ? `Better (was ${d.prev})` : 'No change';
    return `<div class="path">#${d.id}${d.owner ? ' · ' + esc(d.owner) : ''}</div><div><b>${esc(d.name)}</b></div>` +
      `<div class="row"><span>Likelihood</span><span>${d.L} · ${LIK[d.L - 1]}</span></div>` +
      `<div class="row"><span>Impact</span><span>${d.I} · ${IMP[d.I - 1]}</span></div>` +
      `<div class="row"><span>Score</span><span>${d.score} · ${b.name}</span></div>` +
      `<div class="row"><span>Trend</span><span>${t}</span></div>`;
  }
  function trunc(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }
})();
