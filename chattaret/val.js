// Chattåret: väljer mellan vanlig och MAX. Filen lämnas aldrig sidan, den räcks bara över mellan versionerna.
const $ = id => document.getElementById(id), COLOR = { '': '#f2f4f5', vanlig: '#c9b6ff', max: '#0a0624' }, rooms = {};
let files = null, now = '';
globalThis.chattaret = { loaded(f) { files = f; }, ready() {} };
function room(v) {
  return rooms[v] ||= new Promise(done => {
    const f = document.createElement('iframe'); f.title = v === 'max' ? 'Chattåret MAX' : 'Chattåret, vanlig'; f.allow = 'web-share; screen-wake-lock; autoplay'; f.dataset.v = v; f.src = v + '/';
    f.onload = () => { const w = f.contentWindow, t = setInterval(() => { if (w.version) { clearInterval(t); done(w.version); } }, 30); }; $('rum').append(f);
  });
}
async function show() {
  const v = ['vanlig', 'max'].includes(location.hash.slice(1)) ? location.hash.slice(1) : '', old = now; if (v === old && v) return; now = v;
  document.body.className = v ? 'app ' + v : ''; $('val').hidden = !!v; $('rum').hidden = $('seg').hidden = !v; document.querySelector('meta[name=theme-color]').content = COLOR[v];
  $('back').href = v ? '#' : '../'; $('back').ariaLabel = v ? 'Tillbaka till valet' : 'Tillbaka till jeppesprylar';
  for (const a of $('seg').children) a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  let at = null; if (old && rooms[old]) { const r = await rooms[old]; at = r.at; if (now !== old) r.stop(); }
  if (!v) return; const p = room(v); for (const f of $('rum').children) f.style.visibility = f.dataset.v === v ? 'visible' : 'hidden';
  const r = await p; if (now === v && files) r.take(files, at);
}
// Byte mellan versionerna ersätter i historiken, så att bakåt alltid leder till valet
$('seg').onclick = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); if (a.hash !== location.hash) { history.replaceState(history.state, '', a.hash); show(); } };
$('back').onclick = e => { if (!now) return; e.preventDefault(); if (history.state === null && fromVal) history.back(); else { history.replaceState(null, '', location.pathname); show(); } };
let fromVal = false; document.querySelector('.hylla').addEventListener('click', () => { fromVal = true; });
addEventListener('hashchange', show); show();
try {
  const [{ hylla }, { bubbla }, { pokal }] = await Promise.all(['hylla', 'bubbla', 'pokal'].map(n => import(`../prylar/${n}.js?v=1`)));
  hylla(document.querySelector('.hylla'), [bubbla, pokal], { warm: false });
} catch (e) { console.warn('Visar stillbilder', e.name); }
