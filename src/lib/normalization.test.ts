import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  MAX_SOURCE_ROWS,
  excelSerialToYmd,
  normalizeSeriesData,
  parseCsvText,
  parseDateCell,
  parseNumericCell,
  parseXlsxBuffer,
  sanitizeSeriesIdFromFilename,
  suggestColumns,
} from './normalization.ts';
import {
  ASSET_TYPE_OPTIONS,
  DATA_STATUS_OPTIONS,
  formatModelName,
  getAssetTypeLabel,
  parseFastApiError,
  translateSupportReason,
  validateForecastV11Response,
} from '../types/forecast.ts';
import {
  TRANSLATIONS,
  formatLocaleMonthDate,
  formatLocaleNumber,
} from '../i18n/translations.ts';
import {
  FORECAST_ENDPOINT,
  FORMAT_TEMPLATE_CSV,
  buildForecastFormData,
  getFormDataBuildErrorMessage,
} from './requestPayload.ts';
import {
  classifyHtmlResponse,
  extractSafeHostname,
  inspectUpstreamRedirect,
  normalizeAndValidateBaseUrl,
  validateProxyFormFields,
} from '../../serverUtils.ts';
import {
  PROVISIONAL_EXPLORATION_KGE_THRESHOLD,
  classifyKgeHorizons,
} from './kgeClassification.ts';
import {
  getKgeCategoryTranslation,
  getKgeUiStrings,
} from '../i18n/kgeCategories.ts';
import type { ForecastApiResponse } from '../types/forecast.ts';

test('parseCsvText detects UTF-8 BOM and semicolon delimiter', () => {
  const csv = '\uFEFFfecha;caudal\n2020-01-01;12,3\n2020-02-01;14,5\n';
  const parsed = parseCsvText(csv, 'rio_jucar.csv', csv.length);
  assert.equal(parsed.hasBom, true);
  assert.equal(parsed.detectedDelimiter, ';');
  assert.deepEqual(parsed.headers, ['fecha', 'caudal']);
  assert.equal(parsed.totalRowCount, 2);

  const suggested = suggestColumns(parsed.headers);
  assert.equal(suggested.dateColumn, 'fecha');
  assert.equal(suggested.valueColumn, 'caudal');
});

test('432-month Júcar CSV normalizes cleanly to 432 monthly observations', () => {
  const lines = ['date,value'];
  for (let idx = 0; idx < 432; idx += 1) {
    const year = 1988 + Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    lines.push(`${year}-${String(month).padStart(2, '0')}-01,${(15 + (idx % 12)).toFixed(2)}`);
  }
  const csv = lines.join('\n');
  const parsed = parseCsvText(csv, 'jucar_432m.csv', csv.length);
  assert.equal(parsed.totalRowCount, 432);

  const norm = normalizeSeriesData(parsed.rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
  });

  assert.equal(norm.totalCalendarMonths, 432);
  assert.equal(norm.validObservationCount, 432);
  assert.equal(norm.missingMonthCount, 0);
  assert.equal(norm.needsAggregationConfirmation, false);
  assert.equal(norm.canProceedToForecast, true);
  assert.equal(norm.periodStart, '1988-01-01');
  assert.equal(norm.periodEnd, '2023-12-01');
});

test('fecha;caudal semicolon CSV with European dates and decimal comma normalizes to ISO date,value', () => {
  const csv = 'fecha;caudal\n15/01/2021;12,45\n15/02/2021;1.234,56\n';
  const parsed = parseCsvText(csv, 'caudal_eu.csv', csv.length);
  const norm = normalizeSeriesData(parsed.rows, {
    dateColumn: 'fecha',
    valueColumn: 'caudal',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
  });

  assert.equal(norm.canProceedToForecast, true);
  assert.equal(norm.canonicalCsv, 'date,value\n2021-01-01,12.45\n2021-02-01,1234.56');
});

test('parseNumericCell handles decimal comma, dot, EU thousands, US thousands, and rejects nonfinite strings', () => {
  assert.deepEqual(parseNumericCell('12.45', 'auto'), {
    kind: 'valid',
    value: 12.45,
    rawText: '12.45',
  });
  assert.deepEqual(parseNumericCell('12,45', 'auto'), {
    kind: 'valid',
    value: 12.45,
    rawText: '12,45',
  });
  assert.deepEqual(parseNumericCell('1.234,56', 'auto'), {
    kind: 'valid',
    value: 1234.56,
    rawText: '1.234,56',
  });
  assert.deepEqual(parseNumericCell('1,234.56', 'auto'), {
    kind: 'valid',
    value: 1234.56,
    rawText: '1,234.56',
  });

  // Never coerce invalid strings or non-finite values to zero
  assert.equal(parseNumericCell('N/A', 'auto').kind, 'invalid');
  assert.equal(parseNumericCell('NaN', 'auto').kind, 'invalid');
  assert.equal(parseNumericCell(Infinity, 'auto').kind, 'invalid');
  assert.equal(parseNumericCell('', 'auto').kind, 'blank');
});

test('normalizeSeriesData blocks ambiguous dates until user confirms DMY or MDY', () => {
  const rows = [
    { fecha: '03/04/2021', valor: '10.5' },
    { fecha: '05/06/2021', valor: '11.2' },
  ];

  const autoResult = normalizeSeriesData(rows, {
    dateColumn: 'fecha',
    valueColumn: 'valor',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
  });

  assert.equal(autoResult.needsDateFormatConfirmation, true);
  assert.equal(autoResult.canProceedToForecast, false);

  const dmyResult = normalizeSeriesData(rows, {
    dateColumn: 'fecha',
    valueColumn: 'valor',
    assetType: 'river',
    dateFormat: 'DMY',
    decimalFormat: 'auto',
    aggregation: null,
  });

  assert.equal(dmyResult.needsDateFormatConfirmation, false);
  assert.equal(dmyResult.canProceedToForecast, true);
  assert.equal(dmyResult.periodStart, '2021-04-01');
  assert.equal(dmyResult.periodEnd, '2021-06-01');
  assert.equal(dmyResult.missingMonthCount, 1); // 2021-05-01 missing
  assert.equal(dmyResult.series[1].isMissing, true);
  assert.equal(dmyResult.series[1].value, null);
  assert.equal(
    dmyResult.canonicalCsv,
    'date,value\n2021-04-01,10.5\n2021-05-01,\n2021-06-01,11.2',
  );
});

