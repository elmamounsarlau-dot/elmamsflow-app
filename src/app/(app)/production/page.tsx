import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requireCtx, shippingOnly } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { allRows, orgNames } from '@/lib/data';
import { fmtDate, PRODUCTION_STAGE } from '@/lib/format';
import { Arrow, Empty, Pager, pageOf } from '@/components/ui';
import { ProductionSteps } from '@/components/steps';

export const metadata = { title: 'Production' };

type Row = { id: string; ref: string; org_id: string; title: string; quantity: number | null; stage: string; ready_by: string | null; cancelled: boolean; updated_at: string; created_at: string };

const today = () => new Date().toISOString().slice(0, 10);

export default async function Production({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requireCtx();
  if (shippingOnly(ctx)) redirect('/shipping');
  const sp = await searchParams;
  const sb = await supabaseServer();
  const [rows, names] = await Promise.all([
    allRows<Row>(() => {
      let x = sb.from('production_orders').select('id, ref, org_id, title, quantity, stage, ready_by, cancelled, updated_at, created_at').order('created_at', { ascending: false }).order('id');
      if (ctx.org) x = x.eq('org_id', ctx.org.id);
      return x;
    }).catch(() => null),
    ctx.backOffice ? orgNames() : Promise.resolve({} as Record<string, string>),
  ]);
  const manage = !!ctx.staffRole && ctx.can('production.manage');

  if (rows === null) {
    return (
      <>
        <div className="ep-head"><div><p className="ep-crumb">Production</p><h1>Production</h1></div></div>
        <section className="ep-card"><Empty title="Not switched on yet" text="Run the production database update (0027) in Supabase to start using production orders." /></section>
      </>
    );
  }

  const active = rows.filter((r) => !r.cancelled && r.stage !== 'received');
  const late = active.filter((r) => r.ready_by && r.ready_by < today());
  const TABS: [string, string, Row[]][] = [['active', 'In progress', active], ['done', 'In our warehouse', rows.filter((r) => !r.cancelled && r.stage === 'received')], ['cancelled', 'Cancelled', rows.filter((r) => r.cancelled)], ['all', 'All', rows]];
  const tab = TABS.find(([k]) => k === sp.t) ?? TABS[0];
  const q = (sp.q ?? '').trim().toLowerCase();
  const client = ctx.backOffice ? sp.c ?? '' : '';
  const list = tab[2].filter((r) => (!client || r.org_id === client) && (!q || `${r.ref} ${r.title} ${names[r.org_id] ?? ''}`.toLowerCase().includes(q)));
  const href = (t: string, pg = 1) => `/production?${new URLSearchParams({ ...(t !== 'active' ? { t } : {}), ...(q ? { q } : {}), ...(client ? { c: client } : {}), ...(pg > 1 ? { p: String(pg) } : {}) })}`;
  const PER = 25;
  const page = Math.min(pageOf(sp.p), Math.max(1, Math.ceil(list.length / PER)));
  const shown = list.slice((page - 1) * PER, page * PER);

  return (
    <>
      <div className="ep-head">
        <div>
          <p className="ep-crumb">Production</p>
          <h1>Production</h1>
          <p>{ctx.backOffice ? 'Sourcing orders from product spec to our warehouse. Clients follow every update in their account.' : 'Follow your products from the first sample until they’re in our warehouse, with photos and documents at every step.'}</p>
        </div>
        <div className="ep-actions">{manage && ctx.backOffice && <Link className="ep-btn" href="/production/new">New production order <Arrow /></Link>}</div>
      </div>

      <div className="ep-sum">
        <Link href={href('active')} className="ep-sum-card">
          <small>In progress</small>
          <b>{active.length}</b>
          <span>{active.length ? `${active.filter((r) => r.stage === 'production').length} in production now` : 'Nothing in production'}</span>
        </Link>
        <div className={`ep-sum-card${late.length ? ' is-alert' : ''}`}>
          <small>Past the expected date</small>
          <b>{late.length}</b>
          <span>{late.length ? 'Not in the warehouse yet' : 'Everything on schedule'}</span>
        </div>
        <Link href={href('done')} className="ep-sum-card">
          <small>In our warehouse</small>
          <b>{TABS[1][2].length}</b>
          <span>Ready to ship to customers</span>
        </Link>
      </div>

      <section className="ep-card ep-card--flush">
        <form className="ep-toolbar" action="/production">
          {tab[0] !== 'active' && <input type="hidden" name="t" value={tab[0]} />}
          <div className="ep-search">
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M13.5 13.5L17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            <input name="q" defaultValue={q} placeholder="Search product or reference" aria-label="Search product or reference" />
          </div>
          {ctx.backOffice && <select name="c" defaultValue={client} aria-label="Client"><option value="">All clients</option>{Object.entries(names).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>}
          <button className="ep-btn ep-btn--ghost">Apply</button>
        </form>
        <div className="ep-tabbar">
          {TABS.map(([k, l, rs]) => <Link key={k} href={href(k)} className={tab[0] === k ? 'is-on' : ''}>{l}<em>{rs.filter((r) => !client || r.org_id === client).length}</em></Link>)}
        </div>
        {list.length === 0 ? (
          <Empty title={rows.length ? 'Nothing here' : 'No production orders yet'} text={rows.length ? 'Try another tab or search.' : ctx.backOffice ? 'Create one when a client confirms a product, and post updates as it moves.' : 'When we produce a product for you, you’ll follow it here.'}>
            {!rows.length && manage && ctx.backOffice && <Link className="ep-btn" href="/production/new">New production order <Arrow /></Link>}
          </Empty>
        ) : (
          <div className="ep-tablewrap">
            <table className="ep-table">
              <thead><tr><th>Product</th>{ctx.backOffice && <th>Client</th>}<th className="ep-right">Quantity</th><th>Expected in warehouse</th><th>Progress</th><th>Last update</th></tr></thead>
              <tbody>
                {shown.map((r) => {
                  const lateDays = !r.cancelled && r.stage !== 'received' && r.ready_by && r.ready_by < today() ? Math.round((Date.parse(today()) - Date.parse(r.ready_by)) / 864e5) : 0;
                  return (
                    <tr key={r.id} data-href={`/production/${r.id}`}>
                      <td><Link href={`/production/${r.id}`}><b>{r.title}</b></Link><small className="ep-mono">{r.ref}</small></td>
                      {ctx.backOffice && <td><small className="ep-client">{names[r.org_id]}</small></td>}
                      <td className="ep-right">{r.quantity ? r.quantity.toLocaleString('en') : <span className="ep-muted">—</span>}</td>
                      <td>{r.ready_by ? <><span>{fmtDate(r.ready_by)}</span>{lateDays > 0 && <small className="ep-late">{lateDays} day{lateDays === 1 ? '' : 's'} late</small>}</> : <span className="ep-muted">Not set</span>}</td>
                      <td><ProductionSteps stage={r.stage} labels={PRODUCTION_STAGE} cancelled={r.cancelled} /></td>
                      <td><small>{fmtDate(r.updated_at)}</small></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager total={list.length} page={page} per={PER} href={(n) => href(tab[0], n)} noun="production order" />
      </section>
    </>
  );
}
