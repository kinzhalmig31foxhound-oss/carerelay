/**
 * Welcome page sections below the hero: marquee, how it works, note kinds, privacy, digest,
 * facts, questions and the final call to action. Every claim matches what the app does
 * (docs/PRIVACY.md, docs/JUDGES.md); photos are decorative (alt="") and credited in docs/CREDITS.md.
 */
import { useId, type CSSProperties } from 'react';
import {
  ArrowUpRight,
  CalendarRange,
  EyeOff,
  ListTodo,
  Lock,
  Plus,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { Kind } from '../../../../ai/types';
import { strings } from '../../../../strings';
import { cx } from '../../../components/cx';
import { KIND_COLOR, KIND_ICON, KIND_ORDER, kindLabel } from '../../../components/kinds';

const L = strings.app.onboarding.welcome.landing;

/** Delay index for staggered reveals. */
const stagger = (i: number) => ({ '--i': i }) as CSSProperties;

export function Marquee() {
  const items = [...L.marquee, ...L.marquee];
  return (
    <div className="relative overflow-hidden border-y border-line/80 bg-surface/70 py-4 backdrop-blur-md">
      <p className="sr-only">{L.marquee.join('. ')}</p>
      <ul className="cr-marquee gap-10 pr-10" aria-hidden="true">
        {items.map((item, i) => (
          <li
            key={i}
            className="flex shrink-0 items-center gap-10 font-display text-[1.75rem] leading-none text-ink"
          >
            <span>{item}</span>
            <span className="text-[1.25rem] text-highlight">✦</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const HOW_PHOTOS = [
  '/photos/nani-phone-800.webp',
  '/photos/caregiver-1200.webp',
  '/photos/grandpa-800.webp',
];

export function HowItWorks() {
  const id = useId();
  return (
    <section id="how" aria-labelledby={id} className="scroll-mt-28">
      <div className="cr-reveal mx-auto flex max-w-[40rem] flex-col items-center gap-3 text-center">
        <h2
          id={id}
          className="font-display text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.02] text-ink"
        >
          {L.how.title}
        </h2>
        <p className="text-[1.125rem] text-ink2">{L.how.body}</p>
      </div>
      <ol className="mt-10 grid gap-5 medium:grid-cols-3">
        {L.how.steps.map((step, i) => (
          <li
            key={step.title}
            style={stagger(i)}
            className="cr-reveal cr-lift group relative isolate flex min-h-[26rem] flex-col justify-end overflow-hidden rounded-[28px] p-6 text-white shadow-[var(--shadow-floating)]"
          >
            <img
              src={HOW_PHOTOS[i]}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 -z-20 h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(10,19,36,0)_35%,rgba(10,19,36,0.88)_100%)]"
            />
            <span className="mb-auto inline-flex size-10 items-center justify-center rounded-chip bg-white/85 text-small font-bold text-primary backdrop-blur-md">
              {i + 1}
            </span>
            <h3 className="font-display text-[2rem] leading-tight">{step.title}</h3>
            <p className="mt-1 text-white/90">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function KindsCloud() {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="cr-reveal flex flex-col items-center gap-6 text-center"
    >
      <div className="flex max-w-[36rem] flex-col gap-2">
        <h2
          id={id}
          className="font-display text-[clamp(2rem,1.5rem+2vw,3rem)] leading-tight text-ink"
        >
          {L.kinds.title}
        </h2>
        <p className="text-ink2">{L.kinds.body}</p>
      </div>
      <ul className="flex max-w-[52rem] flex-wrap justify-center gap-3">
        {KIND_ORDER.map((kind: Kind, i) => {
          const Icon = KIND_ICON[kind];
          return (
            <li
              key={kind}
              style={stagger(i)}
              className="cr-reveal cr-glass inline-flex items-center gap-2.5 rounded-chip py-2 pl-2 pr-5 text-body font-semibold text-ink"
            >
              <span className="inline-flex size-9 items-center justify-center rounded-chip bg-surface2">
                <Icon size={18} aria-hidden="true" className={KIND_COLOR[kind]} />
              </span>
              {kindLabel(kind)}
            </li>
          );
        })}
        <li className="cr-reveal cr-glass inline-flex items-center gap-2.5 rounded-chip py-2 pl-2 pr-5 text-body font-semibold text-ink">
          <span className="inline-flex size-9 items-center justify-center rounded-chip bg-accent-soft">
            <ListTodo size={18} aria-hidden="true" className="text-accent" />
          </span>
          {L.kinds.followUps}
        </li>
      </ul>
    </section>
  );
}

const POINT_ICONS = [Smartphone, EyeOff, ShieldCheck] as const;

export function PrivacySection() {
  const id = useId();
  return (
    <section
      id="privacy"
      aria-labelledby={id}
      className="grid scroll-mt-28 items-center gap-10 expanded:grid-cols-[1.05fr_1fr]"
    >
      <div className="cr-reveal relative">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[32px] shadow-[var(--shadow-floating)]">
          <img
            src="/photos/caregiver-1200.webp"
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </div>
        {/* A look at the consent sheet: what really happens before a cloud call. */}
        <figure
          aria-hidden="true"
          className="cr-glass cr-float absolute -bottom-6 left-3 right-3 p-4 medium:left-auto medium:right-[-1rem] medium:w-[24rem]"
          style={{ '--d': '0.4s' } as CSSProperties}
        >
          <p className="text-small font-bold text-ink">{L.privacy.previewTitle}</p>
          <p className="mt-2 rounded-[14px] bg-surface2 p-3 font-mono text-[0.8125rem] leading-relaxed text-ink">
            {L.privacy.previewText}
          </p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-small font-bold text-primary">
              <EyeOff size={16} aria-hidden="true" />
              {L.privacy.previewHidden}
            </span>
            <span className="rounded-chip bg-primary px-3.5 py-1.5 text-small font-bold text-on-primary">
              {L.privacy.previewSend}
            </span>
          </div>
        </figure>
      </div>
      <div className="flex flex-col gap-6 pt-6 expanded:pt-0">
        <h2
          id={id}
          className="cr-reveal font-display text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.02] text-ink"
        >
          {L.privacy.title} <em className="text-primary">{L.privacy.titleItalic}</em>
        </h2>
        <ul className="flex flex-col gap-4">
          {L.privacy.points.map((p, i) => {
            const Icon = POINT_ICONS[i] ?? Lock;
            return (
              <li key={p.title} style={stagger(i)} className="cr-reveal cr-glass flex gap-4 p-5">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-chip bg-primary-soft text-primary">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-section font-bold text-ink">{p.title}</span>
                  <span className="text-ink2">{p.body}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function DigestSection() {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid items-center gap-10 expanded:grid-cols-[1fr_1.05fr]"
    >
      <div className="order-2 flex flex-col gap-4 expanded:order-1">
        <span className="cr-reveal inline-flex w-fit items-center gap-2 rounded-chip bg-cloud-soft px-3.5 py-1.5 text-small font-bold text-cloud">
          <CalendarRange size={16} aria-hidden="true" />
          {L.digest.cardTitle}
        </span>
        <h2
          id={id}
          className="cr-reveal font-display text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.02] text-ink"
        >
          {L.digest.title}
        </h2>
        <p className="cr-reveal max-w-[34rem] text-[1.125rem] text-ink2">{L.digest.body}</p>
      </div>
      <div className="cr-reveal relative order-1 expanded:order-2">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[32px] shadow-[var(--shadow-floating)]">
          <img
            src="/photos/doctor-1200.webp"
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </div>
        <figure
          aria-hidden="true"
          className="cr-glass cr-float absolute -bottom-6 left-3 right-3 p-5 medium:left-[-1rem] medium:right-auto medium:w-[22rem]"
        >
          <p className="text-small font-bold text-cloud">{L.digest.cardTitle}</p>
          <p className="mt-1.5 text-ink">{L.digest.summary}</p>
          <p className="mt-3 rounded-[14px] bg-surface2 p-3 text-small text-ink">
            {L.digest.question}
          </p>
        </figure>
      </div>
    </section>
  );
}

export function Facts() {
  return (
    <ul className="grid gap-4 min-[30rem]:grid-cols-2 expanded:grid-cols-4">
      {L.facts.map((f, i) => (
        <li key={f.label} style={stagger(i)} className="cr-reveal cr-glass flex flex-col gap-2 p-6">
          <span className="font-display text-[3.5rem] leading-none text-primary">{f.value}</span>
          <span className="text-ink2">{f.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function Faq() {
  const id = useId();
  return (
    <section
      id="faq"
      aria-labelledby={id}
      className="mx-auto flex max-w-[48rem] scroll-mt-28 flex-col gap-6"
    >
      <h2
        id={id}
        className="cr-reveal text-center font-display text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.02] text-ink"
      >
        {L.faq.title}
      </h2>
      <div className="flex flex-col gap-3">
        {L.faq.items.map((item, i) => (
          <details key={item.q} style={stagger(i)} className="cr-reveal cr-faq cr-glass px-5 py-1">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 text-section font-bold text-ink">
              {item.q}
              <Plus size={22} aria-hidden="true" className="cr-faq-icon shrink-0 text-primary" />
            </summary>
            <p className="pb-4 text-ink2">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function FinalCall() {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="cr-reveal relative isolate overflow-hidden rounded-[36px] bg-[linear-gradient(120deg,var(--color-primary-soft),var(--color-cloud-soft))] p-8 medium:p-14"
    >
      <img
        src="/photos/hands-600.webp"
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute -right-10 -bottom-10 -z-10 hidden size-[22rem] rotate-6 rounded-[40px] object-cover opacity-90 shadow-[var(--shadow-floating)] medium:block"
      />
      <div className="flex max-w-[34rem] flex-col gap-4">
        <h2
          id={id}
          className="font-display text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.02] text-ink"
        >
          {L.final.title}
        </h2>
        <p className="text-[1.125rem] text-ink2">{L.final.body}</p>
        <a
          href="#welcome-actions"
          className={cx(
            'mt-2 inline-flex min-h-12 w-fit items-center gap-3 rounded-chip bg-primary py-2 pl-6 pr-2 font-bold text-on-primary shadow-[var(--shadow-press)]',
          )}
        >
          {L.final.cta}
          <span className="inline-flex size-8 items-center justify-center rounded-chip bg-white text-primary">
            <ArrowUpRight size={18} aria-hidden="true" className="cr-arrow" />
          </span>
        </a>
      </div>
    </section>
  );
}
