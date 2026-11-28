import { useSession } from '../../../app/session-context';
import type { Entry, Member } from '../../../model';
import { strings } from '../../../strings';
import { Banner, EntryEditor, PrivacySheet, Sheet } from '../../components';
import { EntryDetail } from './EntryDetail';
import type { EntryHost } from './useEntryHost';

export interface EntrySheetsProps {
  host: EntryHost;
  /** Entries the host's ids are looked up in (live: a note deleted elsewhere closes its sheet). */
  entries: readonly Entry[];
  members: readonly Member[];
  now: Date;
}

/** Detail sheet, editor sheet and privacy sheet for the entries on a screen (portals). */
export function EntrySheets({ host, entries, members, now }: EntrySheetsProps) {
  const { sentTexts } = useSession();
  const panel = host.panel;
  const panelEntry = panel ? (entries.find((e) => e.id === panel.id) ?? null) : null;
  const privacyEntry = host.privacyId
    ? (entries.find((e) => e.id === host.privacyId) ?? null)
    : null;

  return (
    <>
      <Sheet
        open={panel?.kind === 'detail' && panelEntry !== null}
        onClose={host.close}
        title={strings.app.timeline.detailTitle}
        size="lg"
      >
        {panelEntry && (
          <EntryDetail
            key={panelEntry.id}
            entry={panelEntry}
            members={members}
            host={host}
            now={now}
          />
        )}
      </Sheet>
      <EntryEditor
        open={panel?.kind === 'edit'}
        entry={panel?.kind === 'edit' ? panelEntry : null}
        onCancel={host.close}
        onSave={(items, followUps) => {
          if (panelEntry) host.save(panelEntry, items, followUps);
        }}
        onDelete={
          panelEntry && host.canDelete(panelEntry)
            ? () => {
                host.remove(panelEntry);
              }
            : undefined
        }
        onSourceClick={
          panelEntry
            ? () => {
                host.showSource(panelEntry);
              }
            : undefined
        }
      />
      {privacyEntry && (
        <PrivacySheet
          open
          source={privacyEntry.source}
          sentText={sentTexts.get(privacyEntry.id)}
          modelVersion={privacyEntry.modelVersion}
          onClose={host.closePrivacy}
          onOpenLedger={host.openLedger}
        />
      )}
    </>
  );
}

/** Inline result of an edit/delete: error banner (alert) and a polite status for screen readers. */
export function EntryNotices({ host }: { host: EntryHost }) {
  return (
    <>
      {host.error && (
        <Banner tone="danger" onDismiss={host.clearError}>
          {host.error}
        </Banner>
      )}
      <p className="sr-only" role="status">
        {host.status}
      </p>
    </>
  );
}
