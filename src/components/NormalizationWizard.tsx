import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileWarning,
} from 'lucide-react';
import {
  type DateFormatPreference,
  type DecimalFormatPreference,
  type LocalAggregationMode,
  type NormalizationSummary,
  type ParsedTableResult,
} from '../lib/normalization';
import { formatLocaleNumber, getTranslations } from '../i18n/translations';
import { type AppLocale, type AssetType, getAssetTypeLabel } from '../types/forecast';
import { HydroChart } from './HydroChart';

interface NormalizationWizardProps {
  parsed: ParsedTableResult;
  assetType: AssetType;
  unit: string;
  dateColumn: string;
  valueColumn: string;
  dateFormat: DateFormatPreference;
  decimalFormat: DecimalFormatPreference;
  aggregation: LocalAggregationMode | null;
  summary: NormalizationSummary;
  locale?: AppLocale;
  onChangeSheet: (sheetName: string) => void;
  onChangeDateColumn: (col: string) => void;
  onChangeValueColumn: (col: string) => void;
  onChangeDateFormat: (fmt: DateFormatPreference) => void;
  onChangeDecimalFormat: (fmt: DecimalFormatPreference) => void;
  onChangeAggregation: (agg: LocalAggregationMode) => void;
  onSwitchToAquifer: () => void;
  onBack: () => void;
  onContinue: () => void;
}

function isRateUnit(unit: string): boolean {
  const u = unit.toLowerCase().trim();
  return u.includes('/s') || u.includes('m3s') || u === 'cfs';
}

