import { Screen } from '../components/Screen';
import { strings } from '../../strings';

/** Placeholder shell (P1-W1). Real screen per MASTER_GUIDE 10.x lands in its own task. */
export default function DigestScreen() {
  const s = strings.screens.digest;
  return (
    <Screen title={s.title}>
      <p className="text-ink2">{s.body}</p>
    </Screen>
  );
}
