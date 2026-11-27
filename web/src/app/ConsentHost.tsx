import { ConsentSheet } from '../ui/components/ConsentSheet';
import { strings } from '../strings';
import { useSession } from './session-context';

/** Renders the F6 consent sheet whenever the AI router asks for consent. */
export function ConsentHost() {
  const { pendingConsent } = useSession();
  const request = pendingConsent?.request ?? null;
  return (
    <ConsentSheet
      open={pendingConsent !== null}
      request={request}
      onSend={() => pendingConsent?.resolve(true)}
      onPlain={() => pendingConsent?.resolve(false)}
      onClose={() => pendingConsent?.resolve(false)}
      plainLabel={request?.feature === 'structure' ? undefined : strings.common.cancel}
    />
  );
}
