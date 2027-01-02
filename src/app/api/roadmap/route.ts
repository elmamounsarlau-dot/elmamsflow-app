import { NextResponse, type NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { isHot, parseLead, pdfFields, stageOf } from '@/lib/roadmap/logic';
import { personalisedRoadmap } from '@/lib/roadmap/pdf';
import { keyOk, leadKey, sendAlert, sendRoadmap } from '@/lib/roadmap/email';
import { deliverNext } from '@/lib/roadmap/deliver';

export const runtime = 'nodejs';
export const maxDuration = 30;

/** Only our own website may post the form (plus any extra origin set in ROADMAP_ALLOWED_ORIGINS). */
function cors(req: NextRequest): Record<string, string> {
  const allowed = ['https://elmamsflow.com', 'https://www.elmamsflow.com', ...(process.env.ROADMAP_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)];
  const origin = req.headers.get('origin') ?? '';
  return allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : { Vary: 'Origin' };
}
const json = (req: NextRequest, body: unknown, status = 200) => NextResponse.json(body, { status, headers: cors(req) });

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req) });
}

/** Real number of roadmaps requested, for the line above the form (never a made-up figure). */
export async function GET(req: NextRequest) {
  const { count } = await supabaseAdmin().from('roadmap_leads').select('id', { count: 'exact', head: true });
  return NextResponse.json({ count: count ?? 0 }, { headers: { ...cors(req), 'Cache-Control': 'public, s-maxage=300' } });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json(req, { error: 'Bad request' }, 400); }
  if (typeof body !== 'object' || !body) return json(req, { error: 'Bad request' }, 400);
  const admin = supabaseAdmin();

  // "Send me the next stage" from the thank-you page (signed with the key we gave that lead).
  if (body.event === 'next_stage_requested') {
    const id = String(body.id ?? ''), key = String(body.key ?? '');
    if (!/^[0-9a-f-]{36}$/.test(id) || !keyOk(id, key)) return json(req, { error: 'Not allowed' }, 403);
    return json(req, await deliverNext(id));
  }

  // Bots fill the hidden "website" field; people never see it.
  if (typeof body.website === 'string' && body.website.trim()) return json(req, { ok: true });

  const parsed = parseLead(body);
  if ('error' in parsed) return json(req, { error: parsed.error }, 422);
  const lead = parsed.lead;
  const stage = stageOf(lead), hot = isHot(lead, stage);

  // Same email twice within 10 minutes (double click, back button): don't send everything again.
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: recent } = await admin.from('roadmap_leads').select('id, stage').ilike('email', lead.email).gte('created_at', since).limit(1).maybeSingle();
  if (recent) return json(req, { ok: true, id: recent.id, key: leadKey(recent.id), stage: recent.stage });

  const { data: row, error } = await admin.from('roadmap_leads').insert({ ...lead, stage, hot }).select('id, created_at').single();
  if (error || !row) return json(req, { error: 'Something went wrong. Please try again in a minute.' }, 500);

  let emailError: string | null = null;
  try {
    const pdf = await personalisedRoadmap(stage, pdfFields(lead, new Date(row.created_at)));
    emailError = await sendRoadmap(row.id, lead, stage, pdf);
  } catch (e) {
    emailError = `pdf: ${(e as Error).message}`.slice(0, 200);
  }
  await admin.from('roadmap_leads').update(emailError ? { email_error: emailError } : { emailed_at: new Date().toISOString() }).eq('id', row.id);
  await sendAlert(lead, stage, hot, emailError).catch(() => undefined);

  return json(req, { ok: true, id: row.id, key: leadKey(row.id), stage });
}