export const NormalizationWizard: React.FC<NormalizationWizardProps> = ({
  parsed,
  assetType,
  unit,
  dateColumn,
  valueColumn,
  dateFormat,
  decimalFormat,
  aggregation,
  summary,
  locale = 'es',
  onChangeSheet,
  onChangeDateColumn,
  onChangeValueColumn,
  onChangeDateFormat,
  onChangeDecimalFormat,
  onChangeAggregation,
  onSwitchToAquifer,
  onBack,
  onContinue,
}) => {
  const [showIssues, setShowIssues] = useState(false);
  const t = getTranslations(locale).normalization;

  const handleDownloadNormalized = () => {
    const blob = new Blob([summary.canonicalCsv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const base = parsed.fileName.replace(/\.[^.]+$/, '');
    a.download = `${base}_normalized_monthly.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const originalPreviewRows = parsed.rows.slice(0, 8);
  const normalizedPreviewRows = summary.series.slice(0, 8);
  const rateSumWarning = aggregation === 'sum' && isRateUnit(unit);
  const sameColumnError = Boolean(dateColumn && valueColumn && dateColumn === valueColumn);
  const insufficientHistory =
    summary.canProceedToForecast && summary.totalCalendarMonths < 12;
  const shortHistoryAdvisory =
    summary.canProceedToForecast &&
    summary.totalCalendarMonths >= 12 &&
    summary.totalCalendarMonths < 60;

  return (
    <div className="space-y-6">
      {/* Header & Column Mapping Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t.title}</h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">{t.subtitle}</p>
          </div>
          <div className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
            {parsed.fileName} · {formatLocaleNumber(parsed.totalRowCount, locale, 0)}{' '}
            {t.rowsLabel}
            {parsed.detectedDelimiter ? ` · ${t.sepLabel} "${parsed.detectedDelimiter}"` : ''}
          </div>
        </div>

        {/* Mapping Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {parsed.fileKind === 'xlsx' && parsed.sheetNames.length > 1 && (
            <div>
              <label
                htmlFor="xlsx-sheet-select"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                {t.xlsxSheetLabel}
              </label>
              <select
                id="xlsx-sheet-select"
                value={parsed.selectedSheet}
                onChange={(e) => onChangeSheet(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
              >
                {parsed.sheetNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="date-col-select"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              {t.dateColLabel}
            </label>
            <select
              id="date-col-select"
              value={dateColumn}
              onChange={(e) => onChangeDateColumn(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
            >
              {parsed.headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="value-col-select"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              {t.valueColLabel} ({unit})
            </label>
            <select
              id="value-col-select"
              value={valueColumn}
              onChange={(e) => onChangeValueColumn(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
            >
              {parsed.headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="date-format-select"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              {t.dateFormatLabel}
            </label>
            <select
              id="date-format-select"
              value={dateFormat}
              onChange={(e) => onChangeDateFormat(e.target.value as DateFormatPreference)}
              className={`w-full min-h-[40px] px-3 py-2 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20 ${
                summary.needsDateFormatConfirmation
                  ? 'border-amber-500 ring-2 ring-amber-200'
                  : 'border-slate-300'
              }`}
            >
              <option value="auto">{t.dateFormatAuto}</option>
              <option value="YMD">{t.dateFormatYmd}</option>
              <option value="DMY">{t.dateFormatDmy}</option>
              <option value="MDY">{t.dateFormatMdy}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="decimal-format-select"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              {t.decimalFormatLabel}
            </label>
            <select
              id="decimal-format-select"
              value={decimalFormat}
              onChange={(e) =>
                onChangeDecimalFormat(e.target.value as DecimalFormatPreference)
              }
              className={`w-full min-h-[40px] px-3 py-2 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20 ${
                summary.needsDecimalConfirmation
                  ? 'border-amber-500 ring-2 ring-amber-200'
                  : 'border-slate-300'
              }`}
            >
              <option value="auto">{t.decimalAuto}</option>
              <option value="dot">{t.decimalDot}</option>
              <option value="comma">{t.decimalComma}</option>
              <option value="eu_thousands">{t.decimalEuThousands}</option>
              <option value="us_thousands">{t.decimalUsThousands}</option>
            </select>
          </div>
        </div>

        {/* Interactive Blocking Confirmations */}
        {summary.needsDateFormatConfirmation && (
          <div
            role="alert"
            className="border border-amber-300 bg-amber-50 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-950">
                <strong className="font-semibold block">
                  {t.ambiguousDatesTitle} ({summary.dateAmbiguitySample})
                </strong>
                <span className="text-amber-900">{t.ambiguousDatesBody}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 pl-7">
              <button
                type="button"
                onClick={() => onChangeDateFormat('DMY')}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-amber-400 hover:bg-amber-100 rounded-lg transition-colors"
              >
                {t.dmyButton}
              </button>
              <button
                type="button"
                onClick={() => onChangeDateFormat('MDY')}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-amber-400 hover:bg-amber-100 rounded-lg transition-colors"
              >
                {t.mdyButton}
              </button>
            </div>
          </div>
        )}

        {summary.needsDecimalConfirmation && (
          <div
            role="alert"
            className="border border-amber-300 bg-amber-50 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-950">
                <strong className="font-semibold block">{t.mixedDecimalTitle}</strong>
                <span className="text-amber-900">{t.mixedDecimalBody}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 pl-7">
              <button
                type="button"
                onClick={() => onChangeDecimalFormat('comma')}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-amber-400 hover:bg-amber-100 rounded-lg transition-colors"
              >
                {t.commaButton}
              </button>
              <button
                type="button"
                onClick={() => onChangeDecimalFormat('dot')}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-amber-400 hover:bg-amber-100 rounded-lg transition-colors"
              >
                {t.dotButton}
              </button>
            </div>
          </div>
        )}

        {/* Sub-monthly / Duplicate Month Aggregation Confirmation */}
        {summary.duplicateOrGroupedMonthCount > 0 && (
          <div className="border border-teal-200 bg-teal-50/60 rounded-xl p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-teal-800 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-slate-900">
                <strong className="font-semibold block">
                  {t.multiRecordsTitle} ({summary.duplicateOrGroupedMonthCount}{' '}
                  {t.multiRecordsMonths} · {summary.groupedInputRowCount} {t.multiRecordsRows})
                </strong>
                <span className="text-slate-700">
                  {t.multiRecordsPrompt} <span className="font-mono font-medium">{unit}</span>:
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pl-0 sm:pl-7">
              <button
                type="button"
                onClick={() => onChangeAggregation('mean')}
                className={`text-left p-3.5 rounded-xl border transition-colors ${
                  aggregation === 'mean'
                    ? 'bg-white border-teal-700 ring-2 ring-teal-700/20'
                    : 'bg-white/80 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-slate-900">{t.aggMeanTitle}</div>
                <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">{t.aggMeanDesc}</p>
              </button>

              <button
                type="button"
                onClick={() => onChangeAggregation('sum')}
                className={`text-left p-3.5 rounded-xl border transition-colors ${
                  aggregation === 'sum'
                    ? 'bg-white border-teal-700 ring-2 ring-teal-700/20'
                    : 'bg-white/80 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-slate-900">{t.aggSumTitle}</div>
                <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">{t.aggSumDesc}</p>
              </button>

              <button
                type="button"
                onClick={() => onChangeAggregation('last')}
                className={`text-left p-3.5 rounded-xl border transition-colors ${
                  aggregation === 'last'
                    ? 'bg-white border-teal-700 ring-2 ring-teal-700/20'
                    : 'bg-white/80 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-slate-900">{t.aggLastTitle}</div>
                <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">{t.aggLastDesc}</p>
              </button>
            </div>

            {rateSumWarning && (
              <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 sm:ml-7">
                ▲ {t.rateSumWarning} ({unit})
              </p>
            )}
          </div>
        )}

        {/* Warnings & Historical Record Length Guidance */}
        {sameColumnError && (
          <div
            role="alert"
            className="border border-rose-200 bg-rose-50 rounded-xl p-4 text-xs text-rose-900"
          >
            ✖ {t.errSameColumns}
          </div>
        )}

        {summary.blockingReasons.length > 0 &&
          !summary.needsDateFormatConfirmation &&
          !summary.needsDecimalConfirmation &&
          !summary.needsAggregationConfirmation && (
            <div
              role="alert"
              className="border border-rose-200 bg-rose-50 rounded-xl p-4 text-xs text-rose-900 space-y-1"
            >
              {summary.blockingReasons.map((reason, idx) => (
                <div key={idx}>✖ {reason}</div>
              ))}
            </div>
          )}

        {insufficientHistory && (
          <div
            role="alert"
            className="border border-rose-200 bg-rose-50 rounded-xl p-4 text-xs text-rose-900 space-y-1"
          >
            <div className="font-semibold">
              ✖ {t.insufficientHistoryTitle} ({summary.totalCalendarMonths})
            </div>
            <p className="text-rose-800 leading-relaxed">{t.insufficientHistoryBody}</p>
          </div>
        )}

        {shortHistoryAdvisory && (
          <div className="border border-amber-200 bg-amber-50/70 rounded-xl p-4 text-xs text-amber-950 space-y-1">
            <div className="font-semibold">
              ▲ {t.shortHistoryTitle} ({summary.totalCalendarMonths})
            </div>
            <p className="text-amber-900 leading-relaxed">{t.shortHistoryBody}</p>
          </div>
        )}

        {summary.warnings.length > 0 && (
          <div className="border border-amber-200 bg-amber-50/70 rounded-xl p-4 text-xs text-amber-950 space-y-2">
            {summary.warnings.map((w, idx) => (
              <div key={idx}>▲ {w}</div>
            ))}
            {summary.negativeValueCount > 0 &&
              assetType !== 'aquifer' &&
              assetType !== 'custom' && (
                <button
                  type="button"
                  onClick={onSwitchToAquifer}
                  className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors"
                >
                  {t.switchToAquiferButton}
                </button>
              )}
          </div>
        )}
      </section>

      {/* Auditable Summary Card */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900">{t.summaryTitle}</h3>
          <span className="text-xs font-mono text-slate-600">{t.defaultProvenanceNote}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-slate-500">{t.metricPeriod}</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
              {summary.periodStart && summary.periodEnd
                ? `${summary.periodStart.slice(0, 7)} – ${summary.periodEnd.slice(0, 7)}`
                : '—'}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-slate-500">{t.metricCalendarMonths}</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums text-base">
              {formatLocaleNumber(summary.totalCalendarMonths, locale, 0)}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-slate-500">{t.metricValidObs}</div>
            <div className="mt-1 font-mono font-semibold text-teal-800 tabular-nums text-base">
              {formatLocaleNumber(summary.validObservationCount, locale, 0)}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-slate-500">{t.metricMissingMonths}</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums text-base">
              {formatLocaleNumber(summary.missingMonthCount, locale, 0)}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-slate-500">{t.metricGroupedMonths}</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums text-base">
              {formatLocaleNumber(summary.duplicateOrGroupedMonthCount, locale, 0)}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="text-slate-500">{t.metricVariableUnit}</div>
            <div
              className="mt-1 font-mono font-semibold text-slate-900 truncate"
              title={`${getAssetTypeLabel(assetType, locale)} (${unit})`}
            >
              {getAssetTypeLabel(assetType, locale)} · {unit}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              {aggregation ? `${t.aggAppliedPrefix} ${aggregation}` : t.directMonthlySeries}
            </div>
          </div>
        </div>

        {/* Interactive Historical Series Chart */}
        {summary.validObservationCount > 0 && (
          <div className="pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-800">{t.chartTitle}</span>
              {summary.outlierCount > 0 && (
                <span className="text-xs text-amber-800 font-mono">
                  ▲ {summary.outlierCount} {t.outliersPrefix}
                </span>
              )}
            </div>
            <HydroChart history={summary.series} unit={unit} showWindowToggle locale={locale} />
          </div>
        )}

        {/* Row Issues Audit Accordion */}
        {summary.rowIssues.length > 0 && (
          <div className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setShowIssues((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-slate-900"
            >
              <FileWarning className="w-4 h-4 text-amber-700" />
              <span>
                {showIssues ? t.issuesHide : t.issuesShow} {summary.rowIssues.length}{' '}
                {t.issuesToggleSuffix}
              </span>
            </button>

            {showIssues && (
              <div className="mt-3 max-h-48 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">{t.issueColRow}</th>
                      <th className="py-2 px-3">{t.issueColDate}</th>
                      <th className="py-2 px-3">{t.issueColValue}</th>
                      <th className="py-2 px-3">{t.issueColReason}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono">
                    {summary.rowIssues.slice(0, 50).map((issue, i) => (
                      <tr key={i}>
                        <td className="py-1.5 px-3 tabular-nums">{issue.rowNumber}</td>
                        <td className="py-1.5 px-3">{issue.rawDate || '—'}</td>
                        <td className="py-1.5 px-3">{issue.rawValue || '—'}</td>
                        <td className="py-1.5 px-3 font-sans text-slate-700">{issue.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Side-by-Side Comparison */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5">
          <h3 className="text-sm font-bold text-slate-900 pb-2.5 border-b border-slate-200">
            {t.originalTableTitle} ({originalPreviewRows.length} {t.originalTableRowsSuffix})
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="text-slate-500 border-b border-slate-200">
                  <th className="py-1.5 pr-3">{dateColumn || t.issueColDate}</th>
                  <th className="py-1.5 text-right">{valueColumn || t.issueColValue}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {originalPreviewRows.map((row, idx) => {
                  const d = row[dateColumn];
                  const v = row[valueColumn];
                  return (
                    <tr key={idx}>
                      <td className="py-1.5 pr-3">
                        {d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? '—')}
                      </td>
                      <td className="py-1.5 text-right">{String(v ?? '—')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5">
          <h3 className="text-sm font-bold text-slate-900 pb-2.5 border-b border-slate-200">
            {t.preparedTableTitle} (
            <code className="font-mono font-normal text-slate-600">date,value</code> ISO)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="text-slate-500 border-b border-slate-200">
                  <th className="py-1.5 pr-3">date</th>
                  <th className="py-1.5 text-right">value ({unit})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {normalizedPreviewRows.map((pt, idx) => (
                  <tr key={idx} className={pt.isMissing ? 'bg-slate-50/70 text-slate-400' : ''}>
                    <td className="py-1.5 pr-3">{pt.month}</td>
                    <td className="py-1.5 text-right">
                      {pt.value !== null ? pt.value : t.missingCellLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Wizard Footer Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.backButton}</span>
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadNormalized}
            disabled={summary.validObservationCount === 0}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-xl transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>{t.downloadNormalizedCsv}</span>
          </button>

          <button
            type="button"
            onClick={onContinue}
            disabled={
              !summary.canProceedToForecast ||
              sameColumnError ||
              summary.totalCalendarMonths < 12
            }
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-600 rounded-xl shadow-xs transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{t.confirmContinueButton}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
