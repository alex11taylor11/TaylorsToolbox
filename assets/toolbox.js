/* Taylor's Toolbox: shared helpers for every tool page.
 *
 * Toolbox.init({
 *   storageKey, sample, filename,
 *   slide: { title, subtitle, source },                          // sample slide text
 *   columns: [{ label, placeholder, cls, editable }],             // editable → header is an input
 *   options: ['palette', ...],                                    // ids of inputs/selects to persist
 *   generate(tb)                                                  // called by Generate / Ctrl+Enter
 * })
 * Expects the standard page skeleton: #data-table, #add-row, #sample, #clear, #generate,
 * #status, #chart, #tooltip, #dl-svg, #dl-png. The slide text fields, brand picker and
 * Present button are added here, so every tool gets them.
 *
 * Also used on the home page (without d3) for the brand theme manager.
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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

  // =====================================================================
  // Tables live in sessionStorage, so they are wiped when the browser (or tab) is closed.
  // Remove any tables left in localStorage by older versions of the toolbox.
  try {
    Object.keys(localStorage).forEach((k) => {
      if (/^toolbox-[a-z]+-v1$/.test(k) || k === 'voronoi-treegraph-v1') localStorage.removeItem(k);
    });
  } catch (e) { /* storage unavailable */ }

  // Brand themes: shared by every tool (stored once per browser)
  // =====================================================================
  const BRAND_KEY = 'toolbox-brands-v1';
  const DEFAULT_FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const FONTS = [
    ['system', 'System (default)', DEFAULT_FONT],
    ['arial', 'Arial / Helvetica', 'Arial, Helvetica, sans-serif'],
    ['calibri', 'Calibri', 'Calibri, Carlito, "Segoe UI", sans-serif'],
    ['segoe', 'Segoe UI', '"Segoe UI", system-ui, sans-serif'],
    ['verdana', 'Verdana', 'Verdana, Geneva, sans-serif'],
    ['trebuchet', 'Trebuchet MS', '"Trebuchet MS", "Lucida Grande", sans-serif'],
    ['georgia', 'Georgia (serif)', 'Georgia, "Times New Roman", serif'],
    ['garamond', 'Garamond (serif)', 'Garamond, "EB Garamond", Georgia, serif'],
    ['custom', 'Other font installed on this computer…', null],
  ];
  const PRESETS = [
    { id: 'p-midnight', name: 'Midnight & Coral', colors: ['#14213d', '#fca311', '#e85d75', '#2ec4b6', '#7b8cde', '#9a8c98'], font: 'system', ink: '#14213d' },
    { id: 'p-corporate', name: 'Corporate Blue', colors: ['#0b3d91', '#1e88e5', '#00acc1', '#7cb342', '#fdd835', '#8e99a8'], font: 'arial', ink: '#0b2a5b' },
    { id: 'p-forest', name: 'Forest & Gold', colors: ['#1b4332', '#d4a373', '#52b788', '#bc6c25', '#95d5b2', '#606c38'], font: 'georgia', ink: '#1b4332' },
  ];

  function brandState() {
    try {
      const s = JSON.parse(localStorage.getItem(BRAND_KEY));
      if (s && Array.isArray(s.themes)) return s;
    } catch (e) { /* ignore */ }
    return { themes: PRESETS.map((p) => ({ ...p })), active: null };
  }
  function saveBrandState(s) { try { localStorage.setItem(BRAND_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }
  function brand() {
    const s = brandState();
    return s.themes.find((t) => t.id === s.active) || null;
  }
  function fontStackOf(t) {
    if (!t) return DEFAULT_FONT;
    if (t.font === 'custom' && t.fontCustom) return `"${t.fontCustom.replace(/"/g, '')}", ${DEFAULT_FONT}`;
    const f = FONTS.find((x) => x[0] === t.font);
    return (f && f[2]) || DEFAULT_FONT;
  }
  const fontStack = () => fontStackOf(brand());
  const fontLabel = (t) => (t.font === 'custom' ? t.fontCustom || 'Custom font' : ((FONTS.find((f) => f[0] === t.font) || [])[1] || 'System'));
  const parseHexes = (text) => (String(text).match(/#?\b[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) || [])
    .map((h) => (h[0] === '#' ? h : '#' + h).toLowerCase())
    .map((h) => (h.length === 4 ? '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h));

  // ----- manager dialog (works on any page; no d3 needed) -----
  function openBrands(onDone) {
    injectBrandStyles();
    let state = brandState();
    let editing = null;   // theme being edited (copy)
    const dlg = document.createElement('dialog');
    dlg.className = 'tb-brands';
    document.body.appendChild(dlg);

    function swatches(cols) { return cols.map((c) => `<i style="background:${c}"></i>`).join(''); }
    function renderList() {
      dlg.innerHTML = `
        <form method="dialog" class="tb-head"><h2>Brand themes</h2><button class="tb-x" aria-label="Close">×</button></form>
        <p class="tb-lede">A brand theme sets the colours and font of every chart and slide title, across all tools. Pick one to use it, or create one from a client's brand colours.</p>
        <div class="tb-list">
          <label class="tb-item ${state.active ? '' : 'on'}"><input type="radio" name="tb-active" value="" ${state.active ? '' : 'checked'}>
            <span class="tb-name">Toolbox default<small>Use each tool's palette picker</small></span><span class="tb-sw">${swatches(PALETTES.vivid.slice(0, 6))}</span></label>
          ${state.themes.map((t) => `
          <label class="tb-item ${state.active === t.id ? 'on' : ''}"><input type="radio" name="tb-active" value="${esc(t.id)}" ${state.active === t.id ? 'checked' : ''}>
            <span class="tb-name" style="font-family:${esc(fontStackOf(t))}">${esc(t.name)}<small>${esc(fontLabel(t))}</small></span>
            <span class="tb-sw">${swatches(t.colors.slice(0, 8))}</span>
            <button type="button" class="tb-edit" data-id="${esc(t.id)}">Edit</button></label>`).join('')}
        </div>
        <div class="tb-actions"><button type="button" class="tb-new">+ New brand theme</button><span></span><button type="button" class="tb-done tb-primary">Done</button></div>`;
      dlg.querySelectorAll('input[name="tb-active"]').forEach((r) => r.addEventListener('change', () => {
        state.active = r.value || null; saveBrandState(state); renderList();
      }));
      dlg.querySelectorAll('.tb-edit').forEach((b) => b.addEventListener('click', (e) => {
        e.preventDefault();
        editing = { ...state.themes.find((t) => t.id === b.dataset.id) };
        renderEdit();
      }));
      dlg.querySelector('.tb-new').addEventListener('click', () => {
        editing = { id: 'b' + Date.now().toString(36), name: '', colors: [], font: 'system', ink: '', isNew: true };
        renderEdit();
      });
      dlg.querySelector('.tb-done').addEventListener('click', () => dlg.close());
    }
    function renderEdit() {
      const t = editing;
      dlg.innerHTML = `
        <form method="dialog" class="tb-head"><h2>${t.isNew ? 'New brand theme' : 'Edit brand theme'}</h2><button class="tb-x" aria-label="Close">×</button></form>
        <label class="tb-field">Name<input id="tb-name" value="${esc(t.name)}" placeholder="e.g. Client name"></label>
        <label class="tb-field">Colours <small>Paste hex codes in any format, e.g. from a brand guide: #0B3D91, 1E88E5 …  The first colour is the main one.</small>
          <textarea id="tb-colors" rows="2" placeholder="#0b3d91, #1e88e5, #00acc1, #7cb342">${esc(t.colors.join(', '))}</textarea></label>
        <div class="tb-sw tb-preview" id="tb-sw"></div>
        <div class="tb-row">
          <label class="tb-field">Font<select id="tb-font">${FONTS.map(([v, n]) => `<option value="${v}" ${t.font === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
          <label class="tb-field" id="tb-custom-wrap">Font name<input id="tb-custom" value="${esc(t.fontCustom || '')}" placeholder="e.g. Montserrat"></label>
          <label class="tb-field">Title colour<input id="tb-ink" value="${esc(t.ink || '')}" placeholder="auto"></label>
        </div>
        <div class="tb-sample" id="tb-sample"><b>Benefits are tracking 10% behind plan</b><span>Cumulative benefits realised vs business case</span></div>
        <p class="tb-note">The font must be installed on the computer you present from, or it falls back to the system font.</p>
        <div class="tb-actions">${t.isNew ? '' : '<button type="button" class="tb-del">Delete</button>'}<span></span>
          <button type="button" class="tb-cancel">Cancel</button><button type="button" class="tb-save tb-primary">Save & use</button></div>`;
      const upd = () => {
        const cols = parseHexes($('tb-colors').value);
        $('tb-sw').innerHTML = cols.length ? swatches(cols) : '<em>No colours found yet</em>';
        $('tb-custom-wrap').style.display = $('tb-font').value === 'custom' ? '' : 'none';
        const tmp = { font: $('tb-font').value, fontCustom: $('tb-custom').value.trim() };
        const ink = parseHexes($('tb-ink').value)[0] || autoInk(cols);
        const s = $('tb-sample');
        s.style.fontFamily = fontStackOf(tmp);
        s.style.borderColor = cols[0] || '#5b4bff';
        s.querySelector('b').style.color = ink;
      };
      ['tb-colors', 'tb-font', 'tb-custom', 'tb-ink'].forEach((id) => $(id).addEventListener('input', upd));
      upd();
      dlg.querySelector('.tb-cancel').addEventListener('click', () => { editing = null; renderList(); });
      const del = dlg.querySelector('.tb-del');
      if (del) del.addEventListener('click', () => {
        if (!confirm(`Delete the "${t.name}" theme?`)) return;
        state.themes = state.themes.filter((x) => x.id !== t.id);
        if (state.active === t.id) state.active = null;
        saveBrandState(state); editing = null; renderList();
      });
      dlg.querySelector('.tb-save').addEventListener('click', () => {
        const cols = parseHexes($('tb-colors').value);
        const name = $('tb-name').value.trim();
        if (!name) { $('tb-name').focus(); $('tb-name').classList.add('tb-bad'); return; }
        if (!cols.length) { $('tb-colors').focus(); $('tb-colors').classList.add('tb-bad'); return; }
        const theme = { id: t.id, name, colors: cols, font: $('tb-font').value, fontCustom: $('tb-custom').value.trim(), ink: parseHexes($('tb-ink').value)[0] || '' };
        const i = state.themes.findIndex((x) => x.id === t.id);
        if (i >= 0) state.themes[i] = theme; else state.themes.push(theme);
        state.active = t.id;
        saveBrandState(state); editing = null; renderList();
      });
    }
    dlg.addEventListener('close', () => { dlg.remove(); if (onDone) onDone(); });
    renderList();
    dlg.showModal();
  }

  // Darkest brand colour (or near-black) for titles.
  function autoInk(cols) {
    const lum = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
    const dark = (cols || []).filter((c) => lum(c) < 70).sort((a, b) => lum(a) - lum(b));
    return dark[0] || '#1d1d1f';
  }
  const brandInk = (t) => (t ? t.ink || autoInk(t.colors) : '#1d1d1f');

  let brandStylesDone = false;
  function injectBrandStyles() {
    if (brandStylesDone) return;
    brandStylesDone = true;
    const css = document.createElement('style');
    css.textContent = `
      dialog.tb-brands { border: none; border-radius: 16px; padding: 22px 24px 20px; width: min(620px, 94vw);
        box-shadow: 0 30px 80px rgba(0,0,0,.3); font: 14px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1d1d1f; }
      dialog.tb-brands::backdrop { background: rgba(20,20,24,.45); }
      .tb-head { display: flex; justify-content: space-between; align-items: center; margin: 0 0 4px; }
      .tb-head h2 { margin: 0; font-size: 20px; letter-spacing: -.01em; }
      .tb-x { border: none; background: none; font-size: 24px; line-height: 1; cursor: pointer; color: #9a9aa0; padding: 4px 8px; }
      .tb-lede, .tb-note { color: #6b6b72; font-size: 13px; margin: 2px 0 14px; }
      .tb-note { margin: 10px 0 0; }
      .tb-list { display: flex; flex-direction: column; gap: 8px; max-height: 50vh; overflow: auto; }
      .tb-item { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1.5px solid #e3e1dc; border-radius: 12px; cursor: pointer; }
      .tb-item.on { border-color: #5b4bff; background: #f6f5ff; }
      .tb-item input { accent-color: #5b4bff; }
      .tb-name { flex: 1; font-weight: 700; display: flex; flex-direction: column; }
      .tb-name small { font-weight: 400; color: #6b6b72; font-size: 12px; }
      .tb-sw { display: flex; gap: 3px; flex-wrap: wrap; }
      .tb-sw i { width: 18px; height: 18px; border-radius: 5px; display: block; }
      .tb-preview { min-height: 22px; margin: -4px 0 12px; } .tb-preview em { color: #9a9aa0; font-size: 12.5px; }
      .tb-edit, .tb-actions button { font: inherit; font-size: 13px; padding: 6px 12px; border-radius: 8px; border: 1px solid #e3e1dc; background: #fff; cursor: pointer; }
      .tb-actions { display: flex; gap: 8px; margin-top: 16px; align-items: center; } .tb-actions span { flex: 1; }
      .tb-actions .tb-primary { background: #5b4bff; color: #fff; border-color: #5b4bff; font-weight: 600; padding: 7px 16px; }
      .tb-del { color: #d0384b; }
      .tb-field { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; margin-bottom: 12px; flex: 1; }
      .tb-field small { font-weight: 400; color: #6b6b72; font-size: 12px; }
      .tb-field input, .tb-field textarea, .tb-field select { font: inherit; font-weight: 400; font-size: 14px; padding: 7px 9px; border: 1px solid #e3e1dc; border-radius: 8px; }
      .tb-field .tb-bad, .tb-bad { border-color: #d0384b; background: #fff3f4; }
      .tb-row { display: flex; gap: 12px; }
      .tb-sample { border-left: 5px solid #5b4bff; padding: 8px 14px; background: #faf9f7; border-radius: 0 8px 8px 0; display: flex; flex-direction: column; }
      .tb-sample b { font-size: 19px; } .tb-sample span { color: #6b6b72; font-size: 13.5px; }`;
    document.head.appendChild(css);
  }

  // =====================================================================
  // Colours, numbers and dates
  // =====================================================================
  function colors(key, n) {
    const b = brand();
    if (b && b.colors.length) return rotate(b.colors, n);
    if (key === 'rainbow') return d3.range(n).map((i) => d3.interpolateRainbow(i / Math.max(n, 1)));
    return rotate(PALETTES[key] || PALETTES.vivid, n);
  }
  function rotate(p, n) {
    return d3.range(n).map((i) => {
      if (i < p.length) return p[i];
      const c = d3.hsl(p[i % p.length]); c.h += 25 * Math.floor(i / p.length); c.l = Math.max(0.2, Math.min(0.8, c.l + (Math.floor(i / p.length) % 2 ? 0.12 : -0.08)));
      return c.formatHex();
    });
  }

  function textColorFor(c) {
    const rgb = d3.rgb(c);
    const lum = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
    return lum > 0.6 ? '#1d1d1f' : '#ffffff';
  }

  const fmt = (v) => (Number.isInteger(v) ? d3.format(',')(v) : d3.format(',.2~f')(v));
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

  // =====================================================================
  // Tool page
  // =====================================================================
  function init(cfg) {
    const table = $('data-table');
    const thead = table.querySelector('thead');
    const tbody = table.querySelector('tbody');
    const chart = $('chart');
    const tooltip = $('tooltip');
    const status = $('status');
    const cols = cfg.columns;
    const toolId = (location.pathname.match(/tools\/([^/]+)/) || [])[1] || cfg.filename;
    const presenting = new URLSearchParams(location.search).has('present');
    let lastSvg = null;     // the framed slide (what is shown and exported)
    let chartNode = null;   // the tool's own chart, inside the frame

    if (presenting) {
      document.documentElement.classList.add('presenting');
      document.body.classList.add('presenting');
      // hand navigation keys to the presenter window around this page
      document.addEventListener('keydown', (e) => {
        if (e.target.matches && e.target.matches('input, textarea, select')) return;
        if (['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Escape', 'f', 'F', 'Home', 'End'].includes(e.key)) {
          e.preventDefault();
          window.parent.postMessage({ toolboxKey: e.key }, '*');
        }
      });
    }

    // ----- extra UI shared by every tool -----
    const tools = document.querySelector('.graph-tools');
    tools.insertAdjacentHTML('afterbegin',
      `<label class="brand-pick" title="Brand theme for all charts"><span>Brand</span><select id="brand-select"></select></label>` +
      `<a class="present-btn" id="present" href="../../present.html#${esc(toolId)}" title="Present full screen (P)">▶ Present</a>`);
    const genBar = document.querySelector('.generate-bar');
    genBar.insertAdjacentHTML('beforebegin', `
      <details class="slide-text" open>
        <summary>Slide title &amp; takeaway <span class="hint">shown on the chart and in downloads</span></summary>
        <input id="slide-title" placeholder="Headline: the so-what, e.g. “Benefits are 10% behind plan”" aria-label="Headline">
        <div class="slide-row">
          <input id="slide-subtitle" placeholder="Subtitle: what the chart shows" aria-label="Subtitle">
          <input id="slide-source" placeholder="Source / note, e.g. Finance, Nov 2026" aria-label="Source or note">
        </div>
      </details>`);
    const slideIds = ['slide-title', 'slide-subtitle', 'slide-source'];
    const slide = () => ({ title: $('slide-title').value.trim(), subtitle: $('slide-subtitle').value.trim(), source: $('slide-source').value.trim() });
    function setSlide(s) { s = s || {}; $('slide-title').value = s.title || ''; $('slide-subtitle').value = s.subtitle || ''; $('slide-source').value = s.source || ''; }
    let frameTimer = null;
    slideIds.forEach((id) => $(id).addEventListener('input', () => {
      save();
      clearTimeout(frameTimer);
      frameTimer = setTimeout(() => { if (chartNode) showFrame(); }, 120);
    }));

    // ----- palette select + brand picker -----
    const pal = $('palette');
    if (pal && !pal.options.length) PALETTE_OPTIONS.forEach(([v, t]) => pal.add(new Option(t, v)));
    let palChoice = pal ? pal.value : null;
    const brandSel = $('brand-select');
    function fillBrands() {
      const s = brandState();
      brandSel.innerHTML = '';
      brandSel.add(new Option('Toolbox default', ''));
      s.themes.forEach((t) => brandSel.add(new Option(t.name, t.id)));
      brandSel.add(new Option('Manage brand themes…', '__manage'));
      brandSel.value = s.active || '';
      brandSel.closest('.brand-pick').classList.toggle('on', !!s.active);
      // with a brand active, its colours replace the palette picker
      if (pal) {
        const b = brand();
        let opt = pal.querySelector('option[value="__brand"]');
        if (b) {
          if (!opt) { opt = new Option('Brand colours', '__brand'); pal.insertBefore(opt, pal.firstChild); }
          if (pal.value !== '__brand') palChoice = pal.value;
          pal.value = '__brand'; pal.disabled = true; pal.title = 'Using the colours of the brand theme ' + b.name;
        } else {
          if (opt) opt.remove();
          pal.disabled = false; pal.title = '';
          if (palChoice) pal.value = palChoice;
        }
      }
    }
    brandSel.addEventListener('change', () => {
      if (brandSel.value === '__manage') {
        brandSel.value = brandState().active || '';
        openBrands(() => { fillBrands(); generate(); });
        return;
      }
      const s = brandState(); s.active = brandSel.value || null; saveBrandState(s);
      fillBrands(); generate();
    });
    // another tab changed the brand
    window.addEventListener('storage', (e) => { if (e.key === BRAND_KEY) { fillBrands(); generate(); } });
    fillBrands();
    document.addEventListener('keydown', (e) => {
      if (presenting || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.matches('input, textarea, select') || document.querySelector('dialog[open]')) return;
      if (e.key === 'p' || e.key === 'P') { location.href = $('present').href; }
    });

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
        optIds.forEach((id) => {
          const el = $(id); if (!el) return;
          if (id === 'palette') { opts[id] = el.value === '__brand' ? palChoice : el.value; return; }
          opts[id] = el.type === 'checkbox' ? el.checked : el.value;
        });
        sessionStorage.setItem(cfg.storageKey, JSON.stringify({
          rows: [...tbody.rows].map((tr) => [...tr.querySelectorAll('input')].map((x) => x.value.trim())),
          headers: headers(), opts, slide: slide(),
        }));
      } catch (e) { /* storage unavailable */ }
    }
    function load() {
      try {
        const s = JSON.parse(sessionStorage.getItem(cfg.storageKey));
        if (!s || !Array.isArray(s.rows)) return false;
        setRows(s.rows);
        setHeaders(s.headers);
        setSlide(s.slide);
        // older Voronoi saves kept options at the top level
        const opts = s.opts || { palette: s.palette, labels: s.labels, 'show-values': s.showValues };
        Object.entries(opts).forEach(([id, v]) => {
          const el = $(id); if (!el || v == null) return;
          if (id === 'palette') { palChoice = v; if (!brand()) el.value = v; return; }
          if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
        });
        return true;
      } catch (e) { return false; }
    }
    function loadSample() {
      setRows(cfg.sample.rows.map((r) => r.map(String)));
      if (cfg.sample.headers) setHeaders(cfg.sample.headers);
      setSlide(cfg.slide);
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
    $('sample').addEventListener('click', () => { loadSample(); save(); generate(); });
    $('clear').addEventListener('click', () => {
      if (!confirm('Clear all rows and the slide text?')) return;
      setRows([]); setSlide({}); save(); drawEmpty();
    });
    $('generate').addEventListener('click', () => generate());
    optIds.forEach((id) => {
      const el = $(id); if (!el) return;
      el.addEventListener(el.type === 'text' ? 'input' : 'change', () => {
        if (id === 'palette' && el.value !== '__brand') palChoice = el.value;
        save(); if (lastSvg) generate();
      });
    });

    // ----- chart helpers -----
    function setStatus(msg, isError = false) {
      status.textContent = msg;
      status.classList.toggle('error', isError);
    }
    function drawEmpty(msg = 'Enter some data on the left and hit <b>Generate</b>.') {
      lastSvg = null; chartNode = null;
      chart.innerHTML = `<div class="empty">${msg}</div>`;
    }
    function setSvg(node) {
      chartNode = node;
      showFrame();
    }
    // Wrap the chart in a slide: accent bar, headline, subtitle above; source below.
    function showFrame() {
      const W = +chartNode.getAttribute('width'), H = +chartNode.getAttribute('height');
      const k = W / 1000;
      const s = slide();
      const b = brand();
      const ink = brandInk(b);
      const accent = b ? b.colors[0] : '#5b4bff';
      const pad = 44 * k;
      const tSize = 34 * k, sSize = 18.5 * k, fSize = 14 * k;
      const maxW = W - pad * 2;
      const tLines = wrap(s.title, maxW / (tSize * 0.5), 2);
      const sLines = wrap(s.subtitle, maxW / (sSize * 0.5), 2);
      const hasHead = tLines.length || sLines.length;
      let y = hasHead ? pad + 6 * k : 0;
      const head = [];
      if (hasHead) {
        head.push({ type: 'bar', y });
        y += 14 * k;
        tLines.forEach((l) => { y += tSize * 1.12; head.push({ type: 't', y, text: l }); });
        if (tLines.length && sLines.length) y += 6 * k;
        sLines.forEach((l) => { y += sSize * 1.3; head.push({ type: 's', y, text: l }); });
        y += 10 * k;
      }
      const headH = y;
      const footH = s.source ? fSize * 2.6 + 6 * k : 0;
      const FH = headH + H + footH;

      const root = d3.create('svg')
        .attr('xmlns', 'http://www.w3.org/2000/svg')
        .attr('viewBox', `0 0 ${W} ${FH}`)
        .attr('width', W).attr('height', FH)
        .style('width', '100%').style('height', '100%')
        .attr('font-family', fontStack());
      root.append('rect').attr('width', W).attr('height', FH).attr('fill', '#fff');
      const g = root.append('g').attr('class', 'slide-head');
      head.forEach((h) => {
        if (h.type === 'bar') g.append('rect').attr('x', pad).attr('y', h.y).attr('width', 54 * k).attr('height', 6 * k).attr('rx', 3 * k).attr('fill', accent);
        if (h.type === 't') g.append('text').attr('x', pad).attr('y', h.y).attr('font-size', tSize).attr('font-weight', 800).attr('letter-spacing', -0.3 * k).attr('fill', ink).text(h.text);
        if (h.type === 's') g.append('text').attr('x', pad).attr('y', h.y).attr('font-size', sSize).attr('fill', '#5c5c64').text(h.text);
      });
      chartNode.style.removeProperty('width');
      chartNode.style.removeProperty('height');
      chartNode.setAttribute('x', 0);
      chartNode.setAttribute('y', headH);
      chartNode.setAttribute('font-family', fontStack());
      root.node().appendChild(chartNode);
      if (s.source) {
        const fy = headH + H + footH / 2 + fSize * 0.35;
        root.append('line').attr('x1', pad).attr('x2', W - pad).attr('y1', headH + H + 2).attr('y2', headH + H + 2)
          .attr('stroke', '#1d1d1f').attr('stroke-opacity', 0.1);
        root.append('text').attr('x', pad).attr('y', fy).attr('font-size', fSize).attr('fill', '#6b6b72').text(s.source);
      }
      chart.innerHTML = '';
      chart.appendChild(root.node());
      lastSvg = root.node();
    }
    function wrap(text, perLine, maxLines) {
      if (!text) return [];
      const words = text.split(/\s+/);
      const lines = [''];
      words.forEach((w) => {
        const cur = lines[lines.length - 1];
        if (!cur) lines[lines.length - 1] = w;
        else if ((cur + ' ' + w).length <= perLine) lines[lines.length - 1] = cur + ' ' + w;
        else lines.push(w);
      });
      if (lines.length > maxLines) {
        const keep = lines.slice(0, maxLines);
        keep[maxLines - 1] = keep[maxLines - 1].replace(/\s*\S*$/, '') + '…';
        return keep;
      }
      return lines;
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
        .attr('font-family', fontStack());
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
      palette: () => (pal ? (pal.value === '__brand' ? palChoice : pal.value) : 'vivid'),
      brand, presenting,
    };

    function generate() {
      try { cfg.generate(tb); } catch (err) {
        console.error(err);
        setStatus('Could not draw this data: ' + err.message, true);
      }
    }

    if (!load()) loadSample();
    fillBrands();
    generate();
    return tb;
  }

  // =====================================================================
  // Small shared helpers
  // =====================================================================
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

  window.Toolbox = {
    init, colors, textColorFor, fmt, esc, num, parseDate, PALETTES, short, withUnit, ink, spread, rng,
    brand, openBrands, fontStack,
  };
})();