test('normalizeSeriesData requires explicit aggregation for duplicate or daily records', () => {
  const rows = [
    { date: '2022-01-05', value: '10' },
    { date: '2022-01-20', value: '20' },
    { date: '2022-02-15', value: '15' },
  ];

  const unconfirmed = normalizeSeriesData(rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
  });

  assert.equal(unconfirmed.needsAggregationConfirmation, true);
  assert.equal(unconfirmed.duplicateOrGroupedMonthCount, 1);
  assert.equal(unconfirmed.canProceedToForecast, false);

  const meanConfirmed = normalizeSeriesData(rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: 'mean',
  });
  assert.equal(meanConfirmed.canProceedToForecast, true);
  assert.equal(meanConfirmed.series[0].value, 15);

  const sumConfirmed = normalizeSeriesData(rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'reservoir',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: 'sum',
  });
  assert.equal(sumConfirmed.series[0].value, 30);

  const lastConfirmed = normalizeSeriesData(rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'reservoir',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: 'last',
  });
  assert.equal(lastConfirmed.series[0].value, 20);
});

test('normalizeSeriesData preserves missing months without zero fill and flags invalid rows', () => {
  const rows = [
    { date: '2021-01-01', value: '5.0' },
    { date: '2021-02-01', value: 'N/D' },
    { date: '2021-04-01', value: '7.5' },
  ];

  const result = normalizeSeriesData(rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
  });

  assert.equal(result.invalidValueCount, 1);
  assert.equal(result.totalCalendarMonths, 4);
  assert.equal(result.validObservationCount, 2);
  assert.equal(result.missingMonthCount, 2);
  assert.equal(result.series[1].value, null);
  assert.equal(result.series[2].value, null);
});

test('parseXlsxBuffer and excelSerialToYmd parse native Excel dates accurately', () => {
  const parts = excelSerialToYmd(43831);
  assert.deepEqual(parts, { year: 2020, month: 1, day: 1 });
  assert.equal(parseDateCell(43831, 'auto').monthKey, '2020-01-01');

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['fecha', 'nivel'],
    [new Date(2020, 0, 15), -2.4],
    [new Date(2020, 1, 15), -2.1],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Piezometria');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = parseXlsxBuffer(buf, 'acuifero.xlsx', buf.byteLength);
  assert.deepEqual(parsed.sheetNames, ['Piezometria']);
  assert.deepEqual(parsed.headers, ['fecha', 'nivel']);

  const norm = normalizeSeriesData(parsed.rows, {
    dateColumn: 'fecha',
    valueColumn: 'nivel',
    assetType: 'aquifer',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
  });
  assert.equal(norm.canProceedToForecast, true);
  assert.equal(norm.negativeValueCount, 2);
  assert.equal(norm.warnings.length, 0);
});

test('sanitizeSeriesIdFromFilename, MAX_SOURCE_ROWS, and API error formatting', () => {
  assert.equal(sanitizeSeriesIdFromFilename('Embalse del Júcar (hm3).csv'), 'Embalse_del_Jucar_hm3');
  assert.ok(sanitizeSeriesIdFromFilename('a'.repeat(150) + '.csv').length <= 101);

  const manyRows = Array.from({ length: MAX_SOURCE_ROWS + 1 }, (_, i) => ({
    date: `2020-${String((i % 12) + 1).padStart(2, '0')}-01`,
    value: '10',
  }));
  const res = normalizeSeriesData(manyRows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: 'mean',
  });
  assert.equal(res.canProceedToForecast, false);
  assert.ok(res.blockingReasons.some((r) => r.includes(String(MAX_SOURCE_ROWS))));

  assert.equal(parseFastApiError(401, null).coldStartPossible, false);
  assert.equal(parseFastApiError(413, null).status, 413);
  assert.equal(parseFastApiError(415, null).status, 415);
  assert.equal(parseFastApiError(429, null).status, 429);
  assert.equal(parseFastApiError(503, null).coldStartPossible, true);
  const valErr = parseFastApiError(422, { detail: [{ loc: ['body', 'unit'], msg: 'field required' }] });
  assert.deepEqual(valErr.detailsList, ['body → unit: field required']);
});

test('translateSupportReason distinguishes KGE_BELOW_THRESHOLD, INSUFFICIENT_*, and UNDEFINED_*', () => {
  const kgeLow = translateSupportReason('TEST_KGE_BELOW_THRESHOLD', 0.6);
  assert.equal(kgeLow.category, 'KGE_BELOW_THRESHOLD');
  assert.ok(kgeLow.explanation.includes('0.6'));

  const insuff = translateSupportReason('INSUFFICIENT_TEST_PAIRS', 0.6);
  assert.equal(insuff.category, 'INSUFFICIENT_EVIDENCE');

  const undef = translateSupportReason('UNDEFINED_TEST_KGE', 0.6);
  assert.equal(undef.category, 'UNDEFINED_METRIC');
});

