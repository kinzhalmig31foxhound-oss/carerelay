/**
 * Shared entry actions for Log and Timeline (10.3, F1 step 6, F6): open the detail (sheet on
 * compact/medium, right pane on expanded via ?entry=), edit (EntryEditor), delete (author or circle
 * owner), and the source chip -> privacy sheet. Writes apply locally at once; a refusal from the
 * server arrives later through WriteResult.synced and is shown as an error.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { isRedFlag } from '../../../ai/redflags';
import type { CareItem } from '../../../ai/types';
import { useSession } from '../../../app/session-context';
import type { WriteResult } from '../../../data/ctx';
import { deleteEntry, updateEntry } from '../../../data/entries';
import { toDataError } from '../../../data/errors';
import type { Entry } from '../../../model';
import { strings } from '../../../strings';
import { useLayout } from '../../hooks/useLayout';

const t = strings.app.timeline;

export interface EntryPanel {
  kind: 'detail' | 'edit';
  id: string;
}

export interface EntryHost {
  canEdit: (entry: Entry) => boolean;
  canDelete: (entry: Entry) => boolean;
  /** Tap on a card: detail sheet, or the right pane in the expanded layout. */
  open: (entry: Entry) => void;
  edit: (entry: Entry) => void;
  showSource: (entry: Entry) => void;
  save: (entry: Entry, items: CareItem[], followUps: string[]) => void;
  remove: (entry: Entry) => void;
  close: () => void;
  closePrivacy: () => void;
  openLedger: () => void;
  panel: EntryPanel | null;
  privacyId: string | null;
  /** Visible error (role=alert banner). */
  error: string | null;
  clearError: () => void;
  /** Polite screen-reader confirmation ("Changes saved."). */
  status: string;
}

export function entryHref(id: string): string {
  return `/timeline?entry=${encodeURIComponent(id)}`;
}

export function useEntryHost(options: { onDeleted?: (id: string) => void } = {}): EntryHost {
  const { ctx, activeCircleId, isOwner } = useSession();
  const layout = useLayout();
  const navigate = useNavigate();
  const [panel, setPanel] = useState<EntryPanel | null>(null);
  const [privacyId, setPrivacyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const alive = useRef(true);
  const onDeleted = useRef(options.onDeleted);

  useEffect(() => {
    onDeleted.current = options.onDeleted;
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const uid = ctx?.uid ?? null;
  const canEdit = useCallback((entry: Entry) => uid !== null && entry.authorUid === uid, [uid]);
  const canDelete = useCallback(
    (entry: Entry) => uid !== null && (entry.authorUid === uid || isOwner),
    [uid, isOwner],
  );

  const watch = useCallback((write: WriteResult, done: string) => {
    setError(null);
    setStatus(done);
    void write.synced.then((refused) => {
      if (refused && alive.current) {
        setStatus('');
        setError(t.changeFailed(refused.message));
      }
    });
  }, []);

  const open = useCallback(
    (entry: Entry) => {
      if (layout === 'expanded') {
        void navigate(entryHref(entry.id));
      } else {
        setPanel({ kind: 'detail', id: entry.id });
      }
    },
    [layout, navigate],
  );

  const edit = useCallback(
    (entry: Entry) => {
      if (canEdit(entry)) setPanel({ kind: 'edit', id: entry.id });
    },
    [canEdit],
  );

  const showSource = useCallback((entry: Entry) => {
    setPrivacyId(entry.id);
  }, []);

  const close = useCallback(() => {
    setPanel(null);
  }, []);

  const closePrivacy = useCallback(() => {
    setPrivacyId(null);
  }, []);

  const openLedger = useCallback(() => {
    setPrivacyId(null);
    setPanel(null);
    void navigate('/more#ledger');
  }, [navigate]);

  const save = useCallback(
    (entry: Entry, items: CareItem[], followUps: string[]) => {
      if (!ctx || !activeCircleId || !canEdit(entry)) return;
      setPanel(null);
      try {
        // F7 on edits too: new emergency words raise the flag. An edit never clears a flag that was
        // set from the original note (safety first; the raw note may have said more).
        const editedText = [...items.map((i) => `${i.text} ${i.value}`), ...followUps].join('\n');
        const write = updateEntry(ctx, activeCircleId, entry.id, {
          items,
          followUps,
          redFlag: entry.redFlag || isRedFlag(editedText),
        });
        watch(write, t.changeSaved);
      } catch (e) {
        setStatus('');
        setError(t.changeFailed(toDataError(e).message));
      }
    },
    [ctx, activeCircleId, canEdit, watch],
  );

  const remove = useCallback(
    (entry: Entry) => {
      if (!ctx || !activeCircleId || !canDelete(entry)) return;
      setPanel(null);
      setPrivacyId(null);
      try {
        const write = deleteEntry(ctx, activeCircleId, entry.id);
        watch(write, t.deleted);
        onDeleted.current?.(entry.id);
      } catch (e) {
        setStatus('');
        setError(t.changeFailed(toDataError(e).message));
      }
    },
    [ctx, activeCircleId, canDelete, watch],
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    canEdit,
    canDelete,
    open,
    edit,
    showSource,
    save,
    remove,
    close,
    closePrivacy,
    openLedger,
    panel,
    privacyId,
    error,
    clearError,
    status,
  };
}
