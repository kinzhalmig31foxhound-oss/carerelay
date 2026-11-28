import { useId, useRef, useState, type SubmitEvent } from 'react';
import { CircleExclamationPoint, Plus, Trash } from 'lucide-react';
import careSchema from '../../../../shared/schemas/care-entry.schema.json';
import type { CareItem, Kind } from '../../ai/types';
import type { Entry } from '../../model';
import { strings } from '../../strings';
import { Button } from './Button';
import { SelectField, TextField } from './Field';
import { KIND_ORDER, kindLabel } from './kinds';
import { Sheet } from './Sheet';
import { SourceChip } from './SourceChip';

/** Contract section 7: item text 1-120, value 0-120, follow-ups 1-120; up to 8 items, 4 follow-ups. */
export const EDITOR_TEXT_MAX = 120;
const MAX_ITEMS: number = careSchema.properties.items.maxItems;
const MAX_FOLLOW_UPS: number = careSchema.properties.followUps.maxItems;

const s = strings.components.editor;

export interface EntryEditorProps {
  open: boolean;
  entry: Entry | null;
  /** Trimmed, validated items and follow-ups. Blank rows are dropped. */
  onSave: (items: CareItem[], followUps: string[]) => void;
  onCancel: () => void;
  /** Shown only when set (author or owner). Asks for confirmation first. */
  onDelete?: () => void;
  /** Opens the privacy sheet from the "Where was this made?" row. */
  onSourceClick?: () => void;
  busy?: boolean;
}

interface ItemRow {
  key: number;
  kind: Kind;
  text: string;
  value: string;
}

interface FollowRow {
  key: number;
  text: string;
}

type Errors = Record<string, string>;

/** Entry detail editor (10.3, F1 step 6): kind / text / value per item, to-dos, delete. */
export function EntryEditor(props: EntryEditorProps) {
  const formId = useId();
  return (
    <Sheet
      open={props.open && props.entry !== null}
      onClose={props.onCancel}
      title={s.title}
      size="lg"
      footer={
        <>
          <Button type="submit" form={formId} loading={props.busy ?? false}>
            {s.save}
          </Button>
          <Button variant="secondary" onClick={props.onCancel}>
            {s.cancel}
          </Button>
        </>
      }
    >
      {props.entry && (
        <EditorForm key={props.entry.id} {...props} entry={props.entry} formId={formId} />
      )}
    </Sheet>
  );
}

function lengthError(text: string, required: boolean): string | undefined {
  if (required && text.length === 0) return s.required;
  if (text.length > EDITOR_TEXT_MAX) return s.tooLong(EDITOR_TEXT_MAX);
  return undefined;
}