test('validateForecastV11Response accepts valid v1.1.0 payload including zero supported horizon and null KGE', () => {
  const zeroSupportedPayload = {
    summary: {
      horizon_selection: 'AUTOMATIC_KGE_CONTIGUOUS',
      analysis_ceiling_months: 48,
      kge_threshold: 0.6,
      max_contiguous_supported_horizon_months: 0,
      first_unsupported_horizon: { month: 1, reason: 'TEST_KGE_BELOW_THRESHOLD' },
      n_supported_prediction_months: 0,
      n_planning_guidance_months: 2,
      issue_date: '2024-01-01',
      unit: 'm3/s',
      n_calendar_months: 48,
    },
    forecast: [
      {
        horizon_months: 1,
        target_date: '2024-02-01',
        predicted_value: 11.4,
        selected_model: 'persistence',
        forecast_phase: 'PLANNING_GUIDANCE',
        is_supported_prediction: false,
        is_planning_guidance: true,
        support_reason: 'TEST_KGE_BELOW_THRESHOLD',
        reliability_label: 'PLANNING_GUIDANCE',
      },
      {
        horizon_months: 2,
        target_date: '2024-03-01',
        predicted_value: 10.9,
        selected_model: 'ridge',
        forecast_phase: 'PLANNING_GUIDANCE',
        is_supported_prediction: false,
        is_planning_guidance: true,
        support_reason: 'OUTSIDE_CONTIGUOUS_SUPPORTED_HORIZON',
        reliability_label: 'PLANNING_GUIDANCE',
      },
    ],
    supported_forecast: [],
    planning_guidance: [
      {
        horizon_months: 1,
        target_date: '2024-02-01',
        predicted_value: 11.4,
        selected_model: 'persistence',
        forecast_phase: 'PLANNING_GUIDANCE',
        is_supported_prediction: false,
        is_planning_guidance: true,
        support_reason: 'TEST_KGE_BELOW_THRESHOLD',
        reliability_label: 'PLANNING_GUIDANCE',
      },
    ],
    metrics: [
      {
        horizon_months: 1,
        kge_validation: 0.51,
        kge: 0.42,
        quality_supported: false,
        support_reason: 'TEST_KGE_BELOW_THRESHOLD',
        within_contiguous_supported_horizon: false,
        n_validation_pairs: 12,
        n_test_pairs: 12,
        n_disjoint_origin_windows_proxy: 2,
        selected_model: 'persistence',
        rmse: 3.1,
        nse: 0.2,
        rmse_persistence: 3.1,
        rmse_seasonal: 3.4,
        rmse_skill_vs_persistence: 0,
        rmse_skill_vs_seasonal: 0.08,
        reliability_label: 'PLANNING_GUIDANCE',
      },
      {
        horizon_months: 2,
        kge_validation: null,
        kge: null,
        quality_supported: false,
        support_reason: 'INSUFFICIENT_TEST_PAIRS',
        within_contiguous_supported_horizon: false,
        n_validation_pairs: 6,
        n_test_pairs: 3,
        n_disjoint_origin_windows_proxy: 1,
        selected_model: 'ridge',
        rmse: null,
        nse: null,
        rmse_persistence: null,
        rmse_seasonal: null,
        rmse_skill_vs_persistence: null,
        rmse_skill_vs_seasonal: null,
        reliability_label: 'PLANNING_GUIDANCE',
      },
    ],
  };

  const validRes = validateForecastV11Response(zeroSupportedPayload);
  assert.equal(validRes.valid, true);

  const mixedPhasesPayload = {
    ...zeroSupportedPayload,
    summary: {
      ...zeroSupportedPayload.summary,
      max_contiguous_supported_horizon_months: 1,
      n_supported_prediction_months: 1,
      n_planning_guidance_months: 1,
    },
    forecast: [
      {
        ...zeroSupportedPayload.forecast[0],
        forecast_phase: 'PREDICTION',
        is_supported_prediction: true,
        is_planning_guidance: false,
        support_reason: 'SUPPORTED',
        reliability_label: 'SUPPORTED_PREDICTION',
      },
      zeroSupportedPayload.forecast[1],
    ],
    supported_forecast: [
      {
        ...zeroSupportedPayload.forecast[0],
        forecast_phase: 'PREDICTION',
        is_supported_prediction: true,
        is_planning_guidance: false,
        support_reason: 'SUPPORTED',
        reliability_label: 'SUPPORTED_PREDICTION',
      },
    ],
  };
  assert.equal(validateForecastV11Response(mixedPhasesPayload).valid, true);
});

test('validateForecastV11Response rejects deprecated v1 contracts and reports missing fields', () => {
  const deprecatedTopLevel = validateForecastV11Response({
    summary: {
      horizon_selection: 'AUTOMATIC_KGE_CONTIGUOUS',
      max_contiguous_supported_horizon_months: 6,
      issue_date: '2024-01-01',
      unit: 'm3/s',
    },
    forecast: [],
    recommended_forecast: [],
    supported_forecast: [],
    planning_guidance: [],
    metrics: [],
  });
  assert.equal(deprecatedTopLevel.valid, false);
  if (!deprecatedTopLevel.valid) {
    assert.equal(deprecatedTopLevel.errorCode, 'API_VERSION_MISMATCH');
  }

  const deprecatedPointField = validateForecastV11Response({
    summary: {
      horizon_selection: 'AUTOMATIC_KGE_CONTIGUOUS',
      max_contiguous_supported_horizon_months: 1,
      issue_date: '2024-01-01',
      unit: 'm3/s',
    },
    forecast: [
      {
        horizon_months: 1,
        target_date: '2024-02-01',
        predicted_value: 10,
        forecast_phase: 'PREDICTION',
        is_recommended: true,
      },
    ],
    supported_forecast: [],
    planning_guidance: [],
    metrics: [],
  });
  assert.equal(deprecatedPointField.valid, false);
  if (!deprecatedPointField.valid) {
    assert.equal(deprecatedPointField.errorCode, 'API_VERSION_MISMATCH');
  }

  const invalidShape = validateForecastV11Response({
    summary: {
      horizon_selection: 'MANUAL',
      max_contiguous_supported_horizon_months: -1,
    },
    forecast: [],
  });
  assert.equal(invalidShape.valid, false);
  if (!invalidShape.valid) {
    assert.ok(invalidShape.invalidFields.includes('supported_forecast'));
    assert.ok(invalidShape.invalidFields.includes('planning_guidance'));
    assert.ok(invalidShape.invalidFields.includes('metrics'));
  }
});

test('parseFastApiError extracts error_code, request_id, api_version and maps 401/503/HTML errors', () => {
  const unauth = parseFastApiError(
    401,
    { detail: 'Invalid API key' },
    { requestId: 'req-401', upstreamVersion: '1.1.0' },
  );
  assert.equal(unauth.status, 401);
  assert.equal(unauth.requestId, 'req-401');
  assert.equal(unauth.apiVersion, '1.1.0');
  assert.ok(unauth.message.includes('BASINCAST_API_KEY'));

  const htmlErr = parseFastApiError(
    502,
    {
      error_code: 'UPSTREAM_HTML_RESPONSE',
      request_id: 'req-html',
      upstream_status: 200,
      content_type: 'text/html; charset=utf-8',
      redirect_detected: false,
      config_status: {
        api_url_present: true,
        api_key_present: true,
        base_url_valid: true,
        points_to_frontend: false,
      },
      detail: 'HTML received instead of JSON',
    },
    { requestId: 'req-header' },
  );
  assert.equal(htmlErr.errorCode, 'UPSTREAM_HTML_RESPONSE');
  assert.equal(htmlErr.requestId, 'req-html');
  assert.equal(htmlErr.upstreamStatus, 200);
  assert.equal(htmlErr.contentType, 'text/html; charset=utf-8');
  assert.equal(htmlErr.redirectDetected, false);
  assert.equal(htmlErr.configStatus?.api_key_present, true);
  assert.equal(htmlErr.coldStartPossible, true);
});

