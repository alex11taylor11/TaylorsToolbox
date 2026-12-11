/* Roadmap Timeline: workstream swimlanes with progress bars, milestones and a today line. */
(function () {
  'use strict';
  const { colors, fmt, esc, num, parseDate } = Toolbox;

  const SAMPLE = {
    rows: [
      ['Discovery', 'Customer interviews', '2026-10-05', '2026-11-13', 100],
      ['Discovery', 'Market sizing', '2026-10-19', '2026-11-27', 100],
      ['Discovery', 'Problem framing sign-off', '2026-11-30', '', ''],
      ['Design', 'Concept prototypes', '2026-11-16', '2027-01-15', 60],
      ['Design', 'Usability testing', '2027-01-11', '2027-02-12', 0],
      ['Design', 'Design system v1', '2027-02-01', '2027-03-26', 0],
      ['Build', 'Platform foundations', '2026-12-01', '2027-02-26', 15],
      ['Build', 'Core features', '2027-02-01', '2027-04-30', 0],
      ['Build', 'Integrations', '2027-03-15', '2027-05-14', 0],
      ['Build', 'Code freeze', '2027-05-21', '', ''],
      ['Launch', 'Beta programme', '2027-04-19', '2027-05-28', 0],
      ['Launch', 'Marketing campaign', '2027-05-03', '2027-06-25', 0],
      ['Launch', 'Go live', '2027-06-07', '', ''],
    ],
  };

  const W = 1000;
  const LABEL_W = 220;
  const PAD_R = 40;
  const TOP = 70;
  const ROW_H = 36;
  const LANE_H = 36;
  const DAY = 864e5;

  Toolbox.init({
    storageKey: 'toolbox-roadmap-v1',
    filename: 'roadmap',
    sample: SAMPLE,
    slide: {
      title: "Discovery is complete; Build is now the critical path to a June go-live",
      subtitle: "Programme roadmap by workstream, October 2026 – June 2027",
      source: 'Source: sample data',
    },
    columns: [
      { label: 'Workstream', placeholder: 'e.g. Build' },
      { label: 'Item', placeholder: 'e.g. Core features' },
      { label: 'Start', placeholder: 'YYYY-MM-DD', cls: 'date' },
      { label: 'End', placeholder: '◆ milestone', cls: 'date' },
      { label: '% done', placeholder: '0', cls: 'narrow num' },
    ],
    options: ['palette', 'scale', 'show-today', 'show-pct'],
    generate,
  });

  function generate(tb) {
    const errs = [];
    const items = [];
    tb.rows().forEach((r) => {
      if (r.empty) return;
      const [lane, name, s, e, p] = r.values;
      if (!name) return tb.invalid(r, 1, 'Item name is required', errs);
      const start = parseDate(s);
      if (!start) return tb.invalid(r, 2, 'Start date not recognised', errs);
      let end = e ? parseDate(e) : null;
      if (e && !end) return tb.invalid(r, 3, 'End date not recognised', errs);
      if (end && end < start) return tb.invalid(r, 3, 'End is before Start', errs);
      let pct = p === '' ? 0 : num(p);
      if (!(pct >= 0 && pct <= 100)) return tb.invalid(r, 4, '% done must be 0–100', errs);
      const milestone = !end || +end === +start;
      items.push({ row: r, lane: lane || 'General', name, start, end: milestone ? start : end, pct, milestone });
    });
    if (tb.errors(errs)) return;
    if (!items.length) { tb.setStatus('Add at least one item with a start date.', true); tb.drawEmpty(); return; }

    // lanes in order of first appearance
    const laneNames = [...new Set(items.map((d) => d.lane))];
    const pal = colors(tb.palette(), laneNames.length);
    const laneColor = new Map(laneNames.map((l, i) => [l, pal[i]]));
    items.forEach((d) => tb.swatch(d.row.tr, laneColor.get(d.lane)));

    // vertical layout
    let y = TOP;
    const lanes = laneNames.map((name) => {
      const its = items.filter((d) => d.lane === name);
      const lane = { name, y0: y, color: laneColor.get(name) };
      y += LANE_H;
      its.forEach((d) => { d.y = y + ROW_H / 2; y += ROW_H; });
      lane.y1 = y;
      y += 10;
      return lane;
    });
    const H = y + 20;

    // time scale with a little breathing room
    let t0 = d3.min(items, (d) => d.start), t1 = d3.max(items, (d) => d.end);
    const span = Math.max(+t1 - +t0, 14 * DAY);
    t0 = new Date(+t0 - span * 0.03); t1 = new Date(+t1 + span * 0.05);
    const x = d3.scaleTime().domain([t0, t1]).range([LABEL_W + 20, W - PAD_R]);
    const days = (+t1 - +t0) / DAY;
    let scale = document.getElementById('scale').value;
    if (scale === 'auto') scale = days < 75 ? 'week' : days > 600 ? 'quarter' : 'month';

    const svg = tb.svg(W, H);
    svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#fff');

    // lane bands and headers
    const g = svg.append('g');
    lanes.forEach((l, i) => {
      const c = d3.hsl(l.color);
      const tint = d3.hsl(c.h, Math.min(c.s, 0.7), 0.965);
      g.append('rect').attr('x', 0).attr('y', l.y0).attr('width', W).attr('height', l.y1 - l.y0)
        .attr('fill', tint.formatHex());
      g.append('rect').attr('x', 0).attr('y', l.y0).attr('width', 6).attr('height', l.y1 - l.y0).attr('fill', l.color);
      g.append('text').attr('x', 20).attr('y', l.y0 + LANE_H / 2 + 1).attr('dominant-baseline', 'central')
        .attr('font-size', 15).attr('font-weight', 800).attr('letter-spacing', 1.2)
        .attr('fill', darker(l.color)).text(l.name.toUpperCase());
    });

    // time grid
    const interval = scale === 'week' ? d3.timeMonday : scale === 'quarter' ? d3.timeMonth.every(3) : d3.timeMonth;
    const ticks = interval.range(interval.floor(t0), t1).filter((t) => t >= t0);
    const label = scale === 'week' ? d3.timeFormat('%-d %b')
      : scale === 'quarter' ? (t) => `Q${Math.floor(t.getMonth() / 3) + 1} ${t.getFullYear()}`
      : (t) => (t.getMonth() === 0 || t === ticks[0] ? d3.timeFormat('%b %Y')(t) : d3.timeFormat('%b')(t));
    const grid = svg.append('g');
    ticks.forEach((t, i) => {
      const tx = x(t);
      grid.append('line').attr('x1', tx).attr('x2', tx).attr('y1', TOP - 26).attr('y2', H - 20)
        .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.08);
      const next = ticks[i + 1] ? x(ticks[i + 1]) : x(t1);
      if (next - tx > 28) {
        grid.append('text').attr('x', tx + 6).attr('y', TOP - 12).attr('font-size', 13.5).attr('font-weight', 600)
          .attr('fill', '#6b6b72').text(label(t));
      }
    });
    svg.append('line').attr('x1', LABEL_W + 10).attr('x2', W - 10).attr('y1', TOP - 0.5).attr('y2', TOP - 0.5)
      .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.25);

    // item labels
    const showPct = document.getElementById('show-pct').checked;
    const lbl = svg.append('g').attr('font-size', 15);
    items.forEach((d) => {
      lbl.append('text').attr('x', 30).attr('y', d.y).attr('dominant-baseline', 'central')
        .attr('fill', '#1d1d1f').attr('font-weight', d.milestone ? 700 : 500)
        .text(truncate(d.name, 24));
    });

    // bars & milestones
    const marks = svg.append('g');
    items.forEach((d) => {
      const color = laneColor.get(d.lane);
      const mg = marks.append('g').attr('class', 'mark-hover').style('cursor', 'default')
        .on('mousemove', (e) => tb.tip(e, tipHtml(d)))
        .on('mouseleave', tb.hideTip);
      if (d.milestone) {
        const s = 11, cx = x(d.start);
        mg.append('path').attr('d', `M${cx},${d.y - s}L${cx + s},${d.y}L${cx},${d.y + s}L${cx - s},${d.y}Z`)
          .attr('fill', color).attr('stroke', '#fff').attr('stroke-width', 2);
        mg.append('text').attr('x', cx + s + 6).attr('y', d.y).attr('dominant-baseline', 'central')
          .attr('font-size', 13).attr('font-weight', 600).attr('fill', darker(color))
          .text(d3.timeFormat('%-d %b')(d.start));
        return;
      }
      const x0 = x(d.start), x1 = Math.max(x(d.end), x0 + 4), h = ROW_H - 12;
      const id = 'clip-' + d.row.index;
      mg.append('clipPath').attr('id', id).append('rect')
        .attr('x', x0).attr('y', d.y - h / 2).attr('width', x1 - x0).attr('height', h).attr('rx', h / 2);
      const c = d3.hsl(color);
      mg.append('rect').attr('x', x0).attr('y', d.y - h / 2).attr('width', x1 - x0).attr('height', h)
        .attr('rx', h / 2).attr('fill', d3.hsl(c.h, c.s, Math.max(c.l, 0.82)).formatHex());
      if (d.pct > 0) {
        mg.append('rect').attr('clip-path', `url(#${id})`)
          .attr('x', x0).attr('y', d.y - h / 2).attr('width', (x1 - x0) * d.pct / 100).attr('height', h)
          .attr('fill', color);
      }
      mg.append('rect').attr('x', x0).attr('y', d.y - h / 2).attr('width', x1 - x0).attr('height', h)
        .attr('rx', h / 2).attr('fill', 'none').attr('stroke', color).attr('stroke-width', 1.5);
      if (showPct) {
        const t = `${Math.round(d.pct)}%`;
        const inside = x1 - x0 > 58;
        mg.append('text').attr('y', d.y).attr('dominant-baseline', 'central').attr('font-size', 12.5)
          .attr('font-weight', 700)
          .attr('x', inside ? x1 - 10 : x1 + 6).attr('text-anchor', inside ? 'end' : 'start')
          .attr('fill', inside ? (d.pct >= 85 ? Toolbox.textColorFor(color) : darker(color)) : '#6b6b72')
          .text(d.pct >= 100 ? '✓ Done' : t);
      }
    });

    // today
    const today = new Date();
    if (document.getElementById('show-today').checked && today >= t0 && today <= t1) {
      const tx = x(today);
      svg.append('line').attr('x1', tx).attr('x2', tx).attr('y1', TOP - 30).attr('y2', H - 14)
        .attr('stroke', '#e5383b').attr('stroke-width', 2).attr('stroke-dasharray', '5 4');
      const tg = svg.append('g').attr('transform', `translate(${tx},${TOP - 44})`);
      tg.append('rect').attr('x', -26).attr('y', -11).attr('width', 52).attr('height', 22).attr('rx', 11).attr('fill', '#e5383b');
      tg.append('text').attr('text-anchor', 'middle').attr('dominant-baseline', 'central').attr('font-size', 11.5)
        .attr('font-weight', 700).attr('fill', '#fff').text('Today');
    }

    tb.setSvg(svg.node());
    const ms = items.filter((d) => d.milestone).length;
    const done = d3.mean(items.filter((d) => !d.milestone), (d) => d.pct);
    tb.setStatus(`${lanes.length} workstreams · ${items.length - ms} items · ${ms} milestones` +
      (done != null ? ` · ${Math.round(done)}% done on average` : ''));
  }

  function tipHtml(d) {
    const f = d3.timeFormat('%a %-d %b %Y');
    if (d.milestone) {
      return `<div class="path">${esc(d.lane)} · milestone</div><div><b>${esc(d.name)}</b></div><div class="val">${f(d.start)}</div>`;
    }
    const days = Math.round((+d.end - +d.start) / DAY) + 1;
    return `<div class="path">${esc(d.lane)}</div><div><b>${esc(d.name)}</b></div>` +
      `<div class="row"><span>Start</span><span>${f(d.start)}</span></div>` +
      `<div class="row"><span>End</span><span>${f(d.end)}</span></div>` +
      `<div class="row"><span>Duration</span><span>${days < 21 ? days + ' days' : fmt(Math.round(days / 7 * 10) / 10) + ' weeks'}</span></div>` +
      `<div class="row"><span>Done</span><span>${Math.round(d.pct)}%</span></div>`;
  }

  function darker(c) { const h = d3.hsl(c); h.l = Math.min(h.l, 0.32); return h.formatHex(); }
  function truncate(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }
})();
