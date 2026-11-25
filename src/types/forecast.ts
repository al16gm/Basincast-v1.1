export type AssetType =
  | 'river'
  | 'aquifer'
  | 'reservoir'
  | 'agricultural_demand'
  | 'urban_demand'
  | 'custom';

export type AggregationType = '' | 'mean' | 'sum' | 'last';

export type ForecastPhase = 'PREDICTION' | 'PLANNING_GUIDANCE';

export type DataStatus =
  | 'OBSERVED_REPORTED'
  | 'USER_PROVIDED_UNVERIFIED'
  | 'RECONSTRUCTED'
  | 'ESTIMATED'
  | 'SYNTHETIC_DEMO';

export const ALLOWED_DATA_STATUSES: ReadonlyArray<DataStatus> = [
  'OBSERVED_REPORTED',
  'USER_PROVIDED_UNVERIFIED',
  'RECONSTRUCTED',
  'ESTIMATED',
  'SYNTHETIC_DEMO',
];

export type PrimaryResourceType = 'river' | 'reservoir' | 'aquifer';

export const PRIMARY_RESOURCE_TYPES: ReadonlyArray<PrimaryResourceType> = [
  'river',
  'reservoir',
  'aquifer',
];

export interface DataStatusOption {
  value: DataStatus;
  label: string;
  labelEn: string;
  description: string;
  descriptionEn: string;
}

export const DATA_STATUS_OPTIONS: ReadonlyArray<DataStatusOption> = [
  {
    value: 'USER_PROVIDED_UNVERIFIED',
    label: 'Datos aportados por el usuario (sin verificar)',
    labelEn: 'User-provided data (unverified)',
    description:
      'Opción por defecto para archivos históricos subidos directamente sin certificación oficial.',
    descriptionEn:
      'Default provenance for historical datasets uploaded directly without official certification.',
  },
  {
    value: 'OBSERVED_REPORTED',
    label: 'Observado / reportado oficialmente',
    labelEn: 'Officially observed / reported',
    description:
      'Serie observada o validada por una red de aforo o confederación hidrográfica.',
    descriptionEn:
      'Time series observed or validated by a gauging network or river basin authority.',
  },
  {
    value: 'RECONSTRUCTED',
    label: 'Serie reconstruida',
    labelEn: 'Reconstructed series',
    description:
      'Histórico reconstruido o completado mediante registros documentales o estadísticos.',
    descriptionEn:
      'Historical record reconstructed or completed using documentary or statistical methods.',
  },
  {
    value: 'ESTIMATED',
    label: 'Serie estimada',
    labelEn: 'Estimated series',
    description:
      'Valores estimados indirectamente mediante balances hídricos o relaciones empíricas.',
    descriptionEn:
      'Values estimated indirectly through water balances or empirical relationships.',
  },
  {
    value: 'SYNTHETIC_DEMO',
    label: 'Serie sintética / demostración',
    labelEn: 'Synthetic / demo series',
    description: 'Conjunto sintético de ejemplo o verificación funcional.',
    descriptionEn: 'Synthetic benchmark dataset for demonstration or functional testing.',
  },
];

export interface AssetTileOption {
  value: PrimaryResourceType;
  label: string;
  labelEn: string;
  description: string;
  descriptionEn: string;
  suggestedUnit: string;
  unitOptions: string[];
}

export const ASSET_TYPE_OPTIONS: ReadonlyArray<AssetTileOption> = [
  {
    value: 'river',
    label: 'Río',
    labelEn: 'River',
    description: 'Caudal o escorrentía mensual en estación de aforo o tramo fluvial.',
    descriptionEn: 'Monthly river discharge or streamflow at a gauging station or reach.',
    suggestedUnit: 'm3/s',
    unitOptions: ['m3/s', 'l/s', 'hm3/month'],
  },
  {
    value: 'reservoir',
    label: 'Embalse',
    labelEn: 'Reservoir',
    description: 'Volumen embalsado o reservas superficiales mensuales.',
    descriptionEn: 'Monthly reservoir storage volume or surface water reserves.',
    suggestedUnit: 'hm3',
    unitOptions: ['hm3', 'hm3/month', 'Mm3', 'm3'],
  },
  {
    value: 'aquifer',
    label: 'Acuífero',
    labelEn: 'Aquifer',
    description: 'Nivel piezométrico o cota de agua subterránea (m, m NGF).',
    descriptionEn: 'Monthly groundwater piezometric level or hydraulic head (m, m NGF).',
    suggestedUnit: 'm',
    unitOptions: ['m', 'm NGF', 'm s.n.m.', 'cm'],
  },
];

export interface FirstUnsupportedHorizon {
  month: number;
  reason: string;
}