test('normalizeAndValidateBaseUrl strips trailing slash and rejects invalid paths or frontend URLs', () => {
  const valid = normalizeAndValidateBaseUrl({
    rawUrl: 'https://basincast-engine.onrender.com///',
    apiKey: 'secret-value',
    requireKey: true,
    appUrl: 'https://ais-dev-example.run.app',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.apiUrl, 'https://basincast-engine.onrender.com');
    assert.equal(valid.configStatus.api_url_present, true);
    assert.equal(valid.configStatus.api_key_present, true);
  }

  for (const badPath of ['/health', '/docs', '/redoc', '/v1/info', '/v1/forecast', '/v1/forecast.zip']) {
    const res = normalizeAndValidateBaseUrl({
      rawUrl: `https://basincast-engine.onrender.com${badPath}`,
      apiKey: 'secret-value',
      requireKey: true,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.errorCode, 'PROXY_MISCONFIGURED_BASE_URL');
    }
  }

  const selfLocal = normalizeAndValidateBaseUrl({
    rawUrl: 'http://localhost:3000',
    apiKey: 'secret-value',
    requireKey: true,
  });
  assert.equal(selfLocal.ok, false);
  if (!selfLocal.ok) {
    assert.equal(selfLocal.errorCode, 'PROXY_POINTS_TO_FRONTEND');
    assert.equal(selfLocal.configStatus.points_to_frontend, true);
  }

  const selfAppUrl = normalizeAndValidateBaseUrl({
    rawUrl: 'https://ais-dev-2npkl42qmgdyvljlyu2xq6-334163038590.europe-west2.run.app',
    apiKey: 'secret-value',
    requireKey: true,
    appUrl: 'https://ais-dev-2npkl42qmgdyvljlyu2xq6-334163038590.europe-west2.run.app',
  });
  assert.equal(selfAppUrl.ok, false);
  if (!selfAppUrl.ok) {
    assert.equal(selfAppUrl.errorCode, 'PROXY_POINTS_TO_FRONTEND');
  }
});

test('inspectUpstreamRedirect flags 3xx redirects without leaking query params', () => {
  const redir = inspectUpstreamRedirect({
    status: 302,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'location'
          ? 'https://accounts.example.com/login?token=supersecret'
          : null,
    },
  });
  assert.equal(redir.redirectDetected, true);
  assert.equal(redir.redirectStatus, 302);
  assert.equal(redir.safeLocation, 'https://accounts.example.com/login');

  const normal = inspectUpstreamRedirect({
    status: 200,
    headers: { get: () => null },
  });
  assert.equal(normal.redirectDetected, false);
  assert.equal(normal.redirectStatus, null);
});

test('validateProxyFormFields enforces exact data_status/asset_type/aggregation enums and omits empty/null/undefined values', () => {
  for (const status of [
    'OBSERVED_REPORTED',
    'USER_PROVIDED_UNVERIFIED',
    'RECONSTRUCTED',
    'ESTIMATED',
    'SYNTHETIC_DEMO',
  ]) {
    const res = validateProxyFormFields({
      series_id: 'Site_001',
      asset_type: 'river',
      unit: 'm3/s',
      data_status: status,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.data_status, status);
    }
  }

  // Omitting or sending empty / literal 'undefined' / 'null' omits data_status and aggregation
  for (const blankVal of [undefined, '', '   ', 'undefined', 'null']) {
    const res = validateProxyFormFields({
      asset_type: 'river',
      unit: 'm3/s',
      data_status: blankVal,
      aggregation: blankVal,
      source_description: blankVal,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.data_status, undefined);
      assert.equal(res.data.aggregation, undefined);
      assert.equal(res.data.source_description, undefined);
    }
  }

  // Reject invalid data_status values such as old USER_UPLOAD_UNVERIFIED, lowercase, or Spanish labels
  for (const badStatus of [
    'USER_UPLOAD_UNVERIFIED',
    'user_provided_unverified',
    'Datos aportados por el usuario',
  ]) {
    const res = validateProxyFormFields({
      asset_type: 'river',
      unit: 'm3/s',
      data_status: badStatus,
    });
    assert.equal(res.ok, false);
  }

  // Validate exact asset_type and aggregation enums
  assert.equal(
    validateProxyFormFields({ asset_type: 'RIVER', unit: 'm3/s' }).ok,
    false,
  );
  assert.equal(
    validateProxyFormFields({ asset_type: 'river', unit: 'm3/s', aggregation: 'median' }).ok,
    false,
  );
  assert.equal(
    validateProxyFormFields({ asset_type: 'aquifer', unit: 'm', aggregation: 'mean' }).ok,
    true,
  );
});

function buildForecastFixture(
  maxSupported: number,
  metricDefs: Array<{
    h: number;
    kgeVal: number | null;
    kge: number | null;
    nVal?: number | null;
    nTest?: number | null;
    nWin?: number | null;
    reason?: string | null;
    qualitySupported?: boolean;
  }>,
  forecastHorizons?: number[],
): ForecastApiResponse {
  const horizons = forecastHorizons ?? metricDefs.map((m) => m.h);
  const forecast = horizons.map((h) => ({
    horizon_months: h,
    target_date: `2025-${String(((h - 1) % 12) + 1).padStart(2, '0')}-01`,
    predicted_value: 10 + h * 0.5,
    selected_model: 'ridge',
    forecast_phase: (h <= maxSupported ? 'PREDICTION' : 'PLANNING_GUIDANCE') as
      | 'PREDICTION'
      | 'PLANNING_GUIDANCE',
    is_supported_prediction: h <= maxSupported,
    is_planning_guidance: h > maxSupported,
    support_reason: h <= maxSupported ? 'SUPPORTED' : 'OUTSIDE_CONTIGUOUS_SUPPORTED_HORIZON',
    reliability_label: h <= maxSupported ? 'SUPPORTED_PREDICTION' : 'PLANNING_GUIDANCE',
  }));

  const metrics = metricDefs.map((m) => ({
    horizon_months: m.h,
    kge_validation: m.kgeVal,
    kge: m.kge,
    quality_supported: m.qualitySupported ?? m.h <= maxSupported,
    support_reason: m.reason ?? (m.h <= maxSupported ? 'SUPPORTED' : 'TEST_KGE_BELOW_THRESHOLD'),
    within_contiguous_supported_horizon: m.h <= maxSupported,
    n_validation_pairs: m.nVal !== undefined ? m.nVal : 12,
    n_test_pairs: m.nTest !== undefined ? m.nTest : 30,
    n_disjoint_origin_windows_proxy: m.nWin !== undefined ? m.nWin : 5,
    selected_model: 'ridge',
    rmse: 1.5,
    nse: 0.5,
    rmse_persistence: 2.0,
    rmse_seasonal: 2.1,
    rmse_skill_vs_persistence: 0.25,
    rmse_skill_vs_seasonal: 0.28,
    reliability_label: m.h <= maxSupported ? 'SUPPORTED_PREDICTION' : 'NOT_DEMONSTRATED',
  }));

  return {
    summary: {
      horizon_selection: 'AUTOMATIC_KGE_CONTIGUOUS',
      analysis_ceiling_months: 48,
      kge_threshold: 0.6,
      max_contiguous_supported_horizon_months: maxSupported,
      first_unsupported_horizon:
        maxSupported < horizons.length ? { month: maxSupported + 1, reason: 'TEST_KGE_BELOW_THRESHOLD' } : null,
      issue_date: '2024-12-01',
      unit: 'm3/s',
      n_calendar_months: 144,
    },
    forecast,
    supported_forecast: forecast.filter((f) => f.is_supported_prediction),
    planning_guidance: forecast.filter((f) => f.is_planning_guidance),
    metrics,
  };
}

