import PapaImport from 'papaparse';
import * as XLSXImport from 'xlsx';
import type { AssetType } from '../types/forecast';

const Papa = (PapaImport as unknown as { default?: typeof PapaImport }).default ?? PapaImport;
const XLSX = (XLSXImport as unknown as { default?: typeof XLSXImport }).default ?? XLSXImport;

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_SOURCE_ROWS = 6000;

export type DateFormatPreference = 'auto' | 'YMD' | 'DMY' | 'MDY';
export type DecimalFormatPreference = 'auto' | 'dot' | 'comma' | 'eu_thousands' | 'us_thousands';
export type LocalAggregationMode = 'mean' | 'sum' | 'last';

export interface ParsedTableResult {
  fileName: string;
  fileSize: number;
  fileKind: 'csv' | 'xlsx';
  sheetNames: string[];
  selectedSheet: string;
  detectedDelimiter?: string;
  hasBom?: boolean;
  headers: string[];
  rows: Record<string, unknown>[];
  totalRowCount: number;
  exceedsRowLimit: boolean;
}

export interface ColumnSuggestion {
  dateColumn: string;
  valueColumn: string;
}

export interface NormalizationOptions {
  dateColumn: string;
  valueColumn: string;
  assetType: AssetType;
  dateFormat: DateFormatPreference;
  decimalFormat: DecimalFormatPreference;
  aggregation: LocalAggregationMode | null;
  locale?: 'es' | 'en';
}

export interface NormalizedMonthPoint {
  month: string; // YYYY-MM-01
  value: number | null; // null represents a genuinely missing month
  sourceCount: number;
  isMissing: boolean;
  isOutlier: boolean;
}

export interface RowIssue {
  rowNumber: number; // 1-based data row index (excluding header)
  rawDate: string;
  rawValue: string;
  reason: string;
}

export interface NormalizationSummary {
  periodStart: string | null;
  periodEnd: string | null;
  totalCalendarMonths: number;
  validObservationCount: number;
  missingMonthCount: number;
  duplicateOrGroupedMonthCount: number;
  groupedInputRowCount: number;
  invalidDateCount: number;
  invalidValueCount: number;
  blankValueCount: number;
  negativeValueCount: number;
  outlierCount: number;
  detectedFrequency: 'monthly' | 'submonthly' | 'irregular' | 'single';
  needsDateFormatConfirmation: boolean;
  dateAmbiguitySample: string | null;
  needsDecimalConfirmation: boolean;
  decimalAmbiguitySample: string | null;
  needsAggregationConfirmation: boolean;
  canProceedToForecast: boolean;
  blockingReasons: string[];
  warnings: string[];
  rowIssues: RowIssue[];
  series: NormalizedMonthPoint[];
  canonicalCsv: string;
}

export function sanitizeSeriesIdFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '');
  const sanitized = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_.-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 101);
  return sanitized || 'Site_001';
}

export function parseCsvText(
  rawText: string,
  fileName: string,
  fileSize: number,
): ParsedTableResult {
  const hasBom = rawText.charCodeAt(0) === 0xfeff;
  const cleanText = hasBom ? rawText.slice(1) : rawText;

  // Inspect first non-empty line to help detect ';' vs ',' cleanly
  const firstLine = cleanText.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const preferredDelimiter = semicolonCount > commaCount ? ';' : undefined;

  const parsed = Papa.parse<Record<string, unknown>>(cleanText, {
    header: true,
    skipEmptyLines: 'greedy',
    delimiter: preferredDelimiter,
    transformHeader: (h: string) => h.trim(),
  });

  const headers = (parsed.meta.fields ?? []).filter((h) => h.length > 0);
  const rows = parsed.data ?? [];
  const totalRowCount = rows.length;

  return {
    fileName,
    fileSize,
    fileKind: 'csv',
    sheetNames: [],
    selectedSheet: '',
    detectedDelimiter: parsed.meta.delimiter || preferredDelimiter || ',',
    hasBom,
    headers,
    rows,
    totalRowCount,
    exceedsRowLimit: totalRowCount > MAX_SOURCE_ROWS,
  };
}

