// Det som plötsligt händer mellan korten. @a är den vars tur det är.
const HJUL = {
  gor: { 1: ['Viska mot', 'Blås på'], 2: ['Kyss', 'Smek', 'Andas mot', 'Bit försiktigt i'], 4: ['Slicka', 'Sug försiktigt på', 'Ta ett fast tag om'] },
  var: { 1: ['örat', 'nacken', 'handleden'], 2: ['halsen', 'nyckelbenet', 'underläppen'], 3: ['magen', 'ryggslutet', 'insidan av låret'], 4: ['bröstet', 'rumpan', 'höften'] },
  hur: { 1: ['alldeles för långsamt', 'med slutna ögon', 'som om det är förbjudet'], 2: ['utan händer', 'på fel sida först', 'tills det hörs'], 4: ['tills det inte går att ligga still', 'och stanna precis innan', 'medan du säger vad som kommer sen'] } };
const STUBIN = [null, 'Säg något du vill göra med den andra. Skicka vidare.', 'En kyss på ett nytt ställe. Skicka vidare.', 'Av med något, eller en hand under kläderna. Skicka vidare.', 'Rör den andra där det känns mest. Skicka vidare.', 'Munnen, var du vill, tre sekunder. Skicka vidare.', 'Gör det ni båda är på väg mot. Avbryt. Skicka vidare.'];
const VINST = [null, '@a vann. @b, säg det @a helst vill höra.', '@a vann och får en kyss precis där @a pekar.', '@a vann. @b, av med ett plagg. @a väljer.', '@a vann en minut där allt är tillåtet, utom för @b.', '@a vann. @b, ner på knä.', '@a vann och väljer ställning.'];
const PLOTSLIGT = [
  { h: 1, x: 'Släck alla lampor utom en.' }, { h: 1, x: 'Flytta er så nära att ni delar luft.' }, { h: 1, x: 'Sätt på en låt ni har legat med varandra till. Eller en ni borde ha gjort det till.' },
  { h: 2, x: 'Frys. Stanna exakt där ni är.', t: 20 }, { h: 2, x: '@b väljer ett plagg. @a tar av sig det.' }, { h: 2, x: 'Ingen får prata förrän nästa kort är klart.' },
  { h: 3, x: 'Av med ett plagg. Båda. Nu.' }, { h: 3, x: 'Byt rum. Lämna kvar något av det ni har på er.' }, { h: 3, x: '@b blundar tills nästa kort är klart.' },
  { h: 4, x: 'Allt som är kvar av kläder ska av. Trettio sekunder.', t: 30 }, { h: 4, x: '@as händer hör hemma på @bs kropp tills nästa kort är klart. Hela tiden.' },
  { h: 5, x: 'Byt plats. Den som var underst är det inte längre.' }, { h: 5, x: 'Sluta. Rör er inte. Titta bara.', t: 25 }, { h: 6, x: 'Stanna precis där ni är. Andas. Räkna till tjugo. Fortsätt hårdare.' }];
const UPPDRAG = ['Få @b att be om något, två gånger.', 'Få @b att ta av sig något utan att du ber om det.', 'Få @b att säga ditt namn, och inte för att ropa på dig.', 'Kyss @b på ett ställe du aldrig har kysst.', 'Rör @bs nacke fem gånger utan att bli påkommen.', 'Få @b att säga ”fortsätt”.', 'Få @b att tappa tråden mitt i en mening.'];
const EXTRA = [
  { h: 1, x: '@a, viska det du aldrig skulle våga skriva i ett meddelande. Hela meningen. Långsamt.' },
  { h: 2, x: '@b mot väggen, händerna över huvudet. @a får göra vad som helst, bara det går utanpå kläderna.', t: 90 },
  { h: 2, x: '@a, ställ dig bakom @b och låt händerna gå precis dit @b hoppas. Stanna en centimeter ifrån.', t: 75 },
  { h: 3, x: 'Gå till fönstret, bakom fördragna gardiner. @a, få @b att glömma att det finns grannar.', t: 150 },
  { h: 3, x: '@b får inte använda händerna. @a får inte använda något annat.', t: 150 },
  { h: 4, x: '@b över bordskanten. @a, ta god tid på dig bakom @b.', t: 180 },
  { h: 4, x: '@a, bestäm ett enda ord som @b måste säga för att få mer. Gör det pinsamt.', t: 180 },
  { h: 5, x: 'På golvet. Ingen kudde, inget täcke, ingen tid att flytta sig.', t: 240 },
  { h: 5, x: '@b lägger armarna på ryggen. @a använder munnen tills @bs ben skakar.', t: 270 },
  { h: 6, x: 'Tre ställningar på fem minuter. @a väljer den första, @b den andra. Den tredje har ni aldrig provat.', t: 300 },
  { h: 6, x: '@a, gör det ni alltid gör mjukt. Fast inte mjukt.', t: 300 }];