export interface SummaryConfiguration {
  max_horizon?: number;
  test_months?: number;
  validation_months?: number;
  min_prevalidation_months?: number;
  min_ridge_training_pairs?: number;
  min_validation_pairs?: number;
  min_evaluation_pairs?: number;
  min_disjoint_windows?: number;
  kge_threshold?: number;
  ridge_alpha?: number;
  min_ridge_validation_gain_fraction?: number;
  [key: string]: unknown;
}

export interface ForecastSummary {
  horizon_selection?: string; // e.g. "AUTOMATIC_KGE_CONTIGUOUS"
  analysis_ceiling_months?: number;
  kge_threshold?: number;
  max_contiguous_supported_horizon_months: number;
  first_unsupported_horizon: FirstUnsupportedHorizon | null;
  search_ceiling_reached_with_full_support?: boolean;
  n_supported_prediction_months?: number;
  n_planning_guidance_months?: number;
  issue_date: string;
  unit: string;
  n_calendar_months: number;
  n_valid_observations?: number;
  latest_observed_month?: string;
  series_id?: string;
  asset_type?: string;
  selected_method?: string;
  capacity?: number | null;
  configuration?: SummaryConfiguration;
  [key: string]: unknown;
}

export interface ForecastPoint {
  horizon_months: number;
  target_date: string;
  predicted_value: number;
  selected_model: string;
  forecast_phase: ForecastPhase;
  is_supported_prediction: boolean;
  is_planning_guidance: boolean;
  support_reason: string | null;
  reliability_label: string;
  [key: string]: unknown;
}

export interface HorizonMetricRow {
  horizon_months: number;
  kge_validation: number | null;
  kge: number | null;
  quality_supported: boolean;
  support_reason: string | null;
  within_contiguous_supported_horizon: boolean;
  n_validation_pairs: number | null;
  n_test_pairs: number | null;
  n_disjoint_origin_windows_proxy: number | null;
  selected_model: string | null;
  rmse: number | null;
  nse: number | null;
  rmse_persistence: number | null;
  rmse_seasonal: number | null;
  rmse_skill_vs_persistence: number | null;
  rmse_skill_vs_seasonal: number | null;
  reliability_label: string | null;
  [key: string]: unknown;
}

export interface ForecastApiResponse {
  summary: ForecastSummary;
  forecast: ForecastPoint[];
  supported_forecast: ForecastPoint[];
  planning_guidance: ForecastPoint[];
  metrics: HorizonMetricRow[];
  zip_sha256?: string;
  interpretation?: string | Record<string, unknown>;
  [key: string]: unknown;
}

export interface SafeProxyConfigStatus {
  api_url_present: boolean;
  api_key_present: boolean;
  base_url_valid: boolean;
  points_to_frontend: boolean;
}

export interface HealthApiResponse {
  status: 'ok' | 'waking' | 'degraded' | 'unreachable' | 'unconfigured' | 'format_error';
  ok: boolean;
  upstream_status?: number;
  content_type?: string | null;
  redirect_detected?: boolean;
  redirect_status?: number | null;
  redirect_location?: string | null;
  config_status?: SafeProxyConfigStatus;
  upstream_health_status?: string;
  api_version?: string;
  engine_version?: string;
  version?: string;
  version_mismatch?: boolean;
  expected_api_version?: string;
  error_code?: string;
  request_id?: string;
  cold_start_possible?: boolean;
  detail?: string;
  upstream?: unknown;
}

export interface InfoApiResponse {
  api_version?: string;
  engine_version?: string;
  horizon_selection?: string;
  analysis_ceiling_months?: number;
  kge_threshold?: number;
  [key: string]: unknown;
}

export interface ApiRequestError {
  status: number;
  message: string;
  coldStartPossible: boolean;
  errorCode?: string;
  requestId?: string;
  apiVersion?: string;
  upstreamStatus?: number;
  upstreamHostname?: string;
  contentType?: string;
  redirectDetected?: boolean;
  redirectStatus?: number;
  redirectLocation?: string;
  htmlSource?: string;
  htmlSourceDetail?: string;
  durationMs?: number;
  backendStarted?: boolean;
  backendCompleted?: boolean;
  configStatus?: SafeProxyConfigStatus;
  detailsList?: string[];
  invalidFields?: string[];
}

export type ForecastValidationResult =
  | { valid: true; data: ForecastApiResponse }
  | {
      valid: false;
      errorCode: 'API_VERSION_MISMATCH' | 'INVALID_RESPONSE_SHAPE';
      message: string;
      invalidFields: string[];
    };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNullableFiniteNumber(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  return typeof value === 'number' && Number.isFinite(value);
}

