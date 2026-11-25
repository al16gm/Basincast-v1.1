import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import {
  type HtmlSourceType,
  type SafeConfigStatus,
  type UpstreamConfigValidationResult,
  type ValidatedProxyParams,
  classifyHtmlResponse,
  extractSafeHostname,
  inspectUpstreamRedirect,
  normalizeAndValidateBaseUrl,
  validateProxyFormFields,
} from './serverUtils.ts';

const PORT = 3000;
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MiB
const HEALTH_TIMEOUT_MS = 25_000;
const FORECAST_TIMEOUT_MS = 150_000; // Cold start + 48-horizon automatic evaluation
const EXPECTED_API_VERSION = '1.1.0';

const ALLOWED_EXTENSIONS = new Set(['.csv', '.xlsx']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_BYTES,
    files: 1,
    fields: 20,
    fieldSize: 16 * 1024,
  },
});

function getUpstreamConfig(
  requireKey: boolean,
  req?: Request,
): UpstreamConfigValidationResult {
  return normalizeAndValidateBaseUrl({
    rawUrl: process.env.BASINCAST_API_URL,
    apiKey: process.env.BASINCAST_API_KEY,
    requireKey,
    appUrl: process.env.APP_URL,
    requestHost: req?.get('host'),
    forwardedHost: req?.get('x-forwarded-host'),
  });
}

function getCurrentSafeConfigStatus(req?: Request): SafeConfigStatus {
  const checked = getUpstreamConfig(false, req);
  return checked.configStatus;
}

function sanitizeFilename(originalName: string): { filename: string; ext: string } | null {
  const base = path.basename(originalName || 'dataset');
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return null;
  }
  const stem = base
    .slice(0, base.length - ext.length)
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .slice(0, 64);
  const safeStem = stem || 'series_data';
  return { filename: `${safeStem}${ext}`, ext };
}

function buildUpstreamFormData(
  file: Express.Multer.File,
  safeFile: { filename: string; ext: string },
  params: ValidatedProxyParams,
): FormData {
  const form = new FormData();
  const mimeType =
    safeFile.ext === '.xlsx'
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv';

  const fileBytes = new Uint8Array(file.buffer);
  form.append('file', new Blob([fileBytes], { type: mimeType }), safeFile.filename);
  form.append('series_id', params.series_id);
  form.append('asset_type', params.asset_type);
  form.append('unit', params.unit);

  if (params.date_column) {
    form.append('date_column', params.date_column);
  }
  if (params.value_column) {
    form.append('value_column', params.value_column);
  }
  if (params.data_status) {
    form.append('data_status', params.data_status);
  }
  if (params.source_description) {
    form.append('source_description', params.source_description);
  }
  if (params.aggregation) {
    form.append('aggregation', params.aggregation);
  }
  if (params.decimal_comma) {
    form.append('decimal_comma', params.decimal_comma);
  }
  if (params.asset_type === 'reservoir' && params.capacity && Number(params.capacity) > 0) {
    form.append('capacity', params.capacity);
  }

  return form;
}

function handleSingleUpload(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error_code: 'UPLOAD_TOO_LARGE',
          detail: 'El archivo supera el límite máximo permitido de 5 MiB.',
        });
        return;
      }
      res.status(400).json({
        error_code: 'MULTIPART_PARSE_ERROR',
        detail: 'Error al procesar el archivo multipart cargado.',
      });
      return;
    }
    res.status(400).json({
      error_code: 'UPLOAD_READ_ERROR',
      detail: 'No se pudo leer el archivo enviado.',
    });
  });
}

function isColdStartOrNetworkError(err: unknown): { isTimeout: boolean; isNetwork: boolean } {
  if (!(err instanceof Error)) {
    return { isTimeout: false, isNetwork: true };
  }
  if (err.name === 'AbortError' || err.name === 'TimeoutError') {
    return { isTimeout: true, isNetwork: false };
  }
  const msg = err.message.toLowerCase();
  const isNetwork =
    msg.includes('fetch failed') ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('enotfound') ||
    msg.includes('socket');
  return { isTimeout: false, isNetwork };
}

function getSafeRequestId(upstream: globalThis.Response): string {
  return upstream.headers.get('x-request-id') || crypto.randomUUID();
}

interface ActiveUpstreamJob {
  requestId: string;
  route: '/api/forecast' | '/api/forecast/download';
  startedAtMs: number;
}

interface SafeDiagnosticLog {
  request_id: string;
  route: string;
  method: string;
  upstream_hostname: string | null;
  backend_started: boolean;
  backend_completed: boolean;
  upstream_status: number | null;
  content_type: string | null;
  redirect_detected: boolean;
  redirect_status: number | null;
  duration_ms: number;
  outcome: string;
  html_source?: HtmlSourceType | null;
}

