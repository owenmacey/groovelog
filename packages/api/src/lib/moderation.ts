/**
 * Blocks slurs, threats and harassment in anything members write. Ordinary swearing is allowed
 * (owner's decision, Dec 2026).
 *
 * Words are matched whole, not as fragments: matching fragments used to reject "spicy" and
 * "suspicious". Terms that turn up in normal music talk are left out on purpose, such as
 * "krautrock", "honky tonk", "doo-wop", Gorillaz's "Cracker Island" and Van Dyke Parks.
 * Run `pnpm --filter "@groovelog/api" test` after changing the lists.
 */

/** Blocked wherever they appear, even inside a longer word or username. */
const ANYWHERE = [
  "nigger", "nigga", "faggot", "wetback", "raghead", "towelhead", "jiggaboo", "cameljockey", "shemale",
];

/** Blocked only as a word of their own (or its plural). */
const WHOLE_WORDS = [
  "chink", "spic", "kike", "gook", "beaner", "zipperhead", "coon", "redskin", "injun", "paki", "dago",
  "greaseball", "hymie", "jap", "fag", "tranny", "trannie", "retard", "retarded", "kys",
];

/** Fine to mention in a review, but not to call yourself. */
const NAMES_ONLY = ["nazi", "hitler", "kkk"];
const NAMES_ONLY_ANYWHERE = ["whitepower", "whitesupremacist", "heilhitler", "siegheil"];

const PHRASES = [
  // Not "it makes you want to kill yourself", which people do say about sad records.
  /(?<!want to |wanna )\b(kill|hang|neck) (yourself|urself|your self|yourselves)\b/,
  /\b(hope|wish) (you|u) (die|died|get raped|get killed|get cancer)\b/,
  /\b(i will|ill|im going to|im gonna|i am going to|gonna) (kill|murder|rape) (you|u)\b/,
  /\b(sieg heil|heil hitler|gas the jews|white power)\b/,
];

/** Innocent words and sayings that contain a blocked one. */
const INNOCENT = /\bsnigger(s|ed|ing)?\b|\bniggard(ly)?\b|\bchinks? in\b/g;

const LOOKALIKES: Record<string, string> = {
  "@": "a", "4": "a", "3": "e", "1": "i", "!": "i", "|": "l", "0": "o", $: "s", "5": "s", "7": "t", "+": "t",
};

/** Lower case, no accents or apostrophes, and "n1gg@" read as letters. Plain numbers are left alone. */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u200b-\u200d\ufeff'’]/g, "")
    .replace(/[a-z0-9@$!|+]+/g, (word) =>
      /[a-z]/.test(word) ? word.replace(/[!+|]+$/, "").replace(/[@4310$57!|+]/g, (c) => LOOKALIKES[c] ?? c) : word
    )
    .replace(/ph/g, "f")
    .replace(INNOCENT, " ");
}

/** Lets each letter repeat, so "faaag" still matches "fag". */
const stretched = (word: string) => word.split("").map((c) => `${c}+`).join("");
const anyOf = (words: string[]) => words.map(stretched).join("|");

const anywhere = new RegExp(anyOf(ANYWHERE));
const wholeWord = new RegExp(`^(${anyOf(WHOLE_WORDS)})(e?[sz])?$`);
const nameWord = new RegExp(`^(${anyOf(NAMES_ONLY)})s?$`);
const nameAnywhere = new RegExp(anyOf(NAMES_ONLY_ANYWHERE));

/**
 * Returns `true` if the text is fine to post. Pass `"name"` for usernames and display names,
 * which are held to a slightly stricter list.
 */
export function checkContent(text: string, kind: "text" | "name" = "text"): boolean {
  const clean = normalise(text);
  const words = clean.split(/[^a-z0-9]+/).filter(Boolean);
  // Letters spaced out to dodge the filter ("f a g", "f.a.g") are read as one word.
  const spelledOut = (clean.match(/(?<![a-z0-9])[a-z](?:[^a-z0-9]+[a-z](?![a-z0-9]))+/g) ?? []).map((run) =>
    run.replace(/[^a-z]/g, "")
  );
  // "nig-ger" and "nig_ger" are joined back up, but separate words aren't.
  const joined = clean.replace(/(?<=[a-z])[-_.*]+(?=[a-z])/g, "");

  if (anywhere.test(joined)) return false;
  if ([...words, ...spelledOut].some((w) => wholeWord.test(w) || anywhere.test(w))) return false;
  const plain = words.join(" ");
  if (PHRASES.some((p) => p.test(plain))) return false;

  if (kind === "name") {
    // Digits separate words in names: "nazi88".
    const nameWords = [...text.toLowerCase().split(/[^a-z]+/), ...words, ...spelledOut];
    if (nameWords.some((w) => nameWord.test(w) || wholeWord.test(w))) return false;
    if (nameAnywhere.test(words.join(""))) return false;
  }
  return true;
}

const LINK = new RegExp(
  [
    /https?:\s*\/\//,
    /\bwww\.[a-z0-9]/,
    // Endings that aren't words, so a missing space ("great album.Live version") isn't taken for a link.
    /\b[a-z0-9-]+\.(com|net|org|io|gg|tv|ly|app|dev|xyz|biz|ru|cn|co\.uk)\b/,
    // Any other address with a page after it: "youtu.be/abc", "t.co/abc".
    /\b[a-z0-9-]+\.[a-z]{2,}\/[a-z0-9]/,
  ]
    .map((r) => r.source)
    .join("|"),
  "i"
);

/** Whether the text has a web address in it. */
export const hasLink = (text: string) => LINK.test(text);
