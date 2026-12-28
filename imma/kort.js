// Innehållet i Imma. @a är den som agerar, @b är partnern, @as och @bs är genitiv.
// t = tid i sekunder. dold = tiden visas inte.
export const NIVA = [null,
  { namn: 'Laddat', rad: 'Bara ord. Ingen rör någon.' },
  { namn: 'Retas', rad: 'Nära. Men inte ända fram.' },
  { namn: 'Beröra', rad: 'Händerna får börja leta.' },
  { namn: 'Hett', rad: 'Nu släpper vi på reglerna.' },
  { namn: 'Kokande', rad: 'En styr. En ger sig.' },
  { namn: 'Utan broms', rad: 'Allt ni har hållit inne med.' }];

// Frågorna man svarar hemligt på. h = lägsta nivå. g/r = ge/få, annars gäller det båda.
// kort = [prata, smaka, göra fullt ut]
export const LOCKELSE = [
  { id: 'berom', h: 2, namn: 'Beröm', g: 'Berömma min partner, högt och utan att skämmas', r: 'Få höra hur bra jag är, mitt i allt', kort: [
    { x: '@a, säg tre saker om @bs kropp som du tänker på när ni är isär. Släpp inte blicken.' },
    { x: '@a, rör @b långsamt och berätta hela tiden vad du tycker om det du känner.', t: 120 },
    { x: '@a, ta hand om @b precis som du vill. Varje gång @b tappar andan ska du säga hur vackert det är.', t: 240, dold: 1 }] },
  { id: 'ord', h: 2, namn: 'Råa ord', s: 'Säga och höra sådant vi aldrig skulle säga i dagsljus', kort: [
    { x: '@a, viska det fräckaste du vågar i @bs öra. Sedan viskar @b något fräckare tillbaka.' },
    { x: '@a, beskriv vad du tänker göra med @b senare. Ett steg i taget. Dina händer får inte hjälpa till.', t: 90 },
    { x: 'Rör varandra, men bara så länge någon av er pratar. Blir det tyst stannar allt.', t: 240 }] },
  { id: 'framling', h: 2, namn: 'Främlingar', s: 'Låtsas att vi aldrig har träffats', kort: [
    { x: 'Ni har just fått syn på varandra i en hotellbar. @a, säg din första replik. @b, gör det inte för lätt.' },
    { x: 'Ni är främlingar i en hiss som har stannat. @a, ta ett steg närmare. Prata bara som främlingar.', t: 120 },
    { x: 'En enda natt. Inga namn, inget i morgon. Gör det ni aldrig hade vågat med någon ni skulle möta igen.', t: 360, dold: 1 }] },
  { id: 'klader', h: 2, namn: 'Kläderna på', s: 'Ha så bråttom att kläderna får sitta kvar', kort: [
    { x: '@a, vilket plagg på @b är svårast att tänka klart bredvid? Berätta vad det gör med dig.' },
    { x: 'Tryck er mot varandra med alla kläder på. Inget får knäppas upp, hur gärna ni än vill.', t: 120 },
    { x: 'Ni har bråttom. Flytta bara undan det som absolut är i vägen.', t: 300 }] },
  { id: 'hemligt', h: 2, namn: 'Hemligt bland folk', s: 'Dela en het hemlighet bland folk, utan att någon annan märker något', kort: [
    { x: 'Bestäm ett ord ni kan säga var som helst, som bara ni vet betyder ”jag vill ha dig nu”. Säg det till varandra tills det känns.' },
    { x: 'Låtsas att ni sitter på en middag. @a, låt handen vandra under bordet. @b, håll masken och prata om vädret.', t: 90 },
    { x: 'Middagen är slut och ni är äntligen ensamma. Ta igen varje minut ni fick hålla er.', t: 300 }] },
  { id: 'olja', h: 2, namn: 'Varma händer', g: 'Smörja in min partner, länge och noga', r: 'Ligga still och bli smord från topp till tå', kort: [
    { x: '@a, visa med ett finger i @bs handflata hur du tänker röra resten.' },
    { x: '@a, värm händerna och massera @bs rygg. Gå lägre för varje varv, och vänd precis innan det blir för mycket.', t: 180 },
    { x: '@a, hela @b är din. Lämna inte en enda bit orörd. Spara det bästa till allra sist.', t: 420, dold: 1 }] },
  { id: 'uppassad', h: 2, namn: 'Uppassning', g: 'Passa upp, och bara tänka på min partner', r: 'Bli uppassad utan att behöva ge något tillbaka', kort: [
    { x: '@b, önska dig tre saker av @a ikväll. En oskyldig, en mindre oskyldig och en du nästan inte vågar säga.' },
    { x: '@a, fråga @b: ”Vad får jag göra för dig?” Gör det. Fråga igen.', t: 180 },
    { x: 'Nu handlar allt om @b. @a, din enda uppgift är att det ska bli för mycket att stå emot.', t: 420, dold: 1 }] },
  { id: 'order', h: 3, namn: 'Order', g: 'Bestämma, och bli åtlydd', r: 'Lämna över kontrollen och lyda', kort: [
    { x: '@a, ge @b en enkel order med lugn röst. Vänta tills den är utförd. Säg sedan: ”Bra.”' },
    { x: '@a bestämmer var @b ska stå, hur och hur länge. @b svarar bara ”ja”, eller ”stopp” om det behövs.', t: 150 },
    { x: '@b tillhör @a en stund. En order i taget, varje gång lite djärvare än den förra.', t: 360 }] },
  { id: 'bindel', h: 3, namn: 'Ögonbindel', g: 'Ta ifrån min partner synen', r: 'Inte få se vad som kommer', kort: [
    { x: '@b, blunda. @a, håll handen nära utan att nudda. @b, säg var du känner värmen.', t: 60 },
    { x: '@a, bind för @bs ögon. Rör vid @b på fem ställen. Vänta alldeles för länge mellan varje.', t: 150 },
    { x: '@bs ögon är förbundna. @a, använd allt du har: andedräkt, läppar, händer, tystnad. Avslöja aldrig vad som kommer härnäst.', t: 420, dold: 1 }] },
  { id: 'spegel', h: 3, namn: 'Spegeln', s: 'Se oss själva i spegeln medan det händer', kort: [
    { x: 'Ställ er framför en spegel. @a, stå bakom @b och berätta vad du ser. Prata med spegelbilden.' },
    { x: '@a, klä långsamt av @b framför spegeln. Ingen av er får titta bort.', t: 180 },
    { x: 'Stanna framför spegeln. Fortsätt så långt ni vill, och håll kvar varandras blickar i glaset.', t: 360, dold: 1 }] },
  { id: 'roller', h: 3, namn: 'Roller', s: 'Spela ett spel där en av oss har övertaget', kort: [
    { x: 'Välj roller: chefen och konsulten, tjuven och vakten, stjärnan och journalisten. @a, vem vill du vara, och vad vill du komma undan med?' },
    { x: 'Ni är i era roller. @b har något @a vill veta. @a, få det ur @b utan att höja rösten.', t: 180 },
    { x: 'Spelet är avslöjat och ingen av er vill sluta. Gör upp om saken. Stanna i rollerna ända till slutet.', t: 420, dold: 1 }] },
  { id: 'is', h: 3, namn: 'Is och hetta', s: 'Leka med kallt och varmt mot huden', kort: [
    { x: '@a, andas varmt mot @bs nacke. Blås sedan svalt på samma ställe. Fråga vilket som var värst.' },
    { x: 'Hämta is. @a, låt den smälta längs @bs nyckelben och följ dropparna med munnen.', t: 120 },
    { x: 'Turas om med kyla och varm mun. Varje gång den ena ryser får den andra gå lite längre.', t: 300 }] },
  { id: 'marken', h: 3, namn: 'Märken', g: 'Bita, suga och lämna spår', r: 'Bära ett märke som bara vi vet om', kort: [
    { x: '@b, peka på ett ställe där ett märke skulle få finnas. @a, kyss det så lätt du kan. Än så länge.' },
    { x: '@a, använd tänderna försiktigt längs @bs axel. @b, säg ”mer” tills det är precis lagom.', t: 90 },
    { x: '@a, lämna ett märke på stället @b väljer. Gör sedan @b så yr att märket glöms bort till i morgon.', t: 300 }] },
  { id: 'tyst', h: 3, namn: 'Tysta', s: 'Tvingas vara helt tysta, fast det nästan inte går', kort: [
    { x: '@a, kyss @bs hals. @b får inte ge ifrån sig ett ljud.', t: 45 },
    { x: 'Någon kan höra er. @a gör sitt bästa för att @b ska låta. @b gör allt för att låta bli.', t: 150 },
    { x: 'Allt är tillåtet, utom ljud. Den som låter först får vänta medan den andra får sin vilja fram.', t: 300 }] },
  { id: 'dusch', h: 3, namn: 'Under vattnet', s: 'Fortsätta i duschen', kort: [
    { x: '@a, beskriv vad som skulle hända om du klev in i duschen hos @b utan förvarning.' },
    { x: 'Gå till duschen. Tvätta varandra väldigt långsamt. Det här räknas inte som något annat. Ännu.', t: 300 },
    { x: 'Stanna under det varma vattnet tills ingen av er kommer ihåg varför ni gick dit.', t: 480, dold: 1 }] },
  { id: 'vanta', h: 4, namn: 'På gränsen', g: 'Föra min partner nästan ända fram, och stanna', r: 'Hållas kvar på gränsen tills jag inte står ut', kort: [
    { x: '@b, berätta hur det märks på dig att du är nära. @a, lyssna noga. Du kommer att behöva det.' },
    { x: '@a, för @b mot gränsen och stanna. Vänta tills andningen lugnat sig. Gör om det.', t: 240 },
    { x: '@a bestämmer när. @b får be, men svaret är nej de första tre gångerna.', t: 480, dold: 1 }] },
  { id: 'be', h: 4, namn: 'Säg det', g: 'Få min partner att be om det', r: 'Behöva be om det jag vill ha', kort: [
    { x: '@b, säg vad du vill ha av @a. En gång till, långsammare. En gång till, som du menar det.' },
    { x: '@a, stanna varje gång det blir riktigt bra. Fortsätt bara när @b ber om det.', t: 180 },
    { x: '@b får precis det @b ber om, varken mer eller mindre. @a, låtsas gärna att du inte hörde.', t: 420 }] },
  { id: 'bunden', h: 4, namn: 'Bundna händer', g: 'Binda min partners händer', r: 'Få händerna bundna och inte kunna ta för mig', not: 'Bind löst med något mjukt som går att öppna direkt. Aldrig runt halsen, och lämna aldrig den som är bunden ensam.', kort: [
    { x: '@a, håll @bs handleder i ett lätt grepp. @b, berätta hur det känns att inte komma loss.' },
    { x: '@a, bind @bs händer med något mjukt. Kyss dig sedan nedåt, och ta god tid på dig.', t: 180 },
    { x: '@bs händer är bundna. @a, ta för dig av allt som @b inte längre kan skynda på.', t: 420, dold: 1 }] },
  { id: 'smisk', h: 4, namn: 'Smisk', g: 'Ge smisk', r: 'Få smisk', not: 'Bara på rumpan. Börja löst och gå uppåt först när partnern vill.', kort: [
    { x: '@a, lägg handen på @bs rumpa och låt den ligga kvar. @b, säg en siffra från ett till tio: hur hårt skulle du vilja?' },
    { x: '@a, fem smällar. Stryk med handen efter varje. @b räknar högt och säger ”hårdare” eller ”mjukare”.' },
    { x: '@b över @as knä. Blanda smällar och smekningar tills @b inte vet vilket som är vilket.', t: 240 }] },
  { id: 'titta', h: 4, namn: 'Betraktad', g: 'Titta på medan min partner njuter för sig själv', r: 'Bli betraktad medan jag njuter för mig själv', kort: [
    { x: '@a, berätta vad du skulle vilja se om @b trodde att ingen tittade.' },
    { x: '@b, rör vid dig själv så som du gör när du är ensam. @a sitter en bit bort och får bara titta.', t: 150 },
    { x: '@b visar allt. @a får prata, men inte röra. Inte förrän @b säger ”kom hit”.', t: 300, dold: 1 }] },
  { id: 'grepp', h: 4, namn: 'Fast grepp', g: 'Ta tag i min partner på riktigt', r: 'Bli tagen i med fast hand', kort: [
    { x: '@a, dra @b intill dig med ett ryck. Stanna där. Säg ingenting.', t: 45 },
    { x: '@a, pressa @b mot väggen och kyss @b som om ni blivit osams och just ångrat er.', t: 120 },
    { x: '@a, ta @b så som du brukar hålla tillbaka från att göra. @b, säg bara till om du vill ha mer eller mindre.', t: 360 }] },
  { id: 'leksak', h: 4, namn: 'Leksaker', s: 'Låta en leksak vara med', kort: [
    { x: 'Har ni en favorit i lådan? @a, berätta vad du skulle göra med den om du fick bestämma. Har ni ingen: vilken skulle ni köpa?' },
    { x: 'Hämta en leksak, eller något len och oväntat som en fjäder eller sidenscarf. @a, låt @b vänja sig vid den, överallt utom där @b vill ha den.', t: 150 },
    { x: '@a har kontrollen över leksaken. @b har ingen kontroll alls.', t: 420, dold: 1 }] },
  { id: 'fantasi', h: 4, namn: 'Någon mer', s: 'Fantisera om att vi inte är ensamma. Bara i fantasin', not: 'Det här stannar i fantasin. Att ni säger det betyder inte att ni ska göra det.', kort: [
    { x: 'Någon tittar på er just nu, i fantasin. @a, vad ser den personen?' },
    { x: '@a, viska en fantasi där ni inte är ensamma. @b får ställa tre frågor, och du måste svara ärligt.', t: 180 },
    { x: 'Fortsätt fantasin tillsammans, med ord och händer. Låt den bli precis så förbjuden som ni vill.', t: 420, dold: 1 }] },
];

