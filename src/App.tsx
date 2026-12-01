import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Droplets,
  FileUp,
  Layers,
  Loader2,
  Menu,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import {
  MAX_SOURCE_ROWS,
  MAX_UPLOAD_BYTES,
  type DateFormatPreference,
  type DecimalFormatPreference,
  type LocalAggregationMode,
  type ParsedTableResult,
  normalizeSeriesData,
  parseCsvText,
  parseXlsxBuffer,
  sanitizeSeriesIdFromFilename,
  suggestColumns,
} from './lib/normalization';
import {
  ALLOWED_DATA_STATUSES,
  ASSET_TYPE_OPTIONS,
  type ApiRequestError,
  type AppLocale,
  type AssetType,
  DATA_STATUS_OPTIONS,
  type DataStatus,
  type ForecastApiResponse,
  type HealthApiResponse,
  type InfoApiResponse,
  type PrimaryResourceType,
  formatExactNumber,
  getAssetTypeLabel,
  getLocalizedHtmlSourceDetail,
  parseFastApiError,
  validateForecastV11Response,
} from './types/forecast';
import {
  FORECAST_DOWNLOAD_ENDPOINT,
  FORECAST_ENDPOINT,
  HEALTH_ENDPOINT,
  INFO_ENDPOINT,
  buildForecastFormData,
  getFormDataBuildErrorMessage,
} from './lib/requestPayload';
import {
  formatLocaleNumber,
  getInitialLocale,
  getTranslations,
  persistLocale,
} from './i18n/translations';
import { HydroChart } from './components/HydroChart';
import { NormalizationWizard } from './components/NormalizationWizard';
import { ForecastDashboard } from './components/ForecastDashboard';
import { SampleDataModal } from './components/SampleDataModal';
import { DataUploadGuide } from './components/DataUploadGuide';
import { MethodologySection } from './components/MethodologySection';
import { ResearchSection } from './components/ResearchSection';
import { classifyHtmlResponse } from '../serverUtils';

type AppSection = 'home' | 'forecast' | 'results' | 'methodology' | 'research';
type WizardStage = 1 | 2 | 3;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function renderResourceIcon(resourceType: PrimaryResourceType | AssetType) {
  switch (resourceType) {
    case 'river':
      return <Waves className="w-5 h-5" aria-hidden="true" />;
    case 'aquifer':
      return <Layers className="w-5 h-5" aria-hidden="true" />;
    case 'reservoir':
    default:
      return <Droplets className="w-5 h-5" aria-hidden="true" />;
  }
}