export function validateForecastV11Response(payload: unknown): ForecastValidationResult {
  if (!isPlainObject(payload)) {
    return {
      valid: false,
      errorCode: 'INVALID_RESPONSE_SHAPE',
      message: 'La respuesta del motor no es un objeto JSON válido.',
      invalidFields: ['root'],
    };
  }

  const invalidFields: string[] = [];

  // Detect deprecated v1.0.x contract markers explicitly
  if ('recommended_forecast' in payload) {
    invalidFields.push('recommended_forecast (contrato obsoleto v1)');
  }
  if (Array.isArray(payload.forecast)) {
    const hasDeprecatedPointField = payload.forecast.some(
      (item) => isPlainObject(item) && 'is_recommended' in item,
    );
    if (hasDeprecatedPointField) {
      invalidFields.push('forecast[].is_recommended (contrato obsoleto v1)');
    }
  }
  if (invalidFields.length > 0) {
    return {
      valid: false,
      errorCode: 'API_VERSION_MISMATCH',
      message:
        'El servicio remoto devolvió campos del contrato anterior en lugar de BasinCast API v1.1.0.',
      invalidFields,
    };
  }

  // Validate summary
  if (!isPlainObject(payload.summary)) {
    invalidFields.push('summary');
  } else {
    const summary = payload.summary;
    if (summary.horizon_selection !== 'AUTOMATIC_KGE_CONTIGUOUS') {
      invalidFields.push(
        `summary.horizon_selection=${String(summary.horizon_selection ?? 'undefined')}`,
      );
    }
    const maxHorizon = summary.max_contiguous_supported_horizon_months;
    if (
      typeof maxHorizon !== 'number' ||
      !Number.isInteger(maxHorizon) ||
      maxHorizon < 0
    ) {
      invalidFields.push('summary.max_contiguous_supported_horizon_months');
    }
    if (typeof summary.issue_date !== 'string' || !summary.issue_date.trim()) {
      invalidFields.push('summary.issue_date');
    }
    if (typeof summary.unit !== 'string') {
      invalidFields.push('summary.unit');
    }
    if (
      summary.first_unsupported_horizon !== null &&
      summary.first_unsupported_horizon !== undefined &&
      !isPlainObject(summary.first_unsupported_horizon)
    ) {
      invalidFields.push('summary.first_unsupported_horizon');
    }
  }

  // Validate required top-level arrays (note: supported_forecast MAY legitimately be empty [])
  const requiredArrays = [
    'forecast',
    'supported_forecast',
    'planning_guidance',
    'metrics',
  ] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(payload[key])) {
      invalidFields.push(key);
    }
  }

  // Validate forecast item shapes when array is present
  if (Array.isArray(payload.forecast)) {
    payload.forecast.forEach((item, idx) => {
      if (!isPlainObject(item)) {
        invalidFields.push(`forecast[${idx}]`);
        return;
      }
      if (
        typeof item.horizon_months !== 'number' ||
        !Number.isInteger(item.horizon_months) ||
        item.horizon_months < 1
      ) {
        invalidFields.push(`forecast[${idx}].horizon_months`);
      }
      if (typeof item.target_date !== 'string') {
        invalidFields.push(`forecast[${idx}].target_date`);
      }
      if (typeof item.predicted_value !== 'number' || !Number.isFinite(item.predicted_value)) {
        invalidFields.push(`forecast[${idx}].predicted_value`);
      }
      if (
        item.forecast_phase !== 'PREDICTION' &&
        item.forecast_phase !== 'PLANNING_GUIDANCE'
      ) {
        invalidFields.push(`forecast[${idx}].forecast_phase`);
      }
    });
  }

  // Validate metrics item shapes (explicitly permitting null values for KGE/skills)
  if (Array.isArray(payload.metrics)) {
    payload.metrics.forEach((row, idx) => {
      if (!isPlainObject(row)) {
        invalidFields.push(`metrics[${idx}]`);
        return;
      }
      if (
        typeof row.horizon_months !== 'number' ||
        !Number.isInteger(row.horizon_months) ||
        row.horizon_months < 1
      ) {
        invalidFields.push(`metrics[${idx}].horizon_months`);
      }
      if (typeof row.quality_supported !== 'boolean') {
        invalidFields.push(`metrics[${idx}].quality_supported`);
      }
      if (!isNullableFiniteNumber(row.kge)) {
        invalidFields.push(`metrics[${idx}].kge`);
      }
      if (!isNullableFiniteNumber(row.kge_validation)) {
        invalidFields.push(`metrics[${idx}].kge_validation`);
      }
      if (!isNullableFiniteNumber(row.rmse)) {
        invalidFields.push(`metrics[${idx}].rmse`);
      }
      if (!isNullableFiniteNumber(row.nse)) {
        invalidFields.push(`metrics[${idx}].nse`);
      }
    });
  }

  if (invalidFields.length > 0) {
    const isVersionMismatch = invalidFields.some((f) =>
      f.startsWith('summary.horizon_selection'),
    );
    return {
      valid: false,
      errorCode: isVersionMismatch ? 'API_VERSION_MISMATCH' : 'INVALID_RESPONSE_SHAPE',
      message: isVersionMismatch
        ? 'La respuesta no declara AUTOMATIC_KGE_CONTIGUOUS esperado en BasinCast API v1.1.0.'
        : 'La respuesta JSON del servicio no cumple el esquema esperado de BasinCast API v1.1.0.',
      invalidFields,
    };
  }

  return {
    valid: true,
    data: payload as ForecastApiResponse,
  };
}