export function parseXlsxBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  fileSize: number,
  requestedSheet?: string,
): ParsedTableResult {
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    cellNF: false,
    cellText: false,
  });

  const sheetNames = workbook.SheetNames;
  const selectedSheet =
    requestedSheet && sheetNames.includes(requestedSheet)
      ? requestedSheet
      : sheetNames[0] || '';

  if (!selectedSheet) {
    return {
      fileName,
      fileSize,
      fileKind: 'xlsx',
      sheetNames: [],
      selectedSheet: '',
      headers: [],
      rows: [],
      totalRowCount: 0,
      exceedsRowLimit: false,
    };
  }

  const sheet = workbook.Sheets[selectedSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  if (matrix.length === 0) {
    return {
      fileName,
      fileSize,
      fileKind: 'xlsx',
      sheetNames,
      selectedSheet,
      headers: [],
      rows: [],
      totalRowCount: 0,
      exceedsRowLimit: false,
    };
  }

  const rawHeaders = (matrix[0] ?? []).map((cell, idx) => {
    const s = String(cell ?? '').trim();
    return s || `Col_${idx + 1}`;
  });

  const dataMatrix = matrix.slice(1).filter((row) =>
    Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''),
  );

  const rows: Record<string, unknown>[] = dataMatrix.map((row) => {
    const record: Record<string, unknown> = {};
    rawHeaders.forEach((h, idx) => {
      record[h] = row[idx] ?? '';
    });
    return record;
  });

  return {
    fileName,
    fileSize,
    fileKind: 'xlsx',
    sheetNames,
    selectedSheet,
    headers: rawHeaders,
    rows,
    totalRowCount: rows.length,
    exceedsRowLimit: rows.length > MAX_SOURCE_ROWS,
  };
}

export function suggestColumns(headers: string[]): ColumnSuggestion {
  const normalized = headers.map((h) => ({
    original: h,
    lower: h
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim(),
  }));

  const datePriority = [
    'date',
    'fecha',
    'mes',
    'month',
    'periodo',
    'period',
    'fecha_mes',
    'timestamp',
    'time',
    'año_mes',
    'anio_mes',
  ];

  const valuePriority = [
    'value',
    'valor',
    'caudal',
    'flow',
    'nivel',
    'level',
    'volumen',
    'volume',
    'almacenamiento',
    'storage',
    'demanda',
    'demand',
    'suministro',
    'supply',
    'hm3',
    'm3s',
    'm3_s',
    'q',
  ];

  let dateColumn = '';
  for (const candidate of datePriority) {
    const exact = normalized.find((h) => h.lower === candidate);
    if (exact) {
      dateColumn = exact.original;
      break;
    }
  }
  if (!dateColumn) {
    const partial = normalized.find((h) =>
      datePriority.some((kw) => h.lower.includes(kw)),
    );
    dateColumn = partial?.original || headers[0] || '';
  }

  let valueColumn = '';
  for (const candidate of valuePriority) {
    const exact = normalized.find(
      (h) => h.original !== dateColumn && h.lower === candidate,
    );
    if (exact) {
      valueColumn = exact.original;
      break;
    }
  }
  if (!valueColumn) {
    const partial = normalized.find(
      (h) =>
        h.original !== dateColumn &&
        valuePriority.some((kw) => h.lower.includes(kw)),
    );
    valueColumn =
      partial?.original ||
      headers.find((h) => h !== dateColumn) ||
      headers[0] ||
      '';
  }

  return { dateColumn, valueColumn };
}

export function excelSerialToYmd(serial: number): { year: number; month: number; day: number } | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) {
    return null;
  }
  const intSerial = Math.floor(serial);
  if (intSerial === 60) {
    // Excel 1900 leap-year bug (1900-02-29 does not exist)
    return null;
  }
  const baseUtc =
    intSerial < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  const dt = new Date(baseUtc + intSerial * 86_400_000);
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export interface ParsedDateResult {
  kind: 'valid' | 'ambiguous' | 'invalid';
  year?: number;
  month?: number;
  day?: number;
  monthKey?: string; // YYYY-MM-01
  rawText: string;
}

