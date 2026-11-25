import type { AppLocale } from '../types/forecast';

export const LOCALE_STORAGE_KEY = 'basincast_locale';

export function getInitialLocale(): AppLocale {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === 'en' || saved === 'es') {
        return saved;
      }
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  }
  return 'es';
}

export function persistLocale(locale: AppLocale): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage write errors
    }
    document.documentElement.lang = locale;
  }
}

export function formatLocaleNumber(
  value: number | null | undefined,
  locale: AppLocale,
  maxFractionDigits = 2,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'es-ES', {
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatLocaleMonthDate(
  isoDate: string | null | undefined,
  locale: AppLocale,
): string {
  if (!isoDate || isoDate === '—') return '—';
  const match = isoDate.match(/^(\d{4})-(\d{2})(?:-\d{2})?/);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  if (!Number.isInteger(year) || month < 0 || month > 11) return isoDate;
  const dt = new Date(Date.UTC(year, month, 1));
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'es-ES', {
    year: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

export interface PublicationItem {
  id: string;
  statusLabel: string;
  isPreprint: boolean;
  authorsAndYear: string;
  title: string;
  venueOrPlatform: string;
  summary: string;
  url: string;
  urlLabel: string;
}

export interface AppTranslations {
  docTitle: string;
  nav: {
    ariaLabel: string;
    home: string;
    newForecast: string;
    results: string;
    methodology: string;
    research: string;
    languageSwitchAria: string;
    healthTooltipDefault: string;
    healthChecking: string;
    healthActive: string;
    healthWaking: string;
    healthVersionMismatch: string;
    healthRedirectError: string;
    healthNonJsonError: string;
    healthPointsFrontend: string;
    healthInvalidBase: string;
    healthUnconfigured: string;
    healthOffline: string;
  };
  home: {
    brand: string;
    headline: string;
    description: string;
    startAnalysisCta: string;
    viewMethodologyCta: string;
    viewResearchCta: string;
    resourcesHeading: string;
    resourcesSubheading: string;
    planningContextTitle: string;
    planningContextBody: string;
    workflowPreviewHeading: string;
    workflowSteps: Array<{ step: string; title: string; detail: string }>;
    privacyHeading: string;
    privacyBody: string;
  };
  wizard: {
    stepsAriaLabel: string;
    step1Title: string;
    step1Subtitle: string;
    step2Title: string;
    step2Subtitle: string;
    step3Title: string;
    step3Subtitle: string;
    step1Heading: string;
    step1Intro: string;
    resourceTargetNote: string;
    unitQuestionPrefix: string;
    unitUnset: string;
    unitPlaceholder: string;
    unitHelp: string;
    uploadHeading: string;
    uploadHelpCsvXlsx: string;
    uploadMaxLimit: string;
    uploadExamplePrefix: string;
    viewSampleData: string;
    dropzoneTitle: string;
    dropzonePrompt: string;
    dropzoneBrowse: string;
    dropzoneHint: string;
    rowsReadLabel: string;
    monthsCountUnit: string;
    removeFile: string;
    previewHeading: string;
    unitUndefinedFallback: string;
    pendingMappingNotice: string;
    suggestedIdLabel: string;
    continueToReview: string;
    errUnsupportedFormat: string;
    errEmptyFile: string;
    errTooLargePrefix: string;
    errTooLargeSuffix: string;
    errColumnsMissing: string;
    errTooManyRowsPrefix: string;
    errTooManyRowsMiddle: string;
    errTooManyRowsSuffix: string;
    errUnreadableFile: string;
    errPendingNorm: string;
    errMissingUnit: string;
    errInvalidUnit: string;
  };
  uploadGuide: {
    title: string;
    compactSummary: string;
    expandLabel: string;
    collapseLabel: string;
    downloadTemplateLabel: string;
    templateFilename: string;
    templateCaveat: string;
    formatExampleBadge: string;
    formatExampleNote: string;
    sections: Array<{
      id: string;
      heading: string;
      bullets: string[];
    }>;
    formatExampleTitle: string;
    formatExampleRowMeaning: string;
  };
  normalization: {
    title: string;
    subtitle: string;
    rowsLabel: string;
    sepLabel: string;
    xlsxSheetLabel: string;
    dateColLabel: string;
    valueColLabel: string;
    dateFormatLabel: string;
    dateFormatAuto: string;
    dateFormatYmd: string;
    dateFormatDmy: string;
    dateFormatMdy: string;
    decimalFormatLabel: string;
    decimalAuto: string;
    decimalDot: string;
    decimalComma: string;
    decimalEuThousands: string;
    decimalUsThousands: string;
    ambiguousDatesTitle: string;
    ambiguousDatesBody: string;
    dmyButton: string;
    mdyButton: string;
    mixedDecimalTitle: string;
    mixedDecimalBody: string;
    commaButton: string;
    dotButton: string;
    multiRecordsTitle: string;
    multiRecordsMonths: string;
    multiRecordsRows: string;
    multiRecordsPrompt: string;
    aggMeanTitle: string;
    aggMeanDesc: string;
    aggSumTitle: string;
    aggSumDesc: string;
    aggLastTitle: string;
    aggLastDesc: string;
    rateSumWarning: string;
    switchToAquiferButton: string;
    summaryTitle: string;
    defaultProvenanceNote: string;
    metricPeriod: string;
    metricCalendarMonths: string;
    metricValidObs: string;
    metricMissingMonths: string;
    metricGroupedMonths: string;
    metricVariableUnit: string;
    aggAppliedPrefix: string;
    directMonthlySeries: string;
    chartTitle: string;
    outliersPrefix: string;
    issuesShow: string;
    issuesHide: string;
    issuesToggleSuffix: string;
    issueColRow: string;
    issueColDate: string;
    issueColValue: string;
    issueColReason: string;
    originalTableTitle: string;
    originalTableRowsSuffix: string;
    preparedTableTitle: string;
    missingCellLabel: string;
    backButton: string;
    downloadNormalizedCsv: string;
    confirmContinueButton: string;
    errSameColumns: string;
    insufficientHistoryTitle: string;
    insufficientHistoryBody: string;
    shortHistoryTitle: string;
    shortHistoryBody: string;
  };
  execution: {
    confirmedSeriesPrefix: string;
    heading: string;
    introPrefix: string;
    introCeiling: string;
    introCriterion: string;
    introThreshold: string;
    periodLabel: string;
    validObsLabel: string;
    unitLabel: string;
    identifierLabel: string;
    advancedToggle: string;
    advancedWithCapacitySuffix: string;
    seriesIdLabel: string;
    dataStatusLabel: string;
    dataStatusDefaultOption: string;
    sourceDescLabel: string;
    capacityLabel: string;
    capacityPlaceholder: string;
    capacityHelp: string;
    backToReview: string;
    calculateForecast: string;
    calculatingStatus: string;
    slowWakeupNotice: string;
    errorBusyTitle: string;
    errorWakeupTitle: string;
    errorMismatchTitle: string;
    errorGenericTitle: string;
    retryButton: string;
    checkHealthButton: string;
    htmlDiagPrefix: string;
    invalidFieldsPrefix: string;
    invalidFieldsMoreSuffix: string;
    errMalformedJson: string;
    errBusy429: string;
    errHtmlPrefix: string;
    errNonJson: string;
    err200BadJson: string;
    err200Html: string;
    errUnexpectedFormat: string;
    errNetworkLocal: string;
    errZipNetwork: string;
    errBrowserRedirect: string;
    errProxyRoutingHtml: string;
    errInsufficientHistoryBlock: string;
  };
  results: {
    emptyTitle: string;
    emptyBody: string;
    emptyCta: string;
    zeroSupportedHeadline: string;
    fullCeilingHeadline: string;
    supportedHeadlineSingular: string;
    supportedHeadlinePlural: string;
    latestObservedLabel: string;
    issueDateLabel: string;
    validObsLabel: string;
    monthsWord: string;
    analysisCeilingLabel: string;
    downloadCsv: string;
    downloadZip: string;
    downloadingZip: string;
    analyzeAnother: string;
    officialFirstHorizonKgeLabel: string;
    noSupportLabel: string;
    validationLabel: string;
    officialThresholdPrefix: string;
    provisionalNotePrefix: string;
    greenShort: string;
    amberShort: string;
    grayShort: string;
    aquiferDatumTitle: string;
    aquiferDatumBody: string;
    trajectoryTitle: string;
    trajectorySubtitle: string;
    pointForecastNote: string;
    supportedSectionTitle: string;
    supportedSectionSubtitle: string;
    supportedEmptyAlert: string;
    guidanceSectionTitle: string;
    guidanceSectionSubtitle: string;
    guidanceAllSupportedAlert: string;
    tableHorizon: string;
    tableCategory: string;
    tableTargetDate: string;
    tableValue: string;
    tableModel: string;
    tableLimitReason: string;
    kgeChartTitle: string;
    kgeChartSubtitle: string;
    whyEndTitle: string;
    officialCutoffLabel: string;
    firstUnsupportedConnector: string;
    dueToConnector: string;
    allCeilingSupportedNote: string;
    exploratoryCutoffLabel: string;
    movesToNotSupportedAt: string;
    continuityRulePrefix: string;
    explorerTitle: string;
    explorerSubtitle: string;
    explorerTablistAria: string;
    explorerTargetDatePrefix: string;
    explorerModelLabel: string;
    explorerKgeVal: string;
    explorerKgeTest: string;
    explorerRmsePersistence: string;
    explorerRmseSeasonal: string;
    explorerSkillPersistence: string;
    explorerSkillSeasonal: string;
    explorerPairsLabel: string;
    explorerWindowsLabel: string;
    explorerApiLabel: string;
    explorerSupportReasonLabel: string;
    detailsToggleTitle: string;
    detailsToggleSubtitle: string;
    apiInterpretationTitle: string;
    rawJsonTitle: string;
    showJson: string;
    hideJson: string;
    metricsEmptyNotice: string;
    metricsTitle: string;
    metricsSubtitlePrefix: string;
    metricsSubtitleSuffix: string;
    metricsHorizonCountSingular: string;
    metricsHorizonCountPlural: string;
    metricsColCategory: string;
    metricsColSupport: string;
    metricsSupportedYes: string;
    metricsSupportedRecovered: string;
    metricsSupportedNo: string;
    chartEmptyNotice: string;
    chartObservedLegend: string;
    chartLast3Years: string;
    chartAllMonthsPrefix: string;
    chartHoverPrompt: string;
    chartHoverDate: string;
    chartHoverValue: string;
    chartHoverHorizon: string;
    chartHoverModel: string;
    chartMissingOrigin: string;
    chartOutlierObs: string;
    chartRegularObs: string;
    chartMissingValue: string;
    chartIssueMarker: string;
    chartStartMarker: string;
    chartOfficialLinePrefix: string;
    chartExploratoryLinePrefix: string;
    chartCapacityPrefix: string;
    kgeEmptyNotice: string;
    kgeLegendVal: string;
    kgeLegendOfficial: string;
    kgeLegendProvisional: string;
    kgeLegendMissing: string;
    kgeHoverPrompt: string;
    kgeHoverTest: string;
    kgeHoverVal: string;
    kgeHoverPairs: string;
    kgeHoverNull: string;
    kgeWithinOfficial: string;
    kgeXAxisLabel: string;
    kgeProvisionalLabel: string;
  };
  sampleModal: {
    title: string;
    subtitle: string;
    closeAria: string;
    sample1Title: string;
    sample1Desc: string;
    sample1Load: string;
    sample2Title: string;
    sample2Desc: string;
    sample2Load: string;
    downloadCsv: string;
  };
  methodology: {
    pageTitle: string;
    pageSubtitle: string;
    simpleSectionTitle: string;
    simpleSteps: Array<{ number: string; title: string; body: string }>;
    categoriesSummaryTitle: string;
    technicalToggleTitle: string;
    technicalToggleSubtitle: string;
    engineBlockTitle: string;
    engineBlockBody: string;
    metricsBlockTitle: string;
    metricsBlockItems: Array<{ term: string; desc: string }>;
    scopeImportantTitle: string;
    scopeImportantPoints: string[];
    caveatsTitle: string;
    caveats: Array<{ title: string; body: string }>;
  };
  research: {
    pageTitle: string;
    pageSubtitle: string;
    programDisclaimerTitle: string;
    programDisclaimerBody: string;
    openExternalLabel: string;
    publications: PublicationItem[];
  };
  footer: {
    leftText: string;
    privacyText: string;
  };
}

export const TRANSLATIONS: Record<AppLocale, AppTranslations> = {
  es: {
    docTitle: 'BasinCast — Pronóstico Hidrológico Mensual',
    nav: {
      ariaLabel: 'Navegación principal',
      home: 'Inicio',
      newForecast: 'Nueva predicción',
      results: 'Resultados',
      methodology: 'Metodología',
      research: 'Publicaciones',
      languageSwitchAria: 'Cambiar idioma entre español e inglés',
      healthTooltipDefault: 'Comprobar estado del motor FastAPI externo',
      healthChecking: 'Comprobando servicio…',
      healthActive: 'Motor activo',
      healthWaking: 'Motor despertando',
      healthVersionMismatch: 'Versión diferente',
      healthRedirectError: 'Redirección en /health',
      healthNonJsonError: 'Respuesta no JSON',
      healthPointsFrontend: 'URL apunta al frontend',
      healthInvalidBase: 'Ruta base inválida',
      healthUnconfigured: 'Proxy sin configurar',
      healthOffline: 'Servicio sin conexión',
    },
    home: {
      brand: 'BASINCAST',
      headline: 'Pronósticos hidrológicos con límites de fiabilidad transparentes.',
      description:
        'BasinCast analiza series históricas mensuales para anticipar la evolución de ríos, embalses y acuíferos. Sus resultados ayudan a planificar el uso del agua en agricultura, abastecimiento urbano, industria, parques y jardines y otros ámbitos. La fiabilidad se evalúa automáticamente a partir de los datos disponibles; disponer de un histórico no garantiza una predicción fiable.',
      startAnalysisCta: 'Comenzar análisis',
      viewMethodologyCta: 'Cómo funciona',
      viewResearchCta: 'Base científica',
      resourcesHeading: 'Recursos hidrológicos compatibles',
      resourcesSubheading:
        'Selecciona directamente la serie histórica mensual del recurso físico que deseas analizar.',
      planningContextTitle: 'De los recursos hidrológicos a la planificación por usos',
      planningContextBody:
        'BasinCast pronostica la evolución del recurso hídrico (río, embalse o acuífero) utilizando directamente la variable observada en tu archivo. Los sectores usuarios del agua —agricultura y regadío, abastecimiento urbano, industria o parques y jardines— emplean estas previsiones de disponibilidad como información de contexto para planificar.',
      workflowPreviewHeading: 'Cómo se realiza el análisis en 3 pasos',
      workflowSteps: [
        {
          step: 'Paso 1',
          title: 'Elige recurso y sube tu serie',
          detail:
            'Indica si se trata de un río, embalse o acuífero con su unidad física original y carga un archivo CSV o Excel (.xlsx).',
        },
        {
          step: 'Paso 2',
          title: 'Revisa fechas, decimales y huecos',
          detail:
            'Normaliza el calendario mensual de forma auditable en tu navegador, conservando meses ausentes y valores atípicos reales.',
        },
        {
          step: 'Paso 3',
          title: 'Explora horizonte fiable y métricas',
          detail:
            'El motor FastAPI evalúa automáticamente hasta dónde alcanza la fiabilidad demostrada mediante KGE continuo y genera el informe ZIP.',
        },
      ],
      privacyHeading: 'Privacidad y tratamiento transitorio de datos',
      privacyBody:
        'BasinCast no requiere cuentas ni base de datos persistente. Los archivos cargados se normalizan en tu navegador y se envían al motor científico únicamente durante el cálculo activo de la sesión.',
    },
    wizard: {
      stepsAriaLabel: 'Etapas del análisis',
      step1Title: '1. Recurso y datos',
      step1Subtitle: 'Tipo de masa de agua y archivo',
      step2Title: '2. Revisar y preparar',
      step2Subtitle: 'Fechas, unidad y calendario mensual',
      step3Title: '3. Ejecutar y explorar',
      step3Subtitle: 'Cálculo automático KGE y resultados',
      step1Heading: '1. Selecciona el recurso hidrológico',
      step1Intro:
        'La serie cargada es directamente la variable física objetivo. Los sectores como agricultura, abastecimiento urbano, industria o parques y jardines son ámbitos de planificación aguas abajo y no tipos de recurso.',
      resourceTargetNote:
        'Una serie de caudal de río por sí sola predice caudal de río, no demanda de riego.',
      unitQuestionPrefix: '¿Los valores de tu archivo están en',
      unitUnset: 'esta unidad',
      unitPlaceholder: 'ej. m3/s, hm3, m NGF',
      unitHelp:
        'Introduce la unidad física original de tu tabla. BasinCast nunca convierte ni reescala unidades automáticamente.',
      uploadHeading: '2. Sube tu serie histórica mensual',
      uploadHelpCsvXlsx: 'Admite archivos .csv o .xlsx',
      uploadMaxLimit: '(máx. 5 MiB). Formato base: date,value',
      uploadExamplePrefix: '(ej.',
      viewSampleData: 'Cargar datos de ejemplo',
      dropzoneTitle: 'Arrastra o selecciona tu archivo',
      dropzonePrompt: 'Suelta tu CSV o Excel aquí o',
      dropzoneBrowse: 'examina tu equipo',
      dropzoneHint: 'Ejemplo mínimo: date,value · fechas YYYY-MM-DD (2020-01-01,12.3) · máx. 5 MiB',
      rowsReadLabel: 'filas leídas',
      monthsCountUnit: 'meses',
      removeFile: 'Quitar archivo',
      previewHeading: 'Vista previa de tu serie histórica',
      unitUndefinedFallback: 'unidad sin definir',
      pendingMappingNotice:
        'Archivo cargado correctamente. En el paso siguiente podrás asignar las columnas y confirmar el formato de fecha o decimal.',
      suggestedIdLabel: 'Identificador de serie:',
      continueToReview: 'Continuar a revisión',
      errUnsupportedFormat: 'Formato no admitido. Sube un archivo .csv o .xlsx.',
      errEmptyFile: 'El archivo seleccionado está vacío.',
      errTooLargePrefix: 'El archivo pesa',
      errTooLargeSuffix: 'y supera el máximo permitido de 5 MiB.',
      errColumnsMissing:
        'El archivo no contiene al menos dos columnas (fecha y valor) con filas de datos.',
      errTooManyRowsPrefix: 'El archivo tiene',
      errTooManyRowsMiddle: 'filas y supera el límite máximo de',
      errTooManyRowsSuffix: 'filas.',
      errUnreadableFile:
        'No se pudo leer el archivo. Comprueba que sea un CSV válido o un libro Excel (.xlsx) sin contraseña.',
      errPendingNorm: 'La serie normalizada aún tiene confirmaciones pendientes en el paso 2.',
      errMissingUnit:
        'Debes indicar la unidad física de la serie antes de calcular el pronóstico.',
      errInvalidUnit:
        'La unidad física no es válida (debe tener entre 1 y 64 caracteres sin saltos de línea, p. ej. m3/s, hm3 o m NGF).',
    },
    uploadGuide: {
      title: 'Cómo preparar tus datos',
      compactSummary:
        'Acepta CSV (.csv) o Excel (.xlsx) hasta 5 MiB y 6.000 filas. Columnas base: date y value (una fila por mes, fechas ISO AAAA-MM-DD, decimales con punto o CSV con punto y coma). Al menos 12 meses calendario para ejecutar y 60+ para validación KGE.',
      expandLabel: 'Ver guía completa de preparación',
      collapseLabel: 'Ocultar guía de preparación',
      downloadTemplateLabel: 'Descargar plantilla de formato (.csv)',
      templateFilename: 'basincast_format_template.csv',
      templateCaveat:
        'Solo plantilla de formato (4 filas): no es suficiente para un pronóstico validado (se requieren ≥ 12 meses para ejecutar y ≥ 60 para validación).',
      formatExampleBadge: 'EJEMPLO DE FORMATO',
      formatExampleNote:
        'Este bloque muestra únicamente la estructura esperada de columnas y fechas; 4 filas NO bastan para calcular un pronóstico.',
      formatExampleTitle: 'Ejemplo mínimo de estructura (CSV)',
      formatExampleRowMeaning:
        'Cada fila representa una única observación numérica y su fecha correspondiente.',
      sections: [
        {
          id: 'files',
          heading: '1. Archivos aceptados y límites',
          bullets: [
            'Formatos admitidos: CSV (.csv) y Excel (.xlsx).',
            'Tamaño máximo de archivo: 5 MiB.',
            'Máximo de filas de datos fuente: 6.000 filas.',
            'En Excel (.xlsx), coloca los datos en la primera hoja con una fila de encabezados (en el paso 2 también podrás cambiar de hoja si el libro tiene varias).',
          ],
        },
        {
          id: 'columns',
          heading: '2. Columnas obligatorias (date y value)',
          bullets: [
            'Los nombres de columna por defecto son exactamente date y value en ambos idiomas (español e inglés).',
            'Cada fila representa una observación y su fecha.',
            'Si tu archivo usa otros encabezados (p. ej. fecha y caudal), podrás asignarlos en el paso 2 sin modificar los nombres técnicos de la API.',
          ],
        },
        {
          id: 'dates',
          heading: '3. Fechas recomendadas',
          bullets: [
            'Usa formato ISO AAAA-MM-DD, preferiblemente el primer día de cada mes (p. ej. 2020-01-01), o bien AAAA-MM.',
            'Evita formatos regionales ambiguos como 03/04/2021 (día/mes frente a mes/día); si aparecen, deberás confirmarlos explícitamente en el paso 2.',
          ],
        },
        {
          id: 'values',
          heading: '4. Valores numéricos y separadores',
          bullets: [
            'Introduce solo números en las celdas de valor, sin símbolos de unidades (sin "m3/s", "hm3", etc.).',
            'Separador decimal estándar recomendado: punto (p. ej. 12.5).',
            'Los CSV admiten coma (,) o punto y coma (;) como delimitador de columnas.',
            'Si tus valores usan coma decimal (p. ej. 12,5), exporta el CSV delimitado por punto y coma (;) y confirma la opción de coma decimal en el paso 2.',
          ],
        },
        {
          id: 'frequency',
          heading: '5. Frecuencia temporal y agregación',
          bullets: [
            'Se recomienda exactamente una medición por mes calendario.',
            'Si tu archivo contiene múltiples lecturas dentro de un mismo mes (datos diarios o semanales), deberás elegir explícitamente mean (media), sum (suma) o last (último valor) según el significado físico de la variable.',
            'BasinCast nunca agrega observaciones en silencio sin tu confirmación.',
          ],
        },
        {
          id: 'length',
          heading: '6. Longitud histórica y meses ausentes',
          bullets: [
            'Menos de 12 meses calendario: el modelo no puede ejecutarse.',
            'Entre 12 y 59 meses calendario: solo hay continuación estacional no validada, sin horizonte de predicción KGE fiable.',
            'Al menos 60 meses calendario: se habilita la validación cronológica.',
            'Contar con más observaciones completas y consistentes es preferible, pero nunca garantiza fiabilidad predictiva. Los meses ausentes nunca se inventan ni interpolan automáticamente.',
          ],
        },
        {
          id: 'units',
          heading: '7. Unidades físicas independientes del recurso',
          bullets: [
            'Puedes elegir o escribir la unidad física con independencia del tipo de recurso.',
            'Ejemplos habituales: caudal de río en m3/s; volumen embalsado en hm3; nivel piezométrico en m NGF o el datum/referencia de tu fuente.',
            'No asumas que todas las magnitudes se miden en hm3/month: un caudal medio mensual, un volumen almacenado y una cota piezométrica son magnitudes físicas distintas.',
          ],
        },
        {
          id: 'metadata',
          heading: '8. Metadatos de trazabilidad',
          bullets: [
            'series_id: identificador breve de tu estación o punto de control (alfanumérico, sin espacios).',
            'data_status: procedencia o estado de validación del dato (por defecto USER_PROVIDED_UNVERIFIED).',
            'source_description: descripción libre del origen o organismo de la serie.',
            'capacity (solo embalses): capacidad máxima física en la misma unidad para referencia visual. Los identificadores internos enviados a la API nunca cambian al cambiar de idioma.',
          ],
        },
      ],
    },
    normalization: {
      title: 'Revisar y preparar la serie mensual',
      subtitle:
        'Comprueba cómo se interpreta tu tabla localmente antes de enviarla al cálculo. Ningún ajuste se aplica sin tu confirmación.',
      rowsLabel: 'filas',
      sepLabel: 'sep',
      xlsxSheetLabel: 'Hoja de cálculo (.xlsx)',
      dateColLabel: 'Columna de fecha',
      valueColLabel: 'Columna numérica',
      dateFormatLabel: 'Formato de fecha',
      dateFormatAuto: 'Automático (sin ambigüedad)',
      dateFormatYmd: 'AAAA-MM-DD (ISO)',
      dateFormatDmy: 'DD/MM/AAAA (Europeo)',
      dateFormatMdy: 'MM/DD/AAAA (EE. UU.)',
      decimalFormatLabel: 'Convención decimal',
      decimalAuto: 'Automático',
      decimalDot: 'Punto decimal (12.45)',
      decimalComma: 'Coma decimal (12,45)',
      decimalEuThousands: 'Miles punto, decimal coma (1.234,56)',
      decimalUsThousands: 'Miles coma, decimal punto (1,234.56)',
      ambiguousDatesTitle: 'Fechas ambiguas detectadas',
      ambiguousDatesBody:
        'No podemos asumir si el primer número es el día o el mes. Selecciona el formato real de tu archivo:',
      dmyButton: 'Día / Mes / Año (DD/MM/AAAA)',
      mdyButton: 'Mes / Día / Año (MM/DD/AAAA)',
      mixedDecimalTitle: 'Formatos numéricos mixtos (punto y coma)',
      mixedDecimalBody:
        'Confirma la convención decimal exacta de tu columna numérica para no distorsionar los valores.',
      commaButton: 'Coma decimal (12,45)',
      dotButton: 'Punto decimal (12.45)',
      multiRecordsTitle: 'Se detectaron múltiples registros dentro del mismo mes',
      multiRecordsMonths: 'meses',
      multiRecordsRows: 'filas',
      multiRecordsPrompt:
        'El motor trabaja con series mensuales. Elige explícitamente cómo agrupar las lecturas de cada mes en',
      aggMeanTitle: 'Media mensual (mean)',
      aggMeanDesc:
        'Habitual para caudales medios diarios/semanales o lecturas puntuales promediadas.',
      aggSumTitle: 'Suma mensual (sum)',
      aggSumDesc:
        'Adecuada cuando cada fila representa un volumen o aportación aditiva por subperiodo.',
      aggLastTitle: 'Última observación (last)',
      aggLastDesc:
        'Adecuada cuando se busca explícitamente el nivel o volumen al cierre de cada mes.',
      rateSumWarning:
        'Advertencia física: sumar caudales instantáneos no produce un volumen mensual válido sin integrar en el tiempo. Verifica si corresponde Media mensual.',
      switchToAquiferButton: 'Cambiar recurso a «Acuífero» si mide cotas o niveles subterráneos',
      summaryTitle: 'Resumen de la serie normalizada',
      defaultProvenanceNote: 'Procedencia por defecto: USER_PROVIDED_UNVERIFIED',
      metricPeriod: 'Periodo',
      metricCalendarMonths: 'Meses calendario',
      metricValidObs: 'Obs. válidas',
      metricMissingMonths: 'Meses ausentes',
      metricGroupedMonths: 'Meses agrupados',
      metricVariableUnit: 'Recurso y unidad',
      aggAppliedPrefix: 'Agregación:',
      directMonthlySeries: 'Serie mensual directa',
      chartTitle:
        'Serie mensual preparada (los huecos indican meses sin dato; no se interpola)',
      outliersPrefix: 'valor(es) atípico(s) destacado(s) (conservados sin modificar)',
      issuesShow: 'Ver detalle de',
      issuesHide: 'Ocultar detalle de',
      issuesToggleSuffix: 'fila(s) no incorporadas',
      issueColRow: 'Fila',
      issueColDate: 'Fecha original',
      issueColValue: 'Valor original',
      issueColReason: 'Motivo',
      originalTableTitle: 'Archivo original',
      originalTableRowsSuffix: 'primeras filas',
      preparedTableTitle: 'Serie preparada',
      missingCellLabel: '(ausente)',
      backButton: 'Cambiar archivo o recurso',
      downloadNormalizedCsv: 'Descargar CSV normalizado',
      confirmContinueButton: 'Confirmar serie y continuar',
      errSameColumns:
        'La columna de fecha y la columna numérica no pueden ser la misma. Selecciona columnas distintas.',
      insufficientHistoryTitle: 'Serie insuficiente para ejecutar el modelo (< 12 meses calendario)',
      insufficientHistoryBody:
        'Con menos de 12 meses calendario el motor no puede ejecutar el pronóstico. Carga una serie con al menos 12 meses (y al menos 60 meses para validación cronológica KGE).',
      shortHistoryTitle: 'Serie corta (12–59 meses calendario): sin validación KGE fiable',
      shortHistoryBody:
        'Con entre 12 y 59 meses calendario solo puede obtenerse una continuación estacional no validada (0 meses respaldados por KGE). A partir de 60 meses es posible la validación cronológica.',
    },
    execution: {
      confirmedSeriesPrefix: 'Serie confirmada',
      heading: 'Evaluación automática del horizonte fiable',
      introPrefix:
        'El motor evaluará automáticamente la serie histórica hasta un techo técnico de análisis de',
      introCeiling: 'meses',
      introCriterion: 'criterio',
      introThreshold: 'umbral oficial KGE',
      periodLabel: 'Periodo',
      validObsLabel: 'Obs. válidas',
      unitLabel: 'Unidad física',
      identifierLabel: 'Identificador',
      advancedToggle: 'Opciones avanzadas (identificador y procedencia del dato',
      advancedWithCapacitySuffix: ', capacidad de embalse',
      seriesIdLabel: 'Identificador',
      dataStatusLabel: 'Estado / procedencia del dato',
      dataStatusDefaultOption: 'No especificar (usar valor por defecto del motor)',
      sourceDescLabel: 'Descripción de procedencia',
      capacityLabel: 'Capacidad máxima del embalse',
      capacityPlaceholder: 'Opcional — dejar vacío si no aplica',
      capacityHelp: 'Solo se transmite si introduces un valor positivo mayor que cero.',
      backToReview: 'Volver a revisión',
      calculateForecast: 'Calcular pronóstico',
      calculatingStatus: 'Evaluando horizontes hasta techo técnico…',
      slowWakeupNotice:
        'El cálculo automático de evaluación (o el arranque en frío del motor remoto) está en curso. Espera unos segundos sin reenviar la solicitud.',
      errorBusyTitle: 'El motor de cálculo está ocupado en otra petición',
      errorWakeupTitle: 'El servidor de cálculo está despertando o tardó en responder',
      errorMismatchTitle: 'Versión o contrato incompatible del servicio externo',
      errorGenericTitle: 'No se pudo completar la solicitud',
      retryButton: 'Reintentar manualmente',
      checkHealthButton: 'Comprobar servicio',
      htmlDiagPrefix: 'Diagnóstico HTML',
      invalidFieldsPrefix: 'Campos incompatibles o ausentes:',
      invalidFieldsMoreSuffix: 'más',
      errMalformedJson: 'con cuerpo JSON malformado devuelto por el proxy o servicio.',
      errBusy429:
        'El motor de cálculo ya está procesando otra petición (HTTP 429). Espera unos segundos antes de volver a intentarlo manualmente.',
      errHtmlPrefix: 'El servidor devolvió una página HTML en lugar de JSON',
      errNonJson: 'Respuesta no JSON',
      err200BadJson: 'La respuesta HTTP 200 declaró JSON, pero su contenido no se pudo analizar.',
      err200Html: 'La petición devolvió HTML en lugar de JSON de BasinCast v1.1.0',
      errUnexpectedFormat: 'Formato inesperado en respuesta HTTP 200.',
      errNetworkLocal:
        'No se pudo contactar con el servidor proxy local. Comprueba tu conexión o espera unos segundos antes de reintentar manualmente.',
      errZipNetwork:
        'No se pudo descargar el informe ZIP. Espera unos segundos si el servicio estaba ocupado y vuelve a intentarlo manualmente.',
      errBrowserRedirect:
        'La vista previa embebida interceptó la petición /api/forecast con una redirección HTTP 302 (control de cookies de sesión /__cookie_check.html) antes de alcanzar el servidor Node.js. Abre la aplicación en una pestaña independiente de nivel superior o en su URL desplegada y vuelve a intentarlo.',
      errProxyRoutingHtml:
        'La vista previa embebida devolvió HTML o una redirección (/__cookie_check.html) antes de alcanzar el proxy Node.js (/api/forecast), no JSON de BasinCast. Abre la aplicación en una pestaña independiente del navegador o en la URL desplegada; no es un error en tus datos CSV/XLSX.',
      errInsufficientHistoryBlock:
        'Datos históricos insuficientes: se necesitan al menos 12 meses calendario para ejecutar el modelo (y al menos 60 para validación cronológica).',
    },
    results: {
      emptyTitle: 'Aún no hay resultados en esta sesión',
      emptyBody:
        'Carga y confirma una serie histórica en «Nueva predicción» para generar un pronóstico con evaluación automática KGE.',
      emptyCta: 'Ir a Nueva predicción',
      zeroSupportedHeadline: 'No se ha demostrado un horizonte de predicción fiable',
      fullCeilingHeadline: 'Respaldo empírico continuo en los {ceiling} meses evaluados',
      supportedHeadlineSingular: 'Horizonte de predicción respaldado: 1 mes',
      supportedHeadlinePlural: 'Horizonte de predicción respaldado: {n} meses',
      latestObservedLabel: 'Último mes observado:',
      issueDateLabel: 'Fecha de emisión:',
      validObsLabel: 'Observaciones válidas:',
      monthsWord: 'meses',
      analysisCeilingLabel: 'Techo de evaluación:',
      downloadCsv: 'Descargar CSV',
      downloadZip: 'Descargar ZIP científico',
      downloadingZip: 'Descargando ZIP…',
      analyzeAnother: 'Analizar otra serie',
      officialFirstHorizonKgeLabel: 'KGE del primer horizonte respaldado',
      noSupportLabel: 'Sin respaldo',
      validationLabel: 'Validación:',
      officialThresholdPrefix: 'Umbral oficial: KGE ≥',
      provisionalNotePrefix: 'Umbral exploratorio provisional:',
      greenShort: 'Verde: ≥',
      amberShort: 'Ámbar: ≥ 0.30',
      grayShort: 'Gris: corte/insuf.',
      aquiferDatumTitle: 'Nota técnica sobre niveles de acuífero',
      aquiferDatumBody:
        'El KGE calculado sobre niveles piezométricos absolutos depende del datum de referencia de elevación (por ejemplo, cota sobre el nivel del mar m NGF frente a profundidad). Comprueba siempre el RMSE en la unidad original y la habilidad frente a persistencia antes de tomar decisiones.',
      trajectoryTitle: 'Trayectoria mensual observada y continuación proyectada',
      trajectorySubtitle:
        'Verde continuo: PREDICTION · Ámbar discontinuo: EXPLORATION provisional (KGE ≥ 0.30) · Gris punteado: NOT_SUPPORTED.',
      pointForecastNote:
        'El software devuelve únicamente pronósticos puntuales sin intervalos de incertidumbre calibrados.',
      supportedSectionTitle: 'Predicción respaldada',
      supportedSectionSubtitle: 'Subconjunto continuo empíricamente respaldado',
      supportedEmptyAlert:
        'No se ha demostrado un horizonte de predicción fiable para esta serie con el umbral histórico exigido (KGE ≥ {threshold}). Esto es un resultado científico válido.',
      guidanceSectionTitle: 'Horizontes posteriores',
      guidanceSectionSubtitle:
        'Orientación preliminar diferenciada entre Exploración provisional (ámbar) y No respaldado (gris). No constituye predicción validada.',
      guidanceAllSupportedAlert:
        'Todos los meses evaluados hasta el techo técnico de análisis ({ceiling} meses) quedaron respaldados dentro de la fase de predicción.',
      tableHorizon: 'Horizonte',
      tableCategory: 'Categoría',
      tableTargetDate: 'Fecha objetivo',
      tableValue: 'Valor',
      tableModel: 'Modelo',
      tableLimitReason: 'Motivo límite',
      kgeChartTitle: 'Calidad histórica (KGE) por horizonte mensual y umbrales',
      kgeChartSubtitle:
        'Umbral oficial ({threshold}) y umbral exploratorio provisional (0.30). Los horizontes sin medición (null o evidencia insuficiente) se marcan con × y nunca se interpolan.',
      whyEndTitle: '¿Por qué terminan las categorías continuas?',
      officialCutoffLabel: 'Corte de predicción oficial:',
      firstUnsupportedConnector: 'el primer horizonte no respaldado por el motor es',
      dueToConnector: 'debido a',
      allCeilingSupportedNote:
        'Todos los horizontes evaluados hasta el techo técnico de análisis ({ceiling} meses) cumplieron el umbral oficial ({threshold}) sin corte.',
      exploratoryCutoffLabel: 'Corte de exploración provisional (KGE ≥ 0.30):',
      movesToNotSupportedAt: 'la secuencia continua pasa a No respaldado en',
      continuityRulePrefix: 'Regla de continuidad:',
      explorerTitle: 'Evidencia detallada por horizonte (pronóstico univariante directo)',
      explorerSubtitle:
        'Selecciona cualquier mes futuro evaluado para consultar su categoría, modelo ganador (Ridge / persistencia / estacional), KGE, NSE y contraste frente a referencias.',
      explorerTablistAria: 'Selector de horizonte evaluado',
      explorerTargetDatePrefix: 'Fecha objetivo:',
      explorerModelLabel: 'Modelo univariante directo',
      explorerKgeVal: 'KGE validación',
      explorerKgeTest: 'KGE prueba',
      explorerRmsePersistence: 'RMSE persistencia',
      explorerRmseSeasonal: 'RMSE estacional',
      explorerSkillPersistence: 'Habilidad vs. persistencia',
      explorerSkillSeasonal: 'Habilidad vs. estacional',
      explorerPairsLabel: 'Pares val. / prueba',
      explorerWindowsLabel: 'Ventanas disjuntas (proxy)',
      explorerApiLabel: 'Etiqueta API',
      explorerSupportReasonLabel: 'Motivo de respaldo',
      detailsToggleTitle:
        'Tabla técnica completa de horizontes, auditoría ZIP y respuesta JSON',
      detailsToggleSubtitle:
        'Incluye KGE, NSE, RMSE de persistencia y estacional, habilidades relativas, zip_sha256 y respuesta original.',
      apiInterpretationTitle: 'Interpretación estructurada de la API:',
      rawJsonTitle: 'Respuesta JSON original del motor (v1.1.0)',
      showJson: 'Mostrar JSON',
      hideJson: 'Ocultar JSON',
      metricsEmptyNotice: 'El motor externo no devolvió filas en response.metrics.',
      metricsTitle: 'Tabla de evaluación por horizonte',
      metricsSubtitlePrefix:
        'Pronóstico univariante de horizonte directo (Ridge / persistencia / estacional). RMSE en',
      metricsSubtitleSuffix:
        'Un KGE superior al umbral no implica automáticamente superar el error de la persistencia.',
      metricsHorizonCountSingular: 'horizonte',
      metricsHorizonCountPlural: 'horizontes',
      metricsColCategory: 'Categoría visual',
      metricsColSupport: 'Respaldo continuo',
      metricsSupportedYes: '● Sí (respaldado)',
      metricsSupportedRecovered: '▲ Recuperado tras corte',
      metricsSupportedNo: '○ No',
      chartEmptyNotice: 'No hay observaciones numéricas válidas para representar en la gráfica.',
      chartObservedLegend: 'Histórico observado',
      chartLast3Years: 'Últimos 3 años',
      chartAllMonthsPrefix: 'Todo',
      chartHoverPrompt:
        'Pasa el cursor sobre la gráfica para inspeccionar cada mes, su valor, modelo seleccionado y categoría visual.',
      chartHoverDate: 'Fecha:',
      chartHoverValue: 'Valor:',
      chartHoverHorizon: 'Horizonte:',
      chartHoverModel: 'Modelo:',
      chartMissingOrigin: '○ Dato ausente en origen',
      chartOutlierObs: '▲ Histórico (valor atípico destacado)',
      chartRegularObs: '● Observación histórica',
      chartMissingValue: 'Mes ausente (sin dato)',
      chartIssueMarker: 'Emisión:',
      chartStartMarker: 'Inicio',
      chartOfficialLinePrefix: 'Predicción oficial:',
      chartExploratoryLinePrefix: 'Exploración (0.30):',
      chartCapacityPrefix: 'Capacidad:',
      kgeEmptyNotice: 'No hay métricas por horizonte disponibles para trazar el perfil KGE.',
      kgeLegendVal: 'KGE validación',
      kgeLegendOfficial: 'Umbral oficial',
      kgeLegendProvisional: 'Umbral provisional 0.30 (estudio)',
      kgeLegendMissing: 'Sin KGE (null / evidencia insuficiente)',
      kgeHoverPrompt:
        'Inspecciona cualquier horizonte: los huecos sin trazo indican valores null/NaN sin evidencia suficiente, nunca ceros.',
      kgeHoverTest: 'KGE prueba:',
      kgeHoverVal: 'KGE val.:',
      kgeHoverPairs: 'Pares val./prueba:',
      kgeHoverNull: 'No medido (null)',
      kgeWithinOfficial: '● Dentro del horizonte continuo respaldado',
      kgeXAxisLabel: 'Horizonte mensual evaluado (meses hacia adelante)',
      kgeProvisionalLabel: 'Nota sobre umbral provisional:',
    },
    sampleModal: {
      title: 'Series de ejemplo compatibles',
      subtitle:
        'Carga directamente cualquiera de estas series de prueba para comprobar la normalización local y ejecutar el pronóstico en el motor científico externo.',
      closeAria: 'Cerrar ventana de ejemplos',
      sample1Title: '1. Serie fluvial de referencia (432 meses · 1988–2023)',
      sample1Desc:
        'Formato estándar date,value en hm3/month (36 años de aportación mensual continua).',
      sample1Load: 'Cargar serie de 432 meses',
      sample2Title: '2. Formato europeo con punto y coma y coma decimal (60 meses)',
      sample2Desc: 'Columnas fecha;caudal con fechas DD/MM/AAAA y coma decimal en m3/s.',
      sample2Load: 'Probar asistente europeo',
      downloadCsv: 'Descargar CSV',
    },
    methodology: {
      pageTitle: 'Metodología de evaluación hidrológica',
      pageSubtitle:
        'Cómo evalúa BasinCast API v1.1.0 hasta qué mes existe evidencia histórica suficiente para respaldar una proyección.',
      simpleSectionTitle: 'En 5 pasos claros',
      simpleSteps: [
        {
          number: '01',
          title: 'Lectura de la serie mensual del recurso',
          body: 'Se carga tu histórico mensual de un río, embalse o acuífero manteniendo su unidad física original (m3/s, hm3, m, m NGF, etc.).',
        },
        {
          number: '02',
          title: 'Preparación sin inventar datos',
          body: 'Los meses faltantes se conservan como huecos reales sin rellenar con ceros ni interpolaciones, y las fechas o decimales ambiguos requieren tu confirmación.',
        },
        {
          number: '03',
          title: 'Pruebas retrospectivas por horizonte (1 a 48 meses)',
          body: 'Para cada horizonte futuro h+1..h+48, el motor entrena y evalúa de forma independiente modelos univariantes directos (Ridge, persistencia y estacional) sobre orígenes históricos deslizantes.',
        },
        {
          number: '04',
          title: 'Corte automático continuo por KGE',
          body: 'La fase oficial de Predicción respaldada solo avanza de forma continua desde h+1 mientras KGE ≥ 0.60 y exista muestra suficiente. Obtener 0 meses es una conclusión científica válida y honesta.',
        },
        {
          number: '05',
          title: 'Exploración provisional y contraste con referencias',
          body: 'Inmediatamente después del corte oficial, la app visualiza de forma provisional hasta dónde KGE validación y prueba permanecen ≥ 0.30 antes de pasar a No respaldado, permitiendo revisar RMSE y habilidad frente a persistencia.',
        },
      ],
      categoriesSummaryTitle: 'Las tres categorías visuales',
      technicalToggleTitle: 'Detalle técnico del motor y formulación estadística',
      technicalToggleSubtitle:
        'Evaluación con origen deslizante, KGE, RMSE, NSE, referencias y límites de aplicabilidad.',
      engineBlockTitle: 'Motor activo en BasinCast API v1.1.0',
      engineBlockBody:
        'BasinCast API v1.1.0 implementa un motor univariante de horizonte directo (AUTOMATIC_KGE_CONTIGUOUS hasta un techo de análisis de 48 meses) que selecciona en validación entre regresión Ridge, persistencia y referencia estacional para cada horizonte h de forma separada. El límite máximo de evaluación (48 meses) es un techo técnico de búsqueda y nunca una garantía de pronóstico fiable.',
      metricsBlockTitle: 'Métricas reportadas por el servicio',
      metricsBlockItems: [
        {
          term: 'KGE (Kling-Gupta Efficiency)',
          desc: 'Combina correlación temporal, razón de medias (sesgo) y razón de variabilidad (1 es ajuste perfecto). Exige superar 0.60 en predicción oficial continua.',
        },
        {
          term: 'RMSE y habilidades relativas',
          desc: 'Error cuadrático medio en la unidad física original, contrastado frente a persistencia (rmse_skill_vs_persistence) y ciclo estacional (rmse_skill_vs_seasonal). Un KGE > 0.60 no implica automáticamente batir a la persistencia en RMSE.',
        },
        {
          term: 'NSE (Nash-Sutcliffe Efficiency)',
          desc: 'Mide la fracción de varianza explicada frente a la media histórica observada.',
        },
        {
          term: 'Soporte muestral',
          desc: 'Pares disponibles en validación (n_validation_pairs), prueba (n_test_pairs) y ventanas independientes proxy (n_disjoint_origin_windows_proxy).',
        },
      ],
      scopeImportantTitle: 'Distinción clave entre el motor v1.1.0 actual y la investigación ampliada',
      scopeImportantPoints: [
        'La versión operativa BasinCast API v1.1.0 utiliza exclusivamente un enfoque univariante directo (Ridge, persistencia y estacional) sobre una única serie temporal.',
        'Este servicio v1.1.0 NO ejecuta modelos recursivos con variables exógenas climáticas/operativas (ENDO/EXOG) ni esquemas condicionados a escenarios de sequía descritos en artículos metodológicos paralelos del grupo.',
        'Las métricas calculadas provienen de evaluación histórica retrospectiva (rolling-origin backtesting); no constituyen una medida de la precisión futura real ni incluyen intervalos de confianza calibrados.',
      ],
      caveatsTitle: 'Consideraciones técnicas esenciales para la interpretación',
      caveats: [
        {
          title: 'Sensibilidad al datum en acuíferos (m frente a m NGF / profundidad)',
          body: 'En series piezométricas expresadas en cota absoluta sobre el nivel del mar (por ejemplo, 250 m NGF frente a variaciones de pocos metros), la magnitud de referencia eleva artificialmente la componente de media del KGE. Revisa siempre el RMSE en metros y la habilidad respecto a persistencia.',
        },
        {
          title: 'Condiciones no estacionarias y cambios de régimen',
          body: 'Nuevas infraestructuras de regulación, cambios en concesiones de riego, alteraciones climáticas rápidas o trasvases modifican las relaciones estadísticas históricas respecto al comportamiento futuro.',
        },
        {
          title: 'Calidad del dato y meses ausentes',
          body: 'Series cortas, huecos prolongados o cambios de sensor reducen rápidamente los pares de validación/prueba disponibles, produciendo horizontes cortos o 0 meses respaldados (INSUFFICIENT_EVIDENCE).',
        },
        {
          title: 'Recurso hidrológico frente a demanda sectorial',
          body: 'Los resultados describen la variable física aportada en el archivo. Prever el caudal de un río o el volumen de un embalse apoya la planificación agrícola, urbana, industrial o de parques y jardines, pero no sustituye un modelo específico de demanda o asignación.',
        },
      ],
    },
    research: {
      pageTitle: 'Publicaciones científicas y base de investigación',
      pageSubtitle:
        'Trabajos académicos asociados al programa de investigación de BasinCast en modelización y predicción hidrológica.',
      programDisclaimerTitle: 'Nota sobre el alcance del programa de investigación vs. API v1.1.0',
      programDisclaimerBody:
        'Las siguientes referencias documentan el programa científico más amplio del equipo en modelización mensual y planificación hidrológica. Su inclusión no implica que el servicio operativo BasinCast API v1.1.0 implemente todas las metodologías descritas (como enfoques recursivos ENDO/EXOG o condicionamiento por escenarios); la API actual ejecuta evaluación univariante directa automática basada en KGE.',
      openExternalLabel: 'Abrir publicación',
      publications: [
        {
          id: 'swrm-2026',
          statusLabel: 'Artículo científico publicado',
          isPreprint: false,
          authorsAndYear: 'Garcia-Monteagudo, A., Arnaldos, M. & Pardo, M. A. (2026).',
          title:
            'A data-driven framework for monthly hydrological modelling in regulated basins: application to the Jucar Hydrographic Confederation.',
          venueOrPlatform: 'Sustainable Water Resources Management, 12, article 48.',
          summary:
            'Presenta el marco de modelización mensual guiada por datos aplicado a sistemas hídricos regulados en la Confederación Hidrográfica del Júcar.',
          url: 'https://doi.org/10.1007/s40899-026-01362-4',
          urlLabel: 'DOI: 10.1007/s40899-026-01362-4',
        },
        {
          id: 'rs-skill-2026',
          statusLabel: 'Preprint de investigación',
          isPreprint: true,
          authorsAndYear: 'Garcia-Monteagudo, A., Arnaldos, M. & Pardo, M. A. (2026).',
          title:
            'From forecast skill to planning value: multi-horizon data-driven hydrological forecasting for sustainable management of the Jucar River Basin District.',
          venueOrPlatform: 'Research Square (preprint académico, pendiente de revisión por pares).',
          summary:
            'Analiza la predicción hidrológica multihorizonte, la delimitación de horizontes de fiabilidad, la comparación de enfoques ENDO/EXOG y el contraste sistemático frente a persistencia.',
          url: 'https://www.researchsquare.com/article/rs-9726964/v1',
          urlLabel: 'Research Square · rs-9726964/v1',
        },
        {
          id: 'rs-drought-2026',
          statusLabel: 'Preprint de investigación',
          isPreprint: true,
          authorsAndYear: 'Garcia-Monteagudo, A., Arnaldos, M. & Pardo, M. A. (2026).',
          title:
            'Actionable emergence of scenario-conditioned hydrological forecasts for drought planning in regulated Mediterranean basins.',
          venueOrPlatform: 'Research Square (preprint académico, pendiente de revisión por pares).',
          summary:
            'Estudia la separación por escenarios y el valor práctico para la toma de decisiones en planificación frente a sequías en cuencas mediterráneas reguladas.',
          url: 'https://www.researchsquare.com/article/rs-9847659/v1',
          urlLabel: 'Research Square · rs-9847659/v1',
        },
      ],
    },
    footer: {
      leftText: 'BasinCast · Visor científico de pronóstico hidrológico mensual',
      privacyText:
        'Procesamiento transitorio en sesión · Sin almacenamiento persistente en servidor · Solo pronósticos puntuales',
    },
  },
  en: {
    docTitle: 'BasinCast — Monthly Hydrological Forecasting',
    nav: {
      ariaLabel: 'Main navigation',
      home: 'Home',
      newForecast: 'New forecast',
      results: 'Results',
      methodology: 'Methodology',
      research: 'Research',
      languageSwitchAria: 'Switch language between Spanish and English',
      healthTooltipDefault: 'Check external FastAPI engine status',
      healthChecking: 'Checking service…',
      healthActive: 'Engine online',
      healthWaking: 'Engine waking',
      healthVersionMismatch: 'Version mismatch',
      healthRedirectError: 'Redirect on /health',
      healthNonJsonError: 'Non-JSON response',
      healthPointsFrontend: 'URL points to frontend',
      healthInvalidBase: 'Invalid base path',
      healthUnconfigured: 'Proxy unconfigured',
      healthOffline: 'Service offline',
    },
    home: {
      brand: 'BASINCAST',
      headline: 'Hydrological forecasts with transparent reliability limits.',
      description:
        'BasinCast uses monthly historical records to explore the future evolution of rivers, reservoirs, and aquifers. Its results can inform water planning for agriculture, urban supply, industry, parks and gardens, and other uses. Forecast reliability is evaluated automatically from historical evidence; having a dataset does not guarantee a reliable prediction.',
      startAnalysisCta: 'Start analysis',
      viewMethodologyCta: 'How it works',
      viewResearchCta: 'Scientific background',
      resourcesHeading: 'Supported hydrological resources',
      resourcesSubheading:
        'Select the physical water resource whose monthly historical time series you want to evaluate.',
      planningContextTitle: 'From water resource forecasts to sectoral planning',
      planningContextBody:
        'BasinCast directly forecasts the physical water resource series provided in your file (river, reservoir, or aquifer). Water-using sectors — agriculture, urban supply, industry, or parks and gardens — rely on those resource projections as planning context rather than separate direct resource classes.',
      workflowPreviewHeading: 'How the 3-step analysis works',
      workflowSteps: [
        {
          step: 'Step 1',
          title: 'Select resource & upload series',
          detail:
            'Choose river, reservoir, or aquifer with its original physical unit and load a CSV or Excel (.xlsx) record.',
        },
        {
          step: 'Step 2',
          title: 'Inspect dates, decimals & gaps',
          detail:
            'Normalize the monthly calendar transparently in your browser while preserving true missing months and outliers.',
        },
        {
          step: 'Step 3',
          title: 'Review horizon limits & metrics',
          detail:
            'The FastAPI engine automatically determines contiguous KGE reliability limits and generates the downloadable scientific ZIP report.',
        },
      ],
      privacyHeading: 'Privacy & transient session handling',
      privacyBody:
        'BasinCast does not require accounts or a persistent database. Uploaded series are prepared in your browser and transmitted to the calculation service only transiently during an active forecast request.',
    },
    wizard: {
      stepsAriaLabel: 'Analysis stages',
      step1Title: '1. Resource & data',
      step1Subtitle: 'Water resource type and file',
      step2Title: '2. Review & prepare',
      step2Subtitle: 'Dates, unit, and monthly calendar',
      step3Title: '3. Run & explore',
      step3Subtitle: 'Automatic KGE boundary & results',
      step1Heading: '1. Select your hydrological resource',
      step1Intro:
        'The uploaded time series is directly the forecast target variable. Uses such as agriculture, urban supply, industry, or parks and gardens are downstream planning contexts rather than resource classes.',
      resourceTargetNote:
        'A river discharge series directly forecasts river discharge, not irrigation demand.',
      unitQuestionPrefix: 'Are the values in your file measured in',
      unitUnset: 'this unit',
      unitPlaceholder: 'e.g. m3/s, hm3, m NGF',
      unitHelp:
        'Original physical unit of your column. BasinCast never silently converts or rescales units.',
      uploadHeading: '2. Upload monthly historical data',
      uploadHelpCsvXlsx: 'Accepts .csv or .xlsx files',
      uploadMaxLimit: '(max 5 MiB). Base format: date,value',
      uploadExamplePrefix: '(e.g.',
      viewSampleData: 'Load sample data',
      dropzoneTitle: 'Upload your historical time series',
      dropzonePrompt: 'Drag and drop a file here or',
      dropzoneBrowse: 'browse your computer',
      dropzoneHint: 'Sample columns: date,value · ISO dates (2020-01-01,12.3) · max 5 MiB',
      rowsReadLabel: 'rows parsed',
      monthsCountUnit: 'months',
      removeFile: 'Remove file',
      previewHeading: 'Historical series preview',
      unitUndefinedFallback: 'unspecified unit',
      pendingMappingNotice:
        'File loaded. On the next step you can map columns and confirm date or decimal conventions.',
      suggestedIdLabel: 'Series identifier:',
      continueToReview: 'Continue to review',
      errUnsupportedFormat: 'Unsupported file format. Please upload a .csv or .xlsx file.',
      errEmptyFile: 'The selected file is empty.',
      errTooLargePrefix: 'The file size is',
      errTooLargeSuffix: 'and exceeds the 5 MiB limit.',
      errColumnsMissing:
        'The file must contain at least two columns (date and numeric value) with data rows.',
      errTooManyRowsPrefix: 'The file contains',
      errTooManyRowsMiddle: 'rows, exceeding the maximum allowed limit of',
      errTooManyRowsSuffix: 'rows.',
      errUnreadableFile:
        'Could not read the file. Verify it is a valid CSV or an unencrypted Excel (.xlsx) workbook.',
      errPendingNorm: 'The normalized series still has unresolved confirmations in Step 2.',
      errMissingUnit: 'Please enter the physical unit of the series before running the forecast.',
      errInvalidUnit:
        'Invalid physical unit (must be 1 to 64 characters without line breaks, e.g. m3/s, hm3, or m NGF).',
    },
    uploadGuide: {
      title: 'How to prepare your data',
      compactSummary:
        'Accepts CSV (.csv) or Excel (.xlsx) up to 5 MiB and 6,000 rows. Default columns: date and value (one row per month, ISO YYYY-MM-DD dates, decimal point or semicolon CSV). Requires at least 12 calendar months to run and 60+ for chronological KGE validation.',
      expandLabel: 'Show full data preparation guide',
      collapseLabel: 'Hide preparation guide',
      downloadTemplateLabel: 'Download format template (.csv)',
      templateFilename: 'basincast_format_template.csv',
      templateCaveat:
        'Format template only (4 rows): NOT long enough for a validated forecast (requires ≥ 12 calendar months to run and ≥ 60 for chronological validation).',
      formatExampleBadge: 'FORMAT EXAMPLE',
      formatExampleNote:
        'This snippet illustrates column names and date formatting only; 4 rows are NOT sufficient to compute a forecast.',
      formatExampleTitle: 'Minimal CSV structure example',
      formatExampleRowMeaning:
        'Each row represents a single observation and its corresponding date.',
      sections: [
        {
          id: 'files',
          heading: '1. Accepted files and limits',
          bullets: [
            'Accepted formats: CSV (.csv) and Excel (.xlsx).',
            'Maximum file size: 5 MiB.',
            'Maximum source data rows: 6,000 rows.',
            'For Excel (.xlsx), use the first worksheet with a header row (or choose a tab in Step 2 if the workbook has multiple sheets).',
          ],
        },
        {
          id: 'columns',
          heading: '2. Required columns (date and value)',
          bullets: [
            'Default column names are exactly date and value regardless of interface language.',
            'Each row represents one observation and its corresponding date.',
            'If your spreadsheet uses different headers (e.g. fecha and caudal), map them interactively in Step 2 while keeping API fields unchanged.',
          ],
        },
        {
          id: 'dates',
          heading: '3. Date formatting',
          bullets: [
            'Recommend ISO dates: YYYY-MM-DD, preferably the first day of each month (e.g. 2020-01-01), or YYYY-MM.',
            'Avoid ambiguous regional date formats like 03/04/2021 (DD/MM vs MM/DD); if present, you must confirm them explicitly in Step 2.',
          ],
        },
        {
          id: 'values',
          heading: '4. Numeric values and delimiters',
          bullets: [
            'Enter plain numeric observations without unit symbols inside the cells (no "m3/s", "hm3", etc.).',
            'Standard decimal separator: period (e.g. 12.5).',
            'CSV files may use comma (,) or semicolon (;) column delimiters.',
            'For decimal comma values such as 12,5, use a semicolon-delimited CSV (;) and confirm the decimal-comma option in Step 2.',
          ],
        },
        {
          id: 'frequency',
          heading: '5. Temporal frequency and aggregation',
          bullets: [
            'One measurement per calendar month is recommended.',
            'If a file contains multiple observations within the same month (daily or weekly readings), you must explicitly choose mean, sum, or last according to the physical meaning of the variable.',
            'BasinCast never aggregates sub-monthly records silently.',
          ],
        },
        {
          id: 'length',
          heading: '6. Historical record length & missing gaps',
          bullets: [
            'Fewer than 12 calendar months: the model cannot run.',
            'From 12 to 59 calendar months: only an unvalidated seasonal continuation is available, without a reliable KGE prediction horizon.',
            'At least 60 calendar months: chronological validation becomes possible.',
            'Longer, complete, consistent records are preferable, though they never guarantee predictive reliability. Missing months are never invented or interpolated automatically.',
          ],
        },
        {
          id: 'units',
          heading: '7. Physical units independent of resource type',
          bullets: [
            'Select or enter the physical unit independently of the resource type.',
            'Common examples: river discharge in m3/s; reservoir stored volume in hm3; groundwater piezometric head in m NGF or the exact source datum.',
            'Do not assume all variables use hm3/month: monthly mean discharge, stored volume, and groundwater head are distinct physical quantities.',
          ],
        },
        {
          id: 'metadata',
          heading: '8. Metadata fields',
          bullets: [
            'series_id: short alphanumeric identifier for your gauge, reservoir, or piezometer.',
            'data_status: data provenance status (defaults to USER_PROVIDED_UNVERIFIED).',
            'source_description: optional text describing the monitoring network or source.',
            'capacity (reservoirs only): optional physical storage capacity in the same unit. API machine identifiers stay fixed regardless of language.',
          ],
        },
      ],
    },
    normalization: {
      title: 'Review and prepare monthly series',
      subtitle:
        'Verify how your table is interpreted locally before sending it for forecasting. No ambiguity is resolved without your confirmation.',
      rowsLabel: 'rows',
      sepLabel: 'sep',
      xlsxSheetLabel: 'Spreadsheet tab (.xlsx)',
      dateColLabel: 'Date column',
      valueColLabel: 'Numeric value column',
      dateFormatLabel: 'Date format',
      dateFormatAuto: 'Automatic (unambiguous)',
      dateFormatYmd: 'YYYY-MM-DD (ISO)',
      dateFormatDmy: 'DD/MM/YYYY (European)',
      dateFormatMdy: 'MM/DD/YYYY (US)',
      decimalFormatLabel: 'Decimal convention',
      decimalAuto: 'Automatic',
      decimalDot: 'Decimal point (12.45)',
      decimalComma: 'Decimal comma (12,45)',
      decimalEuThousands: 'Dot thousands, comma decimal (1.234,56)',
      decimalUsThousands: 'Comma thousands, dot decimal (1,234.56)',
      ambiguousDatesTitle: 'Ambiguous dates detected',
      ambiguousDatesBody:
        'We cannot assume whether the first number represents day or month. Confirm the true date format in your file:',
      dmyButton: 'Day / Month / Year (DD/MM/YYYY)',
      mdyButton: 'Month / Day / Year (MM/DD/YYYY)',
      mixedDecimalTitle: 'Mixed decimal formatting detected (dot and comma)',
      mixedDecimalBody:
        'Confirm the exact decimal separator used in your value column so numbers are not distorted.',
      commaButton: 'Decimal comma (12,45)',
      dotButton: 'Decimal point (12.45)',
      multiRecordsTitle: 'Multiple records found within the same month',
      multiRecordsMonths: 'months',
      multiRecordsRows: 'rows',
      multiRecordsPrompt:
        'The engine operates on monthly series. Choose explicitly how readings within each month should be aggregated in',
      aggMeanTitle: 'Monthly mean (mean)',
      aggMeanDesc:
        'Typical for sub-monthly flow rates or averaged point level readings.',
      aggSumTitle: 'Monthly sum (sum)',
      aggSumDesc:
        'Appropriate when each row represents an additive volume over a sub-period.',
      aggLastTitle: 'Last observation (last)',
      aggLastDesc:
        'Appropriate when tracking the state or storage level at the end of each month.',
      rateSumWarning:
        'Physical warning: summing flow rates does not yield a valid monthly volume without time integration. Verify whether Monthly mean should be used.',
      switchToAquiferButton: 'Switch resource to «Aquifer» if measuring groundwater depth/head',
      summaryTitle: 'Normalized series summary',
      defaultProvenanceNote: 'Default provenance: USER_PROVIDED_UNVERIFIED',
      metricPeriod: 'Period',
      metricCalendarMonths: 'Calendar months',
      metricValidObs: 'Valid obs.',
      metricMissingMonths: 'Missing months',
      metricGroupedMonths: 'Grouped months',
      metricVariableUnit: 'Resource & unit',
      aggAppliedPrefix: 'Aggregation:',
      directMonthlySeries: 'Direct monthly series',
      chartTitle:
        'Prepared monthly series (gaps indicate missing months; no interpolation is applied)',
      outliersPrefix: 'flagged outlier(s) (preserved unmodified)',
      issuesShow: 'Show details for',
      issuesHide: 'Hide details for',
      issuesToggleSuffix: 'excluded row(s)',
      issueColRow: 'Row',
      issueColDate: 'Raw date',
      issueColValue: 'Raw value',
      issueColReason: 'Reason',
      originalTableTitle: 'Original file',
      originalTableRowsSuffix: 'first rows',
      preparedTableTitle: 'Prepared series',
      missingCellLabel: '(missing)',
      backButton: 'Change file or resource',
      downloadNormalizedCsv: 'Download normalized CSV',
      confirmContinueButton: 'Confirm series & continue',
      errSameColumns:
        'The date column and numeric value column cannot be the same. Select two distinct columns.',
      insufficientHistoryTitle: 'Insufficient historical record to run the model (< 12 calendar months)',
      insufficientHistoryBody:
        'With fewer than 12 calendar months the forecasting engine cannot run. Upload a series covering at least 12 months (and at least 60 months for chronological KGE validation).',
      shortHistoryTitle: 'Short record (12–59 calendar months): no validated KGE horizon',
      shortHistoryBody:
        'With 12 to 59 calendar months only an unvalidated seasonal continuation is available (0 KGE-supported prediction months). Chronological validation requires at least 60 calendar months.',
    },
    execution: {
      confirmedSeriesPrefix: 'Confirmed series',
      heading: 'Automatic reliability horizon evaluation',
      introPrefix:
        'The engine automatically evaluates the historical record up to an analysis ceiling of',
      introCeiling: 'months',
      introCriterion: 'criterion',
      introThreshold: 'official KGE threshold',
      periodLabel: 'Period',
      validObsLabel: 'Valid obs.',
      unitLabel: 'Physical unit',
      identifierLabel: 'Identifier',
      advancedToggle: 'Advanced metadata (series identifier and data provenance',
      advancedWithCapacitySuffix: ', reservoir capacity',
      seriesIdLabel: 'Identifier',
      dataStatusLabel: 'Data provenance status',
      dataStatusDefaultOption: 'Omit field (let backend apply default)',
      sourceDescLabel: 'Source description',
      capacityLabel: 'Maximum reservoir capacity',
      capacityPlaceholder: 'Optional — leave blank if not applicable',
      capacityHelp: 'Only transmitted if a strictly positive value is entered.',
      backToReview: 'Back to review',
      calculateForecast: 'Run forecast',
      calculatingStatus: 'Evaluating horizons up to analysis ceiling…',
      slowWakeupNotice:
        'Automatic horizon evaluation (or remote service cold wake-up) is currently running. Please wait without resubmitting.',
      errorBusyTitle: 'The calculation engine is busy with another request',
      errorWakeupTitle: 'The calculation service is waking up or timed out',
      errorMismatchTitle: 'Incompatible API version or response contract',
      errorGenericTitle: 'Could not complete request',
      retryButton: 'Retry manually',
      checkHealthButton: 'Check service',
      htmlDiagPrefix: 'HTML diagnostics',
      invalidFieldsPrefix: 'Incompatible or missing fields:',
      invalidFieldsMoreSuffix: 'more',
      errMalformedJson: 'with malformed JSON payload returned by proxy or upstream.',
      errBusy429:
        'The calculation engine is already processing another request (HTTP 429). Wait a few seconds before retrying manually.',
      errHtmlPrefix: 'The server returned an HTML page instead of JSON',
      errNonJson: 'Non-JSON response',
      err200BadJson: 'HTTP 200 response declared JSON, but the body could not be parsed.',
      err200Html: 'Request returned HTML instead of BasinCast v1.1.0 JSON',
      errUnexpectedFormat: 'Unexpected response format in HTTP 200 payload.',
      errNetworkLocal:
        'Could not reach the local Node proxy server. Check your connection or wait a few seconds before retrying manually.',
      errZipNetwork:
        'Could not download the scientific ZIP report. Wait a few seconds if the engine was busy and retry manually.',
      errBrowserRedirect:
        'The embedded preview ingress intercepted /api/forecast with an HTTP 302 redirect (session cookie check /__cookie_check.html) before the request reached Node.js. Open the app in a standalone top-level browser tab or its deployed URL and retry.',
      errProxyRoutingHtml:
        'The embedded preview returned HTML or a redirect (/__cookie_check.html) before reaching the Node.js proxy (/api/forecast), not BasinCast JSON. Open the app in a standalone top-level browser tab or deployed URL; this is not a CSV/XLSX data format error.',
      errInsufficientHistoryBlock:
        'Insufficient historical data: at least 12 calendar months are required to run the model (and 60+ for chronological validation).',
    },
    results: {
      emptyTitle: 'No forecast results in this session yet',
      emptyBody:
        'Upload and confirm a monthly historical series under "New forecast" to run automatic KGE evaluation and view results here.',
      emptyCta: 'Go to New forecast',
      zeroSupportedHeadline: 'No reliable prediction horizon demonstrated',
      fullCeilingHeadline: 'Empirical support verified across all {ceiling} evaluated months',
      supportedHeadlineSingular: 'Supported prediction horizon: 1 month',
      supportedHeadlinePlural: 'Supported prediction horizon: {n} months',
      latestObservedLabel: 'Latest observed month:',
      issueDateLabel: 'Issue date:',
      validObsLabel: 'Valid observations:',
      monthsWord: 'months',
      analysisCeilingLabel: 'Analysis ceiling:',
      downloadCsv: 'Download CSV',
      downloadZip: 'Download scientific ZIP',
      downloadingZip: 'Downloading ZIP…',
      analyzeAnother: 'Analyze another series',
      officialFirstHorizonKgeLabel: 'First supported horizon KGE',
      noSupportLabel: 'Not supported',
      validationLabel: 'Validation:',
      officialThresholdPrefix: 'Official threshold: KGE ≥',
      provisionalNotePrefix: 'Provisional exploration threshold:',
      greenShort: 'Green: ≥',
      amberShort: 'Amber: ≥ 0.30',
      grayShort: 'Gray: cutoff/insuff.',
      aquiferDatumTitle: 'Technical note on aquifer levels',
      aquiferDatumBody:
        'KGE computed on absolute piezometric elevations depends on the vertical reference datum (e.g. meters NGF / sea level vs depth to water). Always inspect RMSE in physical units and skill versus persistence before operational decisions.',
      trajectoryTitle: 'Observed monthly trajectory & projected continuation',
      trajectorySubtitle:
        'Solid green: PREDICTION · Dashed amber: provisional EXPLORATION (KGE ≥ 0.30) · Dotted gray: NOT_SUPPORTED.',
      pointForecastNote:
        'The software returns point forecasts only, without calibrated uncertainty intervals.',
      supportedSectionTitle: 'Supported prediction',
      supportedSectionSubtitle: 'Officially supported contiguous subset',
      supportedEmptyAlert:
        'No reliable prediction horizon was demonstrated for this record under the official threshold (KGE ≥ {threshold}). This is a valid scientific finding.',
      guidanceSectionTitle: 'Subsequent horizons',
      guidanceSectionSubtitle:
        'Preliminary continuation split into provisional Exploration (amber) and Not supported (gray). Not a validated prediction.',
      guidanceAllSupportedAlert:
        'All evaluated months up to the analysis ceiling ({ceiling} months) qualified within supported prediction.',
      tableHorizon: 'Horizon',
      tableCategory: 'Category',
      tableTargetDate: 'Target date',
      tableValue: 'Value',
      tableModel: 'Model',
      tableLimitReason: 'Limit reason',
      kgeChartTitle: 'Historical KGE quality by lead month & thresholds',
      kgeChartSubtitle:
        'Shows the official threshold ({threshold}) and provisional exploration threshold (0.30). Horizons without measurement (null / insufficient evidence) are marked × and never interpolated.',
      whyEndTitle: 'Why do continuous categories end?',
      officialCutoffLabel: 'Official prediction cutoff:',
      firstUnsupportedConnector: 'the first unsupported horizon reported by the engine is',
      dueToConnector: 'due to',
      allCeilingSupportedNote:
        'All evaluated horizons up to the {ceiling}-month ceiling met the official threshold ({threshold}) without interruption.',
      exploratoryCutoffLabel: 'Provisional exploration cutoff (KGE ≥ 0.30):',
      movesToNotSupportedAt: 'the continuous sequence transitions to Not supported at',
      continuityRulePrefix: 'Continuity rule:',
      explorerTitle: 'Horizon-by-horizon evidence (direct univariate forecasting)',
      explorerSubtitle:
        'Select any evaluated lead month to inspect category, winning model (Ridge / persistence / seasonal), KGE, NSE, and benchmark skill.',
      explorerTablistAria: 'Evaluated horizon selector',
      explorerTargetDatePrefix: 'Target date:',
      explorerModelLabel: 'Direct univariate model',
      explorerKgeVal: 'Validation KGE',
      explorerKgeTest: 'Test KGE',
      explorerRmsePersistence: 'Persistence RMSE',
      explorerRmseSeasonal: 'Seasonal RMSE',
      explorerSkillPersistence: 'Skill vs persistence',
      explorerSkillSeasonal: 'Skill vs seasonal',
      explorerPairsLabel: 'Val. / Test pairs',
      explorerWindowsLabel: 'Disjoint windows (proxy)',
      explorerApiLabel: 'API label',
      explorerSupportReasonLabel: 'Support reason',
      detailsToggleTitle:
        'Complete horizon metrics table, ZIP audit hash & raw JSON',
      detailsToggleSubtitle:
        'Includes KGE, NSE, persistence/seasonal RMSE, relative skill scores, zip_sha256, and raw engine payload.',
      apiInterpretationTitle: 'API interpretation field:',
      rawJsonTitle: 'Raw FastAPI v1.1.0 JSON response',
      showJson: 'Show JSON',
      hideJson: 'Hide JSON',
      metricsEmptyNotice: 'The external engine returned no rows in response.metrics.',
      metricsTitle: 'Horizon evaluation metrics table',
      metricsSubtitlePrefix:
        'Direct univariate horizon forecasting (Ridge / persistence / seasonal). RMSE in',
      metricsSubtitleSuffix:
        'KGE above threshold does not automatically guarantee lower RMSE than persistence.',
      metricsHorizonCountSingular: 'horizon',
      metricsHorizonCountPlural: 'horizons',
      metricsColCategory: 'Visual category',
      metricsColSupport: 'Contiguous support',
      metricsSupportedYes: '● Yes (supported)',
      metricsSupportedRecovered: '▲ Rebounded after cutoff',
      metricsSupportedNo: '○ No',
      chartEmptyNotice: 'No valid numeric observations are available to plot.',
      chartObservedLegend: 'Observed history',
      chartLast3Years: 'Last 3 years',
      chartAllMonthsPrefix: 'All',
      chartHoverPrompt:
        'Hover across the chart to inspect any month, exact value, selected model, and visual category.',
      chartHoverDate: 'Date:',
      chartHoverValue: 'Value:',
      chartHoverHorizon: 'Horizon:',
      chartHoverModel: 'Model:',
      chartMissingOrigin: '○ Missing in source',
      chartOutlierObs: '▲ Observed (flagged outlier)',
      chartRegularObs: '● Historical observation',
      chartMissingValue: 'Missing month (no reading)',
      chartIssueMarker: 'Issued:',
      chartStartMarker: 'Start',
      chartOfficialLinePrefix: 'Official prediction:',
      chartExploratoryLinePrefix: 'Exploration (0.30):',
      chartCapacityPrefix: 'Capacity:',
      kgeEmptyNotice: 'No horizon metrics available to plot the KGE profile.',
      kgeLegendVal: 'Validation KGE',
      kgeLegendOfficial: 'Official threshold',
      kgeLegendProvisional: 'Provisional threshold 0.30 (study)',
      kgeLegendMissing: 'Missing KGE (null / insufficient evidence)',
      kgeHoverPrompt:
        'Inspect any lead month: breaks in the curve mark null/NaN values without statistical evidence, never zeros.',
      kgeHoverTest: 'Test KGE:',
      kgeHoverVal: 'Val. KGE:',
      kgeHoverPairs: 'Val./Test pairs:',
      kgeHoverNull: 'Unmeasured (null)',
      kgeWithinOfficial: '● Within contiguous supported horizon',
      kgeXAxisLabel: 'Evaluated lead horizon (months ahead)',
      kgeProvisionalLabel: 'Provisional threshold note:',
    },
    sampleModal: {
      title: 'Compatible sample datasets',
      subtitle:
        'Load either benchmark series to inspect local normalization and run a live forecast through the external engine.',
      closeAria: 'Close sample datasets modal',
      sample1Title: '1. Reference river series (432 months · 1988–2023)',
      sample1Desc:
        'Standard ISO date,value layout in hm3/month (36 years of continuous monthly inflow).',
      sample1Load: 'Load 432-month series',
      sample2Title: '2. European semicolon CSV with decimal comma (60 months)',
      sample2Desc: 'Columns fecha;caudal with DD/MM/YYYY dates and decimal comma in m3/s.',
      sample2Load: 'Test European format wizard',
      downloadCsv: 'Download CSV',
    },
    methodology: {
      pageTitle: 'Hydrological evaluation methodology',
      pageSubtitle:
        'How BasinCast API v1.1.0 evaluates how far ahead historical evidence genuinely supports a forecast.',
      simpleSectionTitle: 'In 5 straightforward steps',
      simpleSteps: [
        {
          number: '01',
          title: 'Upload a monthly resource record',
          body: 'Provide historical monthly observations for a river, reservoir, or aquifer in its original physical unit (e.g. m3/s, hm3, m, m NGF).',
        },
        {
          number: '02',
          title: 'Prepare dates without inventing readings',
          body: 'Missing months are preserved as real gaps without zero-filling or interpolation, and ambiguous dates or decimal separators require explicit confirmation.',
        },
        {
          number: '03',
          title: 'Test retrospective forecasts at every horizon (1–48 months)',
          body: 'For each future lead h+1..h+48 independently, the engine evaluates direct univariate models (Ridge, persistence, and seasonal) across rolling historical windows.',
        },
        {
          number: '04',
          title: 'Set the continuous KGE boundary automatically',
          body: 'Official Supported prediction advances continuously from h+1 only while KGE ≥ 0.60 and sample support holds. Returning 0 months is a valid, transparent finding.',
        },
        {
          number: '05',
          title: 'Inspect provisional exploration & benchmarks',
          body: 'Beyond the official cutoff, the dashboard displays where validation and test KGE remain ≥ 0.30 provisionally before transitioning to Not supported, alongside RMSE and persistence skill.',
        },
      ],
      categoriesSummaryTitle: 'Three visual horizon categories',
      technicalToggleTitle: 'Technical methodology, evaluation metrics, and statistical formulation',
      technicalToggleSubtitle:
        'Rolling-origin testing, KGE components, RMSE, NSE, benchmarks, and model scope.',
      engineBlockTitle: 'Engine implemented in BasinCast API v1.1.0',
      engineBlockBody:
        'BasinCast API v1.1.0 runs a direct univariate horizon-by-horizon forecasting engine (AUTOMATIC_KGE_CONTIGUOUS up to a 48-month technical analysis ceiling) selecting among Ridge regression, persistence, and seasonal reference independently for each lead h. The 48-month ceiling is an upper evaluation search limit, never a guarantee of 48 reliable forecast months.',
      metricsBlockTitle: 'Metrics returned by the API',
      metricsBlockItems: [
        {
          term: 'KGE (Kling-Gupta Efficiency)',
          desc: 'Integrates correlation, mean ratio (bias), and variability ratio (1 is ideal). Official continuous prediction requires KGE ≥ 0.60 and sufficient sample evidence.',
        },
        {
          term: 'RMSE and benchmark skill scores',
          desc: 'Root Mean Square Error in original physical units, compared against persistence (rmse_skill_vs_persistence) and seasonal climatology (rmse_skill_vs_seasonal). High KGE does not automatically imply beating persistence RMSE.',
        },
        {
          term: 'NSE (Nash-Sutcliffe Efficiency)',
          desc: 'Measures explained variance relative to the historical observed mean.',
        },
        {
          term: 'Sample size & independence proxies',
          desc: 'Counts available pairs in validation (n_validation_pairs), test (n_test_pairs), and disjoint origin windows proxy (n_disjoint_origin_windows_proxy).',
        },
      ],
      scopeImportantTitle: 'Important scope distinction: API v1.1.0 vs. broader research methods',
      scopeImportantPoints: [
        'BasinCast API v1.1.0 currently implements a univariate direct-horizon engine using Ridge, persistence, and seasonal approaches only.',
        'It does NOT claim to implement recursive ENDO/EXOG multivariable frameworks or scenario-conditioned drought decision models described in separate research papers.',
        'Historical backtesting metrics are retrospective validation measures — they are not measured future forecast accuracy and no calibrated uncertainty bands are provided.',
      ],
      caveatsTitle: 'Key technical caveats for interpretation',
      caveats: [
        {
          title: 'Groundwater datum sensitivity (m vs. m NGF / depth to water)',
          body: 'When groundwater levels are expressed as absolute elevations above sea level (e.g. m NGF around 200 m while seasonal fluctuations are only a few meters), large mean elevation values affect KGE interpretation. Always inspect RMSE in physical units and skill versus persistence.',
        },
        {
          title: 'Changing or non-stationary basin conditions',
          body: 'Reservoir operating rule shifts, upstream abstractions, rapid land-use change, or climatic non-stationarity can cause historical statistical patterns to diverge from future conditions.',
        },
        {
          title: 'Record length and missing observations',
          body: 'Short series or multi-month gaps reduce validation and test pairs, leading to shorter supported horizons or 0 supported months (INSUFFICIENT_EVIDENCE).',
        },
        {
          title: 'Resource availability vs. sectoral water demand',
          body: 'Uploaded records forecast the physical variable directly. River, reservoir, or aquifer forecasts help inform agriculture, urban supply, industry, or parks and gardens planning, without replacing dedicated water-demand models.',
        },
      ],
    },
    research: {
      pageTitle: 'Scientific publications and research basis',
      pageSubtitle:
        'Peer-reviewed article and preprints documenting the research program behind BasinCast.',
      programDisclaimerTitle: 'Research program scope vs. deployed API v1.1.0',
      programDisclaimerBody:
        'These publications document the broader scientific research program on monthly hydrological modelling and water-planning value. Listing them does not imply that the live BasinCast API v1.1.0 implements every method described in all papers (such as ENDO/EXOG multivariable recursive schemes or scenario conditioning).',
      openExternalLabel: 'Open external link',
      publications: [
        {
          id: 'swrm-2026',
          statusLabel: 'Published peer-reviewed article',
          isPreprint: false,
          authorsAndYear: 'Garcia-Monteagudo, A., Arnaldos, M. & Pardo, M. A. (2026).',
          title:
            'A data-driven framework for monthly hydrological modelling in regulated basins: application to the Jucar Hydrographic Confederation.',
          venueOrPlatform: 'Sustainable Water Resources Management, 12, article 48.',
          summary:
            'Presents the peer-reviewed data-driven monthly hydrological modelling framework developed and evaluated in regulated systems of the Jucar Hydrographic Confederation.',
          url: 'https://doi.org/10.1007/s40899-026-01362-4',
          urlLabel: 'DOI: 10.1007/s40899-026-01362-4',
        },
        {
          id: 'rs-skill-2026',
          statusLabel: 'Research preprint',
          isPreprint: true,
          authorsAndYear: 'Garcia-Monteagudo, A., Arnaldos, M. & Pardo, M. A. (2026).',
          title:
            'From forecast skill to planning value: multi-horizon data-driven hydrological forecasting for sustainable management of the Jucar River Basin District.',
          venueOrPlatform: 'Research Square (research preprint, not yet peer-reviewed journal publication).',
          summary:
            'Describes multi-horizon forecasting, automatic reliability horizons, comparative ENDO/EXOG approaches, and systematic persistence benchmarking.',
          url: 'https://www.researchsquare.com/article/rs-9726964/v1',
          urlLabel: 'Research Square · rs-9726964/v1',
        },
        {
          id: 'rs-drought-2026',
          statusLabel: 'Research preprint',
          isPreprint: true,
          authorsAndYear: 'Garcia-Monteagudo, A., Arnaldos, M. & Pardo, M. A. (2026).',
          title:
            'Actionable emergence of scenario-conditioned hydrological forecasts for drought planning in regulated Mediterranean basins.',
          venueOrPlatform: 'Research Square (research preprint, not yet peer-reviewed journal publication).',
          summary:
            'Describes scenario separation and operational decision value for drought planning across regulated Mediterranean river basins.',
          url: 'https://www.researchsquare.com/article/rs-9847659/v1',
          urlLabel: 'Research Square · rs-9847659/v1',
        },
      ],
    },
    footer: {
      leftText: 'BasinCast · Scientific Monthly Hydrological Forecasting Viewer',
      privacyText:
        'Transient session processing · No server data persistence · Point forecasts only',
    },
  },
};

export function getTranslations(locale: AppLocale): AppTranslations {
  return TRANSLATIONS[locale];
}