export type AppLocale = 'es' | 'en';

export function getAssetTypeLabel(
  assetType: string | undefined,
  locale: AppLocale = 'es',
): string {
  if (!assetType) return '—';
  const match = ASSET_TYPE_OPTIONS.find((item) => item.value === assetType);
  if (match) {
    return locale === 'en' ? match.labelEn : match.label;
  }
  const legacyLabels: Record<string, { es: string; en: string }> = {
    agricultural_demand: { es: 'Demanda agrícola', en: 'Agricultural demand' },
    urban_demand: { es: 'Suministro urbano', en: 'Urban supply' },
    custom: { es: 'Serie personalizada', en: 'Custom water series' },
  };
  const legacy = legacyLabels[assetType];
  if (legacy) return legacy[locale];
  return assetType;
}

export function formatExactNumber(value: unknown, maxDecimals = 4): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (typeof value !== 'number') {
    return String(value);
  }
  if (!Number.isFinite(value)) {
    return '—';
  }
  if (Number.isInteger(value)) {
    return String(value);
  }
  const fixed = value.toFixed(maxDecimals);
  return fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}

export type SupportReasonCategory =
  | 'SUPPORTED'
  | 'KGE_BELOW_THRESHOLD'
  | 'INSUFFICIENT_EVIDENCE'
  | 'UNDEFINED_METRIC'
  | 'OTHER';

export interface TranslatedSupportReason {
  category: SupportReasonCategory;
  code: string;
  title: string;
  explanation: string;
}

export function translateSupportReason(
  reason: string | null | undefined,
  kgeThreshold = 0.6,
  locale: AppLocale = 'es',
): TranslatedSupportReason {
  const code = (reason ?? '').trim();
  const isEn = locale === 'en';
  if (!code) {
    return {
      category: 'OTHER',
      code: '—',
      title: isEn ? 'Unspecified reason' : 'Motivo no especificado',
      explanation: isEn
        ? 'The engine did not return a specific reason code for this horizon.'
        : 'El motor no devolvió un código de motivo específico para este horizonte.',
    };
  }

  const upper = code.toUpperCase();
  const thresholdStr = formatExactNumber(kgeThreshold, 2);

  if (upper.endsWith('_KGE_BELOW_THRESHOLD') || upper.includes('KGE_BELOW_THRESHOLD')) {
    const scope = isEn
      ? upper.startsWith('TEST')
        ? 'in test evaluation'
        : upper.startsWith('VALIDATION')
        ? 'in validation'
        : 'in validation or test'
      : upper.startsWith('TEST')
      ? 'en evaluación de prueba (test)'
      : upper.startsWith('VALIDATION')
      ? 'en validación'
      : 'en validación o prueba';
    return {
      category: 'KGE_BELOW_THRESHOLD',
      code,
      title: isEn ? 'Measured KGE below threshold' : 'KGE medido por debajo del umbral',
      explanation: isEn
        ? `Measured KGE ${scope} fell below the required minimum threshold (${thresholdStr}). Historical performance was evaluated, but does not reach the fidelity needed for operational forecast support.`
        : `El índice KGE ${scope} resultó inferior al umbral mínimo exigido (${thresholdStr}). Existe medición histórica, pero no alcanza la fidelidad necesaria para respaldar predicción operativa.`,
    };
  }

  if (upper.startsWith('INSUFFICIENT_')) {
    return {
      category: 'INSUFFICIENT_EVIDENCE',
      code,
      title: isEn ? 'Insufficient historical evidence' : 'Evidencia muestral insuficiente',
      explanation: isEn
        ? 'There are not enough historical validation/test pairs or disjoint origin windows to evaluate this horizon reliably.'
        : 'No hay suficientes pares históricos de validación o prueba (o ventanas independientes) para evaluar este horizonte de forma fiable.',
    };
  }

  if (upper.startsWith('UNDEFINED_')) {
    return {
      category: 'UNDEFINED_METRIC',
      code,
      title: isEn ? 'KGE metric undefined' : 'Métrica KGE no evaluable / indefinida',
      explanation: isEn
        ? 'KGE could not be computed mathematically for this horizon (for instance, zero variance or constant values in evaluation windows).'
        : 'El KGE no se pudo calcular matemáticamente para este horizonte (por ejemplo, varianza nula o datos constantes en las ventanas de evaluación).',
    };
  }

  if (upper === 'SUPPORTED' || upper === 'QUALITY_SUPPORTED' || upper === 'OK') {
    return {
      category: 'SUPPORTED',
      code,
      title: isEn ? 'Verified empirical support' : 'Respaldo empírico verificado',
      explanation: isEn
        ? `This horizon satisfies the quality threshold KGE ≥ ${thresholdStr} with sufficient sample support inside the continuous sequence.`
        : `El horizonte cumple el umbral de calidad KGE ≥ ${thresholdStr} y dispone de soporte muestral suficiente dentro de la secuencia continua.`,
    };
  }

  return {
    category: 'OTHER',
    code,
    title: isEn ? 'Engine support boundary' : 'Límite de respaldo del motor',
    explanation: isEn
      ? `Code returned by service: ${code}.`
      : `Código devuelto por el servicio: ${code}.`,
  };
}