export function parseDateCell(
  raw: unknown,
  preference: DateFormatPreference,
): ParsedDateResult {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      return { kind: 'invalid', rawText: '' };
    }
    const year = raw.getFullYear();
    const month = raw.getMonth() + 1;
    const day = raw.getDate();
    if (!isValidCalendarDate(year, month, day)) {
      return { kind: 'invalid', rawText: raw.toISOString() };
    }
    return {
      kind: 'valid',
      year,
      month,
      day,
      monthKey: `${year}-${String(month).padStart(2, '0')}-01`,
      rawText: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const excelDate = excelSerialToYmd(raw);
    if (excelDate && isValidCalendarDate(excelDate.year, excelDate.month, excelDate.day)) {
      return {
        kind: 'valid',
        ...excelDate,
        monthKey: `${excelDate.year}-${String(excelDate.month).padStart(2, '0')}-01`,
        rawText: String(raw),
      };
    }
    return { kind: 'invalid', rawText: String(raw) };
  }

  const text = String(raw ?? '').trim();
  if (!text) {
    return { kind: 'invalid', rawText: '' };
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoFull = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoFull) {
    const y = Number(isoFull[1]);
    const m = Number(isoFull[2]);
    const d = Number(isoFull[3]);
    if (isValidCalendarDate(y, m, d)) {
      return {
        kind: 'valid',
        year: y,
        month: m,
        day: d,
        monthKey: `${y}-${String(m).padStart(2, '0')}-01`,
        rawText: text,
      };
    }
    return { kind: 'invalid', rawText: text };
  }

  // ISO YYYY-MM or YYYY/MM
  const isoMonth = text.match(/^(\d{4})[-/](\d{1,2})$/);
  if (isoMonth) {
    const y = Number(isoMonth[1]);
    const m = Number(isoMonth[2]);
    if (isValidCalendarDate(y, m, 1)) {
      return {
        kind: 'valid',
        year: y,
        month: m,
        day: 1,
        monthKey: `${y}-${String(m).padStart(2, '0')}-01`,
        rawText: text,
      };
    }
    return { kind: 'invalid', rawText: text };
  }

  // Slash/dash NN/NN/YYYY or NN-NN-YYYY
  const dmyOrMdy = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s.*)?$/);
  if (dmyOrMdy) {
    const first = Number(dmyOrMdy[1]);
    const second = Number(dmyOrMdy[2]);
    const year = Number(dmyOrMdy[3]);

    if (preference === 'DMY') {
      if (isValidCalendarDate(year, second, first)) {
        return {
          kind: 'valid',
          year,
          month: second,
          day: first,
          monthKey: `${year}-${String(second).padStart(2, '0')}-01`,
          rawText: text,
        };
      }
      return { kind: 'invalid', rawText: text };
    }

    if (preference === 'MDY') {
      if (isValidCalendarDate(year, first, second)) {
        return {
          kind: 'valid',
          year,
          month: first,
          day: second,
          monthKey: `${year}-${String(first).padStart(2, '0')}-01`,
          rawText: text,
        };
      }
      return { kind: 'invalid', rawText: text };
    }

    // preference === 'auto' or 'YMD'
    const validDmy = isValidCalendarDate(year, second, first);
    const validMdy = isValidCalendarDate(year, first, second);

    if (validDmy && validMdy && first !== second) {
      return { kind: 'ambiguous', rawText: text };
    }
    if (validDmy && !validMdy) {
      return {
        kind: 'valid',
        year,
        month: second,
        day: first,
        monthKey: `${year}-${String(second).padStart(2, '0')}-01`,
        rawText: text,
      };
    }
    if (validMdy && !validDmy) {
      return {
        kind: 'valid',
        year,
        month: first,
        day: second,
        monthKey: `${year}-${String(first).padStart(2, '0')}-01`,
        rawText: text,
      };
    }
    if (validDmy && validMdy && first === second) {
      return {
        kind: 'valid',
        year,
        month: second,
        day: first,
        monthKey: `${year}-${String(second).padStart(2, '0')}-01`,
        rawText: text,
      };
    }
    return { kind: 'invalid', rawText: text };
  }

  return { kind: 'invalid', rawText: text };
}

export interface ParsedNumberResult {
  kind: 'valid' | 'blank' | 'ambiguous' | 'invalid';
  value?: number;
  rawText: string;
}

