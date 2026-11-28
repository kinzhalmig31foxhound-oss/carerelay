import { CircleCheck, ExternalLink, Info } from 'lucide-react';
import { strings } from '../../../strings';
import { Disclaimer } from '../../components';
import { APP_VERSION, REPO_URL } from './helpers';
import { SettingsSection, SubBlock } from './parts';

const s = strings.app.more.about;
const freeTier = strings.components.privacy;

/** 10.8 About: version, how AI is used, Gemini free-tier notice, not medical advice, licences. */
export function AboutSection() {
  return (
    <SettingsSection
      id="about"
      title={s.heading}
      icon={Info}
      description={`${strings.appName} · ${s.version(APP_VERSION)}`}
    >
      <SubBlock title={s.howHeading} headingId="more-how-heading" divider={false}>
        <ul className="flex flex-col gap-2">
          {s.how.map((line) => (
            <li key={line} className="flex items-start gap-2 text-body text-ink">
              <CircleCheck size={18} aria-hidden="true" className="mt-1 shrink-0 text-primary" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </SubBlock>

      <SubBlock title={freeTier.freeTierHeading} headingId="more-free-tier-heading">
        {freeTier.freeTier.map((line) => (
          <p key={line} className="text-body text-ink">
            {line}
          </p>
        ))}
      </SubBlock>

      <SubBlock title={s.medicalHeading} headingId="more-medical-heading">
        <Disclaimer />
      </SubBlock>

      <SubBlock title={s.licenceHeading} headingId="more-licence-heading">
        <p className="text-body text-ink">
          {s.licence} {s.builtWith}
        </p>
        <p className="text-small text-ink2">
          {s.thirdParty} {s.credits.join(', ')}.
        </p>
        {REPO_URL !== '' && (
          <p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 font-bold text-primary underline underline-offset-4"
            >
              {s.repo}
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          </p>
        )}
      </SubBlock>
    </SettingsSection>
  );
}
