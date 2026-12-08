// Very small Norwegian vs English guess, so the model gets a clear instruction.
const NORWEGIAN_WORDS = new Set([
  "hva", "hvem", "hvor", "hvordan", "hvorfor", "hvilke", "hvilken", "når",
  "er", "og", "ikke", "jeg", "du", "han", "hun", "har", "kan", "vil", "skal",
  "på", "med", "til", "fra", "om", "det", "den", "som", "en", "et", "ei",
  "hei", "takk", "fortell", "litt", "noe", "mye", "hans", "seg", "meg", "deg",
  "erfaring", "utdanning", "utdannelse", "jobber", "studerer", "prosjekter", "kontakt",
  "ser", "etter", "jobb", "gammel", "alder", "bor", "kommer", "fra", "hvilket", "hvilken",
  "noen", "nå", "også", "eller", "men", "bare", "være", "vært", "blitt", "blir", "var",
  "hvis", "fordi", "kunne", "skulle", "ville", "må", "får", "gjør", "gjøre", "liker",
  "snakker", "språk", "spiller", "spilte", "laget", "lager", "bygget", "jobbet", "studier",
  "skole", "fritid", "hobbyer", "sin", "sitt", "sine", "dem", "oss", "vi", "dere", "de",
  "hans", "henne", "ham", "denne", "dette", "disse", "her", "der", "nei", "ja", "jo",
  "mange", "flere", "hvem", "ferdigheter", "kompetanse", "lønn", "ansette", "tilgjengelig",
  "prosjekt", "appen", "nettsiden", "fortelle", "vet", "si", "sier", "går", "gikk"
]);
const ENGLISH_WORDS = new Set([
  "what", "who", "where", "how", "why", "which", "when",
  "is", "and", "not", "i", "you", "he", "she", "has", "have", "can", "will",
  "the", "with", "to", "from", "about", "it", "that", "a", "an", "his",
  "hi", "hello", "thanks", "tell", "me", "does", "do", "experience", "education"
]);

export function detectLanguage(text) {
  const lower = text.toLowerCase();
  if (/[æøå]/.test(lower)) return "no";
  const words = lower.match(/[a-z]+/g) || [];
  let no = 0;
  let en = 0;
  for (const w of words) {
    if (NORWEGIAN_WORDS.has(w)) no++;
    if (ENGLISH_WORDS.has(w)) en++;
  }
  return no > en ? "no" : "en";
}
