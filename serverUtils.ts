export interface SafeConfigStatus {
  api_url_present: boolean;
  api_key_present: boolean;
  base_url_valid: boolean;
  points_to_frontend: boolean;
}

export type UpstreamConfigValidationResult =
  | {
      ok: true;
      apiUrl: string;
      apiKey: string;
      configStatus: SafeConfigStatus;
    }
  | {
      ok: false;
      errorCode:
        | 'PROXY_MISSING_API_URL'
        | 'PROXY_INVALID_API_URL'
        | 'PROXY_MISCONFIGURED_BASE_URL'
        | 'PROXY_POINTS_TO_FRONTEND'
        | 'PROXY_MISSING_API_KEY';
      detail: string;
      configStatus: SafeConfigStatus;
    };

export interface BaseUrlValidationOptions {
  rawUrl?: string;
  apiKey?: string;
  requireKey: boolean;
  appUrl?: string;
  requestHost?: string;
  forwardedHost?: string;
}

const DISALLOWED_PATH_ENDINGS = [
  '/health',
  '/docs',
  '/docs/oauth2-redirect',
  '/redoc',
  '/openapi.json',
  '/v1',
  '/v1/info',
  '/v1/forecast',
  '/v1/forecast.zip',
  '/api',
  '/api/health',
  '/api/info',
  '/api/diagnostic',
  '/api/forecast',
  '/api/forecast/download',
] as const;

const DISALLOWED_PATH_SEGMENTS = ['/docs/', '/v1/forecast', '/api/forecast'] as const;

function extractHost(candidate: string | undefined): string | null {
  if (!candidate) return null;
  const first = candidate.split(',')[0]?.trim();
  if (!first) return null;
  if (/^https?:\/\//i.test(first)) {
    try {
      return new URL(first).host.toLowerCase();
    } catch {
      return null;
    }
  }
  return first.toLowerCase();
}

