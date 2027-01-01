// Fra ingredienslinjer til varer i butikken. Ren logik uden DOM og netværk.
import { norm, parseNum, isHeading, LINE } from './lib.js';

/* ---------- Katalog ----------
   find:  genkender ingrediensen i opskriften      q:   søgeord hos Prej (et eller flere)
   ja:    varens navn skal passe                   nej: og må ikke passe her
   kat:   tilladte varegrupper (ukendt gruppe er ok)
   g:     gram pr. styk   d: gram pr. ml   std: mængde, når opskriften ikke nævner nogen
   base: har man ofte hjemme   en: én pakke rækker altid
   øko: søgeord til den økologiske udgave, når det ikke bare er "øko " + q */
const V = [];
const add = (navn, find, q, ja, o = {}) => V.push({ navn, find: new RegExp(`(?<![a-zæøå])(?:${find})`), q, ja, d: 1, ...o });
const GRØNT = /groent|^frugt$|citrus/, KRYD = /krydderier/, URTER = /krydderurter|groent/, BAG = /mel-sukker|bagning/, KONS = /konserves|mexicansk|dressing|groent/, MEJERI = /floede|maelk|yoghurt|smoer|ost|mejeri/;
const KØD = /koed|kylling|fjerkrae|bacon/, TØR = /pasta|ris-og/;

