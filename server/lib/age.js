// Works out Mikael's current age from BIRTH_DATE (YYYY-MM-DD) in .env,
// using Norwegian time. LLMs are bad at date maths, so we do it here.

const MONTHS_NO = ["januar", "februar", "mars", "april", "mai", "juni", "juli",
  "august", "september", "oktober", "november", "desember"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

function osloToday() {
  // en-CA formats as YYYY-MM-DD
  const s = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(new Date());
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
}

export function todayText() {
  const { y, m, d } = osloToday();
  return `${d}. ${MONTHS_NO[m - 1]} ${y} (${MONTHS_EN[m - 1]} ${d}, ${y})`;
}

// Returns a short Norwegian + English text about age and birthday, or null.
export function ageText(birthDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate || "");
  if (!match) return null;
  const [by, bm, bd] = match.slice(1).map(Number);
  const t = osloToday();

  const hadBirthdayThisYear = t.m > bm || (t.m === bm && t.d >= bd);
  const age = t.y - by - (hadBirthdayThisYear ? 0 : 1);
  const isBirthdayToday = t.m === bm && t.d === bd;

  const nextYear = hadBirthdayThisYear && !isBirthdayToday ? t.y + 1 : t.y;
  const nextAge = isBirthdayToday ? age : age + 1;
  const daysLeft = Math.round(
    (Date.UTC(nextYear, bm - 1, bd) - Date.UTC(t.y, t.m - 1, t.d)) / 86_400_000
  );

  const no = isBirthdayToday
    ? `Alder og bursdag: Mikael er ${age} år gammel. Han har bursdag i dag! Han er født ${bd}. ${MONTHS_NO[bm - 1]} ${by}.`
    : `Alder og bursdag: Mikael er ${age} år gammel. Han er født ${bd}. ${MONTHS_NO[bm - 1]} ${by}, ` +
      `og fyller ${nextAge} år ${bd}. ${MONTHS_NO[bm - 1]} ${nextYear} (om ${daysLeft} dager).`;
  const en = isBirthdayToday
    ? `Age and birthday: Mikael is ${age} years old. It's his birthday today! He was born on ${MONTHS_EN[bm - 1]} ${bd}, ${by}.`
    : `Age and birthday: Mikael is ${age} years old, born on ${MONTHS_EN[bm - 1]} ${bd}, ${by}. ` +
      `He turns ${nextAge} on ${MONTHS_EN[bm - 1]} ${bd}, ${nextYear} (in ${daysLeft} days).`;

  return `${no} ${en}`;
}