export function normalizeAndValidateBaseUrl(
  options: BaseUrlValidationOptions,
): UpstreamConfigValidationResult {
  const rawUrl = (options.rawUrl ?? '').trim();
  const apiKey = (options.apiKey ?? '').trim();
  const apiUrlPresent = Boolean(rawUrl);
  const apiKeyPresent = Boolean(apiKey);

  if (!rawUrl) {
    return {
      ok: false,
      errorCode: 'PROXY_MISSING_API_URL',
      detail: 'La variable de entorno BASINCAST_API_URL no está configurada en el servidor.',
      configStatus: {
        api_url_present: false,
        api_key_present: apiKeyPresent,
        base_url_valid: false,
        points_to_frontend: false,
      },
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      ok: false,
      errorCode: 'PROXY_INVALID_API_URL',
      detail: 'La variable de entorno BASINCAST_API_URL no tiene formato de URL válido.',
      configStatus: {
        api_url_present: true,
        api_key_present: apiKeyPresent,
        base_url_valid: false,
        points_to_frontend: false,
      },
    };
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return {
      ok: false,
      errorCode: 'PROXY_INVALID_API_URL',
      detail: 'BASINCAST_API_URL debe utilizar protocolo http:// o https://.',
      configStatus: {
        api_url_present: true,
        api_key_present: apiKeyPresent,
        base_url_valid: false,
        points_to_frontend: false,
      },
    };
  }

  if (parsedUrl.search || parsedUrl.hash) {
    return {
      ok: false,
      errorCode: 'PROXY_MISCONFIGURED_BASE_URL',
      detail:
        'BASINCAST_API_URL debe ser una URL base limpia sin parámetros de consulta ni fragmentos.',
      configStatus: {
        api_url_present: true,
        api_key_present: apiKeyPresent,
        base_url_valid: false,
        points_to_frontend: false,
      },
    };
  }

  const normalizedPath = parsedUrl.pathname.replace(/\/+$/, '');
  const lowerPath = normalizedPath.toLowerCase();

  const endsWithBadPath = DISALLOWED_PATH_ENDINGS.some((suffix) =>
    lowerPath.endsWith(suffix),
  );
  const containsBadSegment = DISALLOWED_PATH_SEGMENTS.some((seg) =>
    lowerPath.includes(seg),
  );

  if (endsWithBadPath || containsBadSegment) {
    return {
      ok: false,
      errorCode: 'PROXY_MISCONFIGURED_BASE_URL',
      detail:
        'BASINCAST_API_URL debe apuntar únicamente a la URL raíz del servicio FastAPI (sin /health, /docs, /v1/info ni /v1/forecast).',
      configStatus: {
        api_url_present: true,
        api_key_present: apiKeyPresent,
        base_url_valid: false,
        points_to_frontend: false,
      },
    };
  }

  const targetHost = parsedUrl.host.toLowerCase();
  const knownFrontendHosts = new Set<string>([
    'localhost:3000',
    '127.0.0.1:3000',
    '0.0.0.0:3000',
  ]);
  const appHost = extractHost(options.appUrl);
  const reqHost = extractHost(options.requestHost);
  const fwdHost = extractHost(options.forwardedHost);
  if (appHost) knownFrontendHosts.add(appHost);
  if (reqHost) knownFrontendHosts.add(reqHost);
  if (fwdHost) knownFrontendHosts.add(fwdHost);

  const isAiStudioFrontendHost =
    /^ais-(dev|pre)-[^.]+\.[^/]+$/i.test(parsedUrl.hostname) &&
    knownFrontendHosts.has(targetHost);

  if (knownFrontendHosts.has(targetHost) || isAiStudioFrontendHost) {
    return {
      ok: false,
      errorCode: 'PROXY_POINTS_TO_FRONTEND',
      detail:
        'BASINCAST_API_URL apunta al servidor frontend de la aplicación en lugar del servicio Python FastAPI.',
      configStatus: {
        api_url_present: true,
        api_key_present: apiKeyPresent,
        base_url_valid: false,
        points_to_frontend: true,
      },
    };
  }

  const apiUrl = `${parsedUrl.origin}${normalizedPath}`;

  if (options.requireKey && !apiKey) {
    return {
      ok: false,
      errorCode: 'PROXY_MISSING_API_KEY',
      detail: 'La variable de entorno BASINCAST_API_KEY no está configurada en el servidor.',
      configStatus: {
        api_url_present: true,
        api_key_present: false,
        base_url_valid: true,
        points_to_frontend: false,
      },
    };
  }

  return {
    ok: true,
    apiUrl,
    apiKey,
    configStatus: {
      api_url_present: true,
      api_key_present: apiKeyPresent,
      base_url_valid: true,
      points_to_frontend: false,
    },
  };
}

export interface RedirectInspection {
  redirectDetected: boolean;
  redirectStatus: number | null;
  safeLocation: string | null;
}

export function sanitizeRedirectLocation(rawLocation: string | null): string | null {
  if (!rawLocation) return null;
  const trimmed = rawLocation.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed, 'http://relative.invalid');
    if (u.origin === 'http://relative.invalid') {
      return u.pathname;
    }
    return `${u.origin}${u.pathname}`;
  } catch {
    return trimmed.split('?')[0]?.split('#')[0] ?? null;
  }
}

export function inspectUpstreamRedirect(upstream: {
  status: number;
  type?: string;
  headers: { get(name: string): string | null };
}): RedirectInspection {
  const isRedirectStatus = upstream.status >= 300 && upstream.status < 400;
  const isOpaqueRedirect = upstream.type === 'opaqueredirect';
  if (!isRedirectStatus && !isOpaqueRedirect) {
    return {
      redirectDetected: false,
      redirectStatus: null,
      safeLocation: null,
    };
  }
  return {
    redirectDetected: true,
    redirectStatus: upstream.status || 302,
    safeLocation: sanitizeRedirectLocation(upstream.headers.get('location')),
  };
}

export function extractSafeHostname(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).hostname.toLowerCase() || null;
  } catch {
    return null;
  }
}