export function formatModelName(
  model: string | null | undefined,
  locale: AppLocale = 'es',
): string {
  if (!model) return '—';
  const m = model.toLowerCase();
  const isEn = locale === 'en';
  if (m.includes('ridge')) {
    return isEn
      ? `${model} (Direct univariate Ridge regression)`
      : `${model} (Regresión Ridge univariante directa)`;
  }
  if (m.includes('persistence')) {
    return isEn
      ? `${model} (Direct univariate persistence)`
      : `${model} (Persistencia univariante directa)`;
  }
  if (m.includes('seasonal')) {
    return isEn
      ? `${model} (Direct univariate seasonal reference)`
      : `${model} (Referencia estacional univariante directa)`;
  }
  return model;
}

export function getLocalizedHtmlSourceDetail(
  htmlSource: string | undefined,
  fallbackDetail: string | undefined,
  locale: AppLocale = 'es',
): string | undefined {
  const isEn = locale === 'en';
  switch (htmlSource) {
    case 'GOOGLE_AI_STUDIO_AUTH_OR_STARTUP':
      return isEn
        ? 'HTML matches a Google AI Studio / Cloud Run sign-in, authentication, or container startup page.'
        : 'HTML compatible con pantalla de acceso, autenticación o arranque de Google AI Studio / Cloud Run.';
    case 'FRONTEND_SPA_FALLBACK':
      return isEn
        ? 'HTML matches the BasinCast frontend index.html fallback (the request did not reach FastAPI).'
        : 'HTML correspondiente al index.html del frontend SPA de BasinCast (la petición no llegó a FastAPI).';
    case 'HTTP_OR_META_REDIRECT':
      return isEn
        ? 'The HTML response contains an HTTP redirect, meta-refresh, or JavaScript redirect.'
        : 'La respuesta HTML contiene una redirección HTTP, meta-refresh o por script.';
    case 'UPSTREAM_HTML_PAGE':
      return isEn
        ? 'Generic HTML gateway or error page returned by an upstream server or intermediate proxy.'
        : 'Página HTML genérica o de pasarela devuelta por el servidor upstream o proxy intermedio.';
    default:
      return fallbackDetail;
  }
}

export interface ErrorHeaderMetadata {
  requestId?: string | null;
  upstreamVersion?: string | null;
}

