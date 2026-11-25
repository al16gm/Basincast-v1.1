import {
  type KgeLocale,
  type KgeVisualizationCategory,
  getKgeCategoryTranslation,
  getKgeUiStrings,
} from '../i18n/kgeCategories.ts';
import type {
  ForecastApiResponse,
  ForecastPoint,
  HorizonMetricRow,
} from '../types/forecast.ts';

export const DEFAULT_OFFICIAL_KGE_THRESHOLD = 0.6;
export const PROVISIONAL_EXPLORATION_KGE_THRESHOLD = 0.3;

// Matches BasinCast Engine v1.1.0 default statistical support criteria when configuration is omitted
export const DEFAULT_MIN_VALIDATION_PAIRS = 8;
export const DEFAULT_MIN_TEST_PAIRS = 20;
export const DEFAULT_MIN_DISJOINT_WINDOWS = 4;

export type KgeClassificationReasonCode =
  | 'OFFICIAL_PREDICTION'
  | 'EXPLORATION_PROVISIONAL'
  | 'BELOW_EXPLORATION_THRESHOLD'
  | 'INSUFFICIENT_EVIDENCE'
  | 'AFTER_CONTINUOUS_CUTOFF';

export interface ClassifiedHorizonInfo {
  horizon_months: number;
  category: KgeVisualizationCategory;
  label: string;
  shortLabel: string;
  symbol: string;
  reasonCode: KgeClassificationReasonCode;
  explanation: string;
  hasSufficientStatisticalSupport: boolean;
  metric: HorizonMetricRow | null;
  forecastPoint: ForecastPoint | null;
}

export interface ExploratoryCutoffInfo {
  horizon_months: number;
  reasonCode: KgeClassificationReasonCode;
  explanation: string;
}

export interface KgeClassificationResult {
  officialKgeThreshold: number;
  provisionalExplorationThreshold: number;
  predictionMonths: number;
  explorationMonths: number;
  notSupportedMonths: number;
  exploratoryReachMonths: number;
  firstExploratoryCutoff: ExploratoryCutoffInfo | null;
  hasInsufficientEvidenceCut: boolean;
  items: ClassifiedHorizonInfo[];
  byHorizon: Map<number, ClassifiedHorizonInfo>;
}

function readPositiveIntConfig(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : fallback;
}

function isFiniteMetricNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function verifyHorizonStatisticalSupport(
  metric: HorizonMetricRow | null,
  minValidationPairs = DEFAULT_MIN_VALIDATION_PAIRS,
  minTestPairs = DEFAULT_MIN_TEST_PAIRS,
  minDisjointWindows = DEFAULT_MIN_DISJOINT_WINDOWS,
): boolean {
  if (!metric) {
    return false;
  }
  if (!isFiniteMetricNumber(metric.kge_validation) || !isFiniteMetricNumber(metric.kge)) {
    return false;
  }

  const reasonUpper = (metric.support_reason ?? '').trim().toUpperCase();
  if (reasonUpper.startsWith('INSUFFICIENT_') || reasonUpper.startsWith('UNDEFINED_')) {
    return false;
  }

  if (
    !isFiniteMetricNumber(metric.n_validation_pairs) ||
    !isFiniteMetricNumber(metric.n_test_pairs) ||
    !isFiniteMetricNumber(metric.n_disjoint_origin_windows_proxy)
  ) {
    return false;
  }

  // Respect engine's own quality_supported confirmation when true; otherwise verify thresholds strictly
  if (metric.quality_supported === true) {
    return true;
  }

  return (
    metric.n_validation_pairs >= minValidationPairs &&
    metric.n_test_pairs >= minTestPairs &&
    metric.n_disjoint_origin_windows_proxy >= minDisjointWindows
  );
}

/**
 * Pure read-only classifier that derives the three continuous frontend visualization categories
 * (PREDICTION, EXPLORATION, NOT_SUPPORTED) from the BasinCast API v1.1.0 response without
 * mutating the original response payload.
 */
