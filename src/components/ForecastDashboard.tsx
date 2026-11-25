import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { NormalizationSummary } from '../lib/normalization';
import {
  classifyKgeHorizons,
  getCategoryVisualStyle,
} from '../lib/kgeClassification';
import {
  getKgeCategoryTranslation,
  getKgeUiStrings,
} from '../i18n/kgeCategories';
import {
  formatLocaleMonthDate,
  formatLocaleNumber,
  getTranslations,
} from '../i18n/translations';
import {
  type AppLocale,
  type ForecastApiResponse,
  type HorizonMetricRow,
  formatExactNumber,
  formatModelName,
  getAssetTypeLabel,
  translateSupportReason,
} from '../types/forecast';
import { HydroChart } from './HydroChart';
import { KgeLeadChart } from './KgeLeadChart';
import { MetricsTable } from './MetricsTable';
import { MethodologySection } from './MethodologySection';

interface ForecastDashboardProps {
  result: ForecastApiResponse;
  normalizationSummary: NormalizationSummary;
  seriesId: string;
  assetType: string;
  unit: string;
  capacity: number | null;
  isDownloadingZip: boolean;
  isBusy?: boolean;
  locale?: AppLocale;
  onDownloadZip: () => void;
  onAnalyzeAnother: () => void;
}