// Kort för hemligheter som ni själva har smugit in. @x är hemligheten.
export const SMUGET = [
  { x: 'Ni vill båda: ”@x”. @a, berätta när du först tänkte på det.' },
  { x: '”@x”. @a, visa hur en försiktig början skulle kunna se ut. @b, visa vad du vill ha mer av.', t: 180 },
  { x: '”@x”. Nu är det på riktigt. Gör det på ert sätt.', t: 420, dold: 1 }];

export const SANNING = [null, [
  '@a, berätta om en gång du ville ha @b men inte kunde visa det.',
  '@a, vad lade du märke till först hos @b? Och vad låtsades du att du inte såg?',
  '@a, när har @b varit som snyggast utan att veta om det?',
  '@a, vilket minne av er två tar du fram när du är ensam?',
  '@a, vad tror du att @b tänker på just nu? @b svarar bara varmt eller kallt.',
  '@a, vilken liten sak gör @b som får dig att tappa tråden?',
  '@a, om ni träffades första gången ikväll, hur skulle du få med @b hem?'], [
  '@a, var vill du bli kysst när du inte får bestämma själv?',
  '@a, vad har du varit nära att fråga @b om, men svalt i sista sekunden?',
  '@a, berätta om en dröm med @b som du aldrig har nämnt.',
  '@a, vad gör dig mest otålig: ord, blickar eller händer? Beskriv varför.',
  '@a, vilken plats hemma har du haft oanständiga tankar om?',
  '@a, vad har du läst, sett eller hört som gjorde dig varmare än du ville erkänna?',
  '@a, när var du senast tyst om vad du ville? Säg det nu.'], [
  '@a, vad tror folk aldrig om dig som @b borde få veta?',
  '@a, beskriv en beröring av @b som du fortfarande kan känna.',
  '@a, vill du oftast ta kommandot eller slippa? Och ikväll?',
  '@a, vad vill du att @b ska göra oftare, men tycker är pinsamt att be om?',
  '@a, vilken gräns har flyttat sig för dig genom åren?',
  '@a, vad är det mest vågade du har tänkt mitt i en helt vanlig vardag?'], [
  '@a, vilken fantasi har du aldrig berättat färdigt? Börja. Du får sluta när du vill.',
  '@a, vad skulle du göra med @b om ingen av er mindes det i morgon?',
  '@a, vad gör ni redan som du skulle vilja ha dubbelt så länge?',
  '@a, vad skäms du lite för att du gillar? @b svarar med en egen.',
  '@a, vilka ord vill du höra när du är som mest otålig?',
  '@a, vad har du provat på egen hand som @b inte vet om?'], [
  '@a, beskriv exakt hur du vill att nästa tio minuter ska kännas.',
  '@a, vad vill du att @b slutar vara försiktig med?',
  '@a, vad skulle få dig att ge upp all kontroll just nu?',
  '@a, säg det du har hållit inne med hela kvällen.'], [
  '@a, vad vill du ha nu? Du får bara använda fem ord.',
  '@a, vilken av kvällens hemligheter vill du göra om, och vad ska vara annorlunda?',
  '@a, vad är nästa sak du vill våga med @b?']];

