// Instant search over the whole catalogue: Arabic and English, tolerant of spelling mistakes.
// An inverted index maps each normalized word to the products that contain it; a query word matches a
// word in the index exactly, as a prefix, as an Arabic/English synonym, or within 1-2 typing errors.

const AR_DIGITS = /[٠-٩۰-۹]/g;
export function normalize(s) {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")         // é -> e
    .replace(/[ً-ٰٟـ]/g, "")                // Arabic diacritics, tatweel
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(AR_DIGITS, d => String((d.charCodeAt(0) & 0xf) % 10));
}
export const tokens = s => normalize(s).split(/[^a-z0-9؀-ۿ]+/).filter(w => w && (w.length > 1 || /\d/.test(w)));

// Common shopping words, so an Arabic query finds products that only have an English name (and the reverse).
const PAIRS = [
  ["ايفون", "iphone"], ["ايباد", "ipad"], ["ماك", "mac"], ["ابل", "apple"], ["سامسونج", "samsung"], ["سوني", "sony"], ["هواوي", "huawei"],
  ["شاومي", "xiaomi"], ["بلايستيشن", "playstation"], ["بلاستيشن", "playstation"], ["اكس بوكس", "xbox"], ["اكسبوكس", "xbox"], ["نينتندو", "nintendo"],
  ["لابتوب", "laptop"], ["تلفزيون", "tv"], ["تلفاز", "tv"], ["شاشه", "monitor"], ["سماعه", "headphones"], ["سماعات", "headphones"], ["ساعه", "watch"],
  ["جوال", "phone"], ["هاتف", "phone"], ["تلفون", "phone"], ["شاحن", "charger"], ["كيبورد", "keyboard"], ["ماوس", "mouse"], ["كاميرا", "camera"],
  ["طابعه", "printer"], ["مكيف", "air conditioner"], ["ثلاجه", "refrigerator"], ["غساله", "washing"], ["مكنسه", "vacuum"], ["مروحه", "fan"],
  ["عطر", "perfume"], ["حذاء", "shoes"], ["احذيه", "shoes"], ["جوتي", "shoes"], ["قميص", "shirt"], ["بنطلون", "pants"], ["جاكيت", "jacket"],
  ["دجاج", "chicken"], ["لحم", "beef"], ["تونه", "tuna"], ["سلمون", "salmon"], ["بيض", "eggs"], ["حليب", "milk"], ["زبادي", "yogurt"],
  ["جبن", "cheese"], ["خبز", "bread"], ["رز", "rice"], ["سكر", "sugar"], ["زيت", "oil"], ["شاي", "tea"], ["قهوه", "coffee"], ["ماي", "water"], ["ماء", "water"],
  ["بروتين", "protein"], ["كرياتين", "creatine"], ["واي", "whey"], ["فيتامين", "vitamin"], ["مكملات", "supplements"],
  ["ريد بول", "red bull"], ["ريدبول", "redbull"], ["مونستر", "monster"], ["طاقه", "energy"],
  ["خيمه", "tent"], ["تخييم", "camping"], ["كشته", "camping"], ["دمبل", "dumbbell"], ["اوزان", "weights"], ["جهاز مشي", "treadmill"], ["سير", "treadmill"],
];
const SYN = new Map();
for (const [a, b] of PAIRS) for (const [x, y] of [[normalize(a), normalize(b)], [normalize(b), normalize(a)]]) {
  const k = x.split(" ")[0];
  (SYN.get(k) || SYN.set(k, []).get(k)).push(y);
}

// Edit distance with an early exit once it exceeds `max` (adjacent swaps count as one error).
export function within(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return false;
    prev2 = prev; prev = cur;
  }
  return prev[b.length] <= max;
}
const allowed = w => w.length >= 8 ? 2 : w.length >= 4 ? 1 : 0;

export class Index {
  // docs: array of strings per product: [name words (weight 2), other words (weight 1)]
  constructor(docs) {
    this.size = docs.length;
    this.words = new Map();  // word -> Int32Array-like list of (doc << 1 | inName)
    docs.forEach(([main, extra], d) => {
      const seen = new Set();
      for (const [text, w] of [[main, 1], [extra, 0]]) for (const t of tokens(text)) {
        if (seen.has(t)) continue;
        seen.add(t);
        (this.words.get(t) || this.words.set(t, []).get(t)).push(d << 1 | w);
      }
    });
    this.byLen = [];
    for (const w of this.words.keys()) (this.byLen[w.length] ||= []).push(w);
  }
  // Words in the index that a query word can stand for, each with a match quality (3 exact .. 1 fuzzy).
  expand(q, last) {
    const out = new Map(), add = (w, s) => { if (this.words.has(w) && !(out.get(w) >= s)) out.set(w, s); };
    add(q, 3);
    for (const s of SYN.get(q) || []) for (const t of s.split(" ")) add(t, 3);
    if (q.length >= 2 && (last || q.length >= 3)) {   // prefix: "playst" -> playstation (any word from 3 letters, the word being typed from 2)
      for (let L = q.length + 1; L < this.byLen.length; L++) for (const w of this.byLen[L] || []) if (w.startsWith(q)) add(w, 2);
    }
    const k = allowed(q) || (q.length === 3 && out.size === 0 ? 1 : 0);  // a 3-letter word with no match at all may be a typo ("wey")
    if (k) for (let L = q.length - k; L <= q.length + k; L++) for (const w of this.byLen[L] || [])
      if (w[0] === q[0] || /\d/.test(q) === false && w[1] === q[1]) { if (!out.has(w) && within(q, w, k)) add(w, 1); }
    return out;
  }
  // Returns Map(doc -> score). Every query word must match; if nothing matches all, products matching all but one are returned.
  search(query) {
    const qs = tokens(query);
    if (!qs.length) return null;
    const per = qs.map((q, i) => {
      const m = new Map();
      for (const [w, s] of this.expand(q, i === qs.length - 1)) for (const p of this.words.get(w)) {
        const d = p >> 1, sc = s * 2 + (p & 1) * 2 - (w.length - q.length > 3 ? 1 : 0);
        if (!(m.get(d) >= sc)) m.set(d, sc);
      }
      return m;
    });
    const combine = need => {
      const res = new Map(), count = new Map();
      for (const m of per) for (const [d, s] of m) { res.set(d, (res.get(d) || 0) + s); count.set(d, (count.get(d) || 0) + 1); }
      for (const [d, c] of count) if (c < need) res.delete(d);
      return res;
    };
    const all = combine(qs.length);
    return all.size || qs.length < 2 ? all : combine(qs.length - 1);
  }
}
