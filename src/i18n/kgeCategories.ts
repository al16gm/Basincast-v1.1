export type KgeLocale = 'es' | 'en';

export type KgeVisualizationCategory = 'PREDICTION' | 'EXPLORATION' | 'NOT_SUPPORTED';

export interface KgeCategoryTranslationEntry {
  code: KgeVisualizationCategory;
  label: string;
  shortLabel: string;
  symbol: string;
  description: string;
}

export interface KgeUiTranslationBundle {
  officialThresholdLine: string;
  provisionalThresholdLine: string;
  provisionalThresholdNote: string;
  continuityRuleNote: string;
  insufficientEvidenceCode: string;
  insufficientEvidenceTitle: string;
  insufficientEvidenceExplanation: string;
  belowExplorationTitle: string;
  belowExplorationExplanation: string;
  afterCutoffTitle: string;
  afterCutoffExplanation: string;
  officialPredictionTitle: string;
  officialPredictionExplanation: string;
  explorationProvisionalTitle: string;
  explorationProvisionalExplanation: string;
}

export const KGE_CATEGORY_TRANSLATIONS: Record<
  KgeLocale,
  Record<KgeVisualizationCategory, KgeCategoryTranslationEntry>
> = {
  es: {
    PREDICTION: {
      code: 'PREDICTION',
      label: 'Predicción respaldada',
      shortLabel: 'Predicción',
      symbol: '●',
      description:
        'Horizonte continuo oficial respaldado por el motor (KGE ≥ 0.60 y soporte estadístico verificado).',
    },
    EXPLORATION: {
      code: 'EXPLORATION',
      label: 'Exploración (provisional)',
      shortLabel: 'Exploración',
      symbol: '◆',
      description:
        'Horizontes consecutivos posteriores con KGE de validación y prueba ≥ 0.30 y soporte estadístico suficiente.',
    },
    NOT_SUPPORTED: {
      code: 'NOT_SUPPORTED',
      label: 'No respaldado',
      shortLabel: 'No respaldado',
      symbol: '○',
      description:
        'Horizontes posteriores al primer fallo del criterio exploratorio o sin evidencia estadística verificable.',
    },
  },
  en: {
    PREDICTION: {
      code: 'PREDICTION',
      label: 'Supported prediction',
      shortLabel: 'Prediction',
      symbol: '●',
      description:
        'Official continuous supported horizon from the engine (KGE ≥ 0.60 with verified statistical support).',
    },
    EXPLORATION: {
      code: 'EXPLORATION',
      label: 'Exploration (provisional)',
      shortLabel: 'Exploration',
      symbol: '◆',
      description:
        'Consecutive subsequent horizons with both validation and test KGE ≥ 0.30 and sufficient statistical support.',
    },
    NOT_SUPPORTED: {
      code: 'NOT_SUPPORTED',
      label: 'Not supported',
      shortLabel: 'Not supported',
      symbol: '○',
      description:
        'All horizons after the first failure of the exploratory criterion or without verifiable statistical support.',
    },
  },
};

export const KGE_UI_TRANSLATIONS: Record<KgeLocale, KgeUiTranslationBundle> = {
  es: {
    officialThresholdLine: 'Umbral oficial KGE = {value}',
    provisionalThresholdLine:
      'Umbral exploratorio provisional KGE = 0.30 (definido por estudio)',
    provisionalThresholdNote:
      'KGE = 0.30 es un umbral visual provisional definido para este estudio y no constituye un umbral científico establecido de fiabilidad.',
    continuityRuleNote:
      'Las categorías son estrictamente continuas (Predicción → Exploración → No respaldado): cuando una categoría termina, nunca vuelve a reactivarse en horizontes posteriores.',
    insufficientEvidenceCode: 'INSUFFICIENT_EVIDENCE',
    insufficientEvidenceTitle: 'Evidencia estadística insuficiente',
    insufficientEvidenceExplanation:
      'Faltan métricas para este horizonte o no puede verificarse el soporte estadístico mínimo (pares de validación/prueba, ventanas disjuntas o KGE definido). Se clasifica como No respaldado (INSUFFICIENT_EVIDENCE).',
    belowExplorationTitle: 'KGE por debajo del umbral exploratorio provisional (0.30)',
    belowExplorationExplanation:
      'Al menos uno de los valores (KGE de validación o KGE de prueba) resultó inferior a 0.30, finalizando la categoría exploratoria continua.',
    afterCutoffTitle: 'Fuera de la secuencia continua',
    afterCutoffExplanation:
      'Regla de continuidad: tras el primer fallo de la fase exploratoria, todos los horizontes posteriores permanecen en No respaldado.',
    officialPredictionTitle: 'Predicción continua oficial',
    officialPredictionExplanation:
      'Incluido dentro de max_contiguous_supported_horizon_months devuelto por el motor (KGE ≥ {value}).',
    explorationProvisionalTitle: 'Exploración continua provisional',
    explorationProvisionalExplanation:
      'KGE de validación ≥ 0.30 y KGE de prueba ≥ 0.30 con soporte estadístico suficiente tras la fase oficial.',
  },
  en: {
    officialThresholdLine: 'Official threshold KGE = {value}',
    provisionalThresholdLine:
      'Provisional study-defined exploration threshold KGE = 0.30',
    provisionalThresholdNote:
      'KGE = 0.30 is a provisional, study-defined visualization threshold, not an established scientific reliability threshold.',
    continuityRuleNote:
      'Categories are strictly continuous (Prediction → Exploration → Not supported): once a category ends, it never restarts at later horizons.',
    insufficientEvidenceCode: 'INSUFFICIENT_EVIDENCE',
    insufficientEvidenceTitle: 'Insufficient statistical evidence',
    insufficientEvidenceExplanation:
      'Metrics are missing or minimum statistical support cannot be verified (validation/test pairs, disjoint origin windows, or finite KGE). Classified as Not supported (INSUFFICIENT_EVIDENCE).',
    belowExplorationTitle: 'KGE below provisional exploration threshold (0.30)',
    belowExplorationExplanation:
      'At least one KGE value (validation or test) fell below 0.30, ending the continuous exploration category.',
    afterCutoffTitle: 'Outside continuous sequence',
    afterCutoffExplanation:
      'Continuity rule: after the first exploratory failure, all subsequent horizons remain Not supported.',
    officialPredictionTitle: 'Official continuous prediction',
    officialPredictionExplanation:
      'Included within max_contiguous_supported_horizon_months returned by the engine (KGE ≥ {value}).',
    explorationProvisionalTitle: 'Provisional continuous exploration',
    explorationProvisionalExplanation:
      'Both validation KGE ≥ 0.30 and test KGE ≥ 0.30 with sufficient statistical support immediately following official prediction.',
  },
};

export function getKgeCategoryTranslation(
  category: KgeVisualizationCategory,
  locale: KgeLocale = 'es',
): KgeCategoryTranslationEntry {
  return KGE_CATEGORY_TRANSLATIONS[locale][category];
}

export function getKgeUiStrings(locale: KgeLocale = 'es'): KgeUiTranslationBundle {
  return KGE_UI_TRANSLATIONS[locale];
}
