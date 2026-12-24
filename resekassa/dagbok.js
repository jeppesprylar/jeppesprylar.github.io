/* Genererar en helt fristående, tidningslik HTML-resedagbok: ett minne för livet med omslagsbild,
 * bildspel, interaktiv resekarta, kapitel dag för dag, fotoalbum, PDF-utskrift och diskret resekassa. */
(() => {
  'use strict';

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtSek(n) {
    const val = Math.round(Number(n) || 0);
    return val.toLocaleString('sv-SE') + ' kr';
  }

  function fmtDateShort(dateStr) {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });
  }

  function fmtDateLong(dateStr) {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function fmtDateNoWeekday(dateStr) {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' });
  }

  function fmtWeekday(dateStr) {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('sv-SE', { weekday: 'long' });
  }

  function haversineKm(a, b) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const s =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  function routeDistanceKm(items) {
    const pts = items
      .filter((p) => p.location && Number.isFinite(Number(p.location.lat)) && Number.isFinite(Number(p.location.lng)))
      .map((p) => ({ lat: Number(p.location.lat), lng: Number(p.location.lng) }));
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += haversineKm(pts[i - 1], pts[i]);
    }
    return total;
  }

  function fmtKm(km) {
    if (!Number.isFinite(km) || km < 0.05) return '';
    if (km < 10) return km.toFixed(1).replace('.', ',') + ' km';
    return Math.round(km).toLocaleString('sv-SE') + ' km';
  }

  function itemImages(p) {
    if (!p) return [];
    if (Array.isArray(p.images) && p.images.length) {
      return p.images.filter((s) => typeof s === 'string' && s.length > 0);
    }
    return p.imageDataUrl ? [p.imageDataUrl] : [];
  }

  function computeStats(sorted, categories) {
    const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));
    const totalSek = sorted.reduce((s, p) => s + (Number(p.sek) || 0), 0);
    const days = Array.from(new Set(sorted.map((p) => p.dateStr).filter(Boolean))).sort();
    const dayCount = Math.max(1, days.length);
    const avgPerDay = totalSek / dayCount;

    const byDay = {};
    const byCat = {};
    let drinksCount = 0;
    let maxItem = null;
    let minItem = null;
    let photoCount = 0;

    for (const p of sorted) {
      const sek = Number(p.sek) || 0;
      photoCount += itemImages(p).length;
      if (p.dateStr) byDay[p.dateStr] = (byDay[p.dateStr] || 0) + sek;
      const cid = p.category || 'ovrigt';
      if (!byCat[cid]) {
        const meta = catMap[cid] || { id: cid, label: cid, icon: '📦' };
        byCat[cid] = { ...meta, total: 0, count: 0 };
      }
      byCat[cid].total += sek;
      byCat[cid].count += 1;
      if (cid === 'kaffe' || cid === 'dryck') drinksCount += 1;
      if (!maxItem || sek > (Number(maxItem.sek) || 0)) maxItem = p;
      if (!minItem || sek < (Number(minItem.sek) || 0)) minItem = p;
    }

    let maxDay = null;
    for (const [d, sum] of Object.entries(byDay)) {
      if (!maxDay || sum > maxDay.sum) maxDay = { dateStr: d, sum };
    }

    const catBreakdown = Object.values(byCat).sort((a, b) => b.total - a.total);
    const pinnedCount = sorted.filter(
      (p) => p.location && Number.isFinite(Number(p.location.lat)) && Number.isFinite(Number(p.location.lng))
    ).length;

    const uniquePlaces = new Set(
      sorted
        .map((p) => (p.location && p.location.label ? p.location.label.trim().toLowerCase() : ''))
        .filter(Boolean)
    ).size;

    const year = days.length ? days[0].slice(0, 4) : String(new Date().getFullYear());
    const dateRange = days.length === 0
      ? ''
      : days.length === 1
        ? fmtDateLong(days[0])
        : `${fmtDateShort(days[0])} – ${fmtDateShort(days[days.length - 1])}`;

    const totalKm = routeDistanceKm(sorted);

    // Earliest & latest clock time recorded
    const times = sorted.map((p) => p.timeStr).filter((t) => /^\d{2}:\d{2}$/.test(t)).sort();
    const earliestTime = times[0] || '';
    const latestTime = times[times.length - 1] || '';

    return {
      totalSek,
      days,
      dayCount,
      avgPerDay,
      drinksCount,
      maxItem,
      minItem,
      maxDay,
      catBreakdown,
      pinnedCount,
      uniquePlaces,
      photoCount,
      totalKm,
      earliestTime,
      latestTime,
      year,
      dateRange
    };
  }

  function renderPhotoMosaic(imgs, title, metaBase, photoCounter, imageMeta, entryDateStr) {
    if (!imgs.length) return '';
    const n = imgs.length;
    const makeImg = (src, imgIdx, extraCls = '', overlayHtml = '') => {
      const pidx = photoCounter.next++;
      const sub = n > 1 ? `Bild ${imgIdx + 1} av ${n}` : '';
      const pm = Array.isArray(imageMeta) && imageMeta[imgIdx] ? imageMeta[imgIdx] : null;
      let takenTxt = '';
      if (pm && (pm.dateStr || pm.timeStr)) {
        const diffDay = pm.dateStr && entryDateStr && pm.dateStr !== entryDateStr;
        takenTxt = 'Tagen ' + [diffDay ? fmtDateShort(pm.dateStr) : '', pm.timeStr || ''].filter(Boolean).join(' ');
      }
      const meta = [sub, takenTxt || '', metaBase].filter(Boolean).join(' · ');
      return `<button type="button" class="m-photo ${extraCls}" data-pidx="${pidx}" data-cap="${esc(title)}" data-meta="${esc(meta)}" aria-label="${esc(`Öppna bild ${imgIdx + 1} av ${title}`)}">
        <img src="${src}" alt="${esc(n > 1 ? `${title} – bild ${imgIdx + 1}` : title)}" loading="lazy">
        ${overlayHtml}
      </button>`;
    };

    if (n === 1) {
      return `<div class="mosaic m-1">${makeImg(imgs[0], 0)}</div>`;
    }
    if (n === 2) {
      return `<div class="mosaic m-2">${makeImg(imgs[0], 0)}${makeImg(imgs[1], 1)}</div>`;
    }
    if (n === 3) {
      return `<div class="mosaic m-3">${makeImg(imgs[0], 0, 'm-hero')}${makeImg(imgs[1], 1)}${makeImg(imgs[2], 2)}</div>`;
    }
    // 4 or more: show first 4 visibly, keep remaining hidden in DOM? No—show compact strip for 5+ so every photo stays visible AND clickable!
    const head = `<div class="mosaic m-4">${imgs.slice(0, 4).map((src, idx) => makeImg(src, idx, idx === 0 ? 'm-hero' : '')).join('')}</div>`;
    if (n === 4) return head;
    const tail = `<div class="mosaic-strip">${imgs.slice(4).map((src, idx) => makeImg(src, idx + 4, 'm-strip-item')).join('')}</div>`;
    return head + tail;
  }

  function buildDiaryHtml({ title, purchases, categories, dayEntries }) {
    const tripTitle = (title || 'Min resa').trim() || 'Min resa';
    const sorted = [...(purchases || [])].sort((a, b) => {
      const ka = `${a.dateStr || ''}T${a.timeStr || '00:00'}`;
      const kb = `${b.dateStr || ''}T${b.timeStr || '00:00'}`;
      if (ka !== kb) return ka.localeCompare(kb);
      return (a.ts || 0) - (b.ts || 0);
    });

    const stats = computeStats(sorted, categories);
    const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));

    const dayTotals = {};
    for (const p of sorted) {
      dayTotals[p.dateStr] = (dayTotals[p.dateStr] || 0) + (Number(p.sek) || 0);
    }

    const mappedData = [];
    const pinIdxById = new Map();
    let pCounter = 0;
    for (const p of sorted) {
      if (p.location && Number.isFinite(Number(p.location.lat)) && Number.isFinite(Number(p.location.lng))) {
        pCounter += 1;
        const cat = catMap[p.category] || { label: 'Övrigt', icon: '📦' };
        const entryId = p.id || `m_${pCounter}`;
        pinIdxById.set(entryId, pCounter);
        mappedData.push({
          idx: pCounter,
          entryId,
          dateStr: p.dateStr || '',
          timeStr: p.timeStr || '',
          note: p.note || cat.label,
          catIcon: cat.icon,
          catLabel: cat.label,
          sek: Math.round(Number(p.sek) || 0),
          orig: p.currency && p.currency !== 'SEK' ? `${Number(p.amount).toLocaleString('sv-SE', { maximumFractionDigits: 2 })} ${p.currency}` : '',
          lat: Number(p.location.lat),
          lng: Number(p.location.lng),
          locLabel: p.location.label || `${Number(p.location.lat).toFixed(4)}, ${Number(p.location.lng).toFixed(4)}`,
          hasPhoto: itemImages(p).length > 0
        });
      }
    }

    const dayEntryMap = new Map();
    for (const d of (dayEntries || [])) {
      if (!d || !d.dateStr) continue;
      if ((d.title || '').trim() || (d.text || '').trim() || (Array.isArray(d.images) && d.images.length)) {
        dayEntryMap.set(d.dateStr, d);
      }
    }

    const daysGrouped = [];
    const seenDays = new Map();
    for (const p of sorted) {
      const d = p.dateStr || '';
      if (!seenDays.has(d)) {
        const entry = { dateStr: d, items: [] };
        seenDays.set(d, entry);
        daysGrouped.push(entry);
      }
      seenDays.get(d).items.push(p);
    }
    for (const d of dayEntryMap.keys()) {
      if (!seenDays.has(d)) {
        const entry = { dateStr: d, items: [] };
        seenDays.set(d, entry);
        daysGrouped.push(entry);
      }
    }
    daysGrouped.sort((a, b) => (a.dateStr || '').localeCompare(b.dateStr || ''));

    const photoCounter = { next: 0 };
    const firstPhotoRef = { pidx: -1 };
    let fallbackPinSeq = 0;

    const chaptersHtml = daysGrouped.map((g, i) => {
      const dayPhotos = g.items.reduce((s, p) => s + itemImages(p).length, 0);
      const dayKm = routeDistanceKm(g.items);
      const dayMetaParts = [
        `${g.items.length} ${g.items.length === 1 ? 'minne' : 'minnen'}`,
        dayPhotos ? `${dayPhotos} ${dayPhotos === 1 ? 'foto' : 'foton'}` : '',
        fmtKm(dayKm)
      ].filter(Boolean);

      // Highlight the first photo-bearing moment of the day as a full-width magazine feature
      const featureIdx = g.items.findIndex((p) => itemImages(p).length > 0);
      const chapterNum = String(i + 1).padStart(2, '0');
      const weekday = fmtWeekday(g.dateStr);
      const datePretty = fmtDateNoWeekday(g.dateStr) || 'Resedag';

      const cardsHtml = g.items.map((p, itemIdx) => {
        const cat = catMap[p.category] || { label: 'Övrigt', icon: '📦' };
        const showOrig = p.currency && p.currency !== 'SEK';
        const origText = showOrig
          ? `${Number(p.amount).toLocaleString('sv-SE', { maximumFractionDigits: 2 })} ${p.currency}`
          : '';
        const hasLoc = p.location && Number.isFinite(Number(p.location.lat)) && Number.isFinite(Number(p.location.lng));
        if (hasLoc) fallbackPinSeq += 1;
        const entryId = p.id || `m_${fallbackPinSeq}`;
        const pinNum = hasLoc ? (pinIdxById.get(entryId) || fallbackPinSeq) : null;
        const imgs = itemImages(p);
        const titleTxt = p.note || cat.label;
        const metaParts = [
          fmtDateShort(p.dateStr),
          p.timeStr || '',
          hasLoc ? `📍 ${p.location.label || 'Plats på kartan'}` : ''
        ].filter(Boolean);
        const metaBase = metaParts.join(' · ');

        if (imgs.length && firstPhotoRef.pidx === -1) {
          firstPhotoRef.pidx = photoCounter.next;
        }
        const photoHtml = renderPhotoMosaic(imgs, titleTxt, metaBase, photoCounter, p.imageMeta, p.dateStr);
        const isFeature = itemIdx === featureIdx;
        const pinHtml = hasLoc
          ? `<a class="loc-pill" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.location.lat},${p.location.lng}`)}" target="_blank" rel="noopener"><span class="loc-dot">${pinNum}</span>${esc(p.location.label || 'Visa på karta')}</a>`
          : '';
        const priceTitle = origText ? `${fmtSek(p.sek)} (${origText})` : fmtSek(p.sek);

        return `
          <article class="moment ${isFeature ? 'is-feature' : ''} ${imgs.length ? 'has-photo' : 'no-photo'}" id="entry-${esc(entryId)}">
            ${photoHtml}
            <div class="moment-body">
              <div class="moment-meta-top">
                <span class="moment-time">${p.timeStr ? esc(p.timeStr) : esc(cat.label)}</span>
                <span class="moment-cat">${esc(cat.icon)} ${esc(cat.label)}</span>
              </div>
              <h3 class="moment-title">${esc(titleTxt)}</h3>
              <div class="moment-foot">
                <div class="moment-loc">${pinHtml}</div>
                <span class="moment-price" title="${esc(priceTitle)}">${esc(fmtSek(p.sek))}${origText ? ` <em>${esc(origText)}</em>` : ''}</span>
              </div>
            </div>
          </article>
        `;
      }).join('');

      const dayDiary = dayEntryMap.get(g.dateStr) || null;
      const diaryImgs = dayDiary && Array.isArray(dayDiary.images) ? dayDiary.images.filter(Boolean) : [];
      if (diaryImgs.length && firstPhotoRef.pidx === -1) {
        firstPhotoRef.pidx = photoCounter.next;
      }
      const diaryPhotosHtml = diaryImgs.length
        ? renderPhotoMosaic(diaryImgs, (dayDiary.title || `Dagbok ${datePretty}`), fmtDateShort(g.dateStr), photoCounter, null, g.dateStr)
        : '';
      const diaryBlockHtml = dayDiary
        ? `
          <article class="day-diary">
            <div class="day-diary-eyebrow">📓 Dagens dagbok</div>
            ${dayDiary.title ? `<h3 class="day-diary-title">${esc(dayDiary.title)}</h3>` : ''}
            ${dayDiary.text ? `<p class="day-diary-text">${esc(dayDiary.text)}</p>` : ''}
            ${diaryPhotosHtml}
          </article>
        `
        : '';

      return `
        <section class="chapter" id="dag-${i + 1}">
          <header class="chapter-head">
            <div class="chapter-num" aria-hidden="true">${chapterNum}</div>
            <div class="chapter-titles">
              <div class="chapter-eyebrow">Kapitel ${i + 1}${weekday ? ` · ${esc(weekday)}` : ''}</div>
              <h2>${esc(datePretty)}</h2>
              <div class="chapter-meta">
                <span>${esc(dayMetaParts.join(' · '))}</span>
                <span class="chapter-spend">· ${esc(fmtSek(dayTotals[g.dateStr] || 0))}</span>
              </div>
            </div>
          </header>
          ${diaryBlockHtml}
          <div class="moments-grid">${cardsHtml}</div>
        </section>
      `;
    }).join('');

    // Budget / Resekassa breakdown (placed gracefully near the end)
    const maxCatTotal = stats.catBreakdown.length ? stats.catBreakdown[0].total : 1;
    const catBarsHtml = stats.catBreakdown.map((c) => {
      const pct = Math.max(4, Math.round((c.total / Math.max(1, maxCatTotal)) * 100));
      const share = stats.totalSek > 0 ? Math.round((c.total / stats.totalSek) * 100) : 0;
      return `
        <div class="kbar-row">
          <div class="kbar-head"><span>${esc(c.icon)} ${esc(c.label)}</span><strong>${esc(fmtSek(c.total))} <em>${share}%</em></strong></div>
          <div class="kbar-track"><div class="kbar-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');

    const dayRowsHtml = daysGrouped.map((g, i) => `
      <div class="kday-row">
        <span><strong>Dag ${i + 1}</strong> · ${esc(fmtDateShort(g.dateStr) || 'Resedag')}</span>
        <span>${g.items.length} st</span>
        <strong>${esc(fmtSek(dayTotals[g.dateStr] || 0))}</strong>
      </div>
    `).join('');

    const highlights = [
      { val: String(stats.dayCount), lbl: stats.dayCount === 1 ? 'resedag' : 'resedagar' },
      { val: String(sorted.length), lbl: sorted.length === 1 ? 'minne' : 'minnen' },
      stats.photoCount ? { val: String(stats.photoCount), lbl: stats.photoCount === 1 ? 'foto' : 'foton' } : null,
      stats.pinnedCount ? { val: String(stats.uniquePlaces || stats.pinnedCount), lbl: (stats.uniquePlaces || stats.pinnedCount) === 1 ? 'plats' : 'platser' } : null
    ].filter(Boolean);

    const storyCards = [
      stats.totalKm >= 0.1
        ? { icon: '🧭', lbl: 'Spårad rutt', val: fmtKm(stats.totalKm), sub: `${stats.pinnedCount} stopp på kartan` }
        : null,
      stats.photoCount > 0
        ? { icon: '📸', lbl: 'Sparade ögonblick', val: `${stats.photoCount} foton`, sub: 'Samlat i albumet nedan' }
        : null,
      stats.earliestTime && stats.latestTime
        ? { icon: '🌅', lbl: 'Dagens rytm', val: `${stats.earliestTime} – ${stats.latestTime}`, sub: 'Tidigaste till senaste minne' }
        : null,
      stats.drinksCount > 0
        ? { icon: '☕', lbl: 'Pauser & fika', val: `${stats.drinksCount} st`, sub: 'Kaffe & dryck längs vägen' }
        : null
    ].filter(Boolean);

    const dayToc = daysGrouped.map((g, i) => ({
      id: `dag-${i + 1}`,
      num: String(i + 1).padStart(2, '0'),
      date: fmtDateShort(g.dateStr) || `Dag ${i + 1}`,
      weekday: fmtWeekday(g.dateStr),
      count: g.items.length
    }));
    const dayTocJson = JSON.stringify(dayToc).replace(/</g, '\\u003c');

    const jsonData = JSON.stringify(mappedData).replace(/</g, '\\u003c');
    const daysJson = JSON.stringify(stats.days.map((d, i) => ({ dateStr: d, label: `Dag ${i + 1} · ${fmtDateShort(d)}` }))).replace(/</g, '\\u003c');

    const coverStatsLine = highlights.map((h) => `<strong>${esc(h.val)}</strong> ${esc(h.lbl)}`).join('<span class="sep">·</span>');

    return `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(tripTitle)} — Resedagbok</title>
<style>
  :root {
    --paper: #FAF7F2;
    --paper-soft: #F3EEE5;
    --card: #FFFFFF;
    --ink: #1C1917;
    --ink-soft: #44403C;
    --muted: #78716C;
    --line: #E7DFD3;
    --accent: #B8502C;
    --accent-soft: #FDF1EC;
    --gold: #B88B2E;
    --teal: #1E5A64;
    --serif: Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", serif;
    --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif;
    --shadow-sm: 0 2px 10px rgba(28, 25, 23, 0.05);
    --shadow-md: 0 12px 32px rgba(28, 25, 23, 0.08);
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--sans);
    line-height: 1.55;
    -webkit-font-smoothing: antialiased;
  }

  /* Cinematic full-bleed cover */
  .cover {
    position: relative;
    min-height: 82vh;
    max-height: 780px;
    display: flex;
    align-items: flex-end;
    overflow: hidden;
    background: linear-gradient(155deg, #27221E 0%, #4A2C22 48%, #1E3E44 100%);
    color: #FFFDF9;
  }
  .cover.no-photo { min-height: 58vh; }
  .cover-collage {
    position: absolute;
    inset: 0;
    display: grid;
    gap: 5px;
    padding: 0;
    background: #1B1714;
    z-index: 0;
  }
  .cover-collage.cc-1 { grid-template-columns: 1fr; }
  .cover-collage.cc-2 { grid-template-columns: 1fr 1fr; }
  .cover-collage.cc-3 { grid-template-columns: 1.4fr 1fr; grid-template-rows: 1fr 1fr; }
  .cover-collage.cc-3 .cc-tile:first-child { grid-row: 1 / 3; }
  .cover-collage.cc-4 { grid-template-columns: 1.35fr 1fr 1fr; grid-template-rows: 1fr 1fr; }
  .cover-collage.cc-4 .cc-tile:first-child { grid-row: 1 / 3; }
  .cover-collage.cc-5 { grid-template-columns: 1.45fr 1fr 1fr; grid-template-rows: 1fr 1fr; }
  .cover-collage.cc-5 .cc-tile:first-child { grid-row: 1 / 3; }
  .cover-collage.cc-6 { grid-template-columns: 1.5fr 1fr 1fr 1fr; grid-template-rows: 1fr 1fr; }
  .cover-collage.cc-6 .cc-tile:first-child { grid-row: 1 / 3; }
  .cover-collage.cc-7 { grid-template-columns: 1.5fr 1fr 1fr 1fr; grid-template-rows: 1fr 1fr; }
  .cover-collage.cc-7 .cc-tile:first-child { grid-row: 1 / 3; }
  .cover-collage.cc-7 .cc-tile:nth-child(4) { grid-column: 3 / 5; }
  .cc-tile {
    position: relative;
    border: 0;
    padding: 0;
    margin: 0;
    overflow: hidden;
    background: #2A231E;
    cursor: zoom-in;
    width: 100%;
    height: 100%;
    display: block;
    opacity: 0;
    transition: opacity 0.8s ease;
  }
  .cc-tile.ready { opacity: 1; }
  .cc-tile img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.9s ease, filter 0.4s ease;
  }
  .cc-tile:hover img { transform: scale(1.05); filter: brightness(1.08); }
  .cover-collage.cc-1 .cc-tile img { animation: coverDrift 22s ease-in-out infinite alternate; }
  @keyframes coverDrift {
    from { transform: scale(1) translate3d(0, 0, 0); }
    to { transform: scale(1.06) translate3d(-1%, -1%, 0); }
  }
  .cover-scrim {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 1;
    background:
      linear-gradient(180deg, rgba(16, 13, 10, 0.22) 0%, rgba(16, 13, 10, 0.16) 30%, rgba(16, 13, 10, 0.72) 72%, rgba(16, 13, 10, 0.92) 100%);
  }
  .cover-inner {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: 980px;
    margin: 0 auto;
    padding: 56px 24px 48px;
    pointer-events: none;
  }
  .cover-inner a, .cover-inner button { pointer-events: auto; }
  .collage-badge {
    position: absolute;
    top: 16px;
    right: 16px;
    z-index: 3;
    background: rgba(20, 16, 13, 0.56);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    color: rgba(255, 250, 240, 0.92);
    border: 1px solid rgba(255, 250, 240, 0.22);
    padding: 6px 12px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.08em;
    pointer-events: none;
  }
  .chapter-strip {
    display: flex;
    gap: 12px;
    overflow-x: auto;
    padding: 4px 2px 14px;
    margin: -18px 0 46px;
    scrollbar-width: none;
  }
  .chapter-strip::-webkit-scrollbar { display: none; }
  .ctoc-card {
    flex: 0 0 154px;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 16px;
    overflow: hidden;
    text-decoration: none;
    color: inherit;
    box-shadow: var(--shadow-sm);
    transition: transform 0.18s ease, box-shadow 0.18s ease;
    display: flex;
    flex-direction: column;
  }
  .ctoc-card:hover { transform: translateY(-3px); box-shadow: var(--shadow-md); }
  .ctoc-ph {
    height: 88px;
    background: linear-gradient(135deg, var(--paper-soft), #E5D9C7);
    display: grid;
    place-items: center;
    font-family: var(--serif);
    font-size: 28px;
    color: var(--accent);
    overflow: hidden;
  }
  .ctoc-ph img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ctoc-body { padding: 10px 12px 11px; }
  .ctoc-num { font-size: 10px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--accent); }
  .ctoc-date { font-family: var(--serif); font-size: 15.5px; color: var(--ink); line-height: 1.2; margin-top: 2px; }
  .ctoc-sub { font-size: 11.5px; color: var(--muted); margin-top: 2px; }
  .ornament {
    text-align: center;
    color: var(--gold);
    opacity: 0.65;
    font-size: 14px;
    letter-spacing: 0.6em;
    margin: 10px 0 42px;
    user-select: none;
  }
  .eyebrow {
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: rgba(255, 250, 240, 0.85);
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }
  .eyebrow::before {
    content: "";
    width: 28px;
    height: 1px;
    background: rgba(255, 250, 240, 0.65);
  }
  .cover h1 {
    font-family: var(--serif);
    font-weight: 400;
    font-size: clamp(44px, 8.5vw, 84px);
    line-height: 0.98;
    letter-spacing: -0.02em;
    margin: 14px 0 12px;
    text-shadow: 0 4px 28px rgba(0, 0, 0, 0.28);
  }
  .cover-date {
    font-family: var(--serif);
    font-style: italic;
    font-size: clamp(19px, 2.8vw, 24px);
    color: rgba(255, 250, 240, 0.92);
    margin-bottom: 18px;
  }
  .cover-line {
    font-size: 14px;
    letter-spacing: 0.03em;
    color: rgba(255, 250, 240, 0.88);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 26px;
  }
  .cover-line strong { color: #fff; font-weight: 700; }
  .cover-line .sep { opacity: 0.55; }
  .cover-actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .cbtn {
    border: 1px solid rgba(255, 250, 240, 0.35);
    background: rgba(255, 250, 240, 0.14);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    color: #FFFDF9;
    padding: 12px 22px;
    border-radius: 999px;
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    transition: transform 0.15s ease, background 0.15s ease;
  }
  .cbtn:hover { background: rgba(255, 250, 240, 0.24); transform: translateY(-1px); }
  .cbtn.primary {
    background: #FFFDF9;
    color: var(--ink);
    border-color: #FFFDF9;
  }
  .cbtn.primary:hover { background: #F5EFE6; }

  /* Sticky frosted navigation */
  .subnav {
    position: sticky;
    top: 0;
    z-index: 40;
    background: rgba(250, 247, 242, 0.88);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--line);
  }
  .subnav-inner {
    max-width: 980px;
    margin: 0 auto;
    padding: 10px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .subnav-inner::-webkit-scrollbar { display: none; }
  .subnav-brand {
    font-family: var(--serif);
    font-size: 16px;
    color: var(--ink);
    white-space: nowrap;
    flex-shrink: 0;
  }
  .subnav-links { display: flex; gap: 6px; flex-shrink: 0; }
  .subnav-links a {
    color: var(--ink-soft);
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;
    padding: 6px 12px;
    border-radius: 999px;
    transition: background 0.15s ease, color 0.15s ease;
  }
  .subnav-links a:hover { background: var(--paper-soft); color: var(--ink); }

  /* Main editorial container */
  .wrap { max-width: 980px; margin: 0 auto; padding: 36px 20px 72px; }
  .sec { margin-bottom: 58px; scroll-margin-top: 66px; }
  .sec-head { text-align: center; margin-bottom: 26px; }
  .sec-eyebrow {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--accent);
    margin-bottom: 6px;
  }
  .sec-head h2 {
    font-family: var(--serif);
    font-weight: 400;
    font-size: clamp(28px, 4.5vw, 38px);
    margin: 0;
    line-height: 1.1;
  }
  .sec-head p {
    margin: 8px auto 0;
    max-width: 520px;
    color: var(--muted);
    font-size: 15px;
  }

  /* Story summary strip */
  .story-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 14px;
    margin-bottom: 52px;
  }
  .story-card {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 18px;
    padding: 20px 18px;
    text-align: center;
    box-shadow: var(--shadow-sm);
  }
  .story-icon { font-size: 24px; margin-bottom: 6px; }
  .story-val {
    font-family: var(--serif);
    font-size: 26px;
    color: var(--ink);
    line-height: 1.15;
  }
  .story-lbl {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--muted);
    margin-top: 5px;
  }
  .story-sub { font-size: 12.5px; color: var(--muted); margin-top: 2px; }

  /* Atlas map plate */
  .atlas {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 26px;
    padding: 18px;
    box-shadow: var(--shadow-md);
  }
  .map-chips { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 12px; scrollbar-width: none; }
  .map-chips::-webkit-scrollbar { display: none; }
  .mchip {
    flex-shrink: 0;
    border: 1px solid var(--line);
    background: var(--paper);
    color: var(--ink-soft);
    border-radius: 999px;
    padding: 7px 14px;
    font: inherit;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .mchip.active { background: var(--ink); border-color: var(--ink); color: #FFFDF9; }
  .map-wrap {
    position: relative;
    height: 440px;
    border-radius: 18px;
    overflow: hidden;
    background: #EAE4D9;
    touch-action: none;
    cursor: grab;
    user-select: none;
  }
  .map-wrap.dragging { cursor: grabbing; }
  .map-tiles, .map-svg, .map-pins { position: absolute; inset: 0; }
  .map-tile { position: absolute; width: 256px; height: 256px; pointer-events: none; -webkit-user-drag: none; filter: saturate(0.88) contrast(0.98); }
  .map-svg { width: 100%; height: 100%; pointer-events: none; z-index: 3; }
  .map-pins { z-index: 5; pointer-events: none; }
  .mpin {
    position: absolute;
    transform: translate(-50%, -100%);
    pointer-events: auto;
    cursor: pointer;
    background: var(--ink);
    color: #FFFDF9;
    border: 2px solid #FFFDF9;
    border-radius: 999px;
    min-width: 28px;
    height: 28px;
    padding: 0 7px;
    font-size: 12px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 12px rgba(28, 25, 23, 0.3);
    transition: transform 0.15s ease, background 0.15s ease;
  }
  .mpin.active { background: var(--accent); transform: translate(-50%, -114%) scale(1.16); z-index: 9; }
  .map-ctrls { position: absolute; right: 12px; top: 12px; z-index: 12; display: flex; flex-direction: column; gap: 6px; }
  .mctrl {
    border: 1px solid rgba(28, 25, 23, 0.1);
    background: rgba(255, 253, 249, 0.94);
    color: var(--ink);
    border-radius: 12px;
    height: 36px;
    min-width: 36px;
    padding: 0 10px;
    font: inherit;
    font-weight: 700;
    font-size: 14px;
    cursor: pointer;
    box-shadow: 0 3px 10px rgba(28, 25, 23, 0.14);
  }
  .map-attr {
    position: absolute;
    left: 10px;
    bottom: 10px;
    z-index: 12;
    background: rgba(255, 253, 249, 0.88);
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 11px;
    color: var(--muted);
    text-decoration: none;
  }
  .map-popup {
    display: none;
    margin-top: 14px;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 18px;
    padding: 12px;
    gap: 14px;
    align-items: center;
  }
  .map-popup.show { display: flex; }
  .map-popup img, .map-popup .pop-ph {
    width: 76px;
    height: 76px;
    border-radius: 13px;
    object-fit: cover;
    flex-shrink: 0;
    background: var(--paper-soft);
    display: grid;
    place-items: center;
    font-size: 28px;
  }
  .map-popup .pop-body { flex: 1; min-width: 0; }
  .map-popup .pop-title { font-family: var(--serif); font-size: 19px; line-height: 1.2; color: var(--ink); }
  .map-popup .pop-meta { font-size: 13px; color: var(--muted); margin-top: 3px; }
  .map-popup .pop-links { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 7px; }
  .map-popup a { color: var(--accent); font-weight: 700; font-size: 13px; text-decoration: none; }
  .map-popup a.pop-gmaps { color: var(--teal); }

  /* Editorial Day Chapters */
  .chapter { margin-bottom: 60px; scroll-margin-top: 66px; }
  .chapter-head {
    display: flex;
    align-items: flex-end;
    gap: 18px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 24px;
  }
  .chapter-num {
    font-family: var(--serif);
    font-size: clamp(46px, 8vw, 68px);
    line-height: 0.82;
    color: var(--accent);
    opacity: 0.28;
    font-weight: 400;
    letter-spacing: -0.04em;
    user-select: none;
  }
  .chapter-titles { flex: 1; min-width: 0; }
  .chapter-eyebrow {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: var(--accent);
  }
  .chapter-head h2 {
    font-family: var(--serif);
    font-weight: 400;
    font-size: clamp(26px, 4.5vw, 36px);
    margin: 2px 0 3px;
    line-height: 1.1;
  }
  .chapter-head h2::first-letter { text-transform: uppercase; }
  .chapter-meta { font-size: 13.5px; color: var(--muted); }
  .chapter-spend { color: var(--muted); opacity: 0.8; }

  .day-diary {
    background: #FFFDF7;
    border: 1px solid #EFE2BE;
    border-left: 4px solid #E5A900;
    border-radius: 20px;
    padding: 20px 22px;
    margin-bottom: 22px;
    break-inside: avoid;
  }
  .day-diary-eyebrow {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #9A6B00;
    margin-bottom: 6px;
  }
  .day-diary-title {
    font-family: var(--font-display, Georgia, serif);
    font-size: 22px;
    margin: 0 0 8px;
    color: var(--ink);
  }
  .day-diary-text {
    font-size: 15.5px;
    line-height: 1.65;
    color: #36415C;
    white-space: pre-wrap;
    margin: 0 0 14px;
  }
  .day-diary-text:last-child { margin-bottom: 0; }

  .moments-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 20px;
  }
  .moment {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 22px;
    overflow: hidden;
    box-shadow: var(--shadow-sm);
    display: flex;
    flex-direction: column;
    break-inside: avoid;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }
  .moment:hover { box-shadow: var(--shadow-md); }
  .moment.is-feature { grid-column: 1 / -1; }
  .moment.no-photo {
    background: linear-gradient(145deg, #FFFDF9 0%, #F7F2E8 100%);
    justify-content: center;
  }

  /* Photo Mosaics */
  .mosaic { display: grid; gap: 3px; background: var(--paper-soft); overflow: hidden; }
  .m-photo {
    position: relative;
    border: 0;
    padding: 0;
    margin: 0;
    background: var(--paper-soft);
    overflow: hidden;
    cursor: zoom-in;
    display: block;
    width: 100%;
    height: 100%;
  }
  .m-photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.45s ease;
  }
  .m-photo:hover img { transform: scale(1.035); }
  .mosaic.m-1 { grid-template-columns: 1fr; height: 280px; }
  .moment.is-feature .mosaic.m-1 { height: 420px; }
  .mosaic.m-2 { grid-template-columns: 1fr 1fr; height: 260px; }
  .moment.is-feature .mosaic.m-2 { height: 360px; }
  .mosaic.m-3 { grid-template-columns: 1.45fr 1fr; grid-template-rows: 1fr 1fr; height: 290px; }
  .moment.is-feature .mosaic.m-3 { height: 400px; }
  .mosaic.m-3 .m-hero { grid-row: 1 / 3; }
  .mosaic.m-4 { grid-template-columns: 1.4fr 1fr 1fr; grid-template-rows: 1fr 1fr; height: 290px; }
  .moment.is-feature .mosaic.m-4 { height: 400px; }
  .mosaic.m-4 .m-hero { grid-row: 1 / 3; }
  .mosaic-strip {
    display: flex;
    gap: 3px;
    padding-top: 3px;
    background: var(--paper-soft);
    overflow-x: auto;
  }
  .m-strip-item { flex: 0 0 88px; width: 88px; height: 72px; }

  .moment-body { padding: 18px 20px 18px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
  .moment.is-feature .moment-body { padding: 22px 26px 22px; }
  .moment-meta-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 11.5px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    font-weight: 700;
    color: var(--muted);
  }
  .moment-time { color: var(--accent); }
  .moment-title {
    font-family: var(--serif);
    font-weight: 400;
    font-size: 22px;
    line-height: 1.25;
    margin: 2px 0 8px;
    color: var(--ink);
  }
  .moment.is-feature .moment-title { font-size: clamp(24px, 3.2vw, 31px); }
  .moment-foot {
    margin-top: auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding-top: 8px;
    border-top: 1px dashed var(--line);
  }
  .loc-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--teal);
    text-decoration: none;
  }
  .loc-pill:hover { text-decoration: underline; }
  .loc-dot {
    width: 19px;
    height: 19px;
    border-radius: 50%;
    background: var(--teal);
    color: #fff;
    font-size: 10.5px;
    font-weight: 800;
    display: inline-grid;
    place-items: center;
  }
  .moment-price {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--muted);
    background: var(--paper);
    border: 1px solid var(--line);
    padding: 3px 10px;
    border-radius: 999px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .moment-price em { font-style: normal; opacity: 0.78; font-size: 11.5px; margin-left: 3px; }

  /* Photo Album (hydrated from timeline images — zero base64 duplication!) */
  .album-grid {
    columns: 3 220px;
    column-gap: 12px;
  }
  .album-item {
    break-inside: avoid;
    margin-bottom: 12px;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 7px 7px 10px;
    box-shadow: var(--shadow-sm);
    cursor: zoom-in;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
    width: 100%;
    text-align: left;
    display: block;
    font: inherit;
    color: inherit;
  }
  .album-item:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); }
  .album-item img { width: 100%; height: auto; display: block; border-radius: 9px; }
  .album-cap {
    margin-top: 7px;
    padding: 0 3px;
    font-family: var(--serif);
    font-size: 13.5px;
    color: var(--ink-soft);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Discreet Resekassa chapter at the bottom */
  .kassa {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 26px;
    padding: 28px;
    box-shadow: var(--shadow-sm);
  }
  .kassa-top {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 14px;
    margin-bottom: 24px;
  }
  .kstat {
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 16px;
    padding: 15px 16px;
  }
  .kstat span { display: block; font-size: 11.5px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
  .kstat strong { display: block; font-family: var(--serif); font-size: 24px; font-weight: 400; color: var(--ink); margin-top: 3px; font-variant-numeric: tabular-nums; }
  .kstat em { display: block; font-style: normal; font-size: 12.5px; color: var(--muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kassa-cols { display: grid; grid-template-columns: 1.25fr 1fr; gap: 24px; }
  .kassa h3 { font-family: var(--serif); font-weight: 400; font-size: 19px; margin: 0 0 12px; color: var(--ink); }
  .kbar-row { margin-bottom: 11px; }
  .kbar-head { display: flex; justify-content: space-between; font-size: 13.5px; margin-bottom: 4px; }
  .kbar-head em { font-style: normal; color: var(--muted); font-size: 12px; font-weight: 600; margin-left: 4px; }
  .kbar-track { height: 8px; border-radius: 999px; background: var(--paper-soft); overflow: hidden; }
  .kbar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--accent), var(--gold)); }
  .kday-row {
    display: grid;
    grid-template-columns: 1fr auto auto;
    gap: 12px;
    align-items: center;
    padding: 8px 0;
    border-bottom: 1px dashed var(--line);
    font-size: 13.5px;
    font-variant-numeric: tabular-nums;
  }
  .kday-row:last-child { border-bottom: 0; }
  .kday-row span:nth-child(2) { color: var(--muted); font-size: 12.5px; }

  .footer {
    text-align: center;
    padding: 36px 16px 12px;
    color: var(--muted);
    font-size: 13px;
    border-top: 1px solid var(--line);
  }
  .footer strong { font-family: var(--serif); font-weight: 400; font-size: 18px; color: var(--ink); display: block; margin-bottom: 4px; }

  /* Full-screen Lightbox & Story Slideshow */
  .lightbox {
    position: fixed;
    inset: 0;
    background: rgba(14, 12, 10, 0.97);
    display: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 68px 20px 36px;
    z-index: 120;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }
  .lightbox.open { display: flex; }
  .lb-progress {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: rgba(255, 255, 255, 0.14);
    z-index: 125;
    display: none;
  }
  .lightbox.playing .lb-progress { display: block; }
  .lb-progress-bar { height: 100%; width: 0%; background: #FFFDF9; }
  .lb-topbar {
    position: fixed;
    top: 14px;
    left: 16px;
    right: 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 124;
  }
  .lb-left { display: flex; align-items: center; gap: 8px; }
  .lb-pill {
    background: rgba(255, 255, 255, 0.14);
    color: #fff;
    border: 0;
    padding: 8px 14px;
    border-radius: 999px;
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    backdrop-filter: blur(8px);
  }
  .lb-close {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    border: 0;
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
    font-size: 18px;
    cursor: pointer;
  }
  .lb-img {
    max-width: 100%;
    max-height: 72vh;
    border-radius: 12px;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
    transition: transform 0.2s ease, opacity 0.25s ease;
  }
  .lb-cap {
    font-family: var(--serif);
    color: #FFFDF9;
    font-size: clamp(19px, 2.8vw, 24px);
    margin: 18px 0 4px;
    text-align: center;
    max-width: 680px;
  }
  .lb-meta { color: rgba(255, 250, 240, 0.72); font-size: 13.5px; text-align: center; }
  .lb-nav {
    position: fixed;
    top: 50%;
    transform: translateY(-50%);
    width: 46px;
    height: 46px;
    border-radius: 50%;
    border: 0;
    background: rgba(255, 255, 255, 0.14);
    color: #fff;
    font-size: 28px;
    line-height: 1;
    cursor: pointer;
    z-index: 124;
    display: grid;
    place-items: center;
  }
  .lb-prev { left: 14px; }
  .lb-next { right: 14px; }
  .lb-nav.hidden { display: none; }

  @media (max-width: 720px) {
    .cover { min-height: 70vh; }
    .cover-collage.cc-6, .cover-collage.cc-7 { grid-template-columns: 1.2fr 1fr 1fr; grid-template-rows: 1fr 1fr 1fr; }
    .cover-collage.cc-6 .cc-tile:first-child, .cover-collage.cc-7 .cc-tile:first-child { grid-column: 1 / 3; grid-row: 1 / 3; }
    .cover-collage.cc-7 .cc-tile:nth-child(4) { grid-column: auto; }
    .moments-grid { grid-template-columns: 1fr; }
    .mosaic.m-1, .moment.is-feature .mosaic.m-1 { height: 270px; }
    .mosaic.m-3, .mosaic.m-4, .moment.is-feature .mosaic.m-3, .moment.is-feature .mosaic.m-4 { height: 250px; }
    .kassa-cols { grid-template-columns: 1fr; }
    .kassa { padding: 20px; }
    .map-wrap { height: 340px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .cover-bg { animation: none; }
    html { scroll-behavior: auto; }
  }

  @media print {
    body { background: #fff; }
    .subnav, .cover-actions, .collage-badge, .chapter-strip, .map-ctrls, .map-chips, .lightbox, .album-sec { display: none !important; }
    .cover { min-height: 360px; max-height: 400px; border-radius: 18px; margin: 14px 18px 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .cc-tile { opacity: 1 !important; }
    .cover-collage.cc-1 .cc-tile img { animation: none; }
    .wrap { padding: 24px 18px 32px; }
    .chapter { break-before: auto; margin-bottom: 32px; }
    .moment, .story-card, .atlas, .kassa { box-shadow: none; break-inside: avoid; }
    .moment.is-feature .mosaic.m-1 { height: 290px; }
    .mosaic.m-1 { height: 190px; }
    .kbar-fill, .mpin, .loc-dot { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
  <header class="cover ${stats.photoCount ? '' : 'no-photo'}" id="top">
    <div class="cover-collage" id="coverCollage" aria-label="Smakprov från resan"></div>
    ${stats.photoCount > 1 ? `<div class="collage-badge">${stats.photoCount} ögonblick · tryck på en bild</div>` : ''}
    <div class="cover-scrim"></div>
    <div class="cover-inner">
      <div class="eyebrow">Resedagbok · ${esc(stats.year)}</div>
      <h1>${esc(tripTitle)}</h1>
      <div class="cover-date">${esc(stats.dateRange || 'Sparat minne')}</div>
      <div class="cover-line">${coverStatsLine}</div>
      <div class="cover-actions">
        ${stats.photoCount ? `<button class="cbtn primary" type="button" id="btnStartShow">▶ Starta bildspel</button>` : ''}
        ${mappedData.length ? `<a class="cbtn" href="#karta">🗺️ Se vår väg</a>` : ''}
        <a class="cbtn" href="#kapitel">📖 Läs dagboken</a>
        <button class="cbtn" type="button" onclick="window.print()">🖨️ Spara som PDF</button>
      </div>
    </div>
  </header>

  <nav class="subnav" aria-label="Kapitel">
    <div class="subnav-inner">
      <a class="subnav-brand" href="#top" style="text-decoration:none">${esc(tripTitle)}</a>
      <div class="subnav-links">
        ${mappedData.length ? `<a href="#karta">Karta</a>` : ''}
        <a href="#kapitel">Dag för dag</a>
        ${stats.photoCount ? `<a href="#album">Album</a>` : ''}
        <a href="#resekassa">Resekassa</a>
      </div>
    </div>
  </nav>

  <main class="wrap">
    ${storyCards.length ? `
    <section class="story-strip" aria-label="Höjdpunkter">
      ${storyCards.map((c) => `
        <div class="story-card">
          <div class="story-icon">${c.icon}</div>
          <div class="story-val">${esc(c.val)}</div>
          <div class="story-lbl">${esc(c.lbl)}</div>
          <div class="story-sub">${esc(c.sub)}</div>
        </div>
      `).join('')}
    </section>` : ''}

    ${daysGrouped.length > 1 ? `<nav class="chapter-strip" id="chapterStrip" aria-label="Hoppa till dag"></nav>` : ''}

    ${mappedData.length ? `
    <section class="sec" id="karta">
      <div class="sec-head">
        <div class="sec-eyebrow">Atlas</div>
        <h2>Vår väg genom resan</h2>
        <p>${stats.pinnedCount} ${stats.pinnedCount === 1 ? 'sparad plats' : 'sparade platser'}${stats.totalKm >= 0.1 ? ` över cirka ${esc(fmtKm(stats.totalKm))}` : ''}. Tryck på en nål för att minnas stoppet.</p>
      </div>
      <div class="atlas">
        <div class="map-chips" id="dayChips"></div>
        <div class="map-wrap" id="mapWrap">
          <div class="map-tiles" id="mapTiles"></div>
          <svg class="map-svg" id="mapSvg"></svg>
          <div class="map-pins" id="mapPins"></div>
          <div class="map-ctrls">
            <button class="mctrl" type="button" id="mZoomIn" aria-label="Zooma in">+</button>
            <button class="mctrl" type="button" id="mZoomOut" aria-label="Zooma ut">−</button>
            <button class="mctrl" type="button" id="mLayer" aria-label="Byt kartlager">🛰️</button>
            <button class="mctrl" type="button" id="mFit" title="Visa alla">⌖</button>
          </div>
          <a class="map-attr" id="mapAttr" href="https://www.esri.com/" target="_blank" rel="noopener">© Esri World Street Map</a>
        </div>
        <div class="map-popup" id="mapPopup"></div>
      </div>
    </section>` : ''}

    <div class="ornament" aria-hidden="true">✦ ✦ ✦</div>

    <div id="kapitel">
      ${chaptersHtml || '<section class="kassa"><p style="text-align:center;color:var(--muted)">Inga minnen sparade ännu.</p></section>'}
    </div>

    ${stats.photoCount ? `
    <section class="sec album-sec" id="album">
      <div class="sec-head">
        <div class="sec-eyebrow">Fotoalbum</div>
        <h2>Alla ögonblick</h2>
        <p>${stats.photoCount} ${stats.photoCount === 1 ? 'bild' : 'bilder'} från resan — tryck på en bild för att bläddra i helskärm.</p>
      </div>
      <div class="album-grid" id="albumGrid"></div>
    </section>` : ''}

    <section class="sec" id="resekassa">
      <div class="sec-head">
        <div class="sec-eyebrow">Resekassa</div>
        <h2>Vad resan kostade</h2>
        <p>En lugn sammanställning av utgifterna för framtida referens.</p>
      </div>
      <div class="kassa">
        <div class="kassa-top">
          <div class="kstat"><span>Totalt</span><strong>${esc(fmtSek(stats.totalSek))}</strong><em>${sorted.length} anteckningar</em></div>
          <div class="kstat"><span>Snitt per dag</span><strong>${esc(fmtSek(stats.avgPerDay))}</strong><em>${stats.dayCount} ${stats.dayCount === 1 ? 'dag' : 'dagar'}</em></div>
          ${stats.maxItem ? `<div class="kstat"><span>Största utgiften</span><strong>${esc(fmtSek(stats.maxItem.sek))}</strong><em>${esc(stats.maxItem.note || (catMap[stats.maxItem.category] || {}).label || '')}</em></div>` : ''}
          ${stats.maxDay ? `<div class="kstat"><span>Största dagen</span><strong>${esc(fmtSek(stats.maxDay.sum))}</strong><em>${esc(fmtDateNoWeekday(stats.maxDay.dateStr))}</em></div>` : ''}
        </div>
        <div class="kassa-cols">
          <div>
            <h3>Fördelning per kategori</h3>
            ${catBarsHtml}
          </div>
          <div>
            <h3>Dag för dag</h3>
            ${dayRowsHtml}
          </div>
        </div>
      </div>
    </section>

    <footer class="footer">
      <strong>${esc(tripTitle)}</strong>
      Ett sparat minne skapat med Resekassa · ${esc(new Date().toLocaleDateString('sv-SE'))}
    </footer>
  </main>

  <div class="lightbox" id="lb" role="dialog" aria-modal="true" aria-label="Bildvisare">
    <div class="lb-progress"><div class="lb-progress-bar" id="lbBar"></div></div>
    <div class="lb-topbar">
      <div class="lb-left">
        <span class="lb-pill" id="lbCount" style="cursor:default"></span>
        <button class="lb-pill" type="button" id="lbPlay">▶ Spela</button>
      </div>
      <button class="lb-close" type="button" id="lbClose" aria-label="Stäng">✕</button>
    </div>
    <button class="lb-nav lb-prev" type="button" id="lbPrev" aria-label="Föregående">‹</button>
    <button class="lb-nav lb-next" type="button" id="lbNext" aria-label="Nästa">›</button>
    <img class="lb-img" id="lbImg" alt="">
    <p class="lb-cap" id="lbCap"></p>
    <div class="lb-meta" id="lbMeta"></div>
  </div>

<script>
(() => {
  const escHtml = (s) => String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  // Collect every photo ONCE from the timeline DOM (zero duplicate base64!)
  const photoBtns = Array.from(document.querySelectorAll('.m-photo[data-pidx]'));
  const PHOTOS = photoBtns.map((btn) => {
    const img = btn.querySelector('img');
    return {
      src: img ? img.src : '',
      cap: btn.dataset.cap || '',
      meta: btn.dataset.meta || '',
      entryId: (btn.closest('.moment') && btn.closest('.moment').id) || ''
    };
  });

  // Build evenly-spaced full-bleed hero collage across the entire trip
  const collageEl = document.getElementById('coverCollage');
  if (collageEl && PHOTOS.length) {
    const maxTiles = Math.min(7, PHOTOS.length);
    const chosen = [];
    if (PHOTOS.length <= maxTiles) {
      for (let i = 0; i < PHOTOS.length; i++) chosen.push(i);
    } else {
      for (let k = 0; k < maxTiles; k++) {
        const idx = Math.round((k * (PHOTOS.length - 1)) / (maxTiles - 1));
        if (!chosen.includes(idx)) chosen.push(idx);
      }
    }
    collageEl.classList.add('cc-' + chosen.length);
    chosen.forEach((pIdx, slot) => {
      const ph = PHOTOS[pIdx];
      if (!ph || !ph.src) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cc-tile';
      btn.setAttribute('aria-label', ph.cap || ('Öppna bild ' + (pIdx + 1)));
      btn.innerHTML = '<img src="' + ph.src + '" alt="' + escHtml(ph.cap) + '">';
      btn.addEventListener('click', () => openLb(pIdx, false));
      collageEl.appendChild(btn);
      setTimeout(() => btn.classList.add('ready'), slot * 80);
    });
  }

  // Hydrate visual chapter quick-jump strip
  const DAY_TOC = ${dayTocJson};
  const chStrip = document.getElementById('chapterStrip');
  if (chStrip && DAY_TOC.length > 1) {
    DAY_TOC.forEach((d) => {
      const sec = document.getElementById(d.id);
      const firstImg = sec ? sec.querySelector('.m-photo img') : null;
      const a = document.createElement('a');
      a.className = 'ctoc-card';
      a.href = '#' + d.id;
      const ph = firstImg
        ? '<div class="ctoc-ph"><img src="' + firstImg.src + '" alt="" loading="lazy"></div>'
        : '<div class="ctoc-ph">' + escHtml(d.num) + '</div>';
      a.innerHTML = ph
        + '<div class="ctoc-body">'
        + '<div class="ctoc-num">Kapitel ' + escHtml(d.num) + '</div>'
        + '<div class="ctoc-date">' + escHtml(d.date) + '</div>'
        + '<div class="ctoc-sub">' + d.count + (d.count === 1 ? ' minne' : ' minnen') + '</div>'
        + '</div>';
      chStrip.appendChild(a);
    });
  }

  // Hydrate photo album grid using the same image sources
  const albumGrid = document.getElementById('albumGrid');
  if (albumGrid && PHOTOS.length) {
    const frag = document.createDocumentFragment();
    PHOTOS.forEach((ph, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'album-item';
      b.innerHTML = '<img src="' + ph.src + '" alt="' + escHtml(ph.cap) + '" loading="lazy"><div class="album-cap">' + escHtml(ph.cap) + '</div>';
      b.addEventListener('click', () => openLb(i, false));
      frag.appendChild(b);
    });
    albumGrid.appendChild(frag);
  }

  // Lightbox + Story Slideshow
  const lb = document.getElementById('lb');
  const lbImg = document.getElementById('lbImg');
  const lbCap = document.getElementById('lbCap');
  const lbMeta = document.getElementById('lbMeta');
  const lbCount = document.getElementById('lbCount');
  const lbPrev = document.getElementById('lbPrev');
  const lbNext = document.getElementById('lbNext');
  const lbPlay = document.getElementById('lbPlay');
  const lbBar = document.getElementById('lbBar');
  let lbIdx = 0;
  let playing = false;
  let playTimer = null;
  let barTimer = null;
  const SLIDE_MS = 4500;

  function stopShow() {
    playing = false;
    clearTimeout(playTimer);
    clearInterval(barTimer);
    lb.classList.remove('playing');
    lbPlay.textContent = '▶ Spela';
    lbBar.style.width = '0%';
  }

  function scheduleNext() {
    clearTimeout(playTimer);
    clearInterval(barTimer);
    if (!playing || PHOTOS.length < 2) return;
    const t0 = Date.now();
    lbBar.style.width = '0%';
    barTimer = setInterval(() => {
      const pct = Math.min(100, ((Date.now() - t0) / SLIDE_MS) * 100);
      lbBar.style.width = pct + '%';
    }, 60);
    playTimer = setTimeout(() => {
      showLb(lbIdx + 1);
      scheduleNext();
    }, SLIDE_MS);
  }

  function startShow() {
    if (PHOTOS.length < 2) return;
    playing = true;
    lb.classList.add('playing');
    lbPlay.textContent = '⏸ Pausa';
    scheduleNext();
  }

  function showLb(i) {
    if (!PHOTOS.length) return;
    lbIdx = (i + PHOTOS.length) % PHOTOS.length;
    const ph = PHOTOS[lbIdx];
    lbImg.style.transition = 'none';
    lbImg.style.transform = 'translateX(0)';
    lbImg.src = ph.src;
    lbCap.textContent = ph.cap;
    lbMeta.textContent = ph.meta;
    lbCount.textContent = (lbIdx + 1) + ' / ' + PHOTOS.length;
    const many = PHOTOS.length > 1;
    lbPrev.classList.toggle('hidden', !many);
    lbNext.classList.toggle('hidden', !many);
    lbPlay.style.display = many ? 'inline-flex' : 'none';
  }

  function openLb(i, autoPlay) {
    if (!PHOTOS.length) return;
    showLb(i);
    lb.classList.add('open');
    if (autoPlay) startShow(); else stopShow();
  }

  photoBtns.forEach((btn, i) => btn.addEventListener('click', () => openLb(i, false)));
  const startBtn = document.getElementById('btnStartShow');
  if (startBtn) startBtn.onclick = () => openLb(0, true);
  lbPlay.onclick = (e) => { e.stopPropagation(); if (playing) stopShow(); else startShow(); };
  lbPrev.onclick = (e) => { e.stopPropagation(); showLb(lbIdx - 1); if (playing) scheduleNext(); };
  lbNext.onclick = (e) => { e.stopPropagation(); showLb(lbIdx + 1); if (playing) scheduleNext(); };
  document.getElementById('lbClose').onclick = () => { stopShow(); lb.classList.remove('open'); };
  lb.onclick = (e) => { if (e.target === lb) { stopShow(); lb.classList.remove('open'); } };

  let sx = 0, dx = 0, sw = false;
  lb.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || PHOTOS.length < 2) return;
    sw = true; sx = e.clientX; dx = 0; lbImg.style.transition = 'none';
  });
  lb.addEventListener('pointermove', (e) => {
    if (!sw) return; dx = e.clientX - sx; lbImg.style.transform = 'translateX(' + dx + 'px)';
  });
  const endSw = () => {
    if (!sw) return; sw = false; lbImg.style.transition = 'transform 0.2s ease';
    if (Math.abs(dx) > 60) { showLb(lbIdx + (dx < 0 ? 1 : -1)); if (playing) scheduleNext(); }
    else lbImg.style.transform = 'translateX(0)';
    dx = 0;
  };
  lb.addEventListener('pointerup', endSw);
  lb.addEventListener('pointercancel', endSw);
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'ArrowRight') { showLb(lbIdx + 1); if (playing) scheduleNext(); }
    if (e.key === 'ArrowLeft') { showLb(lbIdx - 1); if (playing) scheduleNext(); }
    if (e.key === ' ') { e.preventDefault(); if (playing) stopShow(); else startShow(); }
    if (e.key === 'Escape') { stopShow(); lb.classList.remove('open'); }
  });

  // Atlas Map
  const ALL_PINS = ${jsonData};
  const DAYS = ${daysJson};
  if (!ALL_PINS.length) return;

  const TILE = 256;
  const LAYERS = {
    street: { url: (z,x,y) => 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/' + z + '/' + y + '/' + x, attr: '© Esri World Street Map', toggle: '🛰️', maxZ: 18 },
    sat: { url: (z,x,y) => 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x, attr: '© Esri World Imagery', toggle: '🗺️', maxZ: 18 }
  };
  const st = { lat: ALL_PINS[0].lat, lng: ALL_PINS[0].lng, z: 13, layer: 'street', day: 'all', selected: null, dragging: false, sx: 0, sy: 0, wx: 0, wy: 0 };

  const toW = (lat, lng, z) => {
    const s = TILE * Math.pow(2, z);
    const cl = Math.max(-85.0511, Math.min(85.0511, lat));
    const sr = Math.sin(cl * Math.PI / 180);
    return { x: ((lng + 180) / 360) * s, y: (0.5 - Math.log((1 + sr) / (1 - sr)) / (4 * Math.PI)) * s };
  };
  const toLL = (x, y, z) => {
    const s = TILE * Math.pow(2, z);
    let lng = (x / s) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * y) / s;
    const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat: Math.max(-85.0511, Math.min(85.0511, lat)), lng };
  };
  const activePins = () => st.day === 'all' ? ALL_PINS : ALL_PINS.filter((p) => p.dateStr === st.day);

  const wrap = document.getElementById('mapWrap');
  const tilesHost = document.getElementById('mapTiles');
  const svg = document.getElementById('mapSvg');
  const pinsHost = document.getElementById('mapPins');
  const popup = document.getElementById('mapPopup');

  function findThumbForEntry(entryId) {
    const card = document.getElementById('entry-' + entryId);
    if (!card) return '';
    const img = card.querySelector('.m-photo img');
    return img ? img.src : '';
  }

  function fitBounds() {
    const pts = activePins();
    if (!pts.length) return;
    if (pts.length === 1) { st.lat = pts[0].lat; st.lng = pts[0].lng; st.z = 16; render(); return; }
    const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    st.lat = (minLat + maxLat) / 2;
    st.lng = (minLng + maxLng) / 2;
    const w = wrap.clientWidth || 600, h = wrap.clientHeight || 440;
    let bestZ = 3;
    for (let z = 17; z >= 3; z--) {
      const a = toW(maxLat, minLng, z), b = toW(minLat, maxLng, z);
      if (Math.abs(b.x - a.x) < w - 80 && Math.abs(b.y - a.y) < h - 80) { bestZ = z; break; }
    }
    st.z = bestZ;
    render();
  }

  function showPopup(p) {
    st.selected = p ? p.idx : null;
    if (!p) { popup.classList.remove('show'); return; }
    const src = p.hasPhoto ? findThumbForEntry(p.entryId) : '';
    const ph = src ? '<img src="' + src + '" alt="">' : '<div class="pop-ph">' + escHtml(p.catIcon) + '</div>';
    popup.innerHTML = ph
      + '<div class="pop-body">'
      + '<div class="pop-title">' + p.idx + '. ' + escHtml(p.note) + '</div>'
      + '<div class="pop-meta">' + (p.timeStr ? escHtml(p.timeStr) + ' · ' : '') + escHtml(p.locLabel) + '</div>'
      + '<div class="pop-links">'
      + '<a href="#entry-' + escHtml(p.entryId) + '">Visa i dagboken ↓</a>'
      + '<a class="pop-gmaps" href="https://www.google.com/maps/search/?api=1&query=' + p.lat + ',' + p.lng + '" target="_blank" rel="noopener">Google Maps ↗</a>'
      + '</div></div>';
    popup.classList.add('show');
    renderPinsOnly();
  }

  function renderPinsOnly() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    const c = toW(st.lat, st.lng, st.z);
    const tx0 = c.x - w / 2, ty0 = c.y - h / 2;
    const pts = activePins();
    const coords = pts.map((p) => { const pw = toW(p.lat, p.lng, st.z); return { p, x: pw.x - tx0, y: pw.y - ty0 }; });

    if (coords.length > 1) {
      const d = coords.map((o, i) => (i ? 'L' : 'M') + o.x.toFixed(1) + ',' + o.y.toFixed(1)).join(' ');
      svg.innerHTML = '<path d="' + d + '" fill="none" stroke="#B8502C" stroke-width="3.5" stroke-dasharray="7 6" stroke-linecap="round" opacity="0.82"/>';
    } else {
      svg.innerHTML = '';
    }

    pinsHost.innerHTML = '';
    coords.forEach((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mpin' + (st.selected === o.p.idx ? ' active' : '');
      b.style.left = o.x + 'px';
      b.style.top = o.y + 'px';
      b.textContent = o.p.idx;
      b.onclick = (e) => { e.stopPropagation(); showPopup(o.p); };
      pinsHost.appendChild(b);
    });
  }

  function render() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    const L = LAYERS[st.layer];
    const maxT = Math.pow(2, st.z);
    const c = toW(st.lat, st.lng, st.z);
    const tx0 = c.x - w / 2, ty0 = c.y - h / 2;
    const sx = Math.floor(tx0 / TILE), ex = Math.floor((tx0 + w) / TILE);
    const sy = Math.max(0, Math.floor(ty0 / TILE)), ey = Math.min(maxT - 1, Math.floor((ty0 + h) / TILE));
    const need = new Set();
    for (let y = sy; y <= ey; y++) {
      for (let x = sx; x <= ex; x++) {
        const wx = ((x % maxT) + maxT) % maxT;
        const k = st.layer + '_' + st.z + '_' + wx + '_' + y;
        need.add(k);
        let img = tilesHost.querySelector('[data-k="' + k + '"]');
        if (!img) {
          img = document.createElement('img');
          img.className = 'map-tile'; img.dataset.k = k; img.alt = ''; img.draggable = false;
          img.src = L.url(st.z, wx, y);
          tilesHost.appendChild(img);
        }
        img.style.left = Math.round(x * TILE - tx0) + 'px';
        img.style.top = Math.round(y * TILE - ty0) + 'px';
      }
    }
    tilesHost.querySelectorAll('.map-tile').forEach((im) => { if (!need.has(im.dataset.k)) im.remove(); });
    document.getElementById('mLayer').textContent = L.toggle;
    document.getElementById('mapAttr').textContent = L.attr;
    renderPinsOnly();
  }

  const chips = document.getElementById('dayChips');
  const addChip = (val, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mchip' + (st.day === val ? ' active' : '');
    b.textContent = label;
    b.onclick = () => {
      st.day = val;
      chips.querySelectorAll('.mchip').forEach((c) => c.classList.remove('active'));
      b.classList.add('active');
      showPopup(null);
      fitBounds();
    };
    chips.appendChild(b);
  };
  addChip('all', 'Alla dagar (' + ALL_PINS.length + ')');
  DAYS.forEach((d) => {
    const count = ALL_PINS.filter((p) => p.dateStr === d.dateStr).length;
    if (count) addChip(d.dateStr, d.label + ' (' + count + ')');
  });

  document.getElementById('mZoomIn').onclick = () => { if (st.z < 18) { st.z++; render(); } };
  document.getElementById('mZoomOut').onclick = () => { if (st.z > 3) { st.z--; render(); } };
  document.getElementById('mLayer').onclick = () => { st.layer = st.layer === 'street' ? 'sat' : 'street'; render(); };
  document.getElementById('mFit').onclick = fitBounds;

  wrap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.map-ctrls') || e.target.closest('.mpin') || e.target.closest('.map-attr')) return;
    st.dragging = true; st.sx = e.clientX; st.sy = e.clientY;
    const ww = toW(st.lat, st.lng, st.z); st.wx = ww.x; st.wy = ww.y;
    wrap.classList.add('dragging'); wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!st.dragging) return;
    const ll = toLL(st.wx - (e.clientX - st.sx), st.wy - (e.clientY - st.sy), st.z);
    st.lat = ll.lat; st.lng = ll.lng; render();
  });
  const endD = () => { st.dragging = false; wrap.classList.remove('dragging'); };
  wrap.addEventListener('pointerup', endD);
  wrap.addEventListener('pointercancel', endD);
  window.addEventListener('resize', render);

  fitBounds();
  if (ALL_PINS.length) showPopup(ALL_PINS[0]);
})();
</script>
</body>
</html>`;
  }

  window.ResekassaDagbok = { buildDiaryHtml, computeStats };
})();