export const GOR = [null, [
  { x: 'Se varandra i ögonen utan att prata. Den som ler får ge en komplimang som svider lite.', t: 60 },
  { x: '@a, säg @bs namn på tre sätt. Det sista ska få @b att titta bort.' },
  { x: '@a, viska en mening som slutar mitt i. @b får inte veta resten förrän senare.' },
  { x: '@a, beskriv @bs mun så noga att @b blir medveten om den.' },
  { x: 'Sätt er så nära ni kan utan att nudda. Andas i samma takt.', t: 75 },
  { x: '@a, skicka ett meddelande till @bs mobil som inte borde läsas på jobbet. @b läser det tyst, här och nu.' },
  { x: '@a, titta på @b från hår till fot. Långsamt. @b får inte prata.', t: 45 }], [
  { x: 'Låt läpparna nästan nudda varandra. Håll ut så länge ni kan.', t: 60, dold: 1 },
  { x: '@a, låt fingertopparna gå från @bs handled till nacken. Använd hela tiden du har.', t: 60 },
  { x: '@a, kyss @bs hals på tre ställen. Pausa så länge före det tredje att @b hinner undra.' },
  { x: '@a, knäpp upp något på @b. Nöj dig med det.' },
  { x: '@a, sätt dig bakom @b och andas mot nacken. Händerna håller du för dig själv.', t: 60 },
  { x: '@a, sätt dig i @bs knä. Eller låt @b sitta i ditt. Rör er så lite ni klarar.', t: 90 },
  { x: '@a, bit försiktigt i @bs underläpp. Dra dig undan när @b vill ha mer.' },
  { x: 'Dansa tätt till en låt i huvudet. Ingen av er får kyssa den andra.', t: 90 }], [
  { x: '@a, ta av @b ett plagg. Kyss huden som var under det, men ingen annanstans.' },
  { x: '@a, kyss dig från @bs öra till höften. Vänd om precis där det blir spännande.', t: 90 },
  { x: '@b, lägg @as hand där du vill ha den. @a får inte flytta den, bara låta den ligga.', t: 60 },
  { x: '@a, låt händerna gå under kläderna. De får bara stanna där det är varmast.', t: 90 },
  { x: 'Klä av varandra till underkläderna. Den som skyndar sig får börja om.' },
  { x: '@a, utforska insidan av @bs lår. Bara med fingertoppar. Bara nästan.', t: 90, dold: 1 },
  { x: 'Kyss varandra som om det är allt ni får göra ikväll.', t: 120 },
  { x: '@a, ligg ovanpå @b helt stilla. Den som rör sig först har erkänt något.', t: 90, dold: 1 },
  { x: '@a, hitta tre ställen på @b som ger gåshud. Ett av dem ska vara nytt.' }], [
  { x: '@b, visa med @as hand exakt hur du vill bli rörd. Släpp sedan taget.', t: 120 },
  { x: '@a, ta av det sista @b har på sig. Med tänderna, om det går.' },
  { x: '@a, kyss allt mellan @bs navel och knän. Lova inget.', t: 120, dold: 1 },
  { x: 'Hud mot hud, inget emellan. Rör er tillsammans, men gå inte hela vägen.', t: 150 },
  { x: '@a, hitta en takt som får @b att blunda. Byt den precis när @b har vant sig.', t: 150, dold: 1 },
  { x: 'Rör varandra samtidigt. Håll kvar blicken, även när det blir svårt.', t: 150 },
  { x: '@a, låt munnen ta samma väg som händerna nyss tog.', t: 150 },
  { x: '@b ligger på mage. @a börjar vid nacken och tar sig nedåt, tills @b vänder sig om av sig själv.', t: 180, dold: 1 },
  { x: '@a, viska vad du ska göra. Räkna till tio. Gör det.' }], [
  { x: '@a, använd bara munnen. @b styr takten med handen i ditt hår.', t: 240 },
  { x: '@a, gör det @b tycker allra bäst om. Sluta när det är som bäst.', t: 180, dold: 1 },
  { x: '@b får inte röra @a, hur mycket det än behövs. @a, gör det svårt.', t: 210, dold: 1 },
  { x: 'Ge och få på samma gång. Den som tappar koncentrationen gör det av rätt anledning.', t: 240 },
  { x: '@a tar plats överst och bestämmer allt: hur nära, hur långsamt, hur länge.', t: 240 },
  { x: '@a, för @b så långt det går utan att gå över. @b säger till i sista stund.', t: 240 },
  { x: 'Varannan minut byter ni vem som bestämmer. Den som får makten vill oftast hämnas.', t: 240 },
  { x: '@a, ta med @b till ett annat ställe än sängen. Börja om där, utan att be om lov två gånger.', t: 240 }], [
  { x: 'Så långsamt ni bara kan. Den som vill ha mer får säga det högt.', t: 300, dold: 1 },
  { x: '@a väljer ställning. När det är som bäst väljer @b en ny.', t: 360 },
  { x: 'Så nära det går att komma. Stanna helt stilla. Vänta. Fortsätt när ingen av er står ut.', t: 300, dold: 1 },
  { x: '@a, ta det du har velat ha hela kvällen. @b, låt det märkas.', t: 360 },
  { x: '@a får allt. @b ger. Ni byter inte förrän @a inte kan prata i hela meningar.', t: 360, dold: 1 },
  { x: 'Hitta ett tempo ni aldrig brukar ha. Håll det.', t: 360 },
  { x: '@a, ta @b ända till kanten och stanna. Två gånger. Tredje gången är det @b som bestämmer hur det slutar.', t: 420 },
  { x: 'Ansikte mot ansikte. Titta inte bort, inte ens på slutet.', t: 420, dold: 1 }]];

