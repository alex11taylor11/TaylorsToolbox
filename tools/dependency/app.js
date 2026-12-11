/* Dependency Wheel: a chord diagram of who depends on whom. */
(function () {
  'use strict';
  const { colors, fmt, esc, num, ink } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Mobile app', 'Platform', 8], ['Mobile app', 'Identity', 4], ['Mobile app', 'Payments', 5],
      ['Web app', 'Platform', 7], ['Web app', 'Identity', 3], ['Web app', 'Payments', 4], ['Web app', 'Data', 2],
      ['Payments', 'Platform', 5], ['Payments', 'Identity', 3], ['Payments', 'Data', 2],
      ['Data', 'Platform', 6], ['Marketing', 'Data', 6], ['Marketing', 'Web app', 3],
      ['Customer service', 'Data', 4], ['Customer service', 'Identity', 2], ['Customer service', 'Web app', 2],
      ['Identity', 'Platform', 4], ['Platform', 'Data', 1],
    ],
  };

  const S = 900, R = 255;

  Toolbox.init({
    storageKey: 'toolbox-dependency-v1',
    filename: 'dependency-wheel',
    sample: SAMPLE,
    slide: {
      title: "Platform is the bottleneck: every product team depends on it",
      subtitle: "Cross-team dependencies by number of backlog items",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Team (depends)', placeholder: 'e.g. Mobile app' },
      { label: 'Depends on', placeholder: 'e.g. Platform' },
      { label: 'Strength', placeholder: '1', cls: 'num' },
    ],
    options: ['palette', 'show-arrows', 'show-values'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const links = [];
    tb.rows().filter((r) => !r.empty).forEach((r) => {
      const [a, b, v] = r.values;
      if (!a) return tb.invalid(r, 0, 'Team is required', errs);
      if (!b) return tb.invalid(r, 1, 'Depends on is required', errs);
      if (a === b) return tb.invalid(r, 1, 'A team cannot depend on itself', errs);
      const value = v === '' ? 1 : num(v);
      if (!(value > 0)) return tb.invalid(r, 2, 'Strength must be a positive number', errs);
      links.push({ r, a, b, value });
    });
    if (tb.errors(errs)) return;
    if (!links.length) { tb.setStatus('Add at least one dependency.', true); tb.drawEmpty(); return; }

    const names = [];
    links.forEach((l) => [l.a, l.b].forEach((n) => { if (!names.includes(n)) names.push(n); }));
    const n = names.length;
    const idx = new Map(names.map((nm, i) => [nm, i]));
    // matrix[i][j] = how much i depends on j. Drawn as flow from provider j to dependent i.
    const m = Array.from({ length: n }, () => new Array(n).fill(0));
    links.forEach((l) => { m[idx.get(l.b)][idx.get(l.a)] += l.value; });
    const pal = colors(tb.palette(), n);
    links.forEach((l) => tb.swatch(l.r.tr, pal[idx.get(l.a)]));

    const directed = document.getElementById('show-arrows').checked;
    const chord = (directed ? d3.chordDirected() : d3.chord()).padAngle(12 / R).sortSubgroups(d3.descending).sortChords(d3.descending);
    const chords = chord(m);
    const arc = d3.arc().innerRadius(R).outerRadius(R + 18);
    const ribbon = directed ? d3.ribbonArrow().radius(R - 2).padAngle(1 / R).headRadius(14) : d3.ribbon().radius(R - 2);

    const provides = names.map((_, i) => d3.sum(m[i]));
    const needs = names.map((_, j) => d3.sum(m, (row) => row[j]));

    const svg = tb.svg(S, S);
    svg.append('rect').attr('width', S).attr('height', S).attr('fill', '#fff');
    const root = svg.append('g').attr('transform', `translate(${S / 2},${S / 2})`);

    const ribbons = root.append('g').attr('fill-opacity', 0.72).selectAll('path').data(chords).join('path')
      .attr('d', ribbon)
      .attr('fill', (d) => pal[d.target.index])
      .attr('stroke', '#fff').attr('stroke-width', 0.8)
      .style('mix-blend-mode', 'multiply')
      .style('transition', 'opacity .15s')
      .on('mousemove', (e, d) => tb.tip(e, ribbonTip(d)))
      .on('mouseleave', tb.hideTip);

    const groups = root.append('g').selectAll('g').data(chords.groups).join('g');
    groups.append('path').attr('d', arc).attr('fill', (d) => pal[d.index]).attr('stroke', '#fff')
      .style('cursor', 'default')
      .on('mouseenter', (e, d) => ribbons.style('opacity', (c) => (c.source.index === d.index || c.target.index === d.index ? 1 : 0.07)))
      .on('mousemove', (e, d) => tb.tip(e,
        `<div><b>${esc(names[d.index])}</b></div>` +
        `<div class="row"><span>Depends on others</span><span>${fmt(needs[d.index])}</span></div>` +
        `<div class="row"><span>Others depend on it</span><span>${fmt(provides[d.index])}</span></div>`))
      .on('mouseleave', () => { ribbons.style('opacity', 1); tb.hideTip(); });

    const showValues = document.getElementById('show-values').checked;
    groups.each(function (d) {
      const a = (d.startAngle + d.endAngle) / 2;
      const flip = a > Math.PI;
      const g = d3.select(this).append('g')
        .attr('transform', `rotate(${(a * 180) / Math.PI - 90}) translate(${R + 30}) ${flip ? 'rotate(180)' : ''}`)
        .style('pointer-events', 'none');
      const t = g.append('text').attr('text-anchor', flip ? 'end' : 'start').attr('dominant-baseline', 'central')
        .attr('font-size', 16).attr('font-weight', 750).attr('fill', ink(pal[d.index], 0.3)).text(names[d.index]);
      if (showValues) {
        t.attr('dy', '-0.5em');
        g.append('text').attr('text-anchor', flip ? 'end' : 'start').attr('dy', '0.9em').attr('dominant-baseline', 'central')
          .attr('font-size', 12.5).attr('fill', '#6b6b72').text(`needs ${fmt(needs[d.index])} · provides ${fmt(provides[d.index])}`);
      }
    });

    tb.setSvg(svg.node());
    const hub = provides.indexOf(d3.max(provides));
    tb.setStatus(`${n} teams · ${links.length} dependencies · most depended on: ${names[hub]}`);

    function ribbonTip(d) {
      const prov = names[d.source.index], dep = names[d.target.index];
      const back = m[d.target.index][d.source.index];
      return `<div><b>${esc(dep)}</b> depends on <b>${esc(prov)}</b></div><div class="val">${fmt(m[d.source.index][d.target.index])}</div>` +
        (!directed && back ? `<div class="path">${esc(prov)} depends on ${esc(dep)}: ${fmt(back)}</div>` : '');
    }
  }
})();
