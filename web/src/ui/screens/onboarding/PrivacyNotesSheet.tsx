import { Stethoscope } from 'lucide-react';
import { strings } from '../../../strings';
import { Button, Sheet } from '../../components';

const n = strings.app.onboarding.notes;
const p = strings.components.privacy;

/** "Read the full privacy notes" (10.1 step 2): plain-language summary, free-tier notice, not medical advice. */
export function PrivacyNotesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={n.title}
      description={n.description}
      size="lg"
      footer={<Button onClick={onClose}>{n.done}</Button>}
    >
      <div className="flex flex-col gap-5">
        {n.sections.map((section) => (
          <div key={section.heading} className="flex flex-col gap-1">
            <h3 className="text-body font-bold text-ink">{section.heading}</h3>
            <p className="text-body text-ink2">{section.body}</p>
          </div>
        ))}

        <div className="flex flex-col gap-2 rounded-card bg-surface2 p-4">
          <h3 className="text-body font-bold text-ink">{p.freeTierHeading}</h3>
          {p.freeTier.map((line) => (
            <p key={line} className="text-small text-ink">
              {line}
            </p>
          ))}
        </div>

        <div className="flex items-start gap-3 rounded-card border border-line p-4">
          <Stethoscope size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
          <div className="flex flex-col gap-1">
            <h3 className="text-body font-bold text-ink">{n.medicalHeading}</h3>
            <p className="text-small text-ink">{strings.components.disclaimer}</p>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