export const GISSA = [
  { h: 1, q: 'Vad får mig att bli het snabbast?', o: ['Ett ord i örat', 'En blick', 'En hand på rätt ställe', 'Att få vänta'] },
  { h: 1, q: 'När tänker jag oftast på dig så?', o: ['På morgonen', 'Mitt på dagen', 'När du är borta', 'Precis innan jag somnar'] },
  { h: 1, q: 'Vad är jag mest blyg för?', o: ['Att be om något', 'Att låta', 'Att bli tittad på', 'Att ta kommandot'] },
  { h: 1, q: 'Vilket rum skulle jag välja, om inte sovrummet?', o: ['Köket', 'Badrummet', 'Hallen', 'Ett som inte är vårt'] },
  { h: 2, q: 'Var vill jag bli kysst först?', o: ['Halsen', 'Bakom örat', 'Ryggen', 'Betydligt längre ner'] },
  { h: 2, q: 'Vilken sorts hemlighet bär jag på?', o: ['En fantasi', 'Något jag har provat', 'Något jag vill be om', 'Alla tre'] },
  { h: 2, q: 'Vad skulle jag helst höra dig säga?', o: ['”Kom hit.”', '”Rör dig inte.”', '”Snälla.”', '”Du är min.”'] },
  { h: 3, q: 'Vem vill jag vara ikväll?', o: ['Den som styr', 'Den som ger sig', 'Den som retas', 'Någon helt annan'] },
  { h: 3, q: 'Vad lockar mest i något förbjudet?', o: ['Att nästan bli påkommen', 'Att göra fel', 'Att inte få bestämma', 'Att ingen annan vet'] },
  { h: 3, q: 'Vad vill jag ha mer av?', o: ['Tid', 'Fasthet', 'Ord', 'Överraskningar'] },
  { h: 4, q: 'Vad är svårast för mig att stå ut med?', o: ['När du stannar', 'När du går långsamt', 'När jag inte får röra', 'När du tittar'] },
  { h: 4, q: 'Hur vågad är min mest hemliga fantasi?', o: ['Söt, egentligen', 'Lite fräck', 'Jag skulle rodna', 'Du skulle tappa hakan'] },
  { h: 5, q: 'Vad vill jag ha allra helst nu?', o: ['Din mun', 'Dina händer', 'Din tyngd', 'Din order'] },
  { h: 5, q: 'Hur vill jag att det slutar?', o: ['Långsamt', 'Hårt', 'Länge', 'Flera gånger'] }];

