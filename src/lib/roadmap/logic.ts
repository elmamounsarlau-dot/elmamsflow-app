/**
 * Brand Roadmap funnel (elmamsflow.com/brand-roadmap): answer checks, stage placement, hot-lead rule and the
 * wording used in the PDF and emails. Pure functions only (no database, no network) so they are unit tested.
 */

export const STAGES = [
  { n: 0, name: 'Idea', con: "Your idea isn't a product yet. It's a description." },
  { n: 1, name: 'Sample', con: "You're comparing suppliers you can't verify." },
  { n: 2, name: 'Launch', con: 'Your first order carries all the risk.' },
  { n: 3, name: 'Traction', con: 'Your sales are growing faster than your supply chain.' },
  { n: 4, name: 'Growth', con: 'Your growth is limited by stock, not by demand.' },
  { n: 5, name: 'Scale', con: 'Your business depends on one factory.' },
  { n: 6, name: 'Expand', con: "Your next growth needs a supply chain you haven't built yet." },
] as const;

const WHERE = ['idea', 'factory', 'production', 'selling'] as const;
const ORDERS = ['1-5', '5-20', '20-50', '50-100', '100-500', '500+'] as const;
const MADE = ['none', 'alibaba', 'agent', 'own'] as const;
const SHIPPING = ['self', 'dropship', '3pl', 'none'] as const;
const BUDGET = ['<2k', '2-5k', '5-15k', '15-50k', '50k+', 'unsure'] as const;
const MARKETS = ['United Kingdom', 'Europe', 'United States', 'Canada', 'Australia', 'Other'] as const;

export type Lead = {
  first_name: string; last_name: string; email: string; whatsapp: string;
  brand: string; brand_link: string | null; product: string;
  where_now: (typeof WHERE)[number]; orders_per_day: (typeof ORDERS)[number] | null;
  made: (typeof MADE)[number]; shipping: (typeof SHIPPING)[number]; markets: string[];
  frustration: string; budget: (typeof BUDGET)[number]; email_optin: boolean;
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; utm_content: string | null; page: string | null;
};

/** Trim, drop control characters and cap the length of anything typed by a visitor. */
function clean(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}
function pick<T extends readonly string[]>(list: T, v: unknown): T[number] | null {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T[number]) : null;
}

/** Check the form's answers. Returns the cleaned lead, or the first problem in plain words. */
export function parseLead(body: Record<string, unknown>): { lead: Lead } | { error: string } {
  const first = clean(body.first, 80), last = clean(body.last, 80);
  if (!first || !last) return { error: 'Please add your first and last name.' };
  const brand = clean(body.brand, 120);
  if (!brand) return { error: 'Please add your brand name.' };
  const product = clean(body.product, 200);
  if (product.length < 2) return { error: 'Please say what product you sell.' };
  const where_now = pick(WHERE, body.where);
  if (!where_now) return { error: 'Please say where your brand is right now.' };
  const orders_per_day = where_now === 'selling' ? pick(ORDERS, body.orders) : null;
  if (where_now === 'selling' && !orders_per_day) return { error: 'Please pick how many orders a day.' };
  const made = pick(MADE, body.made), shipping = pick(SHIPPING, body.shipping), budget = pick(BUDGET, body.budget);
  if (!made || !shipping || !budget) return { error: 'Please answer every question.' };
  const markets = Array.isArray(body.markets) ? body.markets.filter((m): m is string => (MARKETS as readonly string[]).includes(m as string)) : [];
  if (!markets.length) return { error: 'Please pick where your customers are.' };
  const frustration = clean(body.frustration, 800);
  if (frustration.length < 3) return { error: 'Please tell us your biggest frustration.' };
  const email = clean(body.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Please check your email address.' };
  const whatsapp = clean(body.whatsapp, 32);
  if (whatsapp.replace(/\D/g, '').length < 8) return { error: 'Please add your WhatsApp number with country code.' };
  const link = clean(body.link, 200);
  const utm = (k: string) => clean(body[k], 120) || null;
  return {
    lead: {
      first_name: first, last_name: last, email, whatsapp, brand, brand_link: link || null, product,
      where_now, orders_per_day, made, shipping, markets: [...new Set(markets)], frustration, budget,
      email_optin: body.optin === true,
      utm_source: utm('utm_source'), utm_medium: utm('utm_medium'), utm_campaign: utm('utm_campaign'), utm_content: utm('utm_content'),
      page: clean(body.page, 300) || null,
    },
  };
}

/** Stage 0–6 from the answers (the browser's own guess is never trusted). */
export function stageOf(l: Pick<Lead, 'where_now' | 'orders_per_day'>): number {
  if (l.where_now === 'idea') return 0;
  if (l.where_now === 'factory') return 1;
  if (l.where_now === 'production') return 2;
  return { '1-5': 3, '5-20': 3, '20-50': 4, '50-100': 4, '100-500': 5, '500+': 6 }[l.orders_per_day ?? '1-5'];
}

/** A hot lead: a budget range picked, a stage we can help with right now (1–5) and a frustration written out. */
export function isHot(l: Pick<Lead, 'budget' | 'frustration'>, stage: number): boolean {
  return l.budget !== 'unsure' && stage >= 1 && stage <= 5 && l.frustration.length >= 10;
}

const ORDERS_TXT: Record<string, string> = { '1-5': '1–5', '5-20': '5–20', '20-50': '20–50', '50-100': '50–100', '100-500': '100–500', '500+': '500+' };
const MADE_TXT: Record<string, string> = { none: 'not made yet', alibaba: 'made by a supplier from Alibaba', agent: 'made through a sourcing agent', own: 'made with your own factory contact' };

/** The four boxes on page 1 ("Your situation, in your words") and the cover line. */
export function pdfFields(l: Lead, when: Date) {
  const where = { idea: 'You have an idea, no product or supplier yet.', factory: "You're finding a factory and testing samples.", production: 'Your sample is approved and your first production run is coming.', selling: `Already selling, about ${ORDERS_TXT[l.orders_per_day ?? '1-5']} orders a day.` }[l.where_now];
  const ship = { self: 'You pack and ship orders yourself.', dropship: 'A dropshipping agent ships your orders.', '3pl': 'A 3PL warehouse ships your orders.', none: "You're not shipping yet." }[l.shipping];
  return {
    m1: `${l.first_name} · ${l.brand}`,
    m2: l.markets.join(', '),
    m3: when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    s1: `${l.product}, ${MADE_TXT[l.made]}.`,
    s2: where,
    s3: ship,
    s4: `“${l.frustration}”`,
  };
}

/** WhatsApp number as digits for a wa.me link (leading 00 turned into the country code). */
export function waDigits(raw: string): string {
  const d = raw.replace(/\D/g, '');
  return d.startsWith('00') ? d.slice(2) : d;
}

/** The message Yasser sends from his own phone (one tap from the alert email). */
export function waMessage(l: Pick<Lead, 'first_name' | 'frustration'>, stage: number): string {
  const f = l.frustration.length > 140 ? `${l.frustration.slice(0, 137)}…` : l.frustration;
  return `Hi ${l.first_name}, it's Yasser from Elmamsflow. I just sent your Stage ${stage} Brand Roadmap to your email. ` +
    `You mentioned: "${f}". Want to go through it together on a quick call this week?`;
}

/** Escape text for HTML emails. */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
