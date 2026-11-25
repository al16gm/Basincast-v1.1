import React from 'react';
import { BookOpen, ExternalLink, FileText, Info } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLocale } from '../types/forecast';

interface ResearchSectionProps {
  locale: AppLocale;
}

export const ResearchSection: React.FC<ResearchSectionProps> = ({ locale }) => {
  const t = getTranslations(locale).research;

  return (
    <section aria-labelledby="research-heading" className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="max-w-3xl space-y-2">
          <h1 id="research-heading" className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {t.pageTitle}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            {t.pageSubtitle}
          </p>
        </div>

        <div
          role="note"
          className="border border-sky-200 bg-sky-50/70 rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm text-sky-950"
        >
          <Info className="w-5 h-5 text-sky-800 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <strong className="font-semibold block">{t.programDisclaimerTitle}</strong>
            <p className="text-sky-900/90 leading-relaxed">{t.programDisclaimerBody}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {t.publications.map((pub) => (
          <article
            key={pub.id}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 hover:border-slate-300 transition-colors"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  pub.isPreprint ? 'text-amber-800' : 'text-teal-800'
                }`}
              >
                {pub.isPreprint ? (
                  <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{pub.statusLabel}</span>
              </span>

              <span className="text-xs font-mono text-slate-500">{pub.authorsAndYear}</span>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {pub.title}
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-700">
                {pub.venueOrPlatform}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pt-1">
                {pub.summary}
              </p>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-mono text-slate-500">{pub.urlLabel}</span>
              <a
                href={pub.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>{t.openExternalLabel}</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