export function parseFastApiError(
  status: number,
  body: unknown,
  headers?: ErrorHeaderMetadata,
  locale: AppLocale = 'es',
): ApiRequestError {
  const headerRequestId = headers?.requestId?.trim() || undefined;
  const headerApiVersion = headers?.upstreamVersion?.trim() || undefined;
  const isEn = locale === 'en';

  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const obj = body as Record<string, unknown>;
    const errorCode =
      typeof obj.error_code === 'string' && obj.error_code.trim()
        ? obj.error_code.trim()
        : undefined;
    const requestId =
      (typeof obj.request_id === 'string' && obj.request_id.trim()) ||
      headerRequestId;
    const apiVersion =
      (typeof obj.api_version === 'string' && obj.api_version.trim()) ||
      headerApiVersion;

    const upstreamStatus =
      typeof obj.upstream_status === 'number' ? obj.upstream_status : undefined;
    const upstreamHostname =
      typeof obj.upstream_hostname === 'string' && obj.upstream_hostname.trim()
        ? obj.upstream_hostname.trim()
        : undefined;
    const contentType =
      typeof obj.content_type === 'string' && obj.content_type.trim()
        ? obj.content_type.trim()
        : undefined;
    const redirectDetected =
      typeof obj.redirect_detected === 'boolean' ? obj.redirect_detected : undefined;
    const redirectStatus =
      typeof obj.redirect_status === 'number' ? obj.redirect_status : undefined;
    const redirectLocation =
      typeof obj.redirect_location === 'string' && obj.redirect_location.trim()
        ? obj.redirect_location.trim()
        : undefined;
    const htmlSource =
      typeof obj.html_source === 'string' && obj.html_source.trim()
        ? obj.html_source.trim()
        : undefined;
    const htmlSourceDetail =
      typeof obj.html_source_detail === 'string' && obj.html_source_detail.trim()
        ? obj.html_source_detail.trim()
        : undefined;
    const durationMs =
      typeof obj.duration_ms === 'number' && Number.isFinite(obj.duration_ms)
        ? obj.duration_ms
        : undefined;
    const backendStarted =
      typeof obj.backend_started === 'boolean' ? obj.backend_started : undefined;
    const backendCompleted =
      typeof obj.backend_completed === 'boolean' ? obj.backend_completed : undefined;
    const configStatus = isPlainObject(obj.config_status)
      ? (obj.config_status as unknown as SafeProxyConfigStatus)
      : undefined;

    const normalizedErrorCode =
      status === 429 || errorCode === 'UPSTREAM_RATE_LIMITED'
        ? 'API_BUSY'
        : errorCode;

    const coldStart =
      normalizedErrorCode === 'API_BUSY'
        ? false
        : Boolean(obj.cold_start_possible) ||
          status === 502 ||
          status === 503 ||
          status === 504;

    const sharedDiag = {
      requestId,
      apiVersion,
      upstreamStatus,
      upstreamHostname,
      contentType,
      redirectDetected,
      redirectStatus,
      redirectLocation,
      htmlSource,
      htmlSourceDetail,
      durationMs,
      backendStarted,
      backendCompleted,
      configStatus,
    };

    if (Array.isArray(obj.detail)) {
      const detailsList = obj.detail.map((item) => {
        if (item && typeof item === 'object') {
          const entry = item as Record<string, unknown>;
          const loc = Array.isArray(entry.loc) ? entry.loc.join(' → ') : '';
          const msg = typeof entry.msg === 'string' ? entry.msg : JSON.stringify(entry);
          return loc ? `${loc}: ${msg}` : msg;
        }
        return String(item);
      });
      return {
        status,
        errorCode: normalizedErrorCode || 'FASTAPI_VALIDATION_ERROR',
        ...sharedDiag,
        message: isEn
          ? 'The file or API parameters did not pass service validation (HTTP 422). Inspect the field details below (parameter names remain in API format).'
          : 'El archivo o los parámetros de la API no superaron la validación del servicio (HTTP 422). Revisa el detalle inferior (los nombres de campo conservan el formato de la API).',
        coldStartPossible: false,
        detailsList,
      };
    }

    const rawDetailText =
      typeof obj.detail === 'string' && obj.detail.trim() ? obj.detail.trim() : undefined;

    if (normalizedErrorCode) {
      const localizedByCode: Record<string, string> = {
        API_BUSY: isEn
          ? 'The forecasting engine is already processing another active calculation (HTTP 429). Wait a few seconds before retrying manually.'
          : 'El motor de cálculo ya está procesando otro pronóstico activo (HTTP 429). Espera unos segundos antes de reintentar manualmente.',
        UPSTREAM_REDIRECT_DETECTED: isEn
          ? `An HTTP redirect (${redirectStatus ?? '3xx'}) was intercepted on the API path before receiving BasinCast JSON. Redirects are never followed silently for multipart uploads; verify proxy routing and BASINCAST_API_URL.`
          : `Se interceptó una redirección HTTP (${redirectStatus ?? '3xx'}) en la ruta de la API antes de recibir JSON de BasinCast. Las redirecciones no se siguen automáticamente en envíos multipart; verifica el enrutamiento del proxy y BASINCAST_API_URL.`,
        UPSTREAM_HTML_RESPONSE: isEn
          ? `The server proxy received an HTML page instead of BasinCast JSON (HTTP ${upstreamStatus ?? status}). This is a proxy/gateway or upstream routing issue, not a CSV/XLSX data format error.`
          : `El proxy del servidor recibió una página HTML en lugar de JSON de BasinCast (HTTP ${upstreamStatus ?? status}). Es una incidencia de proxy/enrutamiento o pasarela, no un error de formato de tus datos.`,
        PROXY_ROUTING_OR_HTML_REDIRECT: isEn
          ? `The preview ingress intercepted the request with HTML or an HTTP redirect (HTTP ${status}, e.g. /__cookie_check.html) before reaching the Node.js API proxy (/api/forecast). Open the app in a standalone top-level browser tab or deployed URL and retry; this is not a data format error.`
          : `El acceso de la vista previa interceptó la petición con HTML o una redirección HTTP (HTTP ${status}, p. ej. /__cookie_check.html) antes de llegar al proxy Node.js (/api/forecast). Abre la aplicación en una pestaña independiente del navegador o en la URL desplegada; no es un error en tus datos.`,
        UPSTREAM_NON_JSON_RESPONSE: isEn
          ? `The forecasting service returned an unexpected non-JSON content type (${contentType ?? 'unknown'}, HTTP ${upstreamStatus ?? status}).`
          : `El servicio de pronóstico devolvió un formato distinto a JSON (${contentType ?? 'desconocido'}, HTTP ${upstreamStatus ?? status}).`,
        UPSTREAM_MALFORMED_JSON: isEn
          ? `The service returned malformed JSON (HTTP ${upstreamStatus ?? status}).`
          : `El servicio devolvió un cuerpo JSON malformado (HTTP ${upstreamStatus ?? status}).`,
        UPSTREAM_GATEWAY_TIMEOUT_OR_SLEEPING: isEn
          ? `The calculation service returned HTTP ${upstreamStatus ?? status} (likely waking from inactivity or temporarily overloaded). Wait a few seconds and click Retry manually.`
          : `El servicio de cálculo devolvió HTTP ${upstreamStatus ?? status} (posible arranque en frío tras inactividad o sobrecarga temporal). Espera unos segundos y pulsa Reintentar manualmente.`,
        UPSTREAM_TIMEOUT: isEn
          ? 'The request timed out waiting for the external forecasting engine. If the service was waking from inactivity, wait a moment and retry manually.'
          : 'Se agotó el tiempo de espera comunicando con el motor de pronóstico externo. Si el servicio estaba despertando, espera unos segundos y reintenta manualmente.',
        UPSTREAM_NETWORK_ERROR: isEn
          ? 'Network error while connecting from the Node.js proxy to the external forecasting engine.'
          : 'Error de red al conectar desde el proxy Node.js con el motor de pronóstico externo.',
        PROXY_MISSING_API_URL: isEn
          ? 'Server configuration error: BASINCAST_API_URL is not set on the Node.js server.'
          : 'Error de configuración del servidor: falta la variable BASINCAST_API_URL en el servidor Node.js.',
        PROXY_INVALID_API_URL: isEn
          ? 'Server configuration error: BASINCAST_API_URL is not a valid http:// or https:// URL.'
          : 'Error de configuración del servidor: BASINCAST_API_URL no tiene formato válido http:// o https://.',
        PROXY_MISCONFIGURED_BASE_URL: isEn
          ? 'Server configuration error: BASINCAST_API_URL must be the clean FastAPI base URL without /health, /docs, or /v1/forecast.'
          : 'Error de configuración del servidor: BASINCAST_API_URL debe ser la URL raíz limpia de FastAPI sin /health, /docs ni /v1/forecast.',
        PROXY_POINTS_TO_FRONTEND: isEn
          ? 'Server configuration error: BASINCAST_API_URL points to the frontend web app instead of the external FastAPI service.'
          : 'Error de configuración del servidor: BASINCAST_API_URL apunta a la aplicación web frontend en lugar del servicio externo FastAPI.',
        PROXY_MISSING_API_KEY: isEn
          ? 'Server configuration error: BASINCAST_API_KEY is missing on the Node.js server.'
          : 'Error de configuración del servidor: falta la variable BASINCAST_API_KEY en el servidor Node.js.',
        UPLOAD_TOO_LARGE: isEn
          ? 'The uploaded file exceeds the 5 MiB limit (HTTP 413).'
          : 'El archivo enviado supera el límite máximo permitido de 5 MiB (HTTP 413).',
        UNSUPPORTED_FILE_EXTENSION: isEn
          ? 'Unsupported file extension. Only .csv and .xlsx files are accepted.'
          : 'Extensión de archivo no admitida. Solo se aceptan archivos .csv y .xlsx.',
        MISSING_FILE: isEn
          ? 'Attach a non-empty .csv or .xlsx file before running the forecast.'
          : 'Adjunta un archivo .csv o .xlsx no vacío antes de iniciar el cálculo.',
        API_ROUTE_NOT_FOUND: isEn
          ? 'The requested /api/* proxy route was not found (HTTP 404).'
          : 'No se encontró la ruta del proxy /api/* solicitada (HTTP 404).',
        API_METHOD_NOT_ALLOWED: isEn
          ? 'Unsupported HTTP method for this /api/* proxy route (HTTP 405).'
          : 'Método HTTP no permitido en esta ruta del proxy /api/* (HTTP 405).',
      };

      const mappedMessage = localizedByCode[normalizedErrorCode];
      if (mappedMessage) {
        return {
          status,
          errorCode: normalizedErrorCode,
          ...sharedDiag,
          htmlSourceDetail: getLocalizedHtmlSourceDetail(htmlSource, htmlSourceDetail, locale),
          message: mappedMessage,
          coldStartPossible: coldStart,
        };
      }
    }

    if (rawDetailText) {
      const lowerDetail = rawDetailText.toLowerCase();
      const looksLikeInsufficientHistory =
        status === 422 &&
        (lowerDetail.includes('12') ||
          lowerDetail.includes('insufficient') ||
          lowerDetail.includes('too short') ||
          lowerDetail.includes('minimum') ||
          lowerDetail.includes('observations'));

      const message =
        status === 401 || status === 403
          ? isEn
            ? `Authentication rejected by the forecasting engine (HTTP ${status}: ${rawDetailText}). Check BASINCAST_API_KEY on the server.`
            : `Autenticación rechazada por el motor de pronóstico (HTTP ${status}: ${rawDetailText}). Verifica BASINCAST_API_KEY en el servidor.`
          : looksLikeInsufficientHistory
          ? isEn
            ? `Insufficient historical data (HTTP 422): ${rawDetailText}. At least 12 calendar months are required to run the model and 60+ months for chronological validation.`
            : `Datos históricos insuficientes (HTTP 422): ${rawDetailText}. Se requieren al menos 12 meses calendario para ejecutar el modelo y 60 o más para validación cronológica.`
          : rawDetailText;

      return {
        status,
        errorCode: normalizedErrorCode || (status === 422 ? 'FASTAPI_VALIDATION_ERROR' : undefined),
        ...sharedDiag,
        htmlSourceDetail: getLocalizedHtmlSourceDetail(htmlSource, htmlSourceDetail, locale),
        message,
        coldStartPossible: coldStart,
      };
    }

    if (typeof obj.message === 'string' && obj.message.trim()) {
      return {
        status,
        errorCode: normalizedErrorCode,
        ...sharedDiag,
        htmlSourceDetail: getLocalizedHtmlSourceDetail(htmlSource, htmlSourceDetail, locale),
        message: obj.message.trim(),
        coldStartPossible: coldStart,
      };
    }

    if (normalizedErrorCode) {
      return {
        status,
        errorCode: normalizedErrorCode,
        ...sharedDiag,
        htmlSourceDetail: getLocalizedHtmlSourceDetail(htmlSource, htmlSourceDetail, locale),
        message: isEn
          ? `Service error (${normalizedErrorCode}, HTTP ${status}).`
          : `Error del servicio (${normalizedErrorCode}, HTTP ${status}).`,
        coldStartPossible: coldStart,
      };
    }
  }

  if (status === 401 || status === 403) {
    return {
      status,
      errorCode: 'UPSTREAM_UNAUTHORIZED',
      requestId: headerRequestId,
      apiVersion: headerApiVersion,
      message: isEn
        ? `Authentication rejected by the forecasting engine (HTTP ${status}). Check BASINCAST_API_KEY on the server.`
        : `Autenticación rechazada por el motor de pronóstico (HTTP ${status}). Verifica BASINCAST_API_KEY en el servidor.`,
      coldStartPossible: false,
    };
  }
  if (status === 413) {
    return {
      status,
      errorCode: 'UPLOAD_TOO_LARGE',
      requestId: headerRequestId,
      apiVersion: headerApiVersion,
      message: isEn
        ? 'The uploaded file exceeds the 5 MiB limit (HTTP 413).'
        : 'El archivo supera el tamaño máximo permitido de 5 MiB (HTTP 413).',
      coldStartPossible: false,
    };
  }
  if (status === 415) {
    return {
      status,
      errorCode: 'UNSUPPORTED_MEDIA_TYPE',
      requestId: headerRequestId,
      apiVersion: headerApiVersion,
      message: isEn
        ? 'Unsupported file type (HTTP 415). Upload a valid CSV or XLSX file.'
        : 'Tipo de archivo no admitido por el servicio (HTTP 415). Envía un CSV o XLSX válido.',
      coldStartPossible: false,
    };
  }
  if (status === 429) {
    return {
      status,
      errorCode: 'API_BUSY',
      requestId: headerRequestId,
      apiVersion: headerApiVersion,
      message: isEn
        ? 'The forecasting engine is already processing another request (HTTP 429). Wait a few seconds before retrying manually.'
        : 'El motor de cálculo ya está procesando otra petición (HTTP 429). Espera unos segundos antes de volver a intentarlo manualmente.',
      coldStartPossible: false,
    };
  }
  if (status === 502 || status === 503 || status === 504) {
    return {
      status,
      errorCode: 'UPSTREAM_UNAVAILABLE',
      requestId: headerRequestId,
      apiVersion: headerApiVersion,
      message: isEn
        ? `The calculation service is waking from inactivity or temporarily unavailable (HTTP ${status}). Wait a few seconds and retry manually.`
        : `El servicio de cálculo está despertando tras inactividad o no está disponible (HTTP ${status}). Espera unos segundos y pulsa Reintentar manualmente.`,
      coldStartPossible: true,
    };
  }

  return {
    status,
    errorCode: 'UPSTREAM_HTTP_ERROR',
    requestId: headerRequestId,
    apiVersion: headerApiVersion,
    message: isEn
      ? `The service returned HTTP error ${status}.`
      : `El servicio devolvió un error HTTP ${status}.`,
    coldStartPossible: false,
  };
}


