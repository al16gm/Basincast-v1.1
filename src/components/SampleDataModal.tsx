import React from 'react';
import { Download, FileSpreadsheet, X } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppLocale, AssetType } from '../types/forecast';

function build432MonthJucarCsv(): string {
  // Deterministic 432-month (36-year: 1988-01-01 to 2023-12-01) seasonal hydrological example in hm3/month
  const lines = ['date,value'];
  const seasonal = [18.4, 21.6, 26.8, 31.2, 27.5, 19.3, 12.1, 9.4, 11.2, 14.8, 17.9, 18.1];
  for (let idx = 0; idx < 432; idx += 1) {
    const year = 1988 + Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    const base = seasonal[idx % 12];
    const multiYearCycle =
      4.2 * Math.sin((2 * Math.PI * idx) / 67) + 2.1 * Math.cos((2 * Math.PI * idx) / 31);
    const val = Math.max(2.5, Number((base + multiYearCycle).toFixed(2)));
    lines.push(`${year}-${String(month).padStart(2, '0')}-01,${val}`);
  }
  return lines.join('\n');
}

function buildEuropeanCommaCsv(): string {
  const lines = ['fecha;caudal'];
  const seasonal = [12.3, 14.8, 19.4, 22.7, 18.9, 13.1, 8.6, 7.2, 8.5, 11.4, 15.2, 13.9];
  for (let idx = 0; idx < 60; idx += 1) {
    const year = 2019 + Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    const wave = 1.6 * Math.sin((2 * Math.PI * idx) / 29);
    const val = Math.max(1.5, seasonal[idx % 12] + wave).toFixed(2).replace('.', ',');
    lines.push(`01/${String(month).padStart(2, '0')}/${year};${val}`);
  }
  return lines.join('\n');
}

interface SampleDataModalProps {
  open: boolean;
  locale?: AppLocale;
  onClose: () => void;
  onSelectSample: (
    file: File,
    suggestedAssetType: AssetType,
    suggestedUnit: string,
  ) => void;
}

export const SampleDataModal: React.FC<SampleDataModalProps> = ({
  open,
  locale = 'es',
  onClose,
  onSelectSample,
}) => {
  if (!open) return null;

  const t = getTranslations(locale).sampleModal;
  const jucarCsv = build432MonthJucarCsv();
  const euroCsv = buildEuropeanCommaCsv();

  const triggerDownload = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const loadSample = (
    content: string,
    filename: string,
    assetType: AssetType,
    unit: string,
  ) => {
    const file = new File([content], filename, { type: 'text/csv' });
    onSelectSample(file, assetType, unit);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
          <div>
            <h2 id="sample-modal-title" className="text-lg font-bold text-slate-900">
              {t.title}
            </h2>
            <p className="text-xs text-slate-600 mt-1">{t.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAria}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Example 1: 432-month Júcar ISO CSV */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{t.sample1Title}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{t.sample1Desc}</p>
              </div>
              <span className="text-xs font-mono text-teal-800 font-medium">
                ejemplo_jucar_432m.csv
              </span>
            </div>

            <pre className="p-3 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums text-slate-700 overflow-x-auto">
{`date,value
1988-01-01,20.5
1988-02-01,23.59
1988-03-01,29.32
... (432)`}
            </pre>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  loadSample(jucarCsv, 'ejemplo_jucar_432m.csv', 'river', 'hm3/month')
                }
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{t.sample1Load}</span>
              </button>
              <button
                type="button"
                onClick={() => triggerDownload(jucarCsv, 'ejemplo_jucar_432m.csv')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t.downloadCsv}</span>
              </button>
            </div>
          </div>

          {/* Example 2: European semicolon + decimal comma */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{t.sample2Title}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{t.sample2Desc}</p>
              </div>
              <span className="text-xs font-mono text-slate-600">
                ejemplo_caudal_europeo.csv
              </span>
            </div>

            <pre className="p-3 bg-white border border-slate-200 rounded-lg text-xs font-mono tabular-nums text-slate-700 overflow-x-auto">
{`fecha;caudal
01/01/2019;12,30
01/02/2019;15,14
01/03/2019;20,07`}
            </pre>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  loadSample(euroCsv, 'ejemplo_caudal_europeo.csv', 'river', 'm3/s')
                }
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{t.sample2Load}</span>
              </button>
              <button
                type="button"
                onClick={() => triggerDownload(euroCsv, 'ejemplo_caudal_europeo.csv')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t.downloadCsv}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