export function parseNumericCell(
  raw: unknown,
  preference: DecimalFormatPreference,
): ParsedNumberResult {
  if (raw === null || raw === undefined) {
    return { kind: 'blank', rawText: '' };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { kind: 'invalid', rawText: String(raw) };
    }
    return { kind: 'valid', value: raw, rawText: String(raw) };
  }

  const trimmed = String(raw).trim();
  if (!trimmed) {
    return { kind: 'blank', rawText: '' };
  }

  // Strip optional leading + and preserve leading -
  const compact = trimmed.replace(/\s+/g, '');
  if (!/^[+-]?[0-9.,]+(?:[eE][+-]?\d+)?$/.test(compact)) {
    return { kind: 'invalid', rawText: trimmed };
  }

  // Scientific notation with dot
  if (/[eE]/.test(compact)) {
    const normalized = compact.replace(',', '.');
    const num = Number(normalized);
    return Number.isFinite(num)
      ? { kind: 'valid', value: num, rawText: trimmed }
      : { kind: 'invalid', rawText: trimmed };
  }

  const hasDot = compact.includes('.');
  const hasComma = compact.includes(',');

  if (preference === 'dot') {
    if (hasComma && !hasDot) return { kind: 'invalid', rawText: trimmed };
    const clean = hasComma ? compact.replace(/,/g, '') : compact;
    const num = Number(clean);
    return Number.isFinite(num)
      ? { kind: 'valid', value: num, rawText: trimmed }
      : { kind: 'invalid', rawText: trimmed };
  }

  if (preference === 'comma') {
    if (hasDot && !hasComma) return { kind: 'invalid', rawText: trimmed };
    const clean = (hasDot ? compact.replace(/\./g, '') : compact).replace(',', '.');
    const num = Number(clean);
    return Number.isFinite(num)
      ? { kind: 'valid', value: num, rawText: trimmed }
      : { kind: 'invalid', rawText: trimmed };
  }

  if (preference === 'eu_thousands') {
    // 1.234,56 -> 1234.56
    if (/^[+-]?\d{1,3}(?:\.\d{3})*(?:,\d+)?$/.test(compact) || /^[+-]?\d+(?:,\d+)?$/.test(compact)) {
      const num = Number(compact.replace(/\./g, '').replace(',', '.'));
      return Number.isFinite(num)
        ? { kind: 'valid', value: num, rawText: trimmed }
        : { kind: 'invalid', rawText: trimmed };
    }
    return { kind: 'invalid', rawText: trimmed };
  }

  if (preference === 'us_thousands') {
    // 1,234.56 -> 1234.56
    if (/^[+-]?\d{1,3}(?:,\d{3})*(?:\.\d+)?$/.test(compact) || /^[+-]?\d+(?:\.\d+)?$/.test(compact)) {
      const num = Number(compact.replace(/,/g, ''));
      return Number.isFinite(num)
        ? { kind: 'valid', value: num, rawText: trimmed }
        : { kind: 'invalid', rawText: trimmed };
    }
    return { kind: 'invalid', rawText: trimmed };
  }

  // preference === 'auto'
  if (!hasDot && !hasComma) {
    const num = Number(compact);
    return Number.isFinite(num)
      ? { kind: 'valid', value: num, rawText: trimmed }
      : { kind: 'invalid', rawText: trimmed };
  }

  if (hasDot && hasComma) {
    const lastDot = compact.lastIndexOf('.');
    const lastComma = compact.lastIndexOf(',');
    if (lastComma > lastDot) {
      // European 1.234,56
      if (/^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/.test(compact)) {
        const num = Number(compact.replace(/\./g, '').replace(',', '.'));
        return Number.isFinite(num)
          ? { kind: 'valid', value: num, rawText: trimmed }
          : { kind: 'invalid', rawText: trimmed };
      }
      return { kind: 'invalid', rawText: trimmed };
    } else {
      // US 1,234.56
      if (/^[+-]?\d{1,3}(?:,\d{3})+\.\d+$/.test(compact)) {
        const num = Number(compact.replace(/,/g, ''));
        return Number.isFinite(num)
          ? { kind: 'valid', value: num, rawText: trimmed }
          : { kind: 'invalid', rawText: trimmed };
      }
      return { kind: 'invalid', rawText: trimmed };
    }
  }

  if (hasComma) {
    const parts = compact.split(',');
    if (parts.length > 2) {
      // Multiple commas like 1,234,567 -> US thousands
      if (/^[+-]?\d{1,3}(?:,\d{3})+$/.test(compact)) {
        const num = Number(compact.replace(/,/g, ''));
        return Number.isFinite(num)
          ? { kind: 'valid', value: num, rawText: trimmed }
          : { kind: 'invalid', rawText: trimmed };
      }
      return { kind: 'invalid', rawText: trimmed };
    }
    // Single comma: 12,45 vs 1,234
    const num = Number(compact.replace(',', '.'));
    return Number.isFinite(num)
      ? { kind: 'valid', value: num, rawText: trimmed }
      : { kind: 'invalid', rawText: trimmed };
  }

  // Only dot
  const dotParts = compact.split('.');
  if (dotParts.length > 2) {
    // Multiple dots like 1.234.567 -> European thousands
    if (/^[+-]?\d{1,3}(?:\.\d{3})+$/.test(compact)) {
      const num = Number(compact.replace(/\./g, ''));
      return Number.isFinite(num)
        ? { kind: 'valid', value: num, rawText: trimmed }
        : { kind: 'invalid', rawText: trimmed };
    }
    return { kind: 'invalid', rawText: trimmed };
  }

  const num = Number(compact);
  return Number.isFinite(num)
    ? { kind: 'valid', value: num, rawText: trimmed }
    : { kind: 'invalid', rawText: trimmed };
}

