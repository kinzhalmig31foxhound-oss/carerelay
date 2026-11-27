/**
 * Kind icons and colours (MASTER_GUIDE 9.1): med = pill / primary; symptom = thermometer / danger;
 * meal = bowl / accent; mood = smile / mood; vitals = heart-pulse / vitals; activity = walk / activity;
 * note = pencil / ink2. Icons are always shown with a text label.
 */
import {
  FaceSlightlySmiling,
  Footprints,
  HeartPulse,
  Pencil,
  Pill,
  Soup,
  Thermometer,
  type LucideIcon,
} from 'lucide-react';
import type { Kind } from '../../ai/types';
import { strings } from '../../strings';

export const KIND_ORDER: readonly Kind[] = [
  'med',
  'symptom',
  'meal',
  'mood',
  'vitals',
  'activity',
  'note',
];

export const KIND_ICON: Readonly<Record<Kind, LucideIcon>> = {
  med: Pill,
  symptom: Thermometer,
  meal: Soup,
  mood: FaceSlightlySmiling,
  vitals: HeartPulse,
  activity: Footprints,
  note: Pencil,
};

/** Text colour utility per kind (token-backed; icon pairs >= 3:1 per shared/tests/contrast.test.ts). */
export const KIND_COLOR: Readonly<Record<Kind, string>> = {
  med: 'text-primary',
  symptom: 'text-danger',
  meal: 'text-accent',
  mood: 'text-kind-mood',
  vitals: 'text-kind-vitals',
  activity: 'text-kind-activity',
  note: 'text-ink2',
};

export function kindLabel(kind: Kind): string {
  return strings.components.kinds[kind];
}