export const DUELL = [
  { h: 1, x: 'Stirra varandra i ögonen. Den som tittar bort förlorar.' },
  { h: 1, x: 'Turas om att säga något ni vill göra med varandra. Den som upprepar sig eller fnissar förlorar.' },
  { h: 2, x: 'Läppar mot läppar, helt stilla. Den som kysser först förlorar.' },
  { h: 2, x: 'Viska turvis i varandras öron. Den som drar sig undan eller drar in andan förlorar.' },
  { h: 3, x: 'Kyss varandras halsar samtidigt. Den som låter först förlorar.' },
  { h: 3, x: 'En minut var att reta den andra under kläderna. Den som ber om mer förlorar.' },
  { h: 4, x: 'Rör varandra samtidigt. Den som blundar först förlorar.' },
  { h: 5, x: 'Ge varandra allt ni har. Den som först tappar takten förlorar.' }];

// till = nivån där förbudet släpps. vem: a = den andra får det av a, bada = båda.
export const FORBUD = [
  { h: 1, till: 3, x: 'Inga kyssar på munnen' },
  { h: 1, till: 2, x: 'Säg inte varandras namn' },
  { h: 2, till: 4, x: 'Inga händer under kläderna, om inte ett kort säger det' },
  { h: 2, till: 4, x: '@b får inte ta av sig något själv' },
  { h: 3, till: 5, x: '@b måste fråga ”får jag?” före varje kyss' },
  { h: 3, till: 5, x: 'Ingen får röra sig själv' },
  { h: 4, till: 6, x: '@b får inte komma utan att @a säger ja' },
  { h: 5, till: 7, x: 'Ingen får komma före finalen' }];