test('classifyKgeHorizons separates continuous PREDICTION, EXPLORATION (>=0.30), and NOT_SUPPORTED without mutation', () => {
  const payload = buildForecastFixture(2, [
    { h: 1, kgeVal: 0.85, kge: 0.82 },
    { h: 2, kgeVal: 0.72, kge: 0.68 },
    // h+3 and h+4 qualify for EXPLORATION (both validation and test KGE >= 0.30 and sufficient stats)
    { h: 3, kgeVal: 0.55, kge: 0.48 },
    { h: 4, kgeVal: 0.30, kge: 0.31 },
    // h+5 fails validation KGE (< 0.30) -> NOT_SUPPORTED and ends continuity
    { h: 5, kgeVal: 0.28, kge: 0.58 },
    // h+6 rebounds above 0.60 -> MUST remain NOT_SUPPORTED due to continuous rule
    { h: 6, kgeVal: 0.78, kge: 0.79, qualitySupported: false, reason: 'OUTSIDE_CONTIGUOUS_SUPPORTED_HORIZON' },
  ]);

  const snapshot = structuredClone(payload);
  const res = classifyKgeHorizons(payload, 'es');

  // Original payload must never be modified
  assert.deepEqual(payload, snapshot);

  assert.equal(res.officialKgeThreshold, 0.6);
  assert.equal(res.provisionalExplorationThreshold, PROVISIONAL_EXPLORATION_KGE_THRESHOLD);
  assert.equal(res.predictionMonths, 2);
  assert.equal(res.explorationMonths, 2);
  assert.equal(res.notSupportedMonths, 2);
  assert.equal(res.exploratoryReachMonths, 4);
  assert.equal(res.firstExploratoryCutoff?.horizon_months, 5);
  assert.equal(res.firstExploratoryCutoff?.reasonCode, 'BELOW_EXPLORATION_THRESHOLD');

  assert.equal(res.byHorizon.get(1)?.category, 'PREDICTION');
  assert.equal(res.byHorizon.get(2)?.category, 'PREDICTION');
  assert.equal(res.byHorizon.get(3)?.category, 'EXPLORATION');
  assert.equal(res.byHorizon.get(4)?.category, 'EXPLORATION');
  assert.equal(res.byHorizon.get(5)?.category, 'NOT_SUPPORTED');
  assert.equal(res.byHorizon.get(6)?.category, 'NOT_SUPPORTED');
  assert.equal(res.byHorizon.get(6)?.reasonCode, 'AFTER_CONTINUOUS_CUTOFF');
});

test('classifyKgeHorizons handles zero PREDICTION months, INSUFFICIENT_EVIDENCE, and missing metrics gaps', () => {
  const payload = buildForecastFixture(
    0,
    [
      // h+1 starts directly in EXPLORATION
      { h: 1, kgeVal: 0.45, kge: 0.41, reason: 'TEST_KGE_BELOW_THRESHOLD' },
      // h+2 has high KGE but insufficient validation pairs -> INSUFFICIENT_EVIDENCE & halts exploration
      { h: 2, kgeVal: 0.85, kge: 0.88, nVal: 6, reason: 'INSUFFICIENT_VALIDATION_PAIRS' },
      // h+3 has high KGE & counts, stays NOT_SUPPORTED due to continuity
      { h: 3, kgeVal: 0.75, kge: 0.71, reason: 'TEST_KGE_BELOW_THRESHOLD' },
      // h+5 present, while h+4 metric is completely omitted
      { h: 5, kgeVal: 0.65, kge: 0.62, reason: 'TEST_KGE_BELOW_THRESHOLD' },
    ],
    [1, 2, 3, 4, 5],
  );

  const res = classifyKgeHorizons(payload, 'en');
  assert.equal(res.predictionMonths, 0);
  assert.equal(res.explorationMonths, 1);
  assert.equal(res.notSupportedMonths, 4);
  assert.equal(res.hasInsufficientEvidenceCut, true);
  assert.equal(res.firstExploratoryCutoff?.horizon_months, 2);
  assert.equal(res.firstExploratoryCutoff?.reasonCode, 'INSUFFICIENT_EVIDENCE');

  assert.equal(res.byHorizon.get(1)?.category, 'EXPLORATION');
  assert.equal(res.byHorizon.get(2)?.category, 'NOT_SUPPORTED');
  assert.equal(res.byHorizon.get(2)?.reasonCode, 'INSUFFICIENT_EVIDENCE');
  assert.equal(res.byHorizon.get(3)?.category, 'NOT_SUPPORTED');
  assert.equal(res.byHorizon.get(4)?.category, 'NOT_SUPPORTED');
  assert.equal(res.byHorizon.get(4)?.reasonCode, 'INSUFFICIENT_EVIDENCE');
  assert.equal(res.byHorizon.get(5)?.category, 'NOT_SUPPORTED');
});