function logSafeDiagnostic(entry: SafeDiagnosticLog): void {
  const payload = JSON.stringify({
    event: 'basincast_proxy_diagnostic',
    ...entry,
  });
  if (
    entry.outcome === 'OK' ||
    entry.outcome === 'UPSTREAM_JSON_PASSTHROUGH' ||
    entry.outcome === 'UPSTREAM_ZIP_STREAM_OK'
  ) {
    console.info(payload);
  } else {
    console.warn(payload);
  }
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  let activeUpstreamJob: ActiveUpstreamJob | null = null;

  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-BasinCast-Proxy', 'basincast-node-proxy');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/diagnostic', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      layer: 'NODE_PROXY',
      method: 'GET',
    });
  });

  app.post('/api/diagnostic', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      layer: 'NODE_PROXY',
      method: 'POST',
    });
  });

  app.get('/api/health', async (req: Request, res: Response) => {
    const config = getUpstreamConfig(false, req);
    if (!config.ok) {
      res.status(503).json({
        status: 'unconfigured',
        ok: false,
        error_code: config.errorCode,
        config_status: config.configStatus,
        redirect_detected: false,
        redirect_status: null,
        detail: config.detail,
      });
      return;
    }

    const startedAtMs = Date.now();
    const upstreamHostname = extractSafeHostname(config.apiUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    let backendStarted = false;

    try {
      backendStarted = true;
      const upstream = await fetch(`${config.apiUrl}/health`, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      const durationMs = Date.now() - startedAtMs;
      const requestId = getSafeRequestId(upstream);
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const redirectInfo = inspectUpstreamRedirect(upstream);

      res.setHeader('X-BasinCast-Request-Id', requestId);

      if (redirectInfo.redirectDetected) {
        const htmlClass = classifyHtmlResponse('', redirectInfo);
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/health',
          method: 'GET',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType || null,
          redirect_detected: true,
          redirect_status: redirectInfo.redirectStatus,
          duration_ms: durationMs,
          outcome: 'UPSTREAM_REDIRECT_DETECTED',
          html_source: htmlClass.htmlSource,
        });
        res.status(502).json({
          status: 'format_error',
          ok: false,
          error_code: 'UPSTREAM_REDIRECT_DETECTED',
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: true,
          redirect_status: redirectInfo.redirectStatus,
          redirect_location: redirectInfo.safeLocation,
          html_source: htmlClass.htmlSource,
          html_source_detail: htmlClass.htmlSourceDetail,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          request_id: requestId,
          detail: `El endpoint /health devolvió una redirección HTTP ${redirectInfo.redirectStatus} sin seguirla automáticamente. Comprueba BASINCAST_API_URL.`,
        });
        return;
      }

      const rawText = await upstream.text().catch(() => '');

      let payload: unknown = null;
      let malformedJson = false;
      if (contentType.includes('application/json')) {
        try {
          payload = JSON.parse(rawText);
        } catch {
          malformedJson = true;
        }
      }

      const isHtml =
        contentType.includes('text/html') || rawText.trimStart().startsWith('<');

      if (malformedJson || (upstream.ok && !contentType.includes('application/json'))) {
        const htmlClass = isHtml ? classifyHtmlResponse(rawText) : null;
        const outcome = isHtml
          ? 'UPSTREAM_HTML_RESPONSE'
          : malformedJson
          ? 'UPSTREAM_MALFORMED_JSON'
          : 'UPSTREAM_NON_JSON_RESPONSE';
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/health',
          method: 'GET',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome,
          html_source: htmlClass?.htmlSource ?? null,
        });
        res.status(502).json({
          status: 'format_error',
          ok: false,
          error_code: outcome,
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          html_source: htmlClass?.htmlSource,
          html_source_detail: htmlClass?.htmlSourceDetail,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          request_id: requestId,
          detail: isHtml
            ? `El endpoint /health devolvió HTML en lugar de JSON (HTTP ${upstream.status}). ${htmlClass?.htmlSourceDetail ?? ''}`
            : `El endpoint /health devolvió formato ${contentType || 'no JSON'} (HTTP ${upstream.status}).`,
        });
        return;
      }

      if (upstream.ok && payload && typeof payload === 'object') {
        const obj = payload as Record<string, unknown>;
        const apiVersion =
          typeof obj.api_version === 'string'
            ? obj.api_version
            : typeof obj.version === 'string'
            ? obj.version
            : undefined;
        const engineVersion =
          typeof obj.engine_version === 'string' ? obj.engine_version : undefined;
        const upstreamHealthStatus =
          typeof obj.status === 'string' ? obj.status : 'ok';
        const versionMismatch =
          apiVersion !== undefined && apiVersion !== EXPECTED_API_VERSION;

        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/health',
          method: 'GET',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType || 'application/json',
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome: 'OK',
        });

        res.status(200).json({
          status: 'ok',
          ok: true,
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType || 'application/json',
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          upstream_health_status: upstreamHealthStatus,
          api_version: apiVersion,
          engine_version: engineVersion,
          version_mismatch: versionMismatch,
          expected_api_version: EXPECTED_API_VERSION,
          request_id: requestId,
          upstream: payload,
        });
        return;
      }

      const coldStartLikely =
        upstream.status === 502 || upstream.status === 503 || upstream.status === 504;
      const htmlClass = isHtml ? classifyHtmlResponse(rawText) : null;
      const outcome = coldStartLikely
        ? 'UPSTREAM_WAKING'
        : isHtml
        ? 'UPSTREAM_HTML_RESPONSE'
        : 'UPSTREAM_HTTP_ERROR';
      logSafeDiagnostic({
        request_id: requestId,
        route: '/api/health',
        method: 'GET',
        upstream_hostname: upstreamHostname,
        backend_started: true,
        backend_completed: true,
        upstream_status: upstream.status,
        content_type: contentType || null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: durationMs,
        outcome,
        html_source: htmlClass?.htmlSource ?? null,
      });
      res.status(upstream.status).json({
        status: coldStartLikely ? 'waking' : 'degraded',
        ok: false,
        error_code: outcome,
        upstream_status: upstream.status,
        upstream_hostname: upstreamHostname,
        content_type: contentType || null,
        redirect_detected: false,
        redirect_status: null,
        html_source: htmlClass?.htmlSource,
        html_source_detail: htmlClass?.htmlSourceDetail,
        duration_ms: durationMs,
        backend_started: true,
        backend_completed: true,
        config_status: config.configStatus,
        cold_start_possible: coldStartLikely,
        request_id: requestId,
        upstream: payload,
      });
    } catch (err) {
      const durationMs = Date.now() - startedAtMs;
      const { isTimeout } = isColdStartOrNetworkError(err);
      const outcome = isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNREACHABLE';
      logSafeDiagnostic({
        request_id: crypto.randomUUID(),
        route: '/api/health',
        method: 'GET',
        upstream_hostname: upstreamHostname,
        backend_started: backendStarted,
        backend_completed: false,
        upstream_status: null,
        content_type: null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: durationMs,
        outcome,
      });
      res.status(isTimeout ? 504 : 502).json({
        status: isTimeout ? 'waking' : 'unreachable',
        ok: false,
        error_code: outcome,
        upstream_hostname: upstreamHostname,
        duration_ms: durationMs,
        backend_started: backendStarted,
        backend_completed: false,
        redirect_detected: false,
        redirect_status: null,
        config_status: config.configStatus,
        cold_start_possible: true,
        detail: isTimeout
          ? 'Tiempo de espera agotado al consultar /health (posible arranque en frío del servicio).'
          : 'No se pudo establecer conexión de red con el motor de pronóstico.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/info', async (req: Request, res: Response) => {
    const config = getUpstreamConfig(false, req);
    if (!config.ok) {
      res.status(503).json({
        error_code: config.errorCode,
        config_status: config.configStatus,
        redirect_detected: false,
        redirect_status: null,
        detail: config.detail,
      });
      return;
    }

    const startedAtMs = Date.now();
    const upstreamHostname = extractSafeHostname(config.apiUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    let backendStarted = false;

    try {
      backendStarted = true;
      const upstream = await fetch(`${config.apiUrl}/v1/info`, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          Accept: 'application/json',
          ...(config.apiKey ? { 'X-API-Key': config.apiKey } : {}),
        },
        signal: controller.signal,
      });

      const durationMs = Date.now() - startedAtMs;
      const requestId = getSafeRequestId(upstream);
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const redirectInfo = inspectUpstreamRedirect(upstream);

      res.setHeader('X-BasinCast-Request-Id', requestId);

      if (redirectInfo.redirectDetected) {
        const htmlClass = classifyHtmlResponse('', redirectInfo);
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/info',
          method: 'GET',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType || null,
          redirect_detected: true,
          redirect_status: redirectInfo.redirectStatus,
          duration_ms: durationMs,
          outcome: 'UPSTREAM_REDIRECT_DETECTED',
          html_source: htmlClass.htmlSource,
        });
        res.status(502).json({
          error_code: 'UPSTREAM_REDIRECT_DETECTED',
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: true,
          redirect_status: redirectInfo.redirectStatus,
          redirect_location: redirectInfo.safeLocation,
          html_source: htmlClass.htmlSource,
          html_source_detail: htmlClass.htmlSourceDetail,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          request_id: requestId,
          detail: `El endpoint /v1/info devolvió una redirección HTTP ${redirectInfo.redirectStatus} sin seguirla automáticamente.`,
        });
        return;
      }

      const rawText = await upstream.text().catch(() => '');

      if (contentType.includes('application/json')) {
        try {
          JSON.parse(rawText);
        } catch {
          logSafeDiagnostic({
            request_id: requestId,
            route: '/api/info',
            method: 'GET',
            upstream_hostname: upstreamHostname,
            backend_started: true,
            backend_completed: true,
            upstream_status: upstream.status,
            content_type: contentType,
            redirect_detected: false,
            redirect_status: null,
            duration_ms: durationMs,
            outcome: 'UPSTREAM_MALFORMED_JSON',
          });
          res.status(502).json({
            error_code: 'UPSTREAM_MALFORMED_JSON',
            upstream_status: upstream.status,
            upstream_hostname: upstreamHostname,
            content_type: contentType,
            redirect_detected: false,
            redirect_status: null,
            duration_ms: durationMs,
            backend_started: true,
            backend_completed: true,
            config_status: config.configStatus,
            request_id: requestId,
            detail: 'El endpoint /v1/info devolvió JSON malformado.',
          });
          return;
        }
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/info',
          method: 'GET',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome: upstream.ok ? 'UPSTREAM_JSON_PASSTHROUGH' : `UPSTREAM_JSON_HTTP_${upstream.status}`,
        });
        res.status(upstream.status);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.send(rawText);
        return;
      }

      const isHtml =
        contentType.includes('text/html') || rawText.trimStart().startsWith('<');
      const htmlClass = isHtml ? classifyHtmlResponse(rawText) : null;
      const outcome = isHtml ? 'UPSTREAM_HTML_RESPONSE' : 'UPSTREAM_NON_JSON_RESPONSE';
      logSafeDiagnostic({
        request_id: requestId,
        route: '/api/info',
        method: 'GET',
        upstream_hostname: upstreamHostname,
        backend_started: true,
        backend_completed: true,
        upstream_status: upstream.status,
        content_type: contentType || null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: durationMs,
        outcome,
        html_source: htmlClass?.htmlSource ?? null,
      });

      res.status(upstream.ok ? 502 : upstream.status).json({
        error_code: outcome,
        upstream_status: upstream.status,
        upstream_hostname: upstreamHostname,
        content_type: contentType || null,
        redirect_detected: false,
        redirect_status: null,
        html_source: htmlClass?.htmlSource,
        html_source_detail: htmlClass?.htmlSourceDetail,
        duration_ms: durationMs,
        backend_started: true,
        backend_completed: true,
        config_status: config.configStatus,
        request_id: requestId,
        detail: isHtml
          ? `El endpoint /v1/info devolvió HTML en lugar de JSON (HTTP ${upstream.status}). ${htmlClass?.htmlSourceDetail ?? ''}`
          : `El endpoint /v1/info devolvió ${contentType || 'formato no JSON'} (HTTP ${upstream.status}).`,
      });
    } catch (err) {
      const durationMs = Date.now() - startedAtMs;
      const { isTimeout } = isColdStartOrNetworkError(err);
      const outcome = isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNREACHABLE';
      logSafeDiagnostic({
        request_id: crypto.randomUUID(),
        route: '/api/info',
        method: 'GET',
        upstream_hostname: upstreamHostname,
        backend_started: backendStarted,
        backend_completed: false,
        upstream_status: null,
        content_type: null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: durationMs,
        outcome,
      });
      res.status(isTimeout ? 504 : 502).json({
        error_code: outcome,
        upstream_hostname: upstreamHostname,
        duration_ms: durationMs,
        backend_started: backendStarted,
        backend_completed: false,
        redirect_detected: false,
        redirect_status: null,
        config_status: config.configStatus,
        cold_start_possible: true,
        detail: isTimeout
          ? 'Tiempo de espera agotado al consultar /v1/info.'
          : 'No se pudo conectar con /v1/info.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/forecast', handleSingleUpload, async (req: Request, res: Response) => {
    const config = getUpstreamConfig(true, req);
    if (!config.ok) {
      res.status(503).json({
        error_code: config.errorCode,
        config_status: config.configStatus,
        redirect_detected: false,
        redirect_status: null,
        detail: config.detail,
      });
      return;
    }
    if (!req.file || req.file.size === 0) {
      res.status(400).json({
        error_code: 'MISSING_FILE',
        config_status: config.configStatus,
        detail: 'Debe adjuntar un archivo .csv o .xlsx no vacío (máximo 5 MiB).',
      });
      return;
    }

    const safeFile = sanitizeFilename(req.file.originalname);
    if (!safeFile) {
      res.status(400).json({
        error_code: 'UNSUPPORTED_FILE_EXTENSION',
        config_status: config.configStatus,
        detail: 'Formato de archivo no compatible. Solo se aceptan archivos .csv y .xlsx.',
      });
      return;
    }

    const validated = validateProxyFormFields((req.body ?? {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({
        error_code: 'INVALID_FORM_FIELDS',
        config_status: config.configStatus,
        detail: validated.message,
      });
      return;
    }

    const startedAtMs = Date.now();
    const upstreamHostname = extractSafeHostname(config.apiUrl);
    const localRequestId = crypto.randomUUID();

    if (activeUpstreamJob !== null) {
      logSafeDiagnostic({
        request_id: localRequestId,
        route: '/api/forecast',
        method: 'POST',
        upstream_hostname: upstreamHostname,
        backend_started: false,
        backend_completed: false,
        upstream_status: null,
        content_type: null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: 0,
        outcome: 'API_BUSY_LOCAL_LOCK',
      });
      res.status(429).json({
        error_code: 'API_BUSY',
        upstream_hostname: upstreamHostname,
        duration_ms: 0,
        backend_started: false,
        backend_completed: false,
        redirect_detected: false,
        redirect_status: null,
        config_status: config.configStatus,
        request_id: localRequestId,
        detail:
          'El motor de cálculo ya está procesando una solicitud activa. Espera a que termine antes de iniciar un nuevo pronóstico.',
      });
      return;
    }

    activeUpstreamJob = {
      requestId: localRequestId,
      route: '/api/forecast',
      startedAtMs,
    };
    let lockReleased = false;
    const releaseJobLock = () => {
      if (!lockReleased && activeUpstreamJob?.requestId === localRequestId) {
        activeUpstreamJob = null;
        lockReleased = true;
      }
    };

    const formData = buildUpstreamFormData(req.file, safeFile, validated.data);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FORECAST_TIMEOUT_MS);
    let backendStarted = false;

    try {
      backendStarted = true;
      // Do NOT set Content-Type manually when sending FormData: fetch sets multipart boundary automatically.
      const upstream = await fetch(`${config.apiUrl}/v1/forecast`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'X-API-Key': config.apiKey,
          Accept: 'application/json',
        },
        body: formData,
        signal: controller.signal,
      });

      const durationMs = Date.now() - startedAtMs;
      const requestId = getSafeRequestId(upstream);
      const upstreamApiVersion = upstream.headers.get('x-api-version') || undefined;
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const redirectInfo = inspectUpstreamRedirect(upstream);

      res.setHeader('X-BasinCast-Request-Id', requestId);
      if (upstreamApiVersion) {
        res.setHeader('X-BasinCast-Upstream-Version', upstreamApiVersion);
      }

      if (redirectInfo.redirectDetected) {
        const htmlClass = classifyHtmlResponse('', redirectInfo);
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/forecast',
          method: 'POST',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType || null,
          redirect_detected: true,
          redirect_status: redirectInfo.redirectStatus,
          duration_ms: durationMs,
          outcome: 'UPSTREAM_REDIRECT_DETECTED',
          html_source: htmlClass.htmlSource,
        });
        res.status(502).json({
          error_code: 'UPSTREAM_REDIRECT_DETECTED',
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: true,
          redirect_status: redirectInfo.redirectStatus,
          redirect_location: redirectInfo.safeLocation,
          html_source: htmlClass.htmlSource,
          html_source_detail: htmlClass.htmlSourceDetail,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          api_version: upstreamApiVersion,
          request_id: requestId,
          detail: `El servicio devolvió una redirección HTTP ${redirectInfo.redirectStatus} al enviar el pronóstico. Se detuvo para evitar pérdida del cuerpo multipart o redirección a HTML.`,
        });
        return;
      }

      const rawBody = await upstream.text();

      if (upstream.status === 429) {
        let upstreamDetail: string | undefined;
        if (contentType.includes('application/json')) {
          try {
            const parsed429 = JSON.parse(rawBody) as Record<string, unknown>;
            if (typeof parsed429.detail === 'string' && parsed429.detail.trim()) {
              upstreamDetail = parsed429.detail.trim();
            }
          } catch {
            // ignore non-JSON 429 detail
          }
        }
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/forecast',
          method: 'POST',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: 429,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome: 'API_BUSY',
        });
        res.status(429).json({
          error_code: 'API_BUSY',
          upstream_status: 429,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          api_version: upstreamApiVersion,
          request_id: requestId,
          detail:
            upstreamDetail ||
            'El motor de pronóstico está ocupado procesando otro cálculo concurrente (HTTP 429). Espera unos segundos antes de reintentar manualmente.',
        });
        return;
      }

      if (contentType.includes('application/json')) {
        try {
          JSON.parse(rawBody);
        } catch {
          logSafeDiagnostic({
            request_id: requestId,
            route: '/api/forecast',
            method: 'POST',
            upstream_hostname: upstreamHostname,
            backend_started: true,
            backend_completed: true,
            upstream_status: upstream.status,
            content_type: contentType,
            redirect_detected: false,
            redirect_status: null,
            duration_ms: durationMs,
            outcome: 'UPSTREAM_MALFORMED_JSON',
          });
          res.status(502).json({
            error_code: 'UPSTREAM_MALFORMED_JSON',
            upstream_status: upstream.status,
            upstream_hostname: upstreamHostname,
            content_type: contentType,
            redirect_detected: false,
            redirect_status: null,
            duration_ms: durationMs,
            backend_started: true,
            backend_completed: true,
            config_status: config.configStatus,
            api_version: upstreamApiVersion,
            request_id: requestId,
            detail: `El servicio externo devolvió JSON malformado (HTTP ${upstream.status}).`,
          });
          return;
        }

        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/forecast',
          method: 'POST',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome: upstream.ok ? 'UPSTREAM_JSON_PASSTHROUGH' : `UPSTREAM_JSON_HTTP_${upstream.status}`,
        });

        // Propagate FastAPI HTTP status and exact JSON body unmodified
        res.status(upstream.status);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.send(rawBody);
        return;
      }

      if (upstream.status === 502 || upstream.status === 503 || upstream.status === 504) {
        const isHtmlGateway =
          contentType.includes('text/html') || rawBody.trimStart().startsWith('<');
        const htmlClass = isHtmlGateway ? classifyHtmlResponse(rawBody) : null;
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/forecast',
          method: 'POST',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome: 'UPSTREAM_GATEWAY_TIMEOUT_OR_SLEEPING',
          html_source: htmlClass?.htmlSource ?? null,
        });
        res.status(upstream.status).json({
          error_code: 'UPSTREAM_GATEWAY_TIMEOUT_OR_SLEEPING',
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          html_source: htmlClass?.htmlSource,
          html_source_detail: htmlClass?.htmlSourceDetail,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          api_version: upstreamApiVersion,
          request_id: requestId,
          cold_start_possible: true,
          detail:
            `El servicio externo devolvió HTTP ${upstream.status} (posible arranque en frío o sobrecarga temporal). Espere unos segundos y pulse Reintentar manualmente.`,
        });
        return;
      }

      const isHtml = contentType.includes('text/html') || rawBody.trimStart().startsWith('<');
      const htmlClass = isHtml ? classifyHtmlResponse(rawBody) : null;
      const outcome = isHtml ? 'UPSTREAM_HTML_RESPONSE' : 'UPSTREAM_NON_JSON_RESPONSE';
      logSafeDiagnostic({
        request_id: requestId,
        route: '/api/forecast',
        method: 'POST',
        upstream_hostname: upstreamHostname,
        backend_started: true,
        backend_completed: true,
        upstream_status: upstream.status,
        content_type: contentType || null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: durationMs,
        outcome,
        html_source: htmlClass?.htmlSource ?? null,
      });

      res.status(upstream.ok ? 502 : upstream.status).json({
        error_code: outcome,
        upstream_status: upstream.status,
        upstream_hostname: upstreamHostname,
        content_type: contentType || null,
        redirect_detected: false,
        redirect_status: null,
        html_source: htmlClass?.htmlSource,
        html_source_detail: htmlClass?.htmlSourceDetail,
        duration_ms: durationMs,
        backend_started: true,
        backend_completed: true,
        config_status: config.configStatus,
        api_version: upstreamApiVersion,
        request_id: requestId,
        detail: isHtml
          ? `El servicio devolvió una página HTML en lugar de JSON (HTTP ${upstream.status}). ${htmlClass?.htmlSourceDetail ?? ''}`
          : `El servicio devolvió un formato distinto a JSON (${contentType || 'sin Content-Type'}, HTTP ${upstream.status}).`,
      });
    } catch (err) {
      const durationMs = Date.now() - startedAtMs;
      const { isTimeout } = isColdStartOrNetworkError(err);
      const outcome = isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_NETWORK_ERROR';
      logSafeDiagnostic({
        request_id: localRequestId,
        route: '/api/forecast',
        method: 'POST',
        upstream_hostname: upstreamHostname,
        backend_started: backendStarted,
        backend_completed: false,
        upstream_status: null,
        content_type: null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: durationMs,
        outcome,
      });
      res.status(isTimeout ? 504 : 502).json({
        error_code: outcome,
        upstream_hostname: upstreamHostname,
        duration_ms: durationMs,
        backend_started: backendStarted,
        backend_completed: false,
        redirect_detected: false,
        redirect_status: null,
        config_status: config.configStatus,
        request_id: localRequestId,
        cold_start_possible: true,
        detail: isTimeout
          ? 'Tiempo de espera agotado (150 s) esperando al motor de pronóstico. Si el servicio estaba en reposo, pulse Reintentar manualmente.'
          : 'Error de red al comunicarse con el motor de pronóstico externo.',
      });
    } finally {
      clearTimeout(timer);
      releaseJobLock();
    }
  });

  app.post('/api/forecast/download', handleSingleUpload, async (req: Request, res: Response) => {
    const config = getUpstreamConfig(true, req);
    if (!config.ok) {
      res.status(503).json({
        error_code: config.errorCode,
        config_status: config.configStatus,
        redirect_detected: false,
        redirect_status: null,
        detail: config.detail,
      });
      return;
    }
    if (!req.file || req.file.size === 0) {
      res.status(400).json({
        error_code: 'MISSING_FILE',
        config_status: config.configStatus,
        detail: 'Debe adjuntar un archivo .csv o .xlsx no vacío (máximo 5 MiB).',
      });
      return;
    }

    const safeFile = sanitizeFilename(req.file.originalname);
    if (!safeFile) {
      res.status(400).json({
        error_code: 'UNSUPPORTED_FILE_EXTENSION',
        config_status: config.configStatus,
        detail: 'Formato de archivo no compatible. Solo se aceptan archivos .csv y .xlsx.',
      });
      return;
    }

    const validated = validateProxyFormFields((req.body ?? {}) as Record<string, unknown>);
    if (!validated.ok) {
      res.status(400).json({
        error_code: 'INVALID_FORM_FIELDS',
        config_status: config.configStatus,
        detail: validated.message,
      });
      return;
    }

    const startedAtMs = Date.now();
    const upstreamHostname = extractSafeHostname(config.apiUrl);
    const localRequestId = crypto.randomUUID();

    if (activeUpstreamJob !== null) {
      logSafeDiagnostic({
        request_id: localRequestId,
        route: '/api/forecast/download',
        method: 'POST',
        upstream_hostname: upstreamHostname,
        backend_started: false,
        backend_completed: false,
        upstream_status: null,
        content_type: null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: 0,
        outcome: 'API_BUSY_LOCAL_LOCK',
      });
      res.status(429).json({
        error_code: 'API_BUSY',
        upstream_hostname: upstreamHostname,
        duration_ms: 0,
        backend_started: false,
        backend_completed: false,
        redirect_detected: false,
        redirect_status: null,
        config_status: config.configStatus,
        request_id: localRequestId,
        detail:
          'El motor de cálculo ya está procesando una solicitud activa. Espera a que termine antes de generar o descargar el ZIP científico.',
      });
      return;
    }

    activeUpstreamJob = {
      requestId: localRequestId,
      route: '/api/forecast/download',
      startedAtMs,
    };
    let lockReleased = false;
    let streamOwnsLock = false;
    const releaseJobLock = () => {
      if (!lockReleased && activeUpstreamJob?.requestId === localRequestId) {
        activeUpstreamJob = null;
        lockReleased = true;
      }
    };

    const formData = buildUpstreamFormData(req.file, safeFile, validated.data);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FORECAST_TIMEOUT_MS);
    let backendStarted = false;

    try {
      backendStarted = true;
      const upstream = await fetch(`${config.apiUrl}/v1/forecast.zip`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'X-API-Key': config.apiKey,
        },
        body: formData,
        signal: controller.signal,
      });

      const durationMs = Date.now() - startedAtMs;
      const requestId = getSafeRequestId(upstream);
      const upstreamApiVersion = upstream.headers.get('x-api-version') || undefined;
      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const redirectInfo = inspectUpstreamRedirect(upstream);

      res.setHeader('X-BasinCast-Request-Id', requestId);
      if (upstreamApiVersion) {
        res.setHeader('X-BasinCast-Upstream-Version', upstreamApiVersion);
      }

      if (redirectInfo.redirectDetected) {
        const htmlClass = classifyHtmlResponse('', redirectInfo);
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/forecast/download',
          method: 'POST',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType || null,
          redirect_detected: true,
          redirect_status: redirectInfo.redirectStatus,
          duration_ms: durationMs,
          outcome: 'UPSTREAM_REDIRECT_DETECTED',
          html_source: htmlClass.htmlSource,
        });
        res.status(502).json({
          error_code: 'UPSTREAM_REDIRECT_DETECTED',
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: true,
          redirect_status: redirectInfo.redirectStatus,
          redirect_location: redirectInfo.safeLocation,
          html_source: htmlClass.htmlSource,
          html_source_detail: htmlClass.htmlSourceDetail,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          api_version: upstreamApiVersion,
          request_id: requestId,
          detail: `El endpoint /v1/forecast.zip devolvió una redirección HTTP ${redirectInfo.redirectStatus} sin seguirla automáticamente.`,
        });
        return;
      }

      if (upstream.status === 429) {
        const errText = await upstream.text().catch(() => '');
        let upstreamDetail: string | undefined;
        if (contentType.includes('application/json')) {
          try {
            const parsed429 = JSON.parse(errText) as Record<string, unknown>;
            if (typeof parsed429.detail === 'string' && parsed429.detail.trim()) {
              upstreamDetail = parsed429.detail.trim();
            }
          } catch {
            // ignore
          }
        }
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/forecast/download',
          method: 'POST',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: 429,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome: 'API_BUSY',
        });
        res.status(429).json({
          error_code: 'API_BUSY',
          upstream_status: 429,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          api_version: upstreamApiVersion,
          request_id: requestId,
          detail:
            upstreamDetail ||
            'El motor de cálculo está ocupado (HTTP 429). Espera unos segundos antes de descargar el ZIP manualmente.',
        });
        return;
      }

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        if (contentType.includes('application/json')) {
          try {
            JSON.parse(errText);
            logSafeDiagnostic({
              request_id: requestId,
              route: '/api/forecast/download',
              method: 'POST',
              upstream_hostname: upstreamHostname,
              backend_started: true,
              backend_completed: true,
              upstream_status: upstream.status,
              content_type: contentType,
              redirect_detected: false,
              redirect_status: null,
              duration_ms: durationMs,
              outcome: `UPSTREAM_ZIP_HTTP_${upstream.status}`,
            });
            res.status(upstream.status);
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.send(errText);
            return;
          } catch {
            logSafeDiagnostic({
              request_id: requestId,
              route: '/api/forecast/download',
              method: 'POST',
              upstream_hostname: upstreamHostname,
              backend_started: true,
              backend_completed: true,
              upstream_status: upstream.status,
              content_type: contentType,
              redirect_detected: false,
              redirect_status: null,
              duration_ms: durationMs,
              outcome: 'UPSTREAM_MALFORMED_JSON',
            });
            res.status(502).json({
              error_code: 'UPSTREAM_MALFORMED_JSON',
              upstream_status: upstream.status,
              upstream_hostname: upstreamHostname,
              content_type: contentType,
              redirect_detected: false,
              redirect_status: null,
              duration_ms: durationMs,
              backend_started: true,
              backend_completed: true,
              config_status: config.configStatus,
              request_id: requestId,
              detail: `Error HTTP ${upstream.status} al solicitar ZIP con JSON malformado.`,
            });
            return;
          }
        }
        const coldStart =
          upstream.status === 502 || upstream.status === 503 || upstream.status === 504;
        const isHtml =
          contentType.includes('text/html') || errText.trimStart().startsWith('<');
        const htmlClass = isHtml ? classifyHtmlResponse(errText) : null;
        const outcome = coldStart
          ? 'UPSTREAM_GATEWAY_TIMEOUT_OR_SLEEPING'
          : isHtml
          ? 'UPSTREAM_HTML_RESPONSE'
          : 'UPSTREAM_ZIP_ERROR';
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/forecast/download',
          method: 'POST',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome,
          html_source: htmlClass?.htmlSource ?? null,
        });
        res.status(upstream.status).json({
          error_code: outcome,
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType || null,
          redirect_detected: false,
          redirect_status: null,
          html_source: htmlClass?.htmlSource,
          html_source_detail: htmlClass?.htmlSourceDetail,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          api_version: upstreamApiVersion,
          request_id: requestId,
          cold_start_possible: coldStart,
          detail: coldStart
            ? `El servicio devolvió HTTP ${upstream.status} al generar el ZIP. Espere unos segundos y solicite la descarga manualmente.`
            : isHtml
            ? `El endpoint /v1/forecast.zip devolvió HTML en lugar de ZIP (HTTP ${upstream.status}). ${htmlClass?.htmlSourceDetail ?? ''}`
            : `No se pudo generar el ZIP científico (HTTP ${upstream.status}).`,
        });
        return;
      }

      // Guard against proxy returning 200 HTML/JSON instead of ZIP bytes
      const isHtml200 = contentType.includes('text/html');
      if (isHtml200 || contentType.includes('application/json')) {
        const bodyPreview = isHtml200 ? await upstream.text().catch(() => '') : '';
        const htmlClass = isHtml200 ? classifyHtmlResponse(bodyPreview) : null;
        const outcome = isHtml200
          ? 'UPSTREAM_HTML_RESPONSE'
          : 'UPSTREAM_UNEXPECTED_JSON_INSTEAD_OF_ZIP';
        logSafeDiagnostic({
          request_id: requestId,
          route: '/api/forecast/download',
          method: 'POST',
          upstream_hostname: upstreamHostname,
          backend_started: true,
          backend_completed: true,
          upstream_status: upstream.status,
          content_type: contentType,
          redirect_detected: false,
          redirect_status: null,
          duration_ms: durationMs,
          outcome,
          html_source: htmlClass?.htmlSource ?? null,
        });
        res.status(502).json({
          error_code: outcome,
          upstream_status: upstream.status,
          upstream_hostname: upstreamHostname,
          content_type: contentType,
          redirect_detected: false,
          redirect_status: null,
          html_source: htmlClass?.htmlSource,
          html_source_detail: htmlClass?.htmlSourceDetail,
          duration_ms: durationMs,
          backend_started: true,
          backend_completed: true,
          config_status: config.configStatus,
          request_id: requestId,
          detail: `El endpoint /v1/forecast.zip devolvió ${contentType} en lugar de application/zip.`,
        });
        return;
      }

      const zipFilename = `basincast_${validated.data.series_id}.zip`;
      res.status(200);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);

      if (upstream.body) {
        streamOwnsLock = true;
        const nodeStream = Readable.fromWeb(
          upstream.body as unknown as WebReadableStream<Uint8Array>,
        );
        const finalizeStream = (ok: boolean) => {
          clearTimeout(timer);
          logSafeDiagnostic({
            request_id: requestId,
            route: '/api/forecast/download',
            method: 'POST',
            upstream_hostname: upstreamHostname,
            backend_started: true,
            backend_completed: ok,
            upstream_status: upstream.status,
            content_type: contentType || 'application/zip',
            redirect_detected: false,
            redirect_status: null,
            duration_ms: Date.now() - startedAtMs,
            outcome: ok ? 'UPSTREAM_ZIP_STREAM_OK' : 'UPSTREAM_ZIP_STREAM_ERROR',
          });
          releaseJobLock();
        };
        nodeStream.on('error', () => {
          finalizeStream(false);
          if (!res.headersSent) {
            res.status(502).end();
          } else {
            res.end();
          }
        });
        res.on('finish', () => finalizeStream(true));
        res.on('close', () => releaseJobLock());
        nodeStream.pipe(res);
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      logSafeDiagnostic({
        request_id: requestId,
        route: '/api/forecast/download',
        method: 'POST',
        upstream_hostname: upstreamHostname,
        backend_started: true,
        backend_completed: true,
        upstream_status: upstream.status,
        content_type: contentType || 'application/zip',
        redirect_detected: false,
        redirect_status: null,
        duration_ms: Date.now() - startedAtMs,
        outcome: 'UPSTREAM_ZIP_STREAM_OK',
      });
      res.send(buf);
    } catch (err) {
      const durationMs = Date.now() - startedAtMs;
      const { isTimeout } = isColdStartOrNetworkError(err);
      const outcome = isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_NETWORK_ERROR';
      logSafeDiagnostic({
        request_id: localRequestId,
        route: '/api/forecast/download',
        method: 'POST',
        upstream_hostname: upstreamHostname,
        backend_started: backendStarted,
        backend_completed: false,
        upstream_status: null,
        content_type: null,
        redirect_detected: false,
        redirect_status: null,
        duration_ms: durationMs,
        outcome,
      });
      res.status(isTimeout ? 504 : 502).json({
        error_code: outcome,
        upstream_hostname: upstreamHostname,
        duration_ms: durationMs,
        backend_started: backendStarted,
        backend_completed: false,
        redirect_detected: false,
        redirect_status: null,
        config_status: config.configStatus,
        request_id: localRequestId,
        cold_start_possible: true,
        detail: isTimeout
          ? 'Tiempo de espera agotado al descargar el ZIP (posible arranque en frío). Confirme manualmente para reintentar.'
          : 'Error de red al descargar el paquete ZIP científico.',
      });
    } finally {
      if (!streamOwnsLock) {
        clearTimeout(timer);
        releaseJobLock();
      }
    }
  });

  // Never let unknown /api/* paths or unsupported HTTP methods fall through to SPA index.html
  app.all('/api/*', (req: Request, res: Response) => {
    const knownRoutes = new Set([
      '/api/health',
      '/api/info',
      '/api/diagnostic',
      '/api/forecast',
      '/api/forecast/download',
    ]);
    const isMethodMismatch = knownRoutes.has(req.path);
    res.status(isMethodMismatch ? 405 : 404).json({
      error_code: isMethodMismatch ? 'API_METHOD_NOT_ALLOWED' : 'API_ROUTE_NOT_FOUND',
      config_status: getCurrentSafeConfigStatus(req),
      detail: `La ruta de proxy ${req.method} ${req.path} no está habilitada.`,
    });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      res.status(500).json({
        error_code: 'PROXY_INTERNAL_ERROR',
        config_status: getCurrentSafeConfigStatus(req),
        detail: err instanceof Error ? err.message : 'Error interno en el proxy.',
      });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.info(`BasinCast server listening on http://0.0.0.0:${PORT}`);
  });
  httpServer.requestTimeout = 300_000;
  httpServer.headersTimeout = 305_000;
  httpServer.keepAliveTimeout = 65_000;
}

createApp().catch((err) => {
  console.error(
    'Failed to start BasinCast server:',
    err instanceof Error ? err.message : 'Unknown error',
  );
  process.exit(1);
});
