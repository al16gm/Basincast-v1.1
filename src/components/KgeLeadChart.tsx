import React, { useMemo, useState } from 'react';
import {
  PROVISIONAL_EXPLORATION_KGE_THRESHOLD,
  type ClassifiedHorizonInfo,
  getCategoryVisualStyle,
} from '../lib/kgeClassification';
import { getKgeCategoryTranslation, getKgeUiStrings } from '../i18n/kgeCategories';
import { getTranslations } from '../i18n/translations';
import {
  type AppLocale,
  type HorizonMetricRow,
  formatExactNumber,
  translateSupportReason,
} from '../types/forecast';

interface KgeLeadChartProps {
  metrics: HorizonMetricRow[];
  kgeThreshold?: number;
  explorationThreshold?: number;
  classifiedByHorizon?: Map<number, ClassifiedHorizonInfo>;
  locale?: AppLocale;
}

export const KgeLeadChart: React.FC<KgeLeadChartProps> = ({
  metrics,
  kgeThreshold = 0.6,
  explorationThreshold = PROVISIONAL_EXPLORATION_KGE_THRESHOLD,
  classifiedByHorizon,
  locale = 'es',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const t = getTranslations(locale).results;
  const uiStrings = getKgeUiStrings(locale);
  const predText = getKgeCategoryTranslation('PREDICTION', locale);
  const explText = getKgeCategoryTranslation('EXPLORATION', locale);
  const notSupText = getKgeCategoryTranslation('NOT_SUPPORTED', locale);

  const sorted = useMemo(
    () => [...metrics].sort((a, b) => a.horizon_months - b.horizon_months),
    [metrics],
  );

  const finiteValues = useMemo(() => {
    const vals: number[] = [kgeThreshold, explorationThreshold, 0, 1];
    sorted.forEach((row) => {
      if (typeof row.kge === 'number' && Number.isFinite(row.kge)) {
        vals.push(row.kge);
      }
      if (typeof row.kge_validation === 'number' && Number.isFinite(row.kge_validation)) {
        vals.push(row.kge_validation);
      }
    });
    return vals;
  }, [sorted, kgeThreshold, explorationThreshold]);

  if (sorted.length === 0) {
    return (
      <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-5 text-xs text-slate-600">
        {t.kgeEmptyNotice}
      </div>
    );
  }

  const width = 920;
  const height = 278;
  const padLeft = 64;
  const padRight = 28;
  const padTop = 30;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMin = Math.min(...finiteValues);
  const rawMax = Math.max(...finiteValues);
  const yMin = Math.max(-2.5, Math.min(-0.2, Math.floor((rawMin - 0.1) * 10) / 10));
  const yMax = Math.min(1.05, Math.max(1.0, Math.ceil((rawMax + 0.05) * 10) / 10));

  const xPos = (idx: number): number => {
    if (sorted.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (sorted.length - 1)) * plotW;
  };

  const yPos = (val: number): number => {
    const clamped = Math.max(yMin, Math.min(yMax, val));
    const ratio = (clamped - yMin) / (yMax - yMin || 1);
    return padTop + plotH - ratio * plotH;
  };

  const getRowCategory = (row: HorizonMetricRow) => {
    const entry = classifiedByHorizon?.get(row.horizon_months);
    if (entry) return entry.category;
    return row.within_contiguous_supported_horizon ? 'PREDICTION' : 'NOT_SUPPORTED';
  };

  // Disconnected validation KGE path so nulls are never interpolated
  const valKgePaths: string[] = [];
  {
    let current = '';
    sorted.forEach((row, idx) => {
      const val = row.kge_validation;
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        if (current) {
          valKgePaths.push(current);
          current = '';
        }
        return;
      }
      const x = xPos(idx).toFixed(2);
      const y = yPos(val).toFixed(2);
      current += current ? ` L ${x} ${y}` : `M ${x} ${y}`;
    });
    if (current) valKgePaths.push(current);
  }

  // Test KGE pairwise segments colored by the target point category, breaking cleanly on null gaps
  interface TestKgeSegment {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    category: 'PREDICTION' | 'EXPLORATION' | 'NOT_SUPPORTED';
  }
  const testKgeSegments: TestKgeSegment[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (
      typeof prev.kge !== 'number' ||
      !Number.isFinite(prev.kge) ||
      typeof curr.kge !== 'number' ||
      !Number.isFinite(curr.kge)
    ) {
      continue;
    }
    testKgeSegments.push({
      x1: xPos(i - 1),
      y1: yPos(prev.kge),
      x2: xPos(i),
      y2: yPos(curr.kge),
      category: getRowCategory(curr),
    });
  }

  const officialThresholdY = yPos(kgeThreshold);
  const provisionalThresholdY = yPos(explorationThreshold);

  const yTicks = [yMin, 0, explorationThreshold, kgeThreshold, 1].filter(
    (v, i, arr) => v >= yMin && v <= yMax && arr.indexOf(v) === i,
  );
  const xStep = sorted.length <= 12 ? 1 : sorted.length <= 24 ? 2 : 4;

  const activeRow = hoverIdx !== null && sorted[hoverIdx] ? sorted[hoverIdx] : null;
  const activeClassified = activeRow
    ? classifiedByHorizon?.get(activeRow.horizon_months) ?? null
    : null;
  const activeTranslated = activeRow
    ? translateSupportReason(activeRow.support_reason, kgeThreshold, locale)
    : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (relX < padLeft - 12 || relX > width - padRight + 12) return;
    let nearest = 0;
    let best = Infinity;
    sorted.forEach((_, idx) => {
      const dist = Math.abs(xPos(idx) - relX);
      if (dist < best) {
        best = dist;
        nearest = idx;
      }
    });
    setHoverIdx(nearest);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="inline-flex items-center gap-2">
            <svg width="22" height="10" aria-hidden="true">
              <line x1="0" y1="5" x2="22" y2="5" stroke="#15803D" strokeWidth="2.5" />
              <circle cx="11" cy="5" r="3" fill="#15803D" />
            </svg>
            <span className="font-medium text-green-800">
              {predText.symbol} {predText.label}
            </span>
          </span>

          <span className="inline-flex items-center gap-2">
            <svg width="22" height="10" aria-hidden="true">
              <line x1="0" y1="5" x2="22" y2="5" stroke="#B45309" strokeWidth="2" />
              <polygon
                points="11,1.5 14.5,5 11,8.5 7.5,5"
                fill="#F59E0B"
                stroke="#B45309"
                strokeWidth="1.2"
              />
            </svg>
            <span className="font-medium text-amber-800">
              {explText.symbol} {explText.label}
            </span>
          </span>

          <span className="inline-flex items-center gap-2">
            <svg width="22" height="10" aria-hidden="true">
              <line
                x1="0"
                y1="5"
                x2="22"
                y2="5"
                stroke="#64748B"
                strokeWidth="1.75"
                strokeDasharray="3 3"
              />
              <circle cx="11" cy="5" r="3" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.5" />
            </svg>
            <span className="text-slate-600">
              {notSupText.symbol} {notSupText.label}
            </span>
          </span>

          <span className="inline-flex items-center gap-2">
            <svg width="22" height="10" aria-hidden="true">
              <line
                x1="0"
                y1="5"
                x2="22"
                y2="5"
                stroke="#475569"
                strokeWidth="1.5"
                strokeDasharray="2 3"
              />
            </svg>
            <span>{t.kgeLegendVal}</span>
          </span>

          <span className="inline-flex items-center gap-2">
            <svg width="22" height="10" aria-hidden="true">
              <line
                x1="0"
                y1="5"
                x2="22"
                y2="5"
                stroke="#B91C1C"
                strokeWidth="1.5"
                strokeDasharray="5 3"
              />
            </svg>
            <span className="text-rose-800 font-mono">
              {t.kgeLegendOfficial} {formatExactNumber(kgeThreshold, 2)}
            </span>
          </span>

          <span className="inline-flex items-center gap-2">
            <svg width="22" height="10" aria-hidden="true">
              <line
                x1="0"
                y1="5"
                x2="22"
                y2="5"
                stroke="#B45309"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
            </svg>
            <span className="text-amber-800 font-mono">{t.kgeLegendProvisional}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="font-mono font-bold text-slate-500">×</span>
            <span>{t.kgeLegendMissing}</span>
          </span>
        </div>
      </div>

      {/* Hover Probe HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs min-h-[38px]">
        {activeRow && activeTranslated ? (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-800">
              <span>
                <span className="text-slate-500">{t.chartHoverHorizon}</span>{' '}
                <strong>h+{activeRow.horizon_months}</strong>
              </span>
              <span>
                <span className="text-slate-500">{t.kgeHoverTest}</span>{' '}
                <strong>
                  {typeof activeRow.kge === 'number' && Number.isFinite(activeRow.kge)
                    ? formatExactNumber(activeRow.kge, 4)
                    : t.kgeHoverNull}
                </strong>
              </span>
              <span>
                <span className="text-slate-500">{t.kgeHoverVal}</span>{' '}
                <strong>
                  {typeof activeRow.kge_validation === 'number' &&
                  Number.isFinite(activeRow.kge_validation)
                    ? formatExactNumber(activeRow.kge_validation, 4)
                    : t.kgeHoverNull}
                </strong>
              </span>
              <span>
                <span className="text-slate-500">{t.kgeHoverPairs}</span>{' '}
                {formatExactNumber(activeRow.n_validation_pairs, 0)} /{' '}
                {formatExactNumber(activeRow.n_test_pairs, 0)}
              </span>
            </div>
            <div className="text-xs font-medium">
              {activeClassified ? (
                <span className={getCategoryVisualStyle(activeClassified.category).badgeTextClass}>
                  {activeClassified.symbol} {activeClassified.label}
                  {activeClassified.reasonCode === 'INSUFFICIENT_EVIDENCE'
                    ? ' (INSUFFICIENT_EVIDENCE)'
                    : ` · ${activeTranslated.code}`}
                </span>
              ) : activeRow.within_contiguous_supported_horizon ? (
                <span className="text-green-800">{t.kgeWithinOfficial}</span>
              ) : (
                <span className="text-slate-600">
                  ○ {activeTranslated.title} ({activeTranslated.code})
                </span>
              )}
            </div>
          </>
        ) : (
          <span className="text-slate-500">{t.kgeHoverPrompt}</span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[540px] h-auto select-none cursor-crosshair"
          role="img"
          aria-label={t.kgeChartTitle}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal grid ticks */}
          {yTicks.map((val, idx) => {
            const isOfficial = val === kgeThreshold;
            const isProvisional = val === explorationThreshold;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={yPos(val)}
                  x2={width - padRight}
                  y2={yPos(val)}
                  stroke={isOfficial ? '#FECACA' : isProvisional ? '#FDE68A' : '#E2E8F0'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={yPos(val) + 3.5}
                  textAnchor="end"
                  className={`text-[10px] font-mono tabular-nums ${
                    isOfficial
                      ? 'fill-rose-700 font-semibold'
                      : isProvisional
                      ? 'fill-amber-700 font-semibold'
                      : 'fill-slate-500'
                  }`}
                >
                  {formatExactNumber(val, 2)}
                </text>
              </g>
            );
          })}

          {/* Horizontal Official KGE Threshold Line */}
          <line
            x1={padLeft}
            y1={officialThresholdY}
            x2={width - padRight}
            y2={officialThresholdY}
            stroke="#B91C1C"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
          <text
            x={width - padRight - 4}
            y={officialThresholdY - 6}
            textAnchor="end"
            className="fill-rose-800 text-[10px] font-mono font-semibold"
          >
            {uiStrings.officialThresholdLine.replace('{value}', formatExactNumber(kgeThreshold, 2))}
          </text>

          {/* Horizontal 0.30 Provisional Exploration Threshold Line */}
          <line
            x1={padLeft}
            y1={provisionalThresholdY}
            x2={width - padRight}
            y2={provisionalThresholdY}
            stroke="#B45309"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <text
            x={width - padRight - 4}
            y={provisionalThresholdY - 6}
            textAnchor="end"
            className="fill-amber-800 text-[10px] font-mono font-semibold"
          >
            {uiStrings.provisionalThresholdLine}
          </text>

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

          {/* Active Crosshair */}
          {hoverIdx !== null && sorted[hoverIdx] && (
            <line
              x1={xPos(hoverIdx)}
              y1={padTop}
              x2={xPos(hoverIdx)}
              y2={padTop + plotH}
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Validation KGE line (disconnected on nulls) */}
          {valKgePaths.map((d, idx) => (
            <path
              key={`val-${idx}`}
              d={d}
              fill="none"
              stroke="#475569"
              strokeWidth="1.4"
              strokeDasharray="2 3"
              strokeOpacity="0.8"
            />
          ))}

          {/* Test KGE segments colored strictly by category (disconnected on nulls) */}
          {testKgeSegments.map((seg, idx) => {
            const style = getCategoryVisualStyle(seg.category);
            return (
              <line
                key={`tseg-${idx}`}
                x1={seg.x1}
                y1={seg.y1}
                x2={seg.x2}
                y2={seg.y2}
                stroke={style.strokeHex}
                strokeWidth={seg.category === 'NOT_SUPPORTED' ? 1.65 : 2.35}
                strokeDasharray={seg.category === 'NOT_SUPPORTED' ? '4 3' : undefined}
                strokeLinecap="round"
              />
            );
          })}

          {/* Measured nodes vs Missing/Null markers */}
          {sorted.map((row, idx) => {
            const cx = xPos(idx);
            const hasKge = typeof row.kge === 'number' && Number.isFinite(row.kge);
            if (!hasKge) {
              return (
                <text
                  key={`miss-${idx}`}
                  x={cx}
                  y={padTop + plotH - 4}
                  textAnchor="middle"
                  className="fill-slate-400 text-[11px] font-mono font-bold"
                >
                  ×
                </text>
              );
            }
            const cy = yPos(row.kge!);
            const category = getRowCategory(row);
            const style = getCategoryVisualStyle(category);
            const isHover = hoverIdx === idx;

            if (category === 'EXPLORATION') {
              const r = isHover ? 5.2 : 4;
              const pts = `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;
              return (
                <polygon
                  key={`kge-${idx}`}
                  points={pts}
                  fill={style.fillHex}
                  stroke={style.strokeHex}
                  strokeWidth="1.5"
                />
              );
            }

            return (
              <circle
                key={`kge-${idx}`}
                cx={cx}
                cy={cy}
                r={isHover ? 4.5 : 3.25}
                fill={style.fillHex}
                stroke={style.strokeHex}
                strokeWidth="1.75"
              />
            );
          })}

          {/* X Axis Ticks */}
          {sorted.map((row, idx) => {
            if (idx % xStep !== 0 && idx !== sorted.length - 1) return null;
            return (
              <text
                key={`xkge-${idx}`}
                x={xPos(idx)}
                y={padTop + plotH + 18}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                h+{row.horizon_months}
              </text>
            );
          })}

          <text
            x={padLeft + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-500 text-[10px]"
          >
            {t.kgeXAxisLabel}
          </text>
        </svg>
      </div>

      <p className="text-[11px] text-amber-900 bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-2">
        <strong>{t.kgeProvisionalLabel}</strong> {uiStrings.provisionalThresholdNote}
      </p>
    </div>
  );
};
