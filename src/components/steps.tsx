export const STEPS = ['Booked', 'Picked up', 'Receiving', 'Counted', 'Available'] as const;
export const STEP_OF: Record<string, number> = { announced: 0, in_transit: 1, receiving: 2, counted: 3, received: 4 };

/** Five dots joined by a line: done, current, to come. */
export function MiniSteps({ status, overdue }: { status: string; overdue?: boolean }) {
  const at = STEP_OF[status] ?? 0;
  const done = status === 'received';
  return (
    <div className={`ep-mini${overdue ? ' is-late' : ''}`} title={STEPS[at]}>
      <div className="ep-mini-track">
        {STEPS.map((s, i) => <i key={s} className={done || i < at ? 'done' : i === at ? 'now' : ''} />)}
      </div>
      <small>{STEPS[at]}</small>
    </div>
  );
}

/** The same dots for a production (sourcing) order: spec → samples → production → QC → shipping → in our warehouse. */
export function ProductionSteps({ stage, labels, cancelled }: { stage: string; labels: Record<string, [string, string]>; cancelled?: boolean }) {
  const keys = Object.keys(labels);
  const at = Math.max(0, keys.indexOf(stage));
  const done = stage === keys.at(-1);
  return (
    <div className={`ep-mini${cancelled ? ' is-late' : ''}`} title={labels[stage]?.[0]}>
      <div className="ep-mini-track">
        {keys.map((k, i) => <i key={k} className={done || i < at ? 'done' : i === at ? 'now' : ''} />)}
      </div>
      <small>{cancelled ? 'Cancelled' : labels[stage]?.[0]}</small>
    </div>
  );
}
