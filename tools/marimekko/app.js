/* Marimekko: column width = segment size, block height = each player's share within it. */
(function () {
  'use strict';
  const { colors, esc, num, withUnit, short, textColorFor } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Enterprise', 'Us', 120], ['Enterprise', 'Competitor X', 210], ['Enterprise', 'Competitor Y', 90], ['Enterprise', 'Others', 60],
      ['Mid-market', 'Us', 140], ['Mid-market', 'Competitor X', 80], ['Mid-market', 'Competitor Y', 70], ['Mid-market', 'Others', 50],
      ['Small business', 'Us', 45], ['Small business', 'Competitor X', 30], ['Small business', 'Competitor Y', 65], ['Small business', 'Others', 110],
      ['Public sector', 'Us', 70], ['Public sector', 'Competitor X', 25], ['Public sector', 'Others', 40],
    ],
  };

  const W = 1000, H = 700;
  const M = { top: 70, right: 30, bottom: 70, left: 60 };

  Toolbox.init({
    storageKey: 'toolbox-marimekko-v1',
    filename: 'marimekko',
    sample: SAMPLE,
    slide: {
      title: "We lead mid-market but trail Competitor X in the largest segment",
      subtitle: "Market size and share by customer segment ($m)",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Segment', placeholder: 'e.g. Enterprise' },
      { label: 'Player', placeholder: 'e.g. Us' },
      { label: 'Value', placeholder: '0', cls: 'num' },
    ],
    options: ['palette', 'unit', 'show-pct'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const segs = [], players = [];
    const val = new Map();
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [s, p, v] = r.values;
      if (!s) return tb.invalid(r, 0, 'Segment is required', errs);
      if (!p) return tb.invalid(r, 1, 'Player is required', errs);
      const value = num(v);
      if (!(value >= 0)) return tb.invalid(r, 2, 'Value must be 0 or more', errs);
      if (!segs.includes(s)) segs.push(s);
      if (!players.includes(p)) players.push(p);
      const k = s + '\u0000' + p;
      val.set(k, (val.get(k) || 0) + value);
    });
    if (tb.errors(errs)) return;
    const total = d3.sum([...val.values()]);
    if (!segs.length || !(total > 0)) { tb.setStatus('Add some segments with values above 0.', true); tb.drawEmpty(); return; }

    const unit = document.getElementById('unit').value;
    const f = (v) => withUnit(v, unit, short);
    const pal = colors(tb.palette(), players.length);
    const colorOf = new Map(players.map((p, i) => [p, pal[i]]));
    tb.rows().forEach((r) => tb.swatch(r.tr, colorOf.get(r.values[1])));
    const showPct = document.getElementById('show-pct').checked;

    const segTotal = new Map(segs.map((s) => [s, d3.sum(players, (p) => val.get(s + '\u0000' + p) || 0)]));
    const gap = 6;
    const innerW = W - M.left - M.right - gap * (segs.length - 1);
    const y = d3.scaleLinear().domain([0, 1]).range([H - M.bottom, M.top]);

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
      svg.append('text').attr('x', M.left - 10).attr('y', y(t)).attr('text-anchor', 'end').attr('dominant-baseline', 'central')
        .attr('font-size', 12.5).attr('fill', '#6b6b72').text(d3.format('.0%')(t));
    });

    let x = M.left;
    segs.forEach((s) => {
      const st = segTotal.get(s);
      const w = innerW * (st / total);
      // header
      const hx = x + w / 2;
      if (w > 40) {
        svg.append('text').attr('x', hx).attr('y', M.top - 30).attr('text-anchor', 'middle').attr('font-size', 14.5)
          .attr('font-weight', 750).attr('fill', '#1d1d1f').text(trunc(s, Math.floor(w / 8.5)));
        svg.append('text').attr('x', hx).attr('y', M.top - 12).attr('text-anchor', 'middle').attr('font-size', 12.5)
          .attr('fill', '#6b6b72').text(`${f(st)} · ${d3.format('.0%')(st / total)}`);
      }
      let acc = 0;
      players.forEach((p) => {
        const v = val.get(s + '\u0000' + p) || 0;
        if (!v || !st) return;
        const share = v / st;
        const y0 = y(acc + share), y1 = y(acc);
        acc += share;
        const col = colorOf.get(p);
        const g = svg.append('g').attr('class', 'mark-hover')
          .on('mousemove', (e) => tb.tip(e, `<div class="path">${esc(s)}</div><div><b>${esc(p)}</b></div>` +
            `<div class="row"><span>Value</span><span>${f(v)}</span></div>` +
            `<div class="row"><span>Share of segment</span><span>${d3.format('.1%')(share)}</span></div>` +
            `<div class="row"><span>Share of total</span><span>${d3.format('.1%')(v / total)}</span></div>`))
          .on('mouseleave', tb.hideTip);
        g.append('rect').attr('x', x).attr('y', y0).attr('width', w).attr('height', Math.max(0, y1 - y0 - 2))
          .attr('rx', 4).attr('fill', col);
        const bh = y1 - y0;
        if (w > 46 && bh > 22) {
          const t = g.append('text').attr('x', x + 10).attr('y', y0 + 19).attr('font-size', 14.5).attr('font-weight', 750)
            .attr('fill', textColorFor(col)).style('pointer-events', 'none').text(trunc(p, Math.floor((w - 16) / 8.4)));
          if (showPct && bh > 46) {
            g.append('text').attr('x', x + 10).attr('y', y0 + 38).attr('font-size', 13.5).attr('fill', textColorFor(col))
              .attr('fill-opacity', 0.85).style('pointer-events', 'none').text(d3.format('.0%')(share));
          }
        }
      });
      x += w + gap;
    });

    // legend
    const lg = svg.append('g').attr('transform', `translate(${M.left},${H - 28})`).attr('font-size', 13.5);
    let lx = 0;
    players.forEach((p) => {
      lg.append('rect').attr('x', lx).attr('y', -7).attr('width', 14).attr('height', 14).attr('rx', 3).attr('fill', colorOf.get(p));
      lg.append('text').attr('x', lx + 20).attr('dominant-baseline', 'central').attr('fill', '#1d1d1f').text(p);
      lx += 20 + p.length * 8 + 22;
    });

    tb.setSvg(svg.node());
    const pTotals = players.map((p) => ({ p, v: d3.sum(segs, (s) => val.get(s + '\u0000' + p) || 0) })).sort((a, b) => b.v - a.v);
    tb.setStatus(`${segs.length} segments · ${players.length} players · total ${f(total)} · leader ${pTotals[0].p} (${d3.format('.0%')(pTotals[0].v / total)})`);
  }
  function trunc(s, n) { return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
})();
