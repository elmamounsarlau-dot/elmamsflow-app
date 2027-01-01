import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { pdfFields } from './logic';
import { personalisedRoadmap } from './pdf';
import { sendNextStage } from './email';

/** Send the next stage's roadmap once (asking again does not send it twice). */
export async function deliverNext(id: string): Promise<{ ok: boolean; stage?: number; already?: boolean; error?: string }> {
  const admin = supabaseAdmin();
  const { data: l } = await admin.from('roadmap_leads').select('*').eq('id', id).maybeSingle();
  if (!l || l.stage >= 6) return { ok: false, error: 'No next stage' };
  const next = l.stage + 1;
  if (l.next_stage_sent_at) return { ok: true, stage: next, already: true };
  await admin.from('roadmap_leads').update({ next_stage_requested_at: new Date().toISOString() }).eq('id', id);
  const pdf = await personalisedRoadmap(next, pdfFields(l, new Date()));
  const err = await sendNextStage(l, next, pdf);
  if (!err) await admin.from('roadmap_leads').update({ next_stage_sent_at: new Date().toISOString() }).eq('id', id);
  return err ? { ok: false, error: 'We could not send it right now. Please try again later.' } : { ok: true, stage: next };
}