test('KGE i18n dictionary exposes both es and en entries for all three categories', () => {
  for (const locale of ['es', 'en'] as const) {
    for (const cat of ['PREDICTION', 'EXPLORATION', 'NOT_SUPPORTED'] as const) {
      const entry = getKgeCategoryTranslation(cat, locale);
      assert.equal(entry.code, cat);
      assert.ok(entry.label.length > 0);
      assert.ok(entry.description.length > 0);
    }
    const ui = getKgeUiStrings(locale);
    assert.ok(ui.provisionalThresholdNote.includes('0.30'));
    assert.equal(ui.insufficientEvidenceCode, 'INSUFFICIENT_EVIDENCE');
  }
});

test('classifyHtmlResponse distinguishes AI Studio auth/startup, SPA fallback, redirect, and upstream HTML', () => {
  const aiStudioHtml =
    '<html><head><title>Sign in - Google Accounts</title></head><body>accounts.google.com</body></html>';
  assert.equal(
    classifyHtmlResponse(aiStudioHtml).htmlSource,
    'GOOGLE_AI_STUDIO_AUTH_OR_STARTUP',
  );

  const cookieCheckHtml =
    '<html><head><title>Cookie check</title><script src="/_aistudio-iframe.js?v=1"></script></head><body>/__cookie_check.html</body></html>';
  assert.equal(
    classifyHtmlResponse(cookieCheckHtml).htmlSource,
    'GOOGLE_AI_STUDIO_AUTH_OR_STARTUP',
  );

  const spaHtml =
    '<!doctype html><html><head><title>BasinCast</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>';
  assert.equal(classifyHtmlResponse(spaHtml).htmlSource, 'FRONTEND_SPA_FALLBACK');

  const metaRedirectHtml =
    '<html><head><meta http-equiv="refresh" content="0;url=/login"></head></html>';
  assert.equal(
    classifyHtmlResponse(metaRedirectHtml).htmlSource,
    'HTTP_OR_META_REDIRECT',
  );

  const upstreamGatewayHtml =
    '<!doctype html><html><body><h1>502 Bad Gateway</h1><p>Render edge</p></body></html>';
  assert.equal(
    classifyHtmlResponse(upstreamGatewayHtml).htmlSource,
    'UPSTREAM_HTML_PAGE',
  );
});

test('extractSafeHostname strips paths, ports/queries/credentials cleanly', () => {
  assert.equal(
    extractSafeHostname('https://user:pass@basincast-api.onrender.com:8443/v1?x=1'),
    'basincast-api.onrender.com',
  );
  assert.equal(extractSafeHostname('invalid-url'), null);
});

test('parseFastApiError maps HTTP 429 and UPSTREAM_RATE_LIMITED to API_BUSY and extracts safe diagnostics', () => {
  const busyFromEmpty = parseFastApiError(429, null);
  assert.equal(busyFromEmpty.status, 429);
  assert.equal(busyFromEmpty.errorCode, 'API_BUSY');
  assert.equal(busyFromEmpty.coldStartPossible, false);

  const busyFromProxy = parseFastApiError(429, {
    error_code: 'API_BUSY',
    upstream_hostname: 'basincast.onrender.com',
    duration_ms: 12,
    backend_started: false,
    backend_completed: false,
    detail: 'Worker busy',
  });
  assert.equal(busyFromProxy.errorCode, 'API_BUSY');
  assert.equal(busyFromProxy.upstreamHostname, 'basincast.onrender.com');
  assert.equal(busyFromProxy.durationMs, 12);
  assert.equal(busyFromProxy.backendStarted, false);
  assert.equal(busyFromProxy.backendCompleted, false);

  const htmlDiag = parseFastApiError(
    502,
    {
      error_code: 'UPSTREAM_HTML_RESPONSE',
      html_source: 'FRONTEND_SPA_FALLBACK',
      html_source_detail: 'SPA HTML',
      upstream_hostname: 'example.com',
      duration_ms: 85,
      backend_started: true,
      backend_completed: true,
    },
    undefined,
    'es',
  );
  assert.equal(htmlDiag.htmlSource, 'FRONTEND_SPA_FALLBACK');
  assert.ok(htmlDiag.htmlSourceDetail?.includes('index.html'));
  assert.equal(htmlDiag.upstreamHostname, 'example.com');
  assert.equal(htmlDiag.durationMs, 85);

  const htmlDiagEn = parseFastApiError(
    502,
    {
      error_code: 'UPSTREAM_HTML_RESPONSE',
      html_source: 'FRONTEND_SPA_FALLBACK',
      html_source_detail: 'SPA HTML',
    },
    undefined,
    'en',
  );
  assert.ok(htmlDiagEn.htmlSourceDetail?.includes('BasinCast frontend index.html'));
});

test('Zero-horizon valid edge case (San Joaquin-like) validates and classifies with 0 prediction months and null metrics', () => {
  const zeroHorizonAllNull = buildForecastFixture(
    0,
    [
      { h: 1, kgeVal: null, kge: null, nVal: 5, nTest: 4, reason: 'INSUFFICIENT_TEST_PAIRS' },
      { h: 2, kgeVal: 0.15, kge: -0.22, reason: 'TEST_KGE_BELOW_THRESHOLD' },
    ],
    [1, 2],
  );
  zeroHorizonAllNull.metrics[0].rmse = null;
  zeroHorizonAllNull.metrics[0].nse = null;

  const validated = validateForecastV11Response(zeroHorizonAllNull);
  assert.equal(validated.valid, true);
  if (validated.valid) {
    assert.equal(validated.data.supported_forecast.length, 0);
    assert.equal(validated.data.summary.max_contiguous_supported_horizon_months, 0);
    const classified = classifyKgeHorizons(validated.data, 'es');
    assert.equal(classified.predictionMonths, 0);
    assert.equal(classified.explorationMonths, 0);
    assert.equal(classified.notSupportedMonths, 2);
  }
});

test('Stage A: public resource selector exposes only river, reservoir, and aquifer with expected units and default provenance', () => {
  assert.deepEqual(
    ASSET_TYPE_OPTIONS.map((o) => o.value),
    ['river', 'reservoir', 'aquifer'],
  );

  const river = ASSET_TYPE_OPTIONS.find((o) => o.value === 'river');
  const reservoir = ASSET_TYPE_OPTIONS.find((o) => o.value === 'reservoir');
  const aquifer = ASSET_TYPE_OPTIONS.find((o) => o.value === 'aquifer');

  assert.equal(river?.suggestedUnit, 'm3/s');
  assert.ok(river?.unitOptions.includes('hm3/month'));
  assert.equal(reservoir?.suggestedUnit, 'hm3');
  assert.equal(aquifer?.suggestedUnit, 'm');
  assert.ok(aquifer?.unitOptions.includes('m NGF'));

  assert.equal(DATA_STATUS_OPTIONS[0].value, 'USER_PROVIDED_UNVERIFIED');
});