export default function App() {
  const [locale, setLocale] = useState<AppLocale>(() => getInitialLocale());
  const [activeSection, setActiveSection] = useState<AppSection>('home');
  const [stage, setStage] = useState<WizardStage>(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Step 1: Resource & File Selection
  const [assetType, setAssetType] = useState<AssetType>('river');
  const [unit, setUnit] = useState<string>('m3/s');
  const [unitTouched, setUnitTouched] = useState<boolean>(false);
  const [seriesId, setSeriesId] = useState<string>('Site_001');
  const [capacity, setCapacity] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [parsedTable, setParsedTable] = useState<ParsedTableResult | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Step 2: Normalization Options
  const [dateColumn, setDateColumn] = useState<string>('');
  const [valueColumn, setValueColumn] = useState<string>('');
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>('auto');
  const [decimalFormat, setDecimalFormat] = useState<DecimalFormatPreference>('auto');
  const [aggregation, setAggregation] = useState<LocalAggregationMode | null>(null);

  // Step 3: Automatic Horizon Analysis & Execution (NO manual horizon selector)
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [dataStatus, setDataStatus] = useState<DataStatus | ''>('USER_PROVIDED_UNVERIFIED');
  const [sourceDescription, setSourceDescription] = useState<string>('USER_PROVIDED_UNVERIFIED');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSlowWakeup, setIsSlowWakeup] = useState<boolean>(false);
  const [isDownloadingZip, setIsDownloadingZip] = useState<boolean>(false);
  const [requestError, setRequestError] = useState<ApiRequestError | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<'forecast' | 'zip' | null>(null);
  const [forecastResult, setForecastResult] = useState<ForecastApiResponse | null>(null);
  const [submittedCapacity, setSubmittedCapacity] = useState<number | null>(null);

  // Header Health & Sample Modal
  const [health, setHealth] = useState<HealthApiResponse | null>(null);
  const [apiInfo, setApiInfo] = useState<InfoApiResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState<boolean>(true);
  const [showSampleModal, setShowSampleModal] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeRequestRef = useRef<boolean>(false);

  const t = getTranslations(locale);

  useEffect(() => {
    persistLocale(locale);
    document.title = t.docTitle;
  }, [locale, t.docTitle]);

  const checkHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await fetch(HEALTH_ENDPOINT, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'manual',
      });
      if (res.type === 'opaqueredirect' || res.redirected || (res.status >= 300 && res.status < 400)) {
        setHealth({
          status: 'format_error',
          ok: false,
          error_code: 'UPSTREAM_REDIRECT_DETECTED',
          redirect_detected: true,
          redirect_status: res.status || 302,
        });
        return;
      }
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const data = contentType.includes('application/json')
        ? ((await res.json().catch(() => null)) as HealthApiResponse | null)
        : null;
      if (data && typeof data.status === 'string') {
        // FastAPI /health returns {status, api_version, engine_version}.
        // The older Node proxy also returned an `ok` boolean.
        const normalizedHealth = {
          ...data,
          ok: typeof data.ok === 'boolean' ? data.ok : res.ok && data.status === 'ok',
        };
        setHealth(normalizedHealth);
        if (normalizedHealth.ok) {
          void fetch(INFO_ENDPOINT, {
            method: 'GET',
            credentials: 'omit',
            cache: 'no-store',
            redirect: 'manual',
          })
            .then(async (infoRes) => {
              if (infoRes.type === 'opaqueredirect' || infoRes.redirected) return;
              const infoCt = (infoRes.headers.get('content-type') || '').toLowerCase();
              if (infoRes.ok && infoCt.includes('application/json')) {
                const infoJson = (await infoRes.json().catch(() => null)) as InfoApiResponse | null;
                if (infoJson && typeof infoJson === 'object') {
                  setApiInfo(infoJson);
                }
              }
            })
            .catch(() => undefined);
        }
      } else {
        setHealth({
          status: contentType.includes('text/html') ? 'format_error' : res.ok ? 'ok' : 'unreachable',
          ok: contentType.includes('application/json') && res.ok,
          error_code: contentType.includes('text/html') ? 'UPSTREAM_HTML_RESPONSE' : undefined,
        });
      }
    } catch {
      setHealth({
        status: 'unreachable',
        ok: false,
      });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const normalizationSummary = useMemo(() => {
    if (!parsedTable) return null;
    return normalizeSeriesData(parsedTable.rows, {
      dateColumn,
      valueColumn,
      assetType,
      dateFormat,
      decimalFormat,
      aggregation,
      locale,
    });
  }, [parsedTable, dateColumn, valueColumn, assetType, dateFormat, decimalFormat, aggregation, locale]);

  const handleSelectAssetTile = (nextType: PrimaryResourceType) => {
    setAssetType(nextType);
    const tile = ASSET_TYPE_OPTIONS.find((o) => o.value === nextType);
    if (!unitTouched && tile) {
      setUnit(tile.suggestedUnit);
    }
    if (nextType !== 'reservoir') {
      setCapacity('');
    }
  };

  const processLoadedFile = useCallback(
    async (file: File | null) => {
      setFileError(null);
      setRequestError(null);
      setForecastResult(null);

      if (!file) {
        setSelectedFile(null);
        setFileBuffer(null);
        setParsedTable(null);
        return;
      }

      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
        setFileError(t.wizard.errUnsupportedFormat);
        return;
      }
      if (file.size === 0) {
        setFileError(t.wizard.errEmptyFile);
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setFileError(
          `${t.wizard.errTooLargePrefix} ${formatBytes(file.size)} ${t.wizard.errTooLargeSuffix}`,
        );
        return;
      }

      try {
        let parsed: ParsedTableResult;
        if (lower.endsWith('.xlsx')) {
          const buf = await file.arrayBuffer();
          setFileBuffer(buf);
          parsed = parseXlsxBuffer(buf, file.name, file.size);
        } else {
          const text = await file.text();
          setFileBuffer(null);
          parsed = parseCsvText(text, file.name, file.size);
        }

        if (parsed.headers.length < 2 || parsed.totalRowCount === 0) {
          setFileError(t.wizard.errColumnsMissing);
          return;
        }

        if (parsed.exceedsRowLimit) {
          setFileError(
            `${t.wizard.errTooManyRowsPrefix} ${parsed.totalRowCount} ${t.wizard.errTooManyRowsMiddle} ${MAX_SOURCE_ROWS} ${t.wizard.errTooManyRowsSuffix}`,
          );
          return;
        }

        const suggested = suggestColumns(parsed.headers);
        setSelectedFile(file);
        setParsedTable(parsed);
        setDateColumn(suggested.dateColumn);
        setValueColumn(suggested.valueColumn);
        setDateFormat('auto');
        setDecimalFormat('auto');
        setAggregation(null);
        setDataStatus('USER_PROVIDED_UNVERIFIED');
        setSourceDescription('USER_PROVIDED_UNVERIFIED');
        setSeriesId(sanitizeSeriesIdFromFilename(file.name));
      } catch {
        setFileError(t.wizard.errUnreadableFile);
      }
    },
    [t.wizard],
  );

  const handleSheetChange = (sheetName: string) => {
    if (!fileBuffer || !selectedFile) return;
    const parsed = parseXlsxBuffer(
      fileBuffer,
      selectedFile.name,
      selectedFile.size,
      sheetName,
    );
    const suggested = suggestColumns(parsed.headers);
    setParsedTable(parsed);
    setDateColumn(suggested.dateColumn);
    setValueColumn(suggested.valueColumn);
    setDateFormat('auto');
    setDecimalFormat('auto');
    setAggregation(null);
  };

  const handleLoadSample = useCallback(
    async (file: File, suggestedAsset: AssetType, suggestedUnit: string) => {
      const normalizedAsset: PrimaryResourceType =
        suggestedAsset === 'reservoir' || suggestedAsset === 'aquifer'
          ? suggestedAsset
          : 'river';
      setAssetType(normalizedAsset);
      setUnit(suggestedUnit);
      setUnitTouched(true);
      await processLoadedFile(file);
    },
    [processLoadedFile],
  );

  const buildCanonicalUploadFormData = useCallback((): FormData | null => {
    if (!normalizationSummary) {
      setRequestError({
        status: 400,
        message: t.wizard.errPendingNorm,
        coldStartPossible: false,
      });
      return null;
    }

    const built = buildForecastFormData({
      normalizationSummary,
      assetType,
      unit,
      seriesId,
      dataStatus,
      sourceDescription,
      aggregation,
      capacity,
    });

    if (!built.ok) {
      setRequestError({
        status: 400,
        errorCode: built.errorCode,
        message: getFormDataBuildErrorMessage(built.errorCode, locale),
        coldStartPossible: false,
      });
      return null;
    }

    return built.formData;
  }, [
    normalizationSummary,
    assetType,
    unit,
    seriesId,
    dataStatus,
    sourceDescription,
    aggregation,
    capacity,
    locale,
    t.wizard.errPendingNorm,
  ]);

  const executeForecast = useCallback(async () => {
    if (activeRequestRef.current || isSubmitting || isDownloadingZip) return;
    setRequestError(null);
    const fd = buildCanonicalUploadFormData();
    if (!fd) return;

    activeRequestRef.current = true;
    setIsSubmitting(true);
    setIsSlowWakeup(false);
    setLastFailedAction(null);

    const slowTimer = window.setTimeout(() => {
      setIsSlowWakeup(true);
    }, 6000);

    try {
      const res = await fetch(FORECAST_ENDPOINT, {
        method: 'POST',
        body: fd,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'manual',
      });

      const requestId = res.headers.get('x-basincast-request-id');
      const upstreamVersion = res.headers.get('x-basincast-upstream-version');
      const proxyMarker = res.headers.get('x-basincast-proxy');
      const contentType = (res.headers.get('content-type') || '').toLowerCase();

      if (
        res.type === 'opaqueredirect' ||
        res.redirected ||
        (res.status >= 300 && res.status < 400)
      ) {
        setRequestError({
          status: res.status || 302,
          errorCode: 'PROXY_ROUTING_OR_HTML_REDIRECT',
          requestId: requestId ?? undefined,
          apiVersion: upstreamVersion ?? undefined,
          redirectDetected: true,
          redirectStatus: res.status || 302,
          htmlSource: 'HTTP_OR_META_REDIRECT',
          htmlSourceDetail: getLocalizedHtmlSourceDetail(
            'HTTP_OR_META_REDIRECT',
            undefined,
            locale,
          ),
          message: t.execution.errBrowserRedirect,
          coldStartPossible: false,
        });
        setLastFailedAction('forecast');
        return;
      }

      let payload: unknown = null;
      let parseFailed = false;
      const rawText = await res.text().catch(() => '');

      if (contentType.includes('application/json')) {
        try {
          payload = JSON.parse(rawText);
        } catch {
          parseFailed = true;
        }
      }

      if (!res.ok) {
        if (parseFailed) {
          setRequestError({
            status: res.status,
            errorCode: 'UPSTREAM_MALFORMED_JSON',
            requestId: requestId ?? undefined,
            apiVersion: upstreamVersion ?? undefined,
            contentType: contentType || undefined,
            message: `HTTP ${res.status} ${t.execution.errMalformedJson}`,
            coldStartPossible: res.status === 502 || res.status === 503 || res.status === 504,
          });
        } else {
          const isHtml =
            contentType.includes('text/html') || rawText.trimStart().startsWith('<');
          const htmlClass = isHtml ? classifyHtmlResponse(rawText) : null;
          const htmlErrorCode = isHtml
            ? proxyMarker
              ? 'UPSTREAM_HTML_RESPONSE'
              : 'PROXY_ROUTING_OR_HTML_REDIRECT'
            : 'UPSTREAM_NON_JSON_RESPONSE';
          const fallbackObj =
            payload !== null
              ? payload
              : {
                  error_code: res.status === 429 ? 'API_BUSY' : htmlErrorCode,
                  content_type: contentType || undefined,
                  html_source: htmlClass?.htmlSource,
                  html_source_detail: htmlClass?.htmlSourceDetail,
                  detail:
                    res.status === 429
                      ? t.execution.errBusy429
                      : isHtml
                      ? proxyMarker
                        ? `${t.execution.errHtmlPrefix} (HTTP ${res.status}).`
                        : t.execution.errProxyRoutingHtml
                      : `${t.execution.errNonJson} (${contentType || 'no Content-Type'}, HTTP ${res.status}).`,
                };
          setRequestError(
            parseFastApiError(
              res.status,
              fallbackObj,
              { requestId, upstreamVersion },
              locale,
            ),
          );
        }
        setLastFailedAction('forecast');
        return;
      }

      if (!contentType.includes('application/json') || parseFailed) {
        const isHtml =
          contentType.includes('text/html') || rawText.trimStart().startsWith('<');
        const htmlClass = isHtml ? classifyHtmlResponse(rawText) : null;
        const localizedHtmlDetail = htmlClass
          ? getLocalizedHtmlSourceDetail(
              htmlClass.htmlSource,
              htmlClass.htmlSourceDetail,
              locale,
            )
          : undefined;
        setRequestError({
          status: res.status,
          errorCode: parseFailed
            ? 'UPSTREAM_MALFORMED_JSON'
            : isHtml
            ? proxyMarker
              ? 'UPSTREAM_HTML_RESPONSE'
              : 'PROXY_ROUTING_OR_HTML_REDIRECT'
            : 'UPSTREAM_NON_JSON_RESPONSE',
          requestId: requestId ?? undefined,
          apiVersion: upstreamVersion ?? undefined,
          contentType: contentType || undefined,
          htmlSource: htmlClass?.htmlSource,
          htmlSourceDetail: localizedHtmlDetail,
          message: parseFailed
            ? t.execution.err200BadJson
            : isHtml
            ? proxyMarker
              ? `${t.execution.err200Html} (HTTP ${res.status}).`
              : t.execution.errProxyRoutingHtml
            : `${t.execution.errUnexpectedFormat} (${contentType || 'no Content-Type'}).`,
          coldStartPossible: false,
        });
        setLastFailedAction('forecast');
        return;
      }

      const validation = validateForecastV11Response(payload);
      if (!validation.valid) {
        setRequestError({
          status: res.status,
          errorCode: validation.errorCode,
          requestId: requestId ?? undefined,
          apiVersion: upstreamVersion ?? health?.api_version ?? undefined,
          message: validation.message,
          invalidFields: validation.invalidFields,
          coldStartPossible: false,
        });
        setLastFailedAction('forecast');
        return;
      }

      setForecastResult(validation.data);
      if (assetType === 'reservoir' && capacity.trim()) {
        const capNum = Number(capacity.trim().replace(',', '.'));
        setSubmittedCapacity(Number.isFinite(capNum) && capNum > 0 ? capNum : null);
      } else {
        setSubmittedCapacity(null);
      }
      setActiveSection('results');
      void checkHealth();
    } catch {
      setRequestError({
        status: 0,
        errorCode: 'BROWSER_NETWORK_ERROR',
        message: t.execution.errNetworkLocal,
        coldStartPossible: true,
      });
      setLastFailedAction('forecast');
    } finally {
      window.clearTimeout(slowTimer);
      activeRequestRef.current = false;
      setIsSubmitting(false);
      setIsSlowWakeup(false);
    }
  }, [
    isSubmitting,
    isDownloadingZip,
    buildCanonicalUploadFormData,
    assetType,
    capacity,
    checkHealth,
    health?.api_version,
    locale,
    t.execution,
  ]);

  const executeZipDownload = useCallback(async () => {
    if (activeRequestRef.current || isSubmitting || isDownloadingZip || !forecastResult) {
      return;
    }
    setRequestError(null);
    const fd = buildCanonicalUploadFormData();
    if (!fd) return;

    activeRequestRef.current = true;
    setIsDownloadingZip(true);
    setLastFailedAction(null);

    try {
      const res = await fetch(FORECAST_DOWNLOAD_ENDPOINT, {
        method: 'POST',
        body: fd,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'manual',
      });

      const requestId = res.headers.get('x-basincast-request-id');
      const upstreamVersion = res.headers.get('x-basincast-upstream-version');
      const proxyMarker = res.headers.get('x-basincast-proxy');
      const contentType = (res.headers.get('content-type') || '').toLowerCase();

      if (
        res.type === 'opaqueredirect' ||
        res.redirected ||
        (res.status >= 300 && res.status < 400)
      ) {
        setRequestError({
          status: res.status || 302,
          errorCode: 'PROXY_ROUTING_OR_HTML_REDIRECT',
          requestId: requestId ?? undefined,
          apiVersion: upstreamVersion ?? undefined,
          redirectDetected: true,
          redirectStatus: res.status || 302,
          htmlSource: 'HTTP_OR_META_REDIRECT',
          htmlSourceDetail: getLocalizedHtmlSourceDetail(
            'HTTP_OR_META_REDIRECT',
            undefined,
            locale,
          ),
          message: t.execution.errBrowserRedirect,
          coldStartPossible: false,
        });
        setLastFailedAction('zip');
        return;
      }

      if (!res.ok) {
        let errBody: unknown = null;
        if (contentType.includes('application/json')) {
          errBody = await res.json().catch(() => null);
        } else {
          const text = await res.text().catch(() => '');
          const isHtml =
            contentType.includes('text/html') || text.trimStart().startsWith('<');
          const htmlClass = isHtml ? classifyHtmlResponse(text) : null;
          errBody = {
            error_code:
              res.status === 429
                ? 'API_BUSY'
                : isHtml
                ? proxyMarker
                  ? 'UPSTREAM_HTML_RESPONSE'
                  : 'PROXY_ROUTING_OR_HTML_REDIRECT'
                : 'UPSTREAM_ZIP_ERROR',
            content_type: contentType || undefined,
            html_source: htmlClass?.htmlSource,
            html_source_detail: htmlClass?.htmlSourceDetail,
            detail: isHtml
              ? proxyMarker
                ? `ZIP HTML error (HTTP ${res.status}).`
                : t.execution.errProxyRoutingHtml
              : text.trim() || undefined,
          };
        }
        setRequestError(
          parseFastApiError(res.status, errBody, { requestId, upstreamVersion }, locale),
        );
        setLastFailedAction('zip');
        return;
      }

      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        const isHtml = contentType.includes('text/html');
        const preview = isHtml ? await res.text().catch(() => '') : '';
        const htmlClass = isHtml ? classifyHtmlResponse(preview) : null;
        const localizedHtmlDetail = htmlClass
          ? getLocalizedHtmlSourceDetail(
              htmlClass.htmlSource,
              htmlClass.htmlSourceDetail,
              locale,
            )
          : undefined;
        setRequestError({
          status: res.status,
          errorCode: isHtml
            ? proxyMarker
              ? 'UPSTREAM_HTML_RESPONSE'
              : 'PROXY_ROUTING_OR_HTML_REDIRECT'
            : 'UPSTREAM_UNEXPECTED_JSON_INSTEAD_OF_ZIP',
          requestId: requestId ?? undefined,
          contentType: contentType || undefined,
          htmlSource: htmlClass?.htmlSource,
          htmlSourceDetail: localizedHtmlDetail,
          message: isHtml
            ? proxyMarker
              ? `${t.execution.err200Html} (HTTP ${res.status}).`
              : t.execution.errProxyRoutingHtml
            : `ZIP response returned ${contentType} instead of application/zip.`,
          coldStartPossible: false,
        });
        setLastFailedAction('zip');
        return;
      }

      const blob = await res.blob();
      const safeId = seriesId.trim().replace(/[^A-Za-z0-9._-]/g, '_') || 'Site_001';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `basincast_${safeId}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      setRequestError({
        status: 0,
        errorCode: 'BROWSER_NETWORK_ERROR',
        message: t.execution.errZipNetwork,
        coldStartPossible: true,
      });
      setLastFailedAction('zip');
    } finally {
      activeRequestRef.current = false;
      setIsDownloadingZip(false);
    }
  }, [
    isSubmitting,
    isDownloadingZip,
    forecastResult,
    buildCanonicalUploadFormData,
    seriesId,
    locale,
    t.execution,
  ]);

  const handleResetAll = () => {
    setActiveSection('forecast');
    setStage(1);
    setSelectedFile(null);
    setFileBuffer(null);
    setParsedTable(null);
    setFileError(null);
    setRequestError(null);
    setForecastResult(null);
    setAggregation(null);
    setDateFormat('auto');
    setDecimalFormat('auto');
    setUnitTouched(false);
    setAssetType('river');
    setUnit('m3/s');
    setCapacity('');
    setDataStatus('USER_PROVIDED_UNVERIFIED');
    setSourceDescription('USER_PROVIDED_UNVERIFIED');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const navigateTo = (section: AppSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedTile =
    ASSET_TYPE_OPTIONS.find((tile) => tile.value === assetType) ?? ASSET_TYPE_OPTIONS[0];
  const step1Ready = Boolean(parsedTable && selectedFile && unit.trim());

  const renderHealthIndicator = () => {
    if (healthLoading) {
      return (
        <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
          ○ {t.nav.healthChecking}
        </span>
      );
    }
    const detectedVersion = health?.api_version || health?.version;
    if (health?.ok && health.status === 'ok') {
      if (health.version_mismatch && detectedVersion) {
        return (
          <span className="text-xs font-mono text-amber-800 font-medium whitespace-nowrap">
            ▲ {t.nav.healthVersionMismatch} v{detectedVersion}
          </span>
        );
      }
      const verSuffix = detectedVersion ? ` · v${detectedVersion}` : '';
      return (
        <span className="text-xs font-mono text-teal-800 font-medium whitespace-nowrap">
          ● {t.nav.healthActive}
          {verSuffix}
        </span>
      );
    }
    if (health?.status === 'waking') {
      return (
        <span className="text-xs font-mono text-amber-800 font-medium whitespace-nowrap">
          ▲ {t.nav.healthWaking}
        </span>
      );
    }
    if (health?.status === 'format_error') {
      return (
        <span className="text-xs font-mono text-rose-800 font-medium whitespace-nowrap">
          ✖ {health.redirect_detected ? t.nav.healthRedirectError : t.nav.healthNonJsonError}
        </span>
      );
    }
    if (health?.status === 'unconfigured') {
      return (
        <span className="text-xs font-mono text-slate-600 font-medium whitespace-nowrap">
          {health.error_code === 'PROXY_POINTS_TO_FRONTEND'
            ? `✖ ${t.nav.healthPointsFrontend}`
            : health.error_code === 'PROXY_MISCONFIGURED_BASE_URL'
            ? `✖ ${t.nav.healthInvalidBase}`
            : `○ ${t.nav.healthUnconfigured}`}
        </span>
      );
    }
    return (
      <span className="text-xs font-mono text-rose-800 font-medium whitespace-nowrap">
        ✖ {t.nav.healthOffline}
      </span>
    );
  };

  const healthTooltip = useMemo(() => {
    if (!health) return t.nav.healthTooltipDefault;
    const parts: string[] = [
      `Status: ${health.status}`,
      health.upstream_status ? `HTTP upstream: ${health.upstream_status}` : '',
      health.content_type ? `Content-Type: ${health.content_type}` : '',
      typeof health.redirect_detected === 'boolean'
        ? `Redirect: ${health.redirect_detected ? `yes (${health.redirect_status ?? ''})` : 'no'}`
        : '',
      health.api_version ? `API v${health.api_version}` : '',
      health.engine_version ? `Engine v${health.engine_version}` : '',
      health.detail || '',
    ].filter(Boolean);
    return parts.join(' · ');
  }, [health, t.nav.healthTooltipDefault]);

  const navItems: Array<{ id: AppSection; label: string }> = [
    { id: 'home', label: t.nav.home },
    { id: 'forecast', label: t.nav.newForecast },
    { id: 'results', label: t.nav.results },
    { id: 'methodology', label: t.nav.methodology },
    { id: 'research', label: t.nav.research },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#fafbf9] text-slate-900">
      {/* Top Navigation Bar (3-zone layout, single-line nav items, clean ES/EN switcher) */}
      <header className="bg-white/95 border-b border-slate-200 sticky top-0 z-30 backdrop-blur-xs">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-teal-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700"
          >
            BasinCast
          </button>

          <nav
            aria-label={t.nav.ariaLabel}
            className="hidden md:flex items-center gap-6 overflow-x-auto"
          >
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-teal-800 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'results' && forecastResult && (
                    <span
                      aria-hidden="true"
                      className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-teal-700 align-middle"
                    />
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-teal-700 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* ES / EN Language Segmented Control (preserves all session state) */}
            <div
              role="group"
              aria-label={t.nav.languageSwitchAria}
              className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono"
            >
              <button
                type="button"
                aria-pressed={locale === 'es'}
                onClick={() => setLocale('es')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  locale === 'es'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ES
              </button>
              <button
                type="button"
                aria-pressed={locale === 'en'}
                onClick={() => setLocale('en')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  locale === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={() => void checkHealth()}
              disabled={healthLoading}
              title={healthTooltip}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors"
            >
              {renderHealthIndicator()}
              <RefreshCw
                className={`w-3 h-3 text-slate-500 ${healthLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={t.nav.ariaLabel}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {navItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-between ${
                    active
                      ? 'bg-teal-50 text-teal-900 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'results' && forecastResult && (
                    <span className="w-2 h-2 rounded-full bg-teal-700" aria-hidden="true" />
                  )}
                </button>
              );
            })}
            <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => void checkHealth()}
                disabled={healthLoading}
                className="inline-flex items-center gap-1.5 text-xs py-1"
              >
                {renderHealthIndicator()}
                <RefreshCw
                  className={`w-3 h-3 text-slate-500 ${healthLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* VIEW 1: HOMEPAGE */}
        {activeSection === 'home' && (
          <div className="space-y-8">
            <section className="relative overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-xs px-6 py-10 sm:px-10 sm:py-12">
              <svg
                aria-hidden="true"
                viewBox="0 0 900 320"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.06] text-teal-900"
                preserveAspectRatio="xMidYMid slice"
              >
                <path
                  d="M-40 220 C 140 160, 320 270, 520 190 C 700 120, 810 175, 940 120"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                />
                <path
                  d="M-40 255 C 160 195, 350 305, 550 225 C 720 155, 830 210, 940 155"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.25"
                />
                <path
                  d="M-40 185 C 120 125, 290 235, 490 155 C 670 85, 780 140, 940 85"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.15"
                />
                <path
                  d="M210 25 C 360 75, 520 15, 690 60 C 790 85, 860 45, 940 30"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1"
                />
              </svg>

              <div className="relative max-w-3xl space-y-5">
                <div className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900">
                  {t.home.brand}
                </div>

                <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight text-teal-900 [text-wrap:balance]">
                  {t.home.headline}
                </h1>

                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  {t.home.description}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => navigateTo('forecast')}
                    className="inline-flex items-center gap-2.5 min-h-[48px] px-7 py-3 text-sm sm:text-base font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl shadow-xs transition-colors"
                  >
                    <span>{t.home.startAnalysisCta}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('methodology')}
                    className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 hover:text-teal-800 hover:underline underline-offset-4 transition-colors"
                  >
                    {t.home.viewMethodologyCta}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('research')}
                    className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 hover:text-teal-800 hover:underline underline-offset-4 transition-colors"
                  >
                    {t.home.viewResearchCta}
                  </button>
                </div>
              </div>
            </section>

            {/* Three Hydrological Resources */}
            <section aria-labelledby="home-resources-heading" className="space-y-4">
              <div className="max-w-2xl">
                <h2 id="home-resources-heading" className="text-lg font-bold text-slate-900">
                  {t.home.resourcesHeading}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  {t.home.resourcesSubheading}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {ASSET_TYPE_OPTIONS.map((tile) => (
                  <button
                    key={tile.value}
                    type="button"
                    onClick={() => {
                      handleSelectAssetTile(tile.value);
                      navigateTo('forecast');
                    }}
                    className="text-left bg-white border border-slate-200 hover:border-teal-600 rounded-2xl p-5 space-y-3 transition-colors group"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-800 group-hover:bg-teal-700 group-hover:text-white transition-colors">
                        {renderResourceIcon(tile.value)}
                      </div>
                      <span className="text-xs font-mono text-slate-500">
                        {tile.unitOptions.join(' · ')}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {locale === 'en' ? tile.labelEn : tile.label}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                        {locale === 'en' ? tile.descriptionEn : tile.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 3-Step Workflow Preview */}
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {t.home.workflowPreviewHeading}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {t.home.workflowSteps.map((wf) => (
                  <div
                    key={wf.step}
                    className="border border-slate-200 bg-slate-50/60 rounded-xl p-4 space-y-1.5"
                  >
                    <div className="text-xs font-mono font-bold text-teal-800">{wf.step}</div>
                    <h3 className="text-sm font-bold text-slate-900">{wf.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{wf.detail}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Planning Context & Transient Privacy Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <h2 className="text-sm font-bold text-slate-900">{t.home.planningContextTitle}</h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {t.home.planningContextBody}
                </p>
              </section>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-teal-800 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-slate-900">{t.home.privacyHeading}</h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {t.home.privacyBody}
                  </p>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* VIEW 2: NEW FORECAST (3-STEP WORKFLOW) */}
        {activeSection === 'forecast' && (
          <div className="space-y-8">
            <nav aria-label={t.wizard.stepsAriaLabel}>
              <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { num: 1 as const, title: t.wizard.step1Title, desc: t.wizard.step1Subtitle },
                  { num: 2 as const, title: t.wizard.step2Title, desc: t.wizard.step2Subtitle },
                  { num: 3 as const, title: t.wizard.step3Title, desc: t.wizard.step3Subtitle },
                ].map((item) => {
                  const isCurrent = stage === item.num;
                  const isCompleted =
                    (item.num === 1 && stage > 1) ||
                    (item.num === 2 && stage > 2) ||
                    (item.num === 3 && Boolean(forecastResult));
                  const canJump =
                    item.num === 1 ||
                    (item.num === 2 && Boolean(parsedTable)) ||
                    (item.num === 3 &&
                      Boolean(normalizationSummary?.canProceedToForecast) &&
                      (normalizationSummary?.totalCalendarMonths ?? 0) >= 12);

                  return (
                    <li key={item.num}>
                      <button
                        type="button"
                        disabled={!canJump}
                        onClick={() => canJump && setStage(item.num)}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`w-full text-left flex items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-colors ${
                          isCurrent
                            ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                            : isCompleted
                            ? 'bg-teal-50/70 text-teal-950 border-teal-200 hover:bg-teal-100/70'
                            : 'bg-white text-slate-500 border-slate-200 disabled:opacity-60'
                        }`}
                      >
                        <div>
                          <div className="text-xs sm:text-sm font-bold">{item.title}</div>
                          <div
                            className={`text-[11px] ${
                              isCurrent ? 'text-teal-100' : 'text-slate-500'
                            }`}
                          >
                            {item.desc}
                          </div>
                        </div>
                        {isCompleted && !isCurrent && (
                          <Check className="w-4 h-4 text-teal-700 shrink-0" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            {/* STAGE 1: RESOURCE & UPLOAD */}
            {stage === 1 && (
              <div className="space-y-8">
                <section aria-labelledby="q1-heading" className="space-y-4">
                  <div>
                    <h1 id="q1-heading" className="text-lg sm:text-xl font-bold text-slate-900">
                      {t.wizard.step1Heading}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                      {t.wizard.step1Intro} {t.wizard.resourceTargetNote}
                    </p>
                  </div>

                  {/* Strictly 3 Hydrological Resources: River, Reservoir, Aquifer */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {ASSET_TYPE_OPTIONS.map((tile) => {
                      const selected = assetType === tile.value;
                      return (
                        <button
                          key={tile.value}
                          type="button"
                          onClick={() => handleSelectAssetTile(tile.value)}
                          aria-pressed={selected}
                          className={`text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 ${
                            selected
                              ? 'bg-white border-teal-700 ring-2 ring-teal-700/20 shadow-sm'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs'
                          }`}
                        >
                          <div
                            className={`p-2.5 rounded-lg shrink-0 ${
                              selected
                                ? 'bg-teal-700 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {renderResourceIcon(tile.value)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900">
                              {locale === 'en' ? tile.labelEn : tile.label}
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                              {locale === 'en' ? tile.descriptionEn : tile.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <label
                        htmlFor="step1-unit-input"
                        className="text-sm font-semibold text-slate-900 block"
                      >
                        {t.wizard.unitQuestionPrefix}{' '}
                        <span className="font-mono text-teal-800">
                          {unit.trim() || t.wizard.unitUnset}
                        </span>
                        ?
                      </label>
                      <p className="text-xs text-slate-600 mt-0.5">{t.wizard.unitHelp}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <input
                        id="step1-unit-input"
                        type="text"
                        value={unit}
                        onChange={(e) => {
                          setUnit(e.target.value);
                          setUnitTouched(true);
                        }}
                        placeholder={t.wizard.unitPlaceholder}
                        className="w-40 min-h-[40px] px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedTile.unitOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setUnit(opt);
                              setUnitTouched(true);
                            }}
                            className={`min-h-[34px] px-2.5 py-1 text-xs font-mono rounded-lg border transition-colors ${
                              unit === opt
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                <section aria-labelledby="q2-heading" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 id="q2-heading" className="text-lg font-bold text-slate-900">
                        {t.wizard.uploadHeading}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                        {t.wizard.uploadHelpCsvXlsx} {t.wizard.uploadMaxLimit}{' '}
                        {t.wizard.uploadExamplePrefix}{' '}
                        <code className="font-mono text-xs">2020-01-01,12.3</code>).
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowSampleModal(true)}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {t.wizard.viewSampleData}
                    </button>
                  </div>

                  <DataUploadGuide locale={locale} />

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const dropped = e.dataTransfer.files?.[0] ?? null;
                      void processLoadedFile(dropped);
                    }}
                    className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors bg-white ${
                      isDragging
                        ? 'border-teal-700 bg-teal-50/50'
                        : 'border-slate-300 hover:border-teal-600/70'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      id="step1-file-input"
                      type="file"
                      accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        void processLoadedFile(file);
                      }}
                      className="sr-only"
                    />

                    <div className="flex flex-col items-center gap-3 max-w-md mx-auto">
                      <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-800">
                        <FileUp className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <div className="space-y-1">
                        <div className="text-base font-bold text-slate-900">
                          {t.wizard.dropzoneTitle}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600">
                          {t.wizard.dropzonePrompt}{' '}
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="font-semibold text-teal-800 hover:text-teal-900 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                          >
                            {t.wizard.dropzoneBrowse}
                          </button>
                        </p>
                      </div>
                      <div className="text-xs font-mono text-slate-500">
                        {t.wizard.dropzoneHint}
                      </div>
                    </div>
                  </div>

                  {fileError && (
                    <div
                      role="alert"
                      className="border border-rose-200 bg-rose-50 rounded-xl p-4 text-xs sm:text-sm text-rose-900"
                    >
                      ✖ {fileError}
                    </div>
                  )}

                  {selectedFile && parsedTable && normalizationSummary && (
                    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
                        <div>
                          <div className="text-sm font-bold text-slate-900 font-mono">
                            {selectedFile.name}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                            <span>{formatBytes(selectedFile.size)}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {formatLocaleNumber(parsedTable.totalRowCount, locale, 0)}{' '}
                              {t.wizard.rowsReadLabel}
                            </span>
                            {normalizationSummary.periodStart && normalizationSummary.periodEnd && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {normalizationSummary.periodStart.slice(0, 7)} –{' '}
                                  {normalizationSummary.periodEnd.slice(0, 7)} (
                                  {normalizationSummary.totalCalendarMonths}{' '}
                                  {t.wizard.monthsCountUnit})
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            void processLoadedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.wizard.removeFile}</span>
                        </button>
                      </div>

                      {normalizationSummary.validObservationCount > 0 ? (
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-slate-700">
                            {t.wizard.previewHeading} (
                            {unit.trim() || t.wizard.unitUndefinedFallback})
                          </div>
                          <HydroChart
                            history={normalizationSummary.series}
                            unit={unit.trim() || 'value'}
                            compact
                            locale={locale}
                          />
                        </div>
                      ) : (
                        <p className="text-xs text-amber-800">▲ {t.wizard.pendingMappingNotice}</p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <span className="text-xs text-slate-500 font-mono">
                          {t.wizard.suggestedIdLabel}{' '}
                          <strong className="text-slate-800">{seriesId}</strong>
                        </span>

                        <button
                          type="button"
                          disabled={!step1Ready}
                          onClick={() => setStage(2)}
                          className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-xl shadow-xs transition-colors"
                        >
                          <span>{t.wizard.continueToReview}</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* STAGE 2: REVIEW & PREPARE */}
            {stage === 2 && parsedTable && normalizationSummary && (
              <NormalizationWizard
                parsed={parsedTable}
                assetType={assetType}
                unit={unit.trim() || 'unit'}
                dateColumn={dateColumn}
                valueColumn={valueColumn}
                dateFormat={dateFormat}
                decimalFormat={decimalFormat}
                aggregation={aggregation}
                summary={normalizationSummary}
                locale={locale}
                onChangeSheet={handleSheetChange}
                onChangeDateColumn={setDateColumn}
                onChangeValueColumn={setValueColumn}
                onChangeDateFormat={setDateFormat}
                onChangeDecimalFormat={setDecimalFormat}
                onChangeAggregation={setAggregation}
                onSwitchToAquifer={() => handleSelectAssetTile('aquifer')}
                onBack={() => setStage(1)}
                onContinue={() => {
                  setRequestError(null);
                  setStage(3);
                }}
              />
            )}

            {/* STAGE 3: RUN AUTOMATIC HORIZON FORECAST */}
            {stage === 3 && normalizationSummary && (
              <div className="space-y-6">
                {requestError && (
                  <div
                    role="alert"
                    className="border border-rose-200 bg-rose-50 rounded-2xl p-5 text-sm text-rose-900"
                  >
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0 space-y-2">
                        <h3 className="font-bold text-rose-950">
                          {requestError.errorCode === 'API_BUSY'
                            ? t.execution.errorBusyTitle
                            : requestError.coldStartPossible
                            ? t.execution.errorWakeupTitle
                            : requestError.errorCode === 'API_VERSION_MISMATCH'
                            ? t.execution.errorMismatchTitle
                            : t.execution.errorGenericTitle}
                        </h3>
                        <p className="text-xs sm:text-sm text-rose-800 leading-relaxed">
                          {requestError.message}
                        </p>
                        {requestError.htmlSourceDetail && (
                          <p className="text-xs font-mono text-rose-900 bg-white/70 border border-rose-200 rounded-lg px-3 py-1.5">
                            {t.execution.htmlDiagPrefix} ({requestError.htmlSource ?? 'HTML'}):{' '}
                            {requestError.htmlSourceDetail}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-rose-800">
                          {requestError.status > 0 && <span>HTTP {requestError.status}</span>}
                          {requestError.upstreamStatus !== undefined &&
                            requestError.upstreamStatus !== requestError.status && (
                              <span>Upstream HTTP {requestError.upstreamStatus}</span>
                            )}
                          {requestError.errorCode && <span>{requestError.errorCode}</span>}
                          {requestError.upstreamHostname && (
                            <span>{requestError.upstreamHostname}</span>
                          )}
                          {requestError.durationMs !== undefined && (
                            <span>{requestError.durationMs} ms</span>
                          )}
                          {requestError.apiVersion && <span>v{requestError.apiVersion}</span>}
                          {requestError.requestId && <span>id: {requestError.requestId}</span>}
                        </div>
                        {requestError.detailsList && requestError.detailsList.length > 0 && (
                          <ul className="list-disc list-inside text-xs font-mono text-rose-900 space-y-1">
                            {requestError.detailsList.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        )}
                        {requestError.invalidFields && requestError.invalidFields.length > 0 && (
                          <div className="text-xs font-mono text-rose-900 bg-white/70 border border-rose-200 rounded-lg px-3 py-2">
                            {t.execution.invalidFieldsPrefix}{' '}
                            {requestError.invalidFields.slice(0, 10).join(', ')}
                            {requestError.invalidFields.length > 10
                              ? ` (+${requestError.invalidFields.length - 10} ${t.execution.invalidFieldsMoreSuffix})`
                              : ''}
                          </div>
                        )}
                        <div className="pt-1 flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={isSubmitting || isDownloadingZip}
                            onClick={() => {
                              if (lastFailedAction === 'zip') {
                                void executeZipDownload();
                              } else {
                                void executeForecast();
                              }
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-50 rounded-xl transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{t.execution.retryButton}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void checkHealth()}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-rose-900 bg-white border border-rose-300 hover:bg-rose-100/60 rounded-xl transition-colors"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>{t.execution.checkHealthButton}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 sm:p-8 max-w-2xl mx-auto space-y-6">
                  <div className="border-b border-slate-200 pb-4 space-y-1.5">
                    <div className="text-xs font-mono text-teal-800">
                      {t.execution.confirmedSeriesPrefix} · {getAssetTypeLabel(assetType, locale)}{' '}
                      · {normalizationSummary.totalCalendarMonths} {t.wizard.monthsCountUnit} (
                      {unit})
                    </div>
                    <h1 className="text-xl font-bold text-slate-900">{t.execution.heading}</h1>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {t.execution.introPrefix}{' '}
                      <strong className="font-medium text-slate-800">
                        {apiInfo?.analysis_ceiling_months ?? 48} {t.execution.introCeiling}
                      </strong>{' '}
                      ({t.execution.introCriterion}{' '}
                      <code className="font-mono text-xs">
                        {apiInfo?.horizon_selection ?? 'AUTOMATIC_KGE_CONTIGUOUS'}
                      </code>
                      , {t.execution.introThreshold}{' '}
                      {formatExactNumber(apiInfo?.kge_threshold ?? 0.6, 2)}).
                    </p>
                  </div>

                  {/* Confirmed Series Summary Box */}
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4 font-mono tabular-nums">
                    <div>
                      <dt className="text-slate-500 font-sans">{t.execution.periodLabel}</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {normalizationSummary.periodStart?.slice(0, 7)} –{' '}
                        {normalizationSummary.periodEnd?.slice(0, 7)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-sans">{t.execution.validObsLabel}</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {normalizationSummary.validObservationCount} /{' '}
                        {normalizationSummary.totalCalendarMonths}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-sans">{t.execution.unitLabel}</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">{unit}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-sans">{t.execution.identifierLabel}</dt>
                      <dd
                        className="mt-0.5 font-semibold text-slate-900 truncate"
                        title={seriesId}
                      >
                        {seriesId}
                      </dd>
                    </div>
                  </dl>

                  {/* Optional Collapsed Advanced Metadata */}
                  <div className="border-t border-slate-200 pt-4">
                    <button
                      type="button"
                      onClick={() => setShowAdvanced((v) => !v)}
                      aria-expanded={showAdvanced}
                      className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900 py-1"
                    >
                      <span>
                        {t.execution.advancedToggle}
                        {assetType === 'reservoir' ? t.execution.advancedWithCapacitySuffix : ''})
                      </span>
                      {showAdvanced ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {showAdvanced && (
                      <div className="mt-4 space-y-4 pt-3 border-t border-slate-100">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label
                              htmlFor="adv-series-id"
                              className="block text-xs font-semibold text-slate-800 mb-1"
                            >
                              {t.execution.seriesIdLabel} (
                              <code className="font-mono font-normal">series_id</code>)
                            </label>
                            <input
                              id="adv-series-id"
                              type="text"
                              maxLength={101}
                              value={seriesId}
                              onChange={(e) => setSeriesId(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="adv-data-status"
                              className="block text-xs font-semibold text-slate-800 mb-1"
                            >
                              {t.execution.dataStatusLabel} (
                              <code className="font-mono font-normal">data_status</code>)
                            </label>
                            <select
                              id="adv-data-status"
                              value={dataStatus}
                              onChange={(e) => setDataStatus(e.target.value as DataStatus | '')}
                              className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                            >
                              {DATA_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {locale === 'en' ? opt.labelEn : opt.label} ({opt.value})
                                </option>
                              ))}
                              <option value="">{t.execution.dataStatusDefaultOption}</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="adv-source-desc"
                            className="block text-xs font-semibold text-slate-800 mb-1"
                          >
                            {t.execution.sourceDescLabel} (
                            <code className="font-mono font-normal">source_description</code>)
                          </label>
                          <input
                            id="adv-source-desc"
                            type="text"
                            maxLength={256}
                            value={sourceDescription}
                            onChange={(e) => setSourceDescription(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                          />
                        </div>

                        {assetType === 'reservoir' && (
                          <div>
                            <label
                              htmlFor="adv-capacity"
                              className="block text-xs font-semibold text-slate-800 mb-1"
                            >
                              {t.execution.capacityLabel} ({unit})
                            </label>
                            <input
                              id="adv-capacity"
                              type="number"
                              step="any"
                              min="0"
                              value={capacity}
                              onChange={(e) => setCapacity(e.target.value)}
                              placeholder={t.execution.capacityPlaceholder}
                              className="w-full min-h-[40px] px-3 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                            />
                            <p className="mt-1 text-[11px] text-slate-500">
                              {t.execution.capacityHelp}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Submit & Back */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setStage(2)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-xl transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>{t.execution.backToReview}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void executeForecast()}
                      className="inline-flex items-center justify-center gap-2 min-h-[46px] px-7 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-400 rounded-xl shadow-sm transition-colors"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{t.execution.calculatingStatus}</span>
                        </>
                      ) : (
                        <span>{t.execution.calculateForecast}</span>
                      )}
                    </button>
                  </div>

                  {isSubmitting && isSlowWakeup && (
                    <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 leading-relaxed">
                      ▲ {t.execution.slowWakeupNotice}
                    </p>
                  )}
                </section>
              </div>
            )}
          </div>
        )}

        {/* VIEW 3: RESULTS */}
        {activeSection === 'results' && (
          <div className="space-y-6">
            {forecastResult && normalizationSummary ? (
              <>
                {requestError && (
                  <div
                    role="alert"
                    className="border border-rose-200 bg-rose-50 rounded-2xl p-4 text-xs sm:text-sm text-rose-900 flex flex-wrap items-center justify-between gap-3"
                  >
                    <span>
                      <strong>{t.execution.errorGenericTitle}:</strong> {requestError.message}
                    </span>
                    <button
                      type="button"
                      onClick={() => void executeZipDownload()}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg"
                    >
                      {t.execution.retryButton}
                    </button>
                  </div>
                )}
                <ForecastDashboard
                  result={forecastResult}
                  normalizationSummary={normalizationSummary}
                  seriesId={seriesId}
                  assetType={assetType}
                  unit={unit}
                  capacity={submittedCapacity}
                  isDownloadingZip={isDownloadingZip}
                  isBusy={isSubmitting || isDownloadingZip}
                  locale={locale}
                  onDownloadZip={() => void executeZipDownload()}
                  onAnalyzeAnother={handleResetAll}
                />
              </>
            ) : (
              <section className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center max-w-xl mx-auto space-y-4">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                  {t.results.emptyTitle}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {t.results.emptyBody}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => navigateTo('forecast')}
                    className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors"
                  >
                    <span>{t.results.emptyCta}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* VIEW 4: METHODOLOGY */}
        {activeSection === 'methodology' && <MethodologySection locale={locale} />}

        {/* VIEW 5: RESEARCH / PUBLICATIONS */}
        {activeSection === 'research' && <ResearchSection locale={locale} />}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>{t.footer.leftText}</span>
          <span>{t.footer.privacyText}</span>
        </div>
      </footer>

      <SampleDataModal
        open={showSampleModal}
        locale={locale}
        onClose={() => setShowSampleModal(false)}
        onSelectSample={(file, suggestedAsset, suggestedUnit) =>
          void handleLoadSample(file, suggestedAsset, suggestedUnit)
        }
      />
    </div>
  );
}
