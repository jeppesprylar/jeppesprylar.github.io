// Klanglabbet – trumset. Varje set är en ljudfil med alla slag efter varandra, i 48 kHz.
// Akustiska slag kommer från Big Rusty Drums, Swirly Drums, Virtuosity Drums och VCSL (alla CC0). Se kits/LICENS.txt.

export const KITS = [
  { id: 'trap', name: 'Trap', info: 'Tung 808, vass hihat', glue: 0.55, room: 0.02, level: 1.42 },
  { id: 'house', name: 'House', info: 'Rak kick, stor klapp', glue: 0.65, room: 0.05, level: 1.5 },
  { id: 'boombap', name: 'Boom bap', info: 'Dammigt 90-tal', glue: 0.8, room: 0.08, level: 1.25 },
  { id: 'akustisk', name: 'Akustiskt', info: 'Riktigt trumset i ett rum', glue: 0.5, room: 0.16, level: 1.35 },
  { id: 'lofi', name: 'Lo-fi', info: 'Mjukt och bandat', glue: 0.7, room: 0.08, level: 1.35 },
  { id: 'original', name: 'Original', info: 'Ljuden som fanns från början', glue: 0, room: 0, level: 1 },
];
export const STYLE_KIT = { trap: 'trap', drill: 'trap', house: 'house', reggaeton: 'house', baile: 'house', boombap: 'boombap', jungle: 'akustisk', lofi: 'lofi' };

// roll: [hårda slag, mjuka slag], varje slag är [start, längd]
const MAP = {"trap":{"kick":[[[12000,36000],[49440,36000]],[]],"snare":[[[86880,14637],[102957,14639],[119036,14637]],[[135113,13568],[150121,14108]]],"hat":[[[165669,4285],[171394,3967],[176801,4273]],[[182514,3703],[187657,4040]]],"clap":[[[193137,14928],[209505,14928],[225873,14928]],[]],"openhat":[[[242241,24000],[267681,24000]],[]],"perc":[[[293121,12319],[306880,12478]],[[320798,11884],[334122,11668]]],"tom":[[[347230,28800],[377470,28800]],[]],"rim":[[[407710,6620],[415770,6528]],[[423738,5723]]],"shaker":[[[430901,6898],[439239,5469],[446148,7098]],[]],"fx":[[[454686,43200]],[]],"bass":[[[499326,81600]],[]],"stab":[[[582366,36000]],[]]},"house":{"kick":[[[12000,24000],[37440,24000]],[]],"snare":[[[62880,14638],[78958,14639],[95037,14637]],[[111114,14639],[127193,14639]]],"hat":[[[143272,6220],[150932,6357],[158729,6342]],[[166511,4973],[172924,5142]]],"clap":[[[179506,17641],[198587,17682],[217709,17430]],[]],"openhat":[[[236579,17941],[255960,17871]],[]],"perc":[[[275271,13363],[290074,12973]],[[304487,11446],[317373,11349]]],"tom":[[[330162,21600],[353202,21600]],[]],"rim":[[[376242,5730],[383412,5747]],[[390599,4800]]],"shaker":[[[396839,8120],[406399,8196],[416035,8295]],[]],"fx":[[[425770,48000]],[]],"bass":[[[475210,26400]],[]],"stab":[[[503050,28800]],[]]},"boombap":{"kick":[[[12000,16048],[29488,15998]],[[46926,16068]]],"snare":[[[64434,16253],[82127,16327],[99894,16300]],[[117634,15996],[135070,16347]]],"hat":[[[152857,7324],[161621,7046],[170107,7156]],[[178703,5854],[185997,5722]]],"clap":[[[193159,9117],[203716,9498],[214654,9312]],[]],"openhat":[[[225406,23279],[250125,23803]],[]],"perc":[[[275368,11470],[288278,11424]],[]],"tom":[[[301142,23037],[325619,22965]],[[350024,21005]]],"rim":[[[372469,8607],[382516,8553]],[[392509,7146]]],"shaker":[[[401095,9112],[411647,9445]],[]],"fx":[[[422532,20160]],[]],"bass":[[[444132,48000]],[]],"stab":[[[493572,43200]],[]]},"akustisk":{"kick":[[[12000,20132],[33572,20085]],[[55097,19432],[75969,20101]]],"snare":[[[97510,21017],[119967,20986],[142393,21267]],[[165100,21688],[188228,21715]]],"hat":[[[211383,9967],[222790,10021],[234251,9965]],[[245656,8378],[255474,8416]]],"clap":[[[265330,19153],[285923,18520],[305883,19563]],[]],"openhat":[[[326886,31509],[359835,31919]],[[393194,27497]]],"perc":[[[422131,14768],[438339,15038]],[[454817,13108]]],"tom":[[[469365,32284],[503089,32297]],[[536826,26474]]],"rim":[[[564740,10307],[576487,10232]],[[588159,9410]]],"shaker":[[[599009,7009],[607458,4031],[612929,5447]],[]],"fx":[[[619816,79925]],[]],"bass":[[[701181,62400]],[]],"stab":[[[765021,59184]],[]]},"lofi":{"kick":[[[12000,18225],[31665,18219]],[[51324,16387],[69151,16374]]],"snare":[[[86965,15406],[103811,15265],[120516,15466]],[[137422,13659],[152521,13642]]],"hat":[[[167603,6386],[175429,6474],[183343,6627]],[[191410,5426],[198276,5573]]],"clap":[[[205289,4679],[211408,4823],[217671,4821]],[]],"openhat":[[[223932,27060],[252432,26848]],[]],"perc":[[[280720,12016],[294176,12027]],[[307643,12001]]],"tom":[[[321084,23036],[345560,23123]],[[370123,21336]]],"rim":[[[392899,7529],[401868,7463],[410771,7426]],[]],"shaker":[[[419637,7088],[428165,4089],[433694,5487]],[]],"fx":[[[440621,38400]],[]],"bass":[[[480461,52800]],[]],"stab":[[[534701,57600]],[]]}};
const MARK = 4800;                                          // första klicket i filen: visar hur mycket avkodaren flyttat ljudet

const cache = {};
/* Hämtar ett set en gång. Ger {roll: {hard: [...], soft: [...]}} */
export function loadKit(id) {
  if (!MAP[id]) return Promise.resolve(null);
  return cache[id] || (cache[id] = fetchKit(id).catch((e) => { delete cache[id]; throw e; }));
}
async function fetchKit(id) {
  const r = await fetch(new URL(`./kits/${id}.m4a?v=1`, import.meta.url)); if (!r.ok) throw new Error('kit ' + r.status);
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, raw = await r.arrayBuffer();
  const buf = await new Promise((ok, no) => { const p = new OC(1, 1, 48000).decodeAudioData(raw, ok, no); p?.catch?.(no); });
  const x = buf.getChannelData(0); let top = 0;
  for (let i = 0; i < 9600; i++) if (Math.abs(x[i]) > Math.abs(x[top])) top = i;
  const off = Math.abs(x[top]) > 0.2 ? top - MARK : 0, out = {};
  for (const role in MAP[id]) {
    const [hard, soft] = MAP[id][role].map((l) => l.map(([a, n]) => x.slice(Math.max(0, a + off), a + off + n)));
    out[role] = { hard, soft };
  }
  return out;
}
