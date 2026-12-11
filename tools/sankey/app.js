/* Flow Diagram: a Sankey built with d3-sankey. Rows are Source → Target → Value. */
(function () {
  'use strict';
  const { colors, fmt, esc, num } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Core revenue', 'Product budget', 900],
      ['Grant funding', 'Product budget', 400],
      ['Partner co-fund', 'Product budget', 200],
      ['Product budget', 'Discovery', 150],
      ['Product budget', 'Build', 850],
      ['Product budget', 'Launch', 300],
      ['Product budget', 'Contingency', 200],
      ['Discovery', 'Research & insight', 150],
      ['Build', 'Engineering', 560],
      ['Build', 'Cloud & tooling', 190],
      ['Build', 'Security & QA', 100],
      ['Launch', 'Marketing', 210],
      ['Launch', 'Training & change', 90],
    ],
  };

  const W = 1000, H = 680;
  const M = { top: 20, right: 20, bottom: 20, left: 20 };

  Toolbox.init({
    storageKey: 'toolbox-sankey-v1',
    filename: 'flow-diagram',
    sample: SAMPLE,
    slide: {
      title: "Over half of the product budget goes to Build",
      subtitle: "Funding sources through to spend categories, FY27 ($k)",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Source', placeholder: 'From' },
      { label: 'Target', placeholder: 'To' },
      { label: 'Value', placeholder: '1', cls: 'num' },
    ],
    options: ['palette', 'link-color', 'align', 'show-values'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const links = [];
    tb.rows().forEach((r) => {
      if (r.empty) return;
      const [s, t, v] = r.values;
      if (!s) return tb.invalid(r, 0, 'Source is required', errs);
      if (!t) return tb.invalid(r, 1, 'Target is required', errs);
      if (s === t) return tb.invalid(r, 1, 'Source and Target must differ', errs);
      const value = v === '' ? 1 : num(v);
      if (!(value > 0)) return tb.invalid(r, 2, 'Value must be a positive number', errs);
      // merge duplicate pairs
      const existing = links.find((l) => l.source === s && l.target === t);
      if (existing) { existing.value += value; existing.rows.push(r); } else links.push({ source: s, target: t, value, rows: [r] });
    });
    if (tb.errors(errs)) return;
    if (!links.length) { tb.setStatus('Add at least one flow.', true); tb.drawEmpty(); return; }

    const names = [];
    links.forEach((l) => { [l.source, l.target].forEach((n) => { if (!names.includes(n)) names.push(n); }); });
    const pal = colors(tb.palette(), names.length);
    const colorOf = new Map(names.map((n, i) => [n, pal[i]]));

    const alignKey = document.getElementById('align').value;
    const align = { justify: d3.sankeyJustify, left: d3.sankeyLeft, right: d3.sankeyRight, center: d3.sankeyCenter }[alignKey];

    let graph;
    try {
      graph = d3.sankey()
        .nodeId((d) => d.name)
        .nodeAlign(align)
        .nodeWidth(18)
        .nodePadding(Math.max(10, Math.min(28, 260 / names.length)))
        .extent([[M.left + 140, M.top], [W - M.right - 150, H - M.bottom]])({
          nodes: names.map((name) => ({ name })),
          links: links.map((l) => ({ ...l })),
        });
    } catch (err) {
      if (/circular/i.test(err.message)) { tb.setStatus('These flows loop back on themselves. A Sankey needs flows that only move forwards.', true); return; }
      throw err;
    }

    links.forEach((l) => l.rows.forEach((r) => tb.swatch(r.tr, colorOf.get(l.source))));

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');
    const defs = svg.append('defs');
    const mode = document.getElementById('link-color').value;
    const showValues = document.getElementById('show-values').checked;

    const linkG = svg.append('g').attr('fill', 'none');
    graph.links.forEach((l, i) => {
      let stroke;
      if (mode === 'gradient') {
        const id = 'lg' + i;
        const gr = defs.append('linearGradient').attr('id', id).attr('gradientUnits', 'userSpaceOnUse')
          .attr('x1', l.source.x1).attr('x2', l.target.x0);
        gr.append('stop').attr('offset', '0%').attr('stop-color', colorOf.get(l.source.name));
        gr.append('stop').attr('offset', '100%').attr('stop-color', colorOf.get(l.target.name));
        stroke = `url(#${id})`;
      } else if (mode === 'source') stroke = colorOf.get(l.source.name);
      else if (mode === 'target') stroke = colorOf.get(l.target.name);
      else stroke = '#9aa0a6';
      linkG.append('path')
        .attr('class', 'link')
        .attr('d', d3.sankeyLinkHorizontal()(l))
        .attr('stroke', stroke)
        .attr('stroke-width', Math.max(1.5, l.width))
        .attr('stroke-opacity', 0.42)
        .style('mix-blend-mode', 'multiply')
        .on('mouseenter', function () { d3.select(this).attr('stroke-opacity', 0.75); })
        .on('mousemove', (e) => tb.tip(e,
          `<div class="path">${esc(l.source.name)} → ${esc(l.target.name)}</div>` +
          `<div class="val">${fmt(l.value)}</div>` +
          `<div class="path">${d3.format('.1%')(l.value / l.source.value)} of ${esc(l.source.name)}</div>`))
        .on('mouseleave', function () { d3.select(this).attr('stroke-opacity', 0.42); tb.hideTip(); });
    });

    const nodeG = svg.append('g');
    graph.nodes.forEach((n) => {
      nodeG.append('rect')
        .attr('x', n.x0).attr('y', n.y0).attr('width', n.x1 - n.x0).attr('height', Math.max(1, n.y1 - n.y0))
        .attr('rx', 3).attr('fill', colorOf.get(n.name))
        .on('mousemove', (e) => tb.tip(e,
          `<div><b>${esc(n.name)}</b></div>` +
          (n.targetLinks.length ? `<div class="row"><span>In</span><span>${fmt(d3.sum(n.targetLinks, (l) => l.value))}</span></div>` : '') +
          (n.sourceLinks.length ? `<div class="row"><span>Out</span><span>${fmt(d3.sum(n.sourceLinks, (l) => l.value))}</span></div>` : '')))
        .on('mouseleave', tb.hideTip);

      const left = n.x0 < W / 2;
      const tx = left ? n.x0 - 8 : n.x1 + 8;
      const ty = (n.y0 + n.y1) / 2;
      const t = nodeG.append('text').attr('x', tx).attr('y', ty)
        .attr('text-anchor', left ? 'end' : 'start').attr('dominant-baseline', 'central')
        .attr('font-size', 15.5).attr('font-weight', 650).attr('fill', '#1d1d1f')
        .attr('stroke', '#fff').attr('stroke-width', 4).attr('paint-order', 'stroke').attr('stroke-linejoin', 'round')
        .style('pointer-events', 'none');
      if (showValues) {
        t.append('tspan').attr('x', tx).attr('dy', '-0.55em').text(n.name);
        t.append('tspan').attr('x', tx).attr('dy', '1.2em').attr('font-size', 13.5).attr('font-weight', 500)
          .attr('fill', '#6b6b72').text(fmt(n.value));
      } else t.text(n.name);
    });

    tb.setSvg(svg.node());
    const sources = graph.nodes.filter((n) => !n.targetLinks.length);
    tb.setStatus(`${graph.nodes.length} nodes · ${graph.links.length} flows · total in ${fmt(d3.sum(sources, (n) => n.value))}`);
  }
})();