export function classifyKgeHorizons(
  result: ForecastApiResponse,
  locale: KgeLocale = 'es',
): KgeClassificationResult {
  const summaryRecord = (result.summary ?? {}) as Record<string, unknown>;
  const configRecord =
    summaryRecord.configuration &&
    typeof summaryRecord.configuration === 'object' &&
    !Array.isArray(summaryRecord.configuration)
      ? (summaryRecord.configuration as Record<string, unknown>)
      : null;

  const officialKgeThreshold = isFiniteMetricNumber(result.summary?.kge_threshold)
    ? result.summary.kge_threshold
    : DEFAULT_OFFICIAL_KGE_THRESHOLD;

  const minValidationPairs = readPositiveIntConfig(
    configRecord?.min_validation_pairs,
    DEFAULT_MIN_VALIDATION_PAIRS,
  );
  const minTestPairs = readPositiveIntConfig(
    configRecord?.min_evaluation_pairs,
    DEFAULT_MIN_TEST_PAIRS,
  );
  const minDisjointWindows = readPositiveIntConfig(
    configRecord?.min_disjoint_windows,
    DEFAULT_MIN_DISJOINT_WINDOWS,
  );

  const rawMaxSupported = result.summary?.max_contiguous_supported_horizon_months;
  const officialPredictionHorizon =
    typeof rawMaxSupported === 'number' && Number.isFinite(rawMaxSupported) && rawMaxSupported > 0
      ? Math.floor(rawMaxSupported)
      : 0;

  const metricByHorizon = new Map<number, HorizonMetricRow>();
  const forecastByHorizon = new Map<number, ForecastPoint>();
  let maxObservedHorizon = officialPredictionHorizon;

  if (Array.isArray(result.metrics)) {
    for (const row of result.metrics) {
      if (row && typeof row.horizon_months === 'number' && Number.isInteger(row.horizon_months) && row.horizon_months >= 1) {
        if (!metricByHorizon.has(row.horizon_months)) {
          metricByHorizon.set(row.horizon_months, row);
        }
        if (row.horizon_months > maxObservedHorizon) {
          maxObservedHorizon = row.horizon_months;
        }
      }
    }
  }

  if (Array.isArray(result.forecast)) {
    for (const pt of result.forecast) {
      if (pt && typeof pt.horizon_months === 'number' && Number.isInteger(pt.horizon_months) && pt.horizon_months >= 1) {
        if (!forecastByHorizon.has(pt.horizon_months)) {
          forecastByHorizon.set(pt.horizon_months, pt);
        }
        if (pt.horizon_months > maxObservedHorizon) {
          maxObservedHorizon = pt.horizon_months;
        }
      }
    }
  }

  const uiStrings = getKgeUiStrings(locale);
  const items: ClassifiedHorizonInfo[] = [];
  const byHorizon = new Map<number, ClassifiedHorizonInfo>();

  let explorationStillActive = true;
  let predictionMonths = 0;
  let explorationMonths = 0;
  let notSupportedMonths = 0;
  let firstExploratoryCutoff: ExploratoryCutoffInfo | null = null;
  let hasInsufficientEvidenceCut = false;

  for (let h = 1; h <= maxObservedHorizon; h += 1) {
    const metric = metricByHorizon.get(h) ?? null;
    const forecastPoint = forecastByHorizon.get(h) ?? null;
    const hasSupport = verifyHorizonStatisticalSupport(
      metric,
      minValidationPairs,
      minTestPairs,
      minDisjointWindows,
    );

    let category: KgeVisualizationCategory;
    let reasonCode: KgeClassificationReasonCode;
    let explanation: string;

    if (h <= officialPredictionHorizon) {
      category = 'PREDICTION';
      reasonCode = 'OFFICIAL_PREDICTION';
      explanation = uiStrings.officialPredictionExplanation.replace(
        '{value}',
        officialKgeThreshold.toFixed(2),
      );
      predictionMonths += 1;
    } else if (explorationStillActive) {
      if (!hasSupport) {
        explorationStillActive = false;
        category = 'NOT_SUPPORTED';
        reasonCode = 'INSUFFICIENT_EVIDENCE';
        explanation = uiStrings.insufficientEvidenceExplanation;
        hasInsufficientEvidenceCut = true;
        notSupportedMonths += 1;
        if (!firstExploratoryCutoff) {
          firstExploratoryCutoff = { horizon_months: h, reasonCode, explanation };
        }
      } else if (
        metric!.kge_validation! >= PROVISIONAL_EXPLORATION_KGE_THRESHOLD &&
        metric!.kge! >= PROVISIONAL_EXPLORATION_KGE_THRESHOLD
      ) {
        category = 'EXPLORATION';
        reasonCode = 'EXPLORATION_PROVISIONAL';
        explanation = uiStrings.explorationProvisionalExplanation;
        explorationMonths += 1;
      } else {
        explorationStillActive = false;
        category = 'NOT_SUPPORTED';
        reasonCode = 'BELOW_EXPLORATION_THRESHOLD';
        explanation = uiStrings.belowExplorationExplanation;
        notSupportedMonths += 1;
        if (!firstExploratoryCutoff) {
          firstExploratoryCutoff = { horizon_months: h, reasonCode, explanation };
        }
      }
    } else {
      category = 'NOT_SUPPORTED';
      reasonCode = hasSupport ? 'AFTER_CONTINUOUS_CUTOFF' : 'INSUFFICIENT_EVIDENCE';
      explanation = hasSupport
        ? uiStrings.afterCutoffExplanation
        : uiStrings.insufficientEvidenceExplanation;
      if (!hasSupport) {
        hasInsufficientEvidenceCut = true;
      }
      notSupportedMonths += 1;
    }

    const catText = getKgeCategoryTranslation(category, locale);
    const entry: ClassifiedHorizonInfo = {
      horizon_months: h,
      category,
      label: catText.label,
      shortLabel: catText.shortLabel,
      symbol: catText.symbol,
      reasonCode,
      explanation,
      hasSufficientStatisticalSupport: hasSupport,
      metric,
      forecastPoint,
    };

    items.push(entry);
    byHorizon.set(h, entry);
  }

  return {
    officialKgeThreshold,
    provisionalExplorationThreshold: PROVISIONAL_EXPLORATION_KGE_THRESHOLD,
    predictionMonths,
    explorationMonths,
    notSupportedMonths,
    exploratoryReachMonths: predictionMonths + explorationMonths,
    firstExploratoryCutoff,
    hasInsufficientEvidenceCut,
    items,
    byHorizon,
  };
}

