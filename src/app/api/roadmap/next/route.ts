import { NextResponse, type NextRequest } from 'next/server';
import { keyOk } from '@/lib/roadmap/email';
import { deliverNext } from '@/lib/roadmap/deliver';

export const runtime = 'nodejs';
export const maxDuration = 30;

const page = (title: string, text: string) => new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;font-family:Arial,Helvetica,sans-serif;background:#f4f6f9;color:#0b1b34;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px">
<main style="background:#fff;border-radius:14px;padding:30px 28px;max-width:440px;text-align:center"><img src="/roadmap/logo.png" alt="Elmamsflow" height="22"><h1 style="font-size:22px;margin:18px 0 8px">${title}</h1><p style="color:#5e6675;line-height:1.55;margin:0">${text}</p></main></body></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

/** "Send me the next stage" link in the roadmap email. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('l') ?? '', key = req.nextUrl.searchParams.get('k') ?? '';
  if (!/^[0-9a-f-]{36}$/.test(id) || !keyOk(id, key)) return page('This link is not valid', 'Please use the link in your roadmap email.');
  const r = await deliverNext(id);
  if (!r.ok) return page('Something went wrong', r.error ?? 'Please try again later.');
  return page(`Stage ${r.stage} is on its way`, r.already ? 'We already sent it. Check your inbox (and the spam folder).' : 'Check your inbox in a minute. Our tip: finish the stage you are in first.');
}
