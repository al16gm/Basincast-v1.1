import React from 'react';
import {
  type ClassifiedHorizonInfo,
  getCategoryVisualStyle,
} from '../lib/kgeClassification';
import { getKgeCategoryTranslation } from '../i18n/kgeCategories';
import { getTranslations } from '../i18n/translations';
import {
  type AppLocale,
  type HorizonMetricRow,
  formatExactNumber,
  translateSupportReason,
} from '../types/forecast';

interface MetricsTableProps {
  metrics: HorizonMetricRow[];
  unit: string;
  kgeThreshold?: number;
  classifiedByHorizon?: Map<number, ClassifiedHorizonInfo>;
  locale?: AppLocale;
}

export const MetricsTable: React.FC<MetricsTableProps> = ({
  metrics,
  unit,
  kgeThreshold = 0.6,
  classifiedByHorizon,
  locale = 'es',
}) => {
  const t = getTranslations(locale).results;

  if (metrics.length === 0) {
    return (
      <div className="border border-slate-200 bg-white rounded-xl p-6 text-sm text-slate-600">
        {t.metricsEmptyNotice}
      </div>
    );
  }

  return (
    <div className="border border-slate-200 bg-white rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {t.metricsTitle} (
            <code className="font-mono text-sm font-normal text-slate-700">response.metrics</code>)
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            {t.metricsSubtitlePrefix}{' '}
            <span className="font-mono font-medium text-slate-800">{unit}</span>.{' '}
            {t.metricsSubtitleSuffix}
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {metrics.length}{' '}
          {metrics.length === 1
            ? t.metricsHorizonCountSingular
            : t.metricsHorizonCountPlural}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                {t.tableHorizon}
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                {t.metricsColCategory}
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                selected_model
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                kge_validation
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                kge
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                nse
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                rmse ({unit})
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                rmse_persistence
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                rmse_seasonal
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                skill_persistence
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                skill_seasonal
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                n_val / n_test / win
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                {t.metricsColSupport}
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                support_reason
              </th>
              <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
                reliability_label
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {metrics.map((row, idx) => {
              const inContinuous = row.within_contiguous_supported_horizon === true;
              const qSupported = row.quality_supported === true;
              const translated = translateSupportReason(row.support_reason, kgeThreshold, locale);
              const classified = classifiedByHorizon?.get(row.horizon_months) ?? null;
              const visualCategory = classified
                ? classified.category
                : inContinuous
                ? 'PREDICTION'
                : 'NOT_SUPPORTED';
              const visualStyle = getCategoryVisualStyle(visualCategory);
              const catText = getKgeCategoryTranslation(visualCategory, locale);

              const rowClass =
                visualCategory === 'PREDICTION'
                  ? 'bg-white hover:bg-green-50/40 transition-colors'
                  : visualCategory === 'EXPLORATION'
                  ? 'bg-amber-50/25 hover:bg-amber-50/60 transition-colors'
                  : 'bg-slate-50/50 hover:bg-slate-100/70 transition-colors';

              return (
                <tr key={idx} className={rowClass}>
                  <td className="py-2.5 px-3 font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    h+{row.horizon_months}
                  </td>
                  <td
                    className="py-2.5 px-3 whitespace-nowrap"
                    title={classified?.explanation ?? catText.description}
                  >
                    <span className={`font-medium ${visualStyle.badgeTextClass}`}>
                      {catText.symbol} {catText.shortLabel}
                    </span>
                    {classified?.reasonCode === 'INSUFFICIENT_EVIDENCE' && (
                      <span className="ml-1.5 text-[10px] font-mono text-slate-500">
                        (INSUFFICIENT_EVIDENCE)
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-800 whitespace-nowrap">
                    {row.selected_model ?? '—'}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800">
                    {formatExactNumber(row.kge_validation, 4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right font-medium text-slate-900">
                    {formatExactNumber(row.kge, 4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800">
                    {formatExactNumber(row.nse, 4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800">
                    {formatExactNumber(row.rmse, 4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700">
                    {formatExactNumber(row.rmse_persistence, 4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700">
                    {formatExactNumber(row.rmse_seasonal, 4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800">
                    {formatExactNumber(row.rmse_skill_vs_persistence, 4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800">
                    {formatExactNumber(row.rmse_skill_vs_seasonal, 4)}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700 whitespace-nowrap">
                    {formatExactNumber(row.n_validation_pairs, 0)} /{' '}
                    {formatExactNumber(row.n_test_pairs, 0)} /{' '}
                    {formatExactNumber(row.n_disjoint_origin_windows_proxy, 0)}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {inContinuous ? (
                      <span className="font-medium text-green-800">{t.metricsSupportedYes}</span>
                    ) : qSupported ? (
                      <span className="font-medium text-amber-800">
                        {t.metricsSupportedRecovered}
                      </span>
                    ) : (
                      <span className="font-medium text-slate-600">{t.metricsSupportedNo}</span>
                    )}
                  </td>
                  <td
                    className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap"
                    title={translated.explanation}
                  >
                    {row.support_reason ?? '—'}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-800 whitespace-nowrap">
                    {row.reliability_label ?? '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
