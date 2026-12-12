import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireCtx, shippingOnly } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { fmtDate, INBOUND_STATUS, PRODUCTION_STAGE, PRODUCTION_STAGE_HELP, PRODUCTION_STAGES } from '@/lib/format';
import { Arrow, Back, Badge, TeamOnly } from '@/components/ui';
import { Submit } from '@/components/client';
import { FilesPick } from '@/components/media';
import { deleteUpdate, postUpdate, saveProduction } from '../actions';

type Update = { id: string; stage: string; body: string; link: string | null; created_at: string; created_by: string | null };
type FileRow = { id: string; update_id: string | null; name: string; type: string; size: number };

export default async function ProductionPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx();
  if (shippingOnly(ctx)) redirect('/shipping');
  const { id } = await params;
  const sb = await supabaseServer();
  let q = sb.from('production_orders').select('*, organizations(name)').eq('id', id);
  if (ctx.org) q = q.eq('org_id', ctx.org.id);
  const { data: o } = await q.maybeSingle();
  if (!o) notFound();
  const manage = !!ctx.staffRole && ctx.can('production.manage');
  const [{ data: ups }, { data: fileRows }, { data: inbound }, { data: inbounds }] = await Promise.all([
    sb.from('production_updates').select('id, stage, body, link, created_at, created_by').eq('production_id', id).order('created_at', { ascending: false }),
    sb.from('production_files').select('id, update_id, name, type, size').eq('production_id', id).order('created_at'),
    o.inbound_id ? sb.from('inbounds').select('id, ref, status, eta').eq('id', o.inbound_id).maybeSingle() : Promise.resolve({ data: null }),
    manage ? sb.from('inbounds').select('id, ref, status, created_at').eq('org_id', o.org_id).order('created_at', { ascending: false }).limit(50) : Promise.resolve({ data: [] }),
  ]);
  const updates = (ups ?? []) as Update[];
  const files = (fileRows ?? []) as FileRow[];
  const client = (o.organizations as unknown as { name: string } | null)?.name;

  // When each stage was first reached (the oldest update posted at that stage).
  const reached: Record<string, string> = {};
  for (const u of [...updates].reverse()) reached[u.stage] ??= u.created_at;
  const pos = Math.max(0, PRODUCTION_STAGES.indexOf(o.stage));
  const done = o.stage === 'received';
  const today = new Date().toISOString().slice(0, 10);
  const late = !o.cancelled && !done && o.ready_by && o.ready_by < today ? Math.round((Date.parse(today) - Date.parse(o.ready_by)) / 864e5) : 0;

  return (
    <>
      <Back href="/production">All production orders</Back>
      <div className="ep-head">
        <div>
          <p className="ep-crumb">{ctx.backOffice && client ? `${client} · ` : ''}Production order <span className="ep-mono">{o.ref}</span></p>
          <h1>{o.title} {o.cancelled ? <span className="ep-st ep-st--mute">Cancelled</span> : <Badge map={PRODUCTION_STAGE} value={o.stage} />}{late > 0 && <span className="ep-st ep-st--err">{late} day{late === 1 ? '' : 's'} late</span>}</h1>
          <p>{o.cancelled ? 'This production order was cancelled.' : PRODUCTION_STAGE_HELP[o.stage]}</p>
        </div>
      </div>

      <section className="ep-card">
        <div className="ep-card-head"><h2>Progress</h2><span className="ep-muted ep-small">{done ? `In our warehouse since ${fmtDate(reached.received ?? o.updated_at)}` : o.ready_by ? `Expected in our warehouse ${fmtDate(o.ready_by)}` : `Now: ${PRODUCTION_STAGE[o.stage][0]}`}</span></div>
        <ol className="ep-timeline ep-timeline--6">
          {PRODUCTION_STAGES.map((s, i) => (
            <li key={s} className={done || i < pos ? 'done' : i === pos && !o.cancelled ? 'now' : ''}>
              <i />
              <b>{PRODUCTION_STAGE[s][0]}</b>
              <small>{reached[s] && (done || i <= pos) ? fmtDate(reached[s]) : ' '}</small>
            </li>
          ))}
        </ol>
      </section>

      <div className="ep-grid2 ep-grid2--wide">
        <section className="ep-card">
          <h2>Order details</h2>
          <dl className="ep-dl">
            {ctx.backOffice && <><dt>Client</dt><dd>{client}</dd></>}
            <dt>Product</dt><dd>{o.title}</dd>
            <dt>Reference</dt><dd className="ep-mono">{o.ref}</dd>
            <dt>Quantity</dt><dd>{o.quantity ? `${o.quantity.toLocaleString('en')} units` : '—'}</dd>
            <dt>Expected in warehouse</dt><dd>{o.ready_by ? fmtDate(o.ready_by) : 'Not set yet'}{late > 0 && <span className="ep-late"> · {late} days late</span>}</dd>
            <dt>Started</dt><dd>{fmtDate(o.created_at)}</dd>
            <dt>Stock inbound</dt>
            <dd>{inbound ? <Link href={`/inbounds/${inbound.id}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', minHeight: 28 }}><span className="ep-mono">{inbound.ref}</span> <Badge map={INBOUND_STATUS} value={inbound.status} /></Link> : <span className="ep-muted">Linked when the goods leave the factory</span>}</dd>
          </dl>
        </section>

        {manage ? (
          <section className="ep-card ep-card--team">
            <h2>Edit details</h2>
            <TeamOnly />
            <form action={saveProduction} className="ep-form">
              <input type="hidden" name="id" value={o.id} />
              <label>Product<input name="title" required maxLength={160} defaultValue={o.title} /></label>
              <div className="ep-row3" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <label>Quantity<input type="number" min={1} name="quantity" defaultValue={o.quantity ?? ''} /></label>
                <label>Expected in warehouse<input type="date" name="ready_by" defaultValue={o.ready_by ?? ''} /></label>
              </div>
              <label>Stock inbound
                <select name="inbound_id" defaultValue={o.inbound_id ?? ''}>
                  <option value="">Not linked yet</option>
                  {((inbounds ?? []) as { id: string; ref: string; status: string }[]).map((b) => <option key={b.id} value={b.id}>{b.ref} · {INBOUND_STATUS[b.status]?.[0] ?? b.status}</option>)}
                </select>
              </label>
              <label className="ep-check"><input type="checkbox" name="cancelled" defaultChecked={o.cancelled} />Cancelled</label>
              <div><Submit className="ep-btn ep-btn--ghost">Save details</Submit></div>
            </form>
          </section>
        ) : (
          <section className="ep-card">
            <h2>How this works</h2>
            <p className="ep-muted ep-small" style={{ marginTop: '.6rem' }}>We post an update at every step, with photos, videos and documents such as the quality check report. When your goods reach our warehouse, they appear in your stock, ready to ship to your customers.</p>
            <p className="ep-muted ep-small" style={{ marginTop: '.6rem' }}>Questions about this order? <Link href="/support/new">Message us</Link>.</p>
          </section>
        )}
      </div>

      {manage && !o.cancelled && (
        <section className="ep-card ep-card--team">
          <h2>Post an update</h2>
          <TeamOnly />
          <form action={postUpdate} className="ep-form">
            <input type="hidden" name="id" value={o.id} />
            <label>Stage
              <select name="stage" defaultValue={o.stage}>
                {Object.entries(PRODUCTION_STAGE).map(([k, [l]]) => <option key={k} value={k}>{l}{k === o.stage ? ' (now)' : ''}</option>)}
              </select>
            </label>
            <label>Update for the client<textarea name="body" rows={3} maxLength={4000} placeholder="Samples are ready: photos attached. Please confirm the colour by Friday." /></label>
            <label>Video or folder link (optional)<input name="link" type="url" placeholder="https://drive.google.com/…" /></label>
            <FilesPick name="files" what="Drop photos or PDFs (QC report, packing list…) here, or" />
            <p className="ep-small ep-muted">The client sees the update straight away. Choosing another stage moves the order on.</p>
            <div><Submit>Post update <Arrow /></Submit></div>
          </form>
        </section>
      )}

      <section className="ep-card">
        <div className="ep-card-head"><h2>Updates</h2><span className="ep-muted ep-small">{updates.length} update{updates.length === 1 ? '' : 's'}</span></div>
        {updates.length === 0 ? (
          <p className="ep-muted ep-small">No updates yet.</p>
        ) : (
          <div className="ep-feed">
            {updates.map((u) => {
              const fs = files.filter((f) => f.update_id === u.id);
              return (
                <article key={u.id} className="ep-feed-item">
                  <header><Badge map={PRODUCTION_STAGE} value={u.stage} /><small>Elmamsflow · {fmtDate(u.created_at, true)}</small></header>
                  <p>{u.body}</p>
                  {u.link && <p><a href={u.link} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem', minHeight: 28 }}>Open the video or folder <Arrow /></a></p>}
                  {fs.length > 0 && (
                    <div className="ep-att">
                      {fs.map((f) => f.type.startsWith('image/') && f.type !== 'image/heic' ? (
                        // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
                        <a key={f.id} href={`/files/production/${f.id}`} target="_blank" rel="noopener" className="ep-att-img" title={f.name}><img src={`/files/production/${f.id}`} alt={f.name} loading="lazy" /></a>
                      ) : (
                        <a key={f.id} href={`/files/production/${f.id}${f.type === 'application/pdf' ? '' : '?download'}`} target="_blank" rel="noopener" className="ep-att-doc"><span>{f.type === 'application/pdf' ? 'PDF' : 'FILE'}</span><b>{f.name}</b><small>{Math.max(1, Math.round(f.size / 1024))} KB</small></a>
                      ))}
                    </div>
                  )}
                  {manage && (
                    <form action={deleteUpdate}>
                      <input type="hidden" name="id" value={o.id} />
                      <input type="hidden" name="update_id" value={u.id} />
                      <Submit className="ep-link" confirm="Remove this update and its files? The client won’t see it any more.">Remove</Submit>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
