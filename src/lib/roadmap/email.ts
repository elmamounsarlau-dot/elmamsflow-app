import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { STAGES, esc, waDigits, waMessage, type Lead } from './logic';

const APP = (process.env.APP_CANONICAL_URL || 'https://app.elmamsflow.com').replace(/\/$/, '');

/** Signed key for a lead id, so only the person who got the roadmap can ask for the next stage. */
export function leadKey(id: string): string | null {
  const s = process.env.ROADMAP_SECRET;
  return s ? createHmac('sha256', s).update(`roadmap:${id}`).digest('base64url').slice(0, 32) : null;
}
export function keyOk(id: string, key: string): boolean {
  const k = leadKey(id);
  return !!k && k.length === key.length && timingSafeEqual(Buffer.from(k), Buffer.from(key));
}

type Attachment = { filename: string; content: string };
/** Send through Resend. Returns an error message, or null when it was accepted. */
async function send(to: string[], subject: string, html: string, text: string, attachments: Attachment[] = []): Promise<string | null> {
  const key = process.env.RESEND_API_KEY, from = process.env.ROADMAP_FROM;
  if (!key || !from) return 'email is not configured (RESEND_API_KEY / ROADMAP_FROM)';
  const reply = process.env.ROADMAP_REPLY_TO;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html, text, attachments, ...(reply ? { reply_to: reply } : {}) }),
    });
    if (!r.ok) return `resend ${r.status}: ${(await r.text()).slice(0, 200)}`;
    return null;
  } catch (e) {
    return `resend unreachable: ${(e as Error).message}`.slice(0, 200);
  }
}

const shell = (inner: string) => `<!doctype html><html><body style="margin:0;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#0b1b34">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0b1b34;padding:18px 26px"><img src="${APP}/roadmap/logo-dark.png" alt="Elmamsflow" height="20" style="display:block"></td></tr>
<tr><td style="padding:26px 26px 8px;font-size:15px;line-height:1.6">${inner}</td></tr>
<tr><td style="padding:14px 26px 24px;font-size:12px;color:#8a919c">Elmamsflow · From China to your customers · Guangzhou warehouse · @elmamsflow</td></tr>
</table></td></tr></table></body></html>`;

const button = (href: string, label: string, bg = '#f7931a') =>
  `<p style="margin:22px 0"><a href="${esc(href)}" style="background:${bg};color:#fff;text-decoration:none;font-weight:bold;padding:13px 22px;border-radius:30px;display:inline-block;font-size:14px;letter-spacing:.5px">${label}</a></p>`;

/** The roadmap email to the lead, with the personalised PDF attached. */
export async function sendRoadmap(id: string, l: Lead, stage: number, pdf: Uint8Array): Promise<string | null> {
  const st = STAGES[stage], next = STAGES[stage + 1];
  const booking = process.env.ROADMAP_BOOKING_URL, video = process.env.ROADMAP_VIDEO_URL;
  const key = leadKey(id);
  const nextLink = next && key ? `${APP}/api/roadmap/next?l=${id}&k=${key}` : null;
  const html = shell(`<p style="margin:0 0 14px">Hi ${esc(l.first_name)},</p>
<p>Your Brand Roadmap is attached. Based on your answers, <b>${esc(l.brand)}</b> is at <b style="color:#f7931a">Stage ${stage} · ${st.name}</b>.</p>
<p style="background:#f4f7fc;border-radius:10px;padding:14px 16px;margin:16px 0"><span style="font-size:11px;letter-spacing:1.5px;color:#1a6fd6;font-weight:bold">YOUR MAIN CONSTRAINT</span><br><b>${esc(st.con)}</b><br><span style="color:#5e6675">You told us: “${esc(l.frustration)}”</span></p>
<p>Inside: your constraint in plain words, 12 moves for your stage, 4 mistakes to avoid, and two tools you can use today.</p>
${video ? `<p><a href="${esc(video)}" style="color:#1a6fd6;font-weight:bold">▶ Watch this first (3 minutes)</a></p>` : ''}
${booking ? `<p>Want to go through it together? Book a free 20-minute call with Yasser.</p>${button(booking, 'BOOK MY FREE CALL')}` : ''}
${nextLink ? `<p style="border-top:1px solid #eef0f3;padding-top:14px;color:#5e6675">Coming next: <b style="color:#0b1b34">Stage ${next.n} · ${next.name}</b>. ${esc(next.con)} <a href="${nextLink}" style="color:#1a6fd6;font-weight:bold">Send me Stage ${next.n} now</a></p>` : ''}
<p style="color:#5e6675">Yasser<br>Founder, Elmamsflow</p>`);
  const text = `Hi ${l.first_name},\n\nYour Brand Roadmap is attached. ${l.brand} is at Stage ${stage} · ${st.name}.\nYour main constraint: ${st.con}\n\n` +
    (booking ? `Book a free 20-minute call with Yasser: ${booking}\n\n` : '') + (nextLink ? `Want Stage ${next.n} now? ${nextLink}\n\n` : '') + 'Yasser\nFounder, Elmamsflow';
  return send([l.email], `${l.first_name}, your Brand Roadmap · Stage ${stage} · ${st.name}`, html, text,
    [{ filename: `Elmamsflow Brand Roadmap - Stage ${stage}.pdf`, content: Buffer.from(pdf).toString('base64') }]);
}

