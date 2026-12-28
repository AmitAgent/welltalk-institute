/**
 * Finds a name that is written in Hindi letters instead of English ones, or the other way round, and small spelling
 * mistakes. It cannot find every one: nicknames, and names that are also everyday words, need the teacher's eye.
 */

const CONSONANTS: Record<string, string> = {
  क: "k",
  ख: "kh",
  ग: "g",
  घ: "gh",
  ङ: "n",
  च: "c",
  छ: "c",
  ज: "j",
  झ: "j",
  ञ: "n",
  ट: "t",
  ठ: "t",
  ड: "d",
  ढ: "d",
  ण: "n",
  त: "t",
  थ: "t",
  द: "d",
  ध: "d",
  न: "n",
  प: "p",
  फ: "f",
  ब: "b",
  भ: "b",
  म: "m",
  य: "y",
  र: "r",
  ल: "l",
  ळ: "l",
  व: "v",
  श: "s",
  ष: "s",
  स: "s",
  ह: "h",
};
const VOWELS: Record<string, string> = {
  अ: "a",
  आ: "a",
  इ: "i",
  ई: "i",
  उ: "u",
  ऊ: "u",
  ऋ: "ri",
  ए: "e",
  ऐ: "ai",
  ऑ: "o",
  ओ: "o",
  औ: "au",
  "ा": "a",
  "ि": "i",
  "ी": "i",
  "ु": "u",
  "ू": "u",
  "ृ": "ri",
  "े": "e",
  "ै": "ai",
  "ॉ": "o",
  "ो": "o",
  "ौ": "au",
};
const VIRAMA = "्";
const isHindi = (word: string) => /[ऀ-ॿ]/.test(word);

function toLatin(word: string) {
  // Some letters can be stored with a separate dot. ज्ञ is said "gya".
  const letters = [
    ...word.normalize("NFD").replace(/़/g, "").replace(/ज्ञ/g, "ग्य"),
  ];
  let out = "";
  letters.forEach((letter, i) => {
    const next = letters[i + 1];
    if (CONSONANTS[letter]) {
      out += CONSONANTS[letter];
      const silent =
        next === undefined || next === VIRAMA || /[ािीुूृेैॉोौ]/.test(next);
      if (!silent) out += "a";
    } else if (VOWELS[letter]) out += VOWELS[letter];
    else if (letter === "ं" || letter === "ँ") out += "n";
  });
  return out;
}

/**
 * Hindi letters do not show which short "a" is silent: "सरला" is Sarla. Longer words are compared without them, and
 * keep the last letter.
 */
const withoutShortA = (sound: string) => {
  const short = sound[0] + sound.slice(1, -1).replace(/a/g, "") + sound.at(-1);
  return short.length >= 4 ? short : sound;
};

/** How a word sounds, roughly: "Suneeta", "Sunita" and "सुनीता" are the same, and so are "Shweta" and "श्वेता". */
export function soundOf(word: string): string {
  const latin = isHindi(word)
    ? toLatin(word)
    : word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return latin
    .replace(/x/g, "ks")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/ee|ea/g, "i")
    .replace(/oo|ou/g, "u")
    .replace(/[wv]/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/([bcdgjklmnprstv])h/g, "$1")
    .replace(/m(?=[pb])/g, "n")
    .replace(/(.)\1+/g, "$1");
}

/** Words teachers write often. A near miss of a name that is one of these is only a word. */
const EVERYDAY = new Set(
  `about active after again always answer asked asking attempt audience aware basic better brave brief bright calm
  careful check class clear clearly close confident content correct could debate detail dialogue during effort ending
  energy english enough example excellent expression facts fluency fluent focus formal friendly good grade grammar great
  group habit happy heard hesitant idea ideas improve knows large later learn least lesson level linking listen listened
  little logic longer looked loud lower manner marks meaning minute mistake mixed money moral natural needs nervous never
  notes other pause pauses phrase place points polite practice practise prepare proper quick quiet reach reading ready
  reason repeat right rushed sentence sharp short should simple slowly small smile smiled smooth sounds speak speaker
  speaking speech spoke stage start started steady still stood story strong structure style summary taken talked teach
  tense tenses thanks their there these thing think three tone topic topics tried under usage using value verbs very
  voice vocabulary weak while whole words work worked works write wrong young
  accha achha bahut bilkul bolna bolne theek thoda zyada karna karta karte karti samajh sunna sahi galat कारण`.split(
    /\s+/,
  ),
);

/** One letter added, left out, changed, or two swapped. */
export function isOneOff(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return (
    x.slice(1) === y.slice(1) ||
    x === y.slice(1) ||
    x.slice(1) === y ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
}

/** The words of a note that are very likely one of these names, though not spelled like it. */
export function likeNames(words: readonly string[], names: readonly string[]) {
  const known = names.map((name) => ({
    plain: name.toLowerCase(),
    hindi: isHindi(name),
    sound: soundOf(name),
  }));
  return words.filter((word) => {
    // "Ashaji", "आशाजी"
    const plain = word.toLowerCase().replace(/(?<=.{3})(?:ji|जी)$/u, "");
    const hindi = isHindi(plain);
    const sound = soundOf(plain);
    return known.some((name) => {
      if (plain === name.plain) return true;
      if (EVERYDAY.has(plain)) return false;
      if (sound === name.sound)
        return sound.length >= (hindi === name.hindi ? 4 : 3);
      if (hindi !== name.hindi)
        return withoutShortA(sound) === withoutShortA(name.sound);
      return (
        !hindi &&
        !name.hindi &&
        Math.min(plain.length, name.plain.length) >= 5 &&
        plain[0] === name.plain[0] &&
        isOneOff(plain, name.plain)
      );
    });
  });
}
