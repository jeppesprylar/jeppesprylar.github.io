(function () {
  const STORAGE_KEY = 'tidskapsel-saved-v2';
  const $ = (id) => document.getElementById(id);

  // Built-in Swedish holiday presets (always upcoming!)
  function getNextOccurrence(month, day, label) {
    const now = new Date();
    let y = now.getFullYear();
    const d = new Date(y, month - 1, day, 0, 0, 0);
    if (d <= now) y += 1;
    const isoDate = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { id: `preset-${month}-${day}`, title: label, date: isoDate, time: '00:00', preset: true };
  }

  function getNextMidsommar() {
    const now = new Date();
    const calc = (y) => {
      // Friday between June 19 and June 25
      for (let d = 19; d <= 25; d++) {
        const dt = new Date(y, 5, d, 12, 0, 0);
        if (dt.getDay() === 5) return dt;
      }
      return new Date(y, 5, 20, 12, 0, 0);
    };
    let dt = calc(now.getFullYear());
    if (dt <= now) dt = calc(now.getFullYear() + 1);
    const iso = `${dt.getFullYear()}-06-${String(dt.getDate()).padStart(2, '0')}`;
    return { id: 'preset-midsommar', title: 'Midsommar', date: iso, time: '12:00', preset: true };
  }

  function getBuiltIns() {
    return [
      getNextOccurrence(1, 1, 'Nyår'),
      getNextMidsommar(),
      getNextOccurrence(12, 24, 'Julafton'),
    ];
  }

  function loadSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(raw)) return raw;
    } catch (_) {}
    return [];
  }

  let saved = loadSaved();
  const builtIns = getBuiltIns();

  // Default to upcoming New Year for instant gratifying live countdown
  let activeItem = builtIns[0];
  let currentDate = activeItem.date;
  let currentTime = activeItem.time;

  function persistSaved() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch (_) {}
  }

  function fmtInt(n) {
    return Math.round(n).toLocaleString('sv-SE');
  }

  function getTargetDate() {
    return new Date(`${currentDate}T${currentTime || '00:00'}:00`);
  }

  function calcYMD(from, to) {
    let years = to.getFullYear() - from.getFullYear();
    let months = to.getMonth() - from.getMonth();
    let days = to.getDate() - from.getDate();

    if (days < 0) {
      months -= 1;
      const prev = new Date(to.getFullYear(), to.getMonth(), 0);
      days += prev.getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    const totalSec = Math.floor((to - from) / 1000);
    return {
      years,
      months,
      days,
      hours: Math.floor((totalSec % 86400) / 3600),
      mins: Math.floor((totalSec % 3600) / 60),
      secs: totalSec % 60,
    };
  }

  function renderChips() {
    const rail = $('chipRail');
    rail.innerHTML = '';
    const all = [...saved, ...builtIns];
    all.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = activeItem && activeItem.id === item.id;
      btn.className = `chip ${isActive ? 'active' : ''}`;
      btn.textContent = item.title;
      btn.addEventListener('click', () => {
        activeItem = item;
        currentDate = item.date;
        currentTime = item.time;
        $('dateInput').value = currentDate;
        $('timeInput').value = currentTime;
        renderChips();
        updateActionBtn();
        tick();
      });
      rail.appendChild(btn);
    });
  }

  function updateActionBtn() {
    const btn = $('saveActionBtn');
    const isSaved = activeItem && !activeItem.preset && saved.some((s) => s.id === activeItem.id);
    if (isSaved) {
      btn.textContent = 'Ta bort';
      btn.classList.add('danger');
    } else {
      btn.textContent = 'Spara';
      btn.classList.remove('danger');
    }
  }

  function tick() {
    const target = getTargetDate();
    if (isNaN(target.getTime())) return;

    const now = new Date();
    const isPast = now >= target;
    document.body.classList.toggle('mode-past', isPast);

    const from = isPast ? target : now;
    const to = isPast ? now : target;
    const diffMs = Math.abs(now - target);
    const diffSec = diffMs / 1000;
    const diffDays = diffSec / 86400;

    $('heroKicker').textContent = isPast ? 'TID SEDAN' : 'NEDRÄKNING';
    $('heroName').textContent = activeItem
      ? activeItem.title
      : target.toLocaleDateString('sv-SE', { year: 'numeric', month: 'long', day: 'numeric' });

    const wholeDays = Math.floor(diffDays);
    $('heroDays').textContent = fmtInt(wholeDays);
    $('heroUnit').textContent = isPast
      ? (wholeDays === 1 ? 'dag sedan' : 'dagar sedan')
      : (wholeDays === 1 ? 'dag kvar' : 'dagar kvar');

    const ymd = calcYMD(from, to);
    $('cY').textContent = ymd.years;
    $('cM').textContent = ymd.months;
    $('cD').textContent = ymd.days;
    $('cH').textContent = String(ymd.hours).padStart(2, '0');
    $('cMin').textContent = String(ymd.mins).padStart(2, '0');
    $('cS').textContent = String(ymd.secs).padStart(2, '0');

    // Milestone progress
    if (isPast) {
      const milestones = [100, 500, 1000, 2000, 5000, 10000, 12345, 15000, 20000, 25000, 30000, 40000];
      let prevM = 0;
      let nextM = 50000;
      for (const m of milestones) {
        if (m > diffDays) { nextM = m; break; }
        prevM = m;
      }
      const pct = Math.max(0, Math.min(100, ((diffDays - prevM) / (nextM - prevM)) * 100));
      const leftDays = Math.ceil(nextM - diffDays);
      const msDate = new Date(target.getTime() + nextM * 86400000);
      $('msTitle').textContent = `${fmtInt(nextM)} dagar`;
      $('msRight').textContent = `${pct.toFixed(0)}%`;
      $('msFill').style.width = `${pct}%`;
      $('msSub').textContent = `Om ${fmtInt(leftDays)} dagar · ${msDate.toLocaleDateString('sv-SE', { year: 'numeric', month: 'short', day: 'numeric' })}`;
    } else {
      const span = 365;
      const pct = Math.max(2, Math.min(100, ((span - Math.min(span, diffDays)) / span) * 100));
      $('msTitle').textContent = 'På väg';
      $('msRight').textContent = `${Math.round(diffDays * 24).toLocaleString('sv-SE')} tim`;
      $('msFill').style.width = `${pct}%`;
      $('msSub').textContent = target.toLocaleString('sv-SE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }

    // Apple Health-style grouped metrics list
    const heartbeats = (diffSec / 60) * 72;
    const breaths = (diffSec / 60) * 16;
    const moons = diffDays / 29.53059;
    const orbits = diffDays / 365.2422;
    const spaceKm = (diffSec / 3600) * 107200;

    $('metricsList').innerHTML = `
      <div class="list-row">
        <div class="row-left"><span class="row-icon">⏱</span><span class="row-label">Sekunder</span></div>
        <div class="row-right"><span class="row-val">${fmtInt(diffSec)}</span><span class="row-sub">${fmtInt(diffSec / 60)} minuter</span></div>
      </div>
      <div class="list-row">
        <div class="row-left"><span class="row-icon">♥</span><span class="row-label">Hjärtslag</span></div>
        <div class="row-right"><span class="row-val">${fmtInt(heartbeats)}</span><span class="row-sub">~72 slag/min</span></div>
      </div>
      <div class="list-row">
        <div class="row-left"><span class="row-icon">○</span><span class="row-label">Andetag</span></div>
        <div class="row-right"><span class="row-val">${fmtInt(breaths)}</span><span class="row-sub">~16/min</span></div>
      </div>
      <div class="list-row">
        <div class="row-left"><span class="row-icon">☽</span><span class="row-label">Fullmånar</span></div>
        <div class="row-right"><span class="row-val">${moons.toFixed(1)}</span><span class="row-sub">29,5 dygn</span></div>
      </div>
      <div class="list-row">
        <div class="row-left"><span class="row-icon">☀</span><span class="row-label">Varv runt solen</span></div>
        <div class="row-right"><span class="row-val">${orbits.toFixed(3)}</span><span class="row-sub">Solår</span></div>
      </div>
      <div class="list-row">
        <div class="row-left"><span class="row-icon">↗</span><span class="row-label">Färdat i rymden</span></div>
        <div class="row-right"><span class="row-val">${(spaceKm / 1e6).toFixed(1)} milj km</span><span class="row-sub">Med jorden</span></div>
      </div>
    `;
  }

  // Instant picker change (zero extra clicks!)
  $('dateInput').addEventListener('input', () => {
    if (!$('dateInput').value) return;
    currentDate = $('dateInput').value;
    activeItem = null;
    renderChips();
    updateActionBtn();
    tick();
  });

  $('timeInput').addEventListener('input', () => {
    currentTime = $('timeInput').value || '00:00';
    activeItem = null;
    renderChips();
    updateActionBtn();
    tick();
  });

  // Save / Delete sheet
  $('saveActionBtn').addEventListener('click', () => {
    const isSaved = activeItem && !activeItem.preset && saved.some((s) => s.id === activeItem.id);
    if (isSaved) {
      saved = saved.filter((s) => s.id !== activeItem.id);
      persistSaved();
      activeItem = builtIns[0];
      currentDate = activeItem.date;
      currentTime = activeItem.time;
      $('dateInput').value = currentDate;
      $('timeInput').value = currentTime;
      renderChips();
      updateActionBtn();
      tick();
      return;
    }
    $('sheetNameInput').value = activeItem ? activeItem.title : '';
    $('sheetHint').textContent = `${currentDate} · ${currentTime}`;
    $('sheetBackdrop').classList.remove('hidden');
    setTimeout(() => $('sheetNameInput').focus(), 60);
  });

  $('sheetCancel').addEventListener('click', () => $('sheetBackdrop').classList.add('hidden'));
  $('sheetBackdrop').addEventListener('click', (e) => {
    if (e.target === $('sheetBackdrop')) $('sheetBackdrop').classList.add('hidden');
  });

  const confirmSave = () => {
    const title = $('sheetNameInput').value.trim();
    if (!title) return;
    const item = { id: 's-' + Date.now(), title, date: currentDate, time: currentTime, preset: false };
    saved.unshift(item);
    persistSaved();
    activeItem = item;
    $('sheetBackdrop').classList.add('hidden');
    renderChips();
    updateActionBtn();
    tick();
  };
  $('sheetConfirm').addEventListener('click', confirmSave);
  $('sheetNameInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmSave();
  });

  // Boot
  $('dateInput').value = currentDate;
  $('timeInput').value = currentTime;
  renderChips();
  updateActionBtn();
  tick();
  setInterval(tick, 1000);
})();
