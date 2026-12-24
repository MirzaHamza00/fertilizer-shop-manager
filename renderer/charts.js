/* Zarai Shop Manager - icons and charts (plain SVG/HTML, no libraries). */
(function (root) {
  'use strict';

  const P = {
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
    receipt: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
    cart: 'M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.7a1 1 0 0 0 1-.8L20 8H6.2M9 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
    box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
    users: 'M16 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM22 20v-1.5a4 4 0 0 0-3-3.9M16 3.6a3.5 3.5 0 0 1 0 6.8',
    truck: 'M1 5h13v10H1zM14 9h4l4 4v2h-8M5.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    wallet: 'M3 7a2 2 0 0 1 2-2h12v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14.5h.01',
    chart: 'M4 20V11M10 20V4M16 20v-6M2 20h20',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    sliders: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
    plus: 'M12 5v14M5 12h14',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
    x: 'M6 6l12 12M18 6 6 18',
    alert: 'M12 3.5 2.5 20h19zM12 10v4.5M12 17.5h.01',
    check: 'M5 12.5 10 17 19 7',
    up: 'M7 17 17 7M8 7h9v9',
    down: 'M7 7l10 10M17 8v9H8',
    printer: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z',
    download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
    upload: 'M12 15V3M7 8l5-5 5 5M4 21h16',
    leaf: 'M5 21c0-8 5-14 15-16-1 10-7 15-15 16zM5 21l7-7',
    card: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M7 15h3',
    coins: 'M12 11c3.9 0 7-1.3 7-3s-3.1-3-7-3-7 1.3-7 3 3.1 3 7 3zM5 8v4c0 1.7 3.1 3 7 3s7-1.3 7-3V8M5 12v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4',
    calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4',
    userPlus: 'M15 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20M8.5 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 8v6M16 11h6',
    edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    refresh: 'M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4',
    tag: 'M3 12V3h9l9 9-9 9zM7.5 7.5h.01',
    trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
    bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
    cloud: 'M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4 12a4 4 0 0 0 .5 7zM12 12v6M9 15l3-3 3 3',
    file: 'M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6'
  };
  function icon(name, size, cls) {
    size = size || 18;
    return `<svg class="ic ${cls || ''}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name] || ''}"/></svg>`;
  }

  // Chart colours: validated categorical slots (light surface).
  const SERIES = ['#257de0', '#f47230', '#00b894'];
  const esc = v => String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function niceStep(max, ticks) {
    if (max <= 0) return 1;
    const raw = max / ticks, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  }
  function axis(max, ticks) {
    const step = niceStep(max, ticks || 4);
    const top = Math.max(step, Math.ceil(max / step) * step);
    const vals = []; for (let v = 0; v <= top + 1e-9; v += step) vals.push(v);
    return { top, vals };
  }

  // Area chart over time (one series). points: [{label, value, tip}]
  function area(points, opt) {
    opt = opt || {};
    const W = 760, H = opt.height || 250, L = 62, R = 14, T = 14, B = 30;
    const pw = W - L - R, ph = H - T - B, n = points.length;
    const color = opt.color || SERIES[0], fmt = opt.fmt || (v => v);
    const max = Math.max(0, ...points.map(p => p.value));
    const ax = axis(max || 1, 4);
    const x = i => L + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
    const y = v => T + ph - (v / ax.top) * ph;
    const grid = ax.vals.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 10}" y="${y(v) + 4}" class="tick" text-anchor="end">${esc(fmt(v))}</text>`).join('');
    const line = points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.value).toFixed(1)).join(' ');
    const areaPath = line + ` L${x(n - 1).toFixed(1)} ${T + ph} L${x(0).toFixed(1)} ${T + ph} Z`;
    const every = Math.max(1, Math.ceil(n / 7));
    const xl = points.map((p, i) => (i % every === 0 || i === n - 1) && !(i !== n - 1 && n - 1 - i < every / 2) ? `<text x="${x(i)}" y="${H - 8}" class="tick" text-anchor="middle">${esc(p.label)}</text>` : '').join('');
    const band = pw / Math.max(1, n - 1);
    const hits = points.map((p, i) => `<rect class="hit" x="${(x(i) - band / 2).toFixed(1)}" y="${T}" width="${band.toFixed(1)}" height="${ph}" data-tip="${esc(p.tip)}" data-gx="${x(i).toFixed(1)}" data-gy="${y(p.value).toFixed(1)}"/>`).join('');
    const id = 'g' + Math.random().toString(36).slice(2, 8);
    return `<svg class="viz" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Chart')}">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${grid}<line x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}" class="baseline"/>
      <path d="${areaPath}" fill="url(#${id})"/>
      <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${xl}
      <line class="guide" x1="0" x2="0" y1="${T}" y2="${T + ph}"/>
      <circle class="gdot" r="5" cx="-20" cy="-20" fill="${color}" opacity="0"/>
      ${hits}</svg>`;
  }

  // Grouped vertical bars. cats: [label], series: [{name, values}]
  function bars(cats, series, opt) {
    opt = opt || {};
    const W = opt.width || 760, H = opt.height || 260, L = 62, R = 10, T = 12, B = 30;
    const pw = W - L - R, ph = H - T - B, fmt = opt.fmt || (v => v), tipFmt = opt.tipFmt || fmt;
    const max = Math.max(0, ...series.flatMap(s => s.values));
    const ax = axis(max || 1, 4);
    const y = v => T + ph - (Math.max(0, v) / ax.top) * ph;
    const gw = pw / cats.length, bw = Math.min(30, (gw * 0.62 - (series.length - 1) * 2) / series.length);
    const grid = ax.vals.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 10}" y="${y(v) + 4}" class="tick" text-anchor="end">${esc(fmt(v))}</text>`).join('');
    let marks = '';
    cats.forEach((c, ci) => {
      const groupW = series.length * bw + (series.length - 1) * 2;
      const gx = L + ci * gw + (gw - groupW) / 2;
      series.forEach((s, si) => {
        const v = s.values[ci] || 0, bx = gx + si * (bw + 2), by = y(v), h = T + ph - by, r = Math.min(4, h / 2, bw / 2);
        const path = h <= 0.5 ? '' : `M${bx} ${T + ph} V${by + r} Q${bx} ${by} ${bx + r} ${by} H${bx + bw - r} Q${bx + bw} ${by} ${bx + bw} ${by + r} V${T + ph} Z`;
        marks += `<path d="${path}" fill="${s.color || SERIES[si]}"/>`;
        marks += `<rect class="hit" x="${bx - 1}" y="${T}" width="${bw + 2}" height="${ph}" data-tip="${esc(c + '\n' + s.name + ': ' + tipFmt(v))}"/>`;
      });
      marks += `<text x="${L + ci * gw + gw / 2}" y="${H - 8}" class="tick" text-anchor="middle">${esc(c)}</text>`;
    });
    const legend = series.length > 1 ? `<div class="legend">${series.map((s, i) => `<span><i style="background:${s.color || SERIES[i]}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
    return legend + `<svg class="viz" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Chart')}">${grid}<line x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}" class="baseline"/>${marks}</svg>`;
  }

  // Horizontal ranked bars (HTML). items: [{label, value, sub}]
  function hbars(items, opt) {
    opt = opt || {};
    const fmt = opt.fmt || (v => v), color = opt.color || SERIES[0];
    const max = Math.max(1, ...items.map(i => i.value));
    return `<div class="hbars">${items.map(i => `<div class="hb" data-tip="${esc(i.label + '\n' + fmt(i.value) + (i.sub ? ' · ' + i.sub : ''))}">
      <div class="hb-label">${esc(i.label)}</div>
      <div class="hb-track"><div class="hb-fill" style="width:${Math.max(1.5, i.value / max * 100).toFixed(1)}%;background:${color}"></div></div>
      <div class="hb-val">${esc(fmt(i.value))}</div></div>`).join('')}</div>`;
  }

  // Tiny trend line for KPI tiles
  function spark(values, color) {
    color = color || SERIES[0];
    const W = 120, H = 36, n = values.length;
    if (n < 2) return '';
    const max = Math.max(...values), min = Math.min(...values), span = max - min || 1;
    const x = i => (i / (n - 1)) * W, y = v => H - 3 - ((v - min) / span) * (H - 6);
    const line = values.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${line} L${W} ${H} L0 ${H} Z" fill="${color}" opacity=".10"/><path d="${line}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }

  // Proportion bar with legend. parts: [{label, value, color}]
  function split(parts, opt) {
    opt = opt || {};
    const fmt = opt.fmt || (v => v);
    const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
    return `<div class="split">${parts.filter(p => p.value > 0).map(p => `<div style="flex:${p.value};background:${p.color}" data-tip="${esc(p.label + '\n' + fmt(p.value) + ' · ' + Math.round(p.value / total * 100) + '%')}"></div>`).join('') || '<div style="flex:1;background:#eef0f3"></div>'}</div>
      <div class="split-legend">${parts.map(p => `<div><i style="background:${p.color}"></i><span>${esc(p.label)}</span><b>${esc(fmt(p.value))}</b><em>${Math.round(Math.max(0, p.value) / total * 100)}%</em></div>`).join('')}</div>`;
  }

  root.Viz = { icon, area, bars, hbars, spark, split, SERIES };
})(typeof self !== 'undefined' ? self : this);
