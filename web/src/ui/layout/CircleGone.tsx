import { useEffect, useState } from 'react';
import { strings } from '../../strings';
import { useSession } from '../../app/session-context';
import { Button } from '../components/Button';

/**
 * Shown when the active circle was tombstoned by its owner (contract section 9: "Other members'
 * clients"). Removes this user's own member doc and mirror, then lets them continue.
 */
export function CircleGone() {
  const { ctx, circle, selectCircle } = useSession();
  const [done, setDone] = useState(false);
  const cid = circle?.id ?? null;

  useEffect(() => {
    if (!ctx || !cid) return;
    let alive = true;
    import('../../data/circles')
      .then(({ cleanupDeletedCircle }) => cleanupDeletedCircle(ctx, cid))
      .catch(() => undefined) // the owner may already have removed us; nothing left to do
      .finally(() => {
        if (alive) setDone(true);
      });
    return () => {
      alive = false;
    };
  }, [ctx, cid]);

  return (
    <main id="main" className="cr-standalone flex flex-col gap-4">
      <h1 className="text-title font-bold text-ink">{strings.app.shell.circleDeletedTitle}</h1>
      <p className="text-body text-ink2">{strings.app.shell.circleDeletedBody}</p>
      <div>
        <Button
          loading={!done}
          onClick={() => {
            selectCircle(null);
          }}
        >
          {strings.common.continue}
        </Button>
      </div>
    </main>
  );
}
