// Aksanlara duyarsız arama: "ayse" yazınca "Ayşe", "jose" yazınca "José", "muller" yazınca "Müller" bulunur.
const FOLD: Record<string, string> = {
  ı: "i",
  ş: "s",
  ç: "c",
  ğ: "g",
  ö: "o",
  ü: "u",
  â: "a",
  î: "i",
  û: "u",
  ł: "l",
  ø: "o",
  đ: "d",
  ё: "е",
  أ: "ا",
  إ: "ا",
  آ: "ا",
  ى: "ي",
};

/** Latin harfli aksanlı harfin yalın hâli (é → e, ñ → n, ä → a); tek harfe inmiyorsa ya da Latin değilse harfin kendisi */
function plain(lower: string): string {
  const base = lower.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return base.length === 1 && /[a-z]/.test(base) ? base : lower;
}

/** Küçük harfe çevirip aksanları sadeleştirir; metnin uzunluğu değişmez. */
export function fold(text: string): string {
  let out = "";
  for (const ch of text) {
    const lower = ch.toLocaleLowerCase("tr-TR");
    out += lower.length === ch.length ? (FOLD[lower] ?? plain(lower)) : ch;
  }
  return out;
}

export type MatchRange = [start: number, end: number];

/** İsimde aramanın geçtiği aralık; yoksa null */
export function findMatch(name: string, query: string): MatchRange | null {
  const q = fold(query.trim());
  if (!q) return null;
  const index = fold(name).indexOf(q);
  return index === -1 ? null : [index, index + q.length];
}
