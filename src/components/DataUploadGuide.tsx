import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Download, Info } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import { FORMAT_TEMPLATE_CSV } from '../lib/requestPayload';
import type { AppLocale } from '../types/forecast';

export { FORMAT_TEMPLATE_CSV };

interface DataUploadGuideProps {
  locale: AppLocale;
}

export const DataUploadGuide: React.FC<DataUploadGuideProps> = ({ locale }) => {
  const [expanded, setExpanded] = useState(false);
  const t = getTranslations(locale).uploadGuide;

  const handleDownloadTemplate = () => {
    const blob = new Blob([FORMAT_TEMPLATE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = t.templateFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-labelledby="data-upload-guide-heading"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 shrink-0 mt-0.5">
            <BookOpen className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3
              id="data-upload-guide-heading"
              className="text-sm sm:text-base font-bold text-slate-900"
            >
              {t.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {t.compactSummary}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-teal-800" aria-hidden="true" />
            <span>{t.downloadTemplateLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <span>{expanded ? t.collapseLabel : t.expandLabel}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="pt-4 border-t border-slate-200 space-y-5">
          {/* Minimal Format Example Box */}
          <div className="border border-amber-200 bg-amber-50/50 rounded-xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                  {t.formatExampleBadge}
                </span>
                <span className="text-xs sm:text-sm font-semibold text-slate-900">
                  {t.formatExampleTitle}
                </span>
              </div>
              <span className="text-xs text-slate-600">{t.formatExampleRowMeaning}</span>
            </div>

            <pre className="p-3 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums text-slate-800 overflow-x-auto">
              {FORMAT_TEMPLATE_CSV}
            </pre>

            <div className="flex items-start gap-2 text-xs text-amber-950">
              <Info className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-medium">{t.formatExampleNote}</p>
                <p className="text-amber-900/90">{t.templateCaveat}</p>
              </div>
            </div>
          </div>

          {/* 8 Detailed Preparation Rules */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {t.sections.map((section) => (
              <div
                key={section.id}
                className="border border-slate-200 bg-slate-50/60 rounded-xl p-4 space-y-2"
              >
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  {section.heading}
                </h4>
                <ul className="list-disc list-inside space-y-1 text-xs text-slate-700 leading-relaxed">
                  {section.bullets.map((bullet, idx) => (
                    <li key={idx}>{bullet}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