export type HtmlSourceType =
  | 'GOOGLE_AI_STUDIO_AUTH_OR_STARTUP'
  | 'FRONTEND_SPA_FALLBACK'
  | 'HTTP_OR_META_REDIRECT'
  | 'UPSTREAM_HTML_PAGE';

export interface HtmlClassificationResult {
  htmlSource: HtmlSourceType;
  htmlSourceDetail: string;
}

export function classifyHtmlResponse(
  rawBody: string,
  redirectInfo?: RedirectInspection,
): HtmlClassificationResult {
  const lower = (rawBody || '').toLowerCase();

  if (redirectInfo?.redirectDetected) {
    return {
      htmlSource: 'HTTP_OR_META_REDIRECT',
      htmlSourceDetail: `Redirección HTTP ${redirectInfo.redirectStatus ?? 302}${
        redirectInfo.safeLocation ? ` hacia ${redirectInfo.safeLocation}` : ''
      }.`,
    };
  }

  if (
    /<meta[^>]+http-equiv\s*=\s*["']?refresh["']?/i.test(rawBody) ||
    /window\.location\.(replace|assign|href)\s*=/i.test(rawBody)
  ) {
    return {
      htmlSource: 'HTTP_OR_META_REDIRECT',
      htmlSourceDetail: 'La respuesta HTML contiene una redirección meta-refresh o por script.',
    };
  }

  if (
    lower.includes('__cookie_check.html') ||
    lower.includes('_aistudio-iframe.js') ||
    lower.includes('<title>cookie check</title>') ||
    lower.includes('accounts.google.com') ||
    lower.includes('aistudio.google.com') ||
    lower.includes('servicelogin') ||
    lower.includes('google accounts') ||
    lower.includes('cloud run') ||
    lower.includes('ais-dev-') ||
    lower.includes('ais-pre-') ||
    (lower.includes('starting') && lower.includes('container'))
  ) {
    return {
      htmlSource: 'GOOGLE_AI_STUDIO_AUTH_OR_STARTUP',
      htmlSourceDetail:
        'HTML compatible con pantalla de acceso, cookie-check (/__cookie_check.html), autenticación o arranque de Google AI Studio / Cloud Run.',
    };
  }

  if (
    lower.includes('<div id="root"') ||
    lower.includes("<div id='root'") ||
    lower.includes('/src/main.tsx') ||
    lower.includes('@vite/client') ||
    (lower.includes('<title>basincast') && lower.includes('/assets/index-'))
  ) {
    return {
      htmlSource: 'FRONTEND_SPA_FALLBACK',
      htmlSourceDetail:
        'HTML correspondiente al index.html del frontend SPA de BasinCast (la petición no llegó a FastAPI).',
    };
  }

  return {
    htmlSource: 'UPSTREAM_HTML_PAGE',
    htmlSourceDetail:
      'Página HTML genérica o de pasarela devuelta por el servidor upstream o proxy intermedio.',
  };
}

export const ALLOWED_ASSET_TYPES = new Set([
  'river',
  'aquifer',
  'reservoir',
  'agricultural_demand',
  'urban_demand',
  'custom',
]);

export const ALLOWED_AGGREGATIONS = new Set(['mean', 'sum', 'last']);

export const ALLOWED_DATA_STATUSES = new Set([
  'OBSERVED_REPORTED',
  'USER_PROVIDED_UNVERIFIED',
  'RECONSTRUCTED',
  'ESTIMATED',
  'SYNTHETIC_DEMO',
]);

export interface ValidatedProxyParams {
  series_id: string;
  asset_type: string;
  unit: string;
  date_column?: string;
  value_column?: string;
  data_status?: string;
  source_description?: string;
  aggregation?: string;
  decimal_comma?: string;
  capacity?: string;
}

export function cleanOptionalFormString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === 'undefined' || lower === 'null') return undefined;
  return trimmed;
}