/** The next stage, when the lead asks for it. */
export async function sendNextStage(l: Pick<Lead, 'first_name' | 'email' | 'brand'>, stage: number, pdf: Uint8Array): Promise<string | null> {
  const st = STAGES[stage];
  const html = shell(`<p style="margin:0 0 14px">Hi ${esc(l.first_name)},</p>
<p>Here's your <b style="color:#f7931a">Stage ${stage} · ${st.name}</b> roadmap, as you asked. ${esc(st.con)}</p>
<p>Our tip: finish the stage you're in first. Reading ahead is fine, but working on both at once slows you down.</p>
<p style="color:#5e6675">Yasser<br>Founder, Elmamsflow</p>`);
  return send([l.email], `${l.first_name}, your next roadmap · Stage ${stage} · ${st.name}`, html,
    `Hi ${l.first_name},\n\nHere's your Stage ${stage} · ${st.name} roadmap, as you asked.\n\nYasser`,
    [{ filename: `Elmamsflow Brand Roadmap - Stage ${stage}.pdf`, content: Buffer.from(pdf).toString('base64') }]);
}

/** Alert to the team: who, which stage, hot or not, and a one-tap WhatsApp message to send from Yasser's phone. */
export async function sendAlert(l: Lead, stage: number, hot: boolean, emailError: string | null): Promise<void> {
  const to = (process.env.ROADMAP_ALERT_TO || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!to.length) return;
  const wa = `https://wa.me/${waDigits(l.whatsapp)}?text=${encodeURIComponent(waMessage(l, stage))}`;
  const row = (k: string, v: string) => `<tr><td style="padding:5px 12px 5px 0;color:#8a919c;font-size:13px;vertical-align:top">${k}</td><td style="padding:5px 0;font-size:14px">${esc(v)}</td></tr>`;
  const html = shell(`<p style="margin:0 0 6px;font-size:12px;letter-spacing:1.5px;font-weight:bold;color:${hot ? '#c65d0a' : '#1a6fd6'}">${hot ? '🔥 HOT LEAD' : 'NEW LEAD'} · STAGE ${stage} · ${STAGES[stage].name.toUpperCase()}</p>
<p style="font-size:18px;margin:0 0 12px"><b>${esc(l.first_name)} ${esc(l.last_name)}</b> · ${esc(l.brand)}</p>
<table role="presentation" cellpadding="0" cellspacing="0">${row('Product', l.product)}${row('Orders a day', l.orders_per_day ?? '—')}${row('Made', l.made)}${row('Ships with', l.shipping)}${row('Markets', l.markets.join(', '))}${row('Budget', l.budget)}${row('Frustration', l.frustration)}${row('Email', l.email)}${row('WhatsApp', l.whatsapp)}${row('Link', l.brand_link ?? '—')}${row('Came from', [l.utm_source, l.utm_campaign, l.utm_content].filter(Boolean).join(' · ') || 'direct')}</table>
${emailError ? `<p style="color:#d23b40"><b>The roadmap email failed:</b> ${esc(emailError)}</p>` : ''}
${button(wa, 'SEND WHATSAPP MESSAGE', '#25d366')}`);
  await send(to, `${hot ? '🔥 Hot lead' : 'New lead'}: ${l.first_name} ${l.last_name} · ${l.brand} · Stage ${stage}`, html,
    `${l.first_name} ${l.last_name} (${l.brand}) · Stage ${stage}\nWhatsApp: ${wa}`);
}
