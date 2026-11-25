import React, { useMemo, useState } from 'react';
import type { NormalizedMonthPoint } from '../lib/normalization';
import {
  type ClassifiedHorizonInfo,
  getCategoryVisualStyle,
} from '../lib/kgeClassification';
import {
  type KgeVisualizationCategory,
  getKgeCategoryTranslation,
} from '../i18n/kgeCategories';
import { formatLocaleMonthDate, getTranslations } from '../i18n/translations';
import { type AppLocale, type ForecastPoint, formatExactNumber } from '../types/forecast';

interface HydroChartProps {
  history: NormalizedMonthPoint[];
  unit: string;
  forecast?: ForecastPoint[];
  issueDate?: string | null;
  supportedHorizonMonths?: number;
  exploratoryReachMonths?: number;
  classifiedByHorizon?: Map<number, ClassifiedHorizonInfo>;
  capacity?: number | null;
  compact?: boolean;
  showWindowToggle?: boolean;
  locale?: AppLocale;
}

interface PlotPoint {
  index: number;
  dateLabel: string;
  value: number | null;
  kind: 'history' | KgeVisualizationCategory;
  horizon?: number;
  selectedModel?: string;
  reliabilityLabel?: string;
  classifiedInfo?: ClassifiedHorizonInfo | null;
  isOutlier?: boolean;
}