export const MAKT = { 4: [
  'Stå framför mig. Klä av dig så långsamt att jag blir otålig.', 'Lägg dig ner. Du får inte röra dig medan jag tittar klart.', 'Kyss mig överallt, utom där jag vill ha det mest.', 'Berätta vad du vill ha. Jag avgör om du förtjänar det.', 'Händerna bakom ryggen. Nu är det min tur att röra.'], 5: [
  'Ner på knä. Du vet vad jag vill.', 'Visa hur du gör när du är ensam. Sluta när jag säger till.', 'Ligg still. Jag tar det jag vill ha i min egen takt.', 'Använd munnen. Jag säger till när du får sluta.', 'Säg ”snälla” tills jag tror på dig.'], 6: [
  'Du ligger. Jag bestämmer resten.', 'Ge mig allt, men stanna varje gång jag säger ”vänta”.', 'Vänd dig om. Titta inte bakåt.', 'Ta mig så som jag beskriver det. Exakt så.', 'Du får inte vara klar förrän jag är det.'] };

export const TJANST = [
  { h: 1, x: 'En lång kyss, precis där jag pekar.' }, { h: 1, x: 'Fem minuters massage, var jag vill.' }, { h: 1, x: 'Ett ärligt svar på vilken fråga som helst.' },
  { h: 3, x: 'Ta av dig något. Jag väljer vad.' }, { h: 3, x: 'Två minuter där du inte får röra mig, men jag får röra dig.' },
  { h: 4, x: 'Din mun, mitt val av plats, tre minuter.' }, { h: 4, x: 'Gör om kvällens bästa kort. Bättre.' },
  { h: 5, x: 'Du gör allt jobb. Jag ligger still och njuter.' }, { h: 5, x: 'För mig till gränsen. Jag säger när du får fortsätta.' },
  { h: 6, x: 'Jag väljer ställning, tempo och slut.' }, { h: 6, x: 'En sak du aldrig har gjort för mig. Föreslå, så säger jag ja eller nej.' }];

