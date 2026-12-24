(function () {
  const STORAGE_KEY = 'tidskapsel-items-v1';
  const $ = (id) => document.getElementById(id);

  function loadCapsules() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved) && saved.length) return saved;
    } catch (_) {}
    const nextYear = new Date().getFullYear() + 1;
    return [
      { id: 'c1', title: '1990-01-01 (Exempel)', iso: '1990-01-01T12:00' },
      { id: 'c2', title: `Nyår ${nextYear}`, iso: `${nextYear}-01-01T00:00` },
    ];
  }

  let capsules = loadCapsules();
  let activeId = capsules[0].id;

  function saveCapsules() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(capsules)); } catch (_) {}
  }

  function formatInt(n) {
    return Math.round(n).toLocaleString('sv-SE');
  }

  function calcYMD(from, to) {
    let years = to.getFullYear() - from.getFullYear();
    let months = to.getMonth() - from.getMonth();
    let days = to.getDate() - from.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonth = new Date(to.getFullYear(), to.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    const totalSec = Math.floor((to - from) / 1000);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return { years, months, days, hours, mins, secs };
  }

  function renderStrip() {
    const strip = $('capsuleStrip');
    strip.innerHTML = '';
    capsules.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cap-chip ${c.id === activeId ? 'active' : ''}`;
      btn.textContent = c.title;
      btn.addEventListener('click', () => {
        activeId = c.id;
        renderStrip();
        tick();
      });
      strip.appendChild(btn);
    });
  }

  function getNextMilestone(targetDate, now, isPast) {
    if (!isPast) {
      const diffDays = Math.ceil((targetDate - now) / 86400000);
      return diffDays === 0 ? 'Idag! 🎉' : `${formatInt(diffDays)} dagar kvar`;
    }
    const dayMilestones = [100, 500, 1000, 2000, 5000, 10000, 12345, 15000, 20000, 25000, 30000, 40000];
    const ageDays = (now - targetDate) / 86400000;
    for (const m of dayMilestones) {
      if (m > ageDays) {
        const d = new Date(targetDate.getTime() + m * 86400000);
        const left = Math.ceil(m - ageDays);
        return `${formatInt(m)} dagar om ${formatInt(left)} d (${d.toISOString().slice(0, 10)})`;
      }
    }
    return 'Du har slagit alla rekord!';
  }

  function tick() {
    const cap = capsules.find((c) => c.id === activeId) || capsules[0];
    if (!cap) return;

    const target = new Date(cap.iso);
    const now = new Date();
    const isPast = now >= target;
    const from = isPast ? target : now;
    const to = isPast ? now : target;

    $('heroTitle').textContent = cap.title;
    $('heroDir').textContent = isPast ? 'TID SEDAN' : 'NEDRÄKNING TILL';
    $('heroDateSub').textContent = target.toLocaleString('sv-SE', {
      year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });

    const ymd = calcYMD(from, to);
    $('cYears').textContent = ymd.years;
    $('cMonths').textContent = ymd.months;
    $('cDays').textContent = ymd.days;
    $('cHours').textContent = String(ymd.hours).padStart(2, '0');
    $('cMins').textContent = String(ymd.mins).padStart(2, '0');
    $('cSecs').textContent = String(ymd.secs).padStart(2, '0');

    $('msText').textContent = getNextMilestone(target, now, isPast);

    const diffSec = Math.abs((now - target) / 1000);
    const diffDays = diffSec / 86400;
    const diffHours = diffSec / 3600;
    const heartbeats = (diffSec / 60) * 72;
    const breaths = (diffSec / 60) * 16;
    const moons = diffDays / 29.53059;
    const orbits = diffDays / 365.2422;
    const spaceKm = diffHours * 107200;

    $('metricsGrid').innerHTML = `
      <div class="metric">
        <div class="metric-label">Totala dagar</div>
        <div class="metric-val">${formatInt(diffDays)}</div>
        <div class="metric-sub">${formatInt(diffSec)} sekunder</div>
      </div>
      <div class="metric">
        <div class="metric-label">Hjärtslag (~72/min)</div>
        <div class="metric-val">${formatInt(heartbeats)}</div>
        <div class="metric-sub">Uppskattad vila</div>
      </div>
      <div class="metric">
        <div class="metric-label">Andetag (~16/min)</div>
        <div class="metric-val">${formatInt(breaths)}</div>
        <div class="metric-sub">In &amp; ut</div>
      </div>
      <div class="metric">
        <div class="metric-label">Fullmånar</div>
        <div class="metric-val">${moons.toFixed(1)}</div>
        <div class="metric-sub">29,5 dygn / cykel</div>
      </div>
      <div class="metric">
        <div class="metric-label">Varv runt solen</div>
        <div class="metric-val">${orbits.toFixed(3)}</div>
        <div class="metric-sub">Solår</div>
      </div>
      <div class="metric">
        <div class="metric-label">Färdat med jorden</div>
        <div class="metric-val">${(spaceKm / 1e6).toFixed(1)} milj km</div>
        <div class="metric-sub">~107 200 km/h</div>
      </div>
    `;
  }

  $('newForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = $('newTitle').value.trim();
    const date = $('newDate').value;
    const time = $('newTime').value || '12:00';
    if (!title || !date) return;

    const id = 'c' + Date.now();
    capsules.push({ id, title, iso: `${date}T${time}` });
    activeId = id;
    saveCapsules();
    $('newTitle').value = '';
    renderStrip();
    tick();
  });

  $('deleteCapsuleBtn').addEventListener('click', () => {
    if (capsules.length <= 1) return;
    capsules = capsules.filter((c) => c.id !== activeId);
    activeId = capsules[0].id;
    saveCapsules();
    renderStrip();
    tick();
  });

  // Boot
  renderStrip();
  tick();
  setInterval(tick, 1000);
})();