// Banor: stegen byts av sig själva så att händerna är fria.
const BANA = [null,
  { namn: 'Utan att röra', steg: [['Titta på varandras läppar.', 15], ['Luta er närmare.', 15], ['Närmare. Nudda inte.', 20], ['Säg det ni tänker på nu.', 20]] },
  { namn: 'Smygvägen', steg: [['@a, kyss halsen.', 15], ['Tillbaka upp till örat.', 15], ['@b, din tur. Lägre.', 20], ['Munnar. Nu.', 25]] },
  { namn: 'Nedför', steg: [['@a börjar vid nyckelbenet.', 20], ['Ner till magen.', 20], ['Ner till låren. Bara runt om.', 25], ['Byt. @b tar samma väg.', 40]] },
  { namn: 'Händerna fulla', steg: [['@a, använd bara fingertopparna.', 25], ['Hela handen.', 25], ['Snabbare.', 25], ['Stanna.', 10], ['Börja om, och låt munnen hjälpa till.', 45]] },
  { namn: 'Upp och ner', steg: [['@a, munnen. Långsamt.', 35], ['Snabbare.', 25], ['Stanna. Titta upp.', 10], ['Fortsätt som @b visar.', 40], ['Byt plats.', 45]] },
  { namn: 'Berg och dal', steg: [['Långsamt.', 40], ['Djupare.', 35], ['Helt stilla.', 12], ['Snabbare än förut.', 35], ['Helt stilla igen.', 12], ['Precis så som ni vill ha det.', 60]] }];

