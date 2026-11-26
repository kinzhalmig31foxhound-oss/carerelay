import { useParams } from 'react-router';
import { Screen } from '../components/Screen';
import { strings } from '../../strings';

/** Join placeholder (/join/:code). The code is shown as a React text node only. */
export default function JoinScreen() {
  const { code = '' } = useParams();
  const s = strings.screens.join;
  return (
    <main id="main" className="cr-standalone">
      <Screen title={s.title}>
        <p className="text-ink2">{s.bodyWithCode(code)}</p>
      </Screen>
    </main>
  );
}