test('Stage B: bilingual labels, support reasons, model names, error parsing, and normalization messages support es and en', () => {
  assert.equal(getAssetTypeLabel('river', 'es'), 'Río');
  assert.equal(getAssetTypeLabel('river', 'en'), 'River');
  assert.equal(getAssetTypeLabel('reservoir', 'es'), 'Embalse');
  assert.equal(getAssetTypeLabel('reservoir', 'en'), 'Reservoir');
  assert.equal(getAssetTypeLabel('aquifer', 'es'), 'Acuífero');
  assert.equal(getAssetTypeLabel('aquifer', 'en'), 'Aquifer');

  assert.equal(
    formatModelName('persistence', 'es'),
    'persistence (Persistencia univariante directa)',
  );
  assert.equal(
    formatModelName('persistence', 'en'),
    'persistence (Direct univariate persistence)',
  );
  assert.equal(
    formatModelName('seasonal', 'es'),
    'seasonal (Referencia estacional univariante directa)',
  );
  assert.equal(
    formatModelName('seasonal', 'en'),
    'seasonal (Direct univariate seasonal reference)',
  );

  const esLow = translateSupportReason('TEST_KGE_BELOW_THRESHOLD', 0.6, 'es');
  const enLow = translateSupportReason('TEST_KGE_BELOW_THRESHOLD', 0.6, 'en');
  assert.ok(esLow.explanation.includes('umbral'));
  assert.ok(enLow.explanation.includes('threshold'));

  const esErr401 = parseFastApiError(401, null, undefined, 'es');
  const enErr401 = parseFastApiError(401, null, undefined, 'en');
  assert.ok(esErr401.message.includes('rechazada'));
  assert.ok(enErr401.message.includes('rejected'));

  const negRiverEs = normalizeSeriesData(
    [{ date: '2020-01-01', value: '-4.2' }],
    {
      dateColumn: 'date',
      valueColumn: 'value',
      assetType: 'river',
      dateFormat: 'auto',
      decimalFormat: 'auto',
      aggregation: null,
      locale: 'es',
    },
  );
  assert.ok(negRiverEs.warnings.some((w) => w.includes('Acuífero')));
  assert.equal(
    negRiverEs.warnings.some((w) => w.includes('Otra serie de agua')),
    false,
  );

  const negRiverEn = normalizeSeriesData(
    [{ date: '2020-01-01', value: '-4.2' }],
    {
      dateColumn: 'date',
      valueColumn: 'value',
      assetType: 'river',
      dateFormat: 'auto',
      decimalFormat: 'auto',
      aggregation: null,
      locale: 'en',
    },
  );
  assert.ok(negRiverEn.warnings.some((w) => w.includes('Aquifer')));

  const ambigEn = normalizeSeriesData(
    [{ date: '03/04/2021', value: '12.5' }],
    {
      dateColumn: 'date',
      valueColumn: 'value',
      assetType: 'river',
      dateFormat: 'auto',
      decimalFormat: 'auto',
      aggregation: null,
      locale: 'en',
    },
  );
  assert.ok(ambigEn.blockingReasons.some((b) => b.includes('Ambiguous dates')));

  assert.equal(formatLocaleNumber(1234.5, 'en', 1), '1,234.5');
  assert.ok(formatLocaleMonthDate('2024-03-01', 'en').includes('2024'));
  assert.ok(formatLocaleMonthDate('2024-03-01', 'es').includes('2024'));
});

test('Stage B/C: bilingual dictionary preserves required headlines, 5 nav links, and exact research citations/preprints', () => {
  assert.equal(TRANSLATIONS.es.home.brand, 'BASINCAST');
  assert.equal(TRANSLATIONS.en.home.brand, 'BASINCAST');
  assert.equal(
    TRANSLATIONS.es.home.headline,
    'Pronósticos hidrológicos con límites de fiabilidad transparentes.',
  );
  assert.equal(
    TRANSLATIONS.en.home.headline,
    'Hydrological forecasts with transparent reliability limits.',
  );

  for (const locale of ['es', 'en'] as const) {
    const t = TRANSLATIONS[locale];
    assert.ok(t.nav.home.length > 0);
    assert.ok(t.nav.newForecast.length > 0);
    assert.ok(t.nav.results.length > 0);
    assert.ok(t.nav.methodology.length > 0);
    assert.ok(t.nav.research.length > 0);

    assert.equal(t.research.publications.length, 3);
    assert.equal(t.research.publications[0].isPreprint, false);
    assert.equal(
      t.research.publications[0].url,
      'https://doi.org/10.1007/s40899-026-01362-4',
    );
    assert.equal(t.research.publications[1].isPreprint, true);
    assert.equal(
      t.research.publications[1].url,
      'https://www.researchsquare.com/article/rs-9726964/v1',
    );
    assert.equal(t.research.publications[2].isPreprint, true);
    assert.equal(
      t.research.publications[2].url,
      'https://www.researchsquare.com/article/rs-9847659/v1',
    );
  }
});

