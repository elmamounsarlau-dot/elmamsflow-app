'use server';

import { redirect } from 'next/navigation';
import { getCtx } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { logActivity } from '@/lib/log';
import { PRODUCTION_STAGE, str, withMsg } from '@/lib/format';
import { removeFile, saveFile } from '@/lib/files';

const ATTACH = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];
const UUID = /^[0-9a-f-]{36}$/;

const stageOf = (v: string, fallback = 'spec') => (v in PRODUCTION_STAGE ? v : fallback);
const dateOf = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const qtyOf = (v: string) => { const n = parseInt(v, 10); return n > 0 ? n : null; };
/** A video or shared-folder link: https only, so nothing else can be slipped in. */
function linkOf(v: string): string | null | false {
  if (!v) return null;
  try { const u = new URL(v); return u.protocol === 'https:' && v.length <= 500 ? u.toString() : false; } catch { return false; }
}

async function manager() {
  const ctx = await getCtx();
  if (!ctx?.staffRole || !ctx.can('production.manage')) return null;
  return ctx;
}

/** Saves the photos / PDFs sent with an update. Returns an error text for the first file that couldn't be saved. */
async function attach(fd: FormData, order: { id: string; org_id: string }, updateId: string, userId: string) {
  const files = fd.getAll('files').filter((f): f is File => f instanceof File && f.size > 0).slice(0, 4);
  const rows: Record<string, unknown>[] = [];
  let problem: string | null = null;
  for (const f of files) {
    try {
      const saved = await saveFile('production', `${order.org_id}/${order.id}`, f, { types: ATTACH, maxMb: 8, what: `file “${f.name}”` });
      rows.push({ production_id: order.id, update_id: updateId, path: saved.path, name: f.name.slice(0, 120) || 'file', type: saved.type, size: saved.size, uploaded_by: userId });
    } catch (e) {
      problem ??= (e as Error).message;
    }
  }
  if (rows.length) {
    const { error } = await (await supabaseServer()).from('production_files').insert(rows);
    if (error) problem ??= error.message;
  }
  return problem;
}

export async function createProduction(fd: FormData) {
  const ctx = await manager();
  if (!ctx) redirect(withMsg('/production', 'You don’t have access to that.', 'err'));
  const orgId = ctx.org?.id ?? str(fd, 'org_id');
  const title = str(fd, 'title');
  if (!UUID.test(orgId) || !title) redirect(withMsg('/production/new', 'Choose the client and name the product.', 'err'));
  const stage = stageOf(str(fd, 'stage'));
  const sb = await supabaseServer();
  const { data: p, error } = await sb.from('production_orders').insert({
    org_id: orgId, title: title.slice(0, 160), quantity: qtyOf(str(fd, 'quantity')), stage, ready_by: dateOf(str(fd, 'ready_by')), created_by: ctx.userId,
  }).select('id, ref').single();
  if (error || !p) redirect(withMsg('/production/new', error?.message ?? 'Could not save.', 'err'));
  const body = str(fd, 'body') || `We’ve started your production order for ${title}. You’ll find every update, photo and document here.`;
  await sb.from('production_updates').insert({ production_id: p.id, stage, body: body.slice(0, 4000), created_by: ctx.userId });
  await logActivity(sb, ctx.userId, orgId, 'production_created', `${p.ref} · ${title}`);
  redirect(withMsg(`/production/${p.id}`, `Production order ${p.ref} created. The client can follow it in their account now.`));
}

/** One form for every step: write what happened, attach photos or documents, and move the order on if needed. */
export async function postUpdate(fd: FormData) {
  const id = str(fd, 'id');
  const back = `/production/${id}`;
  const ctx = await manager();
  if (!ctx) redirect(withMsg(back, 'You don’t have access to that.', 'err'));
  const sb = await supabaseServer();
  const { data: o } = await sb.from('production_orders').select('id, org_id, ref, stage').eq('id', id).maybeSingle();
  if (!o) redirect(withMsg('/production', 'Production order not found.', 'err'));
  const stage = stageOf(str(fd, 'stage'), o.stage);
  const moved = stage !== o.stage;
  const link = linkOf(str(fd, 'link'));
  if (link === false) redirect(withMsg(back, 'The link must start with https://', 'err'));
  const hasFiles = fd.getAll('files').some((f) => f instanceof File && f.size > 0);
  const body = str(fd, 'body') || (moved ? `Your order moved to: ${PRODUCTION_STAGE[stage][0]}.` : hasFiles || link ? 'New files added.' : '');
  if (!body) redirect(withMsg(back, 'Write an update, add a file or move the order to another stage.', 'err'));
  if (moved) {
    const { error } = await sb.from('production_orders').update({ stage }).eq('id', id);
    if (error) redirect(withMsg(back, error.message, 'err'));
  }
  const { data: u, error } = await sb.from('production_updates').insert({ production_id: id, stage, body: body.slice(0, 4000), link, created_by: ctx.userId }).select('id').single();
  if (error || !u) redirect(withMsg(back, error?.message ?? 'Could not post the update.', 'err'));
  const problem = await attach(fd, o, u.id, ctx.userId);
  await logActivity(sb, ctx.userId, o.org_id, 'production_update', `${o.ref}${moved ? ` → ${PRODUCTION_STAGE[stage][0]}` : ''}`);
  if (problem) redirect(withMsg(back, `Update posted, but a file wasn’t attached: ${problem}`, 'warn'));
  redirect(withMsg(back, moved ? `Update posted. The order is now at “${PRODUCTION_STAGE[stage][0]}”.` : 'Update posted. The client sees it now.'));
}

/** Removes an update posted by mistake, with its files. */
export async function deleteUpdate(fd: FormData) {
  const id = str(fd, 'id');
  const back = `/production/${id}`;
  const ctx = await manager();
  if (!ctx) redirect(withMsg(back, 'You don’t have access to that.', 'err'));
  const sb = await supabaseServer();
  const updateId = str(fd, 'update_id');
  const { data: files } = await sb.from('production_files').select('path').eq('update_id', updateId).eq('production_id', id);
  const { error } = await sb.from('production_updates').delete().eq('id', updateId).eq('production_id', id);
  if (error) redirect(withMsg(back, error.message, 'err'));
  for (const f of files ?? []) await removeFile('production', f.path);
  redirect(withMsg(back, 'Update removed.'));
}

export async function saveProduction(fd: FormData) {
  const id = str(fd, 'id');
  const back = `/production/${id}`;
  const ctx = await manager();
  if (!ctx) redirect(withMsg(back, 'You don’t have access to that.', 'err'));
  const title = str(fd, 'title');
  if (!title) redirect(withMsg(back, 'The product needs a name.', 'err'));
  const inbound = str(fd, 'inbound_id');
  const sb = await supabaseServer();
  const { data, error } = await sb.from('production_orders').update({
    title: title.slice(0, 160), quantity: qtyOf(str(fd, 'quantity')), ready_by: dateOf(str(fd, 'ready_by')),
    inbound_id: UUID.test(inbound) ? inbound : null, cancelled: str(fd, 'cancelled') === 'on',
  }).eq('id', id).select('org_id, ref').single();
  if (error || !data) redirect(withMsg(back, error?.message ?? 'Could not save.', 'err'));
  await logActivity(sb, ctx.userId, data.org_id, 'production_saved', data.ref);
  redirect(withMsg(back, 'Details saved.'));
}
