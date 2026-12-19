import type { Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { InfoIcon, LockIcon, RadarIcon, ShieldIcon, TerminalIcon } from './Icons';

export function AboutView({ lang, ui }: { lang: Language; ui: UiStrings }) {
  const urdu = lang === 'urdu';
  const urduClass = urdu ? 'font-urdu' : '';
  const bodyText = urdu ? 'urdu text-[13px] leading-loose text-mist' : 'text-xs leading-relaxed text-mist sm:text-[13px]';
  const h2 = urdu ? 'font-urdu text-base leading-loose text-white' : 'text-sm font-semibold text-white';

  return (
    <section aria-labelledby="about-heading" className="mt-6 space-y-4">
      <div className="card p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <InfoIcon size={16} className="text-accent" />
          <h1
            id="about-heading"
            className={`text-xl font-bold tracking-tight text-white sm:text-2xl ${urduClass} ${urdu ? 'leading-loose' : ''}`}
          >
            {ui.aboutTitle}
          </h1>
        </div>
        <p className={`mt-3 max-w-3xl ${bodyText}`}>{ui.aboutIntro}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/[0.06] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-accent">
            <RadarIcon size={12} /> Live DNS · RDAP: best effort, may be unavailable
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-mist">
            <TerminalIcon size={12} /> Deterministic rules
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-safe/25 bg-safe/[0.06] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-safe">
            <LockIcon size={12} /> Browser-first
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4 sm:p-5">
          <h2 className={h2}>{ui.aboutHowTitle}</h2>
          <ul className="mt-3 space-y-2.5">
            {ui.aboutHow.map((item, index) => (
              <li key={index} className="flex gap-2.5">
                <span className="mono mt-0.5 shrink-0 text-[10px] text-accent">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className={bodyText}>{item}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <div className="card p-4 sm:p-5">
            <h2 className={h2}>{ui.aboutRealTitle}</h2>
            <p className={`mt-2 ${bodyText}`}>{ui.aboutRealBody}</p>
          </div>
          <div className="card p-4 sm:p-5">
            <h2 className={`flex items-center gap-2 ${h2}`}>
              <ShieldIcon size={15} className="shrink-0 text-accent" />
              {ui.aboutPrivacyTitle}
            </h2>
            <p className={`mt-2 ${bodyText}`}>{ui.aboutPrivacyBody}</p>
          </div>
        </div>
      </div>

      <div className="card p-4 sm:p-5">
        <h2 className={h2}>{ui.aboutRulesTitle}</h2>
        <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.07]">
          {ui.rules.map((rule, index) => (
            <div
              key={rule.ruleId}
              className={`grid grid-cols-[74px_1fr] gap-2 px-3 py-2.5 sm:grid-cols-[86px_86px_1fr] ${
                index % 2 === 0 ? 'bg-white/[0.02]' : 'bg-transparent'
              }`}
            >
              <span className="mono text-[10px] font-semibold text-accent" dir="ltr">
                {rule.ruleId}
              </span>
              <span className="mono text-[10px] text-mist" dir="ltr">
                {rule.points}
              </span>
              <span className={`col-span-2 text-[11px] text-mist sm:col-span-1 ${urduClass} ${urdu ? 'leading-loose' : ''}`}>
                {rule.text}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-4 sm:p-5">
        <h2 className={h2}>{ui.aboutLimitsTitle}</h2>
        <p className={`mt-2 ${bodyText}`}>{ui.aboutLimitsBody}</p>
        <p className="mt-4 border-t border-white/[0.06] pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
          {ui.aboutBuilt}
        </p>
      </div>
    </section>
  );
}