test('Task 1: buildForecastFormData produces identical API field names, machine values, endpoint, and CSV bytes in Spanish and English', async () => {
  const lines = ['date,value'];
  for (let idx = 0; idx < 60; idx += 1) {
    const year = 2019 + Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    lines.push(`${year}-${String(month).padStart(2, '0')}-01,${(12 + (idx % 12)).toFixed(1)}`);
  }
  const csv = lines.join('\n');
  const parsed = parseCsvText(csv, 'san_joaquin.csv', csv.length);

  const normEs = normalizeSeriesData(parsed.rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
    locale: 'es',
  });
  const normEn = normalizeSeriesData(parsed.rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
    locale: 'en',
  });

  assert.equal(normEs.canonicalCsv, normEn.canonicalCsv);
  assert.equal(FORECAST_ENDPOINT, '/api/forecast');

  const builtEs = buildForecastFormData({
    normalizationSummary: normEs,
    assetType: 'river',
    unit: 'm3/s',
    seriesId: 'San_Joaquin',
    dataStatus: 'USER_PROVIDED_UNVERIFIED',
    sourceDescription: 'USER_PROVIDED_UNVERIFIED',
    aggregation: null,
    capacity: '',
  });
  const builtEn = buildForecastFormData({
    normalizationSummary: normEn,
    assetType: 'river',
    unit: 'm3/s',
    seriesId: 'San_Joaquin',
    dataStatus: 'USER_PROVIDED_UNVERIFIED',
    sourceDescription: 'USER_PROVIDED_UNVERIFIED',
    aggregation: null,
    capacity: '',
  });

  assert.equal(builtEs.ok, true);
  assert.equal(builtEn.ok, true);
  if (builtEs.ok && builtEn.ok) {
    const entriesEs = Array.from(builtEs.formData.entries());
    const entriesEn = Array.from(builtEn.formData.entries());
    assert.deepEqual(
      entriesEs.map(([k]) => k),
      entriesEn.map(([k]) => k),
    );
    // aggregation must be omitted when null
    assert.equal(builtEs.formData.has('aggregation'), false);
    for (const key of [
      'series_id',
      'asset_type',
      'unit',
      'date_column',
      'value_column',
      'decimal_comma',
      'data_status',
      'source_description',
    ]) {
      assert.equal(builtEs.formData.get(key), builtEn.formData.get(key));
    }
    assert.equal(builtEs.formData.get('asset_type'), 'river');
    assert.equal(builtEs.formData.get('date_column'), 'date');
    assert.equal(builtEs.formData.get('value_column'), 'value');
    assert.equal(builtEs.formData.get('data_status'), 'USER_PROVIDED_UNVERIFIED');

    const fileEs = builtEs.formData.get('file') as File;
    const fileEn = builtEn.formData.get('file') as File;
    assert.equal(fileEs.name, fileEn.name);
    assert.equal(await fileEs.text(), await fileEn.text());
  }

  // When aggregation IS selected, exact enum is included
  const builtMean = buildForecastFormData({
    normalizationSummary: normEn,
    assetType: 'aquifer',
    unit: 'm NGF',
    seriesId: 'Montereau',
    dataStatus: 'USER_PROVIDED_UNVERIFIED',
    sourceDescription: '',
    aggregation: 'mean',
    capacity: '',
  });
  assert.equal(builtMean.ok, true);
  if (builtMean.ok) {
    assert.equal(builtMean.formData.get('asset_type'), 'aquifer');
    assert.equal(builtMean.formData.get('unit'), 'm NGF');
    assert.equal(builtMean.formData.get('aggregation'), 'mean');
  }

  // Invalid unit & insufficient (<12 months) historical data guards
  const badUnit = buildForecastFormData({
    normalizationSummary: normEn,
    assetType: 'river',
    unit: 'x'.repeat(65),
    seriesId: 'Site_001',
    dataStatus: 'USER_PROVIDED_UNVERIFIED',
    sourceDescription: '',
    aggregation: null,
    capacity: '',
  });
  assert.equal(badUnit.ok, false);
  if (!badUnit.ok) {
    assert.equal(badUnit.errorCode, 'INVALID_UNIT');
    assert.ok(getFormDataBuildErrorMessage(badUnit.errorCode, 'es').includes('64'));
    assert.ok(getFormDataBuildErrorMessage(badUnit.errorCode, 'en').includes('64'));
  }

  const shortParsed = parseCsvText(FORMAT_TEMPLATE_CSV, 'short.csv', FORMAT_TEMPLATE_CSV.length);
  const shortNorm = normalizeSeriesData(shortParsed.rows, {
    dateColumn: 'date',
    valueColumn: 'value',
    assetType: 'river',
    dateFormat: 'auto',
    decimalFormat: 'auto',
    aggregation: null,
  });
  const shortBuilt = buildForecastFormData({
    normalizationSummary: shortNorm,
    assetType: 'river',
    unit: 'm3/s',
    seriesId: 'Short',
    dataStatus: 'USER_PROVIDED_UNVERIFIED',
    sourceDescription: '',
    aggregation: null,
    capacity: '',
  });
  assert.equal(shortBuilt.ok, false);
  if (!shortBuilt.ok) {
    assert.equal(shortBuilt.errorCode, 'INSUFFICIENT_HISTORICAL_DATA');
    assert.ok(getFormDataBuildErrorMessage(shortBuilt.errorCode, 'es').includes('12'));
    assert.ok(getFormDataBuildErrorMessage(shortBuilt.errorCode, 'en').includes('12'));
  }
});

test('Task 3 & 4: bilingual upload guide, CSV format template, and localized error messages are complete', () => {
  assert.equal(TRANSLATIONS.es.uploadGuide.title, 'Cómo preparar tus datos');
  assert.equal(TRANSLATIONS.en.uploadGuide.title, 'How to prepare your data');
  assert.equal(FORMAT_TEMPLATE_CSV.split('\n')[0], 'date,value');
  assert.equal(FORMAT_TEMPLATE_CSV.split('\n').length, 5); // header + 4 example rows

  for (const locale of ['es', 'en'] as const) {
    const guide = TRANSLATIONS[locale].uploadGuide;
    assert.equal(guide.sections.length, 8);
    const fullText = JSON.stringify(guide);
    assert.ok(fullText.includes('5 MiB'));
    assert.ok(fullText.includes('date') && fullText.includes('value'));
    assert.ok(fullText.includes('12') && fullText.includes('59') && fullText.includes('60'));
    assert.ok(fullText.includes('mean') && fullText.includes('sum') && fullText.includes('last'));
    assert.ok(fullText.includes('m3/s') && fullText.includes('hm3') && fullText.includes('m NGF'));

    const htmlErrEsOrEn = parseFastApiError(
      502,
      {
        error_code: 'UPSTREAM_HTML_RESPONSE',
        upstream_status: 200,
        html_source: 'HTTP_OR_META_REDIRECT',
        detail: 'Spanish backend text',
      },
      undefined,
      locale,
    );
    assert.equal(htmlErrEsOrEn.errorCode, 'UPSTREAM_HTML_RESPONSE');
    // Must not present HTML error as a CSV data error and must match active locale
    if (locale === 'en') {
      assert.ok(htmlErrEsOrEn.message.includes('not a CSV/XLSX data format error'));
    } else {
      assert.ok(htmlErrEsOrEn.message.includes('no un error de formato de tus datos'));
    }

    const busyErr = parseFastApiError(
      429,
      { error_code: 'API_BUSY', detail: 'El motor está ocupado' },
      undefined,
      locale,
    );
    assert.equal(busyErr.errorCode, 'API_BUSY');
    if (locale === 'en') {
      assert.ok(busyErr.message.includes('Wait a few seconds'));
    }
  }
});





