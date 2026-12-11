/* Voronoi Treegraph: a circular Voronoi treemap of up to three levels (d3-voronoi-treemap). */
(function () {
  'use strict';
  const { colors, textColorFor, fmt, esc, num } = Toolbox;

  const SIZE = 1000;              // SVG viewBox size
  const RADIUS = 440;             // circle radius inside the viewBox (room for outer labels)

  const SAMPLE = {
    rows: [
      ['Technology', 'Software', 'Cloud', 42],
      ['Technology', 'Software', 'Security', 18],
      ['Technology', 'Software', 'AI', 35],
      ['Technology', 'Hardware', 'Chips', 30],
      ['Technology', 'Hardware', 'Devices', 22],
      ['Healthcare', 'Pharma', 'Vaccines', 20],
      ['Healthcare', 'Pharma', 'Generics', 12],
      ['Healthcare', 'Devices', 'Imaging', 14],
      ['Healthcare', 'Services', '', 16],
      ['Finance', 'Banking', 'Retail', 24],
      ['Finance', 'Banking', 'Investment', 19],
      ['Finance', 'Insurance', 'Life', 11],
      ['Finance', 'Insurance', 'Property', 9],
      ['Energy', 'Renewables', 'Solar', 15],
      ['Energy', 'Renewables', 'Wind', 13],
      ['Energy', 'Oil & Gas', '', 17],
      ['Consumer', 'Retail', 'Online', 21],
      ['Consumer', 'Retail', 'Stores', 10],
      ['Consumer', 'Food & Drink', '', 14],
    ],
  };

  let seed = 1;
  let cachedLayout = null;   // reuse polygons when only styling changes

  const tb = Toolbox.init({
    storageKey: 'voronoi-treegraph-v1',
    filename: 'voronoi-treegraph',
    sample: SAMPLE,
    slide: {
      title: 'Technology is 41% of the portfolio, more than the next two sectors combined',
      subtitle: 'Portfolio value by sector, sub-sector and segment ($m)',
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Level 1', placeholder: 'e.g. Category' },
      { label: 'Level 2', placeholder: '—' },
      { label: 'Level 3', placeholder: '—' },
      { label: 'Value', placeholder: '1', cls: 'num' },
    ],
    options: ['palette', 'labels', 'show-values'],
    generate,
  });

  document.getElementById('reshuffle').addEventListener('click', () => { seed++; generate(tb); });

  // ---------- Data -> hierarchy ----------
  function buildHierarchy(t) {
    const root = { name: 'root', children: [] };
    const errs = [];
    t.rows().forEach((r) => {
      if (r.empty) return;
      const [l1, l2, l3, rawVal] = r.values;
      if (!l1) return t.invalid(r, 0, 'Level 1 is required', errs);
      if (!l2 && l3) return t.invalid(r, 1, 'Level 3 needs a Level 2', errs);
      const value = rawVal === '' ? 1 : num(rawVal);
      if (!isFinite(value) || value <= 0) return t.invalid(r, 3, 'value must be a positive number', errs);
      const path = [l1, l2, l3].filter(Boolean);
      let node = root;
      path.forEach((name, depth) => {
        node.children = node.children || [];
        let child = node.children.find((c) => c.name === name);
        if (!child) { child = { name }; node.children.push(child); }
        if (depth === path.length - 1) child.own = (child.own || 0) + value;
        node = child;
      });
    });
    // A node can't be both a leaf and a parent: move its own value into a child of the same name.
    (function fix(n) {
      if (n.children && n.children.length) {
        if (n.own) { n.children.push({ name: n.name, own: n.own, isRemainder: true }); delete n.own; }
        n.children.forEach(fix);
      } else {
        delete n.children;
      }
    })(root);
    return { root, errs };
  }

  // ---------- Colour ----------
  function assignColors(root, t) {
    const tops = root.children || [];
    const cols = colors(t.palette(), tops.length);
    tops.forEach((c, i) => { c.color = d3.hsl(cols[i]); spread(c); });
    function spread(node) {
      if (!node.children) return;
      const k = node.children.length;
      const span = node.depth === 1 ? 0.2 : 0.1;
      const hueSpan = node.depth === 1 ? 14 : 6;
      node.children.forEach((c, j) => {
        const p = k === 1 ? 0 : j / (k - 1) - 0.5;
        const h = d3.hsl(node.color);
        h.l = Math.max(0.12, Math.min(0.9, h.l + p * span));
        h.h = h.h + p * hueSpan;
        h.s = Math.min(1, h.s * (1 - Math.abs(p) * 0.15));
        c.color = h;
        spread(c);
      });
    }
  }

  function circlePolygon(r, cx, cy, n = 96) {
    return d3.range(n).map((i) => {
      const a = (i / n) * 2 * Math.PI;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Generate ----------
  function generate(t) {
    const { root: data, errs } = buildHierarchy(t);
    if (t.errors(errs)) return;
    if (!data.children || !data.children.length) { t.setStatus('Add at least one row with a Level 1 name.', true); t.drawEmpty(); return; }

    const key = JSON.stringify(data) + '|' + seed;
    let hierarchy;
    if (cachedLayout && cachedLayout.key === key) {
      hierarchy = cachedLayout.hierarchy;
    } else {
      hierarchy = d3.hierarchy(data, (d) => d.children).sum((d) => (d.children ? 0 : d.own));
      d3.voronoiTreemap()
        .clip(circlePolygon(RADIUS, SIZE / 2, SIZE / 2))
        .prng(mulberry32(seed * 9973))
        .convergenceRatio(0.005)
        .maxIterationCount(80)
        .minWeightRatio(0.01)(hierarchy);
      cachedLayout = { key, hierarchy };
    }
    assignColors(hierarchy, t);
    render(hierarchy, t);
    const colorByTop = new Map((hierarchy.children || []).map((c) => [c.data.name, c.color.formatHex()]));
    t.rows().forEach((r) => t.swatch(r.tr, colorByTop.get(r.values[0])));
    t.setStatus(`${hierarchy.children.length} groups · ${hierarchy.leaves().length} cells · total ${fmt(hierarchy.value)}`);
  }

  function render(h, t) {
    const labelMode = document.getElementById('labels').value;
    const showValues = document.getElementById('show-values').checked;
    const total = h.value;

    const svg = t.svg(SIZE, SIZE);
    const defs = svg.append('defs');
    defs.append('filter').attr('id', 'shadow').attr('x', '-10%').attr('y', '-10%').attr('width', '120%').attr('height', '120%')
      .append('feDropShadow').attr('dx', 0).attr('dy', 6).attr('stdDeviation', 10).attr('flood-opacity', 0.18);
    svg.append('rect').attr('width', SIZE).attr('height', SIZE).attr('fill', '#fff');
    svg.append('circle').attr('cx', SIZE / 2).attr('cy', SIZE / 2).attr('r', RADIUS)
      .attr('fill', '#fff').attr('filter', 'url(#shadow)');

    const line = (poly) => 'M' + poly.join('L') + 'Z';
    svg.append('g').selectAll('path').data(h.leaves()).join('path')
      .attr('class', 'cell')
      .attr('d', (d) => line(d.polygon))
      .attr('fill', (d) => d.color.formatHex())
      .attr('stroke', (d) => d.color.formatHex())
      .attr('stroke-width', 0.5)
      .on('mousemove', (e, d) => {
        const path = d.ancestors().reverse().slice(1).map((a) => a.data.name);
        t.tip(e, `<div class="path">${path.slice(0, -1).map(esc).join(' › ') || '&nbsp;'}</div>` +
          `<div><b>${esc(path[path.length - 1])}</b></div>` +
          `<div class="val">${fmt(d.value)} · ${d3.format('.1%')(d.value / total)}</div>`);
      })
      .on('mouseleave', t.hideTip);

    const borders = svg.append('g').attr('fill', 'none').attr('stroke', '#fff').attr('stroke-linejoin', 'round')
      .style('pointer-events', 'none');
    const widths = { 1: 7, 2: 3.5, 3: 1.5 };
    [3, 2, 1].forEach((depth) => {
      borders.selectAll(null).data(h.descendants().filter((d) => d.depth === depth)).join('path')
        .attr('d', (d) => line(d.polygon))
        .attr('stroke-width', widths[depth]);
    });
    borders.append('circle').attr('cx', SIZE / 2).attr('cy', SIZE / 2).attr('r', RADIUS).attr('stroke-width', 8);

    const labels = svg.append('g').attr('text-anchor', 'middle').style('pointer-events', 'none');
    if (labelMode === 'leaf' || labelMode === 'both') {
      h.leaves().forEach((d) => {
        if (labelMode === 'both' && d.depth === 1) return;
        placeLabel(labels, d, d.data.name, showValues ? fmt(d.value) : null, {
          maxFont: 30, minFont: 9, weight: 500, fill: textColorFor(d.color),
        });
      });
    }
    if (labelMode === 'top') {
      (h.children || []).forEach((d) => {
        placeLabel(labels, d, d.data.name.toUpperCase(), showValues ? fmt(d.value) : null, {
          maxFont: 44, minFont: 12, weight: 800, fill: '#fff', halo: true, letterSpacing: 0.06,
        });
      });
    }
    if (labelMode === 'both') rimLabels(svg, defs, h, showValues);

    t.setSvg(svg.node());
  }

  // Level-1 names curved around the outside of the circle, centred on each group's arc.
  function rimLabels(svg, defs, h, showValues) {
    const c = SIZE / 2;
    const g = svg.append('g').attr('text-anchor', 'middle').style('pointer-events', 'none');
    (h.children || []).forEach((d, i) => {
      const angle = rimAngle(d.polygon);
      if (angle == null) return;
      const text = d.data.name.toUpperCase() + (showValues ? ' · ' + fmt(d.value) : '');
      const size = 22;
      const bottom = Math.sin(angle) > 0.05;
      const r = RADIUS + (bottom ? 14 + size * 0.75 : 16);
      const span = Math.min(Math.PI * 0.9, (text.length * size * 0.66) / r + 0.3) / 2;
      const a0 = bottom ? angle + span : angle - span;
      const a1 = bottom ? angle - span : angle + span;
      const id = 'rim-' + i;
      defs.append('path').attr('id', id).attr('d',
        `M${c + r * Math.cos(a0)},${c + r * Math.sin(a0)} A${r},${r} 0 0 ${bottom ? 0 : 1} ${c + r * Math.cos(a1)},${c + r * Math.sin(a1)}`);
      const col = d3.hsl(d.color); col.l = Math.min(col.l, 0.34); col.s = Math.min(1, col.s * 1.1);
      g.append('text').attr('font-size', size).attr('font-weight', 800).attr('letter-spacing', 1.5)
        .attr('fill', col.formatHex())
        .append('textPath').attr('href', '#' + id).attr('startOffset', '50%').text(text);
    });
  }

  function rimAngle(poly) {
    const c = SIZE / 2;
    let sx = 0, sy = 0, n = 0;
    poly.forEach(([x, y]) => {
      if (Math.hypot(x - c, y - c) > RADIUS - 2) { const a = Math.atan2(y - c, x - c); sx += Math.cos(a); sy += Math.sin(a); n++; }
    });
    if (!n) return null;
    return Math.atan2(sy, sx);
  }

  // Fit a label into a polygon: size by area, shrink until it fits the polygon's inner width.
  function placeLabel(g, d, text, sub, o) {
    const poly = d.polygon;
    const [cx, cy] = d3.polygonCentroid(poly);
    const area = Math.abs(d3.polygonArea(poly));
    const width = innerWidthAt(poly, cy) * 0.86;
    const charW = 0.58 + (o.letterSpacing || 0);
    let size = Math.min(o.maxFont, Math.sqrt(area) / 5.5);
    size = Math.min(size, width / Math.max(1, text.length * charW));
    let display = text;
    if (size < o.minFont) {
      const maxChars = Math.floor(width / (o.minFont * charW));
      if (maxChars < 3) return;
      display = text.slice(0, maxChars - 1) + '…';
      size = o.minFont;
    }
    if (size * (sub ? 2.2 : 1.1) > Math.sqrt(area) * 0.8) return;
    const tx = g.append('text').attr('x', cx).attr('y', cy).attr('font-size', size.toFixed(1))
      .attr('font-weight', o.weight).attr('fill', o.fill).attr('dominant-baseline', 'central');
    if (o.letterSpacing) tx.attr('letter-spacing', (o.letterSpacing * size).toFixed(1));
    if (o.halo) {
      tx.attr('stroke', 'rgba(0,0,0,0.35)').attr('stroke-width', size / 6).attr('paint-order', 'stroke').attr('stroke-linejoin', 'round');
    }
    if (sub) {
      tx.append('tspan').attr('x', cx).attr('dy', -size * 0.45).text(display);
      tx.append('tspan').attr('x', cx).attr('dy', size * 1.1).attr('font-size', (size * 0.78).toFixed(1))
        .attr('font-weight', 400).attr('opacity', 0.85).text(sub);
    } else {
      tx.text(display);
    }
  }

  function innerWidthAt(poly, y) {
    const xs = [];
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
    }
    if (xs.length < 2) return 0;
    return Math.max(...xs) - Math.min(...xs);
  }
})();
