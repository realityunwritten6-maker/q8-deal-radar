// Receipt scanning runs entirely on the phone: Tesseract.js (Apache-2.0) and its language data are served from
// /vendor/tesseract on this site, so the photo never leaves the device. It is loaded only when you tap "Scan receipt".
const SKIP = /total|subtotal|sub-total|cash|change|visa|master|knet|card|tax|vat|discount total|balance|المجموع|الإجمالي|الاجمالي|نقد|الباقي|المتبقي|خصم إجمالي/i;
const PRICE = /(\d{1,4})[.,](\d{3})\s*(?:kd|k\.d\.?|د\.?ك)?\s*$/i;

export function parseReceipt(text) {
  const lines = String(text || "").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")  // bidi marks Tesseract adds in Arabic mode
    .split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  let date = "";
  for (const l of lines) {
    const m = l.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})\b/);
    if (m) { date = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; break; }
  }
  const items = [];
  lines.forEach((l, i) => {
    const m = l.match(PRICE);
    if (!m || SKIP.test(l)) return;
    let name = l.slice(0, m.index).replace(/[\s.:·-]+$/, "").trim();
    if (!/[A-Za-z؀-ۿ]{2}/.test(name) && i > 0 && !PRICE.test(lines[i - 1])) name = lines[i - 1];  // price on its own line
    if (!/[A-Za-z؀-ۿ]{2}/.test(name)) return;
    const ar = lines[i + 1] && /^[\u0600-\u06FF\s]{2,}$/.test(lines[i + 1]) ? lines[i + 1] : "";  // Arabic name printed under the English one
    items.push({ name: (ar ? `${name} · ${ar}` : name).slice(0, 120), price: Number(`${m[1]}.${m[2]}`) });
  });
  return { date, items };
}

let worker = null;
let workerLangs = "";
export async function scanReceipt(image, arabic = false, onProgress = () => {}) {
  if (worker && workerLangs !== String(arabic)) { await worker.terminate(); worker = null; }
  if (!worker) {
    workerLangs = String(arabic);
    const base = new URL("vendor/tesseract/", document.baseURI).href;
    const Tesseract = (await import(base + "tesseract.esm.min.js")).default;
    worker = await Tesseract.createWorker(arabic ? ["eng", "ara"] : ["eng"], 1, {
      workerPath: base + "worker.min.js", corePath: base, langPath: base, workerBlobURL: false,
      logger: (m) => m.status === "recognizing text" && onProgress(m.progress),
    });
  }
  const { data } = await worker.recognize(image);
  return parseReceipt(data.text);
}
