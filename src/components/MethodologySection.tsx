import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { getKgeCategoryTranslation, getKgeUiStrings } from '../i18n/kgeCategories';
import { getTranslations } from '../i18n/translations';
import type { AppLocale } from '../types/forecast';

interface MethodologySectionProps {
  locale?: AppLocale;
  compact?: boolean;
}

export const MethodologySection: React.FC<MethodologySectionProps> = ({
  locale = 'es',
  compact = false,
}) => {
  const [showTechnical, setShowTechnical] = useState<boolean>(!compact);
  const t = getTranslations(locale).methodology;
  const uiStrings = getKgeUiStrings(locale);
  const pred = getKgeCategoryTranslation('PREDICTION', locale);
  const expl = getKgeCategoryTranslation('EXPLORATION', locale);
  const notSup = getKgeCategoryTranslation('NOT_SUPPORTED', locale);

  return (
    <section
      id="metodologia"
      aria-labelledby="methodology-heading"
      className="space-y-6"
    >
      {/* Accessible Overview First */}
      <div className="border border-slate-200 bg-white rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="max-w-3xl space-y-2 pb-4 border-b border-slate-200">
          <h1
            id="methodology-heading"
            className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900"
          >
            {t.pageTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {t.pageSubtitle}
          </p>
        </div>

        <div className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            {t.simpleSectionTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {t.simpleSteps.map((step) => (
              <div
                key={step.number}
                className="border border-slate-200 bg-slate-50/70 rounded-xl p-4 space-y-2"
              >
                <div className="text-xs font-mono font-bold text-teal-800">{step.number}</div>
                <h3 className="text-sm font-bold text-slate-900 leading-snug">{step.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 3 Visual Horizon Categories */}
        <div className="space-y-3 pt-2">
          <h2 className="text-sm font-bold text-slate-900">{t.categoriesSummaryTitle}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="border border-green-200 bg-green-50/60 rounded-xl p-4 space-y-1">
              <div className="text-xs font-bold text-green-900">
                {pred.symbol} {pred.label}
              </div>
              <p className="text-xs text-green-900/85 leading-relaxed">{pred.description}</p>
            </div>
            <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4 space-y-1">
              <div className="text-xs font-bold text-amber-900">
                {expl.symbol} {expl.label}
              </div>
              <p className="text-xs text-amber-900/85 leading-relaxed">{expl.description}</p>
            </div>
            <div className="border border-slate-200 bg-slate-100/70 rounded-xl p-4 space-y-1">
              <div className="text-xs font-bold text-slate-800">
                {notSup.symbol} {notSup.label}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{notSup.description}</p>
            </div>
          </div>
          <p className="text-xs text-amber-950 bg-amber-50/70 border border-amber-200 rounded-xl px-4 py-2.5">
            {uiStrings.provisionalThresholdNote} {uiStrings.continuityRuleNote}
          </p>
        </div>
      </div>

      {/* Expandable Technical Explanation & Scope Caveats */}
      <div className="border border-slate-200 bg-white rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTechnical((v) => !v)}
          aria-expanded={showTechnical}
          className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <div className="text-sm sm:text-base font-bold text-slate-900">
              {t.technicalToggleTitle}
            </div>
            <div className="text-xs text-slate-600 mt-0.5">{t.technicalToggleSubtitle}</div>
          </div>
          {showTechnical ? (
            <ChevronUp className="w-5 h-5 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500 shrink-0" />
          )}
        </button>

        {showTechnical && (
          <div className="p-6 border-t border-slate-200 space-y-6 bg-slate-50/40">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="border border-slate-200 bg-white rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">{t.engineBlockTitle}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {t.engineBlockBody}
                </p>
                <div className="border border-sky-200 bg-sky-50/70 rounded-xl p-4 space-y-2">
                  <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-sky-950">
                    <Info className="w-4 h-4 text-sky-800 shrink-0 mt-0.5" />
                    <span>{t.scopeImportantTitle}</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1.5 text-xs text-sky-950/90 leading-relaxed">
                    {t.scopeImportantPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="border border-slate-200 bg-white rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">{t.metricsBlockTitle}</h3>
                <dl className="space-y-3 text-xs sm:text-sm">
                  {t.metricsBlockItems.map((item) => (
                    <div key={item.term} className="pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0">
                      <dt className="font-semibold text-slate-900 font-mono text-xs">{item.term}</dt>
                      <dd className="text-xs text-slate-600 mt-0.5 leading-relaxed">{item.desc}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900">{t.caveatsTitle}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {t.caveats.map((cav) => (
                  <div
                    key={cav.title}
                    className="border border-slate-200 bg-white rounded-xl p-4 space-y-1.5"
                  >
                    <h4 className="text-xs sm:text-sm font-semibold text-slate-900">
                      {cav.title}
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{cav.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
