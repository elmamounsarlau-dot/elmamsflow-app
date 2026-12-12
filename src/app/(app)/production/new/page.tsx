import { requirePerm } from '@/lib/guard';
import { getClients } from '@/lib/data';
import { PRODUCTION_STAGE } from '@/lib/format';
import { Arrow, Back } from '@/components/ui';
import { Submit } from '@/components/client';
import { createProduction } from '../actions';

export const metadata = { title: 'New production order' };

export default async function NewProduction() {
  const ctx = await requirePerm('production.manage', '/production/new');
  const clients = (await getClients()).filter((c) => c.status === 'active');
  return (
    <>
      <Back href="/production">Production</Back>
      <section className="ep-card ep-card--narrow">
        <h2>New production order</h2>
        <p className="ep-muted ep-small" style={{ marginBottom: '1rem' }}>Create it when the client confirms a product. They see it in their account straight away, with every update you post.</p>
        <form action={createProduction} className="ep-form">
          {!ctx.org && (
            <label>Client
              <select name="org_id" required defaultValue="">
                <option value="" disabled>Choose the client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.code ? ` (${c.code})` : ''}</option>)}
              </select>
            </label>
          )}
          <label>Product<input name="title" required maxLength={160} placeholder="e.g. Premium protein coffee, 250 g pouch" /></label>
          <div className="ep-row3">
            <label>Quantity<input type="number" min={1} name="quantity" placeholder="Units" /></label>
            <label>Starting stage
              <select name="stage" defaultValue="spec">
                {Object.entries(PRODUCTION_STAGE).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <label>Expected in warehouse<input type="date" name="ready_by" /></label>
          </div>
          <label>First message to the client (optional)<textarea name="body" rows={3} placeholder="Leave empty for a short welcome message" /></label>
          <div><Submit>Create production order <Arrow /></Submit></div>
        </form>
      </section>
    </>
  );
}