// Kød og fisk
add('Kyllingefilet', 'kylling(e|ebryst)?(filet|bryst)\\w*', 'kyllingebrystfilet', /kylling\w*(filet|bryst)|brystfilet/, { kat: KØD, nej: /lemon|citron|skiver|stegt|krydret|marineret|bbq|strimler|i tern|paneret|indbagt/, g: 150 });
add('Kyllingeoverlår', 'kyllinge?(over)?lår\\w*', 'kyllingeoverlår', /overlår/, { kat: KØD, nej: /stegt|krydret|marineret|bbq/, g: 120 });
add('Hel kylling', 'kylling(?![a-zæøå])', 'hel kylling', /kylling/, { kat: KØD, nej: /skiver|filet|lår|vinger|stegt|hakket|nugget|strimler|spyd|pølse/, g: 1300 });
add('Hakket oksekød', 'hakket okse\\w*|oksekød(?! i)', 'hakket oksekød', /(hakket|hk\.) ?okse/, { kat: KØD, nej: /grønt|plante|gris|kalv|svin/ });
add('Hakket grisekød', 'hakket (gris|svin)\\w*', 'hakket grisekød', /hakket (gris|svin|flæsk)/, { kat: KØD });
add('Hakket kalv og flæsk', 'hakket kalv\\w*', 'hakket kalv', /hakket.*kalv/, { kat: KØD });
add('Bacon', 'bacon', 'bacon i skiver', /bacon/, { kat: /bacon|koed/, nej: /kalkun|med bacon|m\. ?bacon|pølse|ost|kylling|svøb|vegansk|plante/ });
add('Laks', 'lakse?(filet\\w*)?', 'laksefilet', /laks/, { kat: /fisk/, nej: /røget|gravad|varmrøget|paté|salat/, g: 125 });
add('Rejer', 'rejer', 'rejer', /rejer/, { kat: /fisk|frost/, nej: /salat|chips|ost/ });
// Mejeri og æg
add('Æg', 'æg(?!te)\\w*', 'skrabeæg', /æg/, { kat: /aeg/, nej: /kogte|helæg|hvide|blomme|vagtel|pasteur/, g: 60, øko: 'økologiske æg' });
add('Smør', 'smør(?!bar|repost)\\w*', 'smør', /(^|\s)smør(\s|$)/, { kat: /smoer/, nej: /laktosefri|citron|hvidløg|pisket|plante/ });
add('Piskefløde', 'piskefløde|fløde(?!ost|skum)\\w*', 'piskefløde', /piskefløde/, { kat: MEJERI, nej: /lactofree|laktosefri/ });
add('Madlavningsfløde', 'madlavningsfløde|fløde 1\\d ?%', 'madlavningsfløde', /madlavning|madfløde|fløde.*(8|9|15|18) ?%/, { kat: MEJERI, nej: /lactofree|laktosefri|plante|havre|soja|ost/ });
add('Creme fraiche', 'creme fraiche', 'creme fraiche', /(creme|cremefine) ?fraiche/, { kat: MEJERI, nej: /lactofree|laktosefri|paprika|dressing|krydder|urter/ });
add('Græsk yoghurt', 'græsk yoghurt|(tyrkisk )?yoghurt med høj\\w*', 'græsk yoghurt', /(græsk|tyrkisk|10 ?%).*yoghurt|yoghurt.*(græsk|tyrkisk|10 ?%)/, { kat: /yoghurt/, nej: /vanilje|honning|bær|lactofree/ });
add('Yoghurt naturel', 'yoghurt(?! med høj)( naturel)?', 'yoghurt naturel', /yoghurt.*naturel|naturel.*yoghurt/, { kat: /yoghurt/, nej: /lactofree|drikke|soja|kokos/ });
add('Mælk', '(sød|let|mini|skummet)?mælk', 'letmælk', /(let|sød|mini|skummet)mælk/, { kat: /maelk/, nej: /kakao|lactofree|laktosefri|jordbær/ });
add('Kærnemælk', 'kærnemælk', 'kærnemælk', /kærnemælk/, { kat: /maelk|yoghurt/ });
add('Skyr', 'skyr', 'skyr naturel', /skyr/, { kat: /yoghurt|skyr/, nej: /vanilje|bær|drikke|pære|banan/ });
add('Mascarpone', 'mascarpone', 'mascarpone', /mascarpone/, { kat: /ost/ });
add('Flødeost', 'flødeost', 'flødeost naturel', /(flødeost|smøreost).*(naturel|original)|(naturel|original).*(flødeost|smøreost)|philadelphia original/, { kat: /ost/ });
add('Revet ost', 'revet (ost|mozzarella|cheddar)|ost(?![a-zæøå])', 'revet ost', /revet|pizzatopping|pizza ?ost/, { kat: /ost|mexicansk/, nej: /hård|parmesan|plante|vegansk|grana/, d: 0.4 });
add('Mozzarella', '(frisk )?mozzarella', 'mozzarella', /mozzarella/, { kat: /ost/, nej: /revet|sticks|panere/ });
add('Feta', 'feta\\w*|salatost', 'feta', /feta|salatost|salattern/, { kat: /ost|maelk/, nej: /olie|plante|dip/ });
add('Parmesan', 'parmesan\\w*|parmigiano', 'parmigiano reggiano', /parmesan|parmigiano|grana padano/, { kat: /ost/, d: 0.4 });
// Frugt og grønt
add('Løg', 'løg(?![a-zæøå])', 'løg', /(^|\s)løg(\s|$)/, { kat: GRØNT, nej: /ristede|i tern|rødløg|bundt|sylte|hvide løg/, g: 100 });
add('Rødløg', 'rødløg', 'rødløg', /rødløg|røde løg/, { kat: GRØNT, nej: /sylte|tern/, g: 90 });
add('Forårsløg', 'forårsløg', 'forårsløg', /forårsløg/, { kat: GRØNT, en: true });
add('Hvidløg', 'hvidløg\\w*', 'hvidløg', /hvidløg/, { kat: GRØNT, nej: /olie|tern|hakket|brød|smør|flødeost|tomat|pulver/, g: 50, fed: 5 });
add('Purløg', 'purløg', 'purløg', /purløg/, { kat: /groent|krydder/, nej: /tørret|frøsne|frost|ost|rygeost/, en: true });
add('Porrer', 'porrer?(?![a-zæøå])', 'porrer', /porre/, { kat: GRØNT, nej: /tern|skiver|snittede/, g: 200 });
add('Kartofler', '(kogte )?kartof\\w*', 'kartofler', /kartof/, { kat: GRØNT, nej: /lægge|bruning|mos|flødekart|søde? ?kart|baby|nemme|pomfrit|både|små/, g: 90, std: { n: 500, unit: 'g' } });
add('Søde kartofler', 'søde? ?kartof\\w*', 'søde kartofler', /sød\w* ?kartof/, { kat: GRØNT, nej: /frites|tern/, g: 300 });
add('Gulerødder', 'guler[oø]d\\w*', 'gulerødder', /gulerødder|gulerod/, { kat: GRØNT, nej: /revet|snack|baby|ærter/, g: 90 });
add('Tomater', 'tomat(er)?(?![a-zæøå])', 'tomater', /tomat/, { kat: GRØNT, nej: /hakkede|flåede|cherry|cocktail|soltørre|puré|passata|tern|snack/, g: 90 });
add('Cherrytomater', 'cherry ?tomat\\w*', 'cherrytomater', /(cherry|blomme|snack|cocktail)\w* ?tomat|tomat.*cherry/, { kat: GRØNT, nej: /hakkede/, g: 12 });
add('Peberfrugt', 'peberfrugt\\w*', 'rød peber', /peberfrugt|rød peber|peber rød/, { kat: GRØNT, nej: /stødt|hel |kværn|tern|grillet|strimler|mini|snack/, g: 180 });
add('Agurk', 'agurk\\w*', 'agurk', /agurk/, { kat: GRØNT, nej: /sylte|salat|drue|skole|snack|mini/, g: 350 });
add('Spidskål', 'spidskål', 'spidskål', /spidskål/, { kat: /groent|salat/, nej: /salat|snittet/, g: 700 });
add('Rødkål', 'rødkål', 'rødkål', /rødkål/, { kat: GRØNT, nej: /glas|syltet|færdig/, g: 1000 });
add('Salat', '(hjerte|iceberg|romaine|feld)?salat(?!ost)', 'salat', /salat|romaine|iceberg/, { kat: /salat|groent/, nej: /kartoffel|æg|dressing|ost|agurk|kål/, en: true });
add('Spinat', 'spinat', 'spinat', /spinat/, { kat: GRØNT, nej: /fettuccine|pasta|ravioli|feta/ });
add('Champignon', '(champignon|svampe)\\w*', 'champignon', /champignon/, { kat: GRØNT, nej: /skiver|suppe/, g: 15 });
add('Broccoli', 'broccoli', 'broccoli', /broccoli/, { kat: GRØNT, nej: /blomkål|gratin|blanding/, g: 400 });
add('Squash', 'squash|courgette', 'squash', /squash|courgette/, { kat: GRØNT, g: 300 });
add('Avocado', 'avocado\\w*', 'avocado', /avocado/, { kat: GRØNT, nej: /tern|balsam|guacamole|olie|dip/, g: 170 });
add('Citron', 'citron(?!grees|græs)\\w*', 'citroner', /citron/, { kat: GRØNT, kræv: true, nej: /græs|saft|ingefær|yoghurt|te$/, g: 110, saft: 40 });
add('Lime', 'lime(?![a-zæøå])\\w*|limesaft', 'lime', /(^|\s)lime(s|frugt\w*)?(\s|$)/, { kat: GRØNT, kræv: true, nej: /saft|blade/, g: 75, saft: 25 });
add('Appelsin', 'appelsin\\w*', 'appelsiner', /appelsin/, { kat: GRØNT, kræv: true, nej: /juice|saft/, g: 220, saft: 80 });
add('Æbler', 'æble\\w*', 'æbler', /æble/, { kat: GRØNT, kræv: true, nej: /juice|most|mos|tørre|skiver/, g: 150 });
add('Bananer', 'banan\\w*', 'bananer', /banan/, { kat: GRØNT, kræv: true, nej: /chips|tørre/, g: 130 });
add('Jordbær', 'jordbær', 'jordbær', /jordbær/, { kat: GRØNT, kræv: true, nej: /tørre|mynte|mix/, g: 18 });
add('Hindbær', 'hindbær', 'hindbær', /hindbær/, { kat: GRØNT, kræv: true, nej: /tørre|mix/ });
add('Ingefær', '(frisk )?ingefær', 'ingefær', /ingefær/, { kat: /urter|groent|frugt(?!snack)/, kræv: true, nej: /shot|syltet|stødt|juice/, g: 50, en: true });
add('Persille', '(frisk\\w* )?persille', 'persille', /persille/, { kat: URTER, nej: /rod|tørret|hvidløg|flødeost/, en: true });
add('Basilikum', '(frisk )?basilikum', 'basilikum', /basilikum/, { kat: /groent|krydder/, nej: /tomat|pesto/, en: true });
add('Frisk koriander', '(frisk\\w* )koriander|håndfuld koriander', 'koriander', /koriander/, { kat: URTER, kræv: true, nej: /stødt|hel/, en: true });
add('Mynte', 'mynte', 'mynte', /mynte/, { kat: URTER, kræv: true, nej: /te(?![a-zæøå])/, en: true });
add('Chili', '(frisk )chili|chili(?!flager|pulver)(?= ?frugt|,|$)', 'chili', /chili/, { kat: GRØNT, kræv: true, nej: /sauce|olie/, en: true });
// Konserves
add('Majs', 'majs(?!mel|stiv|tort)\\w*', 'majs', /majs/, { kat: /konserves|groent|mexicansk/, nej: /baby|kolbe|pop|kiks|tortilla|stivelse|mix/ });
add('Hakkede tomater', '(hakkede|flåede) tomater', 'hakkede tomater', /(hakkede|flåede).*tomat|tomat.*(hakkede|flåede)/, { kat: KONS, nej: /hvidløg|basilikum|chili|oregano/ });
add('Tomatpassata', '(tomat ?)?passata', 'passata', /passata/, { kat: KONS });
add('Tomatpuré', '(koncentreret )?tomatpure', 'tomatpuré', /tomat ?pur|tomatkoncentrat|koncentreret tomat/, { kat: KONS, d: 1.1, en: true });
add('Kokosmælk', 'kokosmælk', 'kokosmælk', /kokosmælk/, { nej: /drik/ });
add('Kidneybønner', 'kidney\\w*', 'kidneybønner', /kidney/, {});
add('Kikærter', 'kikærter', 'kikærter', /kikært/, { kat: /konserves|ris-og/, nej: /mel|snack/ });
add('Bouillon', '(hønse|okse|grønt\\w*|kyllinge)?bouillon\\w*', 'bouillon', /bouillon|boullion/, { kat: KRYD, base: true, en: true });
// Brød, ris og pasta
add('Tortillas', '(majs)?tortilla\\w*', 'tortillas', /tortilla/, { nej: /chips|glutenfri|mini/, g: 45 });
add('Naanbrød', 'naan\\w*', 'naan', /naan/, { g: 120 });
add('Ris', '(basmati|jasmin|løse )?ris(?![a-zæøå])', 'basmati ris', /basmati|jasmin/, { kat: TØR, nej: /kogepose|minut|færdig|mix/, d: 0.85 });
add('Grødris', 'grødris', 'grødris', /grødris/, { kat: TØR, d: 0.85 });
add('Pasta', 'pasta(?!sauce)|spaghetti|penne|fusilli|tagliatelle|lasagne\\w*', 'pasta', /pasta|spaghetti|penne|fusilli/, { kat: TØR, nej: /sauce|salat|frisk|glutenfri/ });
add('Rugbrød', 'rugbrød', 'rugbrød', /rugbrød/, { kat: /broed/, nej: /chips|blanding/ });
// Bagning
add('Hvedemel', 'hvedemel|mel(?![a-zæøå])', 'hvedemel', /hvedemel/, { kat: BAG, nej: /fuldkorn|tipo|manitoba|durum|strong/, d: 0.6, base: true });
add('Fuldkornshvedemel', 'fuldkorns?( |-)?(hvede)?mel', 'fuldkorns hvedemel', /fuldkorn\w* ?hvedemel|hvedemel.*fuldkorn/, { kat: BAG, d: 0.6 });
add('Rugmel', 'rugmel', 'rugmel', /rugmel/, { kat: BAG, d: 0.55 });
add('Sukker', '(rør)?sukker(?![a-zæøå])', 'sukker', /(^|\s)(rør)?sukker(\s|$)/, { kat: BAG, nej: /hugget|knald|vanilje|perle|sylte|kokos|bage/, d: 0.85, base: true });
add('Flormelis', 'flormelis', 'flormelis', /flormelis/, { kat: BAG, d: 0.5 });
add('Brun farin', '(brun )?farin', 'brun farin', /farin(\s|$)/, { kat: BAG, d: 0.8 });
add('Vaniljesukker', 'vaniljesukker', 'vaniljesukker', /vaniljesukker/, { kat: BAG, d: 0.8, base: true });
add('Vaniljestang', 'vaniljestang|vaniljestænger', 'vaniljestang', /vaniljest/, { en: true });
add('Kakao', 'kakao\\w*', ['kakaopulver', 'kakao'], /kakao/, { kat: /mel-sukker|bagning|kakao/, nej: /chokolade|drik|drys|shake|mælk|nesquik|instant/, d: 0.4 });
add('Mørk chokolade', '(mørk )?chokolade\\w*', 'mørk chokolade 70%', /mørk.*chokolade|chokolade.*(mørk|5\d ?%|6\d ?%|7\d ?%)/, { kat: /chokolade|bagning|slik/, nej: /bar(?![a-zæøå])|müsli|nødder|mint|marcipan|karamel|kiks|dragé|hasselnød|appelsin|orange|mimose|riskiks|mango|havsalt|peanut|fyld|hindbær|mandel|is(?![a-zæøå])/ });
add('Hvid chokolade', 'hvid chokolade', 'hvid chokolade', /hvid.*chokolade|chokolade.*hvid/, { kat: /chokolade|bagning|slik/, nej: /bar(?![a-zæøå])|müsli|nødder|kiks|mandel|bær|is(?![a-zæøå])|mørk|mælke/ });
add('Husblas', 'husblas', 'husblas', /husblas/, { en: true });
add('Bagepulver', 'bagepulver', 'bagepulver', /bagepulver/, { base: true, en: true });
add('Gær', 'gær(?![a-zæøå])', 'gær', /(^|\s)gær(\s|$)|tørgær/, { kat: /aeg|bagning|mel/, nej: /flager/, en: true });
add('Havregryn', 'havregryn', 'havregryn', /havregryn/, { nej: /kiks|bar(?![a-zæøå])/, d: 0.4 });
add('Honning', 'honning', 'honning', /honning/, { kat: /marmelade|honning|bagning/, nej: /sennep|melon|ristet/, d: 1.4, base: true });
add('Mandler', 'mandel\\w*|mandler', 'mandler', /mandel|mandler/, { kat: /noedder|bagning|snack|frugt/, nej: /salt|røgede|ristede|mælk|chokolade|drik/, d: 0.5 });
add('Pinjekerner', 'pinjekerner', 'pinjekerner', /pinjekerner/, { en: true });
// Krydderier og olie
const KR = { kat: KRYD, d: 0.5, base: true, en: true };
add('Salt', '(hav|flage|bord|køkken)?salt(?![a-zæøå])', 'fint salt', /(^|\s|bord|hav|køkken)salt(\s|$)/, { ...KR, med: true, nej: /opvask|kværn|smør|hjorte|hvidløg|chili|flager|trøffel/ });
add('Peber', '(sort |hvid )?peber(?![a-zæøå])', 'sort peber', /(sort|hel|stødt|kværnet).*peber|peber.*(sort|hel|stødt)/, { ...KR, nej: /kværn(?!et)|citron/ });
add('Spidskommen', '(stødt )?spidskommen', 'stødt spidskommen', /spidskommen/, KR);
add('Paprika', '(røget )?paprika', 'paprika', /paprika/, { ...KR, nej: /chips|mix/ });
add('Gurkemeje', '(stødt )?gurkemeje', 'gurkemeje', /gurkemeje/, { ...KR, nej: /shot|te|frisk/ });
add('Stødt koriander', 'stødt koriander', 'stødt koriander', /koriander/, { ...KR, nej: /frisk|potte/ });
add('Garam masala', 'garam masala', 'garam masala', /garam masala/, { ...KR, nej: /sauce|pasta/ });
add('Cayennepeber', 'cayenne\\w*', 'cayennepeber', /cayenne/, KR);
add('Chiliflager', 'chili ?flager|chilipulver|stødt chili', 'chiliflager', /chili/, { ...KR, nej: /sauce|hvidløg|olie/ });
add('Oregano', '(tørret )?oregano', 'oregano', /oregano/, KR);
add('Timian', '(tørret )?timian', 'timian', /timian/, KR);
add('Kanel', '(stødt )?kanel', 'stødt kanel', /kanel/, { ...KR, nej: /snegl|sukker/ });
add('Kardemomme', '(stødt )?kardemomme', 'kardemomme', /kardemomme/, KR);
add('Karry', 'karry(?!pasta)', 'karry', /karry/, { ...KR, nej: /pasta|sauce|sild|salat/ });
add('Texmex-krydderi', 'tex-?mex\\w*|taco ?krydderi', 'taco krydderi', /(taco|tex ?mex|fajita).*(kryd|mix|seasoning)|krydderi.*taco/, { kat: /kryd|mexicansk/, en: true });
add('Olivenolie', 'olivenolie', 'olivenolie', /olivenolie/, { kat: /olie/, d: 0.9, base: true, en: true });
add('Olie', '(raps|solsikke)?olie(?![a-zæøå])', 'rapsolie', /rapsolie|solsikkeolie|madolie/, { kat: /olie/, nej: /spray|mayo/, d: 0.9, base: true, en: true });
add('Eddike', '\\w*eddike', 'eddike', /eddike/, { kat: /olie-eddike|dressing/, nej: /balsamico|chips/, base: true, en: true });
add('Sennep', '\\w*sennep', 'dijonsennep', /sennep/, { nej: /dressing|sild|sauce/, base: true, en: true });
add('Soja', 'soja(sauce)?(?![a-zæøå])', 'soja sauce', /soja ?sauce|soja(\s|$)/, { kat: /sauce|asiat|dressing/, base: true, en: true });

