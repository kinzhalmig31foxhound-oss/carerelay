import { Screen } from '../components/Screen';
import { strings } from '../../strings';
import { useLayout } from '../hooks/useLayout';
import TimelineList from './TimelineList';

/**
 * Timeline route. In the expanded layout the list already lives in the AppShell's left pane,
 * so this route shows the detail pane instead (9.5 / 10.4).
 */
export default function TimelineScreen() {
  const layout = useLayout();
  const s = strings.screens.timeline;
  return (
    <Screen title={s.title}>
      {layout === 'expanded' ? (
        <p className="text-ink2">{s.detailPlaceholder}</p>
      ) : (
        <TimelineList />
      )}
    </Screen>
  );
}
