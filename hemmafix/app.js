(function () {
  const $ = (id) => document.getElementById(id);

  // --- NAV ---
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `tab-${tab}`));
    });
  });

  // --- 1. TIRE DIMENSION CALCULATOR ---
  function calcTire(w, p, r) {
    const sidewall = w * (p / 100);
    const rimMm = r * 25.4;
    const diameter = rimMm + sidewall * 2;
    const circ = diameter * Math.PI;
    return { w, p, r, sidewall, rimMm, diameter, circ };
  }

  function updateTires() {
    const t1 = calcTire(+$('t1W').value || 205, +$('t1P').value || 55, +$('t1R').value || 16);
    const t2 = calcTire(+$('t2W').value || 225, +$('t2P').value || 45, +$('t2R').value || 17);

    const diffDia = t2.diameter - t1.diameter;
    const diffPct = ((t2.diameter - t1.diameter) / t1.diameter) * 100;
    const rideHeight = diffDia / 2;
    const diffSide = t2.sidewall - t1.sidewall;
    const legal = Math.abs(diffPct) <= 5.0;

    const badge = $('tireLegalBadge');
    badge.className = `badge ${legal ? 'ok' : 'warn'}`;
    badge.textContent = legal ? `OK (${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%)` : `UTANFÖR ±5% (${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%)`;

    $('tireStats').innerHTML = `
      <div class="stat">
        <div class="stat-label">Diameter (ny)</div>
        <div class="stat-val accent">${t2.diameter.toFixed(1)} mm</div>
        <div class="stat-sub">Tidigare ${t1.diameter.toFixed(1)} mm (${diffDia >= 0 ? '+' : ''}${diffDia.toFixed(1)})</div>
      </div>
      <div class="stat">
        <div class="stat-label">Rullomkrets</div>
        <div class="stat-val ${legal ? 'ok' : 'warn'}">${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(2)}%</div>
        <div class="stat-sub">${Math.round(t1.circ)} → ${Math.round(t2.circ)} mm</div>
      </div>
      <div class="stat">
        <div class="stat-label">Markfrigång</div>
        <div class="stat-val">${rideHeight >= 0 ? '+' : ''}${rideHeight.toFixed(1)} mm</div>
        <div class="stat-sub">Sidovägg ${t1.sidewall.toFixed(0)} → ${t2.sidewall.toFixed(0)} mm (${diffSide >= 0 ? '+' : ''}${diffSide.toFixed(0)})</div>
      </div>
    `;

    const speeds = [50, 80, 100, 120];
    $('tireSpeedStrip').innerHTML = speeds.map((sp) => {
      const actual = sp * (t2.diameter / t1.diameter);
      return `<div class="speed-pill"><span>Mätare ${sp}</span><strong>${actual.toFixed(1)} km/h</strong></div>`;
    }).join('');

    // Draw side-by-side SVG tires
    const maxD = Math.max(t1.diameter, t2.diameter, 1);
    const scale = 112 / maxD;
    const drawWheel = (cx, t, stroke, label) => {
      const outerR = (t.diameter * scale) / 2;
      const rimR = (t.rimMm * scale) / 2;
      return `
        <g>
          <circle cx="${cx}" cy="68" r="${outerR}" fill="#181b22" stroke="${stroke}" stroke-width="2.5"/>
          <circle cx="${cx}" cy="68" r="${rimR}" fill="#0c0e12" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
          <circle cx="${cx}" cy="68" r="${Math.max(4, rimR * 0.22)}" fill="rgba(255,255,255,0.3)"/>
          <text x="${cx}" y="140" fill="${stroke}" font-size="11" font-weight="700" text-anchor="middle" font-family="ui-monospace, monospace">${label}</text>
        </g>
      `;
    };
    $('tireSvg').innerHTML =
      drawWheel(105, t1, '#38bdf8', `${t1.w}/${t1.p} R${t1.r}`) +
      drawWheel(255, t2, '#f59e0b', `${t2.w}/${t2.p} R${t2.r}`);
  }

  ['t1W', 't1P', 't1R', 't2W', 't2P', 't2R'].forEach((id) => {
    $(id).addEventListener('input', updateTires);
  });

  // --- 2. PAINT & WALLPAPER ---
  function updatePaint() {
    const l = +$('pLen').value || 0;
    const w = +$('pWid').value || 0;
    const h = +$('pHei').value || 0;
    const sub = +$('pSub').value || 0;
    const coats = Math.max(1, +$('pCoats').value || 1);
    const cov = Math.max(0.5, +$('pCov').value || 8);

    const wallArea = Math.max(0, 2 * (l + w) * h - sub);
    const totalPaintArea = wallArea * coats;
    const liters = totalPaintArea / cov;
    const rolls = Math.ceil((2 * (l + w)) / 0.53 * (h / 10.05) * 1.1);

    $('paintStats').innerHTML = `
      <div class="stat">
        <div class="stat-label">Väggyta (netto)</div>
        <div class="stat-val">${wallArea.toFixed(1)} m²</div>
        <div class="stat-sub">Med ${coats} strykn.: ${totalPaintArea.toFixed(1)} m²</div>
      </div>
      <div class="stat">
        <div class="stat-label">Färg som behövs</div>
        <div class="stat-val accent">${liters.toFixed(1)} L</div>
        <div class="stat-sub">Runda uppåt: ${Math.ceil(liters)} L</div>
      </div>
      <div class="stat">
        <div class="stat-label">Tapetrullar (0,53×10m)</div>
        <div class="stat-val ok">${Math.max(1, rolls)} st</div>
        <div class="stat-sub">Inkl. ~10% mönsterpass</div>
      </div>
    `;
  }
  ['pLen', 'pWid', 'pHei', 'pSub', 'pCoats', 'pCov'].forEach((id) => $(id).addEventListener('input', updatePaint));

  // --- 3. FLOOR / TILE ---
  function updateFloor() {
    const l = +$('fLen').value || 0;
    const w = +$('fWid').value || 0;
    const waste = +$('fWaste').value || 0;
    const pack = Math.max(0.05, +$('fPack').value || 1);
    const price = +$('fPrice').value || 0;

    const net = l * w;
    const gross = net * (1 + waste / 100);
    const packs = Math.ceil(gross / pack);
    const cost = packs * price;

    $('floorStats').innerHTML = `
      <div class="stat">
        <div class="stat-label">Yta inkl. ${waste}% spill</div>
        <div class="stat-val">${gross.toFixed(1)} m²</div>
        <div class="stat-sub">Nettoyta: ${net.toFixed(1)} m²</div>
      </div>
      <div class="stat">
        <div class="stat-label">Antal paket</div>
        <div class="stat-val accent">${packs} st</div>
        <div class="stat-sub">Totalt ${(packs * pack).toFixed(1)} m² i paket</div>
      </div>
      <div class="stat">
        <div class="stat-label">Uppskattad kostnad</div>
        <div class="stat-val ok">${cost.toLocaleString('sv-SE')} kr</div>
        <div class="stat-sub">${(price / pack).toFixed(0)} kr/m²</div>
      </div>
    `;
  }
  ['fLen', 'fWid', 'fWaste', 'fPack', 'fPrice'].forEach((id) => $(id).addEventListener('input', updateFloor));

  // --- 4. UNIT CONVERTER ---
  const UNITS = {
    length: {
      a: 'Millimeter (mm)',
      b: 'Tum (inch)',
      toB: (v) => v / 25.4,
      toA: (v) => v * 25.4,
      defA: 100,
      refs: ['1 tum = 25,4 mm', '1 fot = 30,48 cm', '1/2" = 12,7 mm'],
    },
    pressure: {
      a: 'Bar',
      b: 'PSI',
      toB: (v) => v * 14.5038,
      toA: (v) => v / 14.5038,
      defA: 2.4,
      refs: ['2,2 bar ≈ 32 PSI', '2,5 bar ≈ 36 PSI', '3,0 bar ≈ 44 PSI'],
    },
    weight: {
      a: 'Kilogram (kg)',
      b: 'Pund (lbs)',
      toB: (v) => v * 2.20462,
      toA: (v) => v / 2.20462,
      defA: 10,
      refs: ['1 kg ≈ 2,20 lbs', '1 lb ≈ 0,45 kg', '100 kg ≈ 220 lbs'],
    },
    temp: {
      a: 'Celsius (°C)',
      b: 'Fahrenheit (°F)',
      toB: (v) => v * 1.8 + 32,
      toA: (v) => (v - 32) / 1.8,
      defA: 20,
      refs: ['0 °C = 32 °F', '20 °C = 68 °F', '100 °C = 212 °F'],
    },
  };

  let curUnit = 'length';
  function setUnitType(t) {
    curUnit = t;
    const u = UNITS[t];
    $('uLabelA').textContent = u.a;
    $('uLabelB').textContent = u.b;
    $('uValA').value = u.defA;
    $('uValB').value = +u.toB(u.defA).toFixed(3);
    $('unitRefs').innerHTML = u.refs.map((r) => `<span class="ref-chip">${r}</span>`).join('');
  }

  document.querySelectorAll('#unitTypeRow .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#unitTypeRow .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      setUnitType(btn.dataset.ut);
    });
  });

  $('uValA').addEventListener('input', () => {
    const v = parseFloat($('uValA').value);
    if (!isNaN(v)) $('uValB').value = +UNITS[curUnit].toB(v).toFixed(3);
  });
  $('uValB').addEventListener('input', () => {
    const v = parseFloat($('uValB').value);
    if (!isNaN(v)) $('uValA').value = +UNITS[curUnit].toA(v).toFixed(3);
  });

  // Boot
  updateTires();
  updatePaint();
  updateFloor();
  setUnitType('length');
})();