function EditorForm({
  entry,
  onSave,
  onDelete,
  onSourceClick,
  busy = false,
  formId,
}: EntryEditorProps & { entry: Entry; formId: string }) {
  const uid = useId();
  // Row keys: initial rows use their index; added rows continue from the counter.
  const nextKey = useRef(entry.items.length + entry.followUps.length);
  const [items, setItems] = useState<ItemRow[]>(() =>
    entry.items.map((it, i) => ({ key: i, ...it })),
  );
  const [followUps, setFollowUps] = useState<FollowRow[]>(() =>
    entry.followUps.map((text, i) => ({ key: entry.items.length + i, text })),
  );
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const fid = (key: number, field: string) => `${uid}-${key}-${field}`;

  function validate(): Errors {
    const errors: Errors = {};
    for (const row of items) {
      const text = row.text.trim();
      const value = row.value.trim();
      if (text === '' && value === '') continue;
      const t = lengthError(text, true);
      if (t) errors[fid(row.key, 'text')] = t;
      const v = lengthError(value, false);
      if (v) errors[fid(row.key, 'value')] = v;
    }
    for (const row of followUps) {
      const f = lengthError(row.text.trim(), false);
      if (f) errors[fid(row.key, 'follow')] = f;
    }
    // An entry with nothing left is refused by the data layer; say so here, inside the open sheet,
    // instead of closing it and showing the refusal on the screen behind.
    const keptItems = items.some((r) => r.text.trim() !== '' || r.value.trim() !== '');
    const keptFollowUps = followUps.some((r) => r.text.trim() !== '');
    if (!keptItems && !keptFollowUps) errors[`${uid}-add-item`] = s.empty;
    return errors;
  }

  const errors = submitted ? validate() : {};
  const errorCount = Object.keys(errors).length;
  const emptyError = errors[`${uid}-add-item`];

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    const found = validate();
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }
    onSave(
      items
        .map((r) => ({ kind: r.kind, text: r.text.trim(), value: r.value.trim() }))
        .filter((r) => r.text !== ''),
      followUps.map((r) => r.text.trim()).filter((t) => t !== ''),
    );
  }

  function updateItem(key: number, patch: Partial<ItemRow>) {
    setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addItem() {
    const key = nextKey.current++;
    setItems((rows) => [...rows, { key, kind: 'note', text: '', value: '' }]);
    requestAnimationFrame(() => document.getElementById(fid(key, 'kind'))?.focus());
  }

  function removeItem(index: number, key: number) {
    setItems((rows) => rows.filter((r) => r.key !== key));
    focusAfterRemove(index, items, 'kind', 'add-item');
  }

  function addFollowUp() {
    const key = nextKey.current++;
    setFollowUps((rows) => [...rows, { key, text: '' }]);
    requestAnimationFrame(() => document.getElementById(fid(key, 'follow'))?.focus());
  }

  function removeFollowUp(index: number, key: number) {
    setFollowUps((rows) => rows.filter((r) => r.key !== key));
    focusAfterRemove(index, followUps, 'follow', 'add-follow');
  }

  /** After removing a row, focus the row now at that index (or the previous one, or the Add button). */
  function focusAfterRemove(
    index: number,
    rows: { key: number }[],
    field: string,
    fallback: string,
  ) {
    const remaining = rows.filter((_, i) => i !== index);
    const target = remaining[Math.min(index, remaining.length - 1)];
    const id = target ? fid(target.key, field) : `${uid}-${fallback}`;
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  return (
    <form id={formId} noValidate onSubmit={handleSubmit} className="@container flex flex-col gap-6">
      {errorCount > 0 && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-card border-2 border-danger bg-danger-soft p-3 text-small font-bold text-danger"
        >
          <CircleExclamationPoint size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          {emptyError ?? s.fixErrors}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-small font-bold text-ink">{s.whereMade}</span>
        <SourceChip source={entry.source} onClick={onSourceClick} />
        {entry.modelVersion && (
          <span className="font-mono text-small break-all text-ink2">{entry.modelVersion}</span>
        )}
      </div>

      <section aria-labelledby={`${uid}-items`} className="flex flex-col gap-3">
        <h3 id={`${uid}-items`} className="text-body font-bold text-ink">
          {s.itemsHeading}
        </h3>
        {items.length === 0 && <p className="text-small text-ink2">{s.noItems}</p>}
        {items.map((row, index) => (
          <fieldset
            key={row.key}
            className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3"
          >
            <legend className="px-1 text-small font-bold text-ink2">{s.item(index + 1)}</legend>
            <div className="grid gap-3 @min-[36rem]:grid-cols-[10rem_1fr_9rem]">
              <SelectField
                id={fid(row.key, 'kind')}
                label={s.kind}
                value={row.kind}
                onChange={(e) => {
                  updateItem(row.key, { kind: e.target.value as Kind });
                }}
              >
                {KIND_ORDER.map((k) => (
                  <option key={k} value={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </SelectField>
              <TextField
                id={fid(row.key, 'text')}
                label={s.text}
                value={row.text}
                autoComplete="off"
                error={errors[fid(row.key, 'text')]}
                count={
                  row.text.length > EDITOR_TEXT_MAX - 20
                    ? { value: row.text.length, max: EDITOR_TEXT_MAX }
                    : undefined
                }
                onChange={(e) => {
                  updateItem(row.key, { text: e.target.value });
                }}
              />
              <TextField
                id={fid(row.key, 'value')}
                label={s.value}
                value={row.value}
                autoComplete="off"
                error={errors[fid(row.key, 'value')]}
                count={
                  row.value.length > EDITOR_TEXT_MAX - 20
                    ? { value: row.value.length, max: EDITOR_TEXT_MAX }
                    : undefined
                }
                onChange={(e) => {
                  updateItem(row.key, { value: e.target.value });
                }}
              />
            </div>
            <div className="flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                icon={Trash}
                aria-label={s.removeItem(index + 1)}
                onClick={() => {
                  removeItem(index, row.key);
                }}
              >
                {s.remove}
              </Button>
            </div>
          </fieldset>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            id={`${uid}-add-item`}
            variant="secondary"
            size="sm"
            icon={Plus}
            disabled={items.length >= MAX_ITEMS}
            onClick={addItem}
          >
            {s.addItem}
          </Button>
          {items.length >= MAX_ITEMS && (
            <p className="text-small text-ink2">{s.maxItems(MAX_ITEMS)}</p>
          )}
        </div>
      </section>

      <section aria-labelledby={`${uid}-follow`} className="flex flex-col gap-3">
        <h3 id={`${uid}-follow`} className="text-body font-bold text-ink">
          {s.followUpsHeading}
        </h3>
        {followUps.map((row, index) => (
          <div key={row.key} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <TextField
                id={fid(row.key, 'follow')}
                label={s.followUp(index + 1)}
                hideLabel
                value={row.text}
                autoComplete="off"
                error={errors[fid(row.key, 'follow')]}
                count={
                  row.text.length > EDITOR_TEXT_MAX - 20
                    ? { value: row.text.length, max: EDITOR_TEXT_MAX }
                    : undefined
                }
                onChange={(e) => {
                  setFollowUps((rows) =>
                    rows.map((r) => (r.key === row.key ? { ...r, text: e.target.value } : r)),
                  );
                }}
              />
            </div>
            <button
              type="button"
              aria-label={s.removeFollowUp(index + 1)}
              onClick={() => {
                removeFollowUp(index, row.key);
              }}
              className="cr-touch inline-flex shrink-0 items-center justify-center rounded-button text-ink2 hover:bg-surface2 hover:text-ink"
            >
              <Trash size={20} aria-hidden="true" />
            </button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            id={`${uid}-add-follow`}
            variant="secondary"
            size="sm"
            icon={Plus}
            disabled={followUps.length >= MAX_FOLLOW_UPS}
            onClick={addFollowUp}
          >
            {s.addFollowUp}
          </Button>
          {followUps.length >= MAX_FOLLOW_UPS && (
            <p className="text-small text-ink2">{s.maxFollowUps(MAX_FOLLOW_UPS)}</p>
          )}
        </div>
      </section>

      {onDelete && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          {confirmDelete ? (
            <div role="group" aria-labelledby={`${uid}-delete`} className="flex flex-col gap-3">
              <p id={`${uid}-delete`} className="text-body text-ink">
                {s.deleteConfirm}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button variant="danger" icon={Trash} onClick={onDelete}>
                  {s.deleteYes}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setConfirmDelete(false);
                  }}
                >
                  {s.deleteNo}
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button
                variant="danger"
                icon={Trash}
                onClick={() => {
                  setConfirmDelete(true);
                }}
              >
                {s.delete}
              </Button>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