export const ForecastDashboard: React.FC<ForecastDashboardProps> = ({
  result,
  normalizationSummary,
  seriesId,
  assetType,
  unit,
  capacity,
  isDownloadingZip,
  isBusy = false,
  locale = 'es',
  onDownloadZip,
  onAnalyzeAnother,
}) => {
  const [selectedLeadIndex, setSelectedLeadIndex] = useState<number>(0);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState<boolean>(false);
  const [showRawJson, setShowRawJson] = useState<boolean>(false);

  const t = getTranslations(locale).results;
  const summary = result.summary;
  const forecastPoints = useMemo(
    () => (Array.isArray(result.forecast) ? result.forecast : []),
    [result],
  );
  const supportedForecast = useMemo(
    () =>
      Array.isArray(result.supported_forecast)
        ? result.supported_forecast
        : forecastPoints.filter(
            (p) => p.forecast_phase === 'PREDICTION' || p.is_supported_prediction,
          ),
    [result, forecastPoints],
  );
  const planningGuidance = useMemo(
    () =>
      Array.isArray(result.planning_guidance)
        ? result.planning_guidance
        : forecastPoints.filter(
            (p) => p.forecast_phase === 'PLANNING_GUIDANCE' || p.is_planning_guidance,
          ),
    [result, forecastPoints],
  );
  const metricsRows = useMemo(
    () => (Array.isArray(result.metrics) ? result.metrics : []),
    [result],
  );

  // Pure read-only classification into PREDICTION / EXPLORATION / NOT_SUPPORTED
  const classification = useMemo(() => classifyKgeHorizons(result, locale), [result, locale]);
  const uiStrings = getKgeUiStrings(locale);
  const predText = getKgeCategoryTranslation('PREDICTION', locale);
  const explText = getKgeCategoryTranslation('EXPLORATION', locale);
  const notSupText = getKgeCategoryTranslation('NOT_SUPPORTED', locale);

  const displaySeriesId = summary?.series_id || seriesId;
  const displayUnit = summary?.unit || unit;
  const displayAssetType = summary?.asset_type || assetType;
  const issueDate = summary?.issue_date ?? '—';
  const kgeThreshold = classification.officialKgeThreshold;
  const ceilingMonths =
    typeof summary?.analysis_ceiling_months === 'number'
      ? summary.analysis_ceiling_months
      : 48;
  const supportedHorizon =
    typeof summary?.max_contiguous_supported_horizon_months === 'number'
      ? summary.max_contiguous_supported_horizon_months
      : 0;
  const fullCeilingReached =
    Boolean(summary?.search_ceiling_reached_with_full_support) ||
    (supportedHorizon >= ceilingMonths && ceilingMonths > 0);
  const nCalendarMonths =
    summary?.n_calendar_months ?? normalizationSummary.totalCalendarMonths;
  const nValidObs =
    summary?.n_valid_observations ?? normalizationSummary.validObservationCount;
  const latestObservedMonth =
    summary?.latest_observed_month ?? normalizationSummary.periodEnd ?? '—';
  const horizonSelectionMethod =
    summary?.horizon_selection || summary?.selected_method || 'AUTOMATIC_KGE_CONTIGUOUS';

  const metricsByHorizon = useMemo(() => {
    const map = new Map<number, HorizonMetricRow>();
    metricsRows.forEach((row) => {
      map.set(row.horizon_months, row);
    });
    return map;
  }, [metricsRows]);

  const firstSupportedMetric = useMemo(() => {
    if (supportedHorizon <= 0) return null;
    return (
      metricsByHorizon.get(1) ??
      metricsRows.find((r) => r.within_contiguous_supported_horizon) ??
      null
    );
  }, [supportedHorizon, metricsByHorizon, metricsRows]);

  const firstUnsupportedInfo = summary?.first_unsupported_horizon ?? null;
  const firstUnsupportedTranslated = firstUnsupportedInfo
    ? translateSupportReason(firstUnsupportedInfo.reason, kgeThreshold, locale)
    : null;

  const safeSelectedIdx =
    selectedLeadIndex >= 0 && selectedLeadIndex < forecastPoints.length
      ? selectedLeadIndex
      : 0;
  const activeForecastPt = forecastPoints[safeSelectedIdx];
  const activeMetric = activeForecastPt
    ? metricsByHorizon.get(activeForecastPt.horizon_months)
    : undefined;
  const activeClassified = activeForecastPt
    ? classification.byHorizon.get(activeForecastPt.horizon_months) ?? null
    : null;

  const handleDownloadForecastCsv = () => {
    const header =
      'target_date,horizon_months,predicted_value,unit,selected_model,forecast_phase,is_supported_prediction,is_planning_guidance,support_reason,reliability_label';
    const rows = forecastPoints.map((pt) =>
      [
        pt.target_date,
        pt.horizon_months,
        pt.predicted_value,
        `"${displayUnit.replace(/"/g, '""')}"`,
        `"${String(pt.selected_model ?? '').replace(/"/g, '""')}"`,
        pt.forecast_phase,
        pt.is_supported_prediction,
        pt.is_planning_guidance,
        `"${String(pt.support_reason ?? '').replace(/"/g, '""')}"`,
        `"${String(pt.reliability_label ?? '').replace(/"/g, '""')}"`,
      ].join(','),
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `basincast_forecast_${displaySeriesId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const renderSupportedHorizonHeadline = () => {
    if (supportedHorizon === 0) {
      return t.zeroSupportedHeadline;
    }
    if (fullCeilingReached) {
      return t.fullCeilingHeadline.replace('{ceiling}', String(ceilingMonths));
    }
    if (supportedHorizon === 1) {
      return t.supportedHeadlineSingular;
    }
    return t.supportedHeadlinePlural.replace('{n}', String(supportedHorizon));
  };

  return (
    <div className="space-y-6">
      {/* 1 & 2: Metadata, Prominent Supported Horizon Headline, and Export Actions */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
              <span className="font-semibold text-teal-800">
                {getAssetTypeLabel(displayAssetType, locale)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-800">{displaySeriesId}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-900">{displayUnit}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{horizonSelectionMethod}</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              {renderSupportedHorizonHeadline()}
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-600 tabular-nums">
              <span>
                {t.latestObservedLabel}{' '}
                <strong className="text-slate-900">
                  {formatLocaleMonthDate(latestObservedMonth, locale)}
                </strong>{' '}
                <span className="text-slate-400">({latestObservedMonth})</span>
              </span>
              <span>
                {t.issueDateLabel} <strong className="text-slate-900">{issueDate}</strong>
              </span>
              <span>
                {t.validObsLabel}{' '}
                <strong className="text-slate-900">
                  {formatLocaleNumber(nValidObs, locale, 0)}
                </strong>{' '}
                / {formatLocaleNumber(nCalendarMonths, locale, 0)} {t.monthsWord}
              </span>
              <span>
                {t.analysisCeilingLabel}{' '}
                <strong className="text-slate-900">
                  {ceilingMonths} {t.monthsWord}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadForecastCsv}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t.downloadCsv}</span>
            </button>

            <button
              type="button"
              onClick={onDownloadZip}
              disabled={isDownloadingZip || isBusy}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-xl transition-colors whitespace-nowrap"
            >
              {isDownloadingZip ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.downloadingZip}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{t.downloadZip}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onAnalyzeAnother}
              disabled={isDownloadingZip || isBusy}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.analyzeAnother}</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Cards: 3 Visualization Categories + Official First-Lead KGE */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Category 1: PREDICTION (Green) */}
          <div className="border border-green-200 bg-green-50/60 rounded-xl p-4">
            <div className="text-xs font-semibold text-green-800">
              {predText.symbol} {predText.label}
            </div>
            <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-green-900">
              {classification.predictionMonths}{' '}
              <span className="text-sm font-normal">{t.monthsWord}</span>
            </div>
            <div className="mt-1 text-xs text-green-900/80">
              {classification.predictionMonths === 0
                ? locale === 'en'
                  ? `No continuous lead with KGE ≥ ${formatExactNumber(kgeThreshold, 2)}`
                  : `Sin meses continuos con KGE ≥ ${formatExactNumber(kgeThreshold, 2)}`
                : fullCeilingReached
                ? locale === 'en'
                  ? `Covers all ${ceilingMonths} evaluated months (KGE ≥ ${formatExactNumber(kgeThreshold, 2)})`
                  : `Cubre los ${ceilingMonths} meses (KGE ≥ ${formatExactNumber(kgeThreshold, 2)})`
                : locale === 'en'
                ? `Official h+1..h+${classification.predictionMonths} (KGE ≥ ${formatExactNumber(kgeThreshold, 2)})`
                : `Horizonte oficial h+1..h+${classification.predictionMonths} (KGE ≥ ${formatExactNumber(kgeThreshold, 2)})`}
            </div>
          </div>

          {/* Category 2: EXPLORATION (Amber) */}
          <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4">
            <div className="text-xs font-semibold text-amber-800">
              {explText.symbol} {explText.label}
            </div>
            <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-900">
              {classification.explorationMonths}{' '}
              <span className="text-sm font-normal">{t.monthsWord}</span>
            </div>
            <div className="mt-1 text-xs text-amber-900/80">
              {classification.explorationMonths > 0
                ? locale === 'en'
                  ? `Continuous h+${classification.predictionMonths + 1}..h+${classification.exploratoryReachMonths} (val. & test KGE ≥ 0.30)`
                  : `Continuo h+${classification.predictionMonths + 1}..h+${classification.exploratoryReachMonths} (KGE val. y prueba ≥ 0.30)`
                : locale === 'en'
                ? 'No additional continuous leads with KGE ≥ 0.30 & support'
                : 'Sin meses continuos adicionales con KGE ≥ 0.30 y soporte'}
            </div>
          </div>

          {/* Category 3: NOT_SUPPORTED (Gray) */}
          <div className="border border-slate-200 bg-slate-100/70 rounded-xl p-4">
            <div className="text-xs font-semibold text-slate-700">
              {notSupText.symbol} {notSupText.label}
            </div>
            <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-800">
              {classification.notSupportedMonths}{' '}
              <span className="text-sm font-normal text-slate-600">{t.monthsWord}</span>
            </div>
            <div className="mt-1 text-xs text-slate-600">
              {classification.notSupportedMonths === 0
                ? locale === 'en'
                  ? 'Zero unsupported horizons'
                  : 'Ningún horizonte sin respaldo'
                : classification.firstExploratoryCutoff
                ? locale === 'en'
                  ? `From h+${classification.firstExploratoryCutoff.horizon_months} after continuous cutoff`
                  : `Desde h+${classification.firstExploratoryCutoff.horizon_months} tras el corte continuo`
                : locale === 'en'
                ? 'Horizons outside exploratory threshold'
                : 'Horizontes fuera del criterio exploratorio'}
            </div>
          </div>

          {/* Official First-Horizon KGE */}
          <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">
              {t.officialFirstHorizonKgeLabel}
            </div>
            <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {supportedHorizon > 0 && firstSupportedMetric
                ? formatExactNumber(firstSupportedMetric.kge, 4)
                : t.noSupportLabel}
            </div>
            <div className="mt-1 text-xs font-mono text-slate-600 tabular-nums">
              {supportedHorizon > 0 && firstSupportedMetric
                ? `h+${firstSupportedMetric.horizon_months} · ${t.validationLabel} ${formatExactNumber(
                    firstSupportedMetric.kge_validation,
                    4,
                  )}`
                : `${t.officialThresholdPrefix} ${formatExactNumber(kgeThreshold, 2)}`}
            </div>
          </div>
        </div>

        {/* Provisional 0.30 & Continuity Disclaimer */}
        <div
          role="note"
          className="border border-amber-200 bg-amber-50/60 rounded-xl px-4 py-3 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <span>
            <strong>{t.provisionalNotePrefix}</strong> {uiStrings.provisionalThresholdNote}
          </span>
          <span className="text-amber-900/90 shrink-0 font-mono">
            {t.greenShort} {formatExactNumber(kgeThreshold, 2)} · {t.amberShort} · {t.grayShort}
          </span>
        </div>

        {/* Aquifer Elevation Datum Note */}
        {displayAssetType === 'aquifer' && (
          <div
            role="note"
            className="border border-sky-200 bg-sky-50/70 rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm text-sky-950"
          >
            <Info className="w-5 h-5 text-sky-800 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold block">{t.aquiferDatumTitle}</strong>
              {t.aquiferDatumBody} (<span className="font-mono">{displayUnit}</span>)
            </div>
          </div>
        )}
      </section>

      {/* 3: Central Trajectory Chart */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {t.trajectoryTitle} ({displayUnit})
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">{t.trajectorySubtitle}</p>
        </div>

        <HydroChart
          history={normalizationSummary.series}
          unit={displayUnit}
          forecast={forecastPoints}
          issueDate={issueDate}
          supportedHorizonMonths={supportedHorizon}
          exploratoryReachMonths={classification.exploratoryReachMonths}
          classifiedByHorizon={classification.byHorizon}
          capacity={capacity}
          showWindowToggle
          locale={locale}
        />

        <p className="text-xs text-slate-500">
          {t.pointForecastNote} {uiStrings.continuityRuleNote}
        </p>
      </section>

      {/* 4: Supported Prediction vs Subsequent Horizons */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-green-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-slate-200 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.supportedSectionTitle}</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {t.supportedSectionSubtitle} (<code className="font-mono">supported_forecast</code>).
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-green-800 tabular-nums">
              {supportedForecast.length} {t.monthsWord}
            </span>
          </div>

          {supportedForecast.length === 0 ? (
            <p className="text-xs sm:text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-4">
              {t.supportedEmptyAlert.replace('{threshold}', formatExactNumber(kgeThreshold, 2))}
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
                <thead className="bg-green-50/70 border-b border-slate-200 text-slate-700 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">{t.tableHorizon}</th>
                    <th className="py-2 px-3">{t.tableTargetDate}</th>
                    <th className="py-2 px-3 text-right">
                      {t.tableValue} ({displayUnit})
                    </th>
                    <th className="py-2 px-3">{t.tableModel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {supportedForecast.map((pt) => (
                    <tr key={pt.horizon_months}>
                      <td className="py-2 px-3 font-semibold text-green-900">
                        h+{pt.horizon_months}
                      </td>
                      <td className="py-2 px-3">{pt.target_date}</td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900">
                        {formatExactNumber(pt.predicted_value, 4)}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{pt.selected_model}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-white border border-amber-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
          <div className="pb-3 border-b border-slate-200 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {t.guidanceSectionTitle} (
                <code className="font-mono text-sm font-normal">planning_guidance</code>)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{t.guidanceSectionSubtitle}</p>
            </div>
            <span className="text-xs font-mono font-semibold text-amber-800 tabular-nums">
              {planningGuidance.length} {t.monthsWord}
            </span>
          </div>

          {planningGuidance.length === 0 ? (
            <p className="text-xs sm:text-sm text-green-900 bg-green-50 border border-green-200 rounded-xl p-4">
              {t.guidanceAllSupportedAlert.replace('{ceiling}', String(ceilingMonths))}
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
                <thead className="bg-amber-50/70 border-b border-slate-200 text-slate-700 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">{t.tableHorizon}</th>
                    <th className="py-2 px-3">{t.tableCategory}</th>
                    <th className="py-2 px-3">{t.tableTargetDate}</th>
                    <th className="py-2 px-3 text-right">
                      {t.tableValue} ({displayUnit})
                    </th>
                    <th className="py-2 px-3">{t.tableLimitReason}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {planningGuidance.map((pt) => {
                    const cls = classification.byHorizon.get(pt.horizon_months);
                    const cat = cls?.category ?? 'NOT_SUPPORTED';
                    const visual = getCategoryVisualStyle(cat);
                    return (
                      <tr key={pt.horizon_months}>
                        <td className={`py-2 px-3 font-medium ${visual.badgeTextClass}`}>
                          h+{pt.horizon_months}
                        </td>
                        <td className={`py-2 px-3 font-sans font-medium ${visual.badgeTextClass}`}>
                          {cls ? `${cls.symbol} ${cls.shortLabel}` : `○ ${notSupText.shortLabel}`}
                        </td>
                        <td className="py-2 px-3">{pt.target_date}</td>
                        <td className="py-2 px-3 text-right">
                          {formatExactNumber(pt.predicted_value, 4)}
                        </td>
                        <td className="py-2 px-3 text-slate-500">
                          {cls?.reasonCode === 'INSUFFICIENT_EVIDENCE'
                            ? 'INSUFFICIENT_EVIDENCE'
                            : pt.support_reason ?? 'OUTSIDE_CONTIGUOUS_SUPPORTED_HORIZON'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* 5 & 6: KGE by Lead Month Chart + Why Each Phase Ends */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.kgeChartTitle}</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {t.kgeChartSubtitle.replace('{threshold}', formatExactNumber(kgeThreshold, 2))}
          </p>
        </div>

        <KgeLeadChart
          metrics={metricsRows}
          kgeThreshold={kgeThreshold}
          explorationThreshold={classification.provisionalExplorationThreshold}
          classifiedByHorizon={classification.byHorizon}
          locale={locale}
        />

        <div className="border border-slate-200 bg-slate-50/80 rounded-xl p-4 space-y-3 text-xs sm:text-sm">
          <h3 className="font-bold text-slate-900">{t.whyEndTitle}</h3>

          {firstUnsupportedInfo && firstUnsupportedTranslated ? (
            <div className="space-y-1.5 text-slate-700">
              <p>
                <strong className="text-green-800">{t.officialCutoffLabel}</strong>{' '}
                {t.firstUnsupportedConnector}{' '}
                <strong className="font-mono text-slate-900">
                  h+{firstUnsupportedInfo.month}
                </strong>{' '}
                {t.dueToConnector}{' '}
                <strong className="text-slate-900">{firstUnsupportedTranslated.title}</strong> (
                <code className="font-mono text-xs bg-white px-1.5 py-0.5 border border-slate-200 rounded">
                  {firstUnsupportedTranslated.code}
                </code>
                ).
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {firstUnsupportedTranslated.explanation}
              </p>
            </div>
          ) : (
            <p className="text-xs text-green-900">
              {t.allCeilingSupportedNote
                .replace('{ceiling}', String(ceilingMonths))
                .replace('{threshold}', formatExactNumber(kgeThreshold, 2))}
            </p>
          )}

          {classification.firstExploratoryCutoff && (
            <div className="pt-2 border-t border-slate-200 space-y-1 text-slate-700">
              <p>
                <strong className="text-amber-800">{t.exploratoryCutoffLabel}</strong>{' '}
                {t.movesToNotSupportedAt}{' '}
                <strong className="font-mono text-slate-900">
                  h+{classification.firstExploratoryCutoff.horizon_months}
                </strong>{' '}
                (
                <code className="font-mono text-xs bg-white px-1.5 py-0.5 border border-slate-200 rounded">
                  {classification.firstExploratoryCutoff.reasonCode}
                </code>
                ).
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {classification.firstExploratoryCutoff.explanation}
              </p>
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>{t.continuityRulePrefix}</strong> {uiStrings.continuityRuleNote}
          </p>
        </div>
      </section>

      {/* 7: Interactive Horizon Explorer */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">{t.explorerTitle}</h2>
          <p className="text-xs text-slate-600 mt-0.5">{t.explorerSubtitle}</p>
        </div>

        {forecastPoints.length > 0 && (
          <>
            <div
              role="tablist"
              aria-label={t.explorerTablistAria}
              className="flex flex-wrap gap-1.5"
            >
              {forecastPoints.map((pt, idx) => {
                const cls = classification.byHorizon.get(pt.horizon_months);
                const cat =
                  cls?.category ??
                  (pt.forecast_phase === 'PREDICTION' ? 'PREDICTION' : 'NOT_SUPPORTED');
                const symbol = cls?.symbol ?? (cat === 'PREDICTION' ? '●' : '○');
                const active = idx === safeSelectedIdx;
                const tabStyle = active
                  ? cat === 'PREDICTION'
                    ? 'bg-green-700 text-white border-green-700 font-semibold'
                    : cat === 'EXPLORATION'
                    ? 'bg-amber-600 text-white border-amber-600 font-semibold'
                    : 'bg-slate-700 text-white border-slate-700 font-semibold'
                  : cat === 'PREDICTION'
                  ? 'bg-green-50 text-green-900 border-green-200 hover:bg-green-100'
                  : cat === 'EXPLORATION'
                  ? 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100';

                return (
                  <button
                    key={pt.horizon_months}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedLeadIndex(idx)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs font-mono tabular-nums transition-colors ${tabStyle}`}
                  >
                    h+{pt.horizon_months} {symbol}
                  </button>
                );
              })}
            </div>

            {activeForecastPt && (
              <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <div className="text-xs font-mono text-slate-600">
                      {t.tableHorizon} h+{activeForecastPt.horizon_months} ·{' '}
                      {t.explorerTargetDatePrefix}{' '}
                      {formatLocaleMonthDate(activeForecastPt.target_date, locale)} (
                      {activeForecastPt.target_date})
                    </div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {formatExactNumber(activeForecastPt.predicted_value, 4)}{' '}
                      <span className="text-sm font-normal text-slate-600">{displayUnit}</span>
                    </div>
                  </div>
                  <div className="text-right space-y-1">
                    {activeClassified ? (
                      <div
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                          getCategoryVisualStyle(activeClassified.category).badgeBgClass
                        } ${getCategoryVisualStyle(activeClassified.category).badgeBorderClass} ${
                          getCategoryVisualStyle(activeClassified.category).badgeTextClass
                        }`}
                      >
                        <span>{activeClassified.symbol}</span>
                        <span>{activeClassified.label}</span>
                        <span className="font-mono text-[11px]">
                          ({activeClassified.category})
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs font-semibold text-slate-700">
                        {activeForecastPt.forecast_phase}
                      </div>
                    )}
                    {activeClassified && (
                      <div className="text-[11px] text-slate-600 max-w-md">
                        {activeClassified.explanation}
                      </div>
                    )}
                  </div>
                </div>

                <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
                  <div className="col-span-2 sm:col-span-3 lg:col-span-2">
                    <dt className="text-slate-500">{t.explorerModelLabel}</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                      {formatModelName(
                        activeMetric?.selected_model || activeForecastPt.selected_model,
                        locale,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.explorerKgeVal}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                      {formatExactNumber(activeMetric?.kge_validation, 4)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.explorerKgeTest}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                      {formatExactNumber(activeMetric?.kge, 4)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">NSE</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                      {formatExactNumber(activeMetric?.nse, 4)}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-slate-500">RMSE ({displayUnit})</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                      {formatExactNumber(activeMetric?.rmse, 4)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.explorerRmsePersistence}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-800">
                      {formatExactNumber(activeMetric?.rmse_persistence, 4)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.explorerRmseSeasonal}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-800">
                      {formatExactNumber(activeMetric?.rmse_seasonal, 4)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.explorerSkillPersistence}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                      {formatExactNumber(activeMetric?.rmse_skill_vs_persistence, 4)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.explorerSkillSeasonal}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                      {formatExactNumber(activeMetric?.rmse_skill_vs_seasonal, 4)}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-slate-500">{t.explorerPairsLabel}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-800">
                      {formatExactNumber(activeMetric?.n_validation_pairs, 0)} /{' '}
                      {formatExactNumber(activeMetric?.n_test_pairs, 0)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">{t.explorerWindowsLabel}</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-800">
                      {formatExactNumber(activeMetric?.n_disjoint_origin_windows_proxy, 0)}
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="text-slate-500">{t.explorerApiLabel}</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                      {activeForecastPt.reliability_label}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500">{t.explorerSupportReasonLabel}</dt>
                    <dd className="mt-0.5 font-mono text-slate-800">
                      {activeMetric?.support_reason ?? activeForecastPt.support_reason ?? '—'}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </>
        )}
      </section>

      {/* Expandable Full Table, Audit SHA-256, Methodology, and Raw JSON */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTechnicalDetails((v) => !v)}
          aria-expanded={showTechnicalDetails}
          className="w-full px-5 sm:px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <span className="text-sm font-bold text-slate-900 block">
              {t.detailsToggleTitle} ({metricsRows.length})
            </span>
            <span className="text-xs text-slate-600">{t.detailsToggleSubtitle}</span>
          </div>
          {showTechnicalDetails ? (
            <ChevronUp className="w-5 h-5 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500 shrink-0" />
          )}
        </button>

        {showTechnicalDetails && (
          <div className="p-5 sm:p-6 border-t border-slate-200 space-y-6 bg-slate-50/40">
            {result.zip_sha256 && (
              <div className="border border-slate-200 bg-white rounded-xl px-4 py-3 text-xs font-mono text-slate-700 break-all">
                <strong className="text-slate-900">zip_sha256:</strong> {result.zip_sha256}
              </div>
            )}

            {result.interpretation && (
              <div className="border border-slate-200 bg-white rounded-xl p-4 text-xs text-slate-700 space-y-1">
                <strong className="text-slate-900 block">{t.apiInterpretationTitle}</strong>
                <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-600">
                  {typeof result.interpretation === 'string'
                    ? result.interpretation
                    : JSON.stringify(result.interpretation, null, 2)}
                </pre>
              </div>
            )}

            <MetricsTable
              metrics={metricsRows}
              unit={displayUnit}
              kgeThreshold={kgeThreshold}
              classifiedByHorizon={classification.byHorizon}
              locale={locale}
            />

            <MethodologySection locale={locale} compact />

            <div className="border border-slate-200 bg-white rounded-xl p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{t.rawJsonTitle}</h3>
                <button
                  type="button"
                  onClick={() => setShowRawJson((v) => !v)}
                  className="text-xs font-medium text-teal-800 hover:underline"
                >
                  {showRawJson ? t.hideJson : t.showJson}
                </button>
              </div>
              {showRawJson && (
                <pre className="mt-3 p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto max-h-96">
                  {JSON.stringify(result, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