export const CATALOG = V;
const WATER = /^(lunkent |koldt |kogende |varmt )?vand(?![a-zæøå])/;

/* ---------- Ingredienslinjer til behov ---------- */

const SPOON = { spsk: 15, tsk: 5, dessertske: 10, knivspids: 0.5 };
const ML = { l: 1000, liter: 1000, dl: 100, cl: 10, ml: 1, ...SPOON };
const GRAM = { g: 1, gr: 1, gram: 1, kg: 1000, mg: 0.001 };

/** Mængden i linjen som { n, unit: 'g' | 'ml' | 'stk' | 'fed' }, eller null når der ikke står nogen. */
export function parseNeed(line, factor = 1) {
  const m = line.match(LINE);
  if (!m) return { need: null, rest: line };
  const n = parseNum(m[4] ?? m[2]) * factor; // "2-3 fed": regn med det høje tal
  const tail = m[5].trim();
  const unit = norm(tail).match(/^([a-zæøå]+)\.?(?=\s|$)/)?.[1];
  const rest = tail.replace(/^\S+\s*/, '');
  if (GRAM[unit]) return { need: { n: n * GRAM[unit], unit: 'g' }, rest };
  if (ML[unit]) return { need: { n: n * ML[unit], unit: 'ml' }, rest };
  if (unit === 'fed') return { need: { n, unit: 'fed' }, rest };
  const inside = tail.match(/\((?:ca\.?|cirka)?\s*(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i); // "1 dåse majs (150 g)"
  if (inside) return { need: { n: n * parseNum(inside[1]), unit: inside[2].toLowerCase() }, rest: tail };
  return { need: { n, unit: 'stk' }, rest: unit === 'stk' ? rest : tail };
}

function recognise(text) {
  const t = norm(text).replace(/\bpuré/g, 'pure');
  let best = null;
  for (const v of V) {
    const m = v.find.exec(t);
    if (!m) continue;
    // Ordet, der står først, vinder ("smør eller olie"); derefter det mest præcise.
    const end = m.index + m[0].length;
    if (!best || m.index < best.at || (m.index === best.at && end > best.end)) best = { v, at: m.index, end };
  }
  return best?.v;
}

const cleanName = (s) => s.replace(/\(.*?\)/g, '').split(/,| eller | til | hvis /)[0].replace(/^(evt\.?|eventuelt|lidt|en|et|friske?|stor[et]?|små?|lille|modne?|økologiske?)\s+/gi, '').trim();

/** Samler linjerne til varer, så løg i to dele af opskriften bliver til ét køb. */
export function toItems(lines, factor = 1) {
  const items = new Map();
  for (const line of lines) {
    if (isHeading(line)) continue;
    const { need, rest } = parseNeed(line, factor);
    for (const part of need ? [rest] : rest.split(/ og /)) { // "salt og peber"
      const text = norm(part).trim();
      if (!text || WATER.test(text)) continue;
      const v = recognise(part);
      const navn = v?.navn ?? cleanName(part);
      if (!navn) continue;
      const it = items.get(navn) ?? { navn, v: v ?? null, q: [v?.q ?? norm(navn).slice(0, 60)].flat(), needs: [], lines: [], blommer: 0, hvider: 0 };
      it.lines.push(line);
      if (/æggeblomme/.test(text)) it.blommer += need?.n ?? 1;
      else if (/æggehvide/.test(text)) it.hvider += need?.n ?? 1;
      else if (need) it.needs.push({ ...need, saft: /saft/.test(text) });
      items.set(navn, it);
    }
  }
  return [...items.values()].map((it) => {
    const eggs = Math.max(it.blommer, it.hvider); // blommer og hvider kommer fra de samme æg
    if (eggs) it.needs.push({ n: eggs, unit: 'stk' });
    if (!it.needs.length && it.v?.std) it.needs.push(it.v.std);
    return { navn: it.navn, q: it.q, qEco: [it.v?.øko ?? it.q.map((q) => `øko ${q}`)].flat(), v: it.v, needs: it.needs, lines: it.lines, base: !!it.v?.base };
  });
}

/* ---------- Valg af vare ---------- */

// Omregner et behov til pakkens egen enhed.
function inUnit(need, unit, v) {
  const piece = v?.g ?? 100, d = v?.d ?? 1;
  let g;
  if (need.unit === 'g') g = need.n;
  else if (need.unit === 'ml') g = v?.saft && need.saft ? (need.n / v.saft) * piece : need.n * d;
  else if (need.unit === 'fed') g = need.n * (v?.fed ?? 5);
  else if (unit === 'stk') return need.n;
  else g = need.n * piece;
  return unit === 'stk' ? g / piece : unit === 'ml' ? g / d : g;
}

/** Hvor mange pakker skal der til? */
export function packs(item, p) {
  const { v, needs } = item;
  if (v?.en || !needs.length || !p.quantity || !['g', 'ml', 'stk'].includes(p.unit)) return 1;
  // Ukendt vare talt i stykker: pakkens vægt siger ikke noget, så regn med én pakke.
  if (!v?.g && p.unit !== 'stk' && needs.every((x) => x.unit === 'stk')) return 1;
  const total = needs.reduce((sum, x) => sum + inUnit(x, p.unit, v), 0);
  return Math.max(1, Math.ceil(total / p.quantity - 0.05)); // 400 g kød til 410 g er fint
}

const cost = (n, c) => (c.multi_buy && n >= c.multi_buy.quantity
  ? Math.floor(n / c.multi_buy.quantity) * c.multi_buy.price + (n % c.multi_buy.quantity) * c.price
  : n * c.price);

// Smagsvarianter og færdigvarer, som aldrig er selve ingrediensen.
const NEVER = /(^|\s)(m\.|med)\s|smag(\s|$)|pålægssalat|balsam|shampoo|babymad/;

/** Økologisk ifølge navnet, eller et mærke, der kun laver økologi. */
export const isEco = (p) => /(^|[^a-zæøå])(øko|øgo(?![a-zæøå])|änglamark|ænglamark|gram slot|urtekram|naturmælk)/.test(norm(`${p.name} ${p.brand ?? ''}`));

/** Den billigste vare i butikken, der dækker behovet, eller null. Med eco vælges økologisk, hvis butikken har det. */
export function pick(item, products, eco = false) {
  return (eco && pick(item, (products ?? []).filter(isEco))) || cheapest(item, products);
}

function cheapest(item, products) {
  const { v } = item;
  let best = null;
  for (const p of products ?? []) {
    const c = p.chain_price, name = norm(p.name);
    if (!c?.price || (NEVER.test(name) && !v?.med)) continue;
    if (v) {
      if (!v.ja.test(name) || v.nej?.test(name)) continue;
      if (v.kat && (p.subcategory_slug ? !v.kat.test(p.subcategory_slug) : v.kræv)) continue;
    } else if (!tokensIn(item.navn, name)) continue;
    const n = packs(item, p);
    const total = cost(n, c);
    if (!best || total < best.total || (total === best.total && (c.unit_price ?? 1e9) < best.unitPrice)) {
      best = { id: p.id, name: p.name, size: p.quantity ? `${String(p.quantity).replace('.', ',')} ${p.unit}` : '', n, total, unitPrice: c.unit_price ?? 1e9, offer: !!c.is_offer, eco: isEco(p), sure: !!v };
    }
    if (!v) break; // ukendt ingrediens: stol på det bedste søgeresultat
  }
  return best;
}
const tokensIn = (a, b) => (norm(a).match(/[a-zæøå]{3,}/g) ?? ['§']).every((w) => b.includes(w));

/* ---------- Sammenligning ---------- */

/** rows: [{ item, offers: { kæde: pick } }]. Giver hver butik og det bedste butikspar, billigst først.
    Med eco går økologisk forud for prisen, når en vare kan købes to steder. */
export function compare(rows, chains, eco = false) {
  const better = (a, b) => (eco ? !!b.eco - !!a.eco : 0) || a.total - b.total;
  const live = rows.filter((r) => chains.some((c) => r.offers[c]));
  const avg = (r) => {
    const t = chains.map((c) => r.offers[c]?.total).filter(Boolean);
    return t.reduce((a, b) => a + b, 0) / t.length;
  };
  const plan = (set) => {
    const lines = live.map((r) => {
      const found = set.filter((c) => r.offers[c]).sort((a, b) => better(r.offers[a], r.offers[b]));
      return found.length ? { row: r, chain: found[0], ...r.offers[found[0]] } : { row: r, chain: null, total: avg(r) };
    });
    const missing = lines.filter((l) => !l.chain);
    return { chains: set.filter((c) => lines.some((l) => l.chain === c)), lines, missing, eco: lines.filter((l) => l.eco).length, total: lines.reduce((s, l) => s + l.total, 0) };
  };
  const by = (a, b) => a.total - b.total || a.missing.length - b.missing.length;
  const single = chains.map((c) => plan([c])).filter((p) => p.chains.length).sort(by);
  const pairs = chains.flatMap((a, i) => chains.slice(i + 1).map((b) => plan([a, b]))).filter((p) => p.chains.length === 2)
    .sort((a, b) => (eco ? b.eco - a.eco : 0) || by(a, b));
  const [p, s] = [pairs[0], single[0]];
  const pair = p && s && ((eco && p.eco > s.eco) || (p.total < s.total && (!eco || p.eco === s.eco))) ? p : null;
  return { single, pair, unknown: rows.filter((r) => !live.includes(r)) };
}
