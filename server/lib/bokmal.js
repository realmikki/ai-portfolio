// Llama 3.1 sometimes slips nynorsk (or dialect) words into Norwegian answers.
// This swaps common ones for standard bokmål. Only used on Norwegian answers.

// Multi-word phrases first.
const PHRASES = [
  ["til dømes", "for eksempel"],
  ["i dag òg", "i dag også"]
];

const WORDS = {
  // pronouns / question words
  eg: "jeg", ho: "hun", dei: "de", deira: "deres", dykk: "dere",
  kva: "hva", kven: "hvem", kvar: "hvor", korleis: "hvordan", kvifor: "hvorfor",
  kvart: "hvert", kvarandre: "hverandre", desse: "disse", sjølv: "selv",
  noko: "noe", nokon: "noen", nokre: "noen", eit: "et", ein: "en", eigen: "egen",
  eige: "eget", eigne: "egne",
  // common small words
  ikkje: "ikke", frå: "fra", berre: "bare", òg: "også", meir: "mer", fleire: "flere",
  mykje: "mye", heile: "hele", hjå: "hos", saman: "sammen", enno: "ennå",
  framleis: "fortsatt", særleg: "særlig", gong: "gang", gonger: "ganger",
  heim: "hjem", heime: "hjemme", veke: "uke", veker: "uker", ei: "en",
  fritida: "fritiden", tida: "tiden", bur: "bor", budde: "bodde",
  // verbs
  vere: "være", vore: "vært", vart: "ble", blei: "ble", veit: "vet", sjå: "se",
  sjåast: "ses", gjer: "gjør", gjere: "gjøre", kjem: "kommer",
  kome: "komme", seier: "sier", treng: "trenger", heiter: "heter", fekk: "fikk",
  gjekk: "gikk", jobba: "jobbet", arbeidde: "arbeidet", spelte: "spilte",
  speler: "spiller", spelar: "spiller", spelarar: "spillere", ønskjer: "ønsker",
  ynskjer: "ønsker", ynskje: "ønske", lærde: "lærte",
  // nouns / adjectives
  mogleg: "mulig", moglegheit: "mulighet", moglegheiter: "muligheter",
  skule: "skole", høgskule: "høyskole", høgskulen: "høyskolen",
  røynsle: "erfaring", røynsler: "erfaringer", døme: "eksempel",
  tydeleg: "tydelig", vanleg: "vanlig", venleg: "vennlig", eigentleg: "egentlig",
  nettstaden: "nettsiden", verksemd: "virksomhet", tilsett: "ansatt", tilsette: "ansatte"
};

// Feminine "-a" endings that read as nynorsk/dialect, e.g. "idrettslinja".
const SUFFIXES = [
  [/([a-zæøå]*linj)a\b/gi, "$1en"],
  [/([a-zæøå]*utdanning)a\b/gi, "$1en"]
];

function matchCase(original, replacement) {
  if (original === original.toUpperCase() && original.length > 1) return replacement.toUpperCase();
  if (original[0] === original[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

// \b doesn't understand æ/ø/å, so use explicit letter boundaries.
const L = "a-zA-ZæøåÆØÅ";
const wordRegex = new RegExp(`(?<![${L}])(${Object.keys(WORDS).join("|")})(?![${L}])`, "gi");

// Links and e-mail addresses must never be changed.
const PROTECTED = /(https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.-]+|\S+\.(?:com|no|app|io|dev)\S*)/gi;

export function toBokmal(text) {
  return text
    .split(PROTECTED)
    .map((part, i) => (i % 2 === 1 ? part : fixPart(part)))
    .join("");
}

function fixPart(text) {
  let out = text;
  for (const [from, to] of PHRASES) {
    out = out.replace(new RegExp(`(?<![${L}])${from}(?![${L}])`, "gi"), m => matchCase(m, to));
  }
  out = out.replace(wordRegex, m => {
    const replacement = WORDS[m.toLowerCase()];
    return replacement ? matchCase(m, replacement) : m;
  });
  for (const [re, to] of SUFFIXES) out = out.replace(re, to);
  return out;
}