export function handelser({ S, h, visa, knapp, tomknapp, lank, fyll, fmt, slump, dra, st, kort, timer, spara, satt, pausad }) {
  const nivaer = o => Object.keys(o).filter(n => n <= S.g.niva).flatMap(n => o[n]);
  const plotsligt = (t, sen, ms = 1500) => { visa(fyll(), h('h1.small', {}, t), fyll()); st.klang(); let id; const vakt = () => { if (pausad()) id = setTimeout(vakt, 400); else sen(); }; id = setTimeout(vakt, ms); satt(() => clearTimeout(id)); };
  const skuld = (i, rad, klar) => { S.g.skuld[i]++; st.klang(); spara(); visa(fyll(), rad && h('p', {}, rad), h('h1', {}, `${S.namn[i]} är skyldig ${S.namn[1 - i]} en tjänst.`), fyll(), knapp('Fortsätt', klar)); };

  function hjul(klar) {
    const g = S.g, listor = [nivaer(HJUL.gor), nivaer(HJUL.var), nivaer(HJUL.hur)], rutor = listor.map(l => h('b.rulle', {}, slump(l))); let i = 0, varv = 0;
    const id = setInterval(() => { if (pausad()) return; varv++; for (let k = i; k < 3; k++) rutor[k].textContent = listor[k][(varv + k * 2) % listor[k].length]; }, 75);
    const under = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
    const nu = knapp('Nu', () => { rutor[i].textContent = slump(listor[i]); rutor[i].classList.add('satt'); st.slag(); if (++i === 3) { clearInterval(id); st.klang(); under.replaceChildren(knapp('Klart', klar), h('div.rad', {}, tomknapp('Snurra om', () => hjul(klar)), tomknapp('Nej', klar))); } });
    under.append(nu); visa(h('p.svag', {}, `${S.namn[g.tur]} stannar hjulen och gör det som står där.`), fyll(), h('div.rullar', {}, rutor), fyll(), under); satt(() => clearInterval(id));
  }
  function stubin(klar) {
    const g = S.g; let hos = g.tur, kvar = 18000 + Math.random() * 27000, sist = performance.now(), slag = 0;
    const namn = h('h1.small', {}, S.namn[hos]), vidare = knapp(`Till ${S.namn[1 - hos]}`, () => { hos = 1 - hos; namn.textContent = S.namn[hos]; vidare.textContent = `Till ${S.namn[1 - hos]}`; st.vibrera(15); });
    visa(h('p.svag', {}, 'Stubinen brinner. Den som håller mobilen när den tar slut blir skyldig en tjänst.'), fyll(), namn, h('p.stor', { style: 'font-size:30px' }, STUBIN[g.niva]), fyll(), vidare, lank('Nej, inte nu', klar));
    const id = setInterval(() => { const nu = performance.now(); if (pausad()) { sist = nu; return; } kvar -= nu - sist; sist = nu; if (nu > slag) { slag = nu + Math.max(260, Math.min(1100, kvar / 22)); st.slag(); } if (kvar <= 0) { clearInterval(id); skuld(hos, 'Där tog den slut.', klar); } }, 60); satt(() => clearInterval(id));
  }
  function reflex(klar) {
    let lage = 'vanta', id; const vinn = i => { if (lage === 'slut') return; const tjuv = lage === 'vanta', v = tjuv ? 1 - i : i; lage = 'slut'; clearTimeout(id); st.klang(); visa(fyll(), tjuv && h('p.svag', {}, `${S.namn[i]} kunde inte hålla sig.`), h('h1', {}, fmt(VINST[S.g.niva], v)), fyll(), knapp('Klart', klar), tomknapp('Nej', klar)); };
    const b = [0, 1].map(i => h('button', { onpointerdown: () => vinn(i), onclick: e => { if (e.detail === 0) vinn(i); }, oncontextmenu: e => e.preventDefault() }, S.namn[i])), rad = h('h1', {}, 'Vänta på hjärtat.');
    visa(rad, h('p.svag', {}, 'Först att trycka när skärmen slår vinner. För tidigt förlorar.'), h('div.tum.snabb', {}, b), lank('Nej, inte nu', klar));
    const sla = () => { if (pausad()) { id = setTimeout(sla, 900); return; } lage = 'nu'; rad.textContent = 'Nu!'; b.forEach(x => x.classList.add('nere')); st.slag(); }; id = setTimeout(sla, 2500 + Math.random() * 5000); satt(() => clearTimeout(id));
  }
  function uppdrag(klar) {
    const g = S.g, a = g.uppdrag ? 1 - g.uppdrag.a : Math.random() * 2 | 0, k = dra(UPPDRAG.map(x => ({ x })), x => x.x);
    visa(fyll(), h('h1', {}, `Hemligt uppdrag till ${S.namn[a]}.`), h('p.svag', {}, `${S.namn[1 - a]}, blunda.`), fyll(), knapp(`Jag är ${S.namn[a]}`, () => { g.uppdrag = { a, x: k.x, pagar: true }; spara();
      visa(h('p.svag', {}, 'Säg ingenting. Låt det bara hända.'), fyll(), h('p.stor', {}, fmt(k.x, a)), fyll(), h('p.svag.liten', {}, 'När du har lyckats trycker du på uppdraget när det är någons tur.'), knapp('Göm det', klar)); }), lank('Nej, inte nu', klar));
  }
  function uppdragKlart(klar) {
    const u = S.g.uppdrag; visa(fyll(), h('p.svag', {}, `${S.namn[u.a]} har haft ett hemligt uppdrag`), h('h1', {}, 'Lyckades du?'), fyll(), knapp('Ja', () => { u.pagar = false; skuld(1 - u.a, `”${fmt(u.x, u.a)}” ${S.namn[1 - u.a]} märkte ingenting.`, klar); }), tomknapp('Inte än', klar), lank('Jag ger upp', () => { u.pagar = false; spara(); klar(); }));
  }
  function stilla(klar) {
    const g = S.g, a = g.tur, b = 1 - a, slut = rorde => rorde ? skuld(b, 'Den rörde sig.', klar) : skuld(a, `${S.namn[b]} låg helt still.`, klar);
    const kor = () => {
      let kvar = 45000, sist = performance.now(), slag = 0, fas = 'lagg', medel = null, matt = 0; const start = performance.now() + 5000, rad = h('h1', {}, 'Lägg ner den nu.'), under = h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, tomknapp('Avbryt', klar));
      visa(fyll(), rad, h('p.stor', { style: 'font-size:28px' }, `${S.namn[b]} ligger still. ${S.namn[a]} gör allt för att det inte ska gå.`), fyll(), under);
      const ror = e => { const q = e.accelerationIncludingGravity; if (!q || q.x === null || pausad()) return; matt++; const v = [q.x, q.y, q.z]; if (!medel) { medel = v; return; } const d = Math.hypot(...v.map((x, i) => x - medel[i])); medel = medel.map((x, i) => x + (v[i] - x) * .12); if (fas === 'nu' && d > 2.1) { stad(); slut(true); } };
      const id = setInterval(() => { const nu = performance.now(); if (pausad()) { sist = nu; return; }
        if (fas === 'lagg') { if (nu < start) { sist = nu; return; } fas = 'nu'; rad.textContent = 'Ligg still.'; st.klang(); if (matt < 3) under.replaceChildren(knapp('Den rörde sig', () => slut(true)), tomknapp('Avbryt', klar)); }
        kvar -= nu - sist; sist = nu; if (nu > slag) { slag = nu + 1000; st.slag(); } if (kvar <= 0) { stad(); slut(false); } }, 80);
      const stad = () => { clearInterval(id); removeEventListener('devicemotion', ror); }; addEventListener('devicemotion', ror); satt(stad);
    };
    visa(fyll(), h('h1', {}, `Lägg mobilen på ${/[sxz]$/i.test(S.namn[b]) ? S.namn[b] : S.namn[b] + 's'} mage.`), h('p', {}, `${S.namn[b]} får inte röra sig på 45 sekunder. ${S.namn[a]} får göra vad som helst, utom att röra mobilen.`), h('p.svag', {}, 'Rör den sig förlorar den som ligger ner.'), fyll(), knapp('Vi är redo', async () => { try { await globalThis.DeviceMotionEvent?.requestPermission?.(); } catch { /* spelas utan sensor */ } kor(); }), lank('Nej, inte nu', klar));
  }
  function bana(klar) {
    const g = S.g, b = BANA[g.niva], a = g.tur; let i = -1, kvar = 0, sist = performance.now(), slag = 0;
    const text = h('h1', { 'aria-live': 'assertive' }, ''), prickar = b.steg.map(() => h('i')), start = () => {
      visa(h('div.prickar', { 'aria-hidden': 'true' }, prickar), fyll(), text, fyll(), tomknapp('Avbryt', klar));
      const nasta = () => { if (++i >= b.steg.length) { clearInterval(id); g.hetta = Math.min(100, g.hetta + 20); st.klang(); visa(fyll(), h('h1', {}, 'Ni klarade banan.'), h('p', {}, 'Det märks.'), fyll(), knapp('Fortsätt', klar)); return; } prickar[i].className = 'pa'; const t = fmt(b.steg[i][0], a); text.textContent = t; text.animate([{ opacity: 0, filter: 'blur(12px)' }, { opacity: 1, filter: 'none' }], 500); kvar = b.steg[i][1] * 1000; if (i) st.klang(); if (st.val.rost) st.las(t); };
      const id = setInterval(() => { const nu = performance.now(); if (pausad()) { sist = nu; return; } kvar -= nu - sist; sist = nu; if (nu > slag) { slag = nu + 950 - i * 90; st.slag(); } if (kvar <= 0) nasta(); }, 80); satt(() => clearInterval(id)); sist = performance.now(); nasta(); };
    visa(fyll(), h('p.svag', {}, 'Bonusbana'), h('h1.small', {}, b.namn), h('p', {}, 'Lägg mobilen där ni ser den. Den byter av sig själv, så ni har händerna fria.'), fyll(), knapp('Starta banan', start), lank('Nej, inte nu', klar));
  }
  function extra(klar) { const g = S.g, k = dra(EXTRA.filter(x => x.h <= g.niva + 1 && x.h >= g.niva - 1), x => x.x); plotsligt('Extra hett', () => kort({ ...k, a: g.tur, rubrik: 'Extra hett' }, { oppet: true, glod: true, klar: () => { g.hetta = Math.min(100, g.hetta + 20); klar(); }, passa: klar })); }
  function avbrott(klar) { const g = S.g, k = dra(PLOTSLIGT.filter(x => x.h <= g.niva && x.h >= g.niva - 1), x => x.x), t = fmt(k.x, g.tur); plotsligt('Plötsligt', () => k.t ? timer({ t: k.t }, t, klar) : (visa(fyll(), h('h1', {}, t), fyll(), knapp('Klart', klar), tomknapp('Nej', klar)))); }

  const ALLA = { extra: [1, 4, extra], bana: [1, 4, bana], hjul: [2, 3, hjul], stubin: [1, 3, stubin], reflex: [1, 2, reflex], stilla: [3, 3, stilla], avbrott: [1, 2, avbrott], uppdrag: [2, 2, uppdrag] };
  function hand(klar, vilken) {
    const g = S.g; g.forut ??= []; const kan = Object.keys(ALLA).filter(k => ALLA[k][0] <= g.niva && !g.forut.includes(k) && (k !== 'uppdrag' || !g.uppdrag?.pagar));
    const k = vilken || slump(kan.flatMap(x => Array(ALLA[x][1]).fill(x))); g.forut = [k, ...g.forut].slice(0, 4); spara(); ALLA[k][2](klar);
  }
  return { hand, uppdragKlart };
}
