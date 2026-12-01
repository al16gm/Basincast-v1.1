import {
  ALLOWED_DATA_STATUSES,
  type AppLocale,
  type AssetType,
  type DataStatus,
} from '../types/forecast';
import type { LocalAggregationMode, NormalizationSummary } from './normalization';

export interface BuildForecastFormDataInput {
  normalizationSummary: NormalizationSummary;
  assetType: AssetType;
  unit: string;
  seriesId: string;
  dataStatus: DataStatus | '';
  sourceDescription: string;
  aggregation: LocalAggregationMode | null;
  capacity: string;
}

export type BuildForecastFormDataResult =
  | { ok: true; formData: FormData; cleanSeriesId: string; cleanUnit: string }
  | {
      ok: false;
      errorCode:
        | 'PENDING_NORMALIZATION'
        | 'MISSING_UNIT'
        | 'INVALID_UNIT'
        | 'INSUFFICIENT_HISTORICAL_DATA';
    };

// The public GitHub Pages build calls the existing FastAPI service directly.
// This URL is public configuration, NOT a secret. Never expose an API key here.
const PUBLIC_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const apiEndpoint = (directPath: string, proxyPath: string): string =>
  PUBLIC_API_BASE_URL ? `${PUBLIC_API_BASE_URL}${directPath}` : proxyPath;

export const FORECAST_ENDPOINT = apiEndpoint('/v1/forecast', '/api/forecast');
export const FORECAST_DOWNLOAD_ENDPOINT = apiEndpoint('/v1/forecast.zip', '/api/forecast/download');
export const HEALTH_ENDPOINT = apiEndpoint('/health', '/api/health');
export const INFO_ENDPOINT = apiEndpoint('/v1/info', '/api/info');

export const FORMAT_TEMPLATE_CSV = [
  'date,value',
  '2020-01-01,12.3',
  '2020-02-01,14.8',
  '2020-03-01,13.2',
  '2020-04-01,15.1',
].join('\n');

/**
 * Builds a language-independent multipart/form-data payload for FastAPI v1.1.0.
 * UI locale must NEVER alter any API field name, enum value, column name, or CSV bytes.
 */
export function buildForecastFormData(
  input: BuildForecastFormDataInput,
): BuildForecastFormDataResult {
  const { normalizationSummary, assetType } = input;

  if (!normalizationSummary || !normalizationSummary.canProceedToForecast) {
    return { ok: false, errorCode: 'PENDING_NORMALIZATION' };
  }

  const cleanUnit = input.unit.trim();
  if (!cleanUnit) {
    return { ok: false, errorCode: 'MISSING_UNIT' };
  }
  if (cleanUnit.length > 64 || /[\r\n\0]/.test(cleanUnit)) {
    return { ok: false, errorCode: 'INVALID_UNIT' };
  }

  if (normalizationSummary.totalCalendarMonths < 12) {
    return { ok: false, errorCode: 'INSUFFICIENT_HISTORICAL_DATA' };
  }

  const cleanSeriesId =
    input.seriesId.trim().replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 101) || 'Site_001';

  const canonicalBlob = new Blob([normalizationSummary.canonicalCsv], {
    type: 'text/csv;charset=utf-8',
  });
  const canonicalFile = new File([canonicalBlob], `${cleanSeriesId}_normalized.csv`, {
    type: 'text/csv',
  });

  const fd = new FormData();
  fd.append('file', canonicalFile);
  fd.append('series_id', cleanSeriesId);
  fd.append('asset_type', assetType);
  fd.append('unit', cleanUnit);
  fd.append('date_column', 'date');
  fd.append('value_column', 'value');
  fd.append('decimal_comma', 'false');

  if (input.dataStatus && ALLOWED_DATA_STATUSES.includes(input.dataStatus)) {
    fd.append('data_status', input.dataStatus);
  }

  const cleanSourceDesc = input.sourceDescription.trim();
  if (
    cleanSourceDesc &&
    cleanSourceDesc.toLowerCase() !== 'undefined' &&
    cleanSourceDesc.toLowerCase() !== 'null'
  ) {
    fd.append('source_description', cleanSourceDesc);
  }

  if (
    input.aggregation === 'mean' ||
    input.aggregation === 'sum' ||
    input.aggregation === 'last'
  ) {
    fd.append('aggregation', input.aggregation);
  }

  if (assetType === 'reservoir' && input.capacity.trim()) {
    const capNum = Number(input.capacity.trim().replace(',', '.'));
    if (Number.isFinite(capNum) && capNum > 0) {
      fd.append('capacity', String(capNum));
    }
  }

  return { ok: true, formData: fd, cleanSeriesId, cleanUnit };
}

export function getFormDataBuildErrorMessage(
  errorCode: Extract<BuildForecastFormDataResult, { ok: false }>['errorCode'],
  locale: AppLocale,
): string {
  const isEn = locale === 'en';
  switch (errorCode) {
    case 'PENDING_NORMALIZATION':
      return isEn
        ? 'The normalized series still has unresolved confirmations in Step 2.'
        : 'La serie normalizada aún tiene confirmaciones pendientes en el paso 2.';
    case 'MISSING_UNIT':
      return isEn
        ? 'Please enter the physical unit of the series before running the forecast.'
        : 'Debes indicar la unidad física de la serie antes de calcular el pronóstico.';
    case 'INVALID_UNIT':
      return isEn
        ? 'Invalid physical unit (must be 1 to 64 characters without line breaks, e.g. m3/s, hm3, or m NGF).'
        : 'La unidad física no es válida (debe tener entre 1 y 64 caracteres sin saltos de línea, p. ej. m3/s, hm3 o m NGF).';
    case 'INSUFFICIENT_HISTORICAL_DATA':
      return isEn
        ? 'Insufficient historical data: at least 12 calendar months are required to run the model (and 60+ for chronological validation).'
        : 'Datos históricos insuficientes: se necesitan al menos 12 meses calendario para ejecutar el modelo (y al menos 60 para validación cronológica).';
  }
}
