import { Screen } from '../components/Screen';
import { strings } from '../../strings';

/** Onboarding placeholder (10.1). Full-screen, outside the AppShell. */
export default function OnboardingScreen() {
  const s = strings.screens.onboarding;
  return (
    <main id="main" className="cr-standalone">
      <Screen title={s.title}>
        <p className="text-ink2">{s.body}</p>
      </Screen>
    </main>
  );
}