function generateMonthlyGrid(startMonth: string, endMonth: string): string[] {
  const [sy, sm] = startMonth.split('-').map(Number);
  const [ey, em] = endMonth.split('-').map(Number);
  const months: string[] = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 12000) {
    months.push(`${y}-${String(m).padStart(2, '0')}-01`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return months;
}

function computeQuantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function normalizeSeriesData(
  rows: Record<string, unknown>[],
  options: NormalizationOptions,
): NormalizationSummary {
  const isEn = options.locale === 'en';
  const rowIssues: RowIssue[] = [];
  const blockingReasons: string[] = [];
  const warnings: string[] = [];

  if (!options.dateColumn || !options.valueColumn) {
    return {
      periodStart: null,
      periodEnd: null,
      totalCalendarMonths: 0,
      validObservationCount: 0,
      missingMonthCount: 0,
      duplicateOrGroupedMonthCount: 0,
      groupedInputRowCount: 0,
      invalidDateCount: 0,
      invalidValueCount: 0,
      blankValueCount: 0,
      negativeValueCount: 0,
      outlierCount: 0,
      detectedFrequency: 'single',
      needsDateFormatConfirmation: false,
      dateAmbiguitySample: null,
      needsDecimalConfirmation: false,
      decimalAmbiguitySample: null,
      needsAggregationConfirmation: false,
      canProceedToForecast: false,
      blockingReasons: [
        isEn
          ? 'Select both the date column and numeric value column before continuing.'
          : 'Selecciona las columnas de fecha y valor antes de continuar.',
      ],
      warnings: [],
      rowIssues: [],
      series: [],
      canonicalCsv: 'date,value\n',
    };
  }

  if (rows.length > MAX_SOURCE_ROWS) {
    blockingReasons.push(
      isEn
        ? `The file has ${rows.length} rows, exceeding the maximum allowed limit of ${MAX_SOURCE_ROWS} rows.`
        : `El archivo tiene ${rows.length} filas y supera el máximo permitido de ${MAX_SOURCE_ROWS} filas.`,
    );
  }

  // First pass: inspect date format disambiguation across the whole column when dateFormat === 'auto'
  let effectiveDateFormat: DateFormatPreference = options.dateFormat;
  let sawAmbiguousDateSample: string | null = null;
  let sawSlashOrDashNonIso = false;
  let allFitDmy = true;
  let allFitMdy = true;

  if (options.dateFormat === 'auto') {
    for (const row of rows) {
      const rawDate = row[options.dateColumn];
      const str = typeof rawDate === 'string' ? rawDate.trim() : '';
      const match = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s.*)?$/);
      if (match) {
        sawSlashOrDashNonIso = true;
        const a = Number(match[1]);
        const b = Number(match[2]);
        const y = Number(match[3]);
        if (!isValidCalendarDate(y, b, a)) allFitDmy = false;
        if (!isValidCalendarDate(y, a, b)) allFitMdy = false;
        if (a <= 12 && b <= 12 && a !== b && !sawAmbiguousDateSample) {
          sawAmbiguousDateSample = str;
        }
      }
    }

    if (sawSlashOrDashNonIso) {
      if (allFitDmy && !allFitMdy) {
        effectiveDateFormat = 'DMY';
      } else if (allFitMdy && !allFitDmy) {
        effectiveDateFormat = 'MDY';
      } else if (allFitDmy && allFitMdy && sawAmbiguousDateSample) {
        // Truly ambiguous across the dataset (e.g. all days <= 12): require explicit confirmation!
        effectiveDateFormat = 'auto';
      }
    }
  }

  // Detect mixed decimal conventions in auto mode (e.g., both "12,45" and "12.45" in same column)
  let sawCommaDecimalOnly = false;
  let sawDotDecimalOnly = false;
  let decimalAmbiguitySample: string | null = null;
  if (options.decimalFormat === 'auto') {
    for (const row of rows) {
      const rawVal = row[options.valueColumn];
      if (typeof rawVal !== 'string') continue;
      const trimmed = rawVal.trim();
      if (!trimmed || !/^[+-]?[0-9.,]+$/.test(trimmed)) continue;
      const hasComma = trimmed.includes(',');
      const hasDot = trimmed.includes('.');
      if (hasComma && !hasDot) {
        const after = trimmed.split(',')[1] ?? '';
        if (after.length !== 3) sawCommaDecimalOnly = true;
        else if (!decimalAmbiguitySample) decimalAmbiguitySample = trimmed;
      } else if (hasDot && !hasComma) {
        const after = trimmed.split('.')[1] ?? '';
        if (after.length !== 3) sawDotDecimalOnly = true;
        else if (!decimalAmbiguitySample) decimalAmbiguitySample = trimmed;
      }
    }
  }
  const needsDecimalConfirmation =
    options.decimalFormat === 'auto' &&
    sawCommaDecimalOnly &&
    sawDotDecimalOnly;

  let needsDateFormatConfirmation = false;
  let dateAmbiguitySample: string | null = null;
  let invalidDateCount = 0;
  let invalidValueCount = 0;
  let blankValueCount = 0;
  let negativeValueCount = 0;

  interface BucketEntry {
    sortOrder: number;
    day: number;
    value: number;
  }
  const monthBuckets = new Map<string, BucketEntry[]>();
  const distinctDays = new Set<string>();

  rows.forEach((row, idx) => {
    const rowNumber = idx + 1;
    const rawDate = row[options.dateColumn];
    const rawValue = row[options.valueColumn];
    const rawDateStr = rawDate instanceof Date ? rawDate.toISOString().slice(0, 10) : String(rawDate ?? '').trim();
    const rawValStr = String(rawValue ?? '').trim();

    const parsedDate = parseDateCell(rawDate, effectiveDateFormat);
    if (parsedDate.kind === 'ambiguous') {
      needsDateFormatConfirmation = true;
      if (!dateAmbiguitySample) dateAmbiguitySample = parsedDate.rawText;
      return;
    }
    if (parsedDate.kind === 'invalid' || !parsedDate.monthKey) {
      invalidDateCount += 1;
      rowIssues.push({
        rowNumber,
        rawDate: rawDateStr,
        rawValue: rawValStr,
        reason: isEn ? 'Unrecognized or invalid date.' : 'Fecha no reconocida o inválida.',
      });
      return;
    }

    const parsedNum = parseNumericCell(rawValue, options.decimalFormat);
    if (parsedNum.kind === 'blank') {
      blankValueCount += 1;
      distinctDays.add(`${parsedDate.year}-${parsedDate.month}-${parsedDate.day}`);
      return;
    }
    if (parsedNum.kind === 'invalid' || parsedNum.kind === 'ambiguous' || parsedNum.value === undefined) {
      invalidValueCount += 1;
      rowIssues.push({
        rowNumber,
        rawDate: rawDateStr,
        rawValue: rawValStr,
        reason: isEn
          ? 'Non-numeric or non-finite value (never coerced to 0).'
          : 'Valor no numérico o no finito (no se sustituye por 0).',
      });
      return;
    }

    if (parsedNum.value < 0) {
      negativeValueCount += 1;
    }

    const dayKey = `${parsedDate.year}-${String(parsedDate.month).padStart(2, '0')}-${String(parsedDate.day ?? 1).padStart(2, '0')}`;
    distinctDays.add(dayKey);

    const existing = monthBuckets.get(parsedDate.monthKey) ?? [];
    existing.push({
      sortOrder: rowNumber,
      day: parsedDate.day ?? 1,
      value: parsedNum.value,
    });
    monthBuckets.set(parsedDate.monthKey, existing);
  });

  if (needsDateFormatConfirmation) {
    blockingReasons.push(
      isEn
        ? `Ambiguous dates detected (e.g., "${dateAmbiguitySample}"). Confirm whether they follow DD/MM/YYYY or MM/DD/YYYY.`
        : `Se detectaron fechas ambiguas (por ejemplo, "${dateAmbiguitySample}"). Confirma si corresponden a DD/MM/AAAA o MM/DD/AAAA.`,
    );
  }
  if (needsDecimalConfirmation) {
    blockingReasons.push(
      isEn
        ? 'Mixed decimal separators (comma and dot) were detected in the value column. Confirm the numeric convention.'
        : 'Se detectaron separadores decimales mixtos (punto y coma) en la columna de valor. Confirma la convención numérica.',
    );
  }

  let duplicateOrGroupedMonthCount = 0;
  let groupedInputRowCount = 0;
  for (const entries of monthBuckets.values()) {
    if (entries.length > 1) {
      duplicateOrGroupedMonthCount += 1;
      groupedInputRowCount += entries.length;
    }
  }

  const detectedFrequency: NormalizationSummary['detectedFrequency'] =
    monthBuckets.size <= 1 && distinctDays.size <= 1
      ? 'single'
      : duplicateOrGroupedMonthCount > 0
      ? 'submonthly'
      : 'monthly';

  const needsAggregationConfirmation =
    duplicateOrGroupedMonthCount > 0 && options.aggregation === null;

  if (needsAggregationConfirmation) {
    blockingReasons.push(
      isEn
        ? `${duplicateOrGroupedMonthCount} month(s) contain multiple records (${groupedInputRowCount} rows). Choose how to compute the monthly value (mean, sum, or last observation).`
        : `Hay ${duplicateOrGroupedMonthCount} meses con múltiples registros (${groupedInputRowCount} filas agrupables). Selecciona cómo calcular el valor mensual (media, suma o última observación).`,
    );
  }

  const sortedMonthKeys = Array.from(monthBuckets.keys()).sort();
  const periodStart = sortedMonthKeys[0] ?? null;
  const periodEnd = sortedMonthKeys[sortedMonthKeys.length - 1] ?? null;

  const grid =
    periodStart && periodEnd ? generateMonthlyGrid(periodStart, periodEnd) : [];

  const preliminarySeries: Array<{ month: string; value: number | null; sourceCount: number }> =
    grid.map((month) => {
      const entries = monthBuckets.get(month);
      if (!entries || entries.length === 0) {
        return { month, value: null, sourceCount: 0 };
      }
      if (entries.length === 1) {
        return { month, value: entries[0].value, sourceCount: 1 };
      }

      if (!options.aggregation) {
        return { month, value: null, sourceCount: entries.length };
      }

      if (options.aggregation === 'sum') {
        const total = entries.reduce((acc, item) => acc + item.value, 0);
        return { month, value: total, sourceCount: entries.length };
      }
      if (options.aggregation === 'last') {
        const sorted = [...entries].sort((a, b) =>
          a.day !== b.day ? a.day - b.day : a.sortOrder - b.sortOrder,
        );
        return {
          month,
          value: sorted[sorted.length - 1].value,
          sourceCount: entries.length,
        };
      }
      // mean
      const total = entries.reduce((acc, item) => acc + item.value, 0);
      return {
        month,
        value: total / entries.length,
        sourceCount: entries.length,
      };
    });

  // Compute IQR outlier flags strictly for informational auditing (never modify or drop values!)
  const validNums = preliminarySeries
    .map((p) => p.value)
    .filter((v): v is number => v !== null && Number.isFinite(v))
    .sort((a, b) => a - b);

  let lowerFence = -Infinity;
  let upperFence = Infinity;
  if (validNums.length >= 8) {
    const q1 = computeQuantile(validNums, 0.25);
    const q3 = computeQuantile(validNums, 0.75);
    const iqr = q3 - q1;
    if (iqr > 0) {
      lowerFence = q1 - 3 * iqr;
      upperFence = q3 + 3 * iqr;
    }
  }

  let outlierCount = 0;
  let missingMonthCount = 0;
  let validObservationCount = 0;

  const series: NormalizedMonthPoint[] = preliminarySeries.map((pt) => {
    if (pt.value === null) {
      missingMonthCount += 1;
      return {
        month: pt.month,
        value: null,
        sourceCount: pt.sourceCount,
        isMissing: true,
        isOutlier: false,
      };
    }
    validObservationCount += 1;
    const isOutlier = pt.value < lowerFence || pt.value > upperFence;
    if (isOutlier) outlierCount += 1;
    return {
      month: pt.month,
      value: pt.value,
      sourceCount: pt.sourceCount,
      isMissing: false,
      isOutlier,
    };
  });

  if (invalidDateCount > 0) {
    warnings.push(
      isEn
        ? `${invalidDateCount} row(s) were excluded due to invalid dates; inspect them in the row issues table.`
        : `Se excluyeron ${invalidDateCount} fila(s) por fechas no válidas; revísalas en el detalle de incidencias.`,
    );
  }
  if (invalidValueCount > 0) {
    warnings.push(
      isEn
        ? `${invalidValueCount} row(s) were excluded due to non-numeric or non-finite values.`
        : `Se excluyeron ${invalidValueCount} fila(s) con valores no numéricos o no finitos.`,
    );
  }
  if (
    negativeValueCount > 0 &&
    options.assetType !== 'aquifer' &&
    options.assetType !== 'custom'
  ) {
    warnings.push(
      isEn
        ? `${negativeValueCount} negative value(s) detected. River discharge and reservoir storage are expected to be non-negative; if you are analyzing groundwater levels below a reference datum, select Aquifer.`
        : `Se detectaron ${negativeValueCount} valores negativos. Los caudales de río y volúmenes de embalse suelen ser no negativos; si estás analizando cotas o profundidades piezométricas bajo referencia, selecciona Acuífero.`,
    );
  }
  if (validObservationCount === 0 && !needsDateFormatConfirmation && !needsAggregationConfirmation) {
    blockingReasons.push(
      isEn
        ? 'No valid numeric observations were found in the selected columns.'
        : 'No se encontraron observaciones numéricas válidas con las columnas seleccionadas.',
    );
  }

  const canonicalLines = ['date,value'];
  for (const pt of series) {
    if (pt.value === null) {
      canonicalLines.push(`${pt.month},`);
    } else {
      canonicalLines.push(`${pt.month},${pt.value}`);
    }
  }

  const canProceedToForecast =
    blockingReasons.length === 0 &&
    validObservationCount > 0 &&
    !needsDateFormatConfirmation &&
    !needsDecimalConfirmation &&
    !needsAggregationConfirmation;

  return {
    periodStart,
    periodEnd,
    totalCalendarMonths: series.length,
    validObservationCount,
    missingMonthCount,
    duplicateOrGroupedMonthCount,
    groupedInputRowCount,
    invalidDateCount,
    invalidValueCount,
    blankValueCount,
    negativeValueCount,
    outlierCount,
    detectedFrequency,
    needsDateFormatConfirmation,
    dateAmbiguitySample,
    needsDecimalConfirmation,
    decimalAmbiguitySample,
    needsAggregationConfirmation,
    canProceedToForecast,
    blockingReasons,
    warnings,
    rowIssues,
    series,
    canonicalCsv: canonicalLines.join('\n'),
  };
}
