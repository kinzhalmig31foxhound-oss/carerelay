import { Link } from 'react-router';
import { Screen } from '../components/Screen';
import { strings } from '../../strings';

export default function NotFoundScreen() {
  const s = strings.screens.notFound;
  return (
    <Screen title={s.title}>
      <p className="text-ink2">{s.body}</p>
      <p>
        <Link to="/" className="cr-touch inline-flex items-center font-bold text-primary underline">
          {s.backHome}
        </Link>
      </p>
    </Screen>
  );
}