export const FINAL = [null,
  { x: 'Säg det sista ni inte har sagt. Lägg sedan bort mobilen och bestäm själva vad natten blir.' },
  { x: 'Allt nästan är slut nu. Ge varandra kyssen ni har väntat på.', t: 180, dold: 1 },
  { x: 'Händer, läppar, hud. Ingen tid, inga regler, bara så långt ni båda vill.', t: 300, dold: 1 },
  { x: 'Inget mer nästan. Ta varandra dit ni har varit på väg hela kvällen, med händer och mun.', t: 420, dold: 1 },
  { x: 'Först den ena, sedan den andra. Ingen slutar förrän båda har fått allt.', t: 600, dold: 1 },
  { x: 'Allt ni har hållit inne med. Allt på en gång. Lägg bort mobilen. Den säger inte till den här gången.' }];

export const EFTERAT = [
  'Ligg kvar. Andas tillsammans tills ni är i samma takt.',
  'Hämta vatten till varandra. Den som reser sig får en kyss.',
  'Säg en sak som den andra gjorde ikväll som du kommer att minnas.',
  'Var det något som överraskade dig med dig själv?',
  'Var det något som kändes mindre bra? Säg det nu, medan ni ligger nära.',
  'Håll om varandra en minut utan att säga något.'];