export const HydroChart: React.FC<HydroChartProps> = ({
  history,
  unit,
  forecast = [],
  issueDate = null,
  supportedHorizonMonths = 0,
  exploratoryReachMonths = supportedHorizonMonths,
  classifiedByHorizon,
  capacity = null,
  compact = false,
  showWindowToggle = false,
  locale = 'es',
}) => {
  const [windowMode, setWindowMode] = useState<'36m' | 'all'>('36m');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const t = getTranslations(locale).results;
  const predText = getKgeCategoryTranslation('PREDICTION', locale);
  const explText = getKgeCategoryTranslation('EXPLORATION', locale);
  const notSupText = getKgeCategoryTranslation('NOT_SUPPORTED', locale);

  const visibleHistory = useMemo(() => {
    if (!showWindowToggle || windowMode === 'all' || history.length <= 36) {
      return history;
    }
    return history.slice(history.length - 36);
  }, [history, showWindowToggle, windowMode]);

  const points = useMemo<PlotPoint[]>(() => {
    const out: PlotPoint[] = [];
    visibleHistory.forEach((pt) => {
      out.push({
        index: out.length,
        dateLabel: pt.month,
        value: pt.value,
        kind: 'history',
        isOutlier: pt.isOutlier,
      });
    });

    forecast.forEach((pt) => {
      const classified = classifiedByHorizon?.get(pt.horizon_months) ?? null;
      const fallbackCategory: KgeVisualizationCategory =
        pt.forecast_phase === 'PREDICTION' || pt.is_supported_prediction === true
          ? 'PREDICTION'
          : 'NOT_SUPPORTED';
      const category = classified ? classified.category : fallbackCategory;
      const val =
        typeof pt.predicted_value === 'number' && Number.isFinite(pt.predicted_value)
          ? pt.predicted_value
          : null;
      out.push({
        index: out.length,
        dateLabel: pt.target_date,
        value: val,
        kind: category,
        horizon: pt.horizon_months,
        selectedModel: pt.selected_model,
        reliabilityLabel: pt.reliability_label,
        classifiedInfo: classified,
      });
    });

    return out;
  }, [visibleHistory, forecast, classifiedByHorizon]);

  const numericValues = useMemo(() => {
    const vals = points
      .map((p) => p.value)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    if (typeof capacity === 'number' && Number.isFinite(capacity) && capacity > 0) {
      vals.push(capacity);
    }
    return vals;
  }, [points, capacity]);

  if (points.length === 0 || numericValues.length === 0) {
    return (
      <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-6 text-xs text-slate-600">
        {t.chartEmptyNotice}
      </div>
    );
  }

  const width = compact ? 640 : 920;
  const height = compact ? 156 : 340;
  const padLeft = compact ? 48 : 70;
  const padRight = compact ? 16 : 30;
  const padTop = compact ? 16 : 38;
  const padBottom = compact ? 26 : 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMin = Math.min(...numericValues);
  const rawMax = Math.max(...numericValues);
  const span = rawMax - rawMin || Math.abs(rawMax) * 0.2 || 1;
  const yMin = rawMin >= 0 && rawMin - span * 0.12 < 0 ? 0 : rawMin - span * 0.12;
  const yMax = rawMax + span * 0.14;

  const xPos = (idx: number): number => {
    if (points.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };

  const yPos = (val: number): number => {
    const ratio = (val - yMin) / (yMax - yMin || 1);
    return padTop + plotH - ratio * plotH;
  };

  // Historical continuous runs preserving gaps for missing months
  const historyPaths: string[] = [];
  let currentPath = '';
  const historyEndIdx = visibleHistory.length - 1;

  for (let i = 0; i <= historyEndIdx; i += 1) {
    const pt = points[i];
    if (pt.value === null) {
      if (currentPath) {
        historyPaths.push(currentPath);
        currentPath = '';
      }
      continue;
    }
    const x = xPos(i).toFixed(2);
    const y = yPos(pt.value).toFixed(2);
    currentPath += currentPath ? ` L ${x} ${y}` : `M ${x} ${y}`;
  }
  if (currentPath) {
    historyPaths.push(currentPath);
  }

  let lastValidHistoryIdx = -1;
  for (let i = historyEndIdx; i >= 0; i -= 1) {
    if (points[i].value !== null) {
      lastValidHistoryIdx = i;
      break;
    }
  }

  interface ForecastSegment {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    category: KgeVisualizationCategory;
  }
  const forecastSegments: ForecastSegment[] = [];
  if (forecast.length > 0) {
    let prevPt: PlotPoint | null =
      lastValidHistoryIdx >= 0 ? points[lastValidHistoryIdx] : null;
    for (let i = visibleHistory.length; i < points.length; i += 1) {
      const curr = points[i];
      if (curr.value === null) {
        prevPt = null;
        continue;
      }
      if (prevPt && prevPt.value !== null && curr.kind !== 'history') {
        forecastSegments.push({
          x1: xPos(prevPt.index),
          y1: yPos(prevPt.value),
          x2: xPos(curr.index),
          y2: yPos(curr.value),
          category: curr.kind,
        });
      }
      prevPt = curr;
    }
  }

  const predictionIndices = points
    .filter((p) => p.kind === 'PREDICTION' && p.value !== null)
    .map((p) => p.index);
  const hasPredictionZone = predictionIndices.length > 0;
  const predStartX = hasPredictionZone
    ? xPos(Math.max(0, Math.min(...predictionIndices) - (lastValidHistoryIdx >= 0 ? 0.25 : 0)))
    : 0;
  const lastPredictionIdx = hasPredictionZone ? Math.max(...predictionIndices) : -1;
  const predEndX = hasPredictionZone ? xPos(lastPredictionIdx) : 0;

  const explorationIndices = points
    .filter((p) => p.kind === 'EXPLORATION' && p.value !== null)
    .map((p) => p.index);
  const hasExplorationZone = explorationIndices.length > 0;
  const explStartX = hasExplorationZone
    ? xPos(Math.max(0, Math.min(...explorationIndices) - 0.25))
    : 0;
  const lastExplorationIdx = hasExplorationZone ? Math.max(...explorationIndices) : -1;
  const explEndX = hasExplorationZone ? xPos(lastExplorationIdx) : 0;

  const hasOfficialBoundary =
    !compact &&
    forecast.length > 0 &&
    supportedHorizonMonths > 0 &&
    lastPredictionIdx >= visibleHistory.length &&
    lastPredictionIdx < points.length - 1;

  const hasExploratoryBoundary =
    !compact &&
    forecast.length > 0 &&
    hasExplorationZone &&
    lastExplorationIdx >= visibleHistory.length &&
    lastExplorationIdx < points.length - 1;

  const yTicks = Array.from({ length: compact ? 3 : 5 }, (_, i) => {
    const val = yMin + ((yMax - yMin) * i) / (compact ? 2 : 4);
    return { val, y: yPos(val) };
  });

  const xStep = Math.max(1, Math.ceil(points.length / (compact ? 4 : 7)));
  const activePoint =
    hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (compact) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (relX < padLeft - 12 || relX > width - padRight + 12) return;
    let nearest = 0;
    let best = Infinity;
    points.forEach((_, idx) => {
      const dist = Math.abs(xPos(idx) - relX);
      if (dist < best) {
        best = dist;
        nearest = idx;
      }
    });
    setHoverIdx(nearest);
  };

  return (
    <div className="space-y-2.5">
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-700">
            <span className="inline-flex items-center gap-2">
              <span className="inline-block w-5 h-0.5 bg-slate-900" aria-hidden="true" />
              <span className="font-medium text-slate-900">{t.chartObservedLegend}</span>
            </span>

            {forecast.length > 0 && (
              <>
                <span className="inline-flex items-center gap-2">
                  <svg width="24" height="10" aria-hidden="true">
                    <line x1="0" y1="5" x2="24" y2="5" stroke="#15803D" strokeWidth="2.5" />
                    <circle cx="12" cy="5" r="3" fill="#15803D" />
                  </svg>
                  <span className="font-medium text-green-800">
                    {predText.symbol} {predText.label} (PREDICTION)
                  </span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <svg width="24" height="10" aria-hidden="true">
                    <line
                      x1="0"
                      y1="5"
                      x2="24"
                      y2="5"
                      stroke="#B45309"
                      strokeWidth="2"
                      strokeDasharray="6 3"
                    />
                    <polygon
                      points="12,1.5 15.5,5 12,8.5 8.5,5"
                      fill="#F59E0B"
                      stroke="#B45309"
                      strokeWidth="1.2"
                    />
                  </svg>
                  <span className="font-medium text-amber-800">
                    {explText.symbol} {explText.label} (EXPLORATION)
                  </span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <svg width="24" height="10" aria-hidden="true">
                    <line
                      x1="0"
                      y1="5"
                      x2="24"
                      y2="5"
                      stroke="#64748B"
                      strokeWidth="1.75"
                      strokeDasharray="3 4"
                    />
                    <circle
                      cx="12"
                      cy="5"
                      r="3"
                      fill="#FFFFFF"
                      stroke="#64748B"
                      strokeWidth="1.75"
                    />
                  </svg>
                  <span className="text-slate-600">
                    {notSupText.symbol} {notSupText.label} (NOT_SUPPORTED)
                  </span>
                </span>
              </>
            )}
          </div>

          {showWindowToggle && history.length > 36 && (
            <div
              role="group"
              aria-label={locale === 'en' ? 'Historical window' : 'Ventana histórica'}
              className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg text-xs"
            >
              <button
                type="button"
                onClick={() => setWindowMode('36m')}
                className={`px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  windowMode === '36m'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.chartLast3Years}
              </button>
              <button
                type="button"
                onClick={() => setWindowMode('all')}
                className={`px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  windowMode === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.chartAllMonthsPrefix} ({history.length} m)
              </button>
            </div>
          )}
        </div>
      )}

      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs min-h-[38px]">
          {activePoint ? (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-800">
                <span>
                  <span className="text-slate-500">{t.chartHoverDate}</span>{' '}
                  <strong>{formatLocaleMonthDate(activePoint.dateLabel, locale)}</strong>{' '}
                  <span className="text-slate-400">({activePoint.dateLabel})</span>
                </span>
                <span>
                  <span className="text-slate-500">{t.chartHoverValue}</span>{' '}
                  <strong className="text-slate-900">
                    {activePoint.value !== null
                      ? `${formatExactNumber(activePoint.value, 4)} ${unit}`
                      : t.chartMissingValue}
                  </strong>
                </span>
                {activePoint.horizon !== undefined && (
                  <span>
                    <span className="text-slate-500">{t.chartHoverHorizon}</span>{' '}
                    <strong>h+{activePoint.horizon}</strong>
                  </span>
                )}
                {activePoint.selectedModel && (
                  <span>
                    <span className="text-slate-500">{t.chartHoverModel}</span>{' '}
                    {activePoint.selectedModel}
                  </span>
                )}
              </div>
              <div className="text-xs font-medium">
                {activePoint.kind === 'history' ? (
                  <span className="text-slate-700">
                    {activePoint.value === null
                      ? t.chartMissingOrigin
                      : activePoint.isOutlier
                      ? t.chartOutlierObs
                      : t.chartRegularObs}
                  </span>
                ) : (
                  <span className={getCategoryVisualStyle(activePoint.kind).badgeTextClass}>
                    {getKgeCategoryTranslation(activePoint.kind, locale).symbol}{' '}
                    {getKgeCategoryTranslation(activePoint.kind, locale).label}
                    {activePoint.classifiedInfo?.reasonCode === 'INSUFFICIENT_EVIDENCE'
                      ? ' · INSUFFICIENT_EVIDENCE'
                      : ` (${activePoint.kind})`}
                  </span>
                )}
              </div>
            </>
          ) : (
            <span className="text-slate-500">
              {t.chartHoverPrompt} ({unit})
            </span>
          )}
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={`w-full ${compact ? '' : 'min-w-[560px] cursor-crosshair'} h-auto select-none`}
          role="img"
          aria-label={
            locale === 'en'
              ? `Monthly hydrological time series in ${unit}`
              : `Serie temporal hidrológica en ${unit}`
          }
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Highlighted PREDICTION Zone (Green) */}
          {!compact && hasPredictionZone && (
            <rect
              x={Math.max(padLeft, predStartX)}
              y={padTop}
              width={Math.max(10, predEndX - predStartX + 4)}
              height={plotH}
              fill="#DCFCE7"
              fillOpacity="0.52"
            />
          )}

          {/* Highlighted EXPLORATION Zone (Amber) */}
          {!compact && hasExplorationZone && (
            <rect
              x={Math.max(padLeft, explStartX)}
              y={padTop}
              width={Math.max(10, explEndX - explStartX + 4)}
              height={plotH}
              fill="#FEF3C7"
              fillOpacity="0.5"
            />
          )}

          {/* Horizontal Grid */}
          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {formatExactNumber(tick.val, 2)}
              </text>
            </g>
          ))}

          {/* Y-Axis Unit Label */}
          {!compact && (
            <text
              x={14}
              y={padTop + plotH / 2}
              textAnchor="middle"
              transform={`rotate(-90 14 ${padTop + plotH / 2})`}
              className="fill-slate-600 text-[10px] font-mono"
            >
              {unit}
            </text>
          )}

          {/* Reservoir Capacity Reference */}
          {!compact && typeof capacity === 'number' && Number.isFinite(capacity) && capacity > 0 && (
            <g>
              <line
                x1={padLeft}
                y1={yPos(capacity)}
                x2={width - padRight}
                y2={yPos(capacity)}
                stroke="#475569"
                strokeWidth="1.25"
                strokeDasharray="3 4"
              />
              <text
                x={width - padRight - 4}
                y={yPos(capacity) - 5}
                textAnchor="end"
                className="fill-slate-600 text-[10px] font-mono"
              >
                {t.chartCapacityPrefix} {formatExactNumber(capacity)} {unit}
              </text>
            </g>
          )}

          {/* Axes */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={padTop + plotH}
            stroke="#CBD5E1"
            strokeWidth="1"
          />
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={width - padRight}
            y2={padTop + plotH}
            stroke="#CBD5E1"
            strokeWidth="1"
          />

          {/* Vertical Issue-Date Rule */}
          {!compact && forecast.length > 0 && historyEndIdx >= 0 && (
            <g>
              <line
                x1={xPos(historyEndIdx)}
                y1={padTop}
                x2={xPos(historyEndIdx)}
                y2={padTop + plotH}
                stroke="#334155"
                strokeWidth="1.25"
                strokeDasharray="3 3"
              />
              <text
                x={xPos(historyEndIdx)}
                y={padTop - 12}
                textAnchor="middle"
                className="fill-slate-700 text-[10px] font-mono font-medium"
              >
                {issueDate ? `${t.chartIssueMarker} ${issueDate}` : t.chartStartMarker}
              </text>
            </g>
          )}

          {/* Vertical Official Prediction Cutoff Rule */}
          {hasOfficialBoundary && (
            <g>
              <line
                x1={xPos(lastPredictionIdx)}
                y1={padTop}
                x2={xPos(lastPredictionIdx)}
                y2={padTop + plotH}
                stroke="#15803D"
                strokeWidth="1.75"
                strokeDasharray="4 2"
              />
              <text
                x={Math.min(width - padRight - 4, xPos(lastPredictionIdx) + 5)}
                y={padTop + 12}
                textAnchor="start"
                className="fill-green-900 text-[10px] font-mono font-semibold"
              >
                {t.chartOfficialLinePrefix} {supportedHorizonMonths} m
              </text>
            </g>
          )}

          {/* Vertical Exploratory Provisional Cutoff Rule */}
          {hasExploratoryBoundary && (
            <g>
              <line
                x1={xPos(lastExplorationIdx)}
                y1={padTop}
                x2={xPos(lastExplorationIdx)}
                y2={padTop + plotH}
                stroke="#B45309"
                strokeWidth="1.5"
                strokeDasharray="4 2"
              />
              <text
                x={Math.min(width - padRight - 4, xPos(lastExplorationIdx) + 5)}
                y={hasOfficialBoundary ? padTop + 26 : padTop + 12}
                textAnchor="start"
                className="fill-amber-900 text-[10px] font-mono font-semibold"
              >
                {t.chartExploratoryLinePrefix} {exploratoryReachMonths} m
              </text>
            </g>
          )}

          {/* Active Crosshair */}
          {!compact && activePoint && (
            <line
              x1={xPos(activePoint.index)}
              y1={padTop}
              x2={xPos(activePoint.index)}
              y2={padTop + plotH}
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Historical Continuous Segments (with explicit gaps for missing months) */}
          {historyPaths.map((d, idx) => (
            <path
              key={`hist-${idx}`}
              d={d}
              fill="none"
              stroke="#0F172A"
              strokeWidth={compact ? 1.75 : 2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* Historical Outliers Highlight */}
          {!compact &&
            points.map((pt) =>
              pt.kind === 'history' && pt.isOutlier && pt.value !== null ? (
                <circle
                  key={`out-${pt.index}`}
                  cx={xPos(pt.index)}
                  cy={yPos(pt.value)}
                  r={3.5}
                  fill="#FEF3C7"
                  stroke="#B45309"
                  strokeWidth="1.5"
                />
              ) : null,
            )}

          {/* Forecast Segments */}
          {forecastSegments.map((seg, idx) => {
            const style = getCategoryVisualStyle(seg.category);
            return (
              <line
                key={`fseg-${idx}`}
                x1={seg.x1}
                y1={seg.y1}
                x2={seg.x2}
                y2={seg.y2}
                stroke={style.strokeHex}
                strokeWidth={
                  seg.category === 'PREDICTION'
                    ? 2.5
                    : seg.category === 'EXPLORATION'
                    ? 2.0
                    : 1.6
                }
                strokeDasharray={
                  seg.category === 'PREDICTION'
                    ? undefined
                    : seg.category === 'EXPLORATION'
                    ? '6 3'
                    : '3 4'
                }
                strokeLinecap="round"
              />
            );
          })}

          {/* Forecast Nodes */}
          {points
            .filter((p) => p.kind !== 'history' && p.value !== null)
            .map((p) => {
              const cat = p.kind as KgeVisualizationCategory;
              const style = getCategoryVisualStyle(cat);
              const isHover = hoverIdx === p.index;
              const cx = xPos(p.index);
              const cy = yPos(p.value!);
              return (
                <g key={`fpt-${p.index}`}>
                  {isHover && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={7}
                      fill="none"
                      stroke={style.strokeHex}
                      strokeWidth="1.5"
                      strokeOpacity="0.45"
                    />
                  )}
                  {cat === 'EXPLORATION' ? (
                    <polygon
                      points={`${cx},${cy - (isHover ? 5.2 : 3.8)} ${cx + (isHover ? 5.2 : 3.8)},${cy} ${cx},${cy + (isHover ? 5.2 : 3.8)} ${cx - (isHover ? 5.2 : 3.8)},${cy}`}
                      fill={style.fillHex}
                      stroke={style.strokeHex}
                      strokeWidth="1.4"
                    />
                  ) : (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHover ? 4.5 : 3.25}
                      fill={style.fillHex}
                      stroke={style.strokeHex}
                      strokeWidth="1.75"
                    />
                  )}
                </g>
              );
            })}

          {/* Active Hover Dot for History */}
          {!compact && activePoint && activePoint.kind === 'history' && activePoint.value !== null && (
            <circle
              cx={xPos(activePoint.index)}
              cy={yPos(activePoint.value)}
              r={4.5}
              fill="#0F172A"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          )}

          {/* X Axis Tick Labels */}
          {points.map((pt, idx) => {
            if (idx % xStep !== 0 && idx !== points.length - 1) return null;
            return (
              <text
                key={`x-${idx}`}
                x={xPos(idx)}
                y={padTop + plotH + (compact ? 16 : 20)}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {pt.dateLabel}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
