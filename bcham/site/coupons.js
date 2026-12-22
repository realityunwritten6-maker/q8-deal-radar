// Retailer-published Kuwait codes and assigned DCM coupon, separate from product feeds.
// checked = date the source was consulted, not a successful checkout.
// reviewBy is an internal revalidation deadline, not the merchant's expiry date.
export const coupons = [
  {
    "store": "Mumzworld",
    "store_ar": "ممزورلد",
    "code": "MALBACK",
    "discount": "10% off",
    "discount_ar": "خصم ١٠٪",
    "category": "baby",
    "terms": "Both new and returning customers, web or app. Maximum discount shown by campaign: AED/SAR 40; confirm Kuwait equivalent at checkout.",
    "terms_ar": "للعملاء الجدد والحاليين، الموقع أو التطبيق. الحد الأقصى المذكور ٤٠ درهماً إماراتياً أو ريالاً سعودياً؛ تحقق من المقابل بالكويت عند الدفع.",
    "source": "https://www.mumzworld.com/kw-en",
    "url": "https://www.mumzworld.com/kw-en",
    "affiliate": true,
    "checked": "2026-12-18",
    "reviewBy": "2027-01-17"
  },
  {
    "store": "Azadea",
    "store_ar": "أزاديا",
    "code": "First",
    "discount": "15% off",
    "discount_ar": "خصم ١٥٪",
    "category": "fashion",
    "terms": "First order on eligible full-price products.",
    "terms_ar": "الطلب الأول على المنتجات المؤهلة بالسعر الكامل.",
    "source": "https://www.azadea.com/kw/en/coupon-codes",
    "url": "https://www.azadea.com/kw/en/coupon-codes",
    "affiliate": false,
    "checked": "2026-12-18",
    "reviewBy": "2026-12-25"
  },
  {
    "store": "Azadea",
    "store_ar": "أزاديا",
    "code": "AZ010",
    "discount": "10% off",
    "discount_ar": "خصم ١٠٪",
    "category": "fashion",
    "terms": "Eligible full-price products.",
    "terms_ar": "المنتجات المؤهلة بالسعر الكامل.",
    "source": "https://www.azadea.com/kw/en/coupon-codes",
    "url": "https://www.azadea.com/kw/en/coupon-codes",
    "affiliate": false,
    "checked": "2026-12-18",
    "reviewBy": "2026-12-25"
  },
  {
    "store": "Azadea",
    "store_ar": "أزاديا",
    "code": "AZ05",
    "discount": "5% off",
    "discount_ar": "خصم ٥٪",
    "category": "fashion",
    "terms": "Eligible discounted products.",
    "terms_ar": "المنتجات المخفضة المؤهلة.",
    "source": "https://www.azadea.com/kw/en/coupon-codes",
    "url": "https://www.azadea.com/kw/en/coupon-codes",
    "affiliate": false,
    "checked": "2026-12-18",
    "reviewBy": "2026-12-25"
  },
  {
    "store": "Azadea",
    "store_ar": "أزاديا",
    "code": "App10",
    "discount": "10% off",
    "discount_ar": "خصم ١٠٪",
    "category": "fashion",
    "terms": "App orders on eligible full-price products.",
    "terms_ar": "طلبات التطبيق على المنتجات المؤهلة بالسعر الكامل.",
    "source": "https://www.azadea.com/kw/en/coupon-codes",
    "url": "https://www.azadea.com/kw/en/coupon-codes",
    "affiliate": false,
    "checked": "2026-12-18",
    "reviewBy": "2026-12-25"
  },
  {
    "store": "Namshi",
    "store_ar": "نمشي",
    "code": "FIRST",
    "discount": "20% off",
    "discount_ar": "خصم ٢٠٪",
    "category": "fashion",
    "terms": "First app order only; eligible items; verified phone. Minimum AED 100 equivalent; cap AED/SAR 75 equivalent.",
    "terms_ar": "أول طلب عبر التطبيق، على المنتجات المؤهلة، ورقم هاتف موثق. الحد الأدنى ما يعادل ١٠٠ درهم والخصم الأقصى ما يعادل ٧٥ درهماً أو ريالاً.",
    "source": "https://help.namshi.com/portal/en/kb/articles/namshi-first-purchase-terms-conditions-18-7-2024",
    "url": "https://www.namshi.com/",
    "affiliate": false,
    "checked": "2026-12-18",
    "reviewBy": "2026-12-25"
  },
  {
    "store": "Junaid Perfumes",
    "store_ar": "جنيد للعطور",
    "code": "FREE-DEL",
    "discount": "Free delivery",
    "discount_ar": "توصيل مجاني",
    "category": "beauty",
    "terms": "First app order; once per customer; cannot combine with another code.",
    "terms_ar": "أول طلب عبر التطبيق، مرة واحدة للعميل ولا يجمع مع كود آخر.",
    "source": "https://kw.junaidperfumes.com/en/pages/celebrate",
    "url": "https://kw.junaidperfumes.com/en/pages/celebrate",
    "affiliate": false,
    "checked": "2026-12-18",
    "reviewBy": "2026-12-25"
  },
  {
    "store": "Sun & Sand Sports",
    "store_ar": "صن آند ساند سبورتس",
    "code": "GIFT25",
    "discount": "Extra 25% off",
    "discount_ar": "خصم إضافي ٢٥٪",
    "category": "sports",
    "terms": "Advertised on selected products in Kuwait. Only eligible items; check checkout.",
    "terms_ar": "معلن على منتجات مختارة بالكويت. تحقق من أهلية المنتج عند الدفع.",
    "source": "https://en-kw.sssports.com/sun-and-sand-sports-mens-tech-t-shirt/PCRMFT04S.html",
    "url": "https://en-kw.sssports.com/sun-and-sand-sports-mens-tech-t-shirt/PCRMFT04S.html",
    "affiliate": false,
    "checked": "2026-12-18",
    "reviewBy": "2026-12-25"
  }
];
export function currentCoupons(day,query,category,norm) {
  const q=norm(query).trim().split(/\s+/);
  return coupons.filter(c=>c.checked<=day && day<=c.reviewBy &&
    (!category||category===c.category) &&
    q.every(w=>!w||norm([c.store,c.store_ar,c.code,c.discount,c.discount_ar,c.terms,c.terms_ar].join(" ")).includes(w)));
}
export function couponCard(c,lang){
  const ar=lang==="ar";
  const n=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
  const card=n("article",null,"card coupon-card");
  card.append(n("div",ar?c.store_ar:c.store,"meta"),n("h2",ar?c.discount_ar:c.discount,"price"),n("p",ar?c.terms_ar:c.terms,"coupon-terms"),
    n("div",c.affiliate?(ar?"كود بجم التابع للتسويق بالعمولة":"BCHAM affiliate code"):(ar?"كود معلن من المتجر":"Retailer-published code"),"meta"));
  const actions=n("div",null,"actions");
  const code=n("button",c.code,"coupon-code");code.type="button";code.dir="ltr";
  code.setAttribute("aria-label",(ar?"نسخ الكود ":"Copy code ")+c.code);
  const feedback=n("span","","meta");feedback.setAttribute("role","status");
  code.onclick=async()=>{try{await navigator.clipboard.writeText(c.code);feedback.textContent=ar?"تم النسخ":"Copied"}catch{feedback.textContent=ar?"انسخ الكود يدوياً":"Copy the code manually"}};
  const link=n("a",ar?"المتجر":"Visit store");link.href=c.url;link.target="_blank";link.rel=c.affiliate?"sponsored noopener noreferrer":"noopener noreferrer";
  actions.append(code,link);card.append(actions,feedback);
  const source=n("a",ar?"المصدر":"Source");source.href=c.source;source.target="_blank";source.rel="noopener noreferrer";
  if(c.affiliate){card.append(n("p",ar?"قد يحصل بجم على عمولة من المشتريات المؤهلة.":"BCHAM may earn a commission on qualifying purchases.","meta"))}else{card.append(source)}
  card.append(n("div",(ar?"آخر مراجعة: ":"Source checked: ")+c.checked,"meta"));
  return card;
}
