/* Taylor's Toolbox: shared helpers for every tool page.
 *
 * Toolbox.init({
 *   storageKey, sample, filename,
 *   columns: [{ label, placeholder, cls, editable, align }],   // editable → header is an input
 *   options: ['palette', ...],                                  // ids of inputs/selects to persist
 *   generate(tb)                                                // called by Generate / Ctrl+Enter
 * })
 * Expects the standard page skeleton: #data-table, #add-row, #sample, #clear, #generate,
 * #status, #chart, #tooltip, #dl-svg, #dl-png.
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const PALETTES = {
    vivid:   ['#ff595e', '#1982c4', '#8ac926', '#ffca3a', '#6a4c93', '#ff924c', '#52a675', '#f15bb5', '#00bbf9', '#9b5de5'],
    pastel:  ['#ffadad', '#a0c4ff', '#caffbf', '#ffd6a5', '#bdb2ff', '#9bf6ff', '#fdffb6', '#ffc6ff', '#b8e0d2', '#eac4d5'],
    ocean:   ['#023e8a', '#00b4d8', '#2a9d8f', '#0077b6', '#48cae4', '#264653', '#90e0ef', '#03045e', '#0096c7', '#4cc9f0'],
    sunset:  ['#f94144', '#f8961e', '#c9184a', '#f9c74f', '#e76f51', '#ff7b00', '#d62828', '#f3722c', '#ffb703', '#f9844a'],
    forest:  ['#2d6a4f', '#a7c957', '#40916c', '#606c38', '#74c69d', '#386641', '#95d5b2', '#1b4332', '#6a994e', '#52b788'],
    rainbow: null,
    mono:    ['#222831', '#6b7280', '#393e46', '#8a919c', '#4f5660', '#a3a9b3', '#5c6470', '#30353c', '#767d88', '#454b55'],
  };
  const PALETTE_OPTIONS = [
    ['vivid', 'Vivid'], ['pastel', 'Pastel'], ['ocean', 'Ocean'], ['sunset', 'Sunset'],
    ['forest', 'Forest'], ['rainbow', 'Rainbow'], ['mono', 'Monochrome'],
  ];

  function colors(key, n) {
    if (key === 'rainbow') return d3.range(n).map((i) => d3.interpolateRainbow(i / Math.max(n, 1)));
    const p = PALETTES[key] || PALETTES.vivid;
    return d3.range(n).map((i) => {
      if (i < p.length) return p[i];
      const c = d3.hsl(p[i % p.length]); c.h += 25 * Math.floor(i / p.length); return c.formatHex();
    });
  }

  function textColorFor(c) {
    const rgb = d3.rgb(c);
    const lum = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
    return lum > 0.6 ? '#1d1d1f' : '#ffffff';
  }

  const fmt = (v) => (Number.isInteger(v) ? d3.format(',')(v) : d3.format(',.2~f')(v));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (s) => (s === '' || s == null ? NaN : Number(String(s).replace(/[,$%\s]/g, '')));

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  // Accepts 2026-03-14, 14/03/2026 (day first), 14 Mar 2026, Mar 14 2026, 14-Mar-26.
  function parseDate(s) {
    s = String(s || '').trim();
    if (!s) return null;
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return mk(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/))) return mk(yr(+m[3]), +m[2], +m[1]);
    if ((m = s.match(/^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s-,]+(\d{2,4})$/i))) return mk(yr(+m[3]), mon(m[2]), +m[1]);
    if ((m = s.match(/^([a-z]{3})[a-z]*[\s-](\d{1,2}),?[\s-]+(\d{2,4})$/i))) return mk(yr(+m[3]), mon(m[1]), +m[2]);
    return null;
    function yr(y) { return y < 100 ? 2000 + y : y; }
    function mon(t) { return MONTHS.indexOf(t.toLowerCase()) + 1; }
    function mk(y, mo, d) {
      if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
      const dt = new Date(y, mo - 1, d);
      return dt.getMonth() === mo - 1 ? dt : null;
    }
  }

  function init(cfg) {
    const table = $('data-table');
    const thead = table.querySelector('thead');
    const tbody = table.querySelector('tbody');
    const chart = $('chart');
    const tooltip = $('tooltip');
    const status = $('status');
    const cols = cfg.columns;
    let lastSvg = null;

    // ----- palette selects are filled in for every page that has one -----
    const pal = $('palette');
    if (pal && !pal.options.length) {
      PALETTE_OPTIONS.forEach(([v, t]) => pal.add(new Option(t, v)));
    }

    // ----- header -----
    const htr = document.createElement('tr');
    htr.innerHTML = '<th>#</th>' + cols.map((c, i) =>
      `<th class="${c.cls || ''}">${c.editable ? `<input data-h="${i}" value="${esc(c.label)}" aria-label="Column name">` : esc(c.label)}</th>`).join('') + '<th></th>';
    thead.appendChild(htr);
    thead.addEventListener('input', () => { save(); });

    function headers() {
      return cols.map((c, i) => {
        const inp = thead.querySelector(`input[data-h="${i}"]`);
        return inp ? inp.value.trim() || c.label : c.label;
      });
    }
    function setHeaders(h) {
      (h || []).forEach((v, i) => { const inp = thead.querySelector(`input[data-h="${i}"]`); if (inp && v) inp.value = v; });
    }

    // ----- rows -----
    function addRow(values = [], focus = false) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td class="idx"></td>' + cols.map((c, i) =>
        `<td class="${c.cls || ''}"><input data-col="${i}" placeholder="${esc(c.placeholder || '')}"${c.cls && /num|narrow/.test(c.cls) ? ' inputmode="decimal"' : ''}></td>`).join('') +
        '<td class="del"><button type="button" title="Delete row" aria-label="Delete row">×</button></td>';
      const inputs = tr.querySelectorAll('input');
      values.forEach((v, i) => { if (inputs[i]) inputs[i].value = v == null ? '' : v; });
      tbody.appendChild(tr);
      renumber();
      if (focus) inputs[0].focus();
      return tr;
    }
    function renumber() {
      [...tbody.rows].forEach((tr, i) => {
        const cell = tr.cells[0];
        const sw = cell.querySelector('.swatch');
        cell.textContent = i + 1;
        if (sw) cell.prepend(sw);
      });
    }
    function setRows(rows) {
      tbody.innerHTML = '';
      rows.forEach((r) => addRow(r));
      if (!rows.length) addRow();
    }
    // Every row, with its raw values and inputs; fully empty rows are flagged.
    function rows() {
      return [...tbody.rows].map((tr, i) => {
        const inputs = [...tr.querySelectorAll('input')];
        inputs.forEach((x) => x.classList.remove('invalid'));
        const values = inputs.map((x) => x.value.trim());
        return { index: i, tr, inputs, values, empty: values.every((v) => v === '') };
      });
    }

    // ----- persistence -----
    const optIds = cfg.options || [];
    function save() {
      try {
        const opts = {};
        optIds.forEach((id) => { const el = $(id); if (el) opts[id] = el.type === 'checkbox' ? el.checked : el.value; });
        localStorage.setItem(cfg.storageKey, JSON.stringify({
          rows: [...tbody.rows].map((tr) => [...tr.querySelectorAll('input')].map((x) => x.value.trim())),
          headers: headers(), opts,
        }));
      } catch (e) { /* storage unavailable */ }
    }
    function load() {
      try {
        const s = JSON.parse(localStorage.getItem(cfg.storageKey));
        if (!s || !Array.isArray(s.rows)) return false;
        setRows(s.rows);
        setHeaders(s.headers);
        Object.entries(s.opts || {}).forEach(([id, v]) => {
          const el = $(id); if (!el) return;
          if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
        });
        return true;
      } catch (e) { return false; }
    }

    // ----- table interactions -----
    tbody.addEventListener('click', (e) => {
      const btn = e.target.closest('.del button');
      if (!btn) return;
      btn.closest('tr').remove();
      if (!tbody.rows.length) addRow();
      renumber(); save();
    });
    tbody.addEventListener('input', (e) => { e.target.classList.remove('invalid'); save(); });
    table.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.matches('input')) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { generate(); return; }
      if (!e.target.dataset.col) return;
      const col = e.target.dataset.col;
      let next = e.target.closest('tr').nextElementSibling;
      if (!next) next = addRow();
      next.querySelector(`input[data-col="${col}"]`).focus();
    });
    tbody.addEventListener('paste', (e) => {
      if (!e.target.matches('input')) return;
      const text = (e.clipboardData || window.clipboardData).getData('text');
      if (!/[\t\n]/.test(text)) return;
      e.preventDefault();
      const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '');
      const startCol = +e.target.dataset.col;
      let tr = e.target.closest('tr');
      lines.forEach((line, li) => {
        if (li > 0) tr = tr.nextElementSibling || addRow();
        line.split('\t').forEach((val, ci) => {
          const input = tr.querySelector(`input[data-col="${startCol + ci}"]`);
          if (input) input.value = val.trim();
        });
      });
      renumber(); save();
    });

    $('add-row').addEventListener('click', () => { addRow(undefined, true); save(); });
    $('sample').addEventListener('click', () => {
      setRows(cfg.sample.rows.map((r) => r.map(String)));
      if (cfg.sample.headers) setHeaders(cfg.sample.headers);
      save(); generate();
    });
    $('clear').addEventListener('click', () => {
      if (!confirm('Clear all rows?')) return;
      setRows([]); save(); drawEmpty();
    });
    $('generate').addEventListener('click', () => generate());
    optIds.forEach((id) => {
      const el = $(id); if (!el) return;
      el.addEventListener(el.type === 'text' ? 'input' : 'change', () => { save(); if (lastSvg) generate(); });
    });

    // ----- chart helpers -----
    function setStatus(msg, isError = false) {
      status.textContent = msg;
      status.classList.toggle('error', isError);
    }
    function drawEmpty(msg = 'Enter some data on the left and hit <b>Generate</b>.') {
      lastSvg = null;
      chart.innerHTML = `<div class="empty">${msg}</div>`;
    }
    function setSvg(node) {
      chart.innerHTML = '';
      chart.appendChild(node);
      lastSvg = node;
    }
    function errors(list) {
      if (!list.length) return false;
      setStatus(list[0] + (list.length > 1 ? ` (+${list.length - 1} more)` : ''), true);
      return true;
    }
    function invalid(row, col, msg, list) {
      row.inputs[col].classList.add('invalid');
      list.push(`Row ${row.index + 1}: ${msg}`);
    }

    // A new SVG with the shared look, sized w × h.
    function svg(w, h) {
      return d3.create('svg')
        .attr('xmlns', 'http://www.w3.org/2000/svg')
        .attr('viewBox', `0 0 ${w} ${h}`)
        .attr('width', w).attr('height', h)
        .style('width', '100%').style('height', '100%')
        .attr('font-family', 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif');
    }

    function tip(e, html) {
      tooltip.innerHTML = html;
      tooltip.hidden = false;
      const pad = 14;
      let x = e.clientX + pad, y = e.clientY + pad;
      const r = tooltip.getBoundingClientRect();
      if (x + r.width > innerWidth) x = e.clientX - r.width - pad;
      if (y + r.height > innerHeight) y = e.clientY - r.height - pad;
      tooltip.style.left = x + 'px';
      tooltip.style.top = y + 'px';
    }
    function hideTip() { tooltip.hidden = true; }

    function swatch(tr, color) {
      const cell = tr.cells[0];
      let sw = cell.querySelector('.swatch');
      if (color) {
        if (!sw) { sw = document.createElement('span'); sw.className = 'swatch'; cell.prepend(sw); }
        sw.style.background = color;
      } else if (sw) sw.remove();
    }

    // ----- export -----
    function svgString() {
      return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(lastSvg);
    }
    function download(href, name) {
      const a = document.createElement('a');
      a.href = href; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
    }
    $('dl-svg').addEventListener('click', () => {
      if (!lastSvg) return setStatus('Generate a graph first.', true);
      const url = URL.createObjectURL(new Blob([svgString()], { type: 'image/svg+xml' }));
      download(url, cfg.filename + '.svg');
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    $('dl-png').addEventListener('click', () => {
      if (!lastSvg) return setStatus('Generate a graph first.', true);
      const w = +lastSvg.getAttribute('width'), h = +lastSvg.getAttribute('height');
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svgString()], { type: 'image/svg+xml' }));
      img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = w * scale; canvas.height = h * scale;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob((blob) => {
          const purl = URL.createObjectURL(blob);
          download(purl, cfg.filename + '.png');
          setTimeout(() => URL.revokeObjectURL(purl), 1000);
        }, 'image/png');
      };
      img.src = url;
    });

    const tb = {
      rows, headers, setStatus, drawEmpty, setSvg, errors, invalid, svg, tip, hideTip, swatch,
      palette: () => (pal ? pal.value : 'vivid'),
    };

    function generate() {
      try { cfg.generate(tb); } catch (err) {
        console.error(err);
        setStatus('Could not draw this data: ' + err.message, true);
      }
    }

    if (!load()) {
      setRows(cfg.sample.rows.map((r) => r.map(String)));
      if (cfg.sample.headers) setHeaders(cfg.sample.headers);
    }
    generate();
    return tb;
  }

  // Compact numbers: 1,234 → 1.2k, 3,400,000 → 3.4M.
  const short = (v) => {
    const a = Math.abs(v);
    if (a >= 1e9) return d3.format('.3~s')(v).replace('G', 'B');
    if (a >= 1e4) return d3.format('.3~s')(v);
    return fmt(Math.round(v * 100) / 100);
  };

  // Format with a unit such as "$", "m", "%", "$m" or "hrs": currency symbols go in front.
  function withUnit(v, unit, f = fmt) {
    unit = (unit || '').trim();
    const m = unit.match(/^([$£€¥₹]?)(.*)$/);
    const pre = m[1], post = m[2];
    const s = f(Math.abs(v));
    return (v < 0 ? '−' : '') + pre + s + (post ? (/^[%a-zA-Z]{1,2}$/.test(post) ? post : ' ' + post) : '');
  }

  // Darker version of a colour for text on white.
  function ink(c, max = 0.32) { const h = d3.hsl(c); h.l = Math.min(h.l, max); return h.formatHex(); }

  // Spread label y positions so none sit closer than gap (keeps order).
  function spread(ys, gap, lo = -Infinity, hi = Infinity) {
    const idx = ys.map((y, i) => i).sort((a, b) => ys[a] - ys[b]);
    const out = ys.slice();
    for (let pass = 0; pass < 60; pass++) {
      let moved = false;
      for (let k = 1; k < idx.length; k++) {
        const a = idx[k - 1], b = idx[k];
        const d = out[b] - out[a];
        if (d < gap) { const s = (gap - d) / 2; out[a] -= s; out[b] += s; moved = true; }
      }
      idx.forEach((i) => { out[i] = Math.max(lo, Math.min(hi, out[i])); });
      if (!moved) break;
    }
    return out;
  }

  // Small seeded random generator for sample data.
  function rng(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  window.Toolbox = { init, colors, textColorFor, fmt, esc, num, parseDate, PALETTES, short, withUnit, ink, spread, rng };
})();
