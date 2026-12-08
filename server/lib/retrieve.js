const STOPWORDS = new Set([
  // English
  "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
  "to", "of", "in", "on", "at", "for", "with", "about", "as", "by",
  "and", "or", "but", "if", "so", "than", "that", "this", "these", "those",
  "what", "who", "whom", "which", "when", "where", "why", "how",
  "do", "does", "did", "can", "could", "will", "would", "should",
  "he", "she", "it", "his", "her", "him", "they", "them", "their",
  "i", "you", "your", "me", "my", "we", "us", "our",
  "tell", "please", "like", "likes", "any", "some", "know",
  // Norwegian
  "og", "er", "det", "jeg", "du", "han", "hun", "den", "som", "en", "et", "ei",
  "på", "med", "til", "av", "for", "om", "har", "hva", "hvem", "hvordan",
  "hvor", "hvorfor", "hvilke", "hvilken", "når", "fortell", "kan", "vil",
  "hans", "seg", "meg", "deg", "noe", "litt", "liker", "å", "i", "at",
  // The name is in almost every chunk, so it doesn't help pick one.
  "mikael", "mikaels", "gaup"
]);

function tokenize(text) {
  return text.toLowerCase().match(/[a-zæøå0-9#+.]+/g)?.map(w => w.replace(/\.+$/, "")).filter(Boolean) || [];
}

export function extractKeywords(question) {
  return [...new Set(tokenize(question).filter(w => w.length > 1 && !STOPWORDS.has(w)))];
}

// Groups of words that mean the same thing (English + Norwegian), so an
// English question can still match a Norwegian document and the other way round.
const SYNONYM_GROUPS = [
  ["education", "utdannelse", "utdanning", "skole", "school", "høyskole", "university", "universitet", "bachelor", "study", "studies", "studying", "studerer", "student"],
  ["experience", "erfaring", "arbeidserfaring", "jobb", "job", "jobs", "work", "works", "working", "jobber", "arbeid", "career", "karriere"],
  ["skills", "ferdigheter", "kompetanse", "teknologi", "technologies", "stack", "languages", "språk", "programmeringsspråk", "programming"],
  ["contact", "kontakt", "kontakte", "telefon", "phone", "epost", "e-post", "email", "e-mail", "mail", "linkedin", "reach"],
  ["projects", "project", "prosjekt", "prosjekter", "portfolio", "built", "laget", "bygget"],
  ["hobbies", "hobby", "hobbyer", "fritid", "interests", "interesser", "free", "spare"],
  ["food", "mat", "spise", "eat", "eating", "favourite", "favorite", "favoritt"],
  ["esports", "e-sport", "gaming", "gamer", "games", "spill", "professional", "profesjonell"],
  ["age", "old", "alder", "gammel", "born", "født", "fødselsdato", "birthday", "bursdag", "fødselsdag", "birth", "fyller", "turns"],
  ["live", "lives", "bor", "location", "city", "by", "from", "fra"],
  ["code", "kode", "koden", "kildekode", "github", "repo", "repository", "source"],
  ["link", "linken", "lenke", "lenken", "url", "https", "nettside", "nettsiden", "website"]
];

function expandKeywords(keywords) {
  const expanded = new Set(keywords);
  for (const kw of keywords) {
    for (const group of SYNONYM_GROUPS) {
      if (group.includes(kw)) group.forEach(w => expanded.add(w));
    }
  }
  return [...expanded];
}

function countMatches(haystack, word) {
  let count = 0;
  let i = haystack.indexOf(word);
  while (i !== -1) {
    count++;
    i = haystack.indexOf(word, i + word.length);
  }
  return count;
}

/**
 * Keyword-based chunk retrieval. Each keyword (plus synonyms) is scored by how
 * often it appears in a chunk, weighted by how RARE the word is across all
 * chunks (IDF), so specific words like "taco" beat common ones.
 * Falls back to the first chunks when nothing matches, so the model always
 * gets some real facts instead of an empty context.
 */
export function retrieveRelevantChunks(chunks, question, topK = 5) {
  const keywords = expandKeywords(extractKeywords(question));
  if (keywords.length === 0 || chunks.length === 0) return chunks.slice(0, topK);

  const lowered = chunks.map(c => c.text.toLowerCase());
  const n = chunks.length;
  const idf = {};
  for (const kw of keywords) {
    const df = lowered.filter(t => t.includes(kw)).length;
    idf[kw] = Math.log((n + 1) / (df + 0.5));
  }

  const scored = chunks.map((chunk, i) => {
    let score = 0;
    for (const kw of keywords) {
      const tf = countMatches(lowered[i], kw);
      if (tf > 0) score += (1 + Math.log(tf)) * idf[kw];
    }
    return { ...chunk, score };
  });

  const matched = scored.filter(c => c.score > 0).sort((a, b) => b.score - a.score);
  if (matched.length >= topK) return matched.slice(0, topK);
  // Fill the rest with general chunks (the built-in profile first).
  const rest = scored.filter(c => c.score <= 0);
  return [...matched, ...rest].slice(0, topK);
}