export function validateProxyFormFields(
  body: Record<string, unknown>,
): { ok: true; data: ValidatedProxyParams } | { ok: false; message: string } {
  const seriesId = cleanOptionalFormString(body.series_id) ?? 'Site_001';
  if (!/^[A-Za-z0-9_.-]{1,101}$/.test(seriesId)) {
    return {
      ok: false,
      message:
        'El identificador de serie solo admite letras, números, puntos, guiones o guiones bajos (máx. 101 caracteres).',
    };
  }

  const assetType = cleanOptionalFormString(body.asset_type) ?? '';
  if (!ALLOWED_ASSET_TYPES.has(assetType)) {
    return {
      ok: false,
      message:
        'El tipo de activo (asset_type) debe ser uno de los valores exactos: river, aquifer, reservoir, agricultural_demand, urban_demand o custom.',
    };
  }

  const unit = cleanOptionalFormString(body.unit) ?? '';
  if (!unit || unit.length > 64 || /[\r\n\0]/.test(unit)) {
    return {
      ok: false,
      message:
        'La unidad física (unit) es obligatoria y debe tener entre 1 y 64 caracteres válidos.',
    };
  }

  const result: ValidatedProxyParams = {
    series_id: seriesId,
    asset_type: assetType,
    unit,
  };

  const dateCol = cleanOptionalFormString(body.date_column);
  if (dateCol) {
    if (dateCol.length > 128 || /[\r\n\0]/.test(dateCol)) {
      return { ok: false, message: 'El nombre de la columna de fecha no es válido.' };
    }
    result.date_column = dateCol;
  }

  const valueCol = cleanOptionalFormString(body.value_column);
  if (valueCol) {
    if (valueCol.length > 128 || /[\r\n\0]/.test(valueCol)) {
      return { ok: false, message: 'El nombre de la columna de valor no es válido.' };
    }
    result.value_column = valueCol;
  }

  const dataStatus = cleanOptionalFormString(body.data_status);
  if (dataStatus) {
    if (!ALLOWED_DATA_STATUSES.has(dataStatus)) {
      return {
        ok: false,
        message:
          'El campo data_status debe ser uno de los valores exactos admitidos por la API: OBSERVED_REPORTED, USER_PROVIDED_UNVERIFIED, RECONSTRUCTED, ESTIMATED o SYNTHETIC_DEMO.',
      };
    }
    result.data_status = dataStatus;
  }

  const sourceDesc = cleanOptionalFormString(body.source_description);
  if (sourceDesc) {
    if (sourceDesc.length > 256 || /[\r\n\0]/.test(sourceDesc)) {
      return { ok: false, message: 'La descripción de procedencia no es válida.' };
    }
    result.source_description = sourceDesc;
  }

  const aggregation = cleanOptionalFormString(body.aggregation);
  if (aggregation) {
    if (!ALLOWED_AGGREGATIONS.has(aggregation)) {
      return {
        ok: false,
        message: 'La agregación debe ser exactamente mean, sum o last.',
      };
    }
    result.aggregation = aggregation;
  }

  const decimalCommaRaw = cleanOptionalFormString(body.decimal_comma);
  if (decimalCommaRaw) {
    const val = decimalCommaRaw.toLowerCase();
    if (val === 'true' || val === '1' || val === 'on') {
      result.decimal_comma = 'true';
    } else if (val === 'false' || val === '0') {
      result.decimal_comma = 'false';
    } else {
      return {
        ok: false,
        message: 'El parámetro decimal_comma debe ser booleano (true o false).',
      };
    }
  }

  const capacityRaw = cleanOptionalFormString(body.capacity);
  if (assetType === 'reservoir' && capacityRaw) {
    const capNum = Number(capacityRaw.replace(',', '.'));
    if (!Number.isFinite(capNum) || capNum <= 0) {
      return {
        ok: false,
        message: 'La capacidad del embalse debe ser un número positivo mayor que cero.',
      };
    }
    result.capacity = String(capNum);
  }

  return { ok: true, data: result };
}