export function getCategoryVisualStyle(category: KgeVisualizationCategory): {
  strokeHex: string;
  fillHex: string;
  zoneHex: string;
  badgeTextClass: string;
  badgeBgClass: string;
  badgeBorderClass: string;
} {
  switch (category) {
    case 'PREDICTION':
      return {
        strokeHex: '#15803D', // Green-700
        fillHex: '#15803D',
        zoneHex: '#DCFCE7', // Green-100
        badgeTextClass: 'text-green-800',
        badgeBgClass: 'bg-green-50',
        badgeBorderClass: 'border-green-200',
      };
    case 'EXPLORATION':
      return {
        strokeHex: '#B45309', // Amber-700
        fillHex: '#F59E0B', // Amber-500
        zoneHex: '#FEF3C7', // Amber-100
        badgeTextClass: 'text-amber-800',
        badgeBgClass: 'bg-amber-50',
        badgeBorderClass: 'border-amber-200',
      };
    case 'NOT_SUPPORTED':
    default:
      return {
        strokeHex: '#64748B', // Slate-500 Gray
        fillHex: '#FFFFFF',
        zoneHex: '#F1F5F9', // Slate-100
        badgeTextClass: 'text-slate-600',
        badgeBgClass: 'bg-slate-100',
        badgeBorderClass: 'border-slate-300',
      };
  }
}
