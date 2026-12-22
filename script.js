const INITIAL_DATA = { clients: [], movs: [], inv: [], invoices: [], trash: [] };
const TRASH_RETENTION_MS = 24 * 60 * 60 * 1000;

const STORAGE_KEY = 'rapibarbe_db_v3';
const CONFIG_KEY = 'rapibarbe_config_v2';
const LAST_SYNC_KEY = 'rapibarbe_last_sync_v1';
const CONSUMIDOR_FINAL_BARBERIA = 'Venta Rápida / Consumidor Final';
const CONSUMIDOR_FINAL_BARBERO = '';
const CONSUMIDOR_FINAL_COMPOSITE = 'Venta Rápida / Consumidor Final';

const CLIENT_TIER_META = {
  DIAMOND: { key: 'DIAMOND', label: 'Diamante', emoji: '💎', limit: 500000 },
  ORO:     { key: 'ORO',     label: 'Oro',      emoji: '🥇', limit: 300000 },
  PLATA:   { key: 'PLATA',   label: 'Plata',    emoji: '🥈', limit: 200000 },
  COBRE:   { key: 'COBRE',   label: 'Cobre',    emoji: '🥉', limit: 100000 }
};

const INVOICE_BRANDS = {
  WMARK: { key: 'WMARK', label: 'Wmark', prefix: 'WM', subtitle: 'Wmark Pro Grooming & Barber Supplies' },
  VGR:   { key: 'VGR',   label: 'VGR',   prefix: 'VGR', subtitle: 'VGR Professional Barber Equipment' },
  MOSKU: { key: 'MOSKU', label: 'Mosku', prefix: 'MK', subtitle: 'Mosku Barber & Precision Tools' },
  OTRA:  { key: 'OTRA',  label: 'Otra',  prefix: 'FAC', subtitle: 'Proveedor / Comprobante Externo' }
};

const RAPIBARBE_MEDIA_DB = 'rapibarbe_media_db';
const RAPIBARBE_MEDIA_DB_VERSION = 2;
const MEDIA_STORE_PHOTOS = 'product_photos';
const MEDIA_STORE_INVOICES = 'invoice_files';
const APP_STATE_STORE = 'app_state';
const APP_STATE_MAIN_KEY = 'main_db';
const TASK_IDB_PREFIX = 'TSK::';
const RAPIBARBE_DEVICE_ID_KEY = 'rapibarbe_device_id_v1';
const RAPIBARBE_DIRTY_KEY = 'rapibarbe_pending_sync_v1';
const RAPIBARBE_CLOUD_REV_KEY = 'rapibarbe_cloud_rev_v1';
const RAPIBARBE_DIRTY_MEDIA_KEY = 'rapibarbe_dirty_media_v1';
const RAPIBARBE_MEDIA_REVS_KEY = 'rapibarbe_synced_media_revs_v1';
const ALERTS_CONFIG_KEY = 'rapibarbe_alerts_config_v1';
const SEEN_ALERTS_KEY = 'rapibarbe_seen_alerts_v1';
const CUSTOM_ALERT_AUDIO_KEY = 'custom_alert_audio';

const invPhotoCache = new Map();
const taskPhotoCache = new Map();
const invoiceFileCache = new Map();
const dirtyMediaMap = new Map();
let syncedMediaRevs = {};
let mediaDbPromise = null;
let idbMainSaveTimer = null;
let idbMainSaveInFlight = Promise.resolve(true);

const LIST_PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 180;
let movsDisplayLimit = LIST_PAGE_SIZE;
let invDisplayLimit = LIST_PAGE_SIZE;
const searchDebounceTimers = {};
const productSearchDebounceTimers = {};
let lastInvViewportIsMobile = typeof window !== 'undefined' ? window.innerWidth <= 768 : false;
let lastZoneDropdownSignature = '';
let unifiedOpsCache = null;
let unifiedOpsCacheVersion = 0;
let unifiedOpsBuiltVersion = -1;
let unifiedOpsCacheLen = -1;
let deferredPwaInstallPrompt = null;
let alertsMonitorTimer = null;
let alertsConfig = { lowStockThreshold: 3, soundType: 'chime', customSoundName: '', browserNotify: false };
let seenAlertsRegistry = {};
let activeAlertsModalFilter = 'TODAS';
let activeAlarmTaskId = '';
let customAlertAudioDataUrl = '';
let customAlertAudioMime = '';

// Índices en memoria O(1) para respuestas instantáneas en búsquedas y saldos
let clientsById = new Map();
let clientsByNormalizedName = new Map();
let invByCode = new Map();
let invById = new Map();
let movsByClientKey = new Map();
let pendingQuickPhotoCodigo = '';
let bulkPhotoUploadSource = 'inv';
let currentProductModalThumb = '';
let activeInvoiceModalMode = 'ATTACH';
let currentInvoiceAttachment = null;
let currentInvoiceAttachmentRemoved = false;
let currentInvoiceAiDraft = null;
let activePreviewBlobUrls = [];
let currentViewedInvoiceFileId = '';

const RAPIBARBE_PRE_IMPORT_BACKUP_KEY = 'rapibarbe_pre_import_backup_v1';
const RAPIBARBE_INV_ALIASES_KEY = 'rapibarbe_inv_aliases_v1';
const TASK_CATEGORIES = {
  GENERAL:   { key: 'GENERAL',   label: '📌 General' },
  COMPRAS:   { key: 'COMPRAS',   label: '🛒 Compras / Proveedores' },
  LOGISTICA: { key: 'LOGISTICA', label: '🚚 Logística / Ruta' },
  STOCK:     { key: 'STOCK',     label: '📦 Stock / Depósito' },
  CONTENIDO: { key: 'CONTENIDO', label: '🎥 Contenido / Redes' },
  ADMIN:     { key: 'ADMIN',     label: '🧾 Administración' }
};

let db = { clients: [], movs: [], inv: [], orders: [], tasks: [], invoices: [], trash: [] };
let config = { pin: '1234', cloudKey: '', cloudBin: '', geminiKey: '' };
let activeTrashFilter = 'TODOS';
let pendingTrashConfirmAction = null;
let trashCountdownTimer = null;
let activeRouteFilter = 'TODOS';
let activeOrderFilter = 'PENDIENTE';
let activeOrderViewMode = 'TABLE';
let activeOrderGroupBy = 'ZONA';
const collapsedOrderGroups = new Set();
let activeTaskFilter = 'PENDIENTES';
let activeReportZone = 'TODAS';
let activeReportClient = 'TODOS';
let lastClientDropdownSignature = '';
let activeClientHistoryId = '';
let activeClientHistoryType = 'TODOS';
let activeReportPreset = 'ALL';
let activeInvFilter = 'TODOS';
let activeInvoiceBrandFilter = 'TODAS';
let activeInvoiceStatusFilter = 'TODAS';
let currentPrintInvoiceId = '';
let lastBlockedCreditContext = '';
let invFeedbackTimer = null;
const selectedInvCodes = new Set();
let activeInvSummaryScope = 'ALL';
let activeInvSummaryBasis = 'STOCK';
let lastEditedInvFlash = null;
let currentProductModalFoto = '';
let currentProductModalAliases = [];
let currentComboComponents = [];
let invQuickSingleDraft = null;
let invPendingBatchOps = [];
let invBatchUidSeq = 1;
let invVoiceCollapsed = false;
let returnNewClientToSaleForm = false;
let returnEditedClientContext = null;
let returnProductModalContext = null;
let allowDuplicateClientConfirm = false;
let allowDuplicateProductConfirm = false;
let pendingBulkImportPlan = null;
let lastEditedClientFlash = null;
let currentCart = [];
let editOpCart = [];
let lastDetectedOrder = null;
let lastQuickSingleOp = null;
let quickSingleDraft = null;
let pendingBatchOps = [];
let batchUidSeq = 1;
let batchGroupSeq = 1;
let movExtraOps = [];
let extraOpUidSeq = 1;
let newTaskImages = [];
let editTaskImages = [];
let newTaskTags = [];
let editTaskTags = [];
let pendingExcelImportWorkbook = null;
let pendingExcelImportPlan = null;
let pendingExcelImportFileName = '';
let isSyncingNow = false;
let syncLockStartedAt = 0;
let syncPhase = '';
let syncIsFastExit = false;
let isRealOnlineState = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
let inFlightConnectivityResume = null;
let lastConnectivityResumeAt = 0;
let lastFocusSyncAt = 0;
let hasPendingCloudSave = false;
let cloudConnectionState = 'disconnected';
let lastSyncAt = '';
let lastSyncErrorMsg = '';
let lastSyncErrorKind = '';
let lastSyncErrorDetail = '';
let cloudSyncPaused = false;
let mediaMigrationPromise = null;
let cachedGeminiModel = '';
let cachedGeminiModelList = null;
let cachedGeminiModelListKey = '';
const CLOUD_FETCH_TIMEOUT_MS = 15000;
const CLOUD_SYNC_LOCK_MAX_MS = 35000;
const REAL_NET_PROBE_TIMEOUT_MS = 3500;

const fmtMoney = (n) => '$' + Math.max(0, Math.round(Number(n) || 0)).toLocaleString('es-AR');
const fmtInvProfit = (n) => {
  const num = Math.round(Number(n) || 0);
  if (num < 0) return '-$' + Math.abs(num).toLocaleString('es-AR');
  return '$' + num.toLocaleString('es-AR');
};
function calcInvMarginPct(costo, venta) {
  const c = Number(costo) || 0;
  const v = Number(venta) || 0;
  if (c <= 0) return null;
  return Math.round(((v - c) / c) * 100);
}
function computeSalePriceFromMarginPct(costo, marginPct) {
  const c = Number(costo) || 0;
  const pct = Number(marginPct);
  if (c <= 0 || !Number.isFinite(pct)) return null;
  return Math.max(0, Math.round(c * (1 + (pct / 100))));
}
function isOperationProfitEligible(tipo) {
  const norm = normalizeOpType(tipo);
  return norm === 'VENTA CONTADO' || norm === 'VENTA A CREDITO' || norm === 'PEDIDO' || norm.startsWith('PEDIDO (');
}
function resolveOperationItemUnitCost(item, invList = db.inv) {
  if (!item) return 0;
  const code = String(item.codigo || '').trim().toUpperCase();
  const useIndex = invList === db.inv && invByCode.size > 0;
  let prod = code
    ? (useIndex ? (invByCode.get(code) || null) : ((invList || []).find(p => String(p.codigo || '').trim().toUpperCase() === code) || null))
    : null;
  if (!prod && item.producto) {
    const targetName = normalizeComparisonText(item.producto);
    if (targetName) {
      prod = (invList || []).find(p => normalizeComparisonText(p.producto) === targetName) || null;
    }
  }
  if (!prod) return 0;
  return isInvCombo(prod) ? computeComboCost(prod, invList) : Math.max(0, Number(prod.costo) || 0);
}
function computeOperationProfitMetrics({ tipo, items = [], monto = null, storedCostoTotal = null, storedGanancia = null, storedPorcentaje = null } = {}) {
  if (!isOperationProfitEligible(tipo)) {
    return {
      applicable: false,
      hasCost: false,
      costoTotal: 0,
      ventaEfectiva: 0,
      gananciaEstimada: 0,
      porcentajeGanancia: null,
      costedCount: 0,
      totalItemsCount: 0,
      partialCost: false,
      uncostedCount: 0,
      fromStored: false
    };
  }

  const list = Array.isArray(items) ? items : [];
  let sumItems = 0;
  let sumCost = 0;
  let costedCount = 0;

  list.forEach(it => {
    const qty = Math.max(1, Number(it?.qty) || 1);
    const precio = Math.max(0, Number(it?.precio) || 0);
    sumItems += qty * precio;
    const unitCost = resolveOperationItemUnitCost(it);
    if (unitCost > 0) {
      costedCount++;
      sumCost += unitCost * qty;
    }
  });

  const hasExplicitMonto = monto !== null && monto !== undefined && String(monto).trim() !== '' && Number.isFinite(Number(monto));
  const ventaEfectiva = Math.round(hasExplicitMonto ? Math.max(0, Number(monto)) : Math.max(0, sumItems));

  if (costedCount > 0) {
    const costoTotal = Math.round(sumCost);
    const gananciaEstimada = Math.round(ventaEfectiva - costoTotal);
    const porcentajeGanancia = costoTotal > 0 ? Math.round((gananciaEstimada / costoTotal) * 100) : null;
    return {
      applicable: true,
      hasCost: true,
      costoTotal,
      ventaEfectiva,
      gananciaEstimada,
      porcentajeGanancia,
      costedCount,
      totalItemsCount: list.length,
      partialCost: costedCount < list.length,
      uncostedCount: Math.max(0, list.length - costedCount),
      fromStored: false
    };
  }

  const storedCostNum = Number(storedCostoTotal);
  const storedGanNum = Number(storedGanancia);
  if (Number.isFinite(storedCostNum) && storedCostNum > 0 && Number.isFinite(storedGanNum)) {
    const costoTotal = Math.round(storedCostNum);
    const gananciaEstimada = Math.round(storedGanNum);
    const pctNum = Number(storedPorcentaje);
    const porcentajeGanancia = Number.isFinite(pctNum)
      ? Math.round(pctNum)
      : (costoTotal > 0 ? Math.round((gananciaEstimada / costoTotal) * 100) : null);
    return {
      applicable: true,
      hasCost: true,
      costoTotal,
      ventaEfectiva,
      gananciaEstimada,
      porcentajeGanancia,
      costedCount: Math.max(1, list.length),
      totalItemsCount: Math.max(1, list.length),
      partialCost: false,
      uncostedCount: 0,
      fromStored: true
    };
  }

  return {
    applicable: true,
    hasCost: false,
    costoTotal: 0,
    ventaEfectiva,
    gananciaEstimada: 0,
    porcentajeGanancia: null,
    costedCount: 0,
    totalItemsCount: list.length,
    partialCost: false,
    uncostedCount: list.length,
    fromStored: false
  };
}
function attachProfitFieldsToRecord(record, items, monto, tipo) {
  if (!record || typeof record !== 'object') return record;
  const metrics = computeOperationProfitMetrics({ tipo, items, monto });
  if (metrics.applicable && metrics.hasCost) {
    record.costoTotal = metrics.costoTotal;
    record.gananciaEstimada = metrics.gananciaEstimada;
    if (metrics.porcentajeGanancia !== null && Number.isFinite(metrics.porcentajeGanancia)) {
      record.porcentajeGanancia = metrics.porcentajeGanancia;
    } else {
      delete record.porcentajeGanancia;
    }
  } else {
    delete record.costoTotal;
    delete record.gananciaEstimada;
    delete record.porcentajeGanancia;
  }
  return record;
}
function renderOperationProfitSummaryHtml(metrics, extraClass = '') {
  if (!metrics || !metrics.applicable) return '';
  if (!metrics.hasCost) {
    if (!metrics.totalItemsCount) return '';
    return `<div class="op-profit-summary ${extraClass}"><span class="op-profit-chip is-neutral">Ganancia: sin costos cargados en stock</span></div>`;
  }
  const gan = metrics.gananciaEstimada;
  const pctStr = metrics.porcentajeGanancia !== null
    ? ` (${metrics.porcentajeGanancia > 0 ? '+' : ''}${metrics.porcentajeGanancia}%)`
    : '';
  const ganTxt = gan > 0 ? `+${fmtMoney(gan)}` : fmtInvProfit(gan);
  const chipCls = gan > 0 ? '' : (gan < 0 ? 'is-negative' : 'is-neutral');
  const partialTxt = metrics.partialCost ? ` · ${metrics.uncostedCount} sin costo` : '';
  return `
    <div class="op-profit-summary ${extraClass}">
      <span class="op-profit-chip ${chipCls}">Ganancia: ${ganTxt}${pctStr}</span>
      <span class="op-profit-meta">Costo: <strong>${fmtMoney(metrics.costoTotal)}</strong> · Venta: <strong>${fmtMoney(metrics.ventaEfectiva)}</strong>${partialTxt}</span>
    </div>
  `;
}
function renderHistoryProfitBadgeHtml(opRecord) {
  if (!opRecord) return '';
  const metrics = computeOperationProfitMetrics({
    tipo: opRecord.tipo,
    items: opRecord.items || [],
    monto: opRecord.monto ?? opRecord.totalEstimado,
    storedCostoTotal: opRecord.costoTotal,
    storedGanancia: opRecord.gananciaEstimada,
    storedPorcentaje: opRecord.porcentajeGanancia
  });
  if (!metrics.applicable || !metrics.hasCost) return '';
  const gan = metrics.gananciaEstimada;
  const pctStr = metrics.porcentajeGanancia !== null
    ? ` (${metrics.porcentajeGanancia > 0 ? '+' : ''}${metrics.porcentajeGanancia}%)`
    : '';
  const ganTxt = gan > 0 ? `+${fmtMoney(gan)}` : fmtInvProfit(gan);
  const cls = gan > 0 ? 'is-positive' : (gan < 0 ? 'is-negative' : 'is-neutral');
  const partialTag = metrics.partialCost ? ' <span class="history-profit-partial">(parcial)</span>' : '';
  return `<div class="history-profit-line ${cls}" title="Costo: ${fmtMoney(metrics.costoTotal)} · Venta: ${fmtMoney(metrics.ventaEfectiva)}">${ganTxt}${pctStr}${partialTag}</div>`;
}
const fmtSignedMoney = (n) => fmtMoney(n);
const todayISO = () => new Date().toISOString().split('T')[0];

function formatDateDMY(dateStr) {
  const raw = String(dateStr || '').trim();
  if (!raw) return '';
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const dmyMatch = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[1].padStart(2, '0')}/${dmyMatch[2].padStart(2, '0')}/${dmyMatch[3]}`;
  }
  return raw;
}

function parseCreatedAtMs(val) {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (typeof val === 'string' && val.trim()) {
    const ms = Date.parse(val.trim());
    if (Number.isFinite(ms) && ms > 0) return ms;
  }
  return 0;
}

function formatOpDateTime(fechaISO, createdAt) {
  const datePart = formatDateDMY(fechaISO);
  const ms = parseCreatedAtMs(createdAt);
  if (!ms) return datePart;
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${datePart} · ${hh}:${mm}`;
}

function formatOpDateTimeHtml(fechaISO, createdAt, updatedAt) {
  const baseText = escapeAttr(formatOpDateTime(fechaISO, createdAt));
  const editedTag = parseCreatedAtMs(updatedAt) > 0
    ? ` <span class="op-edited-tag" title="Operación modificada">Editado</span>`
    : '';
  return `<span class="op-dt-main">${baseText}</span>${editedTag}`;
}

function normalizeOperationDateISO(rawDate) {
  const raw = String(rawDate || '').trim();
  if (!raw) return todayISO();
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (dmyMatch) {
    const dd = Number(dmyMatch[1]);
    const mm = Number(dmyMatch[2]);
    const yyyy = Number(dmyMatch[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${String(yyyy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }
  return todayISO();
}

function extractDateISOFromText(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const isoMatch = raw.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return normalizeOperationDateISO(isoMatch[1]);

  const dmyFullMatch = raw.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
  if (dmyFullMatch) {
    const dd = Number(dmyFullMatch[1]);
    const mm = Number(dmyFullMatch[2]);
    let yyyy = Number(dmyFullMatch[3]);
    if (yyyy < 100) yyyy += 2000;
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${String(yyyy).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    }
  }

  if (/\bayer\b/i.test(raw)) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  }
  return '';
}

function isAnonymousClientName(raw) {
  const clean = (raw || '').trim().toUpperCase();
  if (!clean) return true;
  return [
    'SIN NOMBRE',
    'CLIENTE SIN NOMBRE',
    'CONSUMIDOR FINAL',
    'VARIOS',
    'MOSTRADOR',
    'MOSTRADOR / VARIOS',
    'CONSUMIDOR FINAL | MOSTRADOR / VARIOS',
    'VENTA RÁPIDA',
    'VENTA RAPIDA',
    'VENTA RÁPIDA / CONSUMIDOR FINAL',
    'VENTA RAPIDA / CONSUMIDOR FINAL',
    'VENTA RÁPIDA | CONSUMIDOR FINAL',
    'VENTA RAPIDA | CONSUMIDOR FINAL',
    'VENTAS VARIAS',
    'NO ESPECIFICA'
  ].includes(clean);
}

function normalizeComparisonText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[.,:;!?/\\\-_()[\]{}"'´`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePhoneDigits(str) {
  return String(str || '').replace(/\D+/g, '');
}

function phonesEquivalent(a, b) {
  const dA = normalizePhoneDigits(a);
  const dB = normalizePhoneDigits(b);
  if (dA.length < 6 || dB.length < 6) return false;
  if (dA === dB) return true;
  if (dA.length >= 8 && dB.length >= 8) {
    return dA.slice(-8) === dB.slice(-8);
  }
  return false;
}

/* Normaliza tipos antiguos ("VENTA FIADA") al nuevo estándar ("VENTA A CREDITO") */
function normalizeOpType(tipo) {
  const t = (tipo || '').trim().toUpperCase();
  if (t === 'VENTA FIADA' || t === 'VENTA A CRÉDITO' || t === 'VENTA A CREDITO') return 'VENTA A CREDITO';
  if (t === 'VENTA DE CONTADO' || t === 'VENTA CONTADO') return 'VENTA CONTADO';
  if (t === 'PAGO FACTURA' || t === 'ABONO FACTURA' || t === 'PAGO A FACTURA') return 'PAGO FACTURA';
  return t;
}

function getOpTypeLabel(tipo) {
  const norm = normalizeOpType(tipo);
  if (norm === 'VENTA A CREDITO') return 'VENTA A CRÉDITO';
  if (norm === 'VENTA CONTADO') return 'VENTA DE CONTADO';
  if (norm === 'PAGO FACTURA') return 'PAGO A FACTURA';
  return tipo;
}

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(str) {
  return escapeAttr(str);
}

document.addEventListener('DOMContentLoaded', async () => {
  loadConfig();
  loadAlertsConfig();
  applyMagicLinkFromUrl();
  await loadLocalDataAsync();
  hydrateCustomAlertAudioFromIdb();
  reconcilePendingSyncStateWithLoadedDb();
  hydrateMediaFromIdb().then(() => migrateLegacyInvPhotosToIdb());
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === 'function') {
    navigator.serviceWorker.addEventListener('message', (ev) => {
      if (ev && ev.data && ev.data.type === 'OPEN_ALERT_TAB' && ev.data.tab) {
        if (sessionStorage.getItem('rapibarbe_unlocked') === '1') {
          switchTab(ev.data.tab);
        }
      }
    });
  }
  if (document.getElementById('mov-fecha')) {
    document.getElementById('mov-fecha').value = todayISO();
  }
  if (document.getElementById('report-start-date')) {
    document.getElementById('report-start-date').value = '';
  }
  if (document.getElementById('report-end-date')) {
    document.getElementById('report-end-date').value = '';
  }
  activeReportPreset = 'ALL';
  if (document.getElementById('task-fecha')) {
    document.getElementById('task-fecha').value = todayISO();
  }
  if (document.getElementById('task-recordatorio')) {
    document.getElementById('task-recordatorio').value = '15';
  }
  toggleProductPicker();
  setupAudioDropzone();
  setupInvAudioDropzone();
  setupGlobalImageDropSafety();
  attachQuickProductEnterHandlers();
  setupPwaInstallPrompt();
  registerPwaServiceWorker();
  refreshRealInternetConnection({ updateUi: true });
  renderCloudStatusPanel();
  evaluateAlertCenter({ allowSound: false, allowBrowserNotify: false, seedOnly: true });

  document.addEventListener('click', (ev) => {
    const insideWrap = ev.target && ev.target.closest && ev.target.closest('.autocomplete-wrap');
    if (!insideWrap) hideAllSuggestionDropdowns();
  });

  if (sessionStorage.getItem('rapibarbe_unlocked') === '1') {
    showApp();
  }

  if (alertsMonitorTimer) clearInterval(alertsMonitorTimer);
  alertsMonitorTimer = setInterval(() => {
    purgeExpiredTrashItems({ silent: true });
    evaluateAlertCenter({ allowSound: true, allowBrowserNotify: true });
  }, 60000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      purgeExpiredTrashItems({ silent: true });
      evaluateAlertCenter({ allowSound: false, allowBrowserNotify: false });
      handleConnectivityResume('visibility');
    } else if (document.visibilityState === 'hidden') {
      flushIdbMainSave();
      flushPendingOnPageExit();
    }
  });

  window.addEventListener('pageshow', () => {
    handleConnectivityResume('pageshow');
  });

  window.addEventListener('focus', () => {
    handleConnectivityResume('focus');
  });

  window.addEventListener('online', () => {
    cloudSyncPaused = false;
    lastSyncErrorMsg = '';
    lastSyncErrorKind = '';
    lastSyncErrorDetail = '';
    if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.resetRetryBackoff === 'function') {
      window.RapibarbeFirebase.resetRetryBackoff();
    }
    handleConnectivityResume('online');
  });

  window.addEventListener('offline', () => {
    isRealOnlineState = false;
    updateOfflineBanner();
    refreshAllSyncStatusUi();
  });

  window.addEventListener('pagehide', () => {
    flushIdbMainSave();
    if (isFirebaseSignedIn()) {
      flushPendingOnPageExit();
    }
  });

  window.addEventListener('beforeunload', () => {
    flushIdbMainSave();
    if (isFirebaseSignedIn()) {
      flushPendingOnPageExit();
    }
  });
});

window.addEventListener('resize', () => {
  const dock = document.getElementById('mobile-dock');
  if (dock && sessionStorage.getItem('rapibarbe_unlocked') === '1') {
    dock.style.display = window.innerWidth <= 960 ? 'flex' : 'none';
  }
  const nowInvMobile = window.innerWidth <= 768;
  if (nowInvMobile !== lastInvViewportIsMobile) {
    lastInvViewportIsMobile = nowInvMobile;
    if (typeof renderInventory === 'function' && document.getElementById('inv-body')) {
      renderInventory();
    }
  }
});

function isFirebaseSignedIn() {
  return Boolean(window.RapibarbeFirebase && window.RapibarbeFirebase.getStatus().signedIn);
}

function reconcilePendingSyncStateWithLoadedDb() {
  if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.syncLocalDiff === 'function') {
    window.RapibarbeFirebase.syncLocalDiff(db);
  }
  const localRev = Number(db?._sync?.rev) || 0;
  const lastConfirmed = getLastConfirmedCloudRev();
  const hasDeletes = Boolean(window.RapibarbeFirebase && typeof window.RapibarbeFirebase.hasPendingDeletes === 'function' && window.RapibarbeFirebase.hasPendingDeletes());
  if (!hasDeletes && lastConfirmed > 0 && localRev > 0 && lastConfirmed >= localRev && !hasRealUnsyncedMediaForFirebase()) {
    hasPendingCloudSave = false;
    try { localStorage.removeItem(RAPIBARBE_DIRTY_KEY); } catch (e) {}
  }
  if (isFirebaseSignedIn()) {
    cloudConnectionState = (hasPendingCloudSave || hasRealUnsyncedMediaForFirebase() || hasDeletes) ? 'pending' : 'connected';
  } else {
    cloudConnectionState = 'disconnected';
  }
  refreshAllSyncStatusUi();
}

function loadConfig() {
  const saved = localStorage.getItem(CONFIG_KEY);
  if (saved) {
    try { config = { ...config, ...JSON.parse(saved) }; } catch (e) {}
  }
  config.cloudKey = String(config.cloudKey || '').trim();
  config.cloudBin = String(config.cloudBin || '').trim();
  config.geminiKey = String(config.geminiKey || '').trim();
  lastSyncAt = localStorage.getItem(LAST_SYNC_KEY) || '';
  hasPendingCloudSave = localStorage.getItem(RAPIBARBE_DIRTY_KEY) === '1';
  loadDirtyMediaState();
  loadSyncedMediaRevs();

  if (document.getElementById('cloud-key')) {
    document.getElementById('cloud-key').value = config.cloudKey || '';
  }
  if (document.getElementById('cloud-bin')) {
    document.getElementById('cloud-bin').value = config.cloudBin || '';
  }
  if (document.getElementById('gemini-key')) {
    document.getElementById('gemini-key').value = config.geminiKey || '';
  }
  reconcilePendingSyncStateWithLoadedDb();
}

function saveConfigLocal() {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

function normalizeClientTier(rawCat) {
  const clean = stripAccents(String(rawCat || '')).trim().toUpperCase();
  if (clean === 'DIAMOND' || clean === 'DIAMANTE') return 'DIAMOND';
  if (clean === 'ORO' || clean === 'GOLD') return 'ORO';
  if (clean === 'PLATA' || clean === 'SILVER') return 'PLATA';
  if (clean === 'COBRE' || clean === 'BRONZE' || clean === 'BRONCE') return 'COBRE';
  return 'COBRE';
}

function getClientTierMeta(clientOrCat) {
  const rawCat = (clientOrCat && typeof clientOrCat === 'object') ? clientOrCat.categoria : clientOrCat;
  const key = normalizeClientTier(rawCat);
  return CLIENT_TIER_META[key] || CLIENT_TIER_META.COBRE;
}

function isInvCombo(item) {
  return Boolean(item && (item.isCombo || (Array.isArray(item.components) && item.components.length > 0)));
}

function getComboAvailableStock(combo, invList = db.inv) {
  if (!combo || !Array.isArray(combo.components) || !combo.components.length) return 0;
  const useIndex = invList === db.inv && invByCode.size > 0;
  let minAvailable = Infinity;
  for (const comp of combo.components) {
    const reqQty = Math.max(1, Number(comp.qty) || 1);
    const code = String(comp.codigo || '').trim().toUpperCase();
    const candidate = useIndex
      ? invByCode.get(code)
      : (invList || []).find(x => String(x.codigo || '').trim().toUpperCase() === code && !isInvCombo(x));
    const compItem = (candidate && !isInvCombo(candidate)) ? candidate : null;
    const compStock = compItem ? Math.max(0, Number(compItem.stock) || 0) : 0;
    const possible = Math.floor(compStock / reqQty);
    if (possible < minAvailable) minAvailable = possible;
  }
  return Number.isFinite(minAvailable) ? Math.max(0, minAvailable) : 0;
}

function computeComboCost(combo, invList = db.inv) {
  if (!combo || !Array.isArray(combo.components) || !combo.components.length) return 0;
  const useIndex = invList === db.inv && invByCode.size > 0;
  return combo.components.reduce((sum, comp) => {
    const reqQty = Math.max(1, Number(comp.qty) || 1);
    const code = String(comp.codigo || '').trim().toUpperCase();
    const candidate = useIndex
      ? invByCode.get(code)
      : (invList || []).find(x => String(x.codigo || '').trim().toUpperCase() === code && !isInvCombo(x));
    const compItem = (candidate && !isInvCombo(candidate)) ? candidate : null;
    const unitCost = compItem ? Math.max(0, Number(compItem.costo) || 0) : 0;
    return sum + (unitCost * reqQty);
  }, 0);
}

function getEffectiveInvStock(item, invList = db.inv) {
  if (!item) return 0;
  if (isInvCombo(item)) return getComboAvailableStock(item, invList);
  return Number(item.stock) || 0;
}

function syncComboDerivedFields(invList = db.inv) {
  if (!Array.isArray(invList)) return;
  const lookup = new Map();
  invList.forEach(x => {
    if (!x || isInvCombo(x)) return;
    const code = String(x.codigo || '').trim().toUpperCase();
    if (code && !lookup.has(code)) lookup.set(code, x);
  });
  invList.forEach(item => {
    if (isInvCombo(item)) {
      item.isCombo = true;
      item.components = Array.isArray(item.components)
        ? item.components
            .filter(c => c && c.codigo)
            .map(c => {
              const code = String(c.codigo).trim().toUpperCase();
              const ref = lookup.get(code);
              return {
                codigo: code,
                producto: ref ? ref.producto : String(c.producto || c.codigo).trim().toUpperCase(),
                qty: Math.max(1, Math.round(Number(c.qty) || 1))
              };
            })
        : [];
      item.costo = computeComboCost(item, invList);
      item.stock = getComboAvailableStock(item, invList);
      item.venta = Math.max(0, Number(item.venta) || 0);
    }
  });
}

function applyInventoryStockDelta(codigo, delta) {
  const cleanCode = String(codigo || '').trim().toUpperCase();
  const invItem = (invByCode.size > 0 ? invByCode.get(cleanCode) : null)
    || (db.inv || []).find(x => String(x.codigo || '').trim().toUpperCase() === cleanCode);
  if (!invItem) return false;
  const numDelta = Number(delta) || 0;
  if (!numDelta) return true;

  if (isInvCombo(invItem)) {
    (invItem.components || []).forEach(comp => {
      const compCode = String(comp.codigo || '').trim().toUpperCase();
      const candidate = (invByCode.size > 0 ? invByCode.get(compCode) : null)
        || (db.inv || []).find(x => String(x.codigo || '').trim().toUpperCase() === compCode && !isInvCombo(x));
      const compItem = (candidate && !isInvCombo(candidate)) ? candidate : null;
      if (compItem) {
        const reqQty = Math.max(1, Number(comp.qty) || 1);
        compItem.stock = (Number(compItem.stock) || 0) + (numDelta * reqQty);
        compItem.updatedAt = Date.now();
      }
    });
  } else {
    invItem.stock = (Number(invItem.stock) || 0) + numDelta;
    invItem.updatedAt = Date.now();
  }
  syncComboDerivedFields();
  rebuildMemoryIndexes();
  return true;
}

function normalizeTaskCategory(rawCat, legacyTipo = '') {
  const clean = stripAccents(String(rawCat || '')).trim().toUpperCase();
  if (clean && TASK_CATEGORIES[clean]) return clean;
  const legacy = stripAccents(String(legacyTipo || '')).trim().toUpperCase();
  if (legacy.includes('PAGO')) return 'ADMIN';
  if (legacy.includes('RUTA') || legacy.includes('ENVIO')) return 'LOGISTICA';
  if (legacy.includes('POLO') || legacy.includes('REEL') || legacy.includes('CONTENIDO')) return 'CONTENIDO';
  if (legacy.includes('COMPRA') || legacy.includes('PROVEEDOR')) return 'COMPRAS';
  if (legacy.includes('STOCK') || legacy.includes('DEPOSITO')) return 'STOCK';
  return 'GENERAL';
}

function normalizeTaskTags(tags, legacyTipo = '') {
  const list = Array.isArray(tags)
    ? tags
    : (typeof tags === 'string' && tags.trim() ? tags.split(',') : []);
  const seen = new Set();
  const out = [];
  list.forEach(raw => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const key = stripAccents(clean).toUpperCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  });
  if (!out.length && legacyTipo && String(legacyTipo).trim().toUpperCase() !== 'GENERAL') {
    const cleanLegacy = String(legacyTipo).trim();
    out.push(cleanLegacy);
  }
  return out;
}

function normalizeInvoiceRecord(inv) {
  if (!inv || typeof inv !== 'object') return;
  const monto = Math.max(0, Number(inv.monto) || 0);
  inv.monto = monto;
  const rawCond = stripAccents(String(inv.condicion || '')).trim().toUpperCase();
  const isLegacyPending = String(inv.estado || '').trim().toUpperCase() === 'PENDIENTE';
  if (rawCond === 'CREDITO' || (!rawCond && isLegacyPending)) {
    inv.condicion = 'CREDITO';
  } else {
    inv.condicion = 'CONTADO';
  }
  if (inv.condicion === 'CONTADO') {
    inv.montoPagado = monto;
    inv.estado = 'PAGADA';
  } else {
    const rawPagado = inv.montoPagado !== undefined && inv.montoPagado !== null
      ? Number(inv.montoPagado)
      : (inv.estado === 'PAGADA' ? monto : 0);
    inv.montoPagado = Math.max(0, Math.min(monto, Number.isFinite(rawPagado) ? rawPagado : 0));
    inv.estado = (monto > 0 && inv.montoPagado >= monto) ? 'PAGADA' : (inv.estado === 'PAGADA' && inv.montoPagado >= monto ? 'PAGADA' : 'PENDIENTE');
  }
  if (Array.isArray(inv.items)) {
    inv.items = inv.items
      .filter(it => it && typeof it === 'object')
      .slice(0, 200)
      .map(it => {
        const qty = Math.max(1, Math.round(Number(it.qty ?? it.cantidad) || 1));
        const costoUnitario = Math.max(0, Math.round(Number(it.costoUnitario ?? it.costo) || 0));
        const rawVenta = it.precioVenta ?? it.venta ?? it.ventaSugerida;
        const precioVenta = (rawVenta !== undefined && rawVenta !== null && rawVenta !== '')
          ? Math.max(0, Math.round(Number(rawVenta) || 0))
          : 0;
        const subtotal = Math.max(0, Math.round(Number(it.subtotal) || (qty * costoUnitario)));
        return {
          productId: String(it.productId || '').trim().slice(0, 80),
          codigo: String(it.codigo || '').trim().toUpperCase().slice(0, 60),
          producto: String(it.producto || it.nombre || '').trim().toUpperCase().slice(0, 180),
          qty,
          costoUnitario,
          precioVenta,
          subtotal
        };
      });
  }
}

function ensureDbArrays() {
  if (!Array.isArray(db.clients)) db.clients = [];
  else {
    db.clients.forEach(c => {
      if (c && typeof c === 'object') {
        c.categoria = normalizeClientTier(c.categoria);
      }
    });
  }
  if (!Array.isArray(db.movs)) db.movs = [];
  if (!Array.isArray(db.inv)) db.inv = [];
  else {
    db.inv.forEach(p => {
      if (p && typeof p === 'object') {
        p.costo = Math.max(0, Number(p.costo) || 0);
        p.venta = Math.max(0, Number(p.venta) || 0);
      }
    });
    hydrateInvAliasesIntoDb(db);
    syncComboDerivedFields(db.inv);
  }
  if (!Array.isArray(db.orders)) db.orders = [];
  if (!Array.isArray(db.tasks)) db.tasks = [];
  else {
    db.tasks.forEach(t => {
      if (!t || typeof t !== 'object') return;
      t.categoria = normalizeTaskCategory(t.categoria, t.tipo);
      t.tags = normalizeTaskTags(t.tags, (!t.tags && !t.categoria) ? t.tipo : '');
      if (!t.createdAt) {
        const idMs = Number(String(t.id || '').replace(/^TSK-/, ''));
        if (Number.isFinite(idMs) && idMs > 1000000000000) t.createdAt = idMs;
      }
      if (!t.updatedAt && t.createdAt) t.updatedAt = t.createdAt;
    });
  }
  if (!Array.isArray(db.invoices)) db.invoices = [];
  else {
    db.invoices.forEach(inv => normalizeInvoiceRecord(inv));
  }
  if (!Array.isArray(db.trash)) db.trash = [];
  else {
    db.trash = db.trash.filter(tr => tr && typeof tr === 'object' && tr.type && tr.data).map(tr => {
      const delAt = Number(tr.deletedAt) || Date.now();
      const expAt = Number(tr.expiresAt) || (delAt + TRASH_RETENTION_MS);
      return {
        ...tr,
        trashId: tr.trashId || ('TRASH-' + delAt + '-' + Math.random().toString(36).slice(2, 6)),
        deletedAt: delAt,
        expiresAt: expAt
      };
    });
  }
  ensureDbMeta(db);
  rebuildMemoryIndexes(db);
}

function generateFixedProductId() {
  return 'PROD_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7).toUpperCase();
}
if (typeof window !== 'undefined') {
  window.generateFixedProductId = generateFixedProductId;
}

function rebuildMemoryIndexes(targetDb = db) {
  invalidateUnifiedOpsCache();
  clientsById.clear();
  clientsByNormalizedName.clear();
  invByCode.clear();
  invById.clear();
  movsByClientKey.clear();

  if (!targetDb || typeof targetDb !== 'object') return;

  if (Array.isArray(targetDb.clients)) {
    targetDb.clients.forEach(c => {
      if (!c || typeof c !== 'object') return;
      if (c.id) clientsById.set(String(c.id), c);
      const b1 = (c.barberia || '').trim().toUpperCase();
      const b2 = (c.barbero || '').trim().toUpperCase();
      const fullKey = `${b1}||${b2}`;
      if (!clientsByNormalizedName.has(fullKey)) clientsByNormalizedName.set(fullKey, c);
      if (b1 && !clientsByNormalizedName.has(`BARBERIA::${b1}`)) {
        clientsByNormalizedName.set(`BARBERIA::${b1}`, c);
      }
      if (b2 && !clientsByNormalizedName.has(`BARBERO::${b2}`)) {
        clientsByNormalizedName.set(`BARBERO::${b2}`, c);
      }
    });
  }

  if (Array.isArray(targetDb.inv)) {
    targetDb.inv.forEach(item => {
      if (!item || typeof item !== 'object') return;
      const code = String(item.codigo || '').trim().toUpperCase();
      if (code && !invByCode.has(code)) invByCode.set(code, item);
      if (item.id && !invById.has(String(item.id))) invById.set(String(item.id), item);
    });
  }

  if (Array.isArray(targetDb.movs)) {
    targetDb.movs.forEach((m, idx) => {
      if (!m || typeof m !== 'object') return;
      const b1 = (m.barberia || '').trim().toUpperCase();
      const b2 = (m.barbero || '').trim().toUpperCase();
      const key = `${b1}||${b2}`;
      let list = movsByClientKey.get(key);
      if (!list) {
        list = [];
        movsByClientKey.set(key, list);
      }
      list.push({ m, idx });
    });
  }
}

function deduplicateInventoryItems({ silent = false } = {}) {
  if (!Array.isArray(db.inv) || db.inv.length <= 1) return { mergedCount: 0, deletedCodes: [] };

  const normProductTitle = (raw) => {
    const base = typeof normalizarTexto === 'function'
      ? normalizarTexto(String(raw || ''), { stripStopwords: false })
      : stripAccents(String(raw || '')).toLowerCase().trim();
    return base.replace(/\s+/g, ' ').trim();
  };

  const getQualityScore = (p) => {
    let s = 0;
    if (p.id && String(p.id).startsWith('PROD_')) s += 40;
    else if (p.id) s += 20;
    const c = String(p.codigo || '').trim().toUpperCase();
    if (p.hasPhoto || p.thumb || p.photoUrl || invPhotoCache.has(c)) s += 30;
    if ((Number(p.costo) || 0) > 0) s += 15;
    if ((Number(p.venta) || 0) > 0) s += 10;
    if (Array.isArray(p.aliases) && p.aliases.length) s += 5;
    return s;
  };

  const mergePair = (canon, dup, sameCodeMerge) => {
    const nowTs = Date.now();
    const canonCode = String(canon.codigo || '').trim().toUpperCase();
    const dupCode = String(dup.codigo || '').trim().toUpperCase();
    const canonUpdated = Number(canon.updatedAt) || 0;
    const dupUpdated = Number(dup.updatedAt) || 0;

    if (!canon.id && dup.id) canon.id = dup.id;

    if (!isInvCombo(canon) && !isInvCombo(dup)) {
      if (sameCodeMerge) {
        if (dupUpdated > canonUpdated) {
          canon.stock = Math.max(0, Number(dup.stock) || 0);
        } else if (dupUpdated === canonUpdated) {
          canon.stock = Math.max(Number(canon.stock) || 0, Number(dup.stock) || 0);
        }
      } else {
        canon.stock = Math.max(0, Number(canon.stock) || 0) + Math.max(0, Number(dup.stock) || 0);
      }
    }

    if ((Number(canon.costo) || 0) <= 0 && (Number(dup.costo) || 0) > 0) {
      canon.costo = Math.max(0, Number(dup.costo) || 0);
    }
    if ((Number(canon.venta) || 0) <= 0 && (Number(dup.venta) || 0) > 0) {
      canon.venta = Math.max(0, Number(dup.venta) || 0);
    } else if (sameCodeMerge && dupUpdated > canonUpdated && (Number(dup.venta) || 0) > 0) {
      canon.venta = Math.max(0, Number(dup.venta) || 0);
    }

    const dupHasPhoto = Boolean(dup.hasPhoto || dup.thumb || dup.photoUrl || invPhotoCache.has(dupCode));
    const canonHasPhoto = Boolean(canon.hasPhoto || canon.thumb || canon.photoUrl || invPhotoCache.has(canonCode));
    if (!canonHasPhoto && dupHasPhoto) {
      if (dup.photoUrl) canon.photoUrl = dup.photoUrl;
      if (dup.thumb) canon.thumb = dup.thumb;
      if (dup.hasPhoto) canon.hasPhoto = true;
      const dupCached = invPhotoCache.get(dupCode);
      if (dupCached && canonCode && dupCode !== canonCode) {
        const movedRec = { ...dupCached, codigo: canonCode, updatedAt: nowTs };
        invPhotoCache.set(canonCode, movedRec);
        idbPut(MEDIA_STORE_PHOTOS, movedRec);
        enqueueMediaSync('INV::' + canonCode, false);
      }
    }

    const extraAliases = [];
    if (dup.producto && normProductTitle(dup.producto) !== normProductTitle(canon.producto)) {
      extraAliases.push(dup.producto);
    }
    if (Array.isArray(dup.aliases)) extraAliases.push(...dup.aliases);
    if (typeof mergeAliasesIntoProduct === 'function') {
      mergeAliasesIntoProduct(canon, extraAliases);
    }
    canon.updatedAt = Math.max(canonUpdated, dupUpdated, nowTs);

    if (dupCode && canonCode && dupCode !== canonCode) {
      db.inv.forEach(c => {
        if (!isInvCombo(c) || !Array.isArray(c.components) || c === dup || c === canon) return;
        let touched = false;
        const dedupCompMap = new Map();
        c.components.forEach(comp => {
          const cc = String(comp.codigo || '').trim().toUpperCase();
          const mapped = cc === dupCode ? canonCode : cc;
          if (cc === dupCode) touched = true;
          const prev = dedupCompMap.get(mapped);
          if (prev) prev.qty = (Number(prev.qty) || 1) + (Number(comp.qty) || 1);
          else dedupCompMap.set(mapped, {
            codigo: mapped,
            producto: mapped === canonCode ? canon.producto : comp.producto,
            qty: Math.max(1, Math.round(Number(comp.qty) || 1))
          });
        });
        if (touched) {
          c.components = Array.from(dedupCompMap.values());
          c.updatedAt = nowTs;
        }
      });

      [currentCart, editOpCart].forEach(cartArr => {
        if (!Array.isArray(cartArr)) return;
        cartArr.forEach(it => {
          if (String(it.codigo || '').trim().toUpperCase() === dupCode) {
            it.codigo = canonCode;
            it.producto = canon.producto;
          }
        });
      });

      if (invPhotoCache.has(dupCode)) {
        invPhotoCache.delete(dupCode);
        idbDelete(MEDIA_STORE_PHOTOS, dupCode);
        enqueueMediaSync('INV::' + dupCode, true);
      }
      selectedInvCodes.delete(dupCode);
    }
  };

  let mergedCount = 0;
  const deletedCodes = [];
  const kept = [];
  const byCode = new Map();
  const byName = new Map();

  for (const item of db.inv) {
    if (!item || typeof item !== 'object') continue;
    const codeKey = String(item.codigo || '').trim().toUpperCase();
    const nameKey = normProductTitle(item.producto);

    let existing = codeKey ? byCode.get(codeKey) : null;
    let sameCode = Boolean(existing);
    if (!existing && nameKey && !isInvCombo(item)) {
      const candidate = byName.get(nameKey);
      if (candidate && !isInvCombo(candidate)) {
        existing = candidate;
        sameCode = false;
      }
    }

    if (existing) {
      if (getQualityScore(item) > getQualityScore(existing)) {
        mergePair(item, existing, sameCode);
        const pos = kept.indexOf(existing);
        if (pos !== -1) kept[pos] = item;
        const oldCode = String(existing.codigo || '').trim().toUpperCase();
        if (oldCode) byCode.delete(oldCode);
        if (codeKey) byCode.set(codeKey, item);
        const newNameKey = normProductTitle(item.producto);
        if (newNameKey && !isInvCombo(item)) byName.set(newNameKey, item);
        if (oldCode && oldCode !== codeKey) deletedCodes.push(oldCode);
      } else {
        mergePair(existing, item, sameCode);
        if (codeKey && codeKey !== String(existing.codigo || '').trim().toUpperCase()) {
          deletedCodes.push(codeKey);
        }
      }
      mergedCount++;
    } else {
      kept.push(item);
      if (codeKey) byCode.set(codeKey, item);
      if (nameKey && !isInvCombo(item)) byName.set(nameKey, item);
    }
  }

  if (mergedCount > 0) {
    db.inv = kept;
    syncInvAliasesToLocalStorage(db.inv);
    syncComboDerivedFields(db.inv);
    rebuildMemoryIndexes(db);
    if (!silent) {
      showToast(`🛡️ Se unificaron ${mergedCount} artículo(s) duplicado(s) automáticamente`);
    }
  }

  return { mergedCount, deletedCodes };
}

/* --- ALMACENAMIENTO DEDICADO DE DATOS Y MEDIOS EN INDEXEDDB --- */
function openMediaDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (mediaDbPromise) return mediaDbPromise;
  mediaDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(RAPIBARBE_MEDIA_DB, RAPIBARBE_MEDIA_DB_VERSION);
      req.onupgradeneeded = (ev) => {
        const idb = ev.target.result;
        if (!idb.objectStoreNames.contains(MEDIA_STORE_PHOTOS)) {
          idb.createObjectStore(MEDIA_STORE_PHOTOS, { keyPath: 'codigo' });
        }
        if (!idb.objectStoreNames.contains(MEDIA_STORE_INVOICES)) {
          idb.createObjectStore(MEDIA_STORE_INVOICES, { keyPath: 'invoiceId' });
        }
        if (!idb.objectStoreNames.contains(APP_STATE_STORE)) {
          idb.createObjectStore(APP_STATE_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        mediaDbPromise = null;
        resolve(null);
      };
    } catch (e) {
      mediaDbPromise = null;
      resolve(null);
    }
  });
  return mediaDbPromise;
}

async function idbPut(storeName, record) {
  const idb = await openMediaDb();
  if (!idb || !record) return false;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

async function idbGet(storeName, key) {
  const idb = await openMediaDb();
  if (!idb || !key) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

async function idbDelete(storeName, key) {
  const idb = await openMediaDb();
  if (!idb || !key) return false;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

async function idbGetAll(storeName) {
  const idb = await openMediaDb();
  if (!idb) return [];
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch (e) {
      resolve([]);
    }
  });
}

function getDeviceId() {
  let id = localStorage.getItem(RAPIBARBE_DEVICE_ID_KEY);
  if (!id) {
    id = 'DEV-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    try { localStorage.setItem(RAPIBARBE_DEVICE_ID_KEY, id); } catch (e) {}
  }
  return id;
}

function getPendingCloudSyncFlag() {
  return hasPendingCloudSave || localStorage.getItem(RAPIBARBE_DIRTY_KEY) === '1';
}

function setPendingCloudSyncFlag(isDirty) {
  hasPendingCloudSave = Boolean(isDirty);
  try {
    if (hasPendingCloudSave) localStorage.setItem(RAPIBARBE_DIRTY_KEY, '1');
    else localStorage.removeItem(RAPIBARBE_DIRTY_KEY);
  } catch (e) {}
}

function getLastConfirmedCloudRev() {
  const n = Number(localStorage.getItem(RAPIBARBE_CLOUD_REV_KEY) || 0);
  return Number.isFinite(n) ? n : 0;
}

function setLastConfirmedCloudRev(rev) {
  const n = Number(rev) || 0;
  if (n > 0) {
    try { localStorage.setItem(RAPIBARBE_CLOUD_REV_KEY, String(n)); } catch (e) {}
  }
}

function isUserActivelyEditing() {
  try {
    const activeEl = document.activeElement;
    if (activeEl) {
      const tag = activeEl.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        const type = String(activeEl.type || '').toLowerCase();
        if (type !== 'button' && type !== 'submit' && type !== 'reset') {
          return true;
        }
      }
    }
    const modals = document.querySelectorAll('.modal-overlay');
    for (let i = 0; i < modals.length; i++) {
      const el = modals[i];
      if (el && el.style.display && el.style.display !== 'none') {
        return true;
      }
    }
    return false;
  } catch (e) {
    return false;
  }
}
window.isUserActivelyEditing = isUserActivelyEditing;

function hasRealUnsyncedMediaForFirebase() {
  if (dirtyMediaMap.size === 0) return false;
  const items = db?._media?.items || {};
  for (const [key, op] of dirtyMediaMap.entries()) {
    const cloudItem = items[key];
    if (op === 'DELETE') {
      if (!cloudItem || !cloudItem.d) return true;
    } else {
      if (!cloudItem || cloudItem.d) return true;
    }
  }
  return false;
}
window.hasRealUnsyncedMediaForFirebase = hasRealUnsyncedMediaForFirebase;

function clearStaleLocalDirtyFlag(confirmedRev = 0) {
  hasPendingCloudSave = false;
  try {
    localStorage.removeItem(RAPIBARBE_DIRTY_KEY);
  } catch (e) {}

  const revNum = Number(confirmedRev) || 0;
  if (revNum > 0) {
    setLastConfirmedCloudRev(revNum);
    if (db && db._sync) {
      db._sync.rev = Math.max(Number(db._sync.rev) || 0, revNum);
    }
  }

  // Limpiar dirtyMediaMap para elementos que ya coinciden con db._media.items
  if (dirtyMediaMap.size > 0 && db && db._media && db._media.items) {
    for (const [key, op] of Array.from(dirtyMediaMap.entries())) {
      const syncedItem = db._media.items[key];
      if (op === 'DELETE' && syncedItem && syncedItem.d) {
        dirtyMediaMap.delete(key);
      } else if (op !== 'DELETE' && syncedItem && !syncedItem.d) {
        dirtyMediaMap.delete(key);
      }
    }
    saveDirtyMediaState();
  }
}
window.clearStaleLocalDirtyFlag = clearStaleLocalDirtyFlag;

function hasUnconfirmedLocalRevision() {
  const localRev = Number(db?._sync?.rev) || 0;
  const lastConfirmed = getLastConfirmedCloudRev();
  return localRev > 0 && lastConfirmed > 0 && localRev > lastConfirmed;
}

function hasPendingDeletesLocal() {
  return Boolean(
    window.RapibarbeFirebase &&
    typeof window.RapibarbeFirebase.hasPendingDeletes === 'function' &&
    window.RapibarbeFirebase.hasPendingDeletes()
  );
}

function hasPendingMainOrMediaSync() {
  if (hasPendingDeletesLocal()) return true;
  const localRev = Number(db?._sync?.rev) || 0;
  const lastConfirmed = getLastConfirmedCloudRev();

  // Si la revisión local ya fue confirmada o es menor/igual a la confirmada por la nube,
  // limpiamos flags residuales huérfanos para evitar que bloqueen la descarga limpia o el estado verde
  if (lastConfirmed > 0 && localRev > 0 && lastConfirmed >= localRev) {
    if (hasPendingCloudSave || localStorage.getItem(RAPIBARBE_DIRTY_KEY) === '1') {
      hasPendingCloudSave = false;
      try { localStorage.removeItem(RAPIBARBE_DIRTY_KEY); } catch (e) {}
    }
    return hasRealUnsyncedMediaForFirebase();
  }

  return getPendingCloudSyncFlag() || hasRealUnsyncedMediaForFirebase() || hasUnconfirmedLocalRevision();
}

function clearStaleSyncLockIfNeeded(fromWake = false) {
  const staleLimit = (fromWake && syncIsFastExit) ? 2000 : CLOUD_SYNC_LOCK_MAX_MS;
  if (isSyncingNow && syncLockStartedAt > 0 && (Date.now() - syncLockStartedAt) > staleLimit) {
    isSyncingNow = false;
    syncLockStartedAt = 0;
    syncPhase = '';
    syncIsFastExit = false;
    refreshAllSyncStatusUi();
    return true;
  }
  return false;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = CLOUD_FETCH_TIMEOUT_MS) {
  if (options.keepalive || typeof AbortController === 'undefined') {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try { controller.abort(); } catch (e) {}
  }, timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function classifyJsonBinError(status, message = '') {
  const msg = String(message || '').trim();
  const lower = msg.toLowerCase();
  if (status === 413 || /100\s*kb|bin size|too large|exceed|size limit|payload/i.test(lower)) {
    return 'size';
  }
  if (status === 429 || /request|exhaust|quota|monthly|upgrade|credit|rate limit|limit reached/i.test(lower)) {
    return 'quota';
  }
  if (status === 401 || /master[- ]?key|access[- ]?key|invalid key|unauthorized|forbidden|permission|not found|does not belong|owner/i.test(lower)) {
    return 'auth';
  }
  if (status === 403) {
    return 'quota';
  }
  return 'http';
}

async function readJsonBinErrorDetail(res) {
  const status = Number(res && res.status) || 0;
  let message = '';
  try {
    const raw = await res.text();
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        message = String(parsed?.message || parsed?.error || raw).trim();
      } catch (e) {
        message = raw.slice(0, 180).trim();
      }
    }
  } catch (e) {}
  const kind = classifyJsonBinError(status, message);
  return { status, message, kind };
}

function formatSyncErrorUi(info) {
  const status = info.status || 0;
  const rawMsg = info.message || '';
  if (info.kind === 'quota') {
    return {
      shortLabel: `Límite JSONBin (HTTP ${status || 403})`,
      topbar: 'Límite JSONBin alcanzado (HTTP ' + (status || 403) + ')',
      detail: rawMsg
        ? `JSONBin respondió: "${rawMsg}". Se agotaron las peticiones gratis o superaste el límite del plan.`
        : 'Se agotó el límite mensual de peticiones gratis de JSONBin (10.000/mes).'
    };
  }
  if (info.kind === 'size') {
    return {
      shortLabel: `Datos > 100 KB (HTTP ${status || 403})`,
      topbar: 'Datos superan 100 KB (vaciá papelera)',
      detail: rawMsg
        ? `JSONBin rechazó por tamaño: "${rawMsg}". Vaciá la papelera o exportá un respaldo.`
        : 'Los datos superan el límite gratuito de 100 KB de JSONBin.'
    };
  }
  if (info.kind === 'auth') {
    return {
      shortLabel: `Clave/Bin inválido (HTTP ${status || 403})`,
      topbar: `Clave o Bin rechazado (HTTP ${status || 403})`,
      detail: rawMsg
        ? `JSONBin respondió: "${rawMsg}". Revisá tu X-Master-Key y Bin ID.`
        : 'X-Master-Key o Bin ID inválido o sin permiso de escritura.'
    };
  }
  return {
    shortLabel: `HTTP ${status || 'Error'}`,
    topbar: `Pendiente de subir (HTTP ${status || 'Error'})`,
    detail: rawMsg ? `JSONBin respondió: "${rawMsg}"` : ''
  };
}

function makeCleanDbCloneForStorage(sourceDb = db) {
  ensureDbMeta(sourceDb);
  const invClone = Array.isArray(sourceDb.inv) ? sourceDb.inv.map(item => {
    if (!item || typeof item !== 'object') return item;
    if (item.foto || (item.thumb && item.thumb.length > 3500)) {
      const copy = { ...item, hasPhoto: true };
      delete copy.foto;
      if (copy.thumb && copy.thumb.length > 3500) delete copy.thumb;
      return copy;
    }
    return item;
  }) : [];
  const trashClone = Array.isArray(sourceDb.trash) ? sourceDb.trash.map(tr => {
    if (tr?.type === 'PRODUCT' && tr.data?.thumb && tr.data.thumb.length > 3500) {
      const nextData = { ...tr.data, hasPhoto: true };
      delete nextData.thumb;
      delete nextData.foto;
      return { ...tr, data: nextData };
    }
    return tr;
  }) : [];
  return {
    ...sourceDb,
    inv: invClone,
    trash: trashClone
  };
}

function writeLocalStorageDbBackup(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch (e) {
    try {
      // Si supera la cuota por historial extenso, preservamos una copia compacta de respaldo sin thumbs
      const compactInv = Array.isArray(snapshot.inv) ? snapshot.inv.map(it => {
        if (!it || typeof it !== 'object') return it;
        const copy = { ...it };
        delete copy.thumb;
        delete copy.foto;
        return copy;
      }) : [];
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...snapshot, inv: compactInv }));
      return true;
    } catch (e2) {
      return false;
    }
  }
}

function flushIdbMainSave() {
  if (idbMainSaveTimer) {
    clearTimeout(idbMainSaveTimer);
    idbMainSaveTimer = null;
  }
  const snapshot = makeCleanDbCloneForStorage(db);
  writeLocalStorageDbBackup(snapshot);
  idbMainSaveInFlight = idbPut(APP_STATE_STORE, {
    key: APP_STATE_MAIN_KEY,
    value: snapshot,
    updatedAt: Date.now()
  }).catch(() => false);
  return idbMainSaveInFlight;
}

function saveLocalDbSnapshot() {
  syncInvAliasesToLocalStorage(db.inv);
  rebuildMemoryIndexes(db);
  const snapshot = makeCleanDbCloneForStorage(db);
  writeLocalStorageDbBackup(snapshot);
  if (idbMainSaveTimer) clearTimeout(idbMainSaveTimer);
  idbMainSaveTimer = setTimeout(() => {
    idbMainSaveTimer = null;
    flushIdbMainSave();
  }, 20);
  return true;
}

function loadDirtyMediaState() {
  dirtyMediaMap.clear();
  try {
    const raw = localStorage.getItem(RAPIBARBE_DIRTY_MEDIA_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach(k => { if (typeof k === 'string' && k) dirtyMediaMap.set(k, 'UPSERT'); });
    } else if (parsed && typeof parsed === 'object') {
      Object.entries(parsed).forEach(([k, op]) => {
        if (k) dirtyMediaMap.set(k, op === 'DELETE' ? 'DELETE' : 'UPSERT');
      });
    }
  } catch (e) {}
}

function saveDirtyMediaState() {
  try {
    const obj = {};
    dirtyMediaMap.forEach((op, key) => { obj[key] = op; });
    if (Object.keys(obj).length) {
      localStorage.setItem(RAPIBARBE_DIRTY_MEDIA_KEY, JSON.stringify(obj));
    } else {
      localStorage.removeItem(RAPIBARBE_DIRTY_MEDIA_KEY);
    }
  } catch (e) {}
}

function loadSyncedMediaRevs() {
  syncedMediaRevs = {};
  try {
    const raw = localStorage.getItem(RAPIBARBE_MEDIA_REVS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') syncedMediaRevs = parsed;
    }
  } catch (e) {}
}

function saveSyncedMediaRevs() {
  try {
    localStorage.setItem(RAPIBARBE_MEDIA_REVS_KEY, JSON.stringify(syncedMediaRevs || {}));
  } catch (e) {}
}

function enqueueMediaSync(mediaKey, deleted = false) {
  const cleanKey = String(mediaKey || '').trim();
  if (!cleanKey) return;
  dirtyMediaMap.set(cleanKey, deleted ? 'DELETE' : 'UPSERT');
  saveDirtyMediaState();
}

function ensureDbMeta(targetDb = db) {
  if (!targetDb || typeof targetDb !== 'object') return;
  if (!targetDb._sync || typeof targetDb._sync !== 'object') {
    targetDb._sync = { rev: 0, deviceId: getDeviceId(), updatedAt: '' };
  } else {
    targetDb._sync.rev = Number(targetDb._sync.rev) || 0;
  }
  if (!targetDb._media || typeof targetDb._media !== 'object') {
    targetDb._media = { version: 1, shards: [], items: {} };
  } else {
    targetDb._media.version = 1;
    if (!Array.isArray(targetDb._media.shards)) targetDb._media.shards = [];
    if (!targetDb._media.items || typeof targetDb._media.items !== 'object') targetDb._media.items = {};
  }
}

function stampLocalRevision() {
  ensureDbMeta(db);
  const nextRev = Math.max(Date.now(), (Number(db._sync.rev) || 0) + 1);
  db._sync = {
    rev: nextRev,
    deviceId: getDeviceId(),
    updatedAt: new Date().toISOString()
  };
  return nextRev;
}

function getTaskImagesList(taskOrId) {
  if (!taskOrId) return [];
  if (typeof taskOrId === 'string') {
    return taskPhotoCache.get(taskOrId) || [];
  }
  const id = String(taskOrId.id || '').trim();
  const cached = id ? taskPhotoCache.get(id) : null;
  if (Array.isArray(cached) && cached.length) return cached;
  return Array.isArray(taskOrId.images) ? taskOrId.images : [];
}

function getTaskImageCount(task) {
  if (!task) return 0;
  const cached = task.id ? taskPhotoCache.get(task.id) : null;
  if (Array.isArray(cached)) return cached.length;
  if (Array.isArray(task.images)) return task.images.length;
  return Math.max(0, Number(task.imageCount) || 0);
}

function stripHeavyMediaFromDb(targetDb = db) {
  if (!targetDb || typeof targetDb !== 'object') return;
  ensureDbMeta(targetDb);
  if (Array.isArray(targetDb.inv)) {
    targetDb.inv.forEach(item => {
      if (!item || typeof item !== 'object') return;
      const code = String(item.codigo || '').trim().toUpperCase();
      if (item.foto && typeof item.foto === 'string') {
        item.hasPhoto = true;
        if (!invPhotoCache.has(code)) {
          invPhotoCache.set(code, {
            codigo: code,
            fullDataUrl: item.foto,
            thumbDataUrl: (item.thumb && item.thumb.length <= 2800) ? item.thumb : (item.foto.length <= 2800 ? item.foto : ''),
            updatedAt: Date.now()
          });
        }
        if (!item.thumb && item.foto.length <= 2800) {
          item.thumb = item.foto;
        }
        delete item.foto;
      }
      if (item.thumb && typeof item.thumb === 'string' && item.thumb.length > 3500) {
        item.hasPhoto = true;
        delete item.thumb;
      }
      if (!item.hasPhoto && code && invPhotoCache.has(code)) {
        const cached = invPhotoCache.get(code);
        item.hasPhoto = true;
        if (cached.thumbDataUrl && cached.thumbDataUrl.length <= 3500) {
          item.thumb = cached.thumbDataUrl;
        }
      }
    });
  }
  if (Array.isArray(targetDb.tasks)) {
    targetDb.tasks.forEach(t => {
      if (!t || typeof t !== 'object') return;
      const tid = String(t.id || '').trim();
      if (Array.isArray(t.images) && t.images.length > 0) {
        if (tid && !taskPhotoCache.has(tid)) {
          taskPhotoCache.set(tid, [...t.images]);
        }
        t.hasImages = true;
        t.imageCount = t.images.length;
        if (targetDb !== db || (tid && taskPhotoCache.has(tid))) {
          delete t.images;
        }
      } else if (tid && taskPhotoCache.has(tid)) {
        const list = taskPhotoCache.get(tid) || [];
        if (list.length > 0) {
          t.hasImages = true;
          t.imageCount = list.length;
        }
        delete t.images;
      } else if (Array.isArray(t.images)) {
        delete t.images;
      }
    });
  }
  if (Array.isArray(targetDb.invoices)) {
    targetDb.invoices.forEach(inv => {
      if (!inv || typeof inv !== 'object') return;
      if (inv.fileDataUrl) delete inv.fileDataUrl;
      if (inv.previewTableHtml) delete inv.previewTableHtml;
      if (inv.previewText) delete inv.previewText;
    });
  }
  if (Array.isArray(targetDb.trash)) {
    targetDb.trash.forEach(tr => {
      if (!tr || !tr.data || typeof tr.data !== 'object') return;
      if (tr.type === 'PRODUCT') {
        if (tr.data.foto) {
          tr.data.hasPhoto = true;
          delete tr.data.foto;
        }
        if (tr.data.thumb && tr.data.thumb.length > 3500) {
          tr.data.hasPhoto = true;
          delete tr.data.thumb;
        }
      } else if (tr.type === 'TASK') {
        if (Array.isArray(tr.data.images)) {
          if (tr.data.images.length > 0) {
            tr.data.hasImages = true;
            tr.data.imageCount = tr.data.images.length;
          }
          delete tr.data.images;
        }
      } else if (tr.type === 'INVOICE') {
        if (tr.data.fileDataUrl) delete tr.data.fileDataUrl;
        if (tr.data.previewTableHtml) delete tr.data.previewTableHtml;
        if (tr.data.previewText) delete tr.data.previewText;
      }
    });
  }
}

async function migrateLegacyInvPhotosToIdb() {
  if (mediaMigrationPromise) return mediaMigrationPromise;
  mediaMigrationPromise = (async () => {
    let changed = false;
    if (Array.isArray(db.inv)) {
      for (const item of db.inv) {
        if (!item || typeof item !== 'object') continue;
        const code = String(item.codigo || '').trim().toUpperCase();
        if (!code) continue;
        const cached = invPhotoCache.get(code);
        const legacySrc = (item.foto && typeof item.foto === 'string')
          ? item.foto
          : (cached && !cached.thumbDataUrl && cached.fullDataUrl ? cached.fullDataUrl : '');

        if (legacySrc) {
          try {
            const variants = await processProductPhotoVariants(legacySrc);
            const rec = {
              codigo: code,
              fullDataUrl: variants.fullDataUrl,
              thumbDataUrl: variants.thumbDataUrl,
              updatedAt: Date.now()
            };
            invPhotoCache.set(code, rec);
            await idbPut(MEDIA_STORE_PHOTOS, rec);
            item.hasPhoto = true;
            item.thumb = variants.thumbDataUrl;
            delete item.foto;
            enqueueMediaSync('INV::' + code, false);
            changed = true;
          } catch (e) {
            if (item.foto) {
              item.hasPhoto = true;
              delete item.foto;
              changed = true;
            }
          }
        }
      }
    }

    if (Array.isArray(db.tasks)) {
      for (const t of db.tasks) {
        if (!t || typeof t !== 'object' || !t.id) continue;
        if (Array.isArray(t.images) && t.images.length > 0) {
          const compressedImgs = [];
          for (const rawImg of t.images) {
            if (typeof rawImg === 'string' && rawImg) {
              try {
                const c = rawImg.length > 42000
                  ? await compressImageToTargetBytes(rawImg, 720, 0.70, 42000)
                  : rawImg;
                compressedImgs.push(c);
              } catch (e) {
                compressedImgs.push(rawImg);
              }
            }
          }
          if (compressedImgs.length > 0) {
            const rec = {
              codigo: TASK_IDB_PREFIX + t.id,
              taskId: t.id,
              images: compressedImgs,
              updatedAt: Number(t.updatedAt) || Date.now()
            };
            taskPhotoCache.set(t.id, compressedImgs);
            await idbPut(MEDIA_STORE_PHOTOS, rec);
            t.hasImages = true;
            t.imageCount = compressedImgs.length;
            enqueueMediaSync(TASK_IDB_PREFIX + t.id, false);
          }
          delete t.images;
          changed = true;
        }
      }
    }

    if (changed) {
      stripHeavyMediaFromDb(db);
      stampLocalRevision();
      saveLocalDbSnapshot();
      if (config.cloudKey && config.cloudBin) {
        setPendingCloudSyncFlag(true);
      }
      if (typeof renderInventory === 'function') renderInventory();
      if (typeof renderAgenda === 'function') renderAgenda();
      if (typeof renderDashboard === 'function') renderDashboard();
    }

    await autoEnqueueUnsyncedLocalMedia();
  })().finally(() => {
    mediaMigrationPromise = null;
  });
  return mediaMigrationPromise;
}

async function hydrateMediaFromIdb() {
  const [photos, files] = await Promise.all([
    idbGetAll(MEDIA_STORE_PHOTOS),
    idbGetAll(MEDIA_STORE_INVOICES)
  ]);

  let invUpdated = false;
  let taskUpdated = false;

  photos.forEach(rec => {
    if (!rec || !rec.codigo) return;
    const rawKey = String(rec.codigo).trim();
    if (rawKey.startsWith(TASK_IDB_PREFIX)) {
      const taskId = rec.taskId || rawKey.slice(TASK_IDB_PREFIX.length);
      const imgs = Array.isArray(rec.images) ? rec.images : [];
      if (taskId) {
        taskPhotoCache.set(taskId, imgs);
        const t = (db.tasks || []).find(x => x.id === taskId);
        if (t && imgs.length > 0) {
          if (!t.hasImages || t.imageCount !== imgs.length) {
            t.hasImages = true;
            t.imageCount = imgs.length;
            taskUpdated = true;
          }
          if (t.images) {
            delete t.images;
            taskUpdated = true;
          }
        }
      }
      return;
    }

    const code = rawKey.toUpperCase();
    invPhotoCache.set(code, rec);
    const item = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === code);
    if (item) {
      if (!item.hasPhoto) {
        item.hasPhoto = true;
        invUpdated = true;
      }
      if (!item.thumb && rec.thumbDataUrl && rec.thumbDataUrl.length <= 3500) {
        item.thumb = rec.thumbDataUrl;
        invUpdated = true;
      }
    }
  });

  files.forEach(rec => {
    if (!rec || !rec.invoiceId) return;
    invoiceFileCache.set(rec.invoiceId, rec);
    const inv = (db.invoices || []).find(x => x.id === rec.invoiceId);
    if (inv && !inv.hasFile) {
      inv.hasFile = true;
      inv.fileName = inv.fileName || rec.fileName;
      inv.fileType = inv.fileType || rec.fileType;
      inv.fileSize = inv.fileSize || rec.fileSize;
      invUpdated = true;
    }
  });

  if (invUpdated || taskUpdated) {
    saveLocalDbSnapshot();
  }
  if (document.getElementById('inv-body')) renderInventory();
  if (document.getElementById('scheduled-tasks-list')) renderAgenda();
  if (document.getElementById('dash-today-tasks')) renderDashboard();
  if (document.getElementById('invoices-body')) renderInvoices();
}

async function autoEnqueueUnsyncedLocalMedia() {
  ensureDbMeta(db);
  const mediaItems = db._media.items || {};
  let enqueued = 0;

  if (Array.isArray(db.inv)) {
    for (const item of db.inv) {
      if (!item || !item.codigo) continue;
      const code = String(item.codigo).trim().toUpperCase();
      const rec = invPhotoCache.get(code) || (item.hasPhoto ? await idbGet(MEDIA_STORE_PHOTOS, code) : null);
      if (rec && (rec.fullDataUrl || rec.thumbDataUrl)) {
        invPhotoCache.set(code, rec);
        const key = 'INV::' + code;
        const meta = mediaItems[key];
        const localTs = Number(rec.updatedAt) || 0;
        const syncedRev = Number(syncedMediaRevs[key]) || 0;
        const alreadyInCloud = Boolean(meta && !meta.d && (meta.b || (Array.isArray(meta.c) && meta.c.length)));
        const deletedMoreRecentlyInCloud = Boolean(meta && meta.d && Number(meta.r || 0) >= localTs && localTs > 0);
        if (!deletedMoreRecentlyInCloud && (!alreadyInCloud || (localTs > syncedRev && localTs > Number(meta?.r || 0)))) {
          if (!dirtyMediaMap.has(key)) {
            enqueueMediaSync(key, false);
            enqueued++;
          }
        }
      }
    }
  }

  if (Array.isArray(db.tasks)) {
    for (const t of db.tasks) {
      if (!t || !t.id) continue;
      const rec = taskPhotoCache.has(t.id)
        ? { images: taskPhotoCache.get(t.id), updatedAt: Number(t.updatedAt) || Date.now() }
        : (t.hasImages ? await idbGet(MEDIA_STORE_PHOTOS, TASK_IDB_PREFIX + t.id) : null);
      const imgs = rec && Array.isArray(rec.images) ? rec.images : [];
      if (imgs.length > 0) {
        taskPhotoCache.set(t.id, imgs);
        const key = TASK_IDB_PREFIX + t.id;
        const meta = mediaItems[key];
        const localTs = Number(rec.updatedAt) || Number(t.updatedAt) || 0;
        const syncedRev = Number(syncedMediaRevs[key]) || 0;
        const alreadyInCloud = Boolean(meta && !meta.d && (meta.b || (Array.isArray(meta.c) && meta.c.length)));
        const deletedMoreRecentlyInCloud = Boolean(meta && meta.d && Number(meta.r || 0) >= localTs && localTs > 0);
        if (!deletedMoreRecentlyInCloud && (!alreadyInCloud || (localTs > syncedRev && localTs > Number(meta?.r || 0)))) {
          if (!dirtyMediaMap.has(key)) {
            enqueueMediaSync(key, false);
            enqueued++;
          }
        }
      }
    }
  }

  if (Array.isArray(db.invoices)) {
    for (const inv of db.invoices) {
      if (!inv || !inv.id) continue;
      const rec = invoiceFileCache.get(inv.id) || (inv.hasFile ? await idbGet(MEDIA_STORE_INVOICES, inv.id) : null);
      if (rec && (rec.dataUrl || rec.previewText || rec.previewTableHtml)) {
        invoiceFileCache.set(inv.id, rec);
        const key = 'FAC::' + inv.id;
        const meta = mediaItems[key];
        const localTs = Number(rec.updatedAt) || Number(inv.updatedAt) || 0;
        const syncedRev = Number(syncedMediaRevs[key]) || 0;
        const alreadyInCloud = Boolean(meta && !meta.d && (meta.b || (Array.isArray(meta.c) && meta.c.length)));
        const deletedMoreRecentlyInCloud = Boolean(meta && meta.d && Number(meta.r || 0) >= localTs && localTs > 0);
        if (!deletedMoreRecentlyInCloud && (!alreadyInCloud || (localTs > syncedRev && localTs > Number(meta?.r || 0)))) {
          if (!dirtyMediaMap.has(key)) {
            enqueueMediaSync(key, false);
            enqueued++;
          }
        }
      }
    }
  }

  if (Array.isArray(db.trash)) {
    for (const tr of db.trash) {
      if (!tr || !tr.data) continue;
      if (tr.type === 'PRODUCT' && tr.data.codigo) {
        const code = String(tr.data.codigo).trim().toUpperCase();
        const rec = invPhotoCache.get(code) || (tr.data.hasPhoto ? await idbGet(MEDIA_STORE_PHOTOS, code) : null);
        if (rec && (rec.fullDataUrl || rec.thumbDataUrl)) {
          invPhotoCache.set(code, rec);
          const key = 'INV::' + code;
          const meta = mediaItems[key];
          const localTs = Number(rec.updatedAt) || 0;
          const syncedRev = Number(syncedMediaRevs[key]) || 0;
          const alreadyInCloud = Boolean(meta && !meta.d && (meta.b || (Array.isArray(meta.c) && meta.c.length)));
          const deletedMoreRecentlyInCloud = Boolean(meta && meta.d && Number(meta.r || 0) >= localTs && localTs > 0);
          if (!deletedMoreRecentlyInCloud && (!alreadyInCloud || (localTs > syncedRev && localTs > Number(meta?.r || 0)))) {
            if (!dirtyMediaMap.has(key)) {
              enqueueMediaSync(key, false);
              enqueued++;
            }
          }
        }
      } else if (tr.type === 'TASK' && tr.data.id) {
        const t = tr.data;
        const rec = taskPhotoCache.has(t.id)
          ? { images: taskPhotoCache.get(t.id), updatedAt: Number(t.updatedAt) || Date.now() }
          : (t.hasImages ? await idbGet(MEDIA_STORE_PHOTOS, TASK_IDB_PREFIX + t.id) : null);
        const imgs = rec && Array.isArray(rec.images) ? rec.images : [];
        if (imgs.length > 0) {
          taskPhotoCache.set(t.id, imgs);
          const key = TASK_IDB_PREFIX + t.id;
          const meta = mediaItems[key];
          const localTs = Number(rec.updatedAt) || Number(t.updatedAt) || 0;
          const syncedRev = Number(syncedMediaRevs[key]) || 0;
          const alreadyInCloud = Boolean(meta && !meta.d && (meta.b || (Array.isArray(meta.c) && meta.c.length)));
          const deletedMoreRecentlyInCloud = Boolean(meta && meta.d && Number(meta.r || 0) >= localTs && localTs > 0);
          if (!deletedMoreRecentlyInCloud && (!alreadyInCloud || (localTs > syncedRev && localTs > Number(meta?.r || 0)))) {
            if (!dirtyMediaMap.has(key)) {
              enqueueMediaSync(key, false);
              enqueued++;
            }
          }
        }
      } else if (tr.type === 'INVOICE' && tr.data.id) {
        const inv = tr.data;
        const rec = invoiceFileCache.get(inv.id) || (inv.hasFile ? await idbGet(MEDIA_STORE_INVOICES, inv.id) : null);
        if (rec && (rec.dataUrl || rec.previewText || rec.previewTableHtml)) {
          invoiceFileCache.set(inv.id, rec);
          const key = 'FAC::' + inv.id;
          const meta = mediaItems[key];
          const localTs = Number(rec.updatedAt) || Number(inv.updatedAt) || 0;
          const syncedRev = Number(syncedMediaRevs[key]) || 0;
          const alreadyInCloud = Boolean(meta && !meta.d && (meta.b || (Array.isArray(meta.c) && meta.c.length)));
          const deletedMoreRecentlyInCloud = Boolean(meta && meta.d && Number(meta.r || 0) >= localTs && localTs > 0);
          if (!deletedMoreRecentlyInCloud && (!alreadyInCloud || (localTs > syncedRev && localTs > Number(meta?.r || 0)))) {
            if (!dirtyMediaMap.has(key)) {
              enqueueMediaSync(key, false);
              enqueued++;
            }
          }
        }
      }
    }
  }

  return enqueued;
}

async function buildCloudMediaItemPayload(mediaKey) {
  if (mediaKey.startsWith('INV::')) {
    const code = mediaKey.slice(5).trim().toUpperCase();
    const rec = invPhotoCache.get(code) || await idbGet(MEDIA_STORE_PHOTOS, code);
    if (!rec || (!rec.fullDataUrl && !rec.thumbDataUrl)) return null;
    let fullDataUrl = rec.fullDataUrl || rec.thumbDataUrl;
    let thumbDataUrl = rec.thumbDataUrl || '';
    if (fullDataUrl.length > 46000 && typeof compressImageToTargetBytes === 'function') {
      try {
        fullDataUrl = await compressImageToTargetBytes(fullDataUrl, 680, 0.72, 42000);
      } catch (e) {}
    }
    if (!thumbDataUrl && fullDataUrl.length <= 3000) thumbDataUrl = fullDataUrl;
    return {
      t: 'INV',
      codigo: code,
      fullDataUrl,
      thumbDataUrl,
      updatedAt: Number(rec.updatedAt) || Date.now()
    };
  }

  if (mediaKey.startsWith(TASK_IDB_PREFIX)) {
    const taskId = mediaKey.slice(TASK_IDB_PREFIX.length);
    const idbRec = await idbGet(MEDIA_STORE_PHOTOS, TASK_IDB_PREFIX + taskId);
    const cachedImgs = taskPhotoCache.get(taskId);
    const rawImgs = (Array.isArray(cachedImgs) && cachedImgs.length) ? cachedImgs : (idbRec?.images || []);
    if (!rawImgs.length) return null;
    const cleanImgs = [];
    for (const src of rawImgs) {
      if (typeof src !== 'string' || !src) continue;
      if (src.length > 44000 && typeof compressImageToTargetBytes === 'function') {
        try {
          cleanImgs.push(await compressImageToTargetBytes(src, 700, 0.68, 40000));
          continue;
        } catch (e) {}
      }
      cleanImgs.push(src);
    }
    return {
      t: 'TSK',
      taskId,
      images: cleanImgs,
      updatedAt: Number(idbRec?.updatedAt) || Date.now()
    };
  }

  if (mediaKey.startsWith('FAC::')) {
    const invoiceId = mediaKey.slice(5);
    const rec = invoiceFileCache.get(invoiceId) || await idbGet(MEDIA_STORE_INVOICES, invoiceId);
    if (!rec) return null;
    let dataUrl = rec.dataUrl || '';
    const kind = rec.kind || detectInvoiceFileKind(rec.fileName, rec.fileType);
    if (kind === 'IMAGE' && dataUrl && dataUrl.length > 52000 && typeof compressImageToTargetBytes === 'function') {
      try {
        dataUrl = await compressImageToTargetBytes(dataUrl, 900, 0.72, 50000);
      } catch (e) {}
    }
    return {
      t: 'FAC',
      invoiceId,
      fileName: rec.fileName || '',
      fileType: rec.fileType || '',
      fileSize: Number(rec.fileSize) || 0,
      kind,
      dataUrl,
      previewText: String(rec.previewText || '').slice(0, 14000),
      previewTableHtml: String(rec.previewTableHtml || '').slice(0, 18000),
      updatedAt: Number(rec.updatedAt) || Date.now()
    };
  }

  return null;
}

async function applyDownloadedMediaItem(mediaKey, payload, rev) {
  if (!payload || typeof payload !== 'object') return false;
  let updated = false;

  if (mediaKey.startsWith('INV::')) {
    const code = mediaKey.slice(5).trim().toUpperCase();
    const rec = {
      codigo: code,
      fullDataUrl: payload.fullDataUrl || payload.thumbDataUrl || '',
      thumbDataUrl: payload.thumbDataUrl || '',
      updatedAt: Number(payload.updatedAt) || rev || Date.now()
    };
    if (rec.fullDataUrl || rec.thumbDataUrl) {
      invPhotoCache.set(code, rec);
      await idbPut(MEDIA_STORE_PHOTOS, rec);
      const item = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === code);
      if (item) {
        item.hasPhoto = true;
        if (rec.thumbDataUrl && rec.thumbDataUrl.length <= 3500) item.thumb = rec.thumbDataUrl;
      }
      updated = true;
    }
  } else if (mediaKey.startsWith(TASK_IDB_PREFIX)) {
    const taskId = mediaKey.slice(TASK_IDB_PREFIX.length);
    const imgs = Array.isArray(payload.images) ? payload.images : [];
    const rec = {
      codigo: TASK_IDB_PREFIX + taskId,
      taskId,
      images: imgs,
      updatedAt: Number(payload.updatedAt) || rev || Date.now()
    };
    taskPhotoCache.set(taskId, imgs);
    await idbPut(MEDIA_STORE_PHOTOS, rec);
    const task = (db.tasks || []).find(x => x.id === taskId);
    if (task) {
      task.hasImages = imgs.length > 0;
      task.imageCount = imgs.length;
      delete task.images;
    }
    updated = true;
  } else if (mediaKey.startsWith('FAC::')) {
    const invoiceId = mediaKey.slice(5);
    const rec = {
      invoiceId,
      fileName: payload.fileName || 'documento',
      fileType: payload.fileType || '',
      fileSize: Number(payload.fileSize) || 0,
      kind: payload.kind || detectInvoiceFileKind(payload.fileName, payload.fileType),
      dataUrl: payload.dataUrl || '',
      previewText: payload.previewText || '',
      previewTableHtml: payload.previewTableHtml || '',
      updatedAt: Number(payload.updatedAt) || rev || Date.now()
    };
    invoiceFileCache.set(invoiceId, rec);
    await idbPut(MEDIA_STORE_INVOICES, rec);
    const inv = (db.invoices || []).find(x => x.id === invoiceId);
    if (inv) {
      inv.hasFile = true;
      inv.fileName = inv.fileName || rec.fileName;
      inv.fileType = inv.fileType || rec.fileType;
      inv.fileSize = inv.fileSize || rec.fileSize;
    }
    updated = true;
  }

  syncedMediaRevs[mediaKey] = Math.max(Number(syncedMediaRevs[mediaKey]) || 0, Number(rev) || Date.now());
  return updated;
}

async function applyCloudMediaTombstone(mediaKey, rev) {
  const localRev = Number(syncedMediaRevs[mediaKey]) || 0;
  if (localRev >= rev && rev > 0) return false;

  if (mediaKey.startsWith('INV::')) {
    const code = mediaKey.slice(5).trim().toUpperCase();
    invPhotoCache.delete(code);
    await idbDelete(MEDIA_STORE_PHOTOS, code);
    const item = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === code);
    if (item) {
      delete item.hasPhoto;
      delete item.thumb;
      delete item.foto;
    }
  } else if (mediaKey.startsWith(TASK_IDB_PREFIX)) {
    const taskId = mediaKey.slice(TASK_IDB_PREFIX.length);
    taskPhotoCache.delete(taskId);
    await idbDelete(MEDIA_STORE_PHOTOS, TASK_IDB_PREFIX + taskId);
    const task = (db.tasks || []).find(x => x.id === taskId);
    if (task) {
      delete task.hasImages;
      delete task.imageCount;
      delete task.images;
    }
  } else if (mediaKey.startsWith('FAC::')) {
    const invoiceId = mediaKey.slice(5);
    invoiceFileCache.delete(invoiceId);
    await idbDelete(MEDIA_STORE_INVOICES, invoiceId);
    const inv = (db.invoices || []).find(x => x.id === invoiceId);
    if (inv) {
      delete inv.hasFile;
      delete inv.fileName;
      delete inv.fileType;
      delete inv.fileSize;
    }
  }

  syncedMediaRevs[mediaKey] = rev || Date.now();
  return true;
}

function isMediaPresentInLocalCache(mediaKey) {
  if (mediaKey.startsWith('INV::')) {
    const code = mediaKey.slice(5).trim().toUpperCase();
    const rec = invPhotoCache.get(code);
    return Boolean(rec && rec.fullDataUrl);
  }
  if (mediaKey.startsWith(TASK_IDB_PREFIX)) {
    const taskId = mediaKey.slice(TASK_IDB_PREFIX.length);
    return taskPhotoCache.has(taskId) && (taskPhotoCache.get(taskId) || []).length > 0;
  }
  if (mediaKey.startsWith('FAC::')) {
    const invoiceId = mediaKey.slice(5);
    return invoiceFileCache.has(invoiceId);
  }
  return false;
}

function hasCloudMediaEntry(mediaKey) {
  const entry = db?._media?.items?.[mediaKey];
  return Boolean(entry && !entry.d && (entry.r > 0 || entry.b || (Array.isArray(entry.c) && entry.c.length)));
}

async function pullMissingMediaFromCloud(targetKeys = null) {
  const fbReady = isFirebaseSignedIn();
  if (!fbReady || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 0;

  ensureDbMeta(db);
  const items = db._media.items || {};
  const keys = Array.isArray(targetKeys) ? targetKeys : Object.keys(items);
  const firebaseKeysToHydrate = [];
  let appliedChanges = 0;

  for (const mediaKey of keys) {
    const entry = items[mediaKey];
    if (!entry || typeof entry !== 'object') continue;
    const rev = Number(entry.r) || 0;

    if (entry.d) {
      if (!dirtyMediaMap.has(mediaKey)) {
        const changed = await applyCloudMediaTombstone(mediaKey, rev);
        if (changed) appliedChanges++;
      }
      continue;
    }

    if (dirtyMediaMap.get(mediaKey) === 'DELETE') continue;

    const localSyncedRev = Number(syncedMediaRevs[mediaKey]) || 0;
    const hasLocal = isMediaPresentInLocalCache(mediaKey);
    if (hasLocal && localSyncedRev >= rev && rev > 0) continue;

    firebaseKeysToHydrate.push({ mediaKey, rev });
  }

  if (firebaseKeysToHydrate.length > 0 && window.RapibarbeFirebase) {
    const CONCURRENCY = 5;
    for (let i = 0; i < firebaseKeysToHydrate.length; i += CONCURRENCY) {
      const batch = firebaseKeysToHydrate.slice(i, i + CONCURRENCY);
      await Promise.all(batch.map(async ({ mediaKey, rev }) => {
        try {
          const payload = await window.RapibarbeFirebase.fetchMediaDocFromFirestore(mediaKey);
          if (payload) {
            const ok = await applyDownloadedMediaItem(mediaKey, payload, rev || payload.updatedAt);
            if (ok) appliedChanges++;
          }
        } catch (err) {
          console.warn('Error fetching Firebase media:', mediaKey, err);
        }
      }));
    }
  }

  if (appliedChanges > 0) {
    saveSyncedMediaRevs();
    saveLocalDbSnapshot();
    if (document.getElementById('inv-body')) renderInventory();
    if (document.getElementById('scheduled-tasks-list')) renderAgenda();
    if (document.getElementById('dash-today-tasks')) renderDashboard();
    if (document.getElementById('invoices-body')) renderInvoices();
  }
  renderCloudStatusPanel();
  return appliedChanges;
}

async function ensureMediaItemDownloaded(mediaKey) {
  if (!mediaKey || !isFirebaseSignedIn()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return isMediaPresentInLocalCache(mediaKey);
  }
  if (window.RapibarbeFirebase) {
    const payload = await window.RapibarbeFirebase.fetchMediaDocFromFirestore(mediaKey);
    if (payload) {
      await applyDownloadedMediaItem(mediaKey, payload, payload.updatedAt);
      saveSyncedMediaRevs();
      return true;
    }
    return isMediaPresentInLocalCache(mediaKey);
  }
  return isMediaPresentInLocalCache(mediaKey);
}

function countRecordsInDbCandidate(candidate) {
  if (!candidate || typeof candidate !== 'object') return 0;
  return ['clients', 'movs', 'inv', 'orders', 'tasks', 'invoices', 'trash']
    .reduce((sum, key) => sum + (Array.isArray(candidate[key]) ? candidate[key].length : 0), 0);
}

async function loadLocalDataAsync() {
  let loadedFromAnyLocal = false;
  let idbReadFailed = false;
  let idbRecord;
  try {
    idbRecord = await idbGet(APP_STATE_STORE, APP_STATE_MAIN_KEY);
  } catch (e) {
    idbReadFailed = true;
    idbRecord = null;
  }

  if (!idbRecord && idbReadFailed) {
    await new Promise(r => setTimeout(r, 120));
    try {
      idbRecord = await idbGet(APP_STATE_STORE, APP_STATE_MAIN_KEY);
      idbReadFailed = false;
    } catch (e2) {}
  }

  let lsCandidate = null;
  try {
    const lsRaw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('rapibarbe_db_v2');
    if (lsRaw) {
      const parsed = JSON.parse(lsRaw);
      if (parsed && typeof parsed === 'object') lsCandidate = parsed;
    }
  } catch (e) {}

  const idbCandidate = (idbRecord && idbRecord.value && typeof idbRecord.value === 'object') ? idbRecord.value : null;

  if (idbCandidate && lsCandidate) {
    const idbRev = Number(idbCandidate._sync?.rev) || Number(idbRecord.updatedAt) || 0;
    const lsRev = Number(lsCandidate._sync?.rev) || 0;
    const idbCount = countRecordsInDbCandidate(idbCandidate);
    const lsCount = countRecordsInDbCandidate(lsCandidate);
    if (lsRev > idbRev || (lsRev === idbRev && lsCount > idbCount)) {
      db = lsCandidate;
    } else {
      db = idbCandidate;
    }
    loadedFromAnyLocal = true;
  } else if (idbCandidate) {
    db = idbCandidate;
    loadedFromAnyLocal = true;
  } else if (lsCandidate) {
    db = lsCandidate;
    loadedFromAnyLocal = true;
  } else {
    db = { ...JSON.parse(JSON.stringify(INITIAL_DATA)), orders: [], tasks: [], invoices: [], trash: [] };
  }

  ensureDbArrays();
  const dedup = deduplicateInventoryItems({ silent: true });
  stripHeavyMediaFromDb(db);
  const purged = purgeExpiredTrashItemsCore(Date.now(), false);
  rebuildMemoryIndexes(db);

  // Nunca pisar IndexedDB con fábrica vacía si hubo fallo de lectura o no hay datos reales todavía
  if ((loadedFromAnyLocal && (!idbCandidate || dedup.mergedCount > 0 || purged > 0)) || (!loadedFromAnyLocal && !idbReadFailed && countRecordsInDbCandidate(db) > 0)) {
    await flushIdbMainSave();
  } else if (loadedFromAnyLocal) {
    writeLocalStorageDbBackup(makeCleanDbCloneForStorage(db));
  }
}

function loadLocalData() {
  ensureDbArrays();
}

function formatSyncTimestamp(isoStr) {
  if (!isoStr) return 'Sin sincronizaciones aún';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return 'Sin sincronizaciones aún';
  return d.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

async function checkRealInternetConnection(timeoutMs = REAL_NET_PROBE_TIMEOUT_MS, forceProbe = false) {
  if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.checkRealInternetConnection === 'function') {
    const ok = await window.RapibarbeFirebase.checkRealInternetConnection(timeoutMs, forceProbe);
    isRealOnlineState = Boolean(ok);
    return isRealOnlineState;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    isRealOnlineState = false;
    return false;
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => {
    try { controller.abort(); } catch (e) {}
  }, Math.max(1000, Number(timeoutMs) || REAL_NET_PROBE_TIMEOUT_MS)) : null;
  try {
    await fetch(`https://www.gstatic.com/generate_204?netcheck=${Date.now()}`, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      ...(controller ? { signal: controller.signal } : {})
    });
    isRealOnlineState = true;
    return true;
  } catch (err) {
    isRealOnlineState = false;
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function refreshRealInternetConnection({ updateUi = true } = {}) {
  const realOnline = await checkRealInternetConnection(REAL_NET_PROBE_TIMEOUT_MS, false);
  if (updateUi) {
    updateOfflineBanner();
    refreshAllSyncStatusUi();
  }
  return realOnline;
}

function getPendingChangesCountUi() {
  if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.getPendingChangesCount === 'function') {
    const c = Number(window.RapibarbeFirebase.getPendingChangesCount()) || 0;
    if (c > 0) return c;
  }
  return hasPendingMainOrMediaSync() ? Math.max(1, dirtyMediaMap.size || 1) : 0;
}

function formatPendingUploadText(count) {
  const n = Math.max(1, Number(count) || 1);
  return `Pendiente de subir (${n} ${n === 1 ? 'cambio' : 'cambios'})`;
}

function resolveVisualSyncModel() {
  const fbStatus = window.RapibarbeFirebase ? window.RapibarbeFirebase.getStatus() : { signedIn: false, email: '', isPushing: false, realOnline: isRealOnlineState };
  const isSignedIn = Boolean(fbStatus.signedIn);
  const browserOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
  const realOnline = browserOnline && isRealOnlineState && (fbStatus.realOnline !== false);
  const pendingCount = getPendingChangesCountUi();
  const hasPending = hasPendingMainOrMediaSync() || pendingCount > 0;
  const hasBlockingError =
    (isSignedIn && (cloudSyncPaused || cloudConnectionState === 'error' || ['quota', 'permission', 'schema', 'auth'].includes(lastSyncErrorKind))) ||
    (!isSignedIn && (lastSyncErrorKind === 'auth' || cloudConnectionState === 'error') && Boolean(lastSyncErrorDetail));

  if (!realOnline) {
    return {
      key: 'offline',
      topDot: 'offline',
      cardClass: 'is-offline-local',
      topText: 'Sin internet real · Guardado local seguro',
      panelLabel: 'Sin internet real · Guardado local seguro',
      pill: pendingCount > 0 ? `${pendingCount} pendiente(s) en espera` : 'Guardado local seguro',
      showRetryBtn: false,
      showErrorBox: false,
      isSignedIn,
      fbStatus,
      pendingCount
    };
  }

  if (hasBlockingError) {
    return {
      key: 'error',
      topDot: 'error',
      cardClass: 'is-error',
      topText: 'Error de sincronización',
      panelLabel: 'Error de sincronización',
      pill: lastSyncErrorKind === 'quota' ? 'Límite diario alcanzado' : 'Revisar y reintentar',
      showRetryBtn: isSignedIn,
      showErrorBox: true,
      isSignedIn,
      fbStatus,
      pendingCount
    };
  }

  if (!isSignedIn) {
    return {
      key: 'disconnected',
      topDot: 'local',
      cardClass: 'is-disconnected',
      topText: 'Sin cuenta Google · Guardado local',
      panelLabel: 'Sin cuenta Google conectada',
      pill: 'Guardado local activo',
      showRetryBtn: false,
      showErrorBox: false,
      isSignedIn,
      fbStatus,
      pendingCount
    };
  }

  if (cloudConnectionState === 'syncing' || fbStatus.isPushing || hasPending) {
    return {
      key: 'pending',
      topDot: 'pending',
      cardClass: fbStatus.isPushing ? 'is-syncing' : 'is-pending',
      topText: formatPendingUploadText(pendingCount),
      panelLabel: formatPendingUploadText(pendingCount),
      pill: fbStatus.isPushing ? 'Subiendo ahora...' : 'Listo para subir',
      showRetryBtn: false,
      showErrorBox: false,
      isSignedIn,
      fbStatus,
      pendingCount
    };
  }

  return {
    key: 'connected',
    topDot: 'cloud',
    cardClass: 'is-connected',
    topText: 'En línea · Sincronizado',
    panelLabel: 'En línea · Sincronizado',
    pill: 'Tiempo real: Activo',
    showRetryBtn: false,
    showErrorBox: false,
    isSignedIn,
    fbStatus,
    pendingCount: 0
  };
}

function refreshAllSyncStatusUi() {
  const model = resolveVisualSyncModel();
  setSyncStatus(model.topText, model.topDot, model.showRetryBtn);
  renderCloudStatusPanel(model);
}

function renderCloudStatusPanel(precomputedModel = null) {
  const panel = document.getElementById('cloud-status-panel');
  const label = document.getElementById('cloud-conn-label');
  const autosavePill = document.getElementById('cloud-autosave-pill');
  const lastSyncEl = document.getElementById('cloud-last-sync-text');
  const mediaSyncEl = document.getElementById('cloud-media-sync-text');
  const accountEl = document.getElementById('cloud-account-email');
  const signedOutBox = document.getElementById('fb-signed-out-actions');
  const signedInBox = document.getElementById('fb-signed-in-actions');
  const errorBox = document.getElementById('cloud-error-retry-box');
  const errorDetailEl = document.getElementById('cloud-error-detail-text');
  const retryBtn = document.getElementById('cloud-retry-now-btn');
  if (!panel || !label || !autosavePill || !lastSyncEl) return;

  const model = precomputedModel || resolveVisualSyncModel();
  const { fbStatus, isSignedIn } = model;

  if (signedOutBox) signedOutBox.style.display = isSignedIn ? 'none' : 'flex';
  if (signedInBox) signedInBox.style.display = isSignedIn ? 'grid' : 'none';
  if (accountEl) {
    if (isSignedIn && fbStatus.email) {
      accountEl.style.display = 'block';
      accountEl.textContent = `👤 Cuenta Google: ${fbStatus.email}`;
    } else {
      accountEl.style.display = 'none';
      accountEl.textContent = '';
    }
  }

  panel.classList.remove('is-connected', 'is-disconnected', 'is-syncing', 'is-pending', 'is-offline-local', 'is-error');
  panel.classList.add(model.cardClass);
  label.textContent = model.panelLabel;
  autosavePill.textContent = model.pill;

  lastSyncEl.textContent = `Última sincronización: ${formatSyncTimestamp(lastSyncAt)}`;

  if (errorBox && errorDetailEl) {
    if (model.showErrorBox) {
      errorBox.style.display = 'flex';
      errorDetailEl.textContent = lastSyncErrorDetail || lastSyncErrorMsg || 'Se pausaron los reintentos automáticos. Tocá "Reintentar ahora".';
      if (retryBtn) {
        retryBtn.style.display = isSignedIn ? 'inline-flex' : 'none';
      }
    } else {
      errorBox.style.display = 'none';
      errorDetailEl.textContent = '';
    }
  }

  if (mediaSyncEl) {
    const cloudItems = Object.values(db?._media?.items || {}).filter(it => it && !it.d).length;
    const pendingMedia = dirtyMediaMap.size;
    if (!isSignedIn) {
      mediaSyncEl.textContent = 'Multimedia en nube: conectá tu cuenta Google para sincronizar fotos entre dispositivos';
    } else if (pendingMedia > 0) {
      mediaSyncEl.textContent = `Multimedia en Firebase: ${cloudItems} sincronizados · ${pendingMedia} pendiente(s) de subir`;
    } else {
      mediaSyncEl.textContent = `Multimedia en Firebase: ${cloudItems} fotos/adjuntos sincronizados en tiempo real`;
    }
  }
  if (typeof renderPreImportRestoreBar === 'function') {
    renderPreImportRestoreBar();
  }
}

function markSyncSuccess(statusMsg = 'En línea · Sincronizado') {
  lastSyncAt = new Date().toISOString();
  lastSyncErrorMsg = '';
  lastSyncErrorKind = '';
  lastSyncErrorDetail = '';
  cloudSyncPaused = false;
  isRealOnlineState = true;
  localStorage.setItem(LAST_SYNC_KEY, lastSyncAt);
  cloudConnectionState = 'connected';
  updateOfflineBanner();
  refreshAllSyncStatusUi();
}

function toggleSecretVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  if (btn) {
    btn.classList.toggle('is-visible', show);
    btn.innerHTML = show
      ? '<svg class="icon-eye" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>'
      : '<svg class="icon-eye" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  }
}

function copyConfigField(inputId, label) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const value = input.value.trim();
  if (!value) {
    showToast(`El campo ${label} está vacío`);
    return;
  }

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(value)
      .then(() => showToast(`📋 ${label} copiado al portapapeles`))
      .catch(() => fallbackCopyText(value, label));
  } else {
    fallbackCopyText(value, label);
  }
}

function fallbackCopyText(value, label) {
  const ta = document.createElement('textarea');
  ta.value = value;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(`📋 ${label} copiado al portapapeles`);
  } catch (e) {
    showToast(`No se pudo copiar ${label}`);
  }
  document.body.removeChild(ta);
}

function flushPendingOnPageExit() {
  if (!isFirebaseSignedIn()) return;
  if (!hasPendingMainOrMediaSync()) return;
  if (cloudSyncPaused || ['quota', 'permission', 'schema', 'auth'].includes(lastSyncErrorKind)) return;
  if (window.RapibarbeFirebase) {
    window.RapibarbeFirebase.pushNow(true);
  }
}

async function handleConnectivityResume(source = 'visibility') {
  if (inFlightConnectivityResume) return inFlightConnectivityResume;
  const now = Date.now();
  if (source !== 'online' && source !== 'manual' && (now - lastConnectivityResumeAt) < 1200) {
    return false;
  }

  inFlightConnectivityResume = (async () => {
    lastConnectivityResumeAt = Date.now();
    const realOnline = await checkRealInternetConnection(REAL_NET_PROBE_TIMEOUT_MS, true);
    updateOfflineBanner();
    if (!realOnline) {
      refreshAllSyncStatusUi();
      return false;
    }

    if (!isFirebaseSignedIn()) {
      refreshAllSyncStatusUi();
      return false;
    }

    clearStaleSyncLockIfNeeded(true);
    if (cloudSyncPaused || ['quota', 'permission', 'schema', 'auth'].includes(lastSyncErrorKind)) {
      refreshAllSyncStatusUi();
      return false;
    }

    if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.resumeSyncOnConnectivity === 'function') {
      return await window.RapibarbeFirebase.resumeSyncOnConnectivity(source);
    }
    if (hasPendingMainOrMediaSync()) {
      return await pushToCloud(true);
    }
    return true;
  })().finally(() => {
    inFlightConnectivityResume = null;
  });

  return inFlightConnectivityResume;
}

function armCloudAutoSaveTimer() {
  if (!isFirebaseSignedIn()) return;
  setPendingCloudSyncFlag(true);
  if (cloudSyncPaused && ['quota', 'auth', 'permission'].includes(lastSyncErrorKind)) {
    refreshAllSyncStatusUi();
    return;
  }
  cloudSyncPaused = false;
  cloudConnectionState = 'pending';
  refreshAllSyncStatusUi();
  if (window.RapibarbeFirebase) {
    window.RapibarbeFirebase.schedulePush(350);
  }
}

async function retryFirebaseSyncNow() {
  cloudSyncPaused = false;
  lastSyncErrorMsg = '';
  lastSyncErrorKind = '';
  lastSyncErrorDetail = '';
  if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.resetRetryBackoff === 'function') {
    window.RapibarbeFirebase.resetRetryBackoff();
  }
  refreshAllSyncStatusUi();
  if (!window.RapibarbeFirebase || typeof window.RapibarbeFirebase.retryNow !== 'function') {
    showToast('Servicio Firebase no disponible todavía');
    return false;
  }
  const realOnline = await checkRealInternetConnection(REAL_NET_PROBE_TIMEOUT_MS, true);
  updateOfflineBanner();
  if (!realOnline) {
    refreshAllSyncStatusUi();
    showToast('🟠 Sin internet real · Guardado local seguro');
    return false;
  }
  setSyncStatus('Pendiente de subir · Reintentando...', 'pending');
  const ok = await window.RapibarbeFirebase.retryNow();
  if (ok) {
    showToast('🟢 En línea · Sincronizado ✓');
  }
  return ok;
}

function scheduleCloudAutoSave() {
  armCloudAutoSaveTimer();
}

async function pushToCloud(isAuto = true) {
  if (!isFirebaseSignedIn() || !window.RapibarbeFirebase) {
    cloudConnectionState = 'disconnected';
    refreshAllSyncStatusUi();
    if (!isAuto) {
      showToast('Conectá tu cuenta Google en Nube para sincronizar.');
      switchTab('nube');
    }
    return false;
  }
  return await window.RapibarbeFirebase.pushNow(isAuto);
}

/* GUARDADO INSTANTÁNEO EN PANTALLA + SINCRONIZACIÓN EN TIEMPO REAL FIREBASE */
async function persistData() {
  ensureDbArrays();
  stripHeavyMediaFromDb(db);
  stampLocalRevision();
  invalidateUnifiedOpsCache();
  rebuildMemoryIndexes(db);
  saveLocalDbSnapshot();
  await flushIdbMainSave();

  if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.syncLocalDiff === 'function') {
    window.RapibarbeFirebase.syncLocalDiff(db);
  }

  const isOfflineNow = (typeof navigator !== 'undefined' && navigator.onLine === false) || !isRealOnlineState;
  if (isFirebaseSignedIn()) {
    setPendingCloudSyncFlag(true);
    if (isOfflineNow) {
      cloudConnectionState = 'pending';
      updateOfflineBanner();
      refreshAllSyncStatusUi();
    } else {
      armCloudAutoSaveTimer();
    }
  } else {
    setPendingCloudSyncFlag(true);
    cloudConnectionState = 'disconnected';
    updateOfflineBanner();
    refreshAllSyncStatusUi();
  }

  renderAll();
  evaluateAlertCenter({ allowSound: true, allowBrowserNotify: true });
  await migrateLegacyInvPhotosToIdb();
}

async function syncFromCloud(silent = false) {
  if (!isFirebaseSignedIn() || !window.RapibarbeFirebase) {
    cloudConnectionState = 'disconnected';
    refreshAllSyncStatusUi();
    if (!silent) {
      showToast('Conectá tu cuenta Google para sincronizar en tiempo real.');
      switchTab('nube');
    }
    return false;
  }

  const realOnline = await checkRealInternetConnection(REAL_NET_PROBE_TIMEOUT_MS, true);
  updateOfflineBanner();
  if (!realOnline) {
    refreshAllSyncStatusUi();
    if (!silent) {
      showToast('🟠 Sin internet real · Guardado local seguro');
    }
    return false;
  }

  if (!silent) setSyncStatus('Subiendo y sincronizando...', 'pending');
  const ok = await window.RapibarbeFirebase.forceSyncNow();
  if (ok && !silent) {
    showToast('🟢 En línea · Sincronizado ✓');
  }
  return ok;
}

async function redownloadAllFromCloud() {
  if (!isFirebaseSignedIn() || !window.RapibarbeFirebase || typeof window.RapibarbeFirebase.redownloadAllFromCloud !== 'function') {
    cloudConnectionState = 'disconnected';
    refreshAllSyncStatusUi();
    showToast('Conectá tu cuenta Google para re-descargar desde la nube.');
    switchTab('nube');
    return false;
  }

  const realOnline = await checkRealInternetConnection(REAL_NET_PROBE_TIMEOUT_MS, true);
  updateOfflineBanner();
  if (!realOnline) {
    refreshAllSyncStatusUi();
    showToast('🟠 Sin internet real · No se pudo descargar desde la nube');
    return false;
  }

  const btn = document.getElementById('fb-redownload-all-btn');
  const origHtml = btn ? btn.innerHTML : '☁️ Re-descargar todo desde la nube';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '⏳ Descargando todo...';
  }
  setSyncStatus('Descargando respaldo completo...', 'pending');

  try {
    const ok = await window.RapibarbeFirebase.redownloadAllFromCloud();
    if (ok) {
      showToast('🟢 En línea · Todas las colecciones sincronizadas ✓');
    } else {
      showToast('⚠️ No se pudo completar la re-descarga completa. Revisá tu conexión o cuota.');
    }
    return ok;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
}

async function firebaseSignInClick() {
  if (!window.RapibarbeFirebase) {
    showToast('Cargando servicio de Firebase, intentá nuevamente...');
    return;
  }
  try {
    await window.RapibarbeFirebase.signInWithGoogle();
  } catch (e) {}
}

async function firebaseSignOutClick() {
  if (!window.RapibarbeFirebase) return;
  openTrashConfirmModal({
    modalTitle: '🚪 ¿Desconectar cuenta de Google?',
    typeLabel: '☁️ Cuenta en la nube',
    itemTitle: 'Sincronización con Firebase',
    itemSub: 'Tus datos locales seguirán guardados en este dispositivo.',
    question: '¿Confirmás que querés cerrar la sesión de Google en este dispositivo?',
    extraWarning: 'Podés volver a conectarte en cualquier momento desde la pestaña Nube & IA.',
    retentionText: '',
    confirmBtnText: '🚪 Sí, desconectar',
    onConfirm: async () => {
      await window.RapibarbeFirebase.signOutGoogle();
      cloudConnectionState = 'disconnected';
      refreshAllSyncStatusUi();
      showToast('Cuenta Google desconectada');
    }
  });
}

async function importFromLegacyJsonBin() {
  const key = (document.getElementById('cloud-key')?.value || config.cloudKey || '').trim();
  const bin = (document.getElementById('cloud-bin')?.value || config.cloudBin || '').trim();
  if (!key || !bin) {
    return showToast('Ingresá tu X-Master-Key y Bin ID anterior para importar');
  }
  config.cloudKey = key;
  config.cloudBin = bin;
  saveConfigLocal();
  showToast('Descargando respaldo anterior desde JSONBin...');
  try {
    const res = await fetchWithTimeout(`https://api.jsonbin.io/v3/b/${bin}/latest`, {
      headers: { 'X-Master-Key': key },
      cache: 'no-store'
    }, CLOUD_FETCH_TIMEOUT_MS);
    if (!res.ok) {
      const errInfo = await readJsonBinErrorDetail(res);
      const uiErr = formatSyncErrorUi(errInfo);
      return showToast('❌ ' + (uiErr.detail || `Error HTTP ${errInfo.status}`));
    }
    const json = await res.json();
    if (!json || !json.record || !Array.isArray(json.record.clients)) {
      return showToast('❌ El Bin indicado no tiene el formato esperado');
    }
    db = json.record;
    ensureDbArrays();
    purgeExpiredTrashItemsCore(Date.now(), false);
    stripHeavyMediaFromDb(db);
    await hydrateMediaFromIdb();
    await pullMissingMediaFromCloud();
    await migrateLegacyInvPhotosToIdb();
    stampLocalRevision();
    saveLocalDbSnapshot();
    setPendingCloudSyncFlag(true);
    renderAll();
    if (isFirebaseSignedIn()) {
      await pushToCloud(false);
      showToast('✅ Respaldo JSONBin importado y subido a Firebase');
    } else {
      showToast('✅ Respaldo JSONBin importado. Conectá Google para subirlo a Firebase.');
    }
  } catch (err) {
    showToast('❌ Error conectando con JSONBin: ' + (err.message || 'Red'));
  }
}

/* Puentes globales para firebase-sync.js */
window.getRapibarbeDbSnapshot = () => db;
window.hasPendingFirebaseOrMediaSync = () => hasPendingMainOrMediaSync();
window.autoEnqueueUnsyncedLocalMedia = autoEnqueueUnsyncedLocalMedia;
window.buildCloudMediaItemPayload = buildCloudMediaItemPayload;
window.getDirtyMediaEntriesForFirebase = () => Array.from(dirtyMediaMap.entries());
window.markMediaKeySyncedInFirebase = (mediaKey, rev, isDelete, removeOnly) => {
  if (removeOnly) {
    dirtyMediaMap.delete(mediaKey);
    saveDirtyMediaState();
    return;
  }
  ensureDbMeta(db);
  if (isDelete) {
    db._media.items[mediaKey] = { r: rev, d: 1 };
  } else {
    db._media.items[mediaKey] = { r: rev };
  }
  syncedMediaRevs[mediaKey] = rev;
  dirtyMediaMap.delete(mediaKey);
  saveDirtyMediaState();
  saveSyncedMediaRevs();
};
window.onFirebasePushStart = () => {
  isSyncingNow = true;
  syncLockStartedAt = Date.now();
  syncPhase = 'push';
  cloudSyncPaused = false;
  cloudConnectionState = 'syncing';
  refreshAllSyncStatusUi();
};
window.onFirebaseSyncComplete = (rev) => {
  isSyncingNow = false;
  syncLockStartedAt = 0;
  syncPhase = '';
  cloudSyncPaused = false;
  isRealOnlineState = true;
  const confirmedRev = Number(rev) || Number(db?._sync?.rev) || 0;
  if (confirmedRev > 0) setLastConfirmedCloudRev(confirmedRev);

  clearStaleLocalDirtyFlag(confirmedRev);

  if (hasRealUnsyncedMediaForFirebase() || hasPendingDeletesLocal()) {
    cloudConnectionState = 'pending';
    refreshAllSyncStatusUi();
  } else {
    markSyncSuccess('En línea · Sincronizado');
  }
};
window.onFirebasePushError = (err) => {
  isSyncingNow = false;
  syncLockStartedAt = 0;
  syncPhase = '';
  setPendingCloudSyncFlag(true);
  if (!cloudSyncPaused) {
    cloudConnectionState = isRealOnlineState ? 'pending' : 'offline';
    if (!lastSyncErrorMsg) lastSyncErrorMsg = 'Reintentando';
  }
  refreshAllSyncStatusUi();
};
window.onFirebasePushPaused = (info) => {
  isSyncingNow = false;
  syncLockStartedAt = 0;
  syncPhase = '';
  cloudSyncPaused = true;
  if (info) {
    lastSyncErrorKind = info.kind || lastSyncErrorKind || 'permission';
    lastSyncErrorMsg = info.code || (info.kind === 'quota' ? 'Límite diario' : 'Error de sincronización');
    if (info.message) lastSyncErrorDetail = info.message;
  }
  setPendingCloudSyncFlag(true);
  cloudConnectionState = 'error';
  refreshAllSyncStatusUi();
};
window.onFirebaseRuntimeError = (info) => {
  if (!info) return;
  lastSyncErrorKind = info.kind || 'network';
  if (lastSyncErrorKind === 'offline') {
    isRealOnlineState = false;
    lastSyncErrorMsg = 'Sin internet real';
    lastSyncErrorDetail = info.message || 'Sin internet real · Guardado local seguro';
    updateOfflineBanner();
    refreshAllSyncStatusUi();
    return;
  }
  const kindLabelMap = {
    quota: 'Límite diario',
    permission: info.code || 'permission-denied',
    schema: info.code || 'invalid-argument',
    auth: info.code || 'Error de cuenta',
    network: 'Sin internet real'
  };
  lastSyncErrorMsg = kindLabelMap[lastSyncErrorKind] || info.code || 'Error de sincronización';
  lastSyncErrorDetail = info.message || '';
  if (info.upgradeLink) {
    lastSyncErrorDetail += ` (${info.upgradeLink})`;
  }
  const isPermanent = ['auth', 'permission', 'quota', 'schema'].includes(lastSyncErrorKind);
  cloudConnectionState = isPermanent ? 'error' : (hasPendingMainOrMediaSync() ? 'pending' : 'error');
  refreshAllSyncStatusUi();
};
window.onFirebaseSyncStateChange = (status) => {
  if (status && typeof status.realOnline === 'boolean') {
    isRealOnlineState = status.realOnline;
  }
  const hasBlockingError = cloudSyncPaused || (
    cloudConnectionState === 'error' &&
    ['auth', 'permission', 'quota', 'schema'].includes(lastSyncErrorKind)
  );
  if (status && status.signedIn) {
    if (!status.isPushing && !hasBlockingError) {
      cloudConnectionState = hasPendingMainOrMediaSync() ? 'pending' : 'connected';
    }
  } else if (!hasBlockingError) {
    cloudConnectionState = 'disconnected';
  }
  updateOfflineBanner();
  refreshAllSyncStatusUi();
};
window.applyRemoteDbFromFirebase = async (remoteRecord) => {
  if (!remoteRecord || typeof remoteRecord !== 'object') return;
  db = remoteRecord;
  ensureDbArrays();
  hydrateInvAliasesIntoDb(db);
  const dedup = deduplicateInventoryItems({ silent: true });
  const purgedRemote = purgeExpiredTrashItemsCore(Date.now(), false);
  stripHeavyMediaFromDb(db);
  await hydrateMediaFromIdb();
  await pullMissingMediaFromCloud();
  await migrateLegacyInvPhotosToIdb();
  rebuildMemoryIndexes(db);
  saveLocalDbSnapshot();
  await flushIdbMainSave();
  const remoteRev = Number(db._sync?.rev) || 0;

  if (!hasPendingDeletesLocal()) {
    clearStaleLocalDirtyFlag(remoteRev);
  }

  renderAll();
  evaluateAlertCenter({ allowSound: true, allowBrowserNotify: true });
  if ((purgedRemote > 0 || dedup.mergedCount > 0) && isFirebaseSignedIn() && window.RapibarbeFirebase) {
    window.RapibarbeFirebase.schedulePush(250);
  }
  if (hasPendingMainOrMediaSync()) {
    refreshAllSyncStatusUi();
  } else {
    markSyncSuccess('En línea · Sincronizado');
  }
};

async function saveCloudConfig(e) {
  e.preventDefault();
  if (document.getElementById('cloud-key')) {
    config.cloudKey = document.getElementById('cloud-key').value.trim();
  }
  if (document.getElementById('cloud-bin')) {
    config.cloudBin = document.getElementById('cloud-bin').value.trim();
  }
  config.geminiKey = document.getElementById('gemini-key').value.trim();
  cachedGeminiModel = '';
  cachedGeminiModelList = null;
  cachedGeminiModelListKey = '';
  saveConfigLocal();
  showToast('✅ Gemini API Key guardada');
}

function copyMagicAccessLink() {
  const payload = {
    cloudKey: (document.getElementById('cloud-key')?.value || config.cloudKey || '').trim(),
    cloudBin: (document.getElementById('cloud-bin')?.value || config.cloudBin || '').trim(),
    geminiKey: (document.getElementById('gemini-key')?.value || config.geminiKey || '').trim(),
    pin: config.pin
  };

  if (!payload.geminiKey && !payload.cloudKey) {
    return showToast('Ingresá primero tu Gemini API Key para compartirla.');
  }

  const encoded = btoa(encodeURIComponent(JSON.stringify(payload)));
  const baseUrl = window.location.href.split('#')[0].split('?')[0];
  const magicUrl = `${baseUrl}#setup=${encoded}`;

  const fallbackCopyMagic = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = magicUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      if (copied) {
        showToast('📲 Link de Gemini/PIN copiado al portapapeles.');
      } else {
        showToast('No se pudo copiar automáticamente el link.');
      }
    } catch (e) {
      showToast('No se pudo copiar automáticamente el link.');
    }
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(magicUrl)
      .then(() => showToast('📲 Link de Gemini/PIN copiado al portapapeles.'))
      .catch(fallbackCopyMagic);
  } else {
    fallbackCopyMagic();
  }
}

function applyMagicLinkFromUrl() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#setup=')) return;

  try {
    const encoded = hash.replace('#setup=', '');
    const decoded = JSON.parse(decodeURIComponent(atob(encoded)));
    if (decoded.cloudKey) config.cloudKey = String(decoded.cloudKey).trim();
    if (decoded.cloudBin) config.cloudBin = String(decoded.cloudBin).trim();
    if (decoded.geminiKey) config.geminiKey = String(decoded.geminiKey).trim();
    if (decoded.pin) config.pin = String(decoded.pin).trim();

    saveConfigLocal();
    loadConfig();
    history.replaceState(null, '', window.location.pathname + window.location.search);
    setTimeout(() => showToast('☁️ ¡IA y PIN configurados automáticamente!'), 400);
  } catch (e) {
    console.error('Error leyendo link de configuración:', e);
  }
}

function setSyncStatus(text, stateOrIsCloud, showRetryBtn = false) {
  const el = document.getElementById('sync-status');
  if (!el) return;
  let dotClass = 'dot-local';
  if (stateOrIsCloud === true || stateOrIsCloud === 'cloud') {
    dotClass = 'dot-cloud';
  } else if (stateOrIsCloud === 'offline') {
    dotClass = 'dot-offline';
  } else if (stateOrIsCloud === 'pending' || stateOrIsCloud === 'syncing') {
    dotClass = 'dot-pending';
  } else if (stateOrIsCloud === 'error') {
    dotClass = 'dot-error';
  }
  const safeText = escapeAttr(String(text || ''));
  const retryMarkup = showRetryBtn
    ? ' <button type="button" class="sync-inline-retry-btn" onclick="retryFirebaseSyncNow()">Reintentar ahora</button>'
    : '';
  el.innerHTML = `<span class="dot ${dotClass}"></span> <span>${safeText}</span>${retryMarkup}`;
}

function unlockApp(e) {
  e.preventDefault();
  if (document.getElementById('pin-input').value.trim() === config.pin) {
    sessionStorage.setItem('rapibarbe_unlocked', '1');
    showApp();
  } else {
    document.getElementById('login-error').style.display = 'block';
  }
}

function showApp() {
  document.getElementById('lock-screen').style.display = 'none';
  document.getElementById('app-shell').style.display = 'block';
  const dock = document.getElementById('mobile-dock');
  if (dock && window.innerWidth <= 960) dock.style.display = 'flex';
  renderAll();
  refreshAllSyncStatusUi();
  evaluateAlertCenter({ allowSound: false, allowBrowserNotify: false });
  hydrateMediaFromIdb().then(async () => {
    await migrateLegacyInvPhotosToIdb();
    if (isFirebaseSignedIn() && hasPendingMainOrMediaSync()) {
      await handleConnectivityResume('unlock');
    }
  });
}

function lockApp() {
  sessionStorage.removeItem('rapibarbe_unlocked');
  document.getElementById('pin-input').value = '';
  document.getElementById('lock-screen').style.display = 'flex';
  document.getElementById('app-shell').style.display = 'none';
  const dock = document.getElementById('mobile-dock');
  if (dock) dock.style.display = 'none';
}

function updatePin(e) {
  e.preventDefault();
  const newPin = document.getElementById('new-pin').value.trim();
  if (newPin.length < 4) return showToast('Mínimo 4 dígitos');
  config.pin = newPin;
  saveConfigLocal();
  document.getElementById('new-pin').value = '';
  showToast('PIN actualizado');
}

function triggerQuickAction(tipoOperacion) {
  switchTab('movimientos');
  const selectTipo = document.getElementById('mov-tipo');
  selectTipo.value = normalizeOpType(tipoOperacion);
  toggleProductPicker();
  document.getElementById('mov-cliente-search').focus();
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-pill, .dock-btn').forEach(b => b.classList.remove('active'));

  const targetTab = document.getElementById('tab-' + tabId);
  if (targetTab) targetTab.classList.add('active');

  document.querySelectorAll(`[data-tab="${tabId}"]`).forEach(btn => btn.classList.add('active'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function computeClientBalanceWithBase(client, customDeudaBase = null) {
  let saldo = Math.max(0, Number(customDeudaBase !== null ? customDeudaBase : client.deudaBase) || 0);
  const b1 = (client.barberia || '').trim().toUpperCase();
  const b2 = (client.barbero || '').trim().toUpperCase();
  const clientKey = `${b1}||${b2}`;

  let clientMovs = movsByClientKey.size > 0
    ? (movsByClientKey.get(clientKey) || [])
    : (db.movs || [])
        .map((m, idx) => ({ m, idx }))
        .filter(({ m }) =>
          (m.barberia || '').trim().toUpperCase() === b1 &&
          (m.barbero || '').trim().toUpperCase() === b2
        );

  if (clientMovs.length > 1) {
    clientMovs = [...clientMovs].sort((a, b) => {
      const cmp = (a.m.fecha || '').localeCompare(b.m.fecha || '');
      return cmp !== 0 ? cmp : a.idx - b.idx;
    });
  }

  clientMovs.forEach(({ m }) => {
    const normTipo = normalizeOpType(m.tipo);
    const monto = Number(m.monto) || 0;
    if (normTipo === 'VENTA A CREDITO') saldo += monto;
    if (normTipo === 'ABONO / PAGO') saldo = Math.max(0, saldo - monto);
  });

  return Math.max(0, saldo);
}

function getClientMovementsNet(client) {
  return Math.max(0, computeClientBalanceWithBase(client, 0));
}

function computeClientBalanceExcludingMov(client, excludeMovId = null) {
  if (!client) return 0;
  let saldo = Math.max(0, Number(client.deudaBase) || 0);
  const b1 = (client.barberia || '').trim().toUpperCase();
  const b2 = (client.barbero || '').trim().toUpperCase();
  const clientKey = `${b1}||${b2}`;

  const rawList = movsByClientKey.size > 0
    ? (movsByClientKey.get(clientKey) || [])
    : (db.movs || [])
        .map((m, idx) => ({ m, idx }))
        .filter(({ m }) =>
          (m.barberia || '').trim().toUpperCase() === b1 &&
          (m.barbero || '').trim().toUpperCase() === b2
        );

  const clientMovs = rawList
    .filter(({ m }) => !excludeMovId || m.id !== excludeMovId)
    .sort((a, b) => {
      const cmp = (a.m.fecha || '').localeCompare(b.m.fecha || '');
      return cmp !== 0 ? cmp : a.idx - b.idx;
    });

  clientMovs.forEach(({ m }) => {
    const normTipo = normalizeOpType(m.tipo);
    const monto = Number(m.monto) || 0;
    if (normTipo === 'VENTA A CREDITO') saldo += monto;
    if (normTipo === 'ABONO / PAGO') saldo = Math.max(0, saldo - monto);
  });

  return Math.max(0, saldo);
}

function checkCreditLimitForOperation({ client = null, rawCliente = '', tipo = '', montoVenta = 0, excludeMovId = null, extraDeuda = 0 }) {
  const normTipo = normalizeOpType(tipo);
  if (normTipo !== 'VENTA A CREDITO') {
    return { blocked: false };
  }

  let matched = client;
  if (!matched && rawCliente && !isAnonymousClientName(rawCliente)) {
    matched = findClientByComposite(rawCliente);
  }

  const tier = getClientTierMeta(matched ? matched.categoria : 'COBRE');
  const deudaBaseCalc = matched
    ? (excludeMovId ? computeClientBalanceExcludingMov(matched, excludeMovId) : getClientBalance(matched))
    : 0;
  const deudaActual = Math.max(0, deudaBaseCalc + (Number(extraDeuda) || 0));
  const monto = Math.max(0, Number(montoVenta) || 0);
  const nuevoTotal = deudaActual + monto;
  const exceso = Math.max(0, nuevoTotal - tier.limit);
  const clientLabel = matched
    ? `${matched.barberia} | ${matched.barbero}`
    : (String(rawCliente || '').trim().toUpperCase() || 'CLIENTE');

  if (nuevoTotal > tier.limit) {
    const message = `⛔ VENTA A CRÉDITO BLOQUEADA para ${clientLabel} (Nivel ${tier.label}). Deuda actual: ${fmtMoney(deudaActual)} · Tope del nivel: ${fmtMoney(tier.limit)} · Nuevo total: ${fmtMoney(nuevoTotal)} (se excede por ${fmtMoney(exceso)}). Solo puede comprar en modalidad "VENTA CONTADO" o abonar primero.`;
    return {
      blocked: true,
      clientId: matched ? matched.id : '',
      clientLabel,
      tier,
      deudaActual,
      tope: tier.limit,
      monto,
      nuevoTotal,
      exceso,
      message
    };
  }

  return {
    blocked: false,
    clientId: matched ? matched.id : '',
    clientLabel,
    tier,
    deudaActual,
    tope: tier.limit,
    monto,
    nuevoTotal,
    exceso: 0
  };
}

let lastBlockedCreditCheck = null;

function previewBlockedClientTierChange(tierKey) {
  const previewEl = document.getElementById('credit-block-tier-preview');
  const upgradeBtn = document.getElementById('credit-block-upgrade-btn');
  if (!previewEl || !lastBlockedCreditCheck) return;
  const meta = getClientTierMeta(tierKey);
  const nuevoTotal = Math.max(0, Number(lastBlockedCreditCheck.nuevoTotal) || 0);
  const currentKey = normalizeClientTier(lastBlockedCreditCheck.tier?.key || 'COBRE');
  const willFit = nuevoTotal <= meta.limit;
  const diff = Math.abs(nuevoTotal - meta.limit);

  if (willFit) {
    previewEl.className = 'credit-block-tier-preview is-ok';
    previewEl.textContent = `✅ Con Nivel ${meta.label} (${fmtMoney(meta.limit)}) ya alcanza para guardar (quedan ${fmtMoney(diff)} disponibles).`;
    if (upgradeBtn) upgradeBtn.textContent = '⬆️ Actualizar nivel y reintentar';
  } else {
    previewEl.className = 'credit-block-tier-preview is-warn';
    previewEl.textContent = `⚠️ Con Nivel ${meta.label} (${fmtMoney(meta.limit)}) todavía se excede por ${fmtMoney(diff)}.`;
    if (upgradeBtn) upgradeBtn.textContent = currentKey === meta.key ? 'Seleccioná un nivel mayor' : '⬆️ Actualizar nivel';
  }
}

async function updateBlockedClientTierAndRetry() {
  if (!lastBlockedCreditCheck) return;
  const sel = document.getElementById('credit-block-tier-select');
  const upgradeBtn = document.getElementById('credit-block-upgrade-btn');
  const nextTierKey = normalizeClientTier(sel?.value || 'COBRE');
  const nextTierMeta = getClientTierMeta(nextTierKey);

  let client = null;
  if (lastBlockedCreditCheck.clientId) {
    client = (db.clients || []).find(c => c.id === lastBlockedCreditCheck.clientId) || null;
  }
  if (!client && lastBlockedCreditCheck.clientLabel) {
    client = findClientByComposite(lastBlockedCreditCheck.clientLabel);
  }
  if (!client) {
    showToast('No se encontró el cliente en la base local para actualizar su nivel');
    return;
  }

  if (upgradeBtn) {
    upgradeBtn.disabled = true;
    upgradeBtn.textContent = '⏳ Actualizando...';
  }

  try {
    client.categoria = nextTierKey;
    client.updatedAt = Date.now();
    rebuildMemoryIndexes(db);
    await persistData();
    if (typeof renderClients === 'function') renderClients();
    if (typeof updateMovClientBalanceNotice === 'function') updateMovClientBalanceNotice();

    const nuevoTotal = Math.max(0, Number(lastBlockedCreditCheck.nuevoTotal) || 0);
    const updatedCheck = {
      ...lastBlockedCreditCheck,
      clientId: client.id,
      tier: nextTierMeta,
      tope: nextTierMeta.limit,
      exceso: Math.max(0, nuevoTotal - nextTierMeta.limit),
      blocked: nuevoTotal > nextTierMeta.limit
    };
    lastBlockedCreditCheck = updatedCheck;

    if (nuevoTotal <= nextTierMeta.limit) {
      const ctx = lastBlockedCreditContext;
      closeModal('credit-block-modal');
      showToast(`✅ Nivel de ${client.barberia} actualizado a ${nextTierMeta.label} (${fmtMoney(nextTierMeta.limit)})`);

      if (ctx === 'batch') {
        await saveAllBatchOperations();
      } else if (ctx === 'quick-preview') {
        await confirmQuickSinglePreview();
      } else if (ctx === 'mov-form') {
        hideMovClientAlert();
        const movForm = document.getElementById('mov-form');
        if (movForm && typeof movForm.requestSubmit === 'function') {
          movForm.requestSubmit();
        } else {
          showToast('✅ Ya alcanza el tope. Tocá "Guardar Operación" para confirmar.');
        }
      } else if (ctx === 'edit-op') {
        const editForm = document.getElementById('edit-op-form');
        if (editForm && typeof editForm.requestSubmit === 'function') {
          editForm.requestSubmit();
        } else {
          showToast('✅ Ya alcanza el tope. Guardá los cambios nuevamente.');
        }
      } else if (ctx === 'client-modal') {
        const catEl = document.getElementById('cli-categoria');
        if (catEl) catEl.value = nextTierKey;
        showToast('✅ Nivel actualizado. Ya podés guardar la ficha del cliente.');
      } else if (ctx === 'deuda-base' || ctx === 'client-inline-debt') {
        showToast('✅ Nivel actualizado. Reintentá guardar el saldo.');
      }
    } else {
      showCreditLimitBlockModal(updatedCheck, lastBlockedCreditContext);
      showToast(`Nivel actualizado a ${nextTierMeta.label}, pero aún se excede por ${fmtMoney(updatedCheck.exceso)}`);
    }
  } finally {
    if (upgradeBtn) {
      upgradeBtn.disabled = false;
      previewBlockedClientTierChange(nextTierKey);
    }
  }
}

function showCreditLimitBlockModal(check, sourceContext = '') {
  lastBlockedCreditContext = sourceContext || '';
  lastBlockedCreditCheck = { ...check };
  const body = document.getElementById('credit-block-body');
  const modal = document.getElementById('credit-block-modal');
  const switchBtn = document.getElementById('credit-block-switch-contado-btn');
  const tierEditor = document.getElementById('credit-block-tier-editor');
  const tierSelect = document.getElementById('credit-block-tier-select');

  if (switchBtn) {
    switchBtn.style.display = (sourceContext === 'mov-form' || sourceContext === 'quick-preview' || sourceContext === 'edit-op')
      ? 'inline-flex'
      : 'none';
  }

  let matchedClient = null;
  if (check.clientId) {
    matchedClient = (db.clients || []).find(c => c.id === check.clientId) || null;
  }
  if (!matchedClient && check.clientLabel && !isAnonymousClientName(check.clientLabel)) {
    matchedClient = findClientByComposite(check.clientLabel);
    if (matchedClient) lastBlockedCreditCheck.clientId = matchedClient.id;
  }

  if (tierEditor) {
    if (matchedClient) {
      tierEditor.style.display = 'flex';
      if (tierSelect) {
        tierSelect.value = normalizeClientTier(matchedClient.categoria || check.tier?.key || 'COBRE');
      }
      previewBlockedClientTierChange(tierSelect ? tierSelect.value : (check.tier?.key || 'COBRE'));
    } else {
      tierEditor.style.display = 'none';
    }
  }

  if (body) {
    body.innerHTML = `
      <div class="credit-block-client-row">
        <span class="font-bold">${escapeAttr(check.clientLabel)}</span>
        <span class="tag-tier tier-${escapeAttr(check.tier.key)}">${escapeAttr(check.tier.emoji)} Nivel ${escapeAttr(check.tier.label)}</span>
      </div>
      <div class="credit-block-metrics">
        <div class="credit-block-metric">
          <span>Deuda actual</span>
          <strong class="text-amber">${fmtMoney(check.deudaActual)}</strong>
        </div>
        <div class="credit-block-metric">
          <span>Tope máximo Nivel ${escapeAttr(check.tier.label)}</span>
          <strong>${fmtMoney(check.tope)}</strong>
        </div>
        <div class="credit-block-metric">
          <span>Nueva venta a crédito</span>
          <strong>+${fmtMoney(check.monto)}</strong>
        </div>
        <div class="credit-block-metric is-excess">
          <span>Exceso sobre el tope</span>
          <strong class="text-red">${fmtMoney(check.exceso)}</strong>
        </div>
      </div>
      <div class="credit-block-guidance">
        No se puede guardar esta operación como <strong>VENTA A CRÉDITO</strong> porque superaría su límite de crédito (${fmtMoney(check.nuevoTotal)} / ${fmtMoney(check.tope)}).
        <br />Podés subir el nivel de crédito aquí mismo, cambiar a <strong>VENTA CONTADO</strong> o registrar un <strong>ABONO / PAGO</strong> primero.
      </div>
    `;
  }

  if (modal) modal.style.display = 'flex';
  showToast(`⛔ Crédito bloqueado: excede el tope por ${fmtMoney(check.exceso)}`);
}

function switchBlockedSaleToContado() {
  const ctx = lastBlockedCreditContext;
  closeModal('credit-block-modal');
  if (ctx === 'mov-form') {
    const tipoEl = document.getElementById('mov-tipo');
    if (tipoEl) {
      tipoEl.value = 'VENTA CONTADO';
      toggleProductPicker();
      hideMovClientAlert();
      updateMovClientBalanceNotice();
    }
    showToast('✅ Modalidad cambiada a VENTA CONTADO');
  } else if (ctx === 'quick-preview') {
    const qTipoEl = document.getElementById('quick-preview-tipo');
    if (qTipoEl) qTipoEl.value = 'VENTA CONTADO';
    updateQuickSingleField('tipo', 'VENTA CONTADO');
    showToast('✅ Modalidad cambiada a VENTA CONTADO');
  } else if (ctx === 'edit-op') {
    const eTipoEl = document.getElementById('edit-op-tipo');
    if (eTipoEl) {
      eTipoEl.value = 'VENTA CONTADO';
      toggleEditOpOrderStatus();
    }
    showToast('✅ Modalidad cambiada a VENTA CONTADO');
  }
}

function getClientBalance(client) {
  return computeClientBalanceWithBase(client, null);
}

function renderAll() {
  ensureDbArrays();
  renderKPIs();
  renderDashboard();
  renderAgenda();
  renderMovements();
  renderOrders();
  renderClients();
  renderInventory();
  renderInvoices();
  populateDatalists();
  if (typeof updateTrashBadges === 'function') updateTrashBadges();
  if (typeof updateAlertsTopbarBadge === 'function') updateAlertsTopbarBadge();
  const trashModal = document.getElementById('trash-modal');
  if (trashModal && trashModal.style.display === 'flex' && typeof renderTrashModal === 'function') {
    renderTrashModal();
  }
  const alertsModal = document.getElementById('alerts-center-modal');
  if (alertsModal && alertsModal.style.display === 'flex' && typeof renderAlertsCenterModal === 'function') {
    renderAlertsCenterModal();
  }
}

function updateRedBadge(id, count) {
  const el = document.getElementById(id);
  if (!el) return;
  if (count > 0) {
    el.textContent = count > 99 ? '99+' : String(count);
    el.style.display = 'inline-flex';
  } else {
    el.style.display = 'none';
  }
}

function getOverdueCollectionsCount() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  const sevenDaysAgo = d.toISOString().split('T')[0];

  return (db.clients || []).filter(c => {
    const saldo = getClientBalance(c);
    if (saldo <= 0) return false;
    const b1 = (c.barberia || '').trim().toUpperCase();
    const b2 = (c.barbero || '').trim().toUpperCase();
    const clientMovs = movsByClientKey.size > 0
      ? (movsByClientKey.get(`${b1}||${b2}`) || []).map(x => x.m)
      : (db.movs || []).filter(m =>
          (m.barberia || '').trim().toUpperCase() === b1 && (m.barbero || '').trim().toUpperCase() === b2
        );
    if (!clientMovs.length) return true;
    const latestDate = clientMovs.reduce((max, m) => (m.fecha > max ? m.fecha : max), '');
    return latestDate < sevenDaysAgo;
  }).length;
}

function renderKPIs() {
  let totalDeuda = 0, deudoresCount = 0, totalCobrado = 0, ventasContado = 0, ventasCredito = 0;

  db.clients.forEach(c => {
    const saldo = getClientBalance(c);
    if (saldo > 0) { totalDeuda += saldo; deudoresCount++; }
  });

  db.movs.forEach(m => {
    const monto = Number(m.monto) || 0;
    const normTipo = normalizeOpType(m.tipo);
    if (normTipo === 'ABONO / PAGO') totalCobrado += monto;
    if (normTipo === 'VENTA CONTADO') ventasContado += monto;
    if (normTipo === 'VENTA A CREDITO') ventasCredito += monto;
  });

  const pendingOrdersCount = (db.orders || []).filter(o => (o.estado || 'PENDIENTE') !== 'ENTREGADO').length;
  const pendingTasksCount = (db.tasks || []).filter(t => !t.done).length;

  document.getElementById('kpi-deuda').textContent = fmtMoney(totalDeuda);
  document.getElementById('kpi-deudores-count').textContent = `${deudoresCount} ${deudoresCount === 1 ? 'activo' : 'activos'}`;
  document.getElementById('kpi-cobrado').textContent = fmtMoney(totalCobrado);
  document.getElementById('kpi-ventas').textContent = fmtMoney(ventasContado + ventasCredito);
  document.getElementById('kpi-ventas-split').textContent = `Contado: ${fmtMoney(ventasContado)} · Crédito: ${fmtMoney(ventasCredito)}`;
  document.getElementById('kpi-stock-bajo').textContent = db.inv.filter(i => !isInvCombo(i) && getEffectiveInvStock(i) <= 3).length;

  updateRedBadge('badge-agenda', pendingTasksCount);
  updateRedBadge('dock-badge-agenda', pendingTasksCount);

  updateRedBadge('badge-pedidos', pendingOrdersCount);
  updateRedBadge('dock-badge-pedidos', pendingOrdersCount);
}

function setRouteFilter(route, btn) {
  activeRouteFilter = route;
  document.querySelectorAll('#route-filters .chip').forEach(c => c.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderDashboard();
}

function resetDashboardFilters() {
  const searchEl = document.getElementById('dash-search');
  if (searchEl) searchEl.value = '';
  activeRouteFilter = 'TODOS';
  const chips = document.querySelectorAll('#route-filters .chip');
  chips.forEach((c, idx) => c.classList.toggle('active', idx === 0));
  renderDashboard();
}

function buildWhatsAppLinkForClient(clientObj, customMode = 'PAGO') {
  if (!clientObj) return '';
  const cleanPhone = (clientObj.telefono || '').replace(/\D/g, '');
  const waPhone = cleanPhone.startsWith('54') ? cleanPhone : (cleanPhone ? '549' + cleanPhone : '');
  if (!waPhone) return '';

  const saldo = getClientBalance(clientObj);
  let text;

  if (customMode === 'GRABAR POLO') {
    text = `Hola ${clientObj.barbero}! Cómo va? Te escribo de Rapibarbe. Cuando pasemos por ${clientObj.zona || 'tu barbería'} te llevamos el polo de Rapibarbe para grabar un video rápido en el local, te copa?`;
  } else if (customMode === 'AVISO RUTA') {
    text = `Hola ${clientObj.barbero}! Cómo andás? Te aviso que mañana andamos haciendo recorrido por ${clientObj.zona || 'tu zona'}. Avisame si necesitás reponer algún insumo de Rapibarbe!`;
  } else {
    const saldoStr = saldo > 0 ? ` de ${fmtMoney(saldo)}` : '';
    text = `Hola ${clientObj.barbero}! Cómo va? Te escribo de Rapibarbe para recordarte el saldo pendiente${saldoStr}. Avisame cómo venís o cuando pase por ${clientObj.zona || 'tu local'}!`;
  }

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

function buildDirectWhatsAppUrl(rawPhone) {
  const rawStr = String(rawPhone || '').trim();
  if (!rawStr) return '';
  const hasExplicitPlus = rawStr.startsWith('+');
  let digits = normalizePhoneDigits(rawStr);
  if (!digits || digits.length < 6) return '';
  if (digits.startsWith('00') && digits.length > 8) {
    digits = digits.slice(2);
  }
  let waPhone;
  if (digits.startsWith('54')) {
    waPhone = digits;
  } else if (hasExplicitPlus) {
    waPhone = digits;
  } else {
    if (digits.startsWith('0')) {
      digits = digits.replace(/^0+/, '');
    }
    if (!digits || digits.length < 6) return '';
    waPhone = '549' + digits;
  }
  return `https://wa.me/${waPhone}`;
}

function renderDashboard() {
  const q = (document.getElementById('dash-search').value || '').toLowerCase();
  const tbody = document.getElementById('dash-debtors-body');

  const debtors = db.clients
    .map(c => ({ ...c, saldoActual: getClientBalance(c) }))
    .filter(c => c.saldoActual > 0)
    .filter(c => activeRouteFilter === 'TODOS' || (c.ruta || '').toUpperCase().includes(activeRouteFilter))
    .filter(c =>
      (c.barberia || '').toLowerCase().includes(q) ||
      (c.barbero || '').toLowerCase().includes(q) ||
      (c.zona || '').toLowerCase().includes(q)
    )
    .sort((a, b) => b.saldoActual - a.saldoActual);

  tbody.innerHTML = debtors.length ? debtors.map(c => {
    const waUrl = buildWhatsAppLinkForClient(c, 'PAGO');
    const waBtn = waUrl ? `<a href="${waUrl}" target="_blank" class="btn-sm btn-wa">WhatsApp</a>` : '';

    return `
      <tr>
        <td><div class="font-bold">${escapeAttr(c.barberia)}</div><div class="muted">${escapeAttr(c.barbero)}</div></td>
        <td><div>${escapeAttr(c.zona || '-')}</div><div class="muted" style="font-size:11px;">${escapeAttr(c.ruta || 'A DEFINIR')}</div></td>
        <td class="text-right font-bold text-amber">${fmtMoney(c.saldoActual)}</td>
        <td class="text-right dash-actions-cell">
          ${waBtn}
          <button class="btn-sm btn-pay" onclick="quickPayment('${c.barberia.replace(/'/g, "\\'")}', '${c.barbero.replace(/'/g, "\\'")}', ${c.saldoActual})">+ Cobrar</button>
        </td>
      </tr>
    `;
  }).join('') : `<tr><td colspan="4" class="text-center muted" style="padding:24px;">No hay deudas pendientes en este filtro.</td></tr>`;

  const today = todayISO();
  const pendingTasks = (db.tasks || [])
    .filter(t => !t.done)
    .sort((a, b) => (parseCreatedAtMs(b.updatedAt || b.createdAt) - parseCreatedAtMs(a.updatedAt || a.createdAt)))
    .slice(0, 4);
  const dashTasksEl = document.getElementById('dash-today-tasks');
  if (dashTasksEl) {
    dashTasksEl.innerHTML = pendingTasks.length ? pendingTasks.map(t => {
      const imgCount = getTaskImageCount(t);
      const thumbBadge = imgCount ? ` · 📷 ${imgCount}` : '';
      const catMeta = TASK_CATEGORIES[normalizeTaskCategory(t.categoria, t.tipo)] || TASK_CATEGORIES.GENERAL;
      return `
        <div class="activity-item">
          <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">
            <button class="task-check-btn ${t.done ? 'checked' : ''}" onclick="toggleTaskDone('${t.id}')" title="Completar">${t.done ? '✔' : ''}</button>
            <div style="min-width:0;">
              <div class="font-bold" style="font-size:12.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeAttr(t.titulo)}</div>
              <div class="muted" style="font-size:11px;">${t.fecha && t.fecha < today ? '⚠️ ' : ''}${escapeAttr(catMeta.label)} · ${escapeAttr(formatDateDMY(t.fecha || ''))}${thumbBadge}</div>
            </div>
          </div>
        </div>
      `;
    }).join('') : '<p class="muted">Sin tareas pendientes.</p>';
  }

  const routeTotals = {};
  db.clients.forEach(c => {
    const s = getClientBalance(c);
    if (s > 0) {
      const r = c.ruta || 'A DEFINIR';
      routeTotals[r] = (routeTotals[r] || 0) + s;
    }
  });
  const maxRoute = Math.max(...Object.values(routeTotals), 1);
  document.getElementById('route-bars').innerHTML = Object.entries(routeTotals)
    .sort((a, b) => b[1] - a[1])
    .map(([ruta, total]) => `
      <div class="bar-row">
        <div class="bar-labels"><span>${escapeAttr(ruta)}</span><span class="font-bold">${fmtMoney(total)}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round((total / maxRoute) * 100)}%"></div></div>
      </div>
    `).join('') || '<p class="muted">Sin deudas activas</p>';

  const unifiedRecent = getUnifiedOperationsList().slice(0, 6);
  document.getElementById('recent-movs-list').innerHTML = unifiedRecent.map(item => {
    const normTipo = normalizeOpType(item.tipo);
    const isPay = normTipo === 'ABONO / PAGO';
    const isInvoicePay = normTipo === 'PAGO FACTURA';
    const isOrder = item.isOrder;
    const valColor = isPay ? 'text-green' : ((isOrder || isInvoicePay) ? 'text-amber' : 'text-main');
    const prefix = isOrder ? '📦 ' : (isInvoicePay ? '🧾 ' : (isPay ? '+' : ''));
    return `
      <div class="activity-item">
        <div style="min-width:0; flex:1;">
          <div class="font-bold" style="font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeAttr(item.barberia)}${item.barbero ? ' — ' + escapeAttr(item.barbero) : ''}</div>
          <div class="muted" style="font-size:11.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeAttr(formatOpDateTime(item.fecha, item.createdAt))} · ${escapeAttr(item.detalle || getOpTypeLabel(item.tipo))}</div>
        </div>
        <div class="font-bold ${valColor}" style="flex-shrink:0;">${prefix}${fmtMoney(item.monto)}</div>
      </div>
    `;
  }).join('');
}

/* --- LISTA UNIFICADA DE OPERACIONES (VENTAS, COBROS Y PEDIDOS) CON CACHÉ --- */
function invalidateUnifiedOpsCache() {
  unifiedOpsCacheVersion++;
  unifiedOpsCache = null;
}

function getUnifiedOperationsList() {
  const movsArr = Array.isArray(db.movs) ? db.movs : [];
  const ordersArr = Array.isArray(db.orders) ? db.orders : [];
  const totalLen = movsArr.length + ordersArr.length;
  if (unifiedOpsCache && unifiedOpsBuiltVersion === unifiedOpsCacheVersion && unifiedOpsCacheLen === totalLen) {
    return unifiedOpsCache;
  }

  const movEntries = movsArr.map((m, idx) => {
    const tipoNorm = normalizeOpType(m.tipo);
    const zona = resolveOperationZona(m);
    const fecha = m.fecha || '';
    const entry = {
      ...m,
      tipo: tipoNorm,
      zona,
      isOrder: false,
      createdAtMs: parseCreatedAtMs(m.createdAt),
      sortIndex: idx
    };
    entry._searchBlob = stripAccents(`${entry.barberia || ''} ${entry.barbero || ''} ${zona} ${entry.detalle || ''} ${getOpTypeLabel(tipoNorm)} ${fecha} ${formatDateDMY(fecha)}`).toLowerCase();
    return entry;
  });

  const ordersLen = ordersArr.length;
  const orderEntries = ordersArr.map((o, idx) => {
    const parts = (o.cliente || '').split('|');
    const barberia = (parts[0] || '').trim().toUpperCase();
    const barbero = (parts[1] || '').trim().toUpperCase();
    const desc = (o.items && o.items.length)
      ? o.items.map(i => `${i.qty}x ${i.producto}`).join(', ')
      : (o.detalleManual || o.notas || 'Pedido encargado');

    const senaNum = Number(o.sena) || 0;
    const totalNum = Number(o.totalEstimado) || 0;
    const senaTag = senaNum > 0 ? ` · Seña: ${fmtMoney(senaNum)} (Resta: ${fmtMoney(Math.max(0, totalNum - senaNum))})` : '';
    const est = o.estado || 'PENDIENTE';
    const estadoTag = est === 'ENTREGADO' ? 'PEDIDO (ENTREGADO)' : (est === 'PREPARADO' ? 'PEDIDO (PREPARADO)' : 'PEDIDO');
    const fecha = o.fecha || todayISO();
    const zona = resolveOperationZona({ ...o, barberia, barbero });
    const detalle = desc + senaTag + (o.notas ? ` (${o.notas})` : '');

    const entry = {
      id: o.id,
      fecha,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
      createdAtMs: parseCreatedAtMs(o.createdAt),
      barberia,
      barbero,
      zona,
      tipo: estadoTag,
      detalle,
      medio: 'ENCARGO',
      monto: totalNum,
      items: Array.isArray(o.items) ? o.items : [],
      costoTotal: o.costoTotal,
      gananciaEstimada: o.gananciaEstimada,
      porcentajeGanancia: o.porcentajeGanancia,
      isOrder: true,
      orderEstado: est,
      sortIndex: 100000 + (ordersLen - idx)
    };
    entry._searchBlob = stripAccents(`${barberia} ${barbero} ${zona} ${detalle} ${estadoTag} ${fecha} ${formatDateDMY(fecha)}`).toLowerCase();
    return entry;
  });

  unifiedOpsCache = [...movEntries, ...orderEntries].sort((a, b) => {
    const cmpDate = (b.fecha || '').localeCompare(a.fecha || '');
    if (cmpDate !== 0) return cmpDate;
    const cmpTs = (b.createdAtMs || 0) - (a.createdAtMs || 0);
    if (cmpTs !== 0) return cmpTs;
    return b.sortIndex - a.sortIndex;
  });
  unifiedOpsBuiltVersion = unifiedOpsCacheVersion;
  unifiedOpsCacheLen = totalLen;
  return unifiedOpsCache;
}

/* --- PRESETS DE FECHA INICIO Y FINAL UNIFICADOS --- */
function getPresetStartDateISO(preset) {
  const now = new Date();
  const endStr = todayISO();
  if (preset === 'WEEK') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return d.toISOString().split('T')[0];
  }
  if (preset === '30D') {
    const d = new Date(now);
    d.setDate(d.getDate() - 29);
    return d.toISOString().split('T')[0];
  }
  if (preset === 'MONTH') {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    return d.toISOString().split('T')[0];
  }
  return endStr;
}

function setReportRangePreset(preset) {
  movsDisplayLimit = LIST_PAGE_SIZE;
  const startEl = document.getElementById('report-start-date');
  const endEl = document.getElementById('report-end-date');
  activeReportPreset = preset || 'ALL';
  if (startEl && endEl) {
    if (activeReportPreset === 'ALL') {
      startEl.value = '';
      endEl.value = '';
    } else {
      startEl.value = getPresetStartDateISO(activeReportPreset);
      endEl.value = todayISO();
    }
  }
  renderMovements();
}

function onReportDateRangeChange() {
  movsDisplayLimit = LIST_PAGE_SIZE;
  const startVal = (document.getElementById('report-start-date')?.value || '').trim();
  const endVal = (document.getElementById('report-end-date')?.value || '').trim();
  const todayStr = todayISO();
  if (!startVal && !endVal) {
    activeReportPreset = 'ALL';
  } else if (startVal === todayStr && endVal === todayStr) {
    activeReportPreset = 'TODAY';
  } else if (startVal === getPresetStartDateISO('WEEK') && endVal === todayStr) {
    activeReportPreset = 'WEEK';
  } else if (startVal === getPresetStartDateISO('30D') && endVal === todayStr) {
    activeReportPreset = '30D';
  } else if (startVal === getPresetStartDateISO('MONTH') && endVal === todayStr) {
    activeReportPreset = 'MONTH';
  } else {
    activeReportPreset = 'CUSTOM';
  }
  renderMovements();
}

/* --- EDICIÓN COMPLETA DE CUALQUIER OPERACIÓN (VENTA, COBRO O PEDIDO) --- */
function openEditOperationModal(id, isOrder) {
  editOpCart = [];
  hideSuggestionBox('edit-op-client-suggestions');
  hideSuggestionBox('edit-op-prod-suggestions');
  document.getElementById('edit-op-id').value = id;
  document.getElementById('edit-op-was-order').value = isOrder ? '1' : '0';

  if (isOrder) {
    const ord = (db.orders || []).find(o => o.id === id);
    if (!ord) return;
    document.getElementById('edit-op-modal-title').textContent = '✏️ Editar Pedido / Encargo';
    document.getElementById('edit-op-fecha').value = ord.fecha || todayISO();
    document.getElementById('edit-op-tipo').value = 'PEDIDO';
    document.getElementById('edit-op-order-estado').value = ord.estado || 'PENDIENTE';
    if (document.getElementById('edit-op-order-marca')) {
      document.getElementById('edit-op-order-marca').value = ord.marca ? normalizeOrderBrand(ord.marca, ord) : 'AUTO';
    }
    document.getElementById('edit-op-cliente').value = ord.cliente || '';
    document.getElementById('edit-op-monto').value = Number(ord.totalEstimado) || 0;
    document.getElementById('edit-op-medio').value = 'ENCARGO';
    document.getElementById('edit-op-detalle').value = ord.detalleManual || '';
    document.getElementById('edit-op-obs').value = ord.notas || '';
    editOpCart = JSON.parse(JSON.stringify(ord.items || []));
  } else {
    const mov = (db.movs || []).find(m => m.id === id);
    if (!mov) return;
    document.getElementById('edit-op-modal-title').textContent = '✏️ Editar Operación';
    document.getElementById('edit-op-fecha').value = mov.fecha || todayISO();
    document.getElementById('edit-op-tipo').value = normalizeOpType(mov.tipo) || 'VENTA A CREDITO';
    document.getElementById('edit-op-order-estado').value = 'PENDIENTE';
    if (document.getElementById('edit-op-order-marca')) {
      document.getElementById('edit-op-order-marca').value = 'AUTO';
    }
    document.getElementById('edit-op-cliente').value = mov.barbero ? `${mov.barberia} | ${mov.barbero}` : (mov.barberia || '');
    document.getElementById('edit-op-monto').value = Number(mov.monto) || 0;
    document.getElementById('edit-op-medio').value = mov.medio || 'EFECTIVO';
    document.getElementById('edit-op-detalle').value = mov.detalle || '';
    document.getElementById('edit-op-obs').value = mov.obs || '';
    editOpCart = JSON.parse(JSON.stringify(mov.items || []));
  }

  toggleEditOpOrderStatus();
  renderEditOpCart(false);
  updateEditOpProfitPreview();
  updateEditOpClientEditBtn();
  updateOpProductEditBtn('edit-op-prod-search', 'edit-op-edit-prod-btn');
  document.getElementById('edit-op-modal').style.display = 'flex';
}

function onEditOpClientSearchInput() {
  onGenericClientSearchInput('edit-op-cliente', 'edit-op-client-suggestions');
  updateEditOpClientEditBtn();
}

function updateEditOpClientEditBtn() {
  const btn = document.getElementById('edit-op-edit-client-btn');
  const inp = document.getElementById('edit-op-cliente');
  if (!btn || !inp) return;
  const matched = resolveMatchedClientForEdit(inp.value);
  if (matched) {
    btn.style.display = 'inline-flex';
    btn.title = `Editar datos de ${matched.barberia}${matched.barbero ? ' · ' + matched.barbero : ''}`;
  } else {
    btn.style.display = 'none';
  }
}

function updateEditOpProfitPreview() {
  const box = document.getElementById('edit-op-profit-preview');
  if (!box) return;
  const tipo = normalizeOpType(document.getElementById('edit-op-tipo')?.value || '');
  const rawMonto = document.getElementById('edit-op-monto')?.value;
  if (!editOpCart.length || !isOperationProfitEligible(tipo)) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  const metrics = computeOperationProfitMetrics({
    tipo,
    items: editOpCart,
    monto: rawMonto !== undefined && rawMonto !== '' ? Number(rawMonto) : null
  });
  const html = renderOperationProfitSummaryHtml(metrics);
  if (!html) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  box.className = 'field-hint-box';
  box.style.display = 'block';
  box.innerHTML = html;
}

function toggleEditOpOrderStatus() {
  const tipo = normalizeOpType(document.getElementById('edit-op-tipo').value);
  const statusGroup = document.getElementById('edit-op-order-status-group');
  if (statusGroup) statusGroup.style.display = (tipo === 'PEDIDO') ? 'grid' : 'none';

  const hidePicker = tipo === 'ABONO / PAGO' || tipo === 'PAGO FACTURA';
  document.getElementById('edit-op-picker-box').style.display = hidePicker ? 'none' : 'block';

  const cliInput = document.getElementById('edit-op-cliente');
  const cliLabel = document.getElementById('edit-op-cliente-label');
  if (cliInput && cliLabel) {
    cliInput.required = false;
    if (tipo === 'VENTA CONTADO') {
      cliLabel.textContent = 'Cliente (Opcional — vacío = Venta Rápida / Consumidor Final)';
    } else if (tipo === 'PAGO FACTURA') {
      cliLabel.textContent = 'Proveedor / Referencia de Factura';
    } else {
      cliLabel.textContent = 'Cliente (Barbería | Barbero) *';
    }
  }
  updateEditOpProfitPreview();
}

function addEditOpCartItem(forcedCode = null) {
  const searchEl = document.getElementById('edit-op-prod-search');
  const qtyEl = document.getElementById('edit-op-prod-qty');
  const raw = (forcedCode || searchEl?.value || '').trim();
  const qty = Math.max(1, Number(qtyEl?.value) || 1);
  if (!raw) return;

  const code = raw.split('|')[0].trim().toUpperCase();
  let prod = db.inv.find(p => String(p.codigo || '').toUpperCase() === code);
  if (!prod) {
    const matches = findProductSuggestions(raw, 1);
    if (matches.length) prod = matches[0].product;
  }
  if (!prod) return showToast('Seleccioná un producto válido de la lista');

  const existing = editOpCart.find(x => x.codigo === prod.codigo);
  if (existing) existing.qty += qty;
  else editOpCart.push({ codigo: prod.codigo, producto: prod.producto, qty, precio: Number(prod.venta) || 0 });

  if (searchEl) searchEl.value = '';
  if (qtyEl) qtyEl.value = 1;
  hideSuggestionBox('edit-op-prod-suggestions');
  renderEditOpCart(true);
  if (searchEl) searchEl.focus();
}

function removeEditOpCartItem(idx) {
  editOpCart.splice(idx, 1);
  renderEditOpCart(true);
}

function syncEditOpCartTotalsToModal(recalculateFields = true) {
  let total = 0;
  const details = [];
  editOpCart.forEach(item => {
    const qty = Math.max(1, Number(item.qty) || 1);
    const precio = Math.max(0, Number(item.precio) || 0);
    total += qty * precio;
    details.push(`${qty}x ${item.producto}`);
  });
  if (recalculateFields) {
    const montoEl = document.getElementById('edit-op-monto');
    const detEl = document.getElementById('edit-op-detalle');
    if (montoEl) montoEl.value = total;
    if (detEl) detEl.value = details.join(', ');
  }
  updateEditOpProfitPreview();
}

function changeEditOpCartQty(idx, delta) {
  const item = editOpCart[idx];
  if (!item) return;
  const nextQty = Math.max(1, Math.round((Number(item.qty) || 1) + delta));
  item.qty = nextQty;
  renderEditOpCart(true);
}

function setEditOpCartQty(idx, rawVal, commit = false) {
  const item = editOpCart[idx];
  if (!item) return;
  const parsed = Math.round(Number(rawVal));
  if (!commit && (!Number.isFinite(parsed) || parsed < 1)) return;
  item.qty = Math.max(1, Number.isFinite(parsed) ? parsed : 1);
  const subEl = document.getElementById(`edit-op-cart-sub-${idx}`);
  if (subEl) subEl.textContent = fmtMoney(item.qty * (Number(item.precio) || 0));
  syncEditOpCartTotalsToModal(true);
  if (commit) renderEditOpCart(true);
}

function setEditOpCartPrice(idx, rawVal, commit = false) {
  const item = editOpCart[idx];
  if (!item) return;
  const parsed = Number(rawVal);
  if (!commit && (!Number.isFinite(parsed) || parsed < 0)) return;
  item.precio = Math.max(0, Number.isFinite(parsed) ? parsed : 0);
  const subEl = document.getElementById(`edit-op-cart-sub-${idx}`);
  if (subEl) subEl.textContent = fmtMoney((Number(item.qty) || 1) * item.precio);
  syncEditOpCartTotalsToModal(true);
  if (commit) renderEditOpCart(true);
}

function renderEditOpCart(recalculateFields = true) {
  const list = document.getElementById('edit-op-cart-list');
  if (!list) return;
  if (!editOpCart.length) {
    list.innerHTML = '<div class="muted" style="font-size:11.5px; margin-top:4px;">Sin productos vinculados (monto manual).</div>';
    updateEditOpProfitPreview();
    return;
  }

  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  list.innerHTML = editOpCart.map((item, idx) => {
    const qty = Math.max(1, Number(item.qty) || 1);
    const precio = Math.max(0, Number(item.precio) || 0);
    const sub = qty * precio;
    const prod = (db.inv || []).find(p => String(p.codigo || '').toUpperCase() === String(item.codigo || '').toUpperCase());
    const safeCode = escapeAttr(item.codigo || '');
    const jsCode = escJs(prod ? prod.codigo : item.codigo || '');
    const thumbSrc = prod ? getInvThumbSrc(prod) : '';
    const stockLive = prod ? getEffectiveInvStock(prod) : null;
    const isCombo = prod ? isInvCombo(prod) : false;

    return `
      <div class="cart-item-card">
        <div class="cart-item-top">
          <button type="button" class="cart-item-thumb-btn" onclick="${thumbSrc && prod ? `openProductLightbox('${jsCode}')` : (prod ? `openProductModalFromOp('edit-op-cart', '${jsCode}')` : '')}" title="${thumbSrc ? 'Ver foto ampliada' : (prod ? 'Editar / subir foto' : 'Producto')}">
            ${thumbSrc
              ? `<img src="${thumbSrc}" class="cart-item-thumb" alt="${escapeAttr(item.producto)}" />`
              : `<span class="cart-item-thumb-empty">${isCombo ? '🎁' : '📦'}</span>`
            }
          </button>
          <div class="cart-item-info">
            <div class="cart-item-title">${escapeAttr(item.producto)}</div>
            <div class="cart-item-meta">
              <span>${safeCode || 'Manual'}</span>
              ${stockLive !== null ? `<span>· Stock: <strong>${stockLive} u.</strong></span>` : ''}
            </div>
          </div>
          <div class="cart-item-head-actions">
            ${prod ? `<button type="button" class="cart-item-edit-btn" onclick="openProductModalFromOp('edit-op-cart', '${jsCode}')" title="Editar artículo en Stock">✏️</button>` : ''}
            <button type="button" class="cart-item-del-btn" onclick="removeEditOpCartItem(${idx})" title="Quitar de la operación">✕</button>
          </div>
        </div>
        <div class="cart-item-controls">
          <div class="cart-qty-stepper">
            <button type="button" class="cart-qty-btn" onclick="changeEditOpCartQty(${idx}, -1)" aria-label="Restar 1">−</button>
            <input type="number" min="1" step="1" class="cart-qty-input" value="${qty}" oninput="setEditOpCartQty(${idx}, this.value, false)" onchange="setEditOpCartQty(${idx}, this.value, true)" aria-label="Cantidad" />
            <button type="button" class="cart-qty-btn" onclick="changeEditOpCartQty(${idx}, 1)" aria-label="Sumar 1">+</button>
          </div>
          <label class="cart-price-field" title="Precio unitario">
            <span>$</span>
            <input type="number" min="0" step="any" class="cart-price-input" value="${precio}" oninput="setEditOpCartPrice(${idx}, this.value, false)" onchange="setEditOpCartPrice(${idx}, this.value, true)" aria-label="Precio unitario" />
          </label>
          <strong class="cart-item-sub" id="edit-op-cart-sub-${idx}">${fmtMoney(sub)}</strong>
        </div>
      </div>
    `;
  }).join('');

  syncEditOpCartTotalsToModal(recalculateFields);
}

async function saveEditedOperation(e) {
  e.preventDefault();
  const id = document.getElementById('edit-op-id').value;
  const wasOrder = document.getElementById('edit-op-was-order').value === '1';

  const newFecha = document.getElementById('edit-op-fecha').value || todayISO();
  const newTipo = normalizeOpType(document.getElementById('edit-op-tipo').value);
  const newOrderEstado = document.getElementById('edit-op-order-estado').value;
  const newOrderMarcaRaw = document.getElementById('edit-op-order-marca')?.value || 'AUTO';
  const rawCli = document.getElementById('edit-op-cliente').value.trim();
  if (newTipo === 'VENTA A CREDITO' && (!rawCli || isAnonymousClientName(rawCli))) {
    showToast('Las ventas a crédito requieren seleccionar o crear un cliente');
    document.getElementById('edit-op-cliente').focus();
    return;
  }
  if ((newTipo === 'ABONO / PAGO' || newTipo === 'PEDIDO') && (!rawCli || isAnonymousClientName(rawCli))) {
    showToast('Seleccioná un cliente para este tipo de operación');
    document.getElementById('edit-op-cliente').focus();
    return;
  }

  const newMonto = Math.max(0, Number(document.getElementById('edit-op-monto').value) || 0);
  const newMedio = document.getElementById('edit-op-medio').value;
  const newDetalle = document.getElementById('edit-op-detalle').value.trim();
  const newObs = document.getElementById('edit-op-obs').value.trim();

  let barberia = rawCli, barbero = '';
  if (newTipo === 'VENTA CONTADO' && (!rawCli || isAnonymousClientName(rawCli))) {
    barberia = CONSUMIDOR_FINAL_BARBERIA;
    barbero = CONSUMIDOR_FINAL_BARBERO;
  } else if (newTipo === 'PAGO FACTURA' && !rawCli) {
    barberia = 'PROVEEDOR';
    barbero = '';
  } else if (rawCli.includes('|')) {
    const parts = rawCli.split('|');
    barberia = parts[0].trim();
    barbero = parts[1].trim();
  }
  const compositeCli = barbero ? `${barberia.toUpperCase()} | ${barbero.toUpperCase()}` : (isAnonymousClientName(barberia) ? CONSUMIDOR_FINAL_BARBERIA : barberia.toUpperCase());
  const matchedCli = newTipo === 'PAGO FACTURA' ? null : findClientByComposite(compositeCli);

  if (newTipo === 'VENTA A CREDITO') {
    const creditCheck = checkCreditLimitForOperation({
      client: matchedCli,
      rawCliente: compositeCli,
      tipo: newTipo,
      montoVenta: newMonto,
      excludeMovId: !wasOrder ? id : null
    });
    if (creditCheck.blocked) {
      showCreditLimitBlockModal(creditCheck, 'edit-op');
      return;
    }
  }

  let preservedCreatedAt = undefined;
  let linkedInvoiceId = '';
  if (!wasOrder) {
    const oldMov = db.movs.find(m => m.id === id);
    if (oldMov) {
      preservedCreatedAt = oldMov.createdAt;
      const oldNormTipo = normalizeOpType(oldMov.tipo);
      if (oldMov.items && oldMov.items.length && oldNormTipo !== 'ABONO / PAGO' && oldNormTipo !== 'PAGO FACTURA') {
        oldMov.items.forEach(it => {
          applyInventoryStockDelta(it.codigo, Number(it.qty));
        });
      }
      if (oldNormTipo === 'PAGO FACTURA' && oldMov.invoiceId) {
        linkedInvoiceId = oldMov.invoiceId;
        const linkedInv = (db.invoices || []).find(inv => inv.id === linkedInvoiceId);
        if (linkedInv) {
          linkedInv.montoPagado = Math.max(0, (Number(linkedInv.montoPagado) || 0) - (Number(oldMov.monto) || 0));
          linkedInv.condicion = 'CREDITO';
          normalizeInvoiceRecord(linkedInv);
        }
      }
    }
  } else {
    const oldOrd = db.orders.find(o => o.id === id);
    if (oldOrd) preservedCreatedAt = oldOrd.createdAt;
  }

  const editTs = Date.now();
  const resolvedMarca = normalizeOrderBrand(newOrderMarcaRaw, {
    items: editOpCart,
    detalleManual: newDetalle,
    notas: newObs
  });

  if (newTipo === 'PEDIDO') {
    if (!wasOrder) {
      db.movs = db.movs.filter(m => m.id !== id);
      const willDeduct = newOrderEstado === 'ENTREGADO';
      if (willDeduct && editOpCart.length) {
        editOpCart.forEach(it => {
          applyInventoryStockDelta(it.codigo, -Number(it.qty));
        });
      }
      db.orders.unshift(attachProfitFieldsToRecord({
        id: 'ORD-' + editTs,
        fecha: newFecha,
        createdAt: preservedCreatedAt,
        updatedAt: editTs,
        cliente: compositeCli,
        zona: matchedCli ? normalizeZoneName(matchedCli.zona || '') : '',
        ruta: matchedCli ? (matchedCli.ruta || 'A DEFINIR') : 'A DEFINIR',
        marca: resolvedMarca,
        items: [...editOpCart],
        detalleManual: editOpCart.length ? '' : newDetalle,
        totalEstimado: newMonto,
        sena: 0,
        estado: newOrderEstado,
        stockDeducted: willDeduct,
        notas: newObs
      }, editOpCart, newMonto, 'PEDIDO'));
    } else {
      const ord = db.orders.find(o => o.id === id);
      if (ord) {
        const wasDeducted = Boolean(ord.stockDeducted || ord.estado === 'ENTREGADO');
        if (wasDeducted && ord.items && ord.items.length) {
          ord.items.forEach(it => {
            applyInventoryStockDelta(it.codigo, Number(it.qty));
          });
        }
        const shouldDeduct = newOrderEstado === 'ENTREGADO';
        if (shouldDeduct && editOpCart.length) {
          editOpCart.forEach(it => {
            applyInventoryStockDelta(it.codigo, -Number(it.qty));
          });
        }
        ord.fecha = newFecha;
        ord.updatedAt = editTs;
        ord.cliente = compositeCli;
        if (matchedCli && matchedCli.zona) ord.zona = normalizeZoneName(matchedCli.zona);
        ord.ruta = matchedCli ? (matchedCli.ruta || 'A DEFINIR') : (ord.ruta || 'A DEFINIR');
        ord.marca = resolvedMarca;
        ord.items = [...editOpCart];
        ord.detalleManual = editOpCart.length ? '' : newDetalle;
        ord.totalEstimado = newMonto;
        ord.estado = newOrderEstado;
        ord.stockDeducted = shouldDeduct;
        ord.notas = newObs;
        attachProfitFieldsToRecord(ord, ord.items, newMonto, 'PEDIDO');
      }
    }
  } else {
    const deductStock = newTipo !== 'ABONO / PAGO' && newTipo !== 'PAGO FACTURA';
    if (editOpCart.length && deductStock) {
      editOpCart.forEach(it => {
        applyInventoryStockDelta(it.codigo, -Number(it.qty));
      });
    }

    if (newTipo === 'PAGO FACTURA' && linkedInvoiceId) {
      const linkedInv = (db.invoices || []).find(inv => inv.id === linkedInvoiceId);
      if (linkedInv) {
        linkedInv.montoPagado = Math.min(linkedInv.monto, (Number(linkedInv.montoPagado) || 0) + newMonto);
        linkedInv.condicion = 'CREDITO';
        normalizeInvoiceRecord(linkedInv);
      }
    }

    const finalDetalle = newDetalle || (editOpCart.length ? editOpCart.map(i => `${i.qty}x ${i.producto}`).join(', ') : getOpTypeLabel(newTipo));

    if (wasOrder) {
      db.orders = db.orders.filter(o => o.id !== id);
      const nextItems = deductStock ? [...editOpCart] : [];
      db.movs.push(attachProfitFieldsToRecord({
        id: 'MOV-' + editTs,
        fecha: newFecha,
        createdAt: preservedCreatedAt,
        updatedAt: editTs,
        barberia: isAnonymousClientName(barberia) ? CONSUMIDOR_FINAL_BARBERIA : barberia.toUpperCase(),
        barbero: isAnonymousClientName(barberia) ? '' : barbero.toUpperCase(),
        zona: newTipo === 'PAGO FACTURA' ? 'PROVEEDOR' : (matchedCli ? normalizeZoneName(matchedCli.zona || '') : ''),
        tipo: newTipo,
        detalle: finalDetalle,
        medio: newMedio === 'ENCARGO' ? 'EFECTIVO' : newMedio,
        monto: newMonto,
        items: nextItems,
        obs: newObs
      }, nextItems, newMonto, newTipo));
    } else {
      const mov = db.movs.find(m => m.id === id);
      if (mov) {
        mov.fecha = newFecha;
        mov.updatedAt = editTs;
        mov.barberia = isAnonymousClientName(barberia) ? CONSUMIDOR_FINAL_BARBERIA : barberia.toUpperCase();
        mov.barbero = isAnonymousClientName(barberia) ? '' : barbero.toUpperCase();
        if (newTipo === 'PAGO FACTURA') mov.zona = 'PROVEEDOR';
        else if (matchedCli && matchedCli.zona) mov.zona = normalizeZoneName(matchedCli.zona);
        mov.tipo = newTipo;
        mov.detalle = finalDetalle;
        mov.medio = newMedio === 'ENCARGO' ? 'EFECTIVO' : newMedio;
        mov.monto = newMonto;
        mov.items = deductStock ? [...editOpCart] : [];
        mov.obs = newObs;
        attachProfitFieldsToRecord(mov, mov.items, newMonto, newTipo);
      }
    }
  }

  resetEditOpModalForm();
  closeModal('edit-op-modal');
  await persistData();
  showToast('✅ Operación actualizada y saldos recalculados');
}

function resetEditOpModalForm() {
  editOpCart = [];
  const form = document.getElementById('edit-op-form');
  if (form) form.reset();
  if (document.getElementById('edit-op-id')) document.getElementById('edit-op-id').value = '';
  if (document.getElementById('edit-op-was-order')) document.getElementById('edit-op-was-order').value = '0';
  if (document.getElementById('edit-op-fecha')) document.getElementById('edit-op-fecha').value = todayISO();
  if (document.getElementById('edit-op-tipo')) document.getElementById('edit-op-tipo').value = 'VENTA A CREDITO';
  if (document.getElementById('edit-op-order-estado')) document.getElementById('edit-op-order-estado').value = 'PENDIENTE';
  if (document.getElementById('edit-op-order-marca')) document.getElementById('edit-op-order-marca').value = 'AUTO';
  if (document.getElementById('edit-op-cliente')) document.getElementById('edit-op-cliente').value = '';
  if (document.getElementById('edit-op-prod-search')) document.getElementById('edit-op-prod-search').value = '';
  if (document.getElementById('edit-op-prod-qty')) document.getElementById('edit-op-prod-qty').value = 1;
  if (document.getElementById('edit-op-monto')) document.getElementById('edit-op-monto').value = '';
  if (document.getElementById('edit-op-medio')) document.getElementById('edit-op-medio').value = 'EFECTIVO';
  if (document.getElementById('edit-op-detalle')) document.getElementById('edit-op-detalle').value = '';
  if (document.getElementById('edit-op-obs')) document.getElementById('edit-op-obs').value = '';
  const profitEl = document.getElementById('edit-op-profit-preview');
  if (profitEl) { profitEl.style.display = 'none'; profitEl.innerHTML = ''; }
  hideSuggestionBox('edit-op-client-suggestions');
  hideSuggestionBox('edit-op-prod-suggestions');
  renderEditOpCart(false);
}

function deleteFromEditOpModal() {
  const id = document.getElementById('edit-op-id').value;
  const wasOrder = document.getElementById('edit-op-was-order').value === '1';
  const onDone = () => closeModal('edit-op-modal');
  if (wasOrder) deleteOrder(id, onDone);
  else deleteMovement(id, onDone);
}

/* --- GESTOR MINIMALISTA DE TAREAS (SIN CLIENTES, CON CATEGORÍA, ETIQUETAS Y TIMESTAMPS) --- */
function findClientByComposite(rawCli) {
  if (!rawCli || isAnonymousClientName(rawCli)) return null;
  const parts = rawCli.split('|');
  const b1 = (parts[0] || '').trim().toUpperCase();
  const b2 = (parts[1] || '').trim().toUpperCase();
  if (clientsByNormalizedName.size > 0) {
    if (b1 && b2) {
      const exact = clientsByNormalizedName.get(`${b1}||${b2}`);
      if (exact) return exact;
    }
    if (b1) {
      const byBarberia = clientsByNormalizedName.get(`BARBERIA::${b1}`);
      if (byBarberia && (!b2 || (byBarberia.barbero || '').trim().toUpperCase() === b2)) {
        return byBarberia;
      }
      if (!b2) {
        const bySingle = clientsByNormalizedName.get(`BARBERO::${b1}`);
        if (bySingle) return bySingle;
      }
    }
    if (b2) {
      const byBarbero = clientsByNormalizedName.get(`BARBERO::${b2}`);
      if (byBarbero && (!b1 || (byBarbero.barberia || '').trim().toUpperCase() === b1)) {
        return byBarbero;
      }
    }
  }
  return db.clients.find(c =>
    (c.barberia || '').toUpperCase() === b1 && (!b2 || (c.barbero || '').toUpperCase() === b2)
  ) || db.clients.find(c =>
    (c.barberia || '').toUpperCase() === b1 ||
    (c.barbero || '').toUpperCase() === b1 ||
    (b2 && (c.barbero || '').toUpperCase() === b2)
  );
}

function formatFullDateTimeStamp(ms) {
  const ts = parseCreatedAtMs(ms);
  if (!ts) return '';
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function encodeCanvasCompact(canvas, quality = 0.72) {
  const jpegUrl = canvas.toDataURL('image/jpeg', quality);
  try {
    const webpUrl = canvas.toDataURL('image/webp', quality);
    if (webpUrl && webpUrl.startsWith('data:image/webp') && webpUrl.length < jpegUrl.length) {
      return webpUrl;
    }
  } catch (e) {}
  return jpegUrl;
}

function drawImageScaledToDataUrl(img, maxSide, quality) {
  let { width, height } = img;
  if (width > maxSide || height > maxSide) {
    if (width >= height) {
      height = Math.max(1, Math.round((height * maxSide) / width));
      width = maxSide;
    } else {
      width = Math.max(1, Math.round((width * maxSide) / height));
      height = maxSide;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);
  return encodeCanvasCompact(canvas, quality);
}

function loadImageElementFromSrc(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function compressImageFile(file, maxSide = 720, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const img = await loadImageElementFromSrc(reader.result);
        resolve(drawImageScaledToDataUrl(img, maxSide, quality));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function compressImageToTargetBytes(srcOrFile, startMaxSide = 680, startQuality = 0.74, maxChars = 42000) {
  const rawSrc = typeof srcOrFile === 'string'
    ? srcOrFile
    : await readFileAsDataUrl(srcOrFile);
  const img = await loadImageElementFromSrc(rawSrc);

  const attempts = [
    [startMaxSide, startQuality],
    [Math.min(startMaxSide, 560), Math.min(startQuality, 0.62)],
    [Math.min(startMaxSide, 460), 0.50],
    [Math.min(startMaxSide, 360), 0.42]
  ];

  let out = '';
  for (const [side, qual] of attempts) {
    out = drawImageScaledToDataUrl(img, side, qual);
    if (out.length <= maxChars) return out;
  }
  return out;
}

function compressTaskImage(file) {
  return compressImageToTargetBytes(file, 720, 0.70, 40000);
}

function compressProductImage(file) {
  return compressImageToTargetBytes(file, 680, 0.74, 42000);
}

function compressImageSourceToDataUrl(srcOrFile, maxSize = 680, quality = 0.74) {
  if (typeof srcOrFile !== 'string') {
    return compressImageFile(srcOrFile, maxSize, quality);
  }
  return loadImageElementFromSrc(srcOrFile).then(img => drawImageScaledToDataUrl(img, maxSize, quality));
}

async function processProductPhotoVariants(fileOrDataUrl) {
  const fullDataUrl = await compressImageToTargetBytes(fileOrDataUrl, 680, 0.74, 42000);
  let thumbDataUrl = await compressImageSourceToDataUrl(fullDataUrl, 64, 0.45);
  if (thumbDataUrl.length > 2600) {
    thumbDataUrl = await compressImageSourceToDataUrl(fullDataUrl, 48, 0.35);
  }
  if (thumbDataUrl.length > 4400) {
    thumbDataUrl = await compressImageSourceToDataUrl(fullDataUrl, 36, 0.28);
  }
  return { fullDataUrl, thumbDataUrl: thumbDataUrl.length <= 4500 ? thumbDataUrl : '' };
}

function normalizeExternalPhotoUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s"'<>]/.test(trimmed)) return '';
  if (!/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href.length <= 2048 ? parsed.href : '';
  } catch (e) {
    return '';
  }
}

function loadExternalImageForCanvas(url, timeoutMs = 9000) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image API no disponible'));
      return;
    }
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Tiempo de espera agotado al cargar imagen externa'));
      }
    }, timeoutMs);
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err || new Error('No se pudo cargar la imagen externa'));
      }
    };
    img.src = url;
  });
}

async function generateThumbFromExternalUrl(rawUrl) {
  const cleanUrl = normalizeExternalPhotoUrl(rawUrl);
  if (!cleanUrl || typeof document === 'undefined') return '';
  try {
    const img = await loadExternalImageForCanvas(cleanUrl);
    let thumb = drawImageScaledToDataUrl(img, 64, 0.45);
    if (thumb.length > 2600) {
      thumb = drawImageScaledToDataUrl(img, 48, 0.35);
    }
    if (thumb.length > 4400) {
      thumb = drawImageScaledToDataUrl(img, 36, 0.28);
    }
    return thumb.length <= 4500 ? thumb : '';
  } catch (err) {
    return '';
  }
}

function isImageFile(file) {
  if (!file) return false;
  const type = String(file.type || '').toLowerCase();
  if (type.startsWith('image/')) return true;
  const name = String(file.name || '');
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif|svg)$/i.test(name);
}

function hasDragFiles(event) {
  const dt = event && event.dataTransfer;
  if (!dt) return false;
  if (dt.files && dt.files.length > 0) return true;
  if (dt.types) {
    try {
      return Array.from(dt.types).includes('Files');
    } catch {
      return false;
    }
  }
  return false;
}

function clearAllImageDragHighlights() {
  if (typeof document === 'undefined' || !document.querySelectorAll) return;
  document.querySelectorAll('.is-dragover, .is-photo-dragover').forEach(el => {
    el.classList.remove('is-dragover', 'is-photo-dragover');
  });
}

function setupGlobalImageDropSafety() {
  if (typeof document === 'undefined') return;
  document.addEventListener('dragover', (e) => {
    if (hasDragFiles(e)) {
      e.preventDefault();
    }
  });
  document.addEventListener('drop', (e) => {
    if (hasDragFiles(e)) {
      e.preventDefault();
    }
    clearAllImageDragHighlights();
  });
  document.addEventListener('dragend', clearAllImageDragHighlights);
  document.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) clearAllImageDragHighlights();
  });
}

function triggerChildFileInput(event, inputId) {
  if (event && event.target && event.target.closest) {
    if (event.target.closest('button, img, input, select, textarea, a')) return;
  }
  const input = document.getElementById(inputId);
  if (input) input.click();
}

function handleImageDropzoneDragOver(event, zoneEl) {
  if (!hasDragFiles(event)) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  if (zoneEl && zoneEl.classList) zoneEl.classList.add('is-dragover');
}

function handleImageDropzoneDragLeave(event, zoneEl) {
  event.preventDefault();
  event.stopPropagation();
  if (!zoneEl || !zoneEl.classList) return;
  if (event.relatedTarget && zoneEl.contains && zoneEl.contains(event.relatedTarget)) return;
  zoneEl.classList.remove('is-dragover');
}

function extractDroppedImageFiles(event) {
  const all = Array.from((event && event.dataTransfer && event.dataTransfer.files) || []);
  const valid = all.filter(isImageFile);
  const rejectedCount = all.length - valid.length;
  if (rejectedCount > 0 && valid.length === 0) {
    showToast('⚠️ Arrastrá un archivo de imagen (JPG, PNG, WEBP, etc.)');
  } else if (rejectedCount > 0) {
    showToast(`⚠️ Se omitieron ${rejectedCount} archivo(s) que no son imagen`);
  }
  return valid;
}

async function processTaskImageFiles(files, mode) {
  const list = Array.from(files || []).filter(isImageFile);
  if (!list.length) return 0;
  const targetArr = mode === 'edit' ? editTaskImages : newTaskImages;
  let added = 0;

  for (const file of list) {
    if (targetArr.length >= 6) {
      showToast('Máximo 6 fotos por tarea');
      break;
    }
    try {
      const dataUrl = await compressTaskImage(file);
      targetArr.push(dataUrl);
      added++;
    } catch (err) {
      console.error('Error procesando imagen:', err);
    }
  }
  renderTaskImagePreviews(mode);
  if (added > 0) {
    showToast(`🖼️ ${added === 1 ? 'Foto agregada' : `${added} fotos agregadas`} a la tarea`);
  }
  return added;
}

async function handleTaskImagesSelect(event, mode) {
  const files = Array.from((event && event.target && event.target.files) || []);
  if (event && event.target) event.target.value = '';
  if (!files.length) return;
  await processTaskImageFiles(files, mode);
}

async function handleTaskImagesDrop(event, mode) {
  event.preventDefault();
  event.stopPropagation();
  clearAllImageDragHighlights();
  const files = extractDroppedImageFiles(event);
  if (!files.length) return;
  await processTaskImageFiles(files, mode);
}

function removeTaskImage(mode, idx) {
  if (mode === 'edit') editTaskImages.splice(idx, 1);
  else newTaskImages.splice(idx, 1);
  renderTaskImagePreviews(mode);
}

function renderTaskImagePreviews(mode) {
  const containerId = mode === 'edit' ? 'edit-task-images-preview' : 'task-images-preview';
  const container = document.getElementById(containerId);
  if (!container) return;
  const arr = mode === 'edit' ? editTaskImages : newTaskImages;

  container.innerHTML = arr.map((src, idx) => `
    <div class="task-thumb-edit-item">
      <img src="${src}" alt="Adjunto" onclick="openLightbox('${src}')" />
      <button type="button" class="task-thumb-remove" onclick="removeTaskImage('${mode}', ${idx})" title="Quitar">✕</button>
    </div>
  `).join('');
}

function openLightbox(src) {
  const lb = document.getElementById('image-lightbox');
  const img = document.getElementById('lightbox-img');
  if (!lb || !img) return;
  img.src = src;
  lb.style.display = 'flex';
}

function closeLightbox(event) {
  if (!event || event.target.id === 'image-lightbox') {
    const lb = document.getElementById('image-lightbox');
    if (lb) lb.style.display = 'none';
  }
}

function renderTaskTagsEditor(target = 'new') {
  const list = target === 'edit' ? editTaskTags : newTaskTags;
  const containerId = target === 'edit' ? 'edit-task-tags-list' : 'task-tags-list';
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!list.length) {
    el.innerHTML = '';
    return;
  }
  el.innerHTML = list.map((tag, idx) => `
    <span class="task-tag-pill">
      <span>#${escapeAttr(tag)}</span>
      <button type="button" class="task-tag-remove-btn" onclick="removeTaskTag('${target}', ${idx})" aria-label="Quitar etiqueta ${escapeAttr(tag)}" title="Quitar etiqueta">×</button>
    </span>
  `).join('');
}

function addTaskTag(target = 'new', rawTag = '') {
  const clean = String(rawTag || '').trim().replace(/^#+/, '');
  if (!clean) return;
  const list = target === 'edit' ? editTaskTags : newTaskTags;
  const norm = stripAccents(clean).toUpperCase();
  if (!list.some(t => stripAccents(t).toUpperCase() === norm)) {
    list.push(clean);
  }
  renderTaskTagsEditor(target);
}

function addTaskTagFromInput(target = 'new') {
  const inputId = target === 'edit' ? 'edit-task-tag-input' : 'task-tag-input';
  const inputEl = document.getElementById(inputId);
  if (!inputEl) return;
  const parts = String(inputEl.value || '').split(',').map(s => s.trim()).filter(Boolean);
  parts.forEach(p => addTaskTag(target, p));
  inputEl.value = '';
  inputEl.focus();
}

function handleTaskTagKeydown(event, target = 'new') {
  if (!event) return;
  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault();
    addTaskTagFromInput(target);
  }
}

function removeTaskTag(target = 'new', idx) {
  const list = target === 'edit' ? editTaskTags : newTaskTags;
  if (idx >= 0 && idx < list.length) {
    list.splice(idx, 1);
  }
  renderTaskTagsEditor(target);
}

async function removeTaskTagInline(taskId, tagIdx) {
  const t = (db.tasks || []).find(x => x.id === taskId);
  if (!t || !Array.isArray(t.tags)) return;
  t.tags.splice(tagIdx, 1);
  t.updatedAt = Date.now();
  await persistData();
  showToast('Etiqueta eliminada');
}

function setTaskFilter(filter, btn) {
  activeTaskFilter = filter;
  document.querySelectorAll('#task-filters .chip').forEach(c => c.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderAgenda();
}

function resetTaskFilters() {
  const searchEl = document.getElementById('task-search');
  if (searchEl) searchEl.value = '';
  const sortEl = document.getElementById('task-sort');
  if (sortEl) sortEl.value = 'RECIENTES';
  activeTaskFilter = 'TODAS';
  const chips = document.querySelectorAll('#task-filters .chip');
  chips.forEach(c => {
    const isAll = (c.getAttribute('onclick') || '').includes("'TODAS'");
    c.classList.toggle('active', isAll);
  });
  renderAgenda();
}

function toggleTaskCustomReminder(target = 'new') {
  const prefix = target === 'edit' ? 'edit-task' : 'task';
  const sel = document.getElementById(`${prefix}-recordatorio`);
  const customInput = document.getElementById(`${prefix}-recordatorio-custom`);
  if (!sel || !customInput) return;
  const isCustom = sel.value === 'CUSTOM';
  customInput.style.display = isCustom ? 'block' : 'none';
  if (isCustom && !customInput.value) customInput.value = '45';
}

function getTaskReminderMinutesFromForm(target = 'new') {
  const prefix = target === 'edit' ? 'edit-task' : 'task';
  const sel = document.getElementById(`${prefix}-recordatorio`);
  const customInput = document.getElementById(`${prefix}-recordatorio-custom`);
  if (!sel) return 0;
  if (sel.value === 'CUSTOM') {
    const raw = Number(customInput?.value || 0);
    return Number.isFinite(raw) ? Math.min(43200, Math.max(0, Math.round(raw))) : 0;
  }
  const raw = Number(sel.value || 0);
  return Number.isFinite(raw) ? Math.min(43200, Math.max(0, Math.round(raw))) : 0;
}

function setTaskReminderFormValue(target = 'new', minutes = 15) {
  const prefix = target === 'edit' ? 'edit-task' : 'task';
  const sel = document.getElementById(`${prefix}-recordatorio`);
  const customInput = document.getElementById(`${prefix}-recordatorio-custom`);
  if (!sel) return;
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  const presets = ['0', '15', '30', '60', '1440'];
  if (presets.includes(String(m))) {
    sel.value = String(m);
    if (customInput) {
      customInput.style.display = 'none';
      customInput.value = '';
    }
  } else {
    sel.value = 'CUSTOM';
    if (customInput) {
      customInput.style.display = 'block';
      customInput.value = String(m);
    }
  }
}

function formatReminderMinutesLabel(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (!m) return '';
  if (m >= 1440 && m % 1440 === 0) {
    const d = m / 1440;
    return `${d} ${d === 1 ? 'día' : 'días'} antes`;
  }
  if (m >= 60 && m % 60 === 0) {
    const h = m / 60;
    return `${h} ${h === 1 ? 'hora' : 'horas'} antes`;
  }
  return `${m} min antes`;
}

function getTaskDueDateTimeMs(t) {
  if (!t) return null;
  const endDate = String(t.fechaFin || t.fecha || '').trim();
  if (!endDate) return null;
  const endTime = String(t.horaFin || '').trim();
  const isoStr = endTime ? `${endDate}T${endTime}:00` : `${endDate}T23:59:59`;
  const parsed = new Date(isoStr).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function getTaskTriggerDateTimeMs(t) {
  if (!t) return null;
  const startDate = String(t.fechaInicio || '').trim();
  const startTime = String(t.horaInicio || '').trim();
  const endDate = String(t.fechaFin || t.fecha || '').trim();
  const endTime = String(t.horaFin || '').trim();
  let anchorDate = '';
  let anchorTime = '';
  if (startDate && startTime) {
    anchorDate = startDate;
    anchorTime = startTime;
  } else if (endDate && endTime) {
    anchorDate = endDate;
    anchorTime = endTime;
  } else if (endDate) {
    anchorDate = endDate;
    anchorTime = '09:00';
  } else if (startDate) {
    anchorDate = startDate;
    anchorTime = '09:00';
  }
  if (!anchorDate) return null;
  const parsed = new Date(`${anchorDate}T${anchorTime}:00`).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function resetTaskForm() {
  const form = document.getElementById('task-form');
  if (form) form.reset();
  if (document.getElementById('task-titulo')) document.getElementById('task-titulo').value = '';
  if (document.getElementById('task-desc')) document.getElementById('task-desc').value = '';
  if (document.getElementById('task-fecha-inicio')) document.getElementById('task-fecha-inicio').value = '';
  if (document.getElementById('task-hora-inicio')) document.getElementById('task-hora-inicio').value = '';
  if (document.getElementById('task-fecha')) document.getElementById('task-fecha').value = todayISO();
  if (document.getElementById('task-hora-fin')) document.getElementById('task-hora-fin').value = '';
  setTaskReminderFormValue('new', 15);
  if (document.getElementById('task-categoria')) document.getElementById('task-categoria').value = 'GENERAL';
  if (document.getElementById('task-tag-input')) document.getElementById('task-tag-input').value = '';
  if (document.getElementById('task-images-input')) document.getElementById('task-images-input').value = '';
  newTaskImages = [];
  newTaskTags = [];
  renderTaskTagsEditor('new');
  renderTaskImagePreviews('new');
}

function resetEditTaskForm() {
  const form = document.getElementById('edit-task-form');
  if (form) form.reset();
  if (document.getElementById('edit-task-id')) document.getElementById('edit-task-id').value = '';
  if (document.getElementById('edit-task-titulo')) document.getElementById('edit-task-titulo').value = '';
  if (document.getElementById('edit-task-desc')) document.getElementById('edit-task-desc').value = '';
  if (document.getElementById('edit-task-fecha-inicio')) document.getElementById('edit-task-fecha-inicio').value = '';
  if (document.getElementById('edit-task-hora-inicio')) document.getElementById('edit-task-hora-inicio').value = '';
  if (document.getElementById('edit-task-fecha')) document.getElementById('edit-task-fecha').value = todayISO();
  if (document.getElementById('edit-task-hora-fin')) document.getElementById('edit-task-hora-fin').value = '';
  setTaskReminderFormValue('edit', 0);
  if (document.getElementById('edit-task-categoria')) document.getElementById('edit-task-categoria').value = 'GENERAL';
  if (document.getElementById('edit-task-tag-input')) document.getElementById('edit-task-tag-input').value = '';
  if (document.getElementById('edit-task-images-input')) document.getElementById('edit-task-images-input').value = '';
  const tsInfo = document.getElementById('edit-task-timestamps-info');
  if (tsInfo) tsInfo.textContent = '';
  editTaskImages = [];
  editTaskTags = [];
  renderTaskTagsEditor('edit');
  renderTaskImagePreviews('edit');
}

async function saveScheduledTask(e) {
  e.preventDefault();
  const pendingTagInput = document.getElementById('task-tag-input')?.value?.trim();
  if (pendingTagInput) addTaskTagFromInput('new');

  const fechaInicio = document.getElementById('task-fecha-inicio')?.value || '';
  const horaInicio = document.getElementById('task-hora-inicio')?.value || '';
  const fecha = document.getElementById('task-fecha').value || fechaInicio || todayISO();
  const horaFin = document.getElementById('task-hora-fin')?.value || '';
  const recordatorioMinutos = getTaskReminderMinutesFromForm('new');
  const categoria = normalizeTaskCategory(document.getElementById('task-categoria')?.value || 'GENERAL');
  const titulo = document.getElementById('task-titulo').value.trim();
  const desc = (document.getElementById('task-desc')?.value || '').trim();
  if (!titulo) return;

  const nowTs = Date.now();
  const taskId = 'TSK-' + nowTs;
  const imgs = [...newTaskImages];

  if (imgs.length > 0) {
    const rec = { codigo: TASK_IDB_PREFIX + taskId, taskId, images: imgs, updatedAt: nowTs };
    taskPhotoCache.set(taskId, imgs);
    await idbPut(MEDIA_STORE_PHOTOS, rec);
    enqueueMediaSync(TASK_IDB_PREFIX + taskId, false);
  }

  db.tasks.unshift({
    id: taskId,
    fecha,
    fechaInicio,
    horaInicio,
    fechaFin: fecha,
    horaFin,
    recordatorioMinutos,
    categoria,
    tags: [...newTaskTags],
    titulo,
    desc,
    hasImages: imgs.length > 0,
    imageCount: imgs.length,
    done: false,
    createdAt: nowTs,
    updatedAt: nowTs
  });

  resetTaskForm();
  await persistData();
  showToast('✅ Tarea guardada');
}

function openEditTaskModal(id) {
  const t = (db.tasks || []).find(x => x.id === id);
  if (!t) return;
  document.getElementById('edit-task-id').value = t.id;
  if (document.getElementById('edit-task-fecha-inicio')) {
    document.getElementById('edit-task-fecha-inicio').value = t.fechaInicio || '';
  }
  if (document.getElementById('edit-task-hora-inicio')) {
    document.getElementById('edit-task-hora-inicio').value = t.horaInicio || '';
  }
  document.getElementById('edit-task-fecha').value = t.fechaFin || t.fecha || todayISO();
  if (document.getElementById('edit-task-hora-fin')) {
    document.getElementById('edit-task-hora-fin').value = t.horaFin || '';
  }
  setTaskReminderFormValue('edit', Number(t.recordatorioMinutos) || 0);
  if (document.getElementById('edit-task-categoria')) {
    document.getElementById('edit-task-categoria').value = normalizeTaskCategory(t.categoria, t.tipo);
  }
  document.getElementById('edit-task-titulo').value = t.titulo || '';
  if (document.getElementById('edit-task-desc')) {
    document.getElementById('edit-task-desc').value = t.desc || '';
  }
  editTaskTags = normalizeTaskTags(t.tags, (!t.tags && !t.categoria) ? t.tipo : '');
  renderTaskTagsEditor('edit');
  editTaskImages = [...getTaskImagesList(t)];
  renderTaskImagePreviews('edit');

  if (!editTaskImages.length && (t.hasImages || hasCloudMediaEntry(TASK_IDB_PREFIX + t.id))) {
    idbGet(MEDIA_STORE_PHOTOS, TASK_IDB_PREFIX + t.id).then(async rec => {
      let imgs = rec && Array.isArray(rec.images) ? rec.images : [];
      if (!imgs.length && hasCloudMediaEntry(TASK_IDB_PREFIX + t.id)) {
        await ensureMediaItemDownloaded(TASK_IDB_PREFIX + t.id);
        imgs = getTaskImagesList(t);
      } else if (imgs.length) {
        taskPhotoCache.set(t.id, imgs);
      }
      if (imgs.length && document.getElementById('edit-task-id')?.value === t.id) {
        editTaskImages = [...imgs];
        renderTaskImagePreviews('edit');
      }
    });
  }

  const tsInfo = document.getElementById('edit-task-timestamps-info');
  if (tsInfo) {
    const createdTxt = formatFullDateTimeStamp(t.createdAt);
    const updatedTxt = formatFullDateTimeStamp(t.updatedAt);
    const parts = [];
    if (createdTxt) parts.push(`Creada: ${createdTxt}`);
    if (updatedTxt && t.updatedAt > (t.createdAt || 0) + 1000) parts.push(`Modificada: ${updatedTxt}`);
    tsInfo.textContent = parts.join(' · ');
  }

  document.getElementById('task-modal').style.display = 'flex';
}

async function saveEditedTask(e) {
  e.preventDefault();
  const id = document.getElementById('edit-task-id').value;
  const t = (db.tasks || []).find(x => x.id === id);
  if (!t) return;

  const pendingTagInput = document.getElementById('edit-task-tag-input')?.value?.trim();
  if (pendingTagInput) addTaskTagFromInput('edit');

  const nowTs = Date.now();
  const imgs = [...editTaskImages];
  const fechaInicio = document.getElementById('edit-task-fecha-inicio')?.value || '';
  const horaInicio = document.getElementById('edit-task-hora-inicio')?.value || '';
  const fechaFin = document.getElementById('edit-task-fecha').value || fechaInicio || todayISO();
  const horaFin = document.getElementById('edit-task-hora-fin')?.value || '';
  const recordatorioMinutos = getTaskReminderMinutesFromForm('edit');

  t.fecha = fechaFin;
  t.fechaInicio = fechaInicio;
  t.horaInicio = horaInicio;
  t.fechaFin = fechaFin;
  t.horaFin = horaFin;
  t.recordatorioMinutos = recordatorioMinutos;
  t.categoria = normalizeTaskCategory(document.getElementById('edit-task-categoria')?.value || 'GENERAL');
  t.tags = [...editTaskTags];
  t.titulo = document.getElementById('edit-task-titulo').value.trim();
  t.desc = (document.getElementById('edit-task-desc')?.value || '').trim();
  delete t.images;
  delete t.cliente;
  delete t.tipo;
  if (!t.createdAt) t.createdAt = nowTs;
  t.updatedAt = nowTs;

  if (imgs.length > 0) {
    const rec = { codigo: TASK_IDB_PREFIX + t.id, taskId: t.id, images: imgs, updatedAt: nowTs };
    taskPhotoCache.set(t.id, imgs);
    await idbPut(MEDIA_STORE_PHOTOS, rec);
    t.hasImages = true;
    t.imageCount = imgs.length;
    enqueueMediaSync(TASK_IDB_PREFIX + t.id, false);
  } else {
    const hadImages = Boolean(t.hasImages || taskPhotoCache.has(t.id) || hasCloudMediaEntry(TASK_IDB_PREFIX + t.id));
    taskPhotoCache.delete(t.id);
    await idbDelete(MEDIA_STORE_PHOTOS, TASK_IDB_PREFIX + t.id);
    delete t.hasImages;
    delete t.imageCount;
    if (hadImages) enqueueMediaSync(TASK_IDB_PREFIX + t.id, true);
  }

  resetEditTaskForm();
  closeModal('task-modal');
  await persistData();
  showToast('✏️ Tarea actualizada');
}

async function toggleTaskDone(id) {
  const t = db.tasks.find(x => x.id === id);
  if (!t) return;
  t.done = !t.done;
  t.updatedAt = Date.now();
  await persistData();
  showToast(t.done ? '✔ Tarea completada' : 'Tarea marcada como pendiente');
}

function deleteScheduledTask(id) {
  const target = (db.tasks || []).find(x => x.id === id);
  if (!target) return;
  openTrashConfirmModal({
    typeLabel: '📌 Tarea / Agenda',
    itemTitle: target.titulo || 'Tarea sin título',
    itemSub: `${target.fechaFin || target.fecha || ''}${target.categoria ? ' · ' + target.categoria : ''}`,
    question: '¿Estás seguro de borrar esta tarea y ponerla en la papelera?',
    onConfirm: async () => {
      moveTaskToTrash(target.id);
      await persistData();
      showToast('🗑️ Tarea movida a la papelera (24h)');
    }
  });
}

function renderAgenda() {
  const listEl = document.getElementById('scheduled-tasks-list');
  if (!listEl) return;

  const today = todayISO();
  const nowMs = Date.now();
  const q = stripAccents(document.getElementById('task-search')?.value || '').trim().toLowerCase();
  const sortMode = document.getElementById('task-sort')?.value || 'RECIENTES';

  let tasks = [...(db.tasks || [])].sort((a, b) => {
    if (Boolean(a.done) !== Boolean(b.done)) return a.done ? 1 : -1;
    if (sortMode === 'PROGRAMADA') {
      const dueA = `${a.fechaFin || a.fecha || ''} ${a.horaFin || '23:59'}`;
      const dueB = `${b.fechaFin || b.fecha || ''} ${b.horaFin || '23:59'}`;
      const cmp = dueA.localeCompare(dueB);
      if (cmp !== 0) return cmp;
      return parseCreatedAtMs(b.createdAt) - parseCreatedAtMs(a.createdAt);
    }
    if (sortMode === 'MODIFICADAS') {
      return parseCreatedAtMs(b.updatedAt || b.createdAt) - parseCreatedAtMs(a.updatedAt || a.createdAt);
    }
    return parseCreatedAtMs(b.createdAt || b.updatedAt) - parseCreatedAtMs(a.createdAt || a.updatedAt);
  });

  if (activeTaskFilter === 'PENDIENTES') tasks = tasks.filter(t => !t.done);
  else if (activeTaskFilter === 'HECHAS') tasks = tasks.filter(t => t.done);

  if (q) {
    tasks = tasks.filter(t => {
      const catMeta = TASK_CATEGORIES[normalizeTaskCategory(t.categoria, t.tipo)] || TASK_CATEGORIES.GENERAL;
      const tagsStr = Array.isArray(t.tags) ? t.tags.join(' ') : '';
      const dueDate = t.fechaFin || t.fecha || '';
      const hay = stripAccents(`${t.titulo || ''} ${t.desc || ''} ${catMeta.label} ${tagsStr} ${t.fechaInicio || ''} ${dueDate} ${formatDateDMY(dueDate)}`).toLowerCase();
      return hay.includes(q);
    });
  }

  listEl.innerHTML = tasks.length ? tasks.map(t => {
    const endDate = t.fechaFin || t.fecha || '';
    const dueMs = getTaskDueDateTimeMs(t);
    const isOverdue = !t.done && (
      (dueMs !== null && t.horaFin)
        ? (dueMs < nowMs)
        : Boolean(endDate && endDate < today)
    );
    const isToday = !t.done && !isOverdue && (endDate === today || t.fechaInicio === today);
    const cardClass = t.done ? 'task-done' : (isOverdue ? 'task-overdue' : (isToday ? 'task-today' : ''));
    const imgs = getTaskImagesList(t);
    const pendingCount = !imgs.length && t.hasImages ? Math.max(1, Number(t.imageCount) || 1) : 0;
    const thumbsHtml = imgs.length
      ? `<div class="task-thumbs-row">${imgs.map(src => `<img src="${src}" class="task-thumb-img" alt="Adjunto" onclick="openLightbox('${src}')" />`).join('')}</div>`
      : (pendingCount ? `<div class="muted" style="font-size:11.5px; margin-top:6px;">☁️ ${pendingCount} foto(s) sincronizando desde la nube...</div>` : '');

    const catMeta = TASK_CATEGORIES[normalizeTaskCategory(t.categoria, t.tipo)] || TASK_CATEGORIES.GENERAL;
    const tags = normalizeTaskTags(t.tags, (!t.tags && !t.categoria) ? t.tipo : '');
    const tagsHtml = tags.map((tag, idx) => `
      <span class="task-tag-pill">
        <span>#${escapeAttr(tag)}</span>
        <button type="button" class="task-tag-remove-btn" onclick="removeTaskTagInline('${t.id}', ${idx})" title="Quitar etiqueta">×</button>
      </span>
    `).join('');

    const reminderTxt = formatReminderMinutesLabel(t.recordatorioMinutos);
    const startLabel = t.fechaInicio
      ? `${formatDateDMY(t.fechaInicio)}${t.horaInicio ? ' ' + t.horaInicio : ''}`
      : (t.horaInicio ? t.horaInicio : '');
    const endLabel = endDate
      ? `${formatDateDMY(endDate)}${t.horaFin ? ' ' + t.horaFin : ''}`
      : '';
    const createdTxt = formatFullDateTimeStamp(t.createdAt);
    const updatedTxt = (t.updatedAt && t.updatedAt > (t.createdAt || 0) + 1000) ? formatFullDateTimeStamp(t.updatedAt) : '';

    return `
      <div class="task-card ${cardClass}">
        <div style="display:flex; align-items:flex-start; gap:12px; min-width:0; flex:1;">
          <button type="button" class="task-check-btn ${t.done ? 'checked' : ''}" onclick="toggleTaskDone('${t.id}')" title="${t.done ? 'Marcar pendiente' : 'Completar'}">${t.done ? '✔' : ''}</button>
          <div style="min-width:0; flex:1;">
            <div class="font-bold" style="font-size:14px; ${t.done ? 'text-decoration:line-through;' : ''}">${escapeAttr(t.titulo)}</div>
            ${t.desc ? `<div class="task-desc-text">${escapeAttr(t.desc)}</div>` : ''}
            <div class="task-card-badges-row">
              <span class="task-cat-pill">${escapeAttr(catMeta.label)}</span>
              ${reminderTxt ? `<span class="task-reminder-pill">🔔 ${escapeAttr(reminderTxt)}</span>` : ''}
              ${tagsHtml}
            </div>
            <div class="task-timestamps-meta">
              ${startLabel ? `<span>🚀 Inicio: <strong>${escapeAttr(startLabel)}</strong></span>` : ''}
              ${endLabel ? `<span>${isOverdue ? '⚠️ ' : '📅 '}Límite: <strong>${escapeAttr(endLabel)}</strong></span>` : ''}
              ${createdTxt ? `<span>🕒 Creada: ${escapeAttr(createdTxt)}</span>` : ''}
              ${updatedTxt ? `<span>✏️ Editada: ${escapeAttr(updatedTxt)}</span>` : ''}
            </div>
            ${thumbsHtml}
          </div>
        </div>
        <div class="action-icon-group" style="flex-shrink:0;">
          <button type="button" class="task-alarm-btn" onclick="openTaskAlarmModal('${t.id}')" title="Guardar alarma en Calendario (.ics o Google Calendar)">⏰ Alarma</button>
          <button class="btn-icon" onclick="openEditTaskModal('${t.id}')" title="Editar">✏️</button>
          <button class="btn-icon btn-icon-del" onclick="deleteScheduledTask('${t.id}')" title="Eliminar">🗑</button>
        </div>
      </div>
    `;
  }).join('') : `<p class="muted" style="padding:18px; text-align:center;">No hay tareas en esta vista.</p>`;
}

function quickPayment(barberia, barbero, saldo) {
  switchTab('movimientos');
  document.getElementById('mov-tipo').value = 'ABONO / PAGO';
  toggleProductPicker();
  document.getElementById('mov-cliente-search').value = `${barberia} | ${barbero}`;
  document.getElementById('mov-monto').value = saldo > 0 ? saldo : '';
  document.getElementById('mov-detalle').value = 'Abono de saldo pendiente';
  hideMovClientAlert();
  hideMovLastFeedback();
  updateMovClientBalanceNotice();
  document.getElementById('mov-monto').focus();
}

function populateDatalists() {
  /* Reemplazado por el motor unificado de sugerencias azul (.cli-suggest-list) */
}

function hideSuggestionBox(boxId) {
  const box = document.getElementById(boxId);
  if (!box) return;
  box.style.display = 'none';
  box.innerHTML = '';
}

function hideAllSuggestionDropdowns() {
  document.querySelectorAll('.cli-suggest-list').forEach(box => {
    box.style.display = 'none';
    box.innerHTML = '';
  });
}

function showMovClientAlert(msg) {
  const el = document.getElementById('mov-client-alert');
  if (!el) return;
  el.textContent = `⚠️ ${msg}`;
  el.style.display = 'block';
}

function hideMovClientAlert() {
  const el = document.getElementById('mov-client-alert');
  if (el) {
    el.style.display = 'none';
    el.textContent = '';
  }
}

function showMovLastFeedback(msg) {
  const el = document.getElementById('mov-last-feedback');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
}

function hideMovLastFeedback() {
  const el = document.getElementById('mov-last-feedback');
  if (el) {
    el.style.display = 'none';
    el.textContent = '';
  }
}

function onMovClientInput() {
  hideMovClientAlert();
  hideMovLastFeedback();
  updateAbonoParcialVisibility();
  updateMovClientBalanceNotice();
  updateMovClientEditBtn();
  renderMovClientSuggestions();
}

function cleanClientQueryText(raw) {
  return stripAccents(String(raw || ''))
    .toUpperCase()
    .replace(/\.{2,}|…/g, ' ')
    .replace(/[()[\],;/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeClientQuery(raw) {
  const stopWords = new Set(['DE', 'DEL', 'LA', 'EL', 'LOS', 'LAS', 'Y', 'EN', 'A', 'POR', 'AL']);
  const cleaned = cleanClientQueryText(raw).replace(/\|/g, ' ');
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const meaningful = rawTokens.filter(t => t.length >= 2 && !stopWords.has(t));
  return meaningful.length ? meaningful : rawTokens;
}

function findClientSuggestions(rawQuery, limit = 6) {
  const raw = String(rawQuery || '').trim();
  if (!raw || isAnonymousClientName(raw)) return [];

  const normFullQuery = cleanClientQueryText(raw);
  if (normFullQuery.length < 1) return [];

  const hasPipe = raw.includes('|');
  const pipeParts = hasPipe ? raw.split('|') : [raw, ''];
  const qLeft = cleanClientQueryText(pipeParts[0] || '');
  const qRight = cleanClientQueryText(pipeParts.slice(1).join(' ') || '');
  const qNoPipe = cleanClientQueryText(raw.replace(/\|/g, ' '));
  const queryTokens = tokenizeClientQuery(raw);
  const leftTokens = qLeft ? tokenizeClientQuery(qLeft) : [];
  const rightTokens = qRight ? tokenizeClientQuery(qRight) : [];

  const scored = [];
  const seenKeys = new Set();

  (db.clients || []).forEach(c => {
    const b1 = cleanClientQueryText(c.barberia || '');
    const b2 = cleanClientQueryText(c.barbero || '');
    const z = cleanClientQueryText(c.zona || '');
    const r = cleanClientQueryText(c.ruta || '');
    const n = cleanClientQueryText(c.notas || '');
    const compositeNorm = b2 ? `${b1} | ${b2}` : b1;
    const compositeSpaced = `${b1} ${b2}`.trim();
    const allFields = `${b1} ${b2} ${z} ${r} ${n}`.trim();
    const fieldWords = allFields.split(/\s+/).filter(Boolean);
    const dedupKey = c.id ? `ID:${c.id}` : `COMP:${compositeNorm}`;
    if (!compositeNorm || seenKeys.has(dedupKey)) return;

    let score = 0;
    let isExact = false;

    if (hasPipe && b1 === qLeft && (!qRight || b2 === qRight)) {
      score = 1200;
      isExact = true;
    } else if (compositeNorm === normFullQuery || compositeSpaced === qNoPipe) {
      score = 1150;
      isExact = true;
    } else if ((b1 && b1 === qNoPipe) || (b2 && b2 === qNoPipe)) {
      score = 920;
    } else if (hasPipe && qLeft && ((b1.includes(qLeft) || qLeft.includes(b1)) && b1.length >= 2)) {
      let pipeScore = 520;
      if (b1 === qLeft) pipeScore += 180;
      else if (b1.startsWith(qLeft)) pipeScore += 110;
      if (qRight) {
        let rightMatched = 0;
        rightTokens.forEach(rt => {
          if (b2 === rt) { pipeScore += 220; rightMatched++; }
          else if (b2.startsWith(rt) || b2.includes(rt)) { pipeScore += 140; rightMatched++; }
          else if (z.startsWith(rt) || z.includes(rt)) { pipeScore += 90; rightMatched++; }
          else if (n.includes(rt)) { pipeScore += 75; rightMatched++; }
        });
        if (rightMatched > 0) pipeScore += 80;
        else if (qRight.length >= 2) pipeScore -= 180;
      }
      if (pipeScore > 400) score = Math.max(score, pipeScore);
    }

    if (!score) {
      if (b1.startsWith(qNoPipe) || b2.startsWith(qNoPipe) || compositeNorm.startsWith(normFullQuery)) {
        score = 620;
      } else if (b1.includes(qNoPipe) || b2.includes(qNoPipe) || z.includes(qNoPipe) || n.includes(qNoPipe)) {
        score = 480;
      }
    }

    if (!score && queryTokens.length) {
      let matchedTokens = 0;
      let tokenScore = 0;
      let matchedNameToken = false;

      queryTokens.forEach(tok => {
        if (tok.length < 1) return;
        const inB1Exact = b1.split(/\s+/).includes(tok);
        const inB2Exact = b2.split(/\s+/).includes(tok);
        const inNameStarts = b1.split(/\s+/).some(w => w.startsWith(tok)) || b2.split(/\s+/).some(w => w.startsWith(tok));
        const inNameInc = b1.includes(tok) || b2.includes(tok);
        const inAlias = n.includes(tok);
        const inZone = z.includes(tok) || r.includes(tok);

        if (inB2Exact || inB1Exact) {
          matchedTokens++;
          matchedNameToken = true;
          tokenScore += 180;
        } else if (inNameStarts) {
          matchedTokens++;
          matchedNameToken = true;
          tokenScore += 140;
        } else if (inNameInc) {
          matchedTokens++;
          matchedNameToken = true;
          tokenScore += 105;
        } else if (inAlias) {
          matchedTokens++;
          matchedNameToken = true;
          tokenScore += 95;
        } else if (inZone) {
          matchedTokens++;
          tokenScore += 65;
        } else if (fieldWords.some(w => tok.length >= 4 && w.length >= 4 && (w.startsWith(tok.slice(0, 4)) || tok.startsWith(w.slice(0, 4))))) {
          matchedTokens++;
          tokenScore += 45;
        }
      });

      const minRequired = queryTokens.length === 1 ? 1 : Math.min(2, queryTokens.length);
      if (matchedTokens >= minRequired && (matchedNameToken || (queryTokens.length === 1 && matchedTokens === 1))) {
        const coverageBonus = Math.round((matchedTokens / queryTokens.length) * 140);
        const missedPenalty = (queryTokens.length - matchedTokens) * 35;
        score = tokenScore + coverageBonus - missedPenalty;
      }
    }

    if (hasPipe && leftTokens.length && rightTokens.length && score > 0 && score < 1100) {
      const leftHit = leftTokens.some(t => b1.includes(t) || b2.includes(t));
      const rightHit = rightTokens.some(t => b2.includes(t) || z.includes(t) || n.includes(t));
      if (leftHit && rightHit) score += 120;
    }

    if (score > 0) {
      seenKeys.add(dedupKey);
      scored.push({
        client: c,
        composite: c.barbero ? `${c.barberia} | ${c.barbero}` : c.barberia,
        zona: normalizeZoneName(c.zona || ''),
        deuda: getClientBalance(c),
        score,
        isExact
      });
    }
  });

  scored.sort((a, b) => b.score - a.score || a.composite.localeCompare(b.composite));
  return scored.slice(0, limit);
}

function findLiveClientMatchInfo(rawCli) {
  const clean = (rawCli || '').trim();
  if (!clean || isAnonymousClientName(clean)) return { matched: null, matchCount: 0, exact: false, suggestions: [] };

  const exact = findClientByComposite(clean);
  const suggestions = findClientSuggestions(clean, 6);

  if (exact) {
    const exactComp = (exact.barbero ? `${exact.barberia} | ${exact.barbero}` : exact.barberia).toUpperCase();
    const isExactComposite = clean.toUpperCase() === exactComp ||
      clean.toUpperCase() === (exact.barbero || '').toUpperCase() ||
      clean.toUpperCase() === (exact.barberia || '').toUpperCase();
    if (isExactComposite || suggestions.length <= 1) {
      return { matched: exact, matchCount: 1, exact: true, suggestions };
    }
  }

  return {
    matched: suggestions[0]?.client || null,
    matchCount: suggestions.length,
    exact: Boolean(suggestions[0]?.isExact),
    suggestions
  };
}

function renderClientSuggestionsHtml(rawQuery, onSelectFnName, prefixArg = '') {
  const raw = String(rawQuery || '').trim();
  if (!raw || isAnonymousClientName(raw)) return '';
  const suggestions = findClientSuggestions(raw, 6);
  if (!suggestions.length) return '';

  const exactTop = suggestions[0];
  if (exactTop && exactTop.isExact && cleanClientQueryText(raw) === cleanClientQueryText(exactTop.composite)) {
    return '';
  }

  return suggestions.map(s => {
    const metaParts = [];
    if (s.zona && s.zona !== 'SIN ZONA') metaParts.push(s.zona);
    metaParts.push(s.deuda > 0 ? `Deuda ${fmtMoney(s.deuda)}` : '$0');
    const safeArg = s.composite.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const argsStr = prefixArg ? `'${prefixArg}', '${safeArg}'` : `'${safeArg}'`;
    return `<button type="button" class="cli-suggest-chip" data-suggest-value="${escapeAttr(s.composite)}" onclick="${onSelectFnName}(${argsStr})">${escapeAttr(s.composite)} <span class="cli-suggest-chip-meta">· ${escapeAttr(metaParts.join(' · '))}</span></button>`;
  }).join('');
}

function renderGenericClientSuggestionsHtml(rawQuery, inputId, boxId, mode) {
  const raw = String(rawQuery || '').trim();
  if (!raw || isAnonymousClientName(raw)) return '';
  const suggestions = findClientSuggestions(raw, 6);
  if (!suggestions.length) return '';

  const exactTop = suggestions[0];
  if (exactTop && exactTop.isExact && cleanClientQueryText(raw) === cleanClientQueryText(exactTop.composite)) {
    return '';
  }

  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return suggestions.map(s => {
    const metaParts = [];
    if (s.zona && s.zona !== 'SIN ZONA') metaParts.push(s.zona);
    metaParts.push(s.deuda > 0 ? `Deuda ${fmtMoney(s.deuda)}` : '$0');
    return `<button type="button" class="cli-suggest-chip" data-suggest-value="${escapeAttr(s.composite)}" onclick="selectGenericClientChip('${escJs(inputId)}', '${escJs(boxId)}', '${escJs(s.composite)}', '${escJs(mode)}')">${escapeAttr(s.composite)} <span class="cli-suggest-chip-meta">· ${escapeAttr(metaParts.join(' · '))}</span></button>`;
  }).join('');
}

function onGenericClientSearchInput(inputId, boxId, opts = {}) {
  const input = document.getElementById(inputId);
  const box = document.getElementById(boxId);
  if (!input || !box) return;
  const mode = inputId === 'quick-order-cli' ? 'quick-order'
    : inputId === 'edit-op-cliente' ? 'edit-op'
      : inputId === 'invoice-cliente' ? 'invoice'
        : (opts.mode || 'generic');
  const html = renderGenericClientSuggestionsHtml(input.value, inputId, boxId, mode);
  if (!html) {
    box.style.display = 'none';
    box.innerHTML = '';
  } else {
    box.innerHTML = html;
    box.style.display = 'flex';
  }
  if (typeof opts.onChange === 'function') opts.onChange();
}

function selectGenericClientChip(inputId, boxId, composite, mode = '') {
  const input = document.getElementById(inputId);
  if (input) input.value = composite;
  hideSuggestionBox(boxId);

  if (mode === 'mov') {
    selectMovFormClient(composite);
  } else if (mode === 'edit-op') {
    updateEditOpClientEditBtn();
  } else if (mode === 'quick-preview') {
    selectQuickPreviewClient(composite);
  } else if (mode && mode.startsWith('batchgroup:')) {
    selectBatchGroupClient(mode.slice(11), composite);
  } else if (mode && mode.startsWith('batch:')) {
    selectBatchItemClient(mode.slice(6), composite);
  }
}

function handleClientAutocompleteKeydown(e, inputId, boxId, mode = '') {
  if (!e || e.key !== 'Enter') return;
  const box = document.getElementById(boxId);
  const input = document.getElementById(inputId);
  if (!box || !input) return;

  const isVisible = box.style.display !== 'none';
  const firstChip = isVisible ? box.querySelector('.cli-suggest-chip') : null;
  if (firstChip) {
    e.preventDefault();
    e.stopPropagation();
    firstChip.click();
    return;
  }

  const val = input.value.trim();
  if (val && isVisible) {
    const suggestions = findClientSuggestions(val, 1);
    if (suggestions.length) {
      e.preventDefault();
      e.stopPropagation();
      selectGenericClientChip(inputId, boxId, suggestions[0].composite, mode);
    }
  }
}

function renderMovClientSuggestions() {
  const box = document.getElementById('mov-client-suggestions');
  const cliInput = document.getElementById('mov-cliente-search');
  if (!box || !cliInput) return;
  const html = renderClientSuggestionsHtml(cliInput.value, 'selectMovFormClient');
  if (!html) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  box.innerHTML = html;
  box.style.display = 'flex';
}

function selectMovFormClient(composite) {
  const cliInput = document.getElementById('mov-cliente-search');
  if (cliInput) cliInput.value = composite;
  hideMovClientAlert();
  updateAbonoParcialVisibility();
  updateMovClientBalanceNotice();
  updateMovClientEditBtn();
  hideSuggestionBox('mov-client-suggestions');
}

/* --- MOTOR INTELIGENTE DE NORMALIZACIÓN, ETIQUETAS Y BÚSQUEDA TIPO YOUTUBE --- */
const SEARCH_CONNECTOR_WORDS = new Set([
  'de', 'para', 'y', 'con', 'el', 'la', 'los', 'las', 'del', 'al', 'en'
]);

const SEARCH_TYPO_CORRECTIONS = {
  trimer: 'trimmer',
  trimers: 'trimmer',
  trimmmer: 'trimmer',
  cchilla: 'cuchilla',
  cuchila: 'cuchilla',
  cuchilas: 'cuchillas',
  guecos: 'huecos',
  gueco: 'hueco',
  huekos: 'huecos',
  sanitisante: 'sanitizante',
  sanitizant: 'sanitizante',
  sanitisant: 'sanitizante',
  seniur: 'senior',
  cliper: 'clipper',
  clipers: 'clipper',
  clippers: 'clipper',
  alsas: 'alzas',
  alsa: 'alza',
  shaber: 'shaver',
  cheiver: 'shaver',
  tezturizador: 'texturizador',
  texturisador: 'texturizador',
  antideslisante: 'antideslizante',
  antideslizant: 'antideslizante',
  swich: 'switch',
  suich: 'switch',
  patiyera: 'patillera',
  tijeras: 'tijera',
  navajas: 'navaja',
  capas: 'capa',
  maquinas: 'maquina',
  cuchillas: 'cuchilla',
  cepillos: 'cepillo',
  filos: 'filo',
  peines: 'peine',
  alzas: 'alza',
  sopladores: 'soplador',
  secadores: 'secador',
  cables: 'cable',
  baterias: 'bateria',
  cargadores: 'cargador'
};

function normalizarTexto(str, opts = {}) {
  const removeConnectors = opts.removeConnectors !== false;
  let s = stripAccents(String(str || ''))
    .toLowerCase()
    .replace(/([a-z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([a-z])/g, '$1 $2')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!s) return '';

  const tokens = s.split(' ').filter(Boolean).map(tok => SEARCH_TYPO_CORRECTIONS[tok] || tok);
  const filtered = removeConnectors
    ? tokens.filter(tok => !SEARCH_CONNECTOR_WORDS.has(tok))
    : tokens;

  return (filtered.length ? filtered : tokens).join(' ').trim();
}

function tokenizeNormalizedSearch(str) {
  const norm = normalizarTexto(str, { removeConnectors: true });
  return norm ? norm.split(/\s+/).filter(Boolean) : [];
}

function levenshteinBounded(a, b, maxDist = 1) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  let prev = new Array(lb + 1);
  let curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev; prev = curr; curr = tmp;
  }
  return prev[lb];
}

function normalizeAliasList(input, excludeProductName = '') {
  const arr = Array.isArray(input)
    ? input
    : (typeof input === 'string' ? input.split(/[,;\n]+/) : []);
  const excludeNorm = normalizarTexto(excludeProductName || '');
  const seen = new Set();
  const out = [];

  for (const raw of arr) {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ').toUpperCase();
    if (!clean) continue;
    const norm = normalizarTexto(clean);
    if (!norm) continue;
    if (excludeNorm && norm === excludeNorm) continue;
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(clean);
  }
  return out;
}

function loadInvAliasesMapFromStorage() {
  try {
    const raw = localStorage.getItem(RAPIBARBE_INV_ALIASES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (e) {
    return {};
  }
}

function syncInvAliasesToLocalStorage(invList = db.inv) {
  try {
    const existing = loadInvAliasesMapFromStorage();
    const next = { ...existing };
    const seenInInv = new Set();
    (invList || []).forEach(p => {
      if (!p || typeof p !== 'object') return;
      const code = String(p.codigo || '').trim().toUpperCase();
      if (!code) return;
      seenInInv.add(code);
      const cleanAliases = normalizeAliasList(p.aliases || [], p.producto);
      p.aliases = cleanAliases;
      if (cleanAliases.length) next[code] = cleanAliases;
      else delete next[code];
    });
    if (Object.keys(next).length > 0) {
      localStorage.setItem(RAPIBARBE_INV_ALIASES_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(RAPIBARBE_INV_ALIASES_KEY);
    }
  } catch (e) {}
}

function hydrateInvAliasesIntoDb(targetDb = db, preferExistingItemAliases = false) {
  if (!targetDb || !Array.isArray(targetDb.inv)) return;
  const storedMap = loadInvAliasesMapFromStorage();
  targetDb.inv.forEach(p => {
    if (!p || typeof p !== 'object') return;
    const code = String(p.codigo || '').trim().toUpperCase();
    const stored = (code && Array.isArray(storedMap[code])) ? storedMap[code] : [];
    const onItem = Array.isArray(p.aliases) ? p.aliases : [];
    const combined = preferExistingItemAliases
      ? [...onItem, ...stored]
      : [...stored, ...onItem];
    p.aliases = normalizeAliasList(combined, p.producto);
  });
}

function mergeAliasesIntoProduct(targetProd, extraAliases = []) {
  if (!targetProd || typeof targetProd !== 'object') return [];
  targetProd.aliases = normalizeAliasList([...(targetProd.aliases || []), ...extraAliases], targetProd.producto);
  return targetProd.aliases;
}

function tokenMatchesFieldTokens(qTok, fieldTokens, fieldJoined) {
  if (!qTok) return 0;
  if (fieldTokens.includes(qTok)) return 1.0;
  if (fieldTokens.some(ft => ft.startsWith(qTok) || (qTok.length >= 3 && qTok.startsWith(ft)))) return 0.85;
  if (fieldJoined && fieldJoined.includes(qTok)) return 0.78;
  if (qTok.length >= 4 && fieldTokens.some(ft => ft.length >= 4 && levenshteinBounded(qTok, ft, 1) <= 1)) return 0.72;
  return 0;
}

function computeProductSearchScore(rawQuery, prod) {
  if (!prod) return { score: 0, matchedAlias: '' };
  const raw = String(rawQuery || '').trim();
  if (!raw) return { score: 0, matchedAlias: '' };

  const rawUpper = stripAccents(raw).toUpperCase().replace(/\s+/g, ' ').trim();
  const aliasedRaw = typeof normalizeWhatsAppProductAlias === 'function' ? normalizeWhatsAppProductAlias(raw) : raw;
  const qVariants = [normalizarTexto(raw)];
  if (aliasedRaw) {
    const aNorm = normalizarTexto(aliasedRaw);
    if (aNorm && !qVariants.includes(aNorm)) qVariants.push(aNorm);
  }
  const primaryNorm = qVariants[0];
  if (!primaryNorm && !rawUpper) return { score: 0, matchedAlias: '' };

  const codeUpper = stripAccents(String(prod.codigo || '')).trim().toUpperCase();
  const codeNorm = normalizarTexto(codeUpper, { removeConnectors: false });
  const nameNorm = normalizarTexto(prod.producto || '');
  const catNorm = normalizarTexto(prod.categoria || '');
  const compNorm = isInvCombo(prod)
    ? normalizarTexto((prod.components || []).map(c => c.producto).join(' '))
    : '';
  const aliasList = Array.isArray(prod.aliases) ? prod.aliases : [];
  const aliasEntries = aliasList.map(a => ({ raw: a, norm: normalizarTexto(a) })).filter(x => x.norm);

  const nameTokens = nameNorm ? nameNorm.split(' ') : [];
  const codeTokens = codeNorm ? codeNorm.split(' ') : [];
  const allTokensSet = new Set([
    ...codeTokens,
    ...nameTokens,
    ...(catNorm ? catNorm.split(' ') : []),
    ...(compNorm ? compNorm.split(' ') : []),
    ...aliasEntries.flatMap(a => a.norm.split(' '))
  ]);
  const allTokens = Array.from(allTokensSet);
  const allJoined = [codeNorm, nameNorm, ...aliasEntries.map(a => a.norm), catNorm, compNorm].filter(Boolean).join(' ');

  let bestScore = 0;
  let matchedAlias = '';

  for (const qNorm of qVariants) {
    if (!qNorm) continue;
    const qTokens = qNorm.split(' ').filter(Boolean);
    if (!qTokens.length) continue;

    let score = 0;
    let aliasHit = '';

    if (codeUpper === rawUpper || codeNorm === qNorm) {
      score = 2000;
    } else if (codeUpper.startsWith(rawUpper) || codeNorm.startsWith(qNorm)) {
      score = 1650;
    } else if (nameNorm === qNorm) {
      score = 1600;
    } else {
      const exactAlias = aliasEntries.find(a => a.norm === qNorm);
      if (exactAlias) {
        score = 1520;
        aliasHit = exactAlias.raw;
      } else if (nameNorm.startsWith(qNorm)) {
        score = 1350;
      } else {
        const prefixAlias = aliasEntries.find(a => a.norm.startsWith(qNorm));
        if (prefixAlias) {
          score = 1260;
          aliasHit = prefixAlias.raw;
        }
      }
    }

    if (score === 0) {
      // Evaluación por palabras sin importar el orden en Producto, Código y Aliases
      let nameWeightSum = 0;
      qTokens.forEach(qt => { nameWeightSum += tokenMatchesFieldTokens(qt, nameTokens, nameNorm); });
      const nameRatio = nameWeightSum / qTokens.length;

      let bestAliasRatio = 0;
      let bestAliasRaw = '';
      for (const ae of aliasEntries) {
        const aeTokens = ae.norm.split(' ');
        let sum = 0;
        qTokens.forEach(qt => { sum += tokenMatchesFieldTokens(qt, aeTokens, ae.norm); });
        const r = sum / qTokens.length;
        if (r > bestAliasRatio) {
          bestAliasRatio = r;
          bestAliasRaw = ae.raw;
        }
      }

      let combinedSum = 0;
      let exactCount = 0;
      qTokens.forEach(qt => {
        const w = tokenMatchesFieldTokens(qt, allTokens, allJoined);
        combinedSum += w;
        if (w >= 0.99) exactCount++;
      });
      const combinedRatio = combinedSum / qTokens.length;

      if (nameRatio >= 0.99) {
        score = 1120 + Math.min(80, qTokens.length * 15);
      } else if (bestAliasRatio >= 0.99) {
        score = 1060 + Math.min(80, qTokens.length * 15);
        aliasHit = bestAliasRaw;
      } else if (combinedRatio >= 0.99) {
        score = 960 + exactCount * 15;
        if (bestAliasRatio > nameRatio) aliasHit = bestAliasRaw;
      } else if (nameRatio >= 0.72 || bestAliasRatio >= 0.72) {
        const topRatio = Math.max(nameRatio, bestAliasRatio);
        score = 620 + Math.round(topRatio * 280);
        if (bestAliasRatio > nameRatio) aliasHit = bestAliasRaw;
      } else if (qTokens.length > 1 && combinedRatio >= 0.6) {
        score = 440 + Math.round(combinedRatio * 240);
        if (bestAliasRatio > nameRatio) aliasHit = bestAliasRaw;
      } else if (qTokens.length === 1 && combinedRatio >= 0.7) {
        score = 520 + Math.round(combinedRatio * 200);
        if (bestAliasRatio > nameRatio) aliasHit = bestAliasRaw;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      matchedAlias = aliasHit;
    }
  }

  return { score: bestScore, matchedAlias };
}

function findProductSuggestions(rawQuery, limit = 8, opts = {}) {
  const raw = String(rawQuery || '').trim();
  if (!raw) return [];
  const excludeCombos = Boolean(opts && opts.excludeCombos);

  const scored = [];
  const seenCodes = new Set();

  (db.inv || []).forEach(p => {
    if (excludeCombos && isInvCombo(p)) return;
    const codigo = String(p.codigo || '').trim().toUpperCase();
    if (!codigo || seenCodes.has(codigo)) return;

    const { score, matchedAlias } = computeProductSearchScore(raw, p);
    if (score > 0) {
      seenCodes.add(codigo);
      scored.push({ product: p, codigo, score, matchedAlias });
    }
  });

  scored.sort((a, b) => b.score - a.score || String(a.product.producto || '').localeCompare(String(b.product.producto || '')));
  return scored.slice(0, limit);
}

function renderProductSuggestions(inputId, boxId, selectFnName, opts = {}) {
  const input = document.getElementById(inputId);
  const box = document.getElementById(boxId);
  if (!input || !box) return;
  const raw = input.value.trim();
  if (!raw) {
    hideSuggestionBox(boxId);
    return;
  }

  const matches = findProductSuggestions(raw, 8, opts);
  if (!matches.length) {
    hideSuggestionBox(boxId);
    return;
  }

  const allowInlineEdit = selectFnName !== 'selectComboProductChip';
  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  box.innerHTML = matches.map(({ product: p, matchedAlias }) => {
    const st = getEffectiveInvStock(p);
    const isCombo = isInvCombo(p);
    const stockMeta = isCombo ? `🎁 ${st} disp.` : `Stock: ${st} u.`;
    const costoNum = isCombo
      ? (Number(p.costo) > 0 ? Number(p.costo) : computeComboCost(p))
      : (Number(p.costo) || 0);
    const ventaNum = Number(p.venta) || 0;
    const salePillHtml = ventaNum > 0
      ? `<span class="prod-suggest-price is-sale">Venta: ${fmtMoney(ventaNum)}</span>`
      : `<span class="prod-suggest-warn">⚠️ Sin venta</span>`;
    const costPillHtml = costoNum > 0
      ? `<span class="prod-suggest-price is-cost">Compra: ${fmtMoney(costoNum)}</span>`
      : `<span class="prod-suggest-warn">⚠️ Sin costo</span>`;
    const aliasMeta = matchedAlias ? ` · 🏷️ ${matchedAlias}` : '';
    const thumbSrc = getInvThumbSrc(p);
    const jsCode = escJs(p.codigo);
    const jsInputId = escJs(inputId);
    const selectPrefix = opts.prefixArg ? `'${escJs(opts.prefixArg)}', ` : '';

    return `
      <div class="prod-suggest-row">
        <button type="button" class="prod-suggest-main" data-prod-code="${escapeAttr(p.codigo)}" onclick="${selectFnName}(${selectPrefix}'${jsCode}')">
          ${thumbSrc
            ? `<img src="${thumbSrc}" class="prod-suggest-thumb" alt="${escapeAttr(p.producto)}" />`
            : `<span class="prod-suggest-placeholder">${isCombo ? '🎁' : '📦'}</span>`
          }
          <span class="prod-suggest-info">
            <span class="prod-suggest-title">${escapeAttr(p.codigo)} · ${escapeAttr(p.producto)}${isCombo ? '<span class="prod-suggest-combo-tag">COMBO</span>' : ''}</span>
            <span class="prod-suggest-meta">${escapeAttr(stockMeta)}${escapeAttr(aliasMeta)}</span>
            <span class="prod-suggest-prices">${salePillHtml}${costPillHtml}</span>
          </span>
        </button>
        ${allowInlineEdit ? `<button type="button" class="prod-suggest-edit-btn" onclick="event.stopPropagation(); openProductModalFromOp('${jsInputId}', '${jsCode}')" title="Editar este producto en Stock">✏️</button>` : ''}
      </div>
    `;
  }).join('');
  box.style.display = 'flex';
}

function selectMovProductChip(codigo) {
  addCartItem(codigo);
}

function selectEditOpProductChip(codigo) {
  addEditOpCartItem(codigo);
}

function selectComboProductChip(codigo) {
  addComboComponentRow(codigo);
}

function selectQuickProductChip(codigo) {
  addQuickSingleProduct(codigo);
}

function selectBatchProductChip(uid, codigo) {
  addBatchOpProduct(uid, codigo);
}

function selectExtraOpProductChip(uid, codigo) {
  addMovExtraOpProduct(uid, codigo);
}

function dispatchProductPickerSelection(mode, codigo) {
  if (mode === 'combo') addComboComponentRow(codigo);
  else if (mode === 'edit-op') addEditOpCartItem(codigo);
  else if (mode === 'quick') addQuickSingleProduct(codigo);
  else if (typeof mode === 'string' && mode.startsWith('batch:')) addBatchOpProduct(mode.slice(6), codigo);
  else if (typeof mode === 'string' && mode.startsWith('extra:')) addMovExtraOpProduct(mode.slice(6), codigo);
  else addCartItem(codigo);
}

function handleProductPickerKeydown(e, inputId, boxId, fallbackAddFn, mode = 'mov') {
  if (!e || e.key !== 'Enter') return;
  e.preventDefault();
  e.stopPropagation();

  const input = document.getElementById(inputId);
  const raw = (input?.value || '').trim();
  if (!raw) return;

  const opts = { excludeCombos: mode === 'combo' };
  const code = raw.split('|')[0].trim().toUpperCase();
  const exact = db.inv.find(p => (!opts.excludeCombos || !isInvCombo(p)) && String(p.codigo || '').toUpperCase() === code);
  if (exact) {
    dispatchProductPickerSelection(mode, exact.codigo);
    return;
  }

  const matches = findProductSuggestions(raw, 1, opts);
  if (matches.length) {
    dispatchProductPickerSelection(mode, matches[0].codigo);
    return;
  }

  if (typeof fallbackAddFn === 'function') fallbackAddFn();
}

function handleProductQtyKeydown(e, fallbackAddFn) {
  if (!e || e.key !== 'Enter') return;
  e.preventDefault();
  e.stopPropagation();
  if (typeof fallbackAddFn === 'function') fallbackAddFn();
}

function computeOpBalanceSummary({ tipo, cliente, monto = 0, abonoParcial = 0 }) {
  const normTipo = normalizeOpType(tipo);
  const rawCli = (cliente || '').trim();
  const isAnon = !rawCli || isAnonymousClientName(rawCli);
  const { matched, matchCount } = isAnon ? { matched: null, matchCount: 0 } : findLiveClientMatchInfo(rawCli);
  const deudaPrevia = matched ? getClientBalance(matched) : 0;
  const montoOp = Math.max(0, Number(monto) || 0);
  const abonoInput = Math.max(0, Number(abonoParcial) || 0);

  let abonoSolicitado = 0;
  let abonoAplicado = 0;
  let saldoRestante = deudaPrevia;
  let sobrante = 0;
  let subtotal = deudaPrevia;

  if (normTipo === 'ABONO / PAGO') {
    abonoSolicitado = montoOp;
    abonoAplicado = Math.min(montoOp, deudaPrevia);
    sobrante = Math.max(0, montoOp - deudaPrevia);
    saldoRestante = Math.max(0, deudaPrevia - abonoAplicado);
  } else if (normTipo === 'VENTA A CREDITO') {
    subtotal = deudaPrevia + montoOp;
    abonoSolicitado = abonoInput;
    abonoAplicado = Math.min(abonoInput, subtotal);
    sobrante = Math.max(0, abonoInput - subtotal);
    saldoRestante = Math.max(0, subtotal - abonoAplicado);
  } else if (normTipo === 'VENTA CONTADO') {
    abonoSolicitado = abonoInput;
    abonoAplicado = Math.min(abonoInput, deudaPrevia);
    sobrante = Math.max(0, abonoInput - deudaPrevia);
    saldoRestante = Math.max(0, deudaPrevia - abonoAplicado);
  }

  return {
    normTipo,
    isAnon,
    hasClient: !isAnon,
    matched,
    matchCount,
    clientLabel: matched ? `${matched.barberia} | ${matched.barbero}` : rawCli.toUpperCase(),
    deudaPrevia,
    montoOp,
    subtotal,
    abonoSolicitado,
    abonoAplicado,
    saldoRestante,
    sobrante
  };
}

function fillClientPendingDebtIntoAbono() {
  const cliInput = document.getElementById('mov-cliente-search');
  const abonoInput = document.getElementById('mov-abono-parcial');
  if (!cliInput || !abonoInput) return;
  const { matched } = findLiveClientMatchInfo(cliInput.value.trim());
  if (!matched) return;
  const deuda = getClientBalance(matched);
  abonoInput.value = deuda > 0 ? deuda : 0;
  updateMovClientBalanceNotice();
}

function updateAbonoParcialVisibility() {
  const tipoEl = document.getElementById('mov-tipo');
  const abonoParcialGroup = document.getElementById('abono-parcial-group');
  const abonoLabel = document.getElementById('mov-abono-parcial-label');
  const fillBtn = document.getElementById('btn-fill-deuda-previa');
  if (!tipoEl || !abonoParcialGroup) return;

  const tipo = normalizeOpType(tipoEl.value);
  const rawCli = (document.getElementById('mov-cliente-search')?.value || '').trim();
  const { matched } = (!rawCli || isAnonymousClientName(rawCli)) ? { matched: null } : findLiveClientMatchInfo(rawCli);
  const deudaActual = matched ? getClientBalance(matched) : 0;
  const hasRealClient = Boolean(rawCli && !isAnonymousClientName(rawCli));

  if (tipo === 'VENTA A CREDITO') {
    abonoParcialGroup.style.display = 'block';
    if (abonoLabel) abonoLabel.textContent = 'Abono / Entrega simultánea ($ - opcional)';
    if (fillBtn) {
      if (deudaActual > 0) {
        fillBtn.style.display = 'inline-block';
        fillBtn.textContent = `⚡ Saldar deuda (${fmtMoney(deudaActual)})`;
      } else {
        fillBtn.style.display = 'none';
      }
    }
  } else if (tipo === 'VENTA CONTADO' && hasRealClient) {
    abonoParcialGroup.style.display = 'block';
    if (abonoLabel) abonoLabel.textContent = 'Abono a deuda previa ($ - opcional)';
    if (fillBtn) {
      if (deudaActual > 0) {
        fillBtn.style.display = 'inline-block';
        fillBtn.textContent = `⚡ Saldar deuda (${fmtMoney(deudaActual)})`;
      } else {
        fillBtn.style.display = 'none';
      }
    }
  } else {
    abonoParcialGroup.style.display = 'none';
    if (fillBtn) fillBtn.style.display = 'none';
  }
}

function updateMovClientBalanceNotice() {
  const noticeEl = document.getElementById('mov-abono-notice');
  if (!noticeEl) return;

  const tipoEl = document.getElementById('mov-tipo');
  const cliInput = document.getElementById('mov-cliente-search');
  if (!tipoEl || !cliInput) {
    noticeEl.style.display = 'none';
    return;
  }

  const rawCli = cliInput.value.trim();
  if (!rawCli || isAnonymousClientName(rawCli)) {
    noticeEl.style.display = 'none';
    noticeEl.textContent = '';
    return;
  }

  const monto = Number(document.getElementById('mov-monto')?.value) || 0;
  const abonoParcial = Number(document.getElementById('mov-abono-parcial')?.value) || 0;
  const s = computeOpBalanceSummary({
    tipo: tipoEl.value,
    cliente: rawCli,
    monto,
    abonoParcial
  });

  if (!s.matched) {
    const newTier = getClientTierMeta('COBRE');
    let msg = `ℹ️ Cliente sin registro previo (Nivel ${newTier.label}, tope ${fmtMoney(newTier.limit)} · deuda actual: $0).`;
    if (s.normTipo === 'VENTA A CREDITO' && (s.montoOp > 0 || s.abonoSolicitado > 0)) {
      msg = `ℹ️ Cliente nuevo (Nivel ${newTier.label}, tope ${fmtMoney(newTier.limit)}) · Venta crédito: ${fmtMoney(s.montoOp)} · Abono aplicado: ${fmtMoney(s.abonoAplicado)} → Saldo restante: ${fmtMoney(s.saldoRestante)}.`;
      if (s.montoOp > newTier.limit) {
        msg = `⛔ EXCEDE TOPE DE CRÉDITO (${newTier.label}: ${fmtMoney(newTier.limit)}). Venta de ${fmtMoney(s.montoOp)} excede por ${fmtMoney(s.montoOp - newTier.limit)}. Usá VENTA CONTADO.`;
        noticeEl.className = 'inline-alert inline-alert-error';
        noticeEl.textContent = msg;
        noticeEl.style.display = 'block';
        return;
      }
      if (s.sobrante > 0) msg += ` Deuda saldada en $0. Sobrante de ${fmtMoney(s.sobrante)}.`;
    }
    noticeEl.className = 'inline-alert inline-alert-warn';
    noticeEl.textContent = msg;
    noticeEl.style.display = 'block';
    return;
  }

  const tier = getClientTierMeta(s.matched);
  const creditCheck = checkCreditLimitForOperation({
    client: s.matched,
    rawCliente: rawCli,
    tipo: s.normTipo,
    montoVenta: s.montoOp
  });

  const multiHint = s.matchCount > 1 ? ` (Hay ${s.matchCount} coincidencias: elegí de la lista)` : '';
  let msg = '';

  if (s.normTipo === 'PEDIDO') {
    msg = s.deudaPrevia > 0
      ? `📦 ${s.clientLabel} — Deuda actual: ${fmtMoney(s.deudaPrevia)} / Tope ${tier.label}: ${fmtMoney(tier.limit)}${s.montoOp > 0 ? ` · Pedido estimado: ${fmtMoney(s.montoOp)}` : ''}.${multiHint}`
      : `✅ ${s.clientLabel} — Sin deuda actual ($0 · Tope ${tier.label}: ${fmtMoney(tier.limit)})${s.montoOp > 0 ? ` · Pedido estimado: ${fmtMoney(s.montoOp)}` : ''}.${multiHint}`;
    noticeEl.className = s.deudaPrevia === 0 ? 'inline-alert inline-alert-success' : 'inline-alert inline-alert-warn';
    noticeEl.textContent = msg;
    noticeEl.style.display = 'block';
    return;
  }

  if (s.normTipo === 'ABONO / PAGO') {
    if (s.montoOp === 0) {
      msg = s.deudaPrevia === 0
        ? `✅ ${s.clientLabel} — Sin deuda actual ($0, al día · Nivel ${tier.label}).${multiHint}`
        : `💳 ${s.clientLabel} — Deuda actual: ${fmtMoney(s.deudaPrevia)} / ${fmtMoney(tier.limit)} (Nivel ${tier.label}).${multiHint}`;
    } else if (s.sobrante > 0) {
      msg = `✅ ${s.clientLabel} — Deuda anterior: ${fmtMoney(s.deudaPrevia)} · Abono ingresado: ${fmtMoney(s.montoOp)} (aplicado: ${fmtMoney(s.abonoAplicado)}) → Deuda saldada en $0. Sobrante de ${fmtMoney(s.sobrante)}.${multiHint}`;
    } else {
      msg = `💳 ${s.clientLabel} — Deuda anterior: ${fmtMoney(s.deudaPrevia)} · Abono aplicado: ${fmtMoney(s.abonoAplicado)} → Saldo restante: ${fmtMoney(s.saldoRestante)}.${multiHint}`;
    }
  } else if (s.normTipo === 'VENTA CONTADO') {
    if (s.montoOp === 0 && s.abonoSolicitado === 0) {
      msg = s.deudaPrevia === 0
        ? `✅ ${s.clientLabel} — Sin deuda actual ($0, al día · Nivel ${tier.label}).${multiHint}`
        : `💳 ${s.clientLabel} — Deuda actual: ${fmtMoney(s.deudaPrevia)} / ${fmtMoney(tier.limit)} (Nivel ${tier.label}).${multiHint}`;
    } else {
      const totalHoy = s.montoOp + s.abonoAplicado;
      msg = `💳 ${s.clientLabel} — Deuda anterior: ${fmtMoney(s.deudaPrevia)} · Compra contado: ${fmtMoney(s.montoOp)} · Abono aplicado: ${fmtMoney(s.abonoAplicado)} → Saldo restante: ${fmtMoney(s.saldoRestante)} (Total entregado hoy: ${fmtMoney(totalHoy)}).`;
      if (s.sobrante > 0) msg += ` Deuda saldada en $0. Sobrante de ${fmtMoney(s.sobrante)}.`;
      msg += multiHint;
    }
  } else if (s.normTipo === 'VENTA A CREDITO') {
    if (creditCheck.blocked) {
      noticeEl.className = 'inline-alert inline-alert-error';
      noticeEl.textContent = creditCheck.message + multiHint;
      noticeEl.style.display = 'block';
      return;
    }
    if (s.montoOp === 0 && s.abonoSolicitado === 0) {
      msg = s.deudaPrevia === 0
        ? `✅ ${s.clientLabel} — Sin deuda actual ($0 · Tope ${tier.label}: ${fmtMoney(tier.limit)}).${multiHint}`
        : `💳 ${s.clientLabel} — Deuda actual: ${fmtMoney(s.deudaPrevia)} / ${fmtMoney(tier.limit)} (Nivel ${tier.label}).${multiHint}`;
    } else {
      msg = `💳 ${s.clientLabel} (${tier.label} · Tope ${fmtMoney(tier.limit)}) — Deuda: ${fmtMoney(s.deudaPrevia)} + Crédito: ${fmtMoney(s.montoOp)} = ${fmtMoney(s.subtotal)} · Abono: ${fmtMoney(s.abonoAplicado)} → Saldo: ${fmtMoney(s.saldoRestante)}.`;
      if (s.sobrante > 0) msg += ` Deuda saldada en $0. Sobrante de ${fmtMoney(s.sobrante)}.`;
      msg += multiHint;
    }
  }

  noticeEl.className = (s.saldoRestante === 0 && s.sobrante === 0)
    ? 'inline-alert inline-alert-success'
    : 'inline-alert inline-alert-warn';
  noticeEl.textContent = msg;
  noticeEl.style.display = 'block';
}

function resolveMatchedClientForEdit(rawCli) {
  const clean = String(rawCli || '').trim();
  if (!clean || isAnonymousClientName(clean)) return null;
  const exact = findClientByComposite(clean);
  if (exact) return exact;
  const info = findLiveClientMatchInfo(clean);
  if (info.matched && (info.exact || info.matchCount === 1)) return info.matched;
  return null;
}

function updateMovClientEditBtn() {
  const btn = document.getElementById('mov-edit-client-btn');
  const inp = document.getElementById('mov-cliente-search');
  if (!btn || !inp) return;
  const matched = resolveMatchedClientForEdit(inp.value);
  if (matched) {
    btn.style.display = 'inline-flex';
    btn.title = `Editar datos de ${matched.barberia}${matched.barbero ? ' · ' + matched.barbero : ''} sin salir de Operaciones`;
  } else {
    btn.style.display = 'none';
  }
}

function openEditClientFromOpInput(inputId) {
  const inp = document.getElementById(inputId);
  const matched = inp ? resolveMatchedClientForEdit(inp.value) : null;
  if (!matched) {
    showToast('Seleccioná un cliente registrado para editarlo');
    return;
  }
  returnNewClientToSaleForm = false;
  returnEditedClientContext = { targetInputId: inputId };
  openClientModal(matched.id);
}

function stepPickerQty(inputId, delta) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const next = Math.max(1, Math.round((Number(inp.value) || 1) + delta));
  inp.value = next;
}

function resolveProductFromInputText(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const code = text.split('|')[0].trim().toUpperCase();
  const byCode = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === code);
  if (byCode) return byCode;
  const matches = findProductSuggestions(text, 2);
  if (matches.length === 1) return matches[0].product;
  return null;
}

function updateOpProductEditBtn(inputId, btnId) {
  const inp = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (!inp || !btn) return;
  const prod = resolveProductFromInputText(inp.value);
  if (prod) {
    btn.style.display = 'inline-flex';
    btn.title = `Editar ${prod.producto} (${prod.codigo}) en Stock`;
  } else {
    btn.style.display = 'none';
  }
}

function onOpProductSearchInput(inputId, boxId, selectFnName, editBtnId, prefixArg = '') {
  if (productSearchDebounceTimers[boxId]) {
    clearTimeout(productSearchDebounceTimers[boxId]);
  }
  productSearchDebounceTimers[boxId] = setTimeout(() => {
    delete productSearchDebounceTimers[boxId];
    renderProductSuggestions(inputId, boxId, selectFnName, prefixArg ? { prefixArg } : {});
    if (editBtnId) updateOpProductEditBtn(inputId, editBtnId);
  }, 85);
}

function onComboProductSearchInput(inputId, boxId, selectFnName) {
  if (productSearchDebounceTimers[boxId]) {
    clearTimeout(productSearchDebounceTimers[boxId]);
  }
  productSearchDebounceTimers[boxId] = setTimeout(() => {
    delete productSearchDebounceTimers[boxId];
    renderProductSuggestions(inputId, boxId, selectFnName, { excludeCombos: true });
  }, 85);
}

function openProductModalFromOp(sourceContext = 'prod-pick-search', codigo = null) {
  const isAutoAddSource = !codigo && (
    sourceContext === 'prod-pick-search' ||
    sourceContext === 'edit-op-prod-search' ||
    sourceContext === 'quick-prod-pick-search' ||
    (typeof sourceContext === 'string' && (sourceContext.startsWith('batch-prod-') || sourceContext.startsWith('extra-prod-')))
  );
  returnProductModalContext = {
    sourceContext,
    autoAddCreated: isAutoAddSource
  };
  openProductModal(codigo);
  if (!codigo) {
    const srcEl = document.getElementById(sourceContext);
    const typed = (srcEl?.value || '').trim();
    if (typed && !/^(?:ART|CMB)-\d+$/i.test(typed)) {
      const nameEl = document.getElementById('prod-nombre');
      if (nameEl) nameEl.value = typed.toUpperCase();
    }
  }
}

function openEditProductFromOpInput(inputId) {
  const inp = document.getElementById(inputId);
  const prod = inp ? resolveProductFromInputText(inp.value) : null;
  if (!prod) {
    showToast('Buscá o elegí un artículo válido para editar');
    return;
  }
  openProductModalFromOp(inputId, prod.codigo);
}

function openClientModalFromSale() {
  returnEditedClientContext = null;
  returnNewClientToSaleForm = true;
  openClientModal(null);
  const rawTyped = (document.getElementById('mov-cliente-search')?.value || '').trim();
  if (rawTyped && !isAnonymousClientName(rawTyped)) {
    if (rawTyped.includes('|')) {
      const parts = rawTyped.split('|');
      document.getElementById('cli-barberia').value = (parts[0] || '').trim();
      document.getElementById('cli-barbero').value = (parts[1] || '').trim();
    } else {
      document.getElementById('cli-barberia').value = rawTyped;
    }
  }
}

function resetMovementForm() {
  const form = document.getElementById('mov-form');
  if (form) form.reset();
  currentCart = [];
  renderCart();
  lastDetectedOrder = null;
  if (document.getElementById('mov-fecha')) document.getElementById('mov-fecha').value = todayISO();
  if (document.getElementById('mov-tipo')) document.getElementById('mov-tipo').value = 'VENTA A CREDITO';
  if (document.getElementById('mov-order-marca')) document.getElementById('mov-order-marca').value = 'AUTO';
  if (document.getElementById('mov-invoice-select')) document.getElementById('mov-invoice-select').value = '';
  if (document.getElementById('mov-invoice-info')) document.getElementById('mov-invoice-info').style.display = 'none';
  if (document.getElementById('mov-stock-impact-preview')) document.getElementById('mov-stock-impact-preview').style.display = 'none';
  if (document.getElementById('mov-cliente-search')) document.getElementById('mov-cliente-search').value = '';
  if (document.getElementById('prod-pick-search')) document.getElementById('prod-pick-search').value = '';
  if (document.getElementById('prod-pick-qty')) document.getElementById('prod-pick-qty').value = 1;
  if (document.getElementById('mov-monto')) document.getElementById('mov-monto').value = '';
  if (document.getElementById('mov-medio')) document.getElementById('mov-medio').value = 'EFECTIVO';
  if (document.getElementById('mov-abono-parcial')) document.getElementById('mov-abono-parcial').value = '';
  if (document.getElementById('mov-detalle')) document.getElementById('mov-detalle').value = '';
  if (document.getElementById('mov-obs')) document.getElementById('mov-obs').value = '';
  if (document.getElementById('voice-input')) document.getElementById('voice-input').value = '';
  movExtraOps = [];
  renderMovExtraOpsList();
  const banner = document.getElementById('detected-order-banner');
  if (banner) banner.style.display = 'none';
  dismissQuickSinglePreview();
  toggleProductPicker();
  hideMovClientAlert();
  updateMovClientBalanceNotice();
  updateMovClientEditBtn();
  updateOpProductEditBtn('prod-pick-search', 'mov-edit-prod-btn');
  hideSuggestionBox('mov-client-suggestions');
  hideSuggestionBox('prod-pick-suggestions');
}

/* --- CARRITO DE PRODUCTOS, IMPACTO EN STOCK Y PAGO A FACTURAS --- */
function populateMovInvoiceSelect(preselectId = '') {
  const sel = document.getElementById('mov-invoice-select');
  if (!sel) return;
  const prevVal = preselectId || sel.value || '';
  const pendingInvoices = (db.invoices || [])
    .map(inv => {
      normalizeInvoiceRecord(inv);
      const monto = Math.max(0, Number(inv.monto) || 0);
      const pagado = Math.max(0, Number(inv.montoPagado) || 0);
      const saldo = Math.max(0, monto - pagado);
      return { inv, saldo };
    })
    .filter(({ inv, saldo }) => inv.condicion === 'CREDITO' && saldo > 0)
    .sort((a, b) => (a.inv.fecha || '').localeCompare(b.inv.fecha || ''));

  if (!pendingInvoices.length) {
    sel.innerHTML = `<option value="">No hay facturas a crédito con saldo pendiente</option>`;
    sel.value = '';
    return;
  }

  sel.innerHTML = `<option value="">Seleccioná la factura a abonar...</option>` +
    pendingInvoices.map(({ inv, saldo }) => {
      const meta = getInvoiceBrandMeta(inv.empresa) || INVOICE_BRANDS.OTRA;
      return `<option value="${escapeAttr(inv.id)}">${escapeAttr(meta.label)} · N° ${escapeAttr(inv.numero || '-')} · ${escapeAttr(inv.cliente || '-')} (Saldo: ${fmtMoney(saldo)})</option>`;
    }).join('');

  if (prevVal && pendingInvoices.some(({ inv }) => inv.id === prevVal)) {
    sel.value = prevVal;
  } else if (pendingInvoices.length === 1) {
    sel.value = pendingInvoices[0].inv.id;
  }
}

function onMovInvoiceSelectChange() {
  const sel = document.getElementById('mov-invoice-select');
  const infoEl = document.getElementById('mov-invoice-info');
  if (!sel || !infoEl) return;

  const inv = (db.invoices || []).find(x => x.id === sel.value);
  if (!inv) {
    infoEl.style.display = 'none';
    infoEl.innerHTML = '';
    return;
  }

  normalizeInvoiceRecord(inv);
  const meta = getInvoiceBrandMeta(inv.empresa) || INVOICE_BRANDS.OTRA;
  const total = Math.max(0, Number(inv.monto) || 0);
  const pagado = Math.max(0, Number(inv.montoPagado) || 0);
  const saldo = Math.max(0, total - pagado);

  infoEl.className = 'field-hint-box';
  infoEl.style.display = 'block';
  infoEl.innerHTML = `
    <div><strong>${escapeAttr(meta.label)}</strong> · N° ${escapeAttr(inv.numero || '-')} · ${escapeAttr(inv.cliente || '-')} (${escapeAttr(formatDateDMY(inv.fecha || ''))})</div>
    <div>Total: <strong>${fmtMoney(total)}</strong> · Abonado: <strong class="text-green">${fmtMoney(pagado)}</strong> · Saldo pendiente: <strong class="text-amber">${fmtMoney(saldo)}</strong></div>
  `;

  const montoEl = document.getElementById('mov-monto');
  const detalleEl = document.getElementById('mov-detalle');
  if (montoEl) montoEl.value = saldo;
  if (detalleEl && (!detalleEl.value.trim() || detalleEl.value.startsWith('Pago factura '))) {
    detalleEl.value = `Pago factura ${meta.label} N° ${inv.numero || inv.id}`;
  }
}

function payInvoiceInOperations(invoiceId) {
  const inv = (db.invoices || []).find(x => x.id === invoiceId);
  if (!inv) return;
  normalizeInvoiceRecord(inv);
  const saldo = Math.max(0, (Number(inv.monto) || 0) - (Number(inv.montoPagado) || 0));
  if (saldo <= 0) {
    showToast('Esta factura ya está pagada por completo');
    return;
  }

  switchTab('movimientos');
  const tipoEl = document.getElementById('mov-tipo');
  if (tipoEl) tipoEl.value = 'PAGO FACTURA';
  toggleProductPicker();
  populateMovInvoiceSelect(invoiceId);
  const sel = document.getElementById('mov-invoice-select');
  if (sel) sel.value = invoiceId;
  onMovInvoiceSelectChange();
  const montoEl = document.getElementById('mov-monto');
  if (montoEl) {
    montoEl.value = saldo;
    montoEl.focus();
  }
  const formEl = document.getElementById('mov-form');
  if (formEl && typeof formEl.scrollIntoView === 'function') {
    formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  showToast(`🧾 Listo para abonar factura ${inv.numero || ''}`);
}

function onMovMontoManualInput() {
  updateMovClientBalanceNotice();
  renderMovStockImpactPreview();
}

function renderMovStockImpactPreview() {
  const box = document.getElementById('mov-stock-impact-preview');
  if (!box) return;
  const tipo = normalizeOpType(document.getElementById('mov-tipo')?.value || '');
  if (!currentCart.length || tipo === 'ABONO / PAGO' || tipo === 'PAGO FACTURA') {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }

  const isPedido = tipo === 'PEDIDO';
  const rowsHtml = currentCart.map(item => {
    const prod = (db.inv || []).find(p => String(p.codigo || '').toUpperCase() === String(item.codigo || '').toUpperCase());
    if (!prod) {
      return `<div><strong>${escapeAttr(item.producto)}</strong>: sin coincidencia en Stock</div>`;
    }
    const currentStock = getEffectiveInvStock(prod);
    const nextStock = currentStock - (Number(item.qty) || 0);
    const cls = nextStock < 0 ? 'text-red' : (nextStock <= 3 ? 'text-amber' : 'text-green');
    const thumbSrc = getInvThumbSrc(prod);
    const imgHtml = thumbSrc ? `<img src="${thumbSrc}" class="mov-impact-thumb" alt="${escapeAttr(prod.producto)}" />` : `<span>📦</span>`;
    if (isPedido) {
      return `<div class="mov-impact-item-row">${imgHtml}<span><strong>${escapeAttr(prod.producto)}</strong>: stock actual <strong>${currentStock} u.</strong> → proyectado al entregar: <strong class="${cls}">${nextStock} u.</strong></span></div>`;
    }
    return `<div class="mov-impact-item-row">${imgHtml}<span><strong>${escapeAttr(prod.producto)}</strong>: stock actual <strong>${currentStock} u.</strong> → tras operación: <strong class="${cls}">${nextStock} u.</strong></span></div>`;
  }).join('');

  const rawMonto = document.getElementById('mov-monto')?.value;
  const profitMetrics = computeOperationProfitMetrics({
    tipo,
    items: currentCart,
    monto: rawMonto !== undefined && rawMonto !== '' ? Number(rawMonto) : null
  });
  const profitHtml = renderOperationProfitSummaryHtml(profitMetrics);

  box.className = 'field-hint-box';
  box.style.display = 'block';
  box.innerHTML = `
    <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.04em; color:#93c5fd; font-weight:700; margin-bottom:4px;">Impacto inmediato en Stock</div>
    ${rowsHtml}
    ${profitHtml}
  `;
}

function toggleProductPicker() {
  const tipo = normalizeOpType(document.getElementById('mov-tipo').value);
  const isAbono = tipo === 'ABONO / PAGO';
  const isPedido = tipo === 'PEDIDO';
  const isPagoFactura = tipo === 'PAGO FACTURA';
  const isContado = tipo === 'VENTA CONTADO';

  document.getElementById('product-picker-box').style.display = (isAbono || isPagoFactura) ? 'none' : 'block';
  const orderMarcaGroup = document.getElementById('mov-order-marca-group');
  if (orderMarcaGroup) orderMarcaGroup.style.display = isPedido ? 'block' : 'none';

  const invPickerGroup = document.getElementById('mov-invoice-picker-group');
  if (invPickerGroup) invPickerGroup.style.display = isPagoFactura ? 'block' : 'none';

  const cliWrap = document.getElementById('mov-client-wrap');
  if (cliWrap) cliWrap.style.display = isPagoFactura ? 'none' : 'block';

  updateAbonoParcialVisibility();

  if (isPagoFactura) {
    populateMovInvoiceSelect();
    onMovInvoiceSelectChange();
    const noticeEl = document.getElementById('mov-abono-notice');
    if (noticeEl) noticeEl.style.display = 'none';
    hideMovClientAlert();
  } else {
    const cliInput = document.getElementById('mov-cliente-search');
    const cliLabel = document.getElementById('mov-cliente-label');
    if (cliInput && cliLabel) {
      cliInput.required = false;
      if (isContado) {
        cliLabel.textContent = 'Cliente (Opcional — vacío = Venta Rápida / Consumidor Final)';
        cliInput.placeholder = 'Opcional: dejá vacío o elegí un cliente...';
      } else {
        cliLabel.textContent = 'Cliente (Barbería — Barbero) *';
        cliInput.placeholder = 'Seleccioná o creá un cliente...';
      }
    }
    hideMovClientAlert();
    updateMovClientBalanceNotice();
  }
  renderMovStockImpactPreview();
}

function fillConsumidorFinal() {
  const tipoEl = document.getElementById('mov-tipo');
  if (tipoEl && normalizeOpType(tipoEl.value) !== 'VENTA CONTADO') {
    tipoEl.value = 'VENTA CONTADO';
    toggleProductPicker();
  }
  const cliInput = document.getElementById('mov-cliente-search');
  if (cliInput) {
    cliInput.value = CONSUMIDOR_FINAL_COMPOSITE;
  }
  hideMovClientAlert();
  hideSuggestionBox('mov-client-suggestions');
  updateAbonoParcialVisibility();
  updateMovClientBalanceNotice();
  updateMovClientEditBtn();
  showToast('⚡ Listo: Venta Rápida / Consumidor Final');
}

function addCartItem(forcedCode = null) {
  const searchEl = document.getElementById('prod-pick-search');
  const qtyEl = document.getElementById('prod-pick-qty');
  const raw = (forcedCode || searchEl?.value || '').trim();
  const qty = Math.max(1, Number(qtyEl?.value) || 1);
  if (!raw) return;

  const code = raw.split('|')[0].trim().toUpperCase();
  let prod = db.inv.find(p => String(p.codigo || '').toUpperCase() === code);
  if (!prod) {
    const matches = findProductSuggestions(raw, 1);
    if (matches.length) prod = matches[0].product;
  }
  if (!prod) return showToast('Seleccioná un producto válido de la lista');

  const existing = currentCart.find(x => x.codigo === prod.codigo);
  if (existing) existing.qty += qty;
  else currentCart.push({ codigo: prod.codigo, producto: prod.producto, qty, precio: Number(prod.venta) || 0 });

  if (searchEl) searchEl.value = '';
  if (qtyEl) qtyEl.value = 1;
  updateOpProductEditBtn('prod-pick-search', 'mov-edit-prod-btn');
  hideSuggestionBox('prod-pick-suggestions');
  renderCart();
  if (searchEl) searchEl.focus();
}

function removeCartItem(idx) {
  currentCart.splice(idx, 1);
  if (!currentCart.length) {
    const montoEl = document.getElementById('mov-monto');
    const detEl = document.getElementById('mov-detalle');
    if (montoEl) montoEl.value = '';
    if (detEl) detEl.value = '';
    updateMovClientBalanceNotice();
  }
  renderCart();
}

function syncCartTotalsToMovForm() {
  if (!currentCart.length) return;
  let total = 0;
  const details = [];
  currentCart.forEach(item => {
    const qty = Math.max(1, Number(item.qty) || 1);
    const precio = Math.max(0, Number(item.precio) || 0);
    total += qty * precio;
    details.push(`${qty}x ${item.producto}`);
  });
  const montoEl = document.getElementById('mov-monto');
  const detEl = document.getElementById('mov-detalle');
  if (montoEl) montoEl.value = total;
  if (detEl) detEl.value = details.join(', ');
  updateMovClientBalanceNotice();
  renderMovStockImpactPreview();
}

function changeCartItemQty(idx, delta) {
  const item = currentCart[idx];
  if (!item) return;
  item.qty = Math.max(1, Math.round((Number(item.qty) || 1) + delta));
  renderCart();
}

function setCartItemQty(idx, rawVal, commit = false) {
  const item = currentCart[idx];
  if (!item) return;
  const parsed = Math.round(Number(rawVal));
  if (!commit && (!Number.isFinite(parsed) || parsed < 1)) return;
  item.qty = Math.max(1, Number.isFinite(parsed) ? parsed : 1);
  const subEl = document.getElementById(`cart-item-sub-${idx}`);
  if (subEl) subEl.textContent = fmtMoney(item.qty * (Number(item.precio) || 0));
  syncCartTotalsToMovForm();
  if (commit) renderCart();
}

function setCartItemPrice(idx, rawVal, commit = false) {
  const item = currentCart[idx];
  if (!item) return;
  const parsed = Number(rawVal);
  if (!commit && (!Number.isFinite(parsed) || parsed < 0)) return;
  item.precio = Math.max(0, Number.isFinite(parsed) ? parsed : 0);
  const subEl = document.getElementById(`cart-item-sub-${idx}`);
  if (subEl) subEl.textContent = fmtMoney((Number(item.qty) || 1) * item.precio);
  syncCartTotalsToMovForm();
  if (commit) renderCart();
}

function renderCart() {
  const list = document.getElementById('cart-items-list');
  if (!currentCart.length) {
    if (list) list.innerHTML = '';
    const montoEl = document.getElementById('mov-monto');
    const detEl = document.getElementById('mov-detalle');
    if (montoEl && !montoEl.value) montoEl.value = '';
    if (detEl && /^\d+x\s/.test(detEl.value)) detEl.value = '';
    renderMovStockImpactPreview();
    return;
  }

  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  list.innerHTML = currentCart.map((item, idx) => {
    const qty = Math.max(1, Number(item.qty) || 1);
    const precio = Math.max(0, Number(item.precio) || 0);
    const sub = qty * precio;
    const prod = (db.inv || []).find(p => String(p.codigo || '').toUpperCase() === String(item.codigo || '').toUpperCase());
    const safeCode = escapeAttr(item.codigo || '');
    const jsCode = escJs(prod ? prod.codigo : item.codigo || '');
    const thumbSrc = prod ? getInvThumbSrc(prod) : '';
    const stockLive = prod ? getEffectiveInvStock(prod) : null;
    const isCombo = prod ? isInvCombo(prod) : false;

    return `
      <div class="cart-item-card">
        <div class="cart-item-top">
          <button type="button" class="cart-item-thumb-btn" onclick="${thumbSrc && prod ? `openProductLightbox('${jsCode}')` : (prod ? `openProductModalFromOp('cart', '${jsCode}')` : '')}" title="${thumbSrc ? 'Ver foto ampliada' : (prod ? 'Editar / subir foto' : 'Producto')}">
            ${thumbSrc
              ? `<img src="${thumbSrc}" class="cart-item-thumb" alt="${escapeAttr(item.producto)}" />`
              : `<span class="cart-item-thumb-empty">${isCombo ? '🎁' : '📦'}</span>`
            }
          </button>
          <div class="cart-item-info">
            <div class="cart-item-title">${escapeAttr(item.producto)}</div>
            <div class="cart-item-meta">
              <span>${safeCode || 'Manual'}</span>
              ${stockLive !== null ? `<span>· Stock: <strong>${stockLive} u.</strong></span>` : ''}
            </div>
          </div>
          <div class="cart-item-head-actions">
            ${prod ? `<button type="button" class="cart-item-edit-btn" onclick="openProductModalFromOp('cart', '${jsCode}')" title="Editar datos, stock, precio o foto en Inventario">✏️</button>` : ''}
            <button type="button" class="cart-item-del-btn" onclick="removeCartItem(${idx})" title="Quitar de la operación">✕</button>
          </div>
        </div>
        <div class="cart-item-controls">
          <div class="cart-qty-stepper">
            <button type="button" class="cart-qty-btn" onclick="changeCartItemQty(${idx}, -1)" aria-label="Restar 1">−</button>
            <input type="number" min="1" step="1" class="cart-qty-input" value="${qty}" oninput="setCartItemQty(${idx}, this.value, false)" onchange="setCartItemQty(${idx}, this.value, true)" aria-label="Cantidad" />
            <button type="button" class="cart-qty-btn" onclick="changeCartItemQty(${idx}, 1)" aria-label="Sumar 1">+</button>
          </div>
          <label class="cart-price-field" title="Precio unitario en esta operación">
            <span>$</span>
            <input type="number" min="0" step="any" class="cart-price-input" value="${precio}" oninput="setCartItemPrice(${idx}, this.value, false)" onchange="setCartItemPrice(${idx}, this.value, true)" aria-label="Precio unitario" />
          </label>
          <strong class="cart-item-sub" id="cart-item-sub-${idx}">${fmtMoney(sub)}</strong>
        </div>
      </div>
    `;
  }).join('');

  syncCartTotalsToMovForm();
}

/* --- PROCESAMIENTO DE AUDIOS DE WHATSAPP Y TEXTO CON GEMINI + PARSER LOCAL --- */
function setupAudioDropzone() {
  const zone = document.getElementById('audio-dropzone');
  if (!zone) return;

  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(evtName => {
    zone.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });

  zone.addEventListener('dragover', () => zone.classList.add('drag-over'));
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', (e) => {
    zone.classList.remove('drag-over');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) {
      processWhatsAppAudioFile(files[0]);
    }
  });
}

function handleAudioFileSelect(e) {
  const file = e.target.files && e.target.files[0];
  if (file) {
    processWhatsAppAudioFile(file);
    e.target.value = '';
  }
}

function getAudioMimeType(file) {
  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.ogg') || name.endsWith('.opus')) return 'audio/ogg';
  if (name.endsWith('.mp3')) return 'audio/mp3';
  if (name.endsWith('.m4a') || name.endsWith('.mp4')) return 'audio/mp4';
  if (name.endsWith('.wav')) return 'audio/wav';
  if (name.endsWith('.aac')) return 'audio/aac';
  if (name.endsWith('.webm')) return 'audio/webm';
  return file.type || 'audio/ogg';
}

function buildSmartExtractionPrompt(extraText = '') {
  const cliList = db.clients.map(c => {
    const alias = (c.notas || '').trim();
    const aliasTag = alias ? ` [Ref/Apodo: ${alias.slice(0, 40)}]` : '';
    return `${c.barberia} | ${c.barbero} (${c.zona || 'Sin zona'})${aliasTag} — Deuda actual: $${getClientBalance(c)}`;
  }).join('; ');
  const invList = db.inv.map(p => `${p.codigo}: ${p.producto} ($${p.venta})`).join('; ');

  return `Sos el asistente administrativo de Rapibarbe (insumos de barbería en Argentina). Fecha de hoy: ${todayISO()}.
Analizá este audio o listado estructurado de ventas a crédito, ventas de contado, cobros, pedidos y tareas de Freddy y convertilo en una lista plana de operaciones individuales:
${extraText ? `"""\n${extraText}\n"""` : ''}

Clientes existentes (con su deuda actual): [${cliList}]
Productos en stock: [${invList}]
Alias frecuentes de WhatsApp/audio a considerar: "aster shei"/"after shei" = AFTER SHAVE ORIGINAL BLACK; "cuchilla seniur" = CUCHILLA PARA MAQUINA SENIOR WAHL; "pistola wmark" = SOPLADOR DE AIRE WMARK; "sacapelos" = QUITAPELO; "porta alsas" = PORTA ALZAS; "cliper" = CLIPPER; "cuello" = PAPEL DE CUELLO WMARK.

REGLAS CRÍTICAS DE DESGLOSE:
0. FORMATO PREFERIDO (1 LÍNEA = 1 OPERACIÓN SEPARADA POR "|"):
   - Si el texto viene en líneas tipo "CLIENTE | TIPO | PRODUCTOS | MONTO | PAGO | NOTA", respetá EXACTAMENTE 1 línea = 1 operación independiente. Si el mismo cliente aparece en 2 renglones (ej: un ABONO y un PEDIDO), devolvé 2 operaciones separadas con el mismo cliente.
1. IDENTIFICACIÓN DE CLIENTE, DEUDA ACTUAL Y FECHA:
   - Buscá coincidencia en "Clientes existentes" por barbería, barbero, apodo o zona (ej: si dice "PATRICIA | NELLY LINIER..." o solo "Nelly de Liniers", devolvé exactamente "BARBERIA | BARBERO" de la lista). Tené en cuenta su deuda actual para distinguir entre pagos a cuenta, cancelación de saldo y compras nuevas.
   - Si se menciona una fecha específica (ej: "ayer", "el 25/11", "2026-11-25"), convertila a formato ISO "YYYY-MM-DD" en el campo "fecha" (y en "fechaProgramada" si es TAREA). Si no se menciona fecha, usá "${todayISO()}".
2. VENTAS SIN NOMBRE DE CLIENTE (LISTADOS AL CONTADO):
   - Si en el audio o listado se mencionan artículos vendidos SIN decir a qué cliente/barbero se los vendió (ej: "se vendieron 3 capas a 15 mil, 2 cuchillas a 24 mil", o un listado suelto de artículos sin nombre), poné:
     "tipo": "VENTA CONTADO"
     "cliente": "${CONSUMIDOR_FINAL_COMPOSITE}"
   - Si son varios artículos sueltos sin cliente en un mismo listado de ventas de contado, podés generar una operación por ítem o agruparlos, vinculando el código ART-XXX en "items" si coincide con el stock para que descuente inventario automáticamente.
3. VENTAS CON ENTREGA PARCIAL / ABONO SIMULTÁNEO:
   - Si en una VENTA A CREDITO o VENTA CONTADO el cliente entrega o abona una parte en el acto (ej: "llevó $30.000 a crédito y entregó $10.000" o "compró $15.000 contado y además abonó $5.000 de su deuda anterior"), poné el monto total de la compra en "montoManual" y el monto entregado/abonado por separado en "abonoParcial".
   - Si en cambio hace solo un pago o abono puro de deuda anterior (sin compra nueva), usá tipo "ABONO / PAGO" con el monto en "montoManual" y "abonoParcial": 0.
4. Si un cliente deja SEÑA por un PEDIDO pendiente, generá:
   - Operación A: tipo "PEDIDO", montoManual: total, sena: seña.
   - Operación B: tipo "ABONO / PAGO" por el monto de la seña SOLO si no figura ya aparte como cobro del día.
5. Ignorá las líneas de resumen global como "TOTALES DEL DÍA", "Total cobrado hoy" o "Mercadería entregada hoy".
6. Si pide agendar un aviso de pago, grabar polo barbero o recordatorio para una fecha, usá tipo "TAREA".
7. Si el producto no coincide con un código ART-XXX del stock, dejá "items": [] y poné el total en "montoManual" y el detalle en "notas".

Devolvé ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "transcripcion": "resumen breve",
  "operaciones": [
    {
      "tipo": "VENTA CONTADO",
      "fecha": "${todayISO()}",
      "subtipoTarea": "AVISO PAGO",
      "fechaProgramada": "${todayISO()}",
      "cliente": "${CONSUMIDOR_FINAL_COMPOSITE}",
      "zona": "",
      "items": [],
      "montoManual": 0,
      "sena": 0,
      "abonoParcial": 0,
      "medio": "EFECTIVO",
      "notas": "detalle exacto de productos o concepto"
    }
  ]
}`;
}

async function getAvailableGeminiModels(apiKey) {
  const key = String(apiKey || '').trim();
  const preferred = [
    'gemini-3.5-flash-lite',
    'gemini-helium',
    'gemini-2.5-flash',
    'gemini-flash-latest'
  ];

  const prioritize = (list) => {
    const ordered = [];
    if (cachedGeminiModel && cachedGeminiModelListKey === key && (!list.length || list.includes(cachedGeminiModel))) {
      ordered.push(cachedGeminiModel);
    }
    preferred.forEach(p => { if ((!list.length || list.includes(p)) && !ordered.includes(p)) ordered.push(p); });
    list.filter(n => n.includes('flash-lite')).forEach(v => { if (!ordered.includes(v)) ordered.push(v); });
    list.forEach(v => { if (!ordered.includes(v)) ordered.push(v); });
    return ordered;
  };

  if (Array.isArray(cachedGeminiModelList) && cachedGeminiModelList.length && cachedGeminiModelListKey === key) {
    return prioritize(cachedGeminiModelList);
  }

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    if (!res.ok) return prioritize([]);
    const data = await res.json();
    const valid = (data.models || [])
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//, ''))
      .filter(name => {
        const lower = name.toLowerCase();
        if (!lower.includes('flash') && lower !== 'gemini-helium') return false;
        if (/gemini-1\.5|gemini-2\.0|image|audio|tts|live|thinking|embedding|robotics|computer-use|learnlm/.test(lower)) return false;
        return true;
      });

    if (!valid.length) return prioritize([]);

    cachedGeminiModelList = valid;
    cachedGeminiModelListKey = key;
    return prioritize(valid);
  } catch (e) {
    return prioritize([]);
  }
}

function buildGeminiGenerationConfigForModel(model, options = {}, flags = {}) {
  const lower = String(model || '').toLowerCase();
  const cfg = {
    responseMimeType: 'application/json'
  };

  if (!flags.omitTemperature && !/gemini-helium|gemini-4/.test(lower)) {
    cfg.temperature = typeof options.temperature === 'number' ? options.temperature : 0.1;
  }

  if (options.responseSchema && !flags.omitSchema) {
    cfg.responseSchema = options.responseSchema;
  }

  if (!flags.omitThinking && options.disableThinking !== false) {
    if (/gemini-2\.5/.test(lower)) {
      cfg.thinkingConfig = { thinkingBudget: 0 };
    } else if (/gemini-helium|gemini-3|gemini-4/.test(lower)) {
      cfg.thinkingConfig = { thinkingLevel: options.thinkingLevel || 'minimal' };
    }
  }

  return cfg;
}

async function callGeminiWithFallback(partsArray, options = {}) {
  const apiKey = (config.geminiKey || '').trim();
  if (!apiKey) throw new Error('Falta configurar la Gemini API Key en Nube & IA.');

  const models = await getAvailableGeminiModels(apiKey);
  let lastError = 'Error desconocido';

  for (const model of models) {
    const flags = { omitThinking: false, omitSchema: false, omitTemperature: false };
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const generationConfig = buildGeminiGenerationConfigForModel(model, options, flags);
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: partsArray }],
            generationConfig
          })
        });

        const data = await res.json();
        if (!res.ok) {
          const msg = (data.error && data.error.message) ? data.error.message : `HTTP ${res.status}`;
          lastError = msg;
          if (res.status === 400) {
            const lowerMsg = msg.toLowerCase();
            if (!flags.omitThinking && generationConfig.thinkingConfig && /thinking|budget|level/.test(lowerMsg)) {
              flags.omitThinking = true;
              continue;
            }
            if (!flags.omitSchema && generationConfig.responseSchema && /schema|property|additionalproperties|enum/.test(lowerMsg)) {
              flags.omitSchema = true;
              continue;
            }
            if (!flags.omitTemperature && generationConfig.temperature !== undefined && /temperature/.test(lowerMsg)) {
              flags.omitTemperature = true;
              continue;
            }
          }
          if (cachedGeminiModel === model) cachedGeminiModel = '';
          break;
        }

        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!rawText) {
          lastError = 'Respuesta vacía de Gemini';
          break;
        }

        cachedGeminiModel = model;
        cachedGeminiModelListKey = apiKey;
        const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        const firstBracket = cleaned.indexOf('[');
        const firstBrace = cleaned.indexOf('{');

        if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
          const lastBracket = cleaned.lastIndexOf(']');
          const arr = JSON.parse(cleaned.slice(firstBracket, lastBracket + 1));
          return { operaciones: arr };
        }

        const lastBrace = cleaned.lastIndexOf('}');
        const jsonStr = (firstBrace !== -1 && lastBrace !== -1) ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;
        return JSON.parse(jsonStr);
      } catch (err) {
        if (cachedGeminiModel === model) cachedGeminiModel = '';
        lastError = err.message || String(err);
        break;
      }
    }
  }

  throw new Error(lastError);
}

/* BUSCA SI EL TEXTO DE UN ÍTEM COINCIDE CON UN ARTÍCULO DEL INVENTARIO PARA DESCONTAR STOCK */
function stripAccents(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function parseArsAmount(str) {
  if (!str) return 0;
  const s = String(str).trim().toLowerCase();
  const milOrK = s.match(/([\d.,]+)\s*(?:mil|k)\b/i);
  if (milOrK) {
    const base = parseFloat(milOrK[1].replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(base) ? Math.round(base * 1000) : 0;
  }
  const clean = s.replace(/\$\s*/g, '').replace(/\./g, '').replace(/,/g, '.');
  const m = clean.match(/\d+(?:\.\d+)?/);
  return m ? Math.round(Number(m[0])) : 0;
}

/* MAPA DE NORMALIZACIÓN DE ALIAS HABITUALES DE WHATSAPP ANTES DE BUSCAR EN db.inv */
const WHATSAPP_PRODUCT_ALIASES = [
  {
    pattern: /\b(?:aster\s*shei|after\s*shei|aftershave)\b/gi,
    replacement: 'AFTER SHAVE ORIGINAL BLACK'
  },
  {
    pattern: /\bafter\s+shave\b/gi,
    replacement: (match, offset, fullStr) => {
      const after = fullStr.slice(offset + match.length);
      return /^\s+ORIGINAL\b/i.test(after) ? match : 'AFTER SHAVE ORIGINAL BLACK';
    }
  },
  {
    pattern: /\bcuchillas?\s+seni[uo]r\b/gi,
    replacement: 'CUCHILLA PARA MAQUINA SENIOR WAHL'
  },
  {
    pattern: /\bpistolas?\s+wmark\b/gi,
    replacement: 'SOPLADOR DE AIRE WMARK'
  },
  {
    pattern: /\bsaca\s*pelos?\b/gi,
    replacement: 'QUITAPELO'
  },
  {
    pattern: /\bporta\s*alsas?\b/gi,
    replacement: 'PORTA ALZAS'
  },
  {
    pattern: /\bcliper\b/gi,
    replacement: 'CLIPPER'
  },
  {
    pattern: /\bcuellos?\b/gi,
    replacement: (match, offset, fullStr) => {
      const before = fullStr.slice(Math.max(0, offset - 16), offset);
      const after = fullStr.slice(offset + match.length);
      if (/\bPAPEL\s*(?:DE\s*)?$/i.test(before) || /^\s*WMARK\b/i.test(after)) {
        return match;
      }
      return 'PAPEL DE CUELLO WMARK';
    }
  }
];

function normalizeWhatsAppProductAlias(rawText) {
  let out = stripAccents(String(rawText || ''))
    .replace(/[-–=:|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  if (!out) return '';

  for (const entry of WHATSAPP_PRODUCT_ALIASES) {
    out = out.replace(entry.pattern, entry.replacement);
  }

  return out.replace(/\s+/g, ' ').trim().toUpperCase();
}

function matchInventoryItemsFromLine(descLine) {
  const cleanLine = (descLine || '')
    .replace(/\$\s*[\d.,]+(?:\s*(?:mil|k))?/gi, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:mil|k)\b/gi, '')
    .replace(/\b(?:contado|cr[eé]dito|fiado|efectivo|transferencia|mp|mercado\s*pago|abono|pagado|completo|pedido|encargo|cta\s*cte|cuenta\s*corriente)\b/gi, '')
    .trim();

  if (!cleanLine) return [];

  const chunks = cleanLine.split(/\s*(?:,|\+|\sy\s)\s*/i).map(c => c.trim()).filter(Boolean);
  const foundMap = new Map();

  for (const chunk of chunks) {
    const qtyMatch = chunk.match(/^(\d+)\s*(?:x\s*)?(.+)$/i);
    const qty = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 1;
    const rawProdPart = qtyMatch ? qtyMatch[2] : chunk;
    const prodName = normalizeWhatsAppProductAlias(rawProdPart);

    if (prodName.length < 3) continue;
    const words = prodName.split(/\s+/).filter(w => w.length >= 3);
    if (!words.length) continue;

    let found = db.inv.find(p => {
      const invUpper = stripAccents((p.producto || '').toUpperCase());
      return invUpper.includes(prodName) || words.every(w => {
        if (invUpper.includes(w)) return true;
        if (w.endsWith('ES') && w.length > 4 && invUpper.includes(w.slice(0, -2))) return true;
        if (w.endsWith('S') && w.length > 3 && invUpper.includes(w.slice(0, -1))) return true;
        return false;
      });
    });

    if (!found && typeof findBestInventoryMatch === 'function') {
      found = findBestInventoryMatch(prodName);
    }

    if (found) {
      const prev = foundMap.get(found.codigo);
      if (prev) prev.qty += qty;
      else {
        foundMap.set(found.codigo, {
          codigo: found.codigo,
          producto: found.producto,
          qty,
          precio: Number(found.venta) || 0
        });
      }
    }
  }

  return Array.from(foundMap.values());
}

function getRawNormalizedZoneValue(raw) {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  const z = stripAccents(cleaned).toUpperCase();
  if (!z) return '';
  if (z.includes('CELINA')) return 'VILLA CELINA';
  if (z === 'LINIER' || z.includes('LINIERS')) return 'LINIERS';
  if (z.includes('VIRREYES')) return 'VIRREYES';
  if (z.includes('FLORES') && z.includes('POMPEYA')) return 'FLORES / POMPEYA';
  if (z.includes('POMPEYA')) return 'POMPEYA';
  if (z.includes('FLORES')) return 'FLORES';
  return cleaned.toUpperCase();
}

function getAllKnownZones() {
  const map = new Map();
  const addZone = (raw) => {
    const val = getRawNormalizedZoneValue(raw);
    if (!val || val === 'SIN ZONA' || val === 'MOSTRADOR / SIN ZONA' || val === 'PROVEEDOR') return;
    const key = normalizeComparisonText(val);
    if (key && !map.has(key)) map.set(key, val);
  };
  (db.clients || []).forEach(c => addZone(c.zona));
  (db.movs || []).forEach(m => addZone(m.zona));
  (db.orders || []).forEach(o => addZone(o.zona));
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'es'));
}

function normalizeZoneName(raw) {
  const base = getRawNormalizedZoneValue(raw);
  if (!base) return '';
  const key = normalizeComparisonText(base);
  const existing = getAllKnownZones().find(z => normalizeComparisonText(z) === key);
  return existing || base;
}

function renderZoneDropdown(queryOverride = null) {
  const box = document.getElementById('cli-zona-dropdown');
  const inp = document.getElementById('cli-zona');
  if (!box || !inp) return;

  const rawQuery = (queryOverride !== null ? queryOverride : inp.value || '').trim();
  const normQuery = normalizeComparisonText(rawQuery);
  const known = getAllKnownZones();
  const filtered = normQuery
    ? known.filter(z => normalizeComparisonText(z).includes(normQuery))
    : known;
  const exactExisting = normQuery
    ? known.find(z => normalizeComparisonText(z) === normQuery)
    : null;

  const itemsHtml = filtered.map(z => {
    const safeArg = z.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const isExact = exactExisting && exactExisting === z;
    return `<button type="button" class="cli-suggest-chip" data-zone-value="${escapeAttr(z)}" onclick="selectZoneOption('${safeArg}')">📍 ${escapeAttr(z)}${isExact ? ' <span class="cli-suggest-chip-meta">· existente</span>' : ''}</button>`;
  });

  if (rawQuery && !exactExisting) {
    const cleanNew = getRawNormalizedZoneValue(rawQuery);
    const safeNew = cleanNew.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    itemsHtml.push(`<button type="button" class="cli-suggest-chip zone-create-option" data-zone-value="${escapeAttr(cleanNew)}" onclick="createZoneOption('${safeNew}')">+ Crear zona "${escapeAttr(cleanNew)}"</button>`);
  }

  if (!itemsHtml.length) {
    box.innerHTML = '<div class="muted" style="padding:8px 10px; font-size:11.5px;">Escribí el nombre de la nueva zona para crearla.</div>';
  } else {
    box.innerHTML = itemsHtml.join('');
  }
  box.style.display = 'flex';
}

function openZoneDropdown() {
  renderZoneDropdown();
}

function closeZoneDropdown() {
  hideSuggestionBox('cli-zona-dropdown');
}

function toggleZoneDropdown(ev) {
  if (ev) {
    ev.preventDefault();
    ev.stopPropagation();
  }
  const box = document.getElementById('cli-zona-dropdown');
  if (!box) return;
  if (box.style.display === 'flex') {
    closeZoneDropdown();
  } else {
    renderZoneDropdown('');
    document.getElementById('cli-zona')?.focus();
  }
}

function onClientZoneInput() {
  renderZoneDropdown();
}

function selectZoneOption(zoneName) {
  const inp = document.getElementById('cli-zona');
  if (inp) inp.value = normalizeZoneName(zoneName);
  closeZoneDropdown();
}

function createZoneOption(zoneName) {
  const inp = document.getElementById('cli-zona');
  if (inp) inp.value = getRawNormalizedZoneValue(zoneName);
  closeZoneDropdown();
}

function handleZoneInputKeydown(ev) {
  const box = document.getElementById('cli-zona-dropdown');
  if (!box || box.style.display === 'none') {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      openZoneDropdown();
    }
    return;
  }
  if (ev.key === 'Escape') {
    ev.preventDefault();
    closeZoneDropdown();
    return;
  }
  if (ev.key === 'Enter') {
    const firstBtn = box.querySelector('button.cli-suggest-chip');
    if (firstBtn) {
      ev.preventDefault();
      firstBtn.click();
    }
  }
}

function resolveOperationZona(op) {
  if (op && op.zona && op.zona.trim()) return normalizeZoneName(op.zona);
  const b1 = (op?.barberia || '').trim().toUpperCase();
  const b2 = (op?.barbero || '').trim().toUpperCase();
  const composite = op?.cliente || (b2 ? `${b1} | ${b2}` : b1);

  if (isAnonymousClientName(b1) || isAnonymousClientName(composite)) {
    return 'MOSTRADOR / SIN ZONA';
  }

  const matched = findClientByComposite(composite);
  if (matched) {
    if (matched.zona && matched.zona.trim()) return normalizeZoneName(matched.zona);
    if (matched.ruta && matched.ruta.trim() && matched.ruta !== 'A DEFINIR') return matched.ruta.toUpperCase();
  }
  return 'SIN ZONA';
}

function resolveClientCandidate(rawWho, explicitZone = '') {
  const cleanWho = (rawWho || '').replace(/^\d+[.)]\s*/, '').replace(/^[-•*]\s*/, '').replace(/\.{2,}|…/g, '').trim();
  if (!cleanWho || isAnonymousClientName(cleanWho)) {
    return { cliente: CONSUMIDOR_FINAL_COMPOSITE, zona: normalizeZoneName(explicitZone) };
  }

  let baseName = cleanWho;
  let zonaFmt = normalizeZoneName(explicitZone);

  const parenMatch = cleanWho.match(/^([^(]+)\(([^)]+)\)/);
  if (parenMatch) {
    baseName = parenMatch[1].trim();
    if (!zonaFmt) zonaFmt = normalizeZoneName(parenMatch[2].trim());
  }

  const normBase = stripAccents(baseName).toUpperCase();
  const normZone = stripAccents(zonaFmt).toUpperCase();

  let matched = null;
  if (baseName.includes('|')) {
    const parts = baseName.split('|');
    const b1 = (parts[0] || '').trim().toUpperCase();
    const b2 = (parts[1] || '').trim().toUpperCase();
    matched = (db.clients || []).find(c =>
      stripAccents((c.barberia || '').toUpperCase()) === stripAccents(b1) &&
      (!b2 || stripAccents((c.barbero || '').toUpperCase()) === stripAccents(b2))
    ) || null;
  }

  if (!matched) {
    const queryWithZone = zonaFmt && !normBase.includes(normZone) ? `${baseName} ${zonaFmt}` : baseName;
    const ranked = findClientSuggestions(queryWithZone, 5);
    if (ranked.length === 1 && ranked[0].score >= 220) {
      matched = ranked[0].client;
    } else if (ranked.length > 1) {
      if (normZone) {
        const zoneHit = ranked.find(r => stripAccents(r.zona || '').includes(normZone) && r.score >= 220);
        if (zoneHit) matched = zoneHit.client;
      }
      if (!matched && ranked[0].score >= 450 && ranked[0].score >= ranked[1].score + 120) {
        matched = ranked[0].client;
      } else if (!matched && ranked[0].score >= 520) {
        matched = ranked[0].client;
      }
    }
  }

  if (matched) {
    return {
      cliente: matched.barbero ? `${matched.barberia} | ${matched.barbero}` : matched.barberia,
      zona: zonaFmt || normalizeZoneName(matched.zona || '')
    };
  }

  const upperName = baseName.toUpperCase();
  if (upperName.includes('|')) {
    return { cliente: upperName, zona: zonaFmt };
  }
  if (zonaFmt) {
    return { cliente: `${zonaFmt} | ${upperName}`, zona: zonaFmt };
  }
  return { cliente: upperName, zona: '' };
}

/* ANALIZADOR LOCAL INSTANTÁNEO DE 2 MODOS (MODO RÁPIDO 1 CLIENTE vs MODO LOTE AISLADO) */
function parseKeyValueStructuredOps(rawText) {
  const src = String(rawText || '').trim();
  if (!src) return [];

  const keyPattern = /(?=(?:TIPO|CLIENTE|MONTO\s+TOTAL|MONTO|ABONO\s*\/\s*ENTREGA|ABONO|ENTREGA|FECHA|DETALLE|NOTAS?|MEDIO|ZONA|SE[ÑN]A)\s*:)/gi;
  const expanded = src
    .replace(/\r?\n/g, '\n')
    .replace(/^\s*(?:[o◦•*-]|\d+[.)])\s+(?=(?:TIPO|CLIENTE|MONTO|ABONO|ENTREGA|FECHA|DETALLE|NOTAS?|MEDIO|ZONA|SE[ÑN]A)\s*:)/gim, '')
    .replace(keyPattern, '\n');

  const lines = expanded
    .split('\n')
    .map(l => l.replace(/^\s*(?:[o◦•*-]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);

  const tipoCount = lines.filter(l => /^TIPO\s*:/i.test(l)).length;
  const hasClienteAndMontoOrDetalle = lines.some(l => /^CLIENTE\s*:/i.test(l)) &&
    lines.some(l => /^(?:MONTO(?:\s+TOTAL)?|ABONO(?:\s*\/\s*ENTREGA)?|DETALLE)\s*:/i.test(l));

  if (tipoCount === 0 && !hasClienteAndMontoOrDetalle) return [];

  const groups = [];
  let cur = null;
  const pushCur = () => {
    if (cur && (cur.tipo || cur.cliente || cur.montoRaw || cur.abonoRaw || cur.detalle)) {
      groups.push(cur);
    }
    cur = null;
  };

  for (const line of lines) {
    const m = line.match(/^(TIPO|CLIENTE|MONTO\s+TOTAL|MONTO|ABONO\s*\/\s*ENTREGA|ABONO|ENTREGA|FECHA|DETALLE|NOTAS?|MEDIO|ZONA|SE[ÑN]A)\s*:\s*(.*)$/i);
    if (!m) {
      if (cur && cur.lastField === 'detalle') {
        cur.detalle = (cur.detalle + ' ' + line).trim();
      }
      continue;
    }

    const key = m[1].toUpperCase().replace(/\s+/g, ' ').trim();
    const val = (m[2] || '').trim();

    if (key === 'TIPO') {
      pushCur();
      cur = { tipo: val, cliente: '', montoRaw: '', abonoRaw: '', fechaRaw: '', detalle: '', medioRaw: '', zonaRaw: '', senaRaw: '', lastField: 'tipo' };
      continue;
    }

    if (!cur) {
      cur = { tipo: '', cliente: '', montoRaw: '', abonoRaw: '', fechaRaw: '', detalle: '', medioRaw: '', zonaRaw: '', senaRaw: '', lastField: '' };
    }

    if (key === 'CLIENTE') {
      if (cur.cliente && (cur.montoRaw || cur.detalle)) {
        pushCur();
        cur = { tipo: '', cliente: '', montoRaw: '', abonoRaw: '', fechaRaw: '', detalle: '', medioRaw: '', zonaRaw: '', senaRaw: '', lastField: '' };
      }
      cur.cliente = val;
      cur.lastField = 'cliente';
    } else if (key === 'MONTO TOTAL' || key === 'MONTO') {
      cur.montoRaw = val;
      cur.lastField = 'monto';
    } else if (key === 'ABONO / ENTREGA' || key === 'ABONO' || key === 'ENTREGA') {
      cur.abonoRaw = val;
      cur.lastField = 'abono';
    } else if (key === 'FECHA') {
      cur.fechaRaw = val;
      cur.lastField = 'fecha';
    } else if (key === 'DETALLE' || key === 'NOTA' || key === 'NOTAS') {
      cur.detalle = cur.detalle ? `${cur.detalle} · ${val}` : val;
      cur.lastField = 'detalle';
    } else if (key === 'MEDIO') {
      cur.medioRaw = val;
      cur.lastField = 'medio';
    } else if (key === 'ZONA') {
      cur.zonaRaw = val;
      cur.lastField = 'zona';
    } else if (key === 'SEÑA' || key === 'SENA') {
      cur.senaRaw = val;
      cur.lastField = 'sena';
    }
  }
  pushCur();

  return groups.map(g => {
    const rawDet = (g.detalle || '').trim();
    const normTipo = normalizeOpType(g.tipo || (/\bpedido|encargo\b/i.test(rawDet) ? 'PEDIDO' : (/\babono|pag[oó]|cobr/i.test(rawDet) ? 'ABONO / PAGO' : (/\bcontado|efectivo|transfer/i.test(rawDet) ? 'VENTA CONTADO' : 'VENTA A CREDITO'))));

    let cleanCli = (g.cliente || '').trim();
    const revMatch = cleanCli.match(/\[REVISAR\s+NOMBRE\s*:\s*([^\]]+)\]/i);
    if (revMatch) cleanCli = revMatch[1].trim();
    cleanCli = cleanCli.replace(/^\[|\]$/g, '').trim();

    let resolvedCli = CONSUMIDOR_FINAL_COMPOSITE;
    let resolvedZona = normalizeZoneName(g.zonaRaw || '');
    if (!cleanCli || /^A\s+DEFINIR$/i.test(cleanCli)) {
      resolvedCli = normTipo === 'VENTA CONTADO' ? CONSUMIDOR_FINAL_COMPOSITE : (cleanCli ? 'A DEFINIR' : '');
    } else if (!isAnonymousClientName(cleanCli)) {
      const res = resolveClientCandidate(cleanCli, resolvedZona);
      resolvedCli = res.cliente;
      resolvedZona = res.zona || resolvedZona;
    }

    const parseAmountField = (txt) => {
      const t = String(txt || '').trim();
      if (!t || /A\s+DEFINIR/i.test(t)) return 0;
      const m = t.match(/\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i);
      return m ? parseArsAmount(m[1]) : 0;
    };

    let montoVal = parseAmountField(g.montoRaw);
    const abonoFieldVal = parseAmountField(g.abonoRaw);
    const senaFieldVal = parseAmountField(g.senaRaw);
    const matchedItems = normTipo === 'ABONO / PAGO' ? [] : matchInventoryItemsFromLine(rawDet);
    if (!montoVal && matchedItems.length) {
      montoVal = matchedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
    }

    let abonoParcial = 0;
    let sena = senaFieldVal;
    if (normTipo === 'ABONO / PAGO') {
      if (!montoVal && abonoFieldVal > 0) montoVal = abonoFieldVal;
    } else if (normTipo === 'VENTA A CREDITO') {
      abonoParcial = abonoFieldVal;
    } else if (normTipo === 'VENTA CONTADO') {
      if (abonoFieldVal > montoVal && montoVal > 0) {
        abonoParcial = abonoFieldVal - montoVal;
      } else if (abonoFieldVal > 0 && abonoFieldVal < montoVal && /\b(?:deuda\s+anterior|saldo\s+pendiente|abon[oóa]\s+deuda)\b/i.test(rawDet)) {
        abonoParcial = abonoFieldVal;
      }
    } else if (normTipo === 'PEDIDO') {
      if (!sena && abonoFieldVal > 0) sena = abonoFieldVal;
    }

    let opFecha = todayISO();
    const fRaw = (g.fechaRaw || '').trim();
    if (fRaw && !/^HOY$/i.test(fRaw)) {
      opFecha = extractDateISOFromText(fRaw) || normalizeOperationDateISO(fRaw);
    } else if (!fRaw && rawDet) {
      opFecha = extractDateISOFromText(rawDet) || todayISO();
    }

    const medioSrc = `${g.medioRaw} ${rawDet}`;
    const medio = /transfer|mp\b|mercado\s*pago|alias/i.test(medioSrc)
      ? 'TRANSFERENCIA'
      : (normTipo === 'VENTA A CREDITO' ? 'CUENTA CORRIENTE' : (normTipo === 'PEDIDO' ? 'ENCARGO' : 'EFECTIVO'));

    return {
      tipo: normTipo,
      fecha: opFecha,
      cliente: resolvedCli,
      zona: resolvedZona,
      items: matchedItems,
      resolvedItems: matchedItems,
      montoManual: montoVal,
      abonoParcial: isAnonymousClientName(resolvedCli) ? 0 : abonoParcial,
      sena,
      medio,
      notas: rawDet || getOpTypeLabel(normTipo)
    };
  });
}

function splitIntoIsolatedBlocks(rawText) {
  let normalizedText = String(rawText || '');
  if (!/\r?\n/.test(normalizedText)) {
    normalizedText = normalizedText.replace(/\s+(?=[-•*]\s+[^:]{2,55}:)/g, '\n');
  }
  const lines = normalizedText.split(/\r?\n/);
  const blocks = [];
  let inOrdersSection = false;
  let currentGroup = [];

  const hasExplicitBulletsOrColons = lines.some(l => /^[-•*]\s+/.test(l.trim()) || /^\d+[.)]\s+/.test(l.trim()));

  const flushGroup = () => {
    if (!currentGroup.length) return;
    blocks.push({ text: currentGroup.join(' | '), rawLines: [...currentGroup], inOrdersSection });
    currentGroup = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushGroup();
      continue;
    }

    const upper = trimmed.toUpperCase();
    if (upper.includes('PEDIDOS PENDIENTES') || upper.startsWith('2. PEDIDOS')) {
      flushGroup();
      inOrdersSection = true;
      continue;
    }
    if (upper.includes('VENTAS Y COBROS') || upper.startsWith('1. VENTAS')) {
      flushGroup();
      inOrdersSection = false;
      continue;
    }
    if (upper.includes('TOTALES DEL DÍA') || upper.includes('TOTALES DEL DIA') || /^TOTAL\s+(DEL\s+D[IÍ]A|COBRADO|VENDIDO)/i.test(trimmed)) {
      flushGroup();
      continue;
    }

    const isNewItemLine = /^[-•*]\s+/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed) || /^[^:]{2,45}:\s*/.test(trimmed);
    if (isNewItemLine && currentGroup.length) {
      flushGroup();
    }

    currentGroup.push(trimmed);

    if (hasExplicitBulletsOrColons && (/^[-•*]/.test(trimmed) || /^\d+[.)]/.test(trimmed))) {
      flushGroup();
    }
  }
  flushGroup();

  // Si hubo bloques de 2 líneas tipo "Lucas (Liniers)" + "2 capas $10000 contado", unirlos en un único bloque de cliente
  const merged = [];
  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const next = blocks[i + 1];
    const hasAmountOrProd = /\$\s*[\d.,]+|\b\d+\s*(?:mil|k)\b|\b(?:abono|pago|contado|cr[eé]dito|fiado|pedido)\b/i.test(blk.text);
    if (blk.rawLines.length === 1 && !hasAmountOrProd && !blk.text.includes(':') && next) {
      merged.push({
        text: `${blk.rawLines[0]}: ${next.text}`,
        rawLines: [blk.rawLines[0], ...next.rawLines],
        inOrdersSection: blk.inOrdersSection || next.inOrdersSection
      });
      i++;
    } else {
      merged.push(blk);
    }
  }

  return merged;
}

function parseSingleBlockIsolated(block) {
  const ops = [];
  const rawLine = block.text.replace(/^[-•*]\s*/, '').replace(/^\d+[.)]\s*/, '').trim();
  if (!rawLine) return ops;

  const detectedFecha = extractDateISOFromText(rawLine) || todayISO();
  const upper = rawLine.toUpperCase();
  const inOrdersSection = Boolean(block.inOrdersSection);

  // Detectar separador entre cliente y operación: ":", " - " o primera línea sin colon si empieza con "Nombre (Zona) ..."
  let rawWho = '';
  let rest = rawLine;

  const colonIdx = rawLine.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 64) {
    rawWho = rawLine.slice(0, colonIdx).trim();
    rest = rawLine.slice(colonIdx + 1).trim();
  } else {
    const dashMatch = rawLine.match(/^([A-Za-zÁÉÍÓÚÑáéíóúñ0-9\s.|()]{2,36}?)\s+[-–]\s+(.+)$/);
    const parenFront = rawLine.match(/^([^(]{2,32}\([^)]+\))\s+(.+)$/);
    if (parenFront) {
      rawWho = parenFront[1].trim();
      rest = parenFront[2].trim();
    } else if (dashMatch && !/^\d/.test(dashMatch[1].trim())) {
      rawWho = dashMatch[1].trim();
      rest = dashMatch[2].trim();
    } else {
      // Buscar coincidencia de cliente conocido al inicio (ej: "Lucas 2 capas 10000 contado")
      const firstWord = stripAccents(rawLine.split(/\s+/)[0] || '').toUpperCase();
      const twoWords = stripAccents(rawLine.split(/\s+/).slice(0, 2).join(' ')).toUpperCase();
      const matchedCli = (db.clients || []).find(c => {
        const b1 = stripAccents((c.barberia || '').toUpperCase());
        const b2 = stripAccents((c.barbero || '').toUpperCase());
        return (twoWords.length >= 4 && (b1 === twoWords || b2 === twoWords)) ||
               (firstWord.length >= 3 && (b1 === firstWord || b2 === firstWord));
      });
      if (matchedCli) {
        const usedLen = (stripAccents(matchedCli.barbero || '').toUpperCase() === twoWords || stripAccents(matchedCli.barberia || '').toUpperCase() === twoWords)
          ? rawLine.split(/\s+/).slice(0, 2).join(' ').length
          : (rawLine.split(/\s+/)[0] || '').length;
        rawWho = rawLine.slice(0, usedLen).trim();
        rest = rawLine.slice(usedLen).trim();
      }
    }
  }

  const medio = /transfer|mp\b|mercado\s*pago|alias/i.test(rest) ? 'TRANSFERENCIA' : 'EFECTIVO';

  // Caso sin cliente identificable -> Venta de Contado Mostrador
  if (!rawWho) {
    const amountM = rest.match(/(?:=\s*)?\$\s*([\d.,]+(?:\s*(?:mil|k))?)/i) ||
                    rest.match(/\b(\d+(?:[.,]\d+)?\s*(?:mil|k))\b/i) ||
                    rest.match(/\b(\d{4,})\b(?:\s*(?:contado|efectivo|transferencia|cr[eé]dito|fiado))?$/i);
    const matchedItems = matchInventoryItemsFromLine(rest);
    let amount = amountM ? parseArsAmount(amountM[1]) : 0;
    if (!amount && matchedItems.length) {
      amount = matchedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
    }

    if (amount > 0 || matchedItems.length > 0) {
      const isOrder = inOrdersSection || /\b(?:pedido|encargo)\b/i.test(rest);
      const isCredit = /\b(?:cr[eé]dito|fiado|debe|cta\s*cte|cuenta\s*corriente)\b/i.test(rest);
      const cleanDetail = rest
        .replace(/(?:=\s*)?\$\s*[\d.,]+(?:\s*(?:mil|k))?/gi, '')
        .replace(/\b\d+(?:[.,]\d+)?\s*(?:mil|k)\b/gi, '')
        .replace(/\b(?:contado|cr[eé]dito|fiado|efectivo|transferencia|mp|mercado\s*pago)\b/gi, '')
        .trim() || rest;

      ops.push({
        tipo: isOrder ? 'PEDIDO' : (isCredit ? 'VENTA A CREDITO' : 'VENTA CONTADO'),
        fecha: detectedFecha,
        cliente: CONSUMIDOR_FINAL_COMPOSITE,
        zona: '',
        items: matchedItems,
        resolvedItems: matchedItems,
        montoManual: amount,
        medio: isCredit ? 'CUENTA CORRIENTE' : medio,
        notas: cleanDetail
      });
    }
    return ops;
  }

  const { cliente: clienteFmt, zona: zonaFmt } = resolveClientCandidate(rawWho);
  const segments = rest.split('|').map(s => s.trim()).filter(Boolean);
  const mainDesc = segments[0] || rest;
  const paySeg = segments[1] || '';

  if (inOrdersSection || /^(?:pedido|encargo)\b/i.test(mainDesc)) {
    const totalM = rest.match(/Total(?:\s+pedido)?:\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i) ||
                   rest.match(/\$\s*([\d.,]+(?:\s*(?:mil|k))?)/i) ||
                   rest.match(/\b(\d+(?:[.,]\d+)?\s*(?:mil|k)|\d{4,})\b/i);
    const senaM = rest.match(/Seña:\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i);
    const cleanItemsText = mainDesc.replace(/^(?:pedido|encargo)\s*:?\s*/i, '');
    const matchedItems = matchInventoryItemsFromLine(cleanItemsText);
    let totalVal = totalM ? parseArsAmount(totalM[1]) : 0;
    if (!totalVal && matchedItems.length) {
      totalVal = matchedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
    }
    const senaVal = senaM ? parseArsAmount(senaM[1]) : 0;

    ops.push({
      tipo: 'PEDIDO',
      fecha: detectedFecha,
      cliente: clienteFmt,
      zona: zonaFmt,
      items: matchedItems,
      resolvedItems: matchedItems,
      montoManual: totalVal,
      sena: senaVal,
      medio: 'ENCARGO',
      notas: cleanItemsText
    });
    return ops;
  }

  const abonoPlusSale = mainDesc.match(/Abono\s+(?:deuda\s*)?\(?\$\s*([\d.,]+)\)?\s*\+\s*(.+)/i);
  if (abonoPlusSale) {
    const abonoVal = parseArsAmount(abonoPlusSale[1]);
    const prodPart = abonoPlusSale[2].trim();
    const prodPriceM = prodPart.match(/\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i);
    const matchedItems = matchInventoryItemsFromLine(prodPart);
    let prodVal = prodPriceM ? parseArsAmount(prodPriceM[1]) : 0;
    if (!prodVal && matchedItems.length) prodVal = matchedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);

    if (abonoVal > 0) {
      ops.push({
        tipo: 'ABONO / PAGO',
        fecha: detectedFecha,
        cliente: clienteFmt,
        zona: zonaFmt,
        items: [],
        resolvedItems: [],
        montoManual: abonoVal,
        medio,
        notas: 'Abono deuda anterior'
      });
    }
    if (prodVal > 0 || matchedItems.length) {
      ops.push({
        tipo: 'VENTA A CREDITO',
        fecha: detectedFecha,
        cliente: clienteFmt,
        zona: zonaFmt,
        items: matchedItems,
        resolvedItems: matchedItems,
        montoManual: prodVal,
        medio: 'CUENTA CORRIENTE',
        notas: prodPart
      });
    }
    return ops;
  }

  const deudaPlusProd = mainDesc.match(/Ten[ií]a deuda de\s*\$\s*([\d.,]+)\s*\+\s*(.+)/i);
  if (deudaPlusProd) {
    const prodPart = deudaPlusProd[2].trim();
    const prodPriceM = prodPart.match(/\(\$\s*([\d.,]+)\)/);
    const matchedItems = matchInventoryItemsFromLine(prodPart);
    let prodVal = prodPriceM ? parseArsAmount(prodPriceM[1]) : 0;
    if (!prodVal && matchedItems.length) prodVal = matchedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
    const abonoM = paySeg.match(/Abon[oó]:\s*\$\s*([\d.,]+)/i);
    const abonoVal = abonoM ? parseArsAmount(abonoM[1]) : 0;

    if (prodVal > 0 || matchedItems.length) {
      ops.push({
        tipo: 'VENTA A CREDITO',
        fecha: detectedFecha,
        cliente: clienteFmt,
        zona: zonaFmt,
        items: matchedItems,
        resolvedItems: matchedItems,
        montoManual: prodVal,
        medio: 'CUENTA CORRIENTE',
        notas: prodPart
      });
    }
    if (abonoVal > 0) {
      ops.push({
        tipo: 'ABONO / PAGO',
        fecha: detectedFecha,
        cliente: clienteFmt,
        zona: zonaFmt,
        items: [],
        resolvedItems: [],
        montoManual: abonoVal,
        medio,
        notas: 'Abono en ruta'
      });
    }
    return ops;
  }

  // Abono / Cobro / Pago puro
  if (/^(?:abono|abona|abon[oó]|cobro|cobr[eé]|pag[oó]|paga|seña|entrega)\b/i.test(mainDesc)) {
    const amountM = rest.match(/(?:Abon[oó]|Pag[oó]|Cobr[eé]):\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i) ||
                    rest.match(/\$\s*([\d.,]+(?:\s*(?:mil|k))?)/i) ||
                    rest.match(/\b(\d+(?:[.,]\d+)?\s*(?:mil|k)|\d{3,})\b/i);
    const val = amountM ? parseArsAmount(amountM[1]) : 0;
    ops.push({
      tipo: 'ABONO / PAGO',
      fecha: detectedFecha,
      cliente: clienteFmt,
      zona: zonaFmt,
      items: [],
      resolvedItems: [],
      montoManual: val,
      medio,
      notas: rest
    });
    return ops;
  }

  // Venta (Contado o Crédito)
  const matchedItems = matchInventoryItemsFromLine(mainDesc);
  const priceMatch = mainDesc.match(/(?:=\s*)?\$\s*([\d.,]+(?:\s*(?:mil|k))?)/i) ||
                     mainDesc.match(/\b(\d+(?:[.,]\d+)?\s*(?:mil|k))\b/i) ||
                     mainDesc.match(/\b(\d{4,})\b/);
  let saleVal = priceMatch ? parseArsAmount(priceMatch[1]) : 0;
  if (!saleVal && matchedItems.length) {
    saleVal = matchedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
  }

  const abonoParcialM = rest.match(/(?:entreg[oóa]|abon[oóa]|dej[oóa])\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i);
  const abonoParcial = abonoParcialM ? parseArsAmount(abonoParcialM[1]) : 0;

  const isAnon = isAnonymousClientName(clienteFmt);
  const explicitCredit = /\b(?:cr[eé]dito|fiado|cta\s*cte|cuenta\s*corriente|debe|pendiente)\b/i.test(rest);
  const explicitContado = /\b(?:contado|pagado\s*completo|efectivo|transferencia|mp|mercado\s*pago)\b/i.test(rest) && !explicitCredit;
  const isContado = isAnon || explicitContado;

  const cleanNotes = mainDesc
    .replace(/(?:=\s*)?\$\s*[\d.,]+(?:\s*(?:mil|k))?/gi, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:mil|k)\b/gi, '')
    .replace(/\b(?:contado|cr[eé]dito|fiado|efectivo|transferencia|mp|mercado\s*pago)\b/gi, '')
    .trim() || mainDesc;

  ops.push({
    tipo: isContado ? 'VENTA CONTADO' : 'VENTA A CREDITO',
    fecha: detectedFecha,
    cliente: clienteFmt,
    zona: zonaFmt,
    items: matchedItems,
    resolvedItems: matchedItems,
    montoManual: saleVal,
    abonoParcial: isAnon ? 0 : abonoParcial,
    medio: isContado ? medio : 'CUENTA CORRIENTE',
    notas: cleanNotes
  });

  return ops;
}

function parsePipeDelimitedOps(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map(l => l.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);

  if (!lines.length) return [];

  const pipeLines = lines.filter(l => (l.match(/\|/g) || []).length >= 2);
  if (!pipeLines.length) return [];

  const typeHintRegex = /\b(?:venta(?:\s+a)?\s+cr[eé]dito|venta(?:\s+de)?\s+contado|cr[eé]dito|fiado|contado|abono|pago|cobro|pedido|encargo|tarea|cta\.?\s*cte\.?|cuenta\s+corriente)\b/i;
  const headerRegex = /^\s*CLIENTE\s*\|\s*TIPO\s*\|/i;

  const parsedOps = [];
  for (const line of lines) {
    if (headerRegex.test(line)) continue;
    const cols = line.split('|').map(c => c.trim());
    if (cols.length < 3) continue;

    // Permitir formato exacto: CLIENTE | TIPO | PRODUCTOS | MONTO | PAGO | NOTA
    const rawCli = cols[0] || '';
    const rawTipo = cols[1] || '';
    if (!typeHintRegex.test(rawTipo)) continue;

    const rawProd = cols[2] || '';
    const rawMonto = cols[3] || '';
    const rawPago = cols[4] || '';
    const rawNota = cols.slice(5).join(' · ').trim();

    let normTipo = 'VENTA A CREDITO';
    if (/tarea|recordatorio/i.test(rawTipo)) normTipo = 'TAREA';
    else if (/pedido|encargo/i.test(rawTipo)) normTipo = 'PEDIDO';
    else if (/abono|pago|cobro|se[ñn]a/i.test(rawTipo) && !/venta/i.test(rawTipo)) normTipo = 'ABONO / PAGO';
    else if (/contado/i.test(rawTipo)) normTipo = 'VENTA CONTADO';
    else if (/cr[eé]dito|fiado|cta\.?\s*cte\.?|cuenta\s+corriente/i.test(rawTipo)) normTipo = 'VENTA A CREDITO';

    let resolvedCli = CONSUMIDOR_FINAL_COMPOSITE;
    let resolvedZona = '';
    if (rawCli && !isAnonymousClientName(rawCli)) {
      const cliRes = resolveClientCandidate(rawCli);
      resolvedCli = cliRes.cliente;
      resolvedZona = cliRes.zona || '';
    }

    const cleanProd = /^(?:-|—|n\/a|ninguno|sin\s+productos?)$/i.test(rawProd) ? '' : rawProd;
    const matchedItems = (normTipo === 'ABONO / PAGO' || normTipo === 'TAREA' || !cleanProd)
      ? []
      : matchInventoryItemsFromLine(cleanProd);

    const amountMatch = String(rawMonto || '').match(/\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i);
    let montoVal = amountMatch ? parseArsAmount(amountMatch[1]) : 0;
    if (!montoVal && matchedItems.length) {
      montoVal = matchedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
    }

    const pagoSrc = `${rawPago} ${rawNota} ${rawTipo}`;
    const medio = /transfer|mp\b|mercado\s*pago|alias/i.test(pagoSrc)
      ? 'TRANSFERENCIA'
      : (normTipo === 'VENTA A CREDITO' ? 'CUENTA CORRIENTE' : (normTipo === 'PEDIDO' ? 'ENCARGO' : 'EFECTIVO'));

    const detectedFecha = extractDateISOFromText(`${rawNota} ${cleanProd}`) || todayISO();
    const senaMatch = `${rawNota} ${rawPago}`.match(/se[ñn]a\s*:?\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i);
    const abonoMatch = `${rawNota} ${rawPago}`.match(/(?:entrega|abon[oóa]|dej[oóa])\s*:?\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i);

    const combinedNotes = [cleanProd, rawNota].filter(Boolean).join(' · ').trim();
    parsedOps.push({
      tipo: normTipo,
      fecha: detectedFecha,
      fechaProgramada: detectedFecha,
      cliente: resolvedCli,
      zona: resolvedZona,
      items: matchedItems,
      resolvedItems: matchedItems,
      montoManual: montoVal,
      abonoParcial: (normTipo === 'VENTA A CREDITO' || normTipo === 'VENTA CONTADO') && !isAnonymousClientName(resolvedCli) && abonoMatch
        ? parseArsAmount(abonoMatch[1])
        : 0,
      sena: normTipo === 'PEDIDO' && senaMatch ? parseArsAmount(senaMatch[1]) : 0,
      medio,
      detalle: cleanProd || '',
      notas: rawNota || combinedNotes || getOpTypeLabel(normTipo)
    });
  }

  return parsedOps;
}

function parseStructuredSummaryLocally(rawText) {
  const pipeOps = parsePipeDelimitedOps(rawText);
  if (pipeOps.length) return pipeOps;

  const kvOps = parseKeyValueStructuredOps(rawText);
  if (kvOps.length) return kvOps;

  const blocks = splitIntoIsolatedBlocks(rawText);
  if (!blocks.length) return [];
  const allOps = [];
  blocks.forEach(blk => {
    const blkOps = parseSingleBlockIsolated(blk);
    blkOps.forEach(op => allOps.push(op));
  });
  return allOps;
}

function createBatchUid() {
  return 'BOP-' + (batchUidSeq++);
}

function getQuickSingleBalanceHtml(draft) {
  if (!draft) return '';
  const normTipo = normalizeOpType(draft.tipo);
  if (normTipo === 'PEDIDO') {
    const cli = (draft.cliente || '').trim();
    if (!cli || isAnonymousClientName(cli)) return '';
    const bal = computeOpBalanceSummary({ tipo: normTipo, cliente: cli, monto: draft.montoManual, abonoParcial: 0 });
    return `<div class="quick-preview-balance">${bal.matched ? (bal.deudaPrevia > 0 ? `Deuda actual: <strong>${fmtMoney(bal.deudaPrevia)}</strong>` : '<span class="text-green">Sin deuda actual ($0)</span>') : 'Cliente sin registro previo (deuda $0)'}</div>`;
  }
  const cli = (draft.cliente || '').trim();
  const bal = computeOpBalanceSummary({
    tipo: normTipo,
    cliente: cli,
    monto: draft.montoManual,
    abonoParcial: draft.abonoParcial
  });
  if (!bal.hasClient) {
    return '<div class="quick-preview-balance">Venta rápida / Consumidor Final (no genera deuda ni crea cliente).</div>';
  }
  const tier = getClientTierMeta(bal.matched ? bal.matched.categoria : 'COBRE');
  const creditCheck = checkCreditLimitForOperation({
    client: bal.matched,
    rawCliente: cli,
    tipo: normTipo,
    montoVenta: bal.montoOp
  });
  const parts = [`<span>Deuda actual: <strong>${fmtMoney(bal.deudaPrevia)}</strong> / <strong>${fmtMoney(tier.limit)}</strong> (${escapeAttr(tier.label)})</span>`];
  if (normTipo === 'VENTA A CREDITO') parts.push(`<span>+ Venta: <strong>${fmtMoney(bal.montoOp)}</strong></span>`);
  else if (normTipo === 'VENTA CONTADO') parts.push(`<span>Contado: <strong>${fmtMoney(bal.montoOp)}</strong></span>`);
  if (bal.abonoSolicitado > 0) parts.push(`<span>Abono aplicado: <strong class="text-green">${fmtMoney(bal.abonoAplicado)}</strong></span>`);
  if (bal.sobrante > 0) {
    parts.push(`<span class="text-green"><strong>Deuda saldada en $0</strong> · Sobrante: <strong>${fmtMoney(bal.sobrante)}</strong></span>`);
  } else {
    parts.push(`<span>Saldo restante: <strong class="${bal.saldoRestante > 0 ? 'text-amber' : 'text-green'}">${fmtMoney(bal.saldoRestante)}</strong></span>`);
  }
  if (!bal.matched) {
    parts.push('<span style="color:#93c5fd;">(Cliente nuevo Nivel Cobre si se guarda así)</span>');
  }
  const blockHtml = creditCheck.blocked
    ? `<div class="credit-limit-inline-warn">⛔ Excede el tope de crédito (${fmtMoney(creditCheck.tope)}) por <strong>${fmtMoney(creditCheck.exceso)}</strong>. Cambiá a Contado o aboná primero.</div>`
    : '';
  return `<div class="quick-preview-balance">${parts.join(' · ')}${blockHtml}</div>`;
}

function getQuickSingleProfitHtml(draft) {
  if (!draft) return '';
  const items = Array.isArray(draft.resolvedItems) ? draft.resolvedItems : [];
  if (!items.length || !isOperationProfitEligible(draft.tipo)) return '';
  const metrics = computeOperationProfitMetrics({
    tipo: draft.tipo,
    items,
    monto: draft.montoManual
  });
  return renderOperationProfitSummaryHtml(metrics, 'quick-profit-strip');
}

function getQuickClientMatchHintHtml(draft) {
  if (!draft) return '';
  const rawCli = (draft.cliente || '').trim();
  if (!rawCli || isAnonymousClientName(rawCli)) return '';
  const exact = findClientByComposite(rawCli);
  if (exact) return '';
  const parts = rawCli.includes('|') ? rawCli.split('|') : [rawCli, ''];
  const matches = findDuplicateClientMatches({
    barberia: (parts[0] || '').trim(),
    barbero: (parts[1] || '').trim()
  });
  if (!matches.length) return '';
  const first = matches[0].client;
  const label = first.barbero ? `${first.barberia} | ${first.barbero}` : first.barberia;
  const safeArg = label.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return `
    <div class="quick-dup-hint">
      🔎 Coincidencia existente detectada: <strong>${escapeAttr(label)}</strong>${first.zona ? ` (${escapeAttr(first.zona)})` : ''}.
      <button type="button" class="btn-sm btn-ghost" style="margin-left:6px; padding:2px 8px; min-height:26px;" onclick="selectQuickPreviewClient('${safeArg}')">Usar existente</button>
    </div>
  `;
}

function syncQuickPreviewDate(val) {
  const iso = normalizeOperationDateISO(val);
  const movFechaEl = document.getElementById('mov-fecha');
  if (movFechaEl) movFechaEl.value = iso;
  if (lastQuickSingleOp) lastQuickSingleOp.fecha = iso;
  if (quickSingleDraft) quickSingleDraft.fecha = iso;
  const dmyEl = document.getElementById('quick-preview-fecha-dmy');
  if (dmyEl) dmyEl.textContent = formatDateDMY(iso);
}

const IA_IMAGE_PROMPT_STORAGE_KEY = 'rapibarbe_ia_image_prompt_v1';

const DEFAULT_IA_IMAGE_PROMPT = [
  'Analizá estas imágenes/capturas de ventas, cobros y pedidos de barbería y devolveme SOLO la lista limpia para pegar en mi sistema.',
  'REGLAS ESTRICTAS:',
  '1. 1 línea = 1 operación independiente. Si un mismo cliente hizo dos cosas (por ejemplo: pagó una deuda y pidió productos, o compró al contado y a crédito), ponelo en DOS renglones separados.',
  '2. NO hagas saltos de línea dentro de una misma operación ni agregues títulos, resúmenes, totales ni texto extra.',
  '3. Usá exactamente este formato separado por barras verticales "|":',
  'CLIENTE | TIPO | PRODUCTOS | MONTO | PAGO | NOTA',
  '4. Valores permitidos en TIPO: VENTA A CREDITO, VENTA CONTADO, ABONO / PAGO, PEDIDO.',
  '5. Valores permitidos en PAGO: EFECTIVO, TRANSFERENCIA, CUENTA CORRIENTE, ENCARGO.',
  '6. En MONTO poné solo el número (sin texto extra). En PRODUCTOS usá cantidad + nombre (ej: 2x Capa negra, 1x VGR V-001) o dejá vacío si es ABONO / PAGO.',
  '7. Si una venta no tiene nombre de cliente, escribí: Consumidor Final.',
  '8. ORDEN NUMÉRICO OBLIGATORIO DE IMÁGENES: Si la serie de imágenes enviadas tiene nombres con un número en orden (por ejemplo, todas llamadas con el mismo número base como 1, 1(1), 1(2), 1(3)... o 2, 2(1), 2(2)...), procesalas y ordená el resultado exactamente en ese orden.',
  '9. El archivo que tiene el número solo sin paréntesis (ej: 1) siempre es el PRIMERO de la secuencia; luego le sigue 1(1) (segundo), 1(2) (tercero), 1(3) (cuarto), y así sucesivamente. Nunca mezcles ni alteres el orden cronológico/secuencial de esa serie.',
  'Ejemplo de salida:',
  'Barbería Diego | ABONO / PAGO | | 20000 | TRANSFERENCIA | Saldo anterior',
  'Barbería Diego | PEDIDO | 2x Capa negra | 10000 | ENCARGO | Llevar el jueves'
].join('\n');

function getCustomIaImagePrompt() {
  try {
    const stored = localStorage.getItem(IA_IMAGE_PROMPT_STORAGE_KEY);
    if (stored && stored.trim()) return stored;
  } catch (e) {
    console.warn('No se pudo leer el prompt personalizado de localStorage:', e);
  }
  if (typeof config === 'object' && config && typeof config.iaImagePrompt === 'string' && config.iaImagePrompt.trim()) {
    return config.iaImagePrompt;
  }
  return '';
}

function getActiveIaImagePrompt() {
  return getCustomIaImagePrompt() || DEFAULT_IA_IMAGE_PROMPT;
}

function updateIaPromptStatusUi() {
  const badge = document.getElementById('ia-prompt-status-badge');
  if (!badge) return;
  const hasCustom = Boolean(getCustomIaImagePrompt());
  badge.className = hasCustom ? 'kpi-badge badge-amber' : 'kpi-badge badge-blue';
  badge.textContent = hasCustom ? '✏️ Prompt personalizado activo' : 'Prompt original activo';
}

function openIaGuideModal() {
  const modal = document.getElementById('ia-guide-prompt-modal');
  if (!modal) return;
  const btn = document.getElementById('btn-copy-ia-image-prompt');
  if (btn) btn.textContent = '📋 Copiar Prompt para Imágenes';
  const pinPanel = document.getElementById('ia-prompt-pin-panel');
  const editorPanel = document.getElementById('ia-prompt-editor-panel');
  const pinInput = document.getElementById('ia-prompt-pin-input');
  const pinErr = document.getElementById('ia-prompt-pin-error');
  if (pinPanel) pinPanel.style.display = 'none';
  if (editorPanel) editorPanel.style.display = 'none';
  if (pinInput) pinInput.value = '';
  if (pinErr) pinErr.style.display = 'none';
  updateIaPromptStatusUi();
  modal.style.display = 'flex';
}

function toggleIaPromptPinPanel() {
  const pinPanel = document.getElementById('ia-prompt-pin-panel');
  const editorPanel = document.getElementById('ia-prompt-editor-panel');
  const pinInput = document.getElementById('ia-prompt-pin-input');
  const pinErr = document.getElementById('ia-prompt-pin-error');
  if (!pinPanel) return;

  if (editorPanel && editorPanel.style.display !== 'none') {
    editorPanel.style.display = 'none';
    return;
  }

  const willShow = pinPanel.style.display === 'none';
  pinPanel.style.display = willShow ? 'flex' : 'none';
  if (pinErr) pinErr.style.display = 'none';
  if (pinInput) {
    pinInput.value = '';
    if (willShow) setTimeout(() => pinInput.focus(), 40);
  }
}

function cancelIaPromptPin() {
  const pinPanel = document.getElementById('ia-prompt-pin-panel');
  const pinInput = document.getElementById('ia-prompt-pin-input');
  const pinErr = document.getElementById('ia-prompt-pin-error');
  if (pinPanel) pinPanel.style.display = 'none';
  if (pinInput) pinInput.value = '';
  if (pinErr) pinErr.style.display = 'none';
}

function verifyIaPromptPin() {
  const pinInput = document.getElementById('ia-prompt-pin-input');
  const pinErr = document.getElementById('ia-prompt-pin-error');
  const pinPanel = document.getElementById('ia-prompt-pin-panel');
  const editorPanel = document.getElementById('ia-prompt-editor-panel');
  const textarea = document.getElementById('ia-prompt-editor-textarea');
  const entered = String(pinInput?.value || '').trim();
  const expected = String((typeof config === 'object' && config && config.pin) ? config.pin : '1234').trim();

  if (entered !== expected) {
    if (pinErr) {
      pinErr.textContent = 'Clave incorrecta. No se abrió la edición del prompt.';
      pinErr.style.display = 'block';
    }
    if (pinInput) {
      pinInput.value = '';
      pinInput.focus();
    }
    showToast('🔒 Clave incorrecta');
    return;
  }

  if (pinErr) pinErr.style.display = 'none';
  if (pinPanel) pinPanel.style.display = 'none';
  if (pinInput) pinInput.value = '';
  if (textarea) textarea.value = getActiveIaImagePrompt();
  if (editorPanel) {
    editorPanel.style.display = 'flex';
    if (textarea) setTimeout(() => textarea.focus(), 40);
  }
}

function saveIaImagePrompt() {
  const textarea = document.getElementById('ia-prompt-editor-textarea');
  const editorPanel = document.getElementById('ia-prompt-editor-panel');
  const nextPrompt = String(textarea?.value || '').trim();
  if (!nextPrompt) {
    showToast('El prompt no puede estar vacío');
    if (textarea) textarea.focus();
    return;
  }
  try {
    localStorage.setItem(IA_IMAGE_PROMPT_STORAGE_KEY, nextPrompt);
  } catch (e) {
    console.warn('No se pudo guardar el prompt en localStorage:', e);
  }
  if (typeof config === 'object' && config) {
    config.iaImagePrompt = nextPrompt;
    if (typeof saveConfigLocal === 'function') saveConfigLocal();
  }
  if (editorPanel) editorPanel.style.display = 'none';
  updateIaPromptStatusUi();
  showToast('✅ Prompt personalizado guardado');
}

function restoreDefaultIaImagePrompt() {
  const textarea = document.getElementById('ia-prompt-editor-textarea');
  try {
    localStorage.removeItem(IA_IMAGE_PROMPT_STORAGE_KEY);
  } catch (e) {
    console.warn('No se pudo limpiar el prompt de localStorage:', e);
  }
  if (typeof config === 'object' && config) {
    delete config.iaImagePrompt;
    if (typeof saveConfigLocal === 'function') saveConfigLocal();
  }
  if (textarea) textarea.value = DEFAULT_IA_IMAGE_PROMPT;
  updateIaPromptStatusUi();
  showToast('↩️ Prompt original restaurado');
}

function cancelIaPromptEdit() {
  const editorPanel = document.getElementById('ia-prompt-editor-panel');
  if (editorPanel) editorPanel.style.display = 'none';
}

function copyIaImagePrompt() {
  const promptText = getActiveIaImagePrompt();

  const btn = document.getElementById('btn-copy-ia-image-prompt');
  const markCopied = () => {
    if (btn) {
      btn.textContent = '✅ ¡Prompt copiado!';
      setTimeout(() => {
        btn.textContent = '📋 Copiar Prompt para Imágenes';
      }, 2200);
    }
    showToast('✅ Prompt copiado · Pegalo en Gemini o ChatGPT con tus capturas');
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(promptText).then(markCopied).catch(() => {
      try {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        markCopied();
      } catch (e) {
        showToast('No se pudo copiar automáticamente');
      }
    });
  } else {
    try {
      const ta = document.createElement('textarea');
      ta.value = promptText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      markCopied();
    } catch (e) {
      showToast('No se pudo copiar automáticamente');
    }
  }
}

function buildInlineProductPickerHtml(opts) {
  const {
    inputId,
    qtyId,
    boxId,
    editBtnId,
    selectFnName,
    prefixArg = '',
    addFnExpr,
    mode,
    placeholder = 'Producto o código ART-...'
  } = opts;
  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const jsPrefix = escJs(prefixArg);
  const jsInput = escJs(inputId);
  const jsBox = escJs(boxId);
  const jsEditBtn = escJs(editBtnId);
  const jsMode = escJs(mode);
  const fallbackAddExpr = `() => { ${addFnExpr} }`;

  return `
    <div class="picker-box inline-op-picker-box autocomplete-wrap">
      <div class="inline-op-picker-head">
        <label style="font-size:11.5px; font-weight:700; color:#93c5fd; margin:0;">📦 Stock / Productos</label>
        <div class="inline-op-chip-actions">
          <button type="button" id="${escapeAttr(editBtnId)}" class="btn-sm btn-edit-inline-chip" style="display:none;" onclick="openEditProductFromOpInput('${jsInput}')" title="Editar este producto en Stock">✏️ Editar</button>
          <button type="button" class="btn-sm btn-create-cli" onclick="openProductModalFromOp('${jsInput}')" title="Crear nuevo artículo en Stock sin salir">+ Nuevo</button>
        </div>
      </div>
      <div class="picker-row">
        <input type="text" id="${escapeAttr(inputId)}" autocomplete="off" placeholder="${escapeAttr(placeholder)}" oninput="onOpProductSearchInput('${jsInput}', '${jsBox}', '${escJs(selectFnName)}', '${jsEditBtn}', '${jsPrefix}')" onchange="updateOpProductEditBtn('${jsInput}', '${jsEditBtn}')" onkeydown="handleProductPickerKeydown(event, '${jsInput}', '${jsBox}', ${fallbackAddExpr}, '${jsMode}')" />
        <div class="picker-qty-stepper">
          <button type="button" class="picker-step-btn" onclick="stepPickerQty('${escJs(qtyId)}', -1)" aria-label="Restar cantidad">−</button>
          <input type="number" id="${escapeAttr(qtyId)}" value="1" min="1" style="width:46px; text-align:center;" onkeydown="handleProductQtyKeydown(event, ${fallbackAddExpr})" />
          <button type="button" class="picker-step-btn" onclick="stepPickerQty('${escJs(qtyId)}', 1)" aria-label="Sumar cantidad">+</button>
        </div>
        <button type="button" class="btn-ghost picker-add-btn" onclick="${addFnExpr}" title="Agregar producto">+</button>
      </div>
      <div id="${escapeAttr(boxId)}" class="cli-suggest-list" style="display:none;"></div>
    </div>
  `;
}

function buildInlineCartItemsHtml(items, scopeKey, handlers) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return '';
  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  return list.map((item, idx) => {
    const qty = Math.max(1, Number(item.qty) || 1);
    const precio = Math.max(0, Number(item.precio) || 0);
    const sub = qty * precio;
    const prod = (db.inv || []).find(p => String(p.codigo || '').toUpperCase() === String(item.codigo || '').toUpperCase());
    const safeCode = escapeAttr(item.codigo || '');
    const jsCode = escJs(prod ? prod.codigo : item.codigo || '');
    const thumbSrc = prod ? getInvThumbSrc(prod) : '';
    const stockLive = prod ? getEffectiveInvStock(prod) : null;
    const isCombo = prod ? isInvCombo(prod) : false;
    const cartCtx = escJs(handlers.editCartContext || 'cart');

    return `
      <div class="cart-item-card cart-item-card-compact">
        <div class="cart-item-top">
          <button type="button" class="cart-item-thumb-btn" onclick="${thumbSrc && prod ? `openProductLightbox('${jsCode}')` : (prod ? `openProductModalFromOp('${cartCtx}', '${jsCode}')` : '')}" title="${thumbSrc ? 'Ver foto ampliada' : (prod ? 'Editar en Stock' : 'Producto')}">
            ${thumbSrc
              ? `<img src="${thumbSrc}" class="cart-item-thumb" alt="${escapeAttr(item.producto)}" />`
              : `<span class="cart-item-thumb-empty">${isCombo ? '🎁' : '📦'}</span>`
            }
          </button>
          <div class="cart-item-info">
            <div class="cart-item-title">${escapeAttr(item.producto)}</div>
            <div class="cart-item-meta">
              <span>${safeCode || 'Manual'}</span>
              ${stockLive !== null ? `<span>· Stock: <strong>${stockLive} u.</strong></span>` : ''}
            </div>
          </div>
          <div class="cart-item-head-actions">
            ${prod ? `<button type="button" class="cart-item-edit-btn" onclick="openProductModalFromOp('${cartCtx}', '${jsCode}')" title="Editar artículo en Stock">✏️</button>` : ''}
            <button type="button" class="cart-item-del-btn" onclick="${handlers.onRemove(idx)}" title="Quitar producto">✕</button>
          </div>
        </div>
        <div class="cart-item-controls">
          <div class="cart-qty-stepper">
            <button type="button" class="cart-qty-btn" onclick="${handlers.onQtyDelta(idx, -1)}" aria-label="Restar 1">−</button>
            <input type="number" min="1" step="1" class="cart-qty-input" value="${qty}" oninput="${handlers.onQtySet(idx, 'this.value', false)}" onchange="${handlers.onQtySet(idx, 'this.value', true)}" aria-label="Cantidad" />
            <button type="button" class="cart-qty-btn" onclick="${handlers.onQtyDelta(idx, 1)}" aria-label="Sumar 1">+</button>
          </div>
          <label class="cart-price-field" title="Precio unitario en esta operación">
            <span>$</span>
            <input type="number" min="0" step="any" class="cart-price-input" value="${precio}" oninput="${handlers.onPriceSet(idx, 'this.value', false)}" onchange="${handlers.onPriceSet(idx, 'this.value', true)}" aria-label="Precio unitario" />
          </label>
          <strong class="cart-item-sub" id="${escapeAttr(scopeKey)}-sub-${idx}">${fmtMoney(sub)}</strong>
        </div>
      </div>
    `;
  }).join('');
}

function prefillClientModalFromRawName(rawTyped) {
  const clean = String(rawTyped || '').trim();
  if (!clean || isAnonymousClientName(clean)) return;
  if (clean.includes('|')) {
    const parts = clean.split('|');
    const bEl = document.getElementById('cli-barberia');
    const pEl = document.getElementById('cli-barbero');
    if (bEl) bEl.value = (parts[0] || '').trim();
    if (pEl) pEl.value = (parts[1] || '').trim();
  } else {
    const bEl = document.getElementById('cli-barberia');
    if (bEl) bEl.value = clean;
  }
}

function openCreateClientFromQuickPreview() {
  returnNewClientToSaleForm = false;
  returnEditedClientContext = { targetInputId: 'quick-preview-cliente', isCreate: true };
  openClientModal(null);
  const rawTyped = (document.getElementById('quick-preview-cliente')?.value || quickSingleDraft?.cliente || '').trim();
  prefillClientModalFromRawName(rawTyped);
}

function openCreateClientFromBatchGroup(groupId) {
  const inputId = `batch-group-${groupId}-cliente`;
  returnNewClientToSaleForm = false;
  returnEditedClientContext = { targetInputId: inputId, batchGroupId: groupId, isCreate: true };
  openClientModal(null);
  const grpOp = pendingBatchOps.find(x => x._groupId === groupId);
  const rawTyped = (document.getElementById(inputId)?.value || grpOp?.cliente || '').trim();
  prefillClientModalFromRawName(rawTyped);
}

function openEditClientFromBatchGroup(groupId) {
  const inputId = `batch-group-${groupId}-cliente`;
  const inp = document.getElementById(inputId);
  const grpOp = pendingBatchOps.find(x => x._groupId === groupId);
  const matched = resolveMatchedClientForEdit(inp ? inp.value : (grpOp?.cliente || ''));
  if (!matched) {
    showToast('Seleccioná un cliente registrado para editarlo o tocá "+ Crear cliente"');
    return;
  }
  returnNewClientToSaleForm = false;
  returnEditedClientContext = { targetInputId: inputId, batchGroupId: groupId };
  openClientModal(matched.id);
}

function resolveProductToAddFromPicker(inputId, forcedCodigo = null) {
  const searchEl = document.getElementById(inputId);
  if (forcedCodigo) {
    return (db.inv || []).find(p => String(p.codigo || '').toUpperCase() === String(forcedCodigo).toUpperCase()) || null;
  }
  const raw = (searchEl?.value || '').trim();
  if (!raw) return null;
  const code = raw.split('|')[0].trim().toUpperCase();
  return (db.inv || []).find(p => String(p.codigo || '').toUpperCase() === code)
    || (findProductSuggestions(raw, 1)[0]?.product || null);
}

function renderQuickSingleItemsList() {
  const listEl = document.getElementById('quick-preview-items-list');
  if (!listEl || !quickSingleDraft) return;
  listEl.innerHTML = buildInlineCartItemsHtml(quickSingleDraft.resolvedItems, 'quick-item', {
    editCartContext: 'quick-cart',
    onRemove: (i) => `removeQuickSingleProduct(${i})`,
    onQtyDelta: (i, d) => `changeQuickSingleProductQty(${i}, ${d})`,
    onQtySet: (i, valExpr, commit) => `setQuickSingleProductQty(${i}, ${valExpr}, ${commit})`,
    onPriceSet: (i, valExpr, commit) => `setQuickSingleProductPrice(${i}, ${valExpr}, ${commit})`
  });
}

function syncQuickSingleTotalsFromItems() {
  if (!quickSingleDraft) return;
  const items = Array.isArray(quickSingleDraft.resolvedItems) ? quickSingleDraft.resolvedItems : [];
  if (items.length) {
    const total = items.reduce((acc, it) => acc + (Math.max(1, Number(it.qty) || 1) * Math.max(0, Number(it.precio) || 0)), 0);
    quickSingleDraft.montoManual = Math.round(total);
    quickSingleDraft.notas = items.map(it => `${Math.max(1, Number(it.qty) || 1)}x ${it.producto}`).join(', ');
    const montoEl = document.getElementById('quick-preview-monto');
    const detEl = document.getElementById('quick-preview-detalle');
    if (montoEl) montoEl.value = quickSingleDraft.montoManual;
    if (detEl) detEl.value = quickSingleDraft.notas;
  }
  lastQuickSingleOp = { ...quickSingleDraft };
  updateQuickSingleCardUI();
}

function addQuickSingleProduct(forcedCodigo = null) {
  if (!quickSingleDraft) return;
  const prod = resolveProductToAddFromPicker('quick-prod-pick-search', forcedCodigo);
  if (!prod) {
    showToast('Producto no encontrado en stock. Usá "+ Nuevo" para crearlo.');
    return;
  }
  const qtyEl = document.getElementById('quick-prod-pick-qty');
  const qty = Math.max(1, Math.round(Number(qtyEl?.value) || 1));
  if (!Array.isArray(quickSingleDraft.resolvedItems)) quickSingleDraft.resolvedItems = [];
  const existing = quickSingleDraft.resolvedItems.find(x => String(x.codigo || '').toUpperCase() === String(prod.codigo || '').toUpperCase());
  if (existing) existing.qty = Math.max(1, (Number(existing.qty) || 1) + qty);
  else quickSingleDraft.resolvedItems.push({ codigo: prod.codigo, producto: prod.producto, qty, precio: Math.max(0, Number(prod.venta) || 0) });

  const searchEl = document.getElementById('quick-prod-pick-search');
  if (searchEl) searchEl.value = '';
  if (qtyEl) qtyEl.value = 1;
  updateOpProductEditBtn('quick-prod-pick-search', 'quick-edit-prod-btn');
  hideSuggestionBox('quick-prod-pick-suggestions');
  renderQuickSingleItemsList();
  syncQuickSingleTotalsFromItems();
}

function removeQuickSingleProduct(idx) {
  if (!quickSingleDraft || !Array.isArray(quickSingleDraft.resolvedItems)) return;
  quickSingleDraft.resolvedItems.splice(idx, 1);
  renderQuickSingleItemsList();
  if (quickSingleDraft.resolvedItems.length) {
    syncQuickSingleTotalsFromItems();
  } else {
    lastQuickSingleOp = { ...quickSingleDraft };
    updateQuickSingleCardUI();
  }
}

function changeQuickSingleProductQty(idx, delta) {
  if (!quickSingleDraft?.resolvedItems?.[idx]) return;
  const item = quickSingleDraft.resolvedItems[idx];
  item.qty = Math.max(1, Math.round((Number(item.qty) || 1) + delta));
  renderQuickSingleItemsList();
  syncQuickSingleTotalsFromItems();
}

function setQuickSingleProductQty(idx, rawVal, commit = false) {
  if (!quickSingleDraft?.resolvedItems?.[idx]) return;
  const item = quickSingleDraft.resolvedItems[idx];
  const parsed = Math.round(Number(rawVal));
  if (!commit && (!Number.isFinite(parsed) || parsed < 1)) return;
  item.qty = Math.max(1, Number.isFinite(parsed) ? parsed : 1);
  const subEl = document.getElementById(`quick-item-sub-${idx}`);
  if (subEl) subEl.textContent = fmtMoney(item.qty * (Number(item.precio) || 0));
  syncQuickSingleTotalsFromItems();
  if (commit) renderQuickSingleItemsList();
}

function setQuickSingleProductPrice(idx, rawVal, commit = false) {
  if (!quickSingleDraft?.resolvedItems?.[idx]) return;
  const item = quickSingleDraft.resolvedItems[idx];
  const parsed = Number(rawVal);
  if (!commit && (!Number.isFinite(parsed) || parsed < 0)) return;
  item.precio = Math.max(0, Number.isFinite(parsed) ? parsed : 0);
  const subEl = document.getElementById(`quick-item-sub-${idx}`);
  if (subEl) subEl.textContent = fmtMoney((Number(item.qty) || 1) * item.precio);
  syncQuickSingleTotalsFromItems();
  if (commit) renderQuickSingleItemsList();
}

function addAnotherOpFromQuickPreview() {
  if (!quickSingleDraft) return;
  const baseOp = {
    ...quickSingleDraft,
    _uid: createBatchUid(),
    _groupId: 'GRP-' + (batchGroupSeq++),
    totalCalculado: Number(quickSingleDraft.montoManual) || 0,
    resolvedItems: Array.isArray(quickSingleDraft.resolvedItems) ? quickSingleDraft.resolvedItems.map(it => ({ ...it })) : []
  };
  const nextTipo = baseOp.tipo === 'ABONO / PAGO' ? 'PEDIDO' : 'ABONO / PAGO';
  const secondOp = {
    _uid: createBatchUid(),
    _groupId: baseOp._groupId,
    tipo: nextTipo,
    medio: nextTipo === 'PEDIDO' ? 'ENCARGO' : 'EFECTIVO',
    cliente: baseOp.cliente,
    zona: baseOp.zona,
    fecha: baseOp.fecha || todayISO(),
    fechaProgramada: baseOp.fecha || todayISO(),
    resolvedItems: [],
    montoManual: 0,
    totalCalculado: 0,
    abonoParcial: 0,
    sena: 0,
    notas: '',
    obs: ''
  };
  dismissQuickSinglePreview();
  renderBatchReview([baseOp, secondOp]);
  showToast('➕ Agregá la segunda operación para este cliente');
}

function showQuickSinglePreview(op) {
  const box = document.getElementById('quick-single-preview');
  if (!box) return;

  const normTipo = normalizeOpType(op.tipo);
  const resolvedItems = Array.isArray(op.resolvedItems) ? op.resolvedItems.map(it => ({ ...it })) : [];
  if (!resolvedItems.length && Array.isArray(op.items) && op.items.length) {
    op.items.forEach(it => {
      const prod = db.inv.find(p => p.codigo === it.codigo) || findBestInventoryMatch(it.codigo || it.producto || it.name || '');
      if (prod) {
        resolvedItems.push({ codigo: prod.codigo, producto: prod.producto, qty: Number(it.qty) || 1, precio: Number(it.precio ?? prod.venta) || 0 });
      }
    });
  }
  if (!resolvedItems.length && normTipo !== 'ABONO / PAGO' && normTipo !== 'TAREA' && normTipo !== 'PAGO FACTURA') {
    const rawDetailText = (op.detalle || op.notas || '').trim();
    if (rawDetailText) {
      const aliasMatched = matchInventoryItemsFromLine(rawDetailText);
      aliasMatched.forEach(it => resolvedItems.push(it));
    }
  }

  let monto = Number(op.montoManual ?? op.totalCalculado) || 0;
  if (!monto && resolvedItems.length) {
    monto = resolvedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
  }
  const abonoParcial = Math.max(0, Number(op.abonoParcial) || 0);
  const rawCli = (op.cliente || '').trim();
  const cli = (!rawCli || isAnonymousClientName(rawCli)) ? CONSUMIDOR_FINAL_COMPOSITE : rawCli;
  const zona = resolveOperationZona({ ...op, cliente: cli });
  const fechaISO = normalizeOperationDateISO(op.fecha || op.fechaProgramada || document.getElementById('mov-fecha')?.value || todayISO());
  const medio = op.medio || (normTipo === 'VENTA A CREDITO' ? 'CUENTA CORRIENTE' : (normTipo === 'PEDIDO' ? 'ENCARGO' : 'EFECTIVO'));
  const detalle = (op.detalle || (resolvedItems.length ? resolvedItems.map(i => `${i.qty}x ${i.producto}`).join(', ') : (op.notas || '')) || '').trim();
  const obs = (op.obs || (op.detalle && op.notas && op.notas !== op.detalle ? op.notas : '') || '').trim();

  if (document.getElementById('mov-fecha')) document.getElementById('mov-fecha').value = fechaISO;

  quickSingleDraft = {
    ...op,
    tipo: normTipo,
    medio,
    cliente: cli,
    zona,
    fecha: fechaISO,
    montoManual: monto,
    abonoParcial,
    sena: Number(op.sena) || 0,
    notas: detalle,
    obs,
    resolvedItems
  };
  lastQuickSingleOp = { ...quickSingleDraft };

  const isAnon = isAnonymousClientName(cli);
  const showAbonoRow = (normTipo === 'VENTA A CREDITO' || (normTipo === 'VENTA CONTADO' && !isAnon));
  const showPicker = normTipo !== 'ABONO / PAGO' && normTipo !== 'TAREA' && normTipo !== 'PAGO FACTURA';
  const { matched } = isAnon ? { matched: null } : findLiveClientMatchInfo(cli);
  const deudaActual = matched ? getClientBalance(matched) : 0;
  const suggestionsHtml = renderClientSuggestionsHtml(cli, 'selectQuickPreviewClient');

  box.style.display = 'flex';
  box.innerHTML = `
    <div class="quick-preview-top">
      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
        <span class="kpi-badge badge-green">⚡ Modo Rápido (Edición Directa)</span>
        <span id="quick-preview-zona-badge" class="kpi-badge badge-purple" style="${zona && zona !== 'MOSTRADOR / SIN ZONA' && zona !== 'SIN ZONA' ? '' : 'display:none;'}">📍 ${escapeAttr(zona)}</span>
      </div>
      <button type="button" class="btn-icon btn-icon-del" onclick="dismissQuickSinglePreview()" title="Eliminar / cerrar esta operación">🗑</button>
    </div>

    <div id="quick-preview-alert" class="inline-alert inline-alert-error" style="display:none;"></div>

    <div class="quick-preview-grid">
      <div class="quick-preview-field">
        <label for="quick-preview-tipo">Tipo</label>
        <select id="quick-preview-tipo" onchange="updateQuickSingleField('tipo', this.value)">
          <option value="VENTA A CREDITO" ${normTipo === 'VENTA A CREDITO' ? 'selected' : ''}>📝 Venta a Crédito</option>
          <option value="VENTA CONTADO" ${normTipo === 'VENTA CONTADO' ? 'selected' : ''}>✅ Venta de Contado</option>
          <option value="ABONO / PAGO" ${normTipo === 'ABONO / PAGO' ? 'selected' : ''}>💵 Abono / Cobro</option>
          <option value="PEDIDO" ${normTipo === 'PEDIDO' ? 'selected' : ''}>📦 Pedido</option>
        </select>
      </div>

      <div class="quick-preview-field" id="quick-preview-medio-wrap" style="${normTipo === 'PEDIDO' ? 'display:none;' : ''}">
        <label for="quick-preview-medio">Medio / Condición</label>
        <select id="quick-preview-medio" onchange="updateQuickSingleField('medio', this.value)">
          <option value="EFECTIVO" ${medio === 'EFECTIVO' ? 'selected' : ''}>Efectivo</option>
          <option value="TRANSFERENCIA" ${medio === 'TRANSFERENCIA' ? 'selected' : ''}>Transferencia / MP</option>
          <option value="CUENTA CORRIENTE" ${medio === 'CUENTA CORRIENTE' ? 'selected' : ''}>Cuenta Corriente</option>
        </select>
      </div>

      <div class="quick-preview-field quick-preview-field-full autocomplete-wrap">
        <label for="quick-preview-cliente">
          <span>Cliente</span>
          <span class="inline-op-chip-actions">
            <button type="button" id="quick-preview-edit-client-btn" class="btn-sm btn-edit-inline-chip" style="padding:2px 8px; font-size:10.5px; ${matched ? 'display:inline-flex;' : 'display:none;'}" onclick="openEditClientFromOpInput('quick-preview-cliente')" title="Editar datos de este cliente">✏️ Editar</button>
            <button type="button" class="btn-sm btn-create-cli" style="padding:2px 8px; font-size:10.5px; min-height:26px;" onclick="openCreateClientFromQuickPreview()" title="Crear cliente nuevo y vincularlo">+ Crear cliente</button>
            <button type="button" class="btn-sm btn-pay" style="padding:2px 8px; font-size:10.5px;" onclick="fillQuickPreviewConsumidorFinal()">⚡ Mostrador</button>
          </span>
        </label>
        <input type="text" id="quick-preview-cliente" autocomplete="off" value="${escapeAttr(isAnon && normTipo === 'VENTA CONTADO' ? '' : cli)}" placeholder="Escribí nombre, barbería, apodo o elegí..." oninput="updateQuickSingleField('cliente', this.value)" onchange="updateQuickSingleField('cliente', this.value)" onkeydown="handleClientAutocompleteKeydown(event, 'quick-preview-cliente', 'quick-preview-client-suggestions', 'quick-preview')" />
        <div id="quick-preview-client-suggestions" class="cli-suggest-list" style="${suggestionsHtml ? 'display:flex;' : 'display:none;'}">${suggestionsHtml}</div>
      </div>

      <div class="quick-preview-field">
        <label for="quick-preview-fecha">📅 Fecha</label>
        <div class="date-input-with-dmy">
          <input type="date" id="quick-preview-fecha" value="${escapeAttr(fechaISO)}" onchange="syncQuickPreviewDate(this.value)" />
          <span id="quick-preview-fecha-dmy" class="date-dmy-chip">${escapeAttr(formatDateDMY(fechaISO))}</span>
        </div>
      </div>

      <div class="quick-preview-field">
        <label for="quick-preview-monto">Total ($)</label>
        <input type="number" id="quick-preview-monto" class="quick-preview-amount-big" min="0" step="any" value="${monto}" oninput="updateQuickSingleField('montoManual', this.value)" />
      </div>

      <div class="quick-preview-field quick-preview-field-full" id="quick-preview-picker-wrap" style="${showPicker ? '' : 'display:none;'}">
        ${buildInlineProductPickerHtml({
          inputId: 'quick-prod-pick-search',
          qtyId: 'quick-prod-pick-qty',
          boxId: 'quick-prod-pick-suggestions',
          editBtnId: 'quick-edit-prod-btn',
          selectFnName: 'selectQuickProductChip',
          addFnExpr: 'addQuickSingleProduct()',
          mode: 'quick'
        })}
        <div id="quick-preview-items-list" class="cart-list" style="margin-top:6px;"></div>
      </div>

      <div class="quick-preview-field" id="quick-preview-sena-wrap" style="${normTipo === 'PEDIDO' ? '' : 'display:none;'}">
        <label for="quick-preview-sena">Seña ($)</label>
        <input type="number" id="quick-preview-sena" min="0" step="any" value="${Number(op.sena) || 0}" oninput="updateQuickSingleField('sena', this.value)" />
      </div>

      <div class="quick-preview-field quick-preview-field-full" id="quick-preview-abono-wrap" style="${showAbonoRow ? '' : 'display:none;'}">
        <label for="quick-preview-abono">
          <span id="quick-preview-abono-label">${normTipo === 'VENTA CONTADO' ? 'Abono a deuda previa ($)' : 'Abono / Entrega simultánea ($)'}</span>
          <button type="button" id="quick-preview-fill-debt-btn" class="btn-sm btn-pay" style="padding:2px 8px; font-size:10.5px; ${deudaActual > 0 ? 'display:inline-block;' : 'display:none;'}" onclick="fillQuickPreviewPendingDebt()">⚡ Saldar (${fmtMoney(deudaActual)})</button>
        </label>
        <input type="number" id="quick-preview-abono" min="0" step="any" value="${abonoParcial || ''}" placeholder="0" oninput="updateQuickSingleField('abonoParcial', this.value)" />
      </div>

      <div class="quick-preview-field">
        <label for="quick-preview-detalle">Detalle</label>
        <input type="text" id="quick-preview-detalle" value="${escapeAttr(detalle)}" placeholder="Productos o concepto..." oninput="updateQuickSingleField('notas', this.value)" />
      </div>

      <div class="quick-preview-field">
        <label for="quick-preview-obs">Nota</label>
        <input type="text" id="quick-preview-obs" value="${escapeAttr(obs)}" placeholder="Opcional" oninput="updateQuickSingleField('obs', this.value)" />
      </div>
    </div>

    <div id="quick-preview-balance-wrap">${getQuickSingleBalanceHtml(quickSingleDraft)}</div>
    <div id="quick-preview-profit-wrap">${getQuickSingleProfitHtml(quickSingleDraft)}</div>
    <div id="quick-preview-dup-hint-wrap">${getQuickClientMatchHintHtml(quickSingleDraft)}</div>

    <button type="button" class="btn-ghost btn-full mov-add-subop-btn" onclick="addAnotherOpFromQuickPreview()">+ Agregar otra operación para este cliente</button>

    <div class="quick-preview-actions">
      <button type="button" id="btn-confirm-quick-preview" class="btn-primary" style="padding:9px 14px; font-size:12.5px; flex:1;" onclick="confirmQuickSinglePreview()">✅ Confirmar y Guardar</button>
      <button type="button" class="btn-ghost" style="padding:9px 12px; font-size:12px;" onclick="transferQuickSingleToForm()">📋 Pasar al form</button>
    </div>
  `;
  renderQuickSingleItemsList();
}

function updateQuickSingleField(field, value) {
  if (!quickSingleDraft) return;
  const alertEl = document.getElementById('quick-preview-alert');
  if (alertEl) { alertEl.style.display = 'none'; alertEl.textContent = ''; }

  if (field === 'tipo') {
    quickSingleDraft.tipo = normalizeOpType(value);
  } else if (field === 'medio') {
    quickSingleDraft.medio = value;
  } else if (field === 'cliente') {
    const clean = String(value || '').trim();
    quickSingleDraft.cliente = clean || CONSUMIDOR_FINAL_COMPOSITE;
    quickSingleDraft.zona = resolveOperationZona({ cliente: quickSingleDraft.cliente });
  } else if (field === 'montoManual') {
    quickSingleDraft.montoManual = Math.max(0, Number(value) || 0);
  } else if (field === 'abonoParcial') {
    quickSingleDraft.abonoParcial = Math.max(0, Number(value) || 0);
  } else if (field === 'sena') {
    quickSingleDraft.sena = Math.max(0, Number(value) || 0);
  } else if (field === 'notas') {
    quickSingleDraft.notas = String(value || '');
  } else if (field === 'obs') {
    quickSingleDraft.obs = String(value || '');
  }

  lastQuickSingleOp = { ...quickSingleDraft };
  updateQuickSingleCardUI();
}

function selectQuickPreviewClient(composite) {
  if (!quickSingleDraft) return;
  quickSingleDraft.cliente = composite;
  quickSingleDraft.zona = resolveOperationZona({ cliente: composite });
  lastQuickSingleOp = { ...quickSingleDraft };
  const cliInput = document.getElementById('quick-preview-cliente');
  if (cliInput) cliInput.value = composite;
  updateQuickSingleCardUI();
  hideSuggestionBox('quick-preview-client-suggestions');
}

function fillQuickPreviewConsumidorFinal() {
  if (!quickSingleDraft) return;
  quickSingleDraft.tipo = 'VENTA CONTADO';
  quickSingleDraft.cliente = CONSUMIDOR_FINAL_COMPOSITE;
  quickSingleDraft.zona = '';
  lastQuickSingleOp = { ...quickSingleDraft };
  const tipoEl = document.getElementById('quick-preview-tipo');
  if (tipoEl) tipoEl.value = 'VENTA CONTADO';
  const cliEl = document.getElementById('quick-preview-cliente');
  if (cliEl) cliEl.value = CONSUMIDOR_FINAL_COMPOSITE;
  updateQuickSingleCardUI();
}

function fillQuickPreviewPendingDebt() {
  if (!quickSingleDraft) return;
  const { matched } = findLiveClientMatchInfo(quickSingleDraft.cliente);
  if (!matched) return;
  const deuda = getClientBalance(matched);
  quickSingleDraft.abonoParcial = deuda > 0 ? deuda : 0;
  lastQuickSingleOp = { ...quickSingleDraft };
  const abonoEl = document.getElementById('quick-preview-abono');
  if (abonoEl) abonoEl.value = quickSingleDraft.abonoParcial;
  updateQuickSingleCardUI();
}

function updateQuickSingleCardUI() {
  if (!quickSingleDraft) return;
  const normTipo = normalizeOpType(quickSingleDraft.tipo);
  const cli = (quickSingleDraft.cliente || '').trim();
  const isAnon = !cli || isAnonymousClientName(cli);
  const zona = quickSingleDraft.zona || resolveOperationZona({ cliente: cli });

  const zonaBadge = document.getElementById('quick-preview-zona-badge');
  if (zonaBadge) {
    if (zona && zona !== 'MOSTRADOR / SIN ZONA' && zona !== 'SIN ZONA') {
      zonaBadge.textContent = `📍 ${zona}`;
      zonaBadge.style.display = 'inline-flex';
    } else {
      zonaBadge.style.display = 'none';
    }
  }

  const medioWrap = document.getElementById('quick-preview-medio-wrap');
  if (medioWrap) medioWrap.style.display = normTipo === 'PEDIDO' ? 'none' : 'flex';

  const senaWrap = document.getElementById('quick-preview-sena-wrap');
  if (senaWrap) senaWrap.style.display = normTipo === 'PEDIDO' ? 'flex' : 'none';

  const pickerWrap = document.getElementById('quick-preview-picker-wrap');
  if (pickerWrap) pickerWrap.style.display = (normTipo !== 'ABONO / PAGO' && normTipo !== 'TAREA' && normTipo !== 'PAGO FACTURA') ? 'flex' : 'none';

  const abonoWrap = document.getElementById('quick-preview-abono-wrap');
  const abonoLabel = document.getElementById('quick-preview-abono-label');
  const fillDebtBtn = document.getElementById('quick-preview-fill-debt-btn');
  const showAbono = (normTipo === 'VENTA A CREDITO' || (normTipo === 'VENTA CONTADO' && !isAnon));
  if (abonoWrap) abonoWrap.style.display = showAbono ? 'flex' : 'none';
  if (abonoLabel) abonoLabel.textContent = normTipo === 'VENTA CONTADO' ? 'Abono a deuda previa ($)' : 'Abono / Entrega simultánea ($)';

  const { matched } = isAnon ? { matched: null } : findLiveClientMatchInfo(cli);
  const editCliBtn = document.getElementById('quick-preview-edit-client-btn');
  if (editCliBtn) {
    editCliBtn.style.display = matched ? 'inline-flex' : 'none';
  }
  const deudaActual = matched ? getClientBalance(matched) : 0;
  if (fillDebtBtn) {
    if (deudaActual > 0 && showAbono) {
      fillDebtBtn.textContent = `⚡ Saldar (${fmtMoney(deudaActual)})`;
      fillDebtBtn.style.display = 'inline-block';
    } else {
      fillDebtBtn.style.display = 'none';
    }
  }

  const suggestBox = document.getElementById('quick-preview-client-suggestions');
  if (suggestBox) {
    const cliEl = document.getElementById('quick-preview-cliente');
    const typedCli = cliEl ? cliEl.value : cli;
    const html = renderClientSuggestionsHtml(typedCli, 'selectQuickPreviewClient');
    suggestBox.innerHTML = html;
    suggestBox.style.display = html ? 'flex' : 'none';
  }

  const balWrap = document.getElementById('quick-preview-balance-wrap');
  if (balWrap) balWrap.innerHTML = getQuickSingleBalanceHtml(quickSingleDraft);

  const profitWrap = document.getElementById('quick-preview-profit-wrap');
  if (profitWrap) profitWrap.innerHTML = getQuickSingleProfitHtml(quickSingleDraft);

  const dupHintWrap = document.getElementById('quick-preview-dup-hint-wrap');
  if (dupHintWrap) dupHintWrap.innerHTML = getQuickClientMatchHintHtml(quickSingleDraft);
}

function transferQuickSingleToForm() {
  if (!quickSingleDraft) return;
  applyParsedCommandToForm(quickSingleDraft);
  dismissQuickSinglePreview();
  showToast('📋 Operación cargada en el formulario sin perder datos');
}

function dismissQuickSinglePreview() {
  lastQuickSingleOp = null;
  quickSingleDraft = null;
  const box = document.getElementById('quick-single-preview');
  if (box) box.style.display = 'none';
}

async function confirmQuickSinglePreview() {
  if (!quickSingleDraft) return;

  const quickFechaEl = document.getElementById('quick-preview-fecha');
  if (quickFechaEl && quickFechaEl.value) {
    syncQuickPreviewDate(quickFechaEl.value);
  }

  const tipo = normalizeOpType(quickSingleDraft.tipo);
  const cliInputEl = document.getElementById('quick-preview-cliente');
  const rawCli = (cliInputEl ? cliInputEl.value : quickSingleDraft.cliente || '').trim();
  const alertEl = document.getElementById('quick-preview-alert');

  if (tipo === 'VENTA A CREDITO' && (!rawCli || isAnonymousClientName(rawCli))) {
    const msg = 'Las ventas a crédito requieren seleccionar o escribir un cliente';
    if (alertEl) { alertEl.textContent = msg; alertEl.style.display = 'block'; }
    showToast(msg);
    return;
  }

  if ((tipo === 'ABONO / PAGO' || tipo === 'PEDIDO') && (!rawCli || isAnonymousClientName(rawCli))) {
    const msg = 'Seleccioná o escribí un cliente para este tipo de operación';
    if (alertEl) { alertEl.textContent = msg; alertEl.style.display = 'block'; }
    showToast(msg);
    return;
  }

  const btn = document.getElementById('btn-confirm-quick-preview');
  const origBtnText = btn ? btn.textContent : '✅ Confirmar y Guardar';
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Guardando...';
  }

  try {
    let barberia = rawCli, barbero = '';
    const isAnonContado = tipo === 'VENTA CONTADO' && (!rawCli || isAnonymousClientName(rawCli));

    if (isAnonContado) {
      barberia = CONSUMIDOR_FINAL_BARBERIA;
      barbero = CONSUMIDOR_FINAL_BARBERO;
    } else if (rawCli.includes('|')) {
      const parts = rawCli.split('|');
      barberia = parts[0].trim();
      barbero = parts[1].trim();
    } else {
      const liveInfo = findLiveClientMatchInfo(rawCli);
      if (liveInfo.matched && liveInfo.matchCount === 1) {
        barberia = liveInfo.matched.barberia;
        barbero = liveInfo.matched.barbero;
      }
    }

    const montoCheck = Math.max(0, Number(quickSingleDraft.montoManual) || 0);
    if (tipo === 'VENTA A CREDITO') {
      const compositeCheck = barbero ? `${barberia.toUpperCase()} | ${barbero.toUpperCase()}` : barberia.toUpperCase();
      const matchedForCheck = findClientByComposite(compositeCheck);
      const creditCheck = checkCreditLimitForOperation({
        client: matchedForCheck,
        rawCliente: compositeCheck,
        tipo,
        montoVenta: montoCheck
      });
      if (creditCheck.blocked) {
        if (alertEl) {
          alertEl.textContent = creditCheck.message;
          alertEl.style.display = 'block';
        }
        showCreditLimitBlockModal(creditCheck, 'quick-preview');
        return;
      }
    }

    if (!isAnonContado) {
      ensureClientExists(barberia, barbero, quickSingleDraft.zona || '');
    }

    const resolvedZona = normalizeZoneName(quickSingleDraft.zona || resolveOperationZona({ barberia, barbero, cliente: rawCli }));
    const monto = montoCheck;
    const abonoParcial = Math.max(0, Number(quickSingleDraft.abonoParcial) || 0);
    const fecha = normalizeOperationDateISO(quickSingleDraft.fecha || todayISO());
    const medio = quickSingleDraft.medio || 'EFECTIVO';
    const detalleInput = (quickSingleDraft.notas || '').trim();
    const obsInput = (quickSingleDraft.obs || '').trim();
    const resolvedItems = Array.isArray(quickSingleDraft.resolvedItems) ? quickSingleDraft.resolvedItems : [];

    const opTs = Date.now();
    if (tipo === 'PEDIDO') {
      const matched = findClientByComposite(barbero ? `${barberia} | ${barbero}` : rawCli);
      db.orders.unshift(attachProfitFieldsToRecord({
        id: 'ORD-' + opTs,
        fecha,
        createdAt: opTs,
        cliente: barbero ? `${barberia.toUpperCase()} | ${barbero.toUpperCase()}` : barberia.toUpperCase(),
        zona: resolvedZona,
        ruta: matched ? (matched.ruta || 'A DEFINIR') : 'A DEFINIR',
        items: [...resolvedItems],
        detalleManual: resolvedItems.length ? '' : (detalleInput || 'Pedido rápido'),
        totalEstimado: monto,
        sena: Number(quickSingleDraft.sena) || 0,
        estado: 'PENDIENTE',
        stockDeducted: false,
        notas: obsInput || detalleInput
      }, resolvedItems, monto, 'PEDIDO'));

      dismissQuickSinglePreview();
      resetMovementForm();
      showMovLastFeedback('📦 Pedido guardado correctamente.');
      await persistData();
      showToast('📦 Pedido guardado');
      return;
    }

    const storedBarberia = isAnonContado ? CONSUMIDOR_FINAL_BARBERIA : barberia.toUpperCase();
    const storedBarbero = isAnonContado ? '' : barbero.toUpperCase();
    const matchedClient = !isAnonContado
      ? findClientByComposite(storedBarbero ? `${storedBarberia} | ${storedBarbero}` : storedBarberia)
      : null;
    const deudaPrevia = matchedClient ? getClientBalance(matchedClient) : 0;

    let feedbackMsg = '✅ Operación guardada correctamente.';
    let toastMsg = '✅ Operación guardada';

    if (tipo === 'ABONO / PAGO') {
      const appliedAbono = Math.min(monto, deudaPrevia);
      const sobrante = Math.max(0, monto - deudaPrevia);
      if (appliedAbono > 0) {
        db.movs.push({
          id: 'MOV-' + opTs,
          fecha,
          createdAt: opTs,
          barberia: storedBarberia,
          barbero: storedBarbero,
          zona: resolvedZona,
          tipo: 'ABONO / PAGO',
          detalle: detalleInput || 'Abono de saldo pendiente',
          medio,
          monto: appliedAbono,
          items: [],
          obs: sobrante > 0
            ? `${obsInput ? obsInput + ' · ' : ''}Pago recibido: ${fmtMoney(monto)} · Sobrante: ${fmtMoney(sobrante)}`
            : obsInput
        });
      }
      if (sobrante > 0) {
        feedbackMsg = `✅ Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}.`;
        toastMsg = `Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}`;
      } else {
        const nuevoSaldo = Math.max(0, deudaPrevia - appliedAbono);
        feedbackMsg = `✅ Abono registrado (${fmtMoney(appliedAbono)}). Nuevo saldo: ${fmtMoney(nuevoSaldo)}.`;
        toastMsg = `✅ Abono guardado · Saldo: ${fmtMoney(nuevoSaldo)}`;
      }
    } else {
      if (resolvedItems.length) {
        resolvedItems.forEach(item => {
          applyInventoryStockDelta(item.codigo, -Number(item.qty));
        });
      }

      db.movs.push(attachProfitFieldsToRecord({
        id: 'MOV-' + opTs,
        fecha,
        createdAt: opTs,
        barberia: storedBarberia,
        barbero: storedBarbero,
        zona: resolvedZona,
        tipo,
        detalle: detalleInput || (resolvedItems.length ? resolvedItems.map(i => `${i.qty}x ${i.producto}`).join(', ') : getOpTypeLabel(tipo)),
        medio,
        monto,
        items: [...resolvedItems],
        obs: obsInput
      }, resolvedItems, monto, tipo));

      if (tipo === 'VENTA CONTADO') {
        if (abonoParcial > 0 && !isAnonContado) {
          const appliedAbono = Math.min(abonoParcial, deudaPrevia);
          const sobrante = Math.max(0, abonoParcial - deudaPrevia);
          if (appliedAbono > 0) {
            db.movs.push({
              id: 'MOV-' + (opTs + 1),
              fecha,
              createdAt: opTs + 1,
              barberia: storedBarberia,
              barbero: storedBarbero,
              zona: resolvedZona,
              tipo: 'ABONO / PAGO',
              detalle: 'Abono a deuda previa (junto con compra de contado)',
              medio: medio === 'CUENTA CORRIENTE' ? 'EFECTIVO' : medio,
              monto: appliedAbono,
              items: [],
              obs: sobrante > 0 ? `Sobrante: ${fmtMoney(sobrante)}` : ''
            });
          }
          const nuevoSaldo = Math.max(0, deudaPrevia - appliedAbono);
          if (sobrante > 0) {
            feedbackMsg = `✅ Compra de contado (${fmtMoney(monto)}) registrada. Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}.`;
            toastMsg = `Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}`;
          } else {
            feedbackMsg = `✅ Compra de contado (${fmtMoney(monto)}) + abono (${fmtMoney(appliedAbono)}) registrados. Nuevo saldo: ${fmtMoney(nuevoSaldo)}.`;
            toastMsg = `✅ Venta + abono guardados · Saldo: ${fmtMoney(nuevoSaldo)}`;
          }
        } else {
          feedbackMsg = `✅ Venta de contado (${fmtMoney(monto)}) registrada.`;
        }
      } else if (tipo === 'VENTA A CREDITO') {
        const saldoTrasVenta = deudaPrevia + monto;
        if (abonoParcial > 0) {
          const appliedAbono = Math.min(abonoParcial, saldoTrasVenta);
          const sobrante = Math.max(0, abonoParcial - saldoTrasVenta);
          if (appliedAbono > 0) {
            db.movs.push({
              id: 'MOV-' + (opTs + 1),
              fecha,
              createdAt: opTs + 1,
              barberia: storedBarberia,
              barbero: storedBarbero,
              zona: resolvedZona,
              tipo: 'ABONO / PAGO',
              detalle: 'Entrega inicial / Abono simultáneo',
              medio: medio === 'CUENTA CORRIENTE' ? 'EFECTIVO' : medio,
              monto: appliedAbono,
              items: [],
              obs: sobrante > 0 ? `Sobrante: ${fmtMoney(sobrante)}` : ''
            });
          }
          const nuevoSaldo = Math.max(0, saldoTrasVenta - appliedAbono);
          if (sobrante > 0) {
            feedbackMsg = `✅ Venta a crédito (${fmtMoney(monto)}) y abono registrados. Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}.`;
            toastMsg = `Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}`;
          } else {
            feedbackMsg = `✅ Venta a crédito (${fmtMoney(monto)}) + entrega (${fmtMoney(appliedAbono)}) registrados. Nuevo saldo: ${fmtMoney(nuevoSaldo)}.`;
            toastMsg = `✅ Venta + entrega guardados · Saldo: ${fmtMoney(nuevoSaldo)}`;
          }
        } else {
          feedbackMsg = `✅ Venta a crédito (${fmtMoney(monto)}) registrada. Nuevo saldo: ${fmtMoney(saldoTrasVenta)}.`;
        }
      }
    }

    dismissQuickSinglePreview();
    resetMovementForm();
    const dropHint = document.getElementById('drop-hint-text');
    if (dropHint) dropHint.innerHTML = '1 cliente = carga instantánea · Varios = lista editable';
    showMovLastFeedback(feedbackMsg);
    await persistData();
    showToast(toastMsg);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = origBtnText;
    }
  }
}

function processWhatsAppAudioFile(file) {
  if (!config.geminiKey) {
    showToast('Configurá tu Gemini API Key en "Nube & IA" para leer audios de WhatsApp.');
    switchTab('nube');
    return;
  }

  const dropHint = document.getElementById('drop-hint-text');
  if (dropHint) dropHint.innerHTML = `⏳ Escuchando audio <strong>${escapeAttr(file.name)}</strong>...`;
  showToast('Analizando audio con Gemini...');

  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const base64Data = reader.result.split(',')[1];
      const mimeType = getAudioMimeType(file);
      const prompt = buildSmartExtractionPrompt();

      const parsed = await callGeminiWithFallback([
        { text: prompt },
        { inline_data: { mime_type: mimeType, data: base64Data } }
      ]);

      if (parsed.transcripcion) {
        document.getElementById('voice-input').value = parsed.transcripcion;
      }

      const ops = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.operaciones) ? parsed.operaciones : [parsed]);

      if (ops.length === 1 && ops[0].tipo !== 'TAREA') {
        closeBatchReview();
        const banner = document.getElementById('detected-order-banner');
        if (banner) banner.style.display = 'none';
        showQuickSinglePreview(ops[0] || {});
      } else {
        dismissQuickSinglePreview();
        document.getElementById('detected-order-banner').style.display = 'none';
        renderBatchReview(ops);
      }

      if (dropHint) dropHint.innerHTML = `✅ Audio procesado (${ops.length} ${ops.length === 1 ? 'operación' : 'operaciones'})`;
    } catch (err) {
      console.error('Error Gemini Audio:', err);
      if (dropHint) dropHint.innerHTML = `❌ Error IA: ${escapeAttr(err.message)}`;
      showToast(`Error IA: ${err.message}`);
    }
  };
  reader.readAsDataURL(file);
}

function getBatchBalanceStripHtml(op) {
  const isTask = op.tipo === 'TAREA';
  const isOrder = op.tipo === 'PEDIDO';
  if (isTask || isOrder) return '';
  const bal = computeOpBalanceSummary({
    tipo: op.tipo,
    cliente: op.cliente,
    monto: op.totalCalculado,
    abonoParcial: op.abonoParcial
  });
  if (!bal.hasClient) return '';
  const tier = getClientTierMeta(bal.matched ? bal.matched.categoria : 'COBRE');
  const creditCheck = checkCreditLimitForOperation({
    client: bal.matched,
    rawCliente: op.cliente,
    tipo: op.tipo,
    montoVenta: bal.montoOp
  });
  const parts = [`Deuda actual: <b>${fmtMoney(bal.deudaPrevia)}</b> / <b>${fmtMoney(tier.limit)}</b> (${escapeAttr(tier.label)})`];
  if (op.tipo === 'VENTA A CREDITO') parts.push(`+ Venta: <b>${fmtMoney(bal.montoOp)}</b>`);
  else if (op.tipo === 'VENTA CONTADO') parts.push(`Contado: <b>${fmtMoney(bal.montoOp)}</b>`);
  if (bal.abonoSolicitado > 0) parts.push(`Abono: <b class="text-green">${fmtMoney(bal.abonoAplicado)}</b>`);
  if (bal.sobrante > 0) {
    parts.push(`<b class="text-green">Deuda saldada en $0 · Sobrante: ${fmtMoney(bal.sobrante)}</b>`);
  } else {
    parts.push(`Saldo restante: <b class="${bal.saldoRestante > 0 ? 'text-amber' : 'text-green'}">${fmtMoney(bal.saldoRestante)}</b>`);
  }
  if (creditCheck.blocked) {
    parts.push(`<b class="text-red">⛔ EXCEDE TOPE por ${fmtMoney(creditCheck.exceso)}</b>`);
  }
  return parts.join(' · ');
}

function getBatchProfitStripHtml(op) {
  if (!op || !Array.isArray(op.resolvedItems) || !op.resolvedItems.length) return '';
  if (!isOperationProfitEligible(op.tipo)) return '';
  const metrics = computeOperationProfitMetrics({
    tipo: op.tipo,
    items: op.resolvedItems,
    monto: op.totalCalculado
  });
  return renderOperationProfitSummaryHtml(metrics, 'batch-profit-strip');
}

function renderBatchOpItemsList(uid) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  const listEl = document.getElementById(`batch-card-${uid}-items`);
  if (!op || !listEl) return;
  listEl.innerHTML = buildInlineCartItemsHtml(op.resolvedItems, `batch-item-${uid}`, {
    editCartContext: `batch-cart-${uid}`,
    onRemove: (i) => `removeBatchOpProduct('${uid}', ${i})`,
    onQtyDelta: (i, d) => `changeBatchOpProductQty('${uid}', ${i}, ${d})`,
    onQtySet: (i, valExpr, commit) => `setBatchOpProductQty('${uid}', ${i}, ${valExpr}, ${commit})`,
    onPriceSet: (i, valExpr, commit) => `setBatchOpProductPrice('${uid}', ${i}, ${valExpr}, ${commit})`
  });
}

function syncBatchOpTotalsFromItems(uid) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op) return;
  const items = Array.isArray(op.resolvedItems) ? op.resolvedItems : [];
  if (items.length) {
    const total = items.reduce((acc, it) => acc + (Math.max(1, Number(it.qty) || 1) * Math.max(0, Number(it.precio) || 0)), 0);
    op.totalCalculado = Math.round(total);
    op.detalle = items.map(it => `${Math.max(1, Number(it.qty) || 1)}x ${it.producto}`).join(', ');
    op.notas = op.detalle;
    const montoEl = document.getElementById(`batch-card-${uid}-monto`);
    const detEl = document.getElementById(`batch-card-${uid}-detalle`);
    if (montoEl) montoEl.value = op.totalCalculado;
    if (detEl) detEl.value = op.detalle;
  }
  updateBatchCardUI(uid);
}

function addBatchOpProduct(uid, forcedCodigo = null) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op) return;
  const inputId = `batch-prod-${uid}`;
  const qtyId = `batch-qty-${uid}`;
  const prod = resolveProductToAddFromPicker(inputId, forcedCodigo);
  if (!prod) {
    showToast('Producto no encontrado en stock. Usá "+ Nuevo" para crearlo.');
    return;
  }
  const qtyEl = document.getElementById(qtyId);
  const qty = Math.max(1, Math.round(Number(qtyEl?.value) || 1));
  if (!Array.isArray(op.resolvedItems)) op.resolvedItems = [];
  const existing = op.resolvedItems.find(x => String(x.codigo || '').toUpperCase() === String(prod.codigo || '').toUpperCase());
  if (existing) existing.qty = Math.max(1, (Number(existing.qty) || 1) + qty);
  else op.resolvedItems.push({ codigo: prod.codigo, producto: prod.producto, qty, precio: Math.max(0, Number(prod.venta) || 0) });

  const searchEl = document.getElementById(inputId);
  if (searchEl) {
    searchEl.value = '';
    searchEl.classList.remove('is-batch-field-highlight');
  }
  op.allowUnlinkedProduct = false;
  if (qtyEl) qtyEl.value = 1;
  updateOpProductEditBtn(inputId, `batch-edit-prod-${uid}`);
  hideSuggestionBox(`batch-prod-sug-${uid}`);
  renderBatchOpItemsList(uid);
  syncBatchOpTotalsFromItems(uid);
  syncBatchUnlinkedChipUI(uid);
  refreshBatchValidationIfActive();
}

function removeBatchOpProduct(uid, idx) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op || !Array.isArray(op.resolvedItems)) return;
  op.resolvedItems.splice(idx, 1);
  renderBatchOpItemsList(uid);
  if (op.resolvedItems.length) syncBatchOpTotalsFromItems(uid);
  else updateBatchCardUI(uid);
}

function changeBatchOpProductQty(uid, idx, delta) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op?.resolvedItems?.[idx]) return;
  op.resolvedItems[idx].qty = Math.max(1, Math.round((Number(op.resolvedItems[idx].qty) || 1) + delta));
  renderBatchOpItemsList(uid);
  syncBatchOpTotalsFromItems(uid);
}

function setBatchOpProductQty(uid, idx, rawVal, commit = false) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op?.resolvedItems?.[idx]) return;
  const item = op.resolvedItems[idx];
  const parsed = Math.round(Number(rawVal));
  if (!commit && (!Number.isFinite(parsed) || parsed < 1)) return;
  item.qty = Math.max(1, Number.isFinite(parsed) ? parsed : 1);
  const subEl = document.getElementById(`batch-item-${uid}-sub-${idx}`);
  if (subEl) subEl.textContent = fmtMoney(item.qty * (Number(item.precio) || 0));
  syncBatchOpTotalsFromItems(uid);
  if (commit) renderBatchOpItemsList(uid);
}

function setBatchOpProductPrice(uid, idx, rawVal, commit = false) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op?.resolvedItems?.[idx]) return;
  const item = op.resolvedItems[idx];
  const parsed = Number(rawVal);
  if (!commit && (!Number.isFinite(parsed) || parsed < 0)) return;
  item.precio = Math.max(0, Number.isFinite(parsed) ? parsed : 0);
  const subEl = document.getElementById(`batch-item-${uid}-sub-${idx}`);
  if (subEl) subEl.textContent = fmtMoney((Number(item.qty) || 1) * item.precio);
  syncBatchOpTotalsFromItems(uid);
  if (commit) renderBatchOpItemsList(uid);
}

function updateBatchGroupClientUI(groupId) {
  const groupOps = pendingBatchOps.filter(x => x._groupId === groupId);
  if (!groupOps.length) return;
  const cli = groupOps[0].cliente || '';
  const zona = groupOps[0].zona || '';
  const isAnon = !cli || isAnonymousClientName(cli);
  const { matched } = isAnon ? { matched: null } : findLiveClientMatchInfo(cli);

  const zonaEl = document.getElementById(`batch-group-${groupId}-zona`);
  if (zonaEl) {
    const z = zona && zona !== 'MOSTRADOR / SIN ZONA' && zona !== 'SIN ZONA' ? zona : '';
    if (z) {
      zonaEl.textContent = `📍 ${z}`;
      zonaEl.style.display = 'inline-flex';
    } else {
      zonaEl.style.display = 'none';
    }
  }

  const editBtn = document.getElementById(`batch-group-${groupId}-edit-btn`);
  if (editBtn) editBtn.style.display = matched ? 'inline-flex' : 'none';

  const suggestEl = document.getElementById(`batch-group-${groupId}-suggestions`);
  if (suggestEl) {
    const cliInput = document.getElementById(`batch-group-${groupId}-cliente`);
    const q = cliInput ? cliInput.value : cli;
    const html = renderClientSuggestionsHtml(q, 'selectBatchGroupClient', groupId);
    suggestEl.innerHTML = html;
    suggestEl.style.display = html ? 'flex' : 'none';
  }

  groupOps.forEach(op => updateBatchCardUI(op._uid));
}

function updateBatchGroupClientValue(groupId, value) {
  const clean = String(value || '').trim();
  const nextCli = clean || CONSUMIDOR_FINAL_COMPOSITE;
  const nextZona = resolveOperationZona({ cliente: nextCli });
  pendingBatchOps.forEach(op => {
    if (op._groupId === groupId) {
      op.cliente = nextCli;
      op.zona = nextZona;
    }
  });
  updateBatchGroupClientUI(groupId);
  refreshBatchValidationIfActive();
}

function selectBatchGroupClient(groupId, composite) {
  const nextZona = resolveOperationZona({ cliente: composite });
  pendingBatchOps.forEach(op => {
    if (op._groupId === groupId) {
      op.cliente = composite;
      op.zona = nextZona;
    }
  });
  const inp = document.getElementById(`batch-group-${groupId}-cliente`);
  if (inp) inp.value = composite;
  updateBatchGroupClientUI(groupId);
  hideSuggestionBox(`batch-group-${groupId}-suggestions`);
  refreshBatchValidationIfActive();
}

function fillBatchGroupConsumidorFinal(groupId) {
  pendingBatchOps.forEach(op => {
    if (op._groupId === groupId) {
      op.cliente = CONSUMIDOR_FINAL_COMPOSITE;
      op.zona = '';
      if (op.tipo === 'VENTA A CREDITO') op.tipo = 'VENTA CONTADO';
    }
  });
  const inp = document.getElementById(`batch-group-${groupId}-cliente`);
  if (inp) inp.value = CONSUMIDOR_FINAL_COMPOSITE;
  renderBatchReview(pendingBatchOps);
}

function removeBatchGroup(groupId) {
  pendingBatchOps = pendingBatchOps.filter(x => x._groupId !== groupId);
  if (!pendingBatchOps.length) {
    closeBatchReview();
    return;
  }
  renderBatchReview(pendingBatchOps);
}

function addSubOpToBatchGroup(groupId) {
  const groupOps = pendingBatchOps.filter(x => x._groupId === groupId);
  if (!groupOps.length) return;
  const base = groupOps[0];
  const lastIdx = pendingBatchOps.reduce((acc, x, i) => (x._groupId === groupId ? i : acc), -1);
  const newOp = {
    _uid: createBatchUid(),
    _groupId: groupId,
    tipo: 'ABONO / PAGO',
    medio: 'EFECTIVO',
    cliente: base.cliente,
    zona: base.zona,
    fecha: base.fecha || todayISO(),
    fechaProgramada: base.fecha || todayISO(),
    resolvedItems: [],
    totalCalculado: 0,
    montoManual: 0,
    abonoParcial: 0,
    sena: 0,
    detalle: '',
    obs: '',
    notas: ''
  };
  pendingBatchOps.splice(lastIdx + 1, 0, newOp);
  renderBatchReview(pendingBatchOps);
  showToast('➕ Nueva operación agregada para este cliente');
}

function updateBatchCardUI(uid) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op) return;

  const isTask = op.tipo === 'TAREA';
  const isOrder = op.tipo === 'PEDIDO';
  const isAbono = op.tipo === 'ABONO / PAGO';
  const isSale = op.tipo === 'VENTA A CREDITO' || op.tipo === 'VENTA CONTADO';
  const isAnon = isAnonymousClientName(op.cliente);
  const showAbonoParcial = isSale && !isAnon;
  const showPicker = !isTask && !isAbono;

  const medioEl = document.getElementById(`batch-card-${uid}-medio`);
  if (medioEl) medioEl.style.display = (!isTask && !isOrder) ? 'inline-block' : 'none';

  const senaEl = document.getElementById(`batch-card-${uid}-sena-wrap`);
  if (senaEl) senaEl.style.display = isOrder ? 'inline-flex' : 'none';

  const montoEl = document.getElementById(`batch-card-${uid}-monto`);
  if (montoEl) montoEl.style.display = !isTask ? 'inline-block' : 'none';

  const pickerWrap = document.getElementById(`batch-card-${uid}-picker-wrap`);
  if (pickerWrap) pickerWrap.style.display = showPicker ? 'block' : 'none';

  const abonoWrap = document.getElementById(`batch-card-${uid}-abono-wrap`);
  if (abonoWrap) abonoWrap.style.display = showAbonoParcial ? 'flex' : 'none';

  const fillDebtBtn = document.getElementById(`batch-card-${uid}-fill-debt`);
  if (fillDebtBtn) {
    const { matched } = isAnon ? { matched: null } : findLiveClientMatchInfo(op.cliente);
    const deuda = matched ? getClientBalance(matched) : 0;
    if (showAbonoParcial && deuda > 0) {
      fillDebtBtn.textContent = `⚡ ${fmtMoney(deuda)}`;
      fillDebtBtn.style.display = 'inline-block';
    } else {
      fillDebtBtn.style.display = 'none';
    }
  }

  const dmyEl = document.getElementById(`batch-card-${uid}-fecha-dmy`);
  if (dmyEl) dmyEl.textContent = formatDateDMY(op.fecha);

  const balEl = document.getElementById(`batch-card-${uid}-balance`);
  if (balEl) {
    const html = getBatchBalanceStripHtml(op);
    balEl.innerHTML = html;
    balEl.style.display = html ? 'block' : 'none';
  }

  const profitEl = document.getElementById(`batch-card-${uid}-profit`);
  if (profitEl) {
    const html = getBatchProfitStripHtml(op);
    profitEl.innerHTML = html;
    profitEl.style.display = html ? 'block' : 'none';
  }
}

function updateBatchItemField(uid, field, value) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op) return;

  if (field === 'tipo') {
    op.tipo = normalizeOpType(value);
  } else if (field === 'medio') {
    op.medio = value;
  } else if (field === 'sena') {
    op.sena = Math.max(0, Number(value) || 0);
  } else if (field === 'cliente') {
    updateBatchGroupClientValue(op._groupId, value);
    return;
  } else if (field === 'fecha') {
    op.fecha = normalizeOperationDateISO(value);
    op.fechaProgramada = op.fecha;
  } else if (field === 'totalCalculado') {
    op.totalCalculado = Math.max(0, Number(value) || 0);
  } else if (field === 'abonoParcial') {
    op.abonoParcial = Math.max(0, Number(value) || 0);
  } else if (field === 'detalle') {
    op.detalle = String(value || '');
    op.notas = op.detalle;
  } else if (field === 'obs') {
    op.obs = String(value || '');
  } else if (field === 'notas') {
    op.notas = String(value || '');
    op.detalle = op.notas;
  }

  updateBatchCardUI(uid);
  if (field === 'tipo' || field === 'totalCalculado' || field === 'detalle' || field === 'obs') {
    refreshBatchValidationIfActive();
  }
}

function selectBatchItemClient(uid, composite) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op) return;
  selectBatchGroupClient(op._groupId, composite);
}

function fillBatchItemPendingDebt(uid) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op) return;
  const { matched } = findLiveClientMatchInfo(op.cliente);
  if (!matched) return;
  const deuda = getClientBalance(matched);
  op.abonoParcial = deuda > 0 ? deuda : 0;
  const abonoInput = document.getElementById(`batch-card-${uid}-abono`);
  if (abonoInput) abonoInput.value = op.abonoParcial;
  updateBatchCardUI(uid);
}

function renderBatchReview(ops) {
  dismissQuickSinglePreview();

  const clientKeyToGroupId = new Map();
  pendingBatchOps = ops.map(op => {
    let total = Number(op.montoManual ?? op.totalCalculado) || 0;
    const normTipo = normalizeOpType(op.tipo);
    const resolvedItems = Array.isArray(op.resolvedItems) ? op.resolvedItems.map(it => ({ ...it })) : [];
    if (!resolvedItems.length && op.items && op.items.length) {
      op.items.forEach(it => {
        const prod = db.inv.find(p => p.codigo === it.codigo) || findBestInventoryMatch(it.codigo || it.producto || it.name || '');
        if (prod) {
          const qty = Number(it.qty) || 1;
          const precio = Number(it.precio ?? prod.venta) || 0;
          resolvedItems.push({ codigo: prod.codigo, producto: prod.producto, qty, precio });
        }
      });
      if (!total) {
        total = resolvedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
      }
    }
    if (!resolvedItems.length && normTipo !== 'ABONO / PAGO' && normTipo !== 'TAREA' && normTipo !== 'PAGO FACTURA') {
      const rawDetailText = (op.detalle || op.notas || '').trim();
      if (rawDetailText) {
        const aliasMatched = matchInventoryItemsFromLine(rawDetailText);
        aliasMatched.forEach(it => resolvedItems.push(it));
        if (!total && resolvedItems.length) {
          total = resolvedItems.reduce((acc, it) => acc + (it.qty * it.precio), 0);
        }
      }
    }
    const rawCli = (op.cliente || '').trim();
    const finalCli = isAnonymousClientName(rawCli)
      ? CONSUMIDOR_FINAL_COMPOSITE
      : rawCli;
    const zona = op.zona ? normalizeZoneName(op.zona) : resolveOperationZona({ ...op, cliente: finalCli });
    const resolvedFecha = normalizeOperationDateISO(op.fecha || op.fechaProgramada || todayISO());

    let groupId = op._groupId || '';
    if (!groupId) {
      const normKey = isAnonymousClientName(finalCli)
        ? '__ANON__'
        : normalizeComparisonText(finalCli);
      if (clientKeyToGroupId.has(normKey)) {
        groupId = clientKeyToGroupId.get(normKey);
      } else {
        groupId = 'GRP-' + (batchGroupSeq++);
        clientKeyToGroupId.set(normKey, groupId);
      }
    } else {
      const normKey = isAnonymousClientName(finalCli) ? '__ANON__' : normalizeComparisonText(finalCli);
      clientKeyToGroupId.set(normKey, groupId);
    }

    const detText = op.detalle !== undefined && op.detalle !== ''
      ? String(op.detalle)
      : (resolvedItems.length ? resolvedItems.map(i => `${i.qty}x ${i.producto}`).join(', ') : (op.notas || ''));
    const obsText = op.obs !== undefined
      ? String(op.obs)
      : (op.notas && op.notas !== detText ? String(op.notas) : '');

    return {
      ...op,
      _uid: op._uid || createBatchUid(),
      _groupId: groupId,
      tipo: normTipo,
      cliente: finalCli,
      zona,
      medio: op.medio || (normTipo === 'VENTA A CREDITO' ? 'CUENTA CORRIENTE' : (normTipo === 'PEDIDO' ? 'ENCARGO' : 'EFECTIVO')),
      sena: Number(op.sena) || 0,
      abonoParcial: Math.max(0, Number(op.abonoParcial) || 0),
      fecha: resolvedFecha,
      fechaProgramada: normalizeOperationDateISO(op.fechaProgramada || resolvedFecha),
      subtipoTarea: op.subtipoTarea || 'AVISO PAGO',
      resolvedItems,
      detalle: detText,
      obs: obsText,
      notas: detText || obsText,
      allowUnlinkedProduct: Boolean(op.allowUnlinkedProduct),
      totalCalculado: total
    };
  });

  const globalRowNumByUid = new Map();
  pendingBatchOps.forEach((op, idx) => {
    globalRowNumByUid.set(op._uid, idx + 1);
  });

  // Agrupar operaciones manteniendo el orden de aparición
  const groupsMap = new Map();
  const orderedGroups = [];
  pendingBatchOps.forEach(op => {
    if (!groupsMap.has(op._groupId)) {
      const grp = { groupId: op._groupId, cliente: op.cliente, zona: op.zona, ops: [] };
      groupsMap.set(op._groupId, grp);
      orderedGroups.push(grp);
    }
    groupsMap.get(op._groupId).ops.push(op);
  });

  const box = document.getElementById('batch-review-container');
  box.style.display = 'block';
  box.innerHTML = `
    <div class="batch-review-shell">
      <div class="batch-review-header">
        <strong id="batch-review-title" style="color:#6ee7b7; font-size:13px;">📋 Modo Lote: ${pendingBatchOps.length} operación(es) · ${orderedGroups.length} cliente(s)</strong>
        <button type="button" class="btn-icon" onclick="closeBatchReview()" title="Cancelar lote">✕</button>
      </div>
      <div id="batch-validation-banner" class="batch-validation-banner" style="display:none;"></div>
      <div id="batch-cards-list" class="batch-cards-scroll">
        ${orderedGroups.map(grp => {
          const gid = grp.groupId;
          const isAnon = isAnonymousClientName(grp.cliente);
          const { matched } = isAnon ? { matched: null } : findLiveClientMatchInfo(grp.cliente);
          const suggestHtml = renderClientSuggestionsHtml(grp.cliente, 'selectBatchGroupClient', gid);

          return `
            <div class="batch-card batch-client-group" data-group-id="${escapeAttr(gid)}">
              <div class="batch-client-head autocomplete-wrap">
                <div class="batch-client-head-top">
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                    <span class="kpi-badge badge-blue">👤 Cliente</span>
                    <span id="batch-group-${gid}-zona" class="kpi-badge badge-purple" style="${grp.zona && grp.zona !== 'MOSTRADOR / SIN ZONA' && grp.zona !== 'SIN ZONA' ? '' : 'display:none;'}">📍 ${escapeAttr(grp.zona || '')}</span>
                    ${!matched && !isAnon ? `<span class="kpi-badge badge-amber">Nuevo / Sin vincular</span>` : ''}
                  </div>
                  <div class="inline-op-chip-actions">
                    <button type="button" id="batch-group-${gid}-edit-btn" class="btn-sm btn-edit-inline-chip" style="padding:2px 8px; font-size:10.5px; ${matched ? 'display:inline-flex;' : 'display:none;'}" onclick="openEditClientFromBatchGroup('${gid}')" title="Editar datos de este cliente">✏️ Editar</button>
                    <button type="button" class="btn-sm btn-create-cli" style="padding:2px 8px; font-size:10.5px; min-height:26px;" onclick="openCreateClientFromBatchGroup('${gid}')" title="Crear este cliente y vincularlo">+ Crear cliente</button>
                    <button type="button" class="btn-sm btn-pay" style="padding:2px 8px; font-size:10.5px;" onclick="fillBatchGroupConsumidorFinal('${gid}')" title="Usar Consumidor Final">⚡ Mostrador</button>
                    <button type="button" class="btn-icon btn-icon-del" onclick="removeBatchGroup('${gid}')" title="Eliminar este cliente del lote">🗑</button>
                  </div>
                </div>
                <input type="text" id="batch-group-${gid}-cliente" autocomplete="off" value="${escapeAttr(grp.cliente)}" oninput="updateBatchGroupClientValue('${gid}', this.value)" onchange="updateBatchGroupClientValue('${gid}', this.value)" onkeydown="handleClientAutocompleteKeydown(event, 'batch-group-${gid}-cliente', 'batch-group-${gid}-suggestions', 'batchgroup:${gid}')" placeholder="Buscar barbería, barbero o escribir nuevo..." style="padding:7px 10px; font-size:13px; font-weight:700;" />
                <div id="batch-group-${gid}-suggestions" class="cli-suggest-list" style="${suggestHtml ? 'display:flex;' : 'display:none;'}">${suggestHtml}</div>
              </div>

              <div class="batch-subops-stack">
                ${grp.ops.map((op, subIdx) => {
                  const uid = op._uid;
                  const globalRowNum = globalRowNumByUid.get(uid) || (subIdx + 1);
                  const isTask = op.tipo === 'TAREA';
                  const isOrder = op.tipo === 'PEDIDO';
                  const isAbono = op.tipo === 'ABONO / PAGO';
                  const isSale = op.tipo === 'VENTA A CREDITO' || op.tipo === 'VENTA CONTADO';
                  const showAbonoParcial = isSale && !isAnon;
                  const showPicker = !isTask && !isAbono;
                  const { matched: opMatched } = isAnon ? { matched: null } : findLiveClientMatchInfo(op.cliente);
                  const deuda = opMatched ? getClientBalance(opMatched) : 0;
                  const balHtml = getBatchBalanceStripHtml(op);
                  const pHtml = getBatchProfitStripHtml(op);
                  const showUnlinkedChip = Boolean(op.allowUnlinkedProduct && !(op.resolvedItems || []).length && showPicker);

                  return `
                    <div class="batch-subop-card" data-batch-uid="${uid}">
                      <div class="batch-subop-head">
                        <span class="batch-subop-num" title="Operación #${subIdx + 1} de este cliente · Fila global #${globalRowNum} del lote">Op. #${subIdx + 1} · Fila global #${globalRowNum}</span>
                        <select onchange="updateBatchItemField('${uid}', 'tipo', this.value)" class="batch-subop-type-select">
                          <option value="VENTA A CREDITO" ${op.tipo === 'VENTA A CREDITO' ? 'selected' : ''}>📝 VENTA A CRÉDITO</option>
                          <option value="VENTA CONTADO" ${op.tipo === 'VENTA CONTADO' ? 'selected' : ''}>✅ VENTA DE CONTADO</option>
                          <option value="ABONO / PAGO" ${op.tipo === 'ABONO / PAGO' ? 'selected' : ''}>💵 ABONO / PAGO</option>
                          <option value="PEDIDO" ${op.tipo === 'PEDIDO' ? 'selected' : ''}>📦 PEDIDO</option>
                          <option value="TAREA" ${op.tipo === 'TAREA' ? 'selected' : ''}>📌 TAREA</option>
                        </select>
                        <select id="batch-card-${uid}-medio" onchange="updateBatchItemField('${uid}', 'medio', this.value)" style="padding:5px 8px; font-size:11px; width:auto; ${!isTask && !isOrder ? '' : 'display:none;'}">
                          <option value="EFECTIVO" ${op.medio === 'EFECTIVO' ? 'selected' : ''}>Efectivo</option>
                          <option value="TRANSFERENCIA" ${op.medio === 'TRANSFERENCIA' ? 'selected' : ''}>Transferencia</option>
                          <option value="CUENTA CORRIENTE" ${op.medio === 'CUENTA CORRIENTE' ? 'selected' : ''}>Cta. Cte.</option>
                        </select>
                        <button type="button" class="btn-icon btn-icon-del" onclick="removeBatchItemByUid('${uid}')" style="margin-left:auto;" title="Eliminar esta sub-operación">✕</button>
                      </div>

                      <div class="batch-subop-row">
                        <div class="date-input-with-dmy">
                          <input type="date" value="${escapeAttr(op.fecha)}" title="Fecha de la operación" onchange="updateBatchItemField('${uid}', 'fecha', this.value)" />
                          <span id="batch-card-${uid}-fecha-dmy" class="date-dmy-chip">${escapeAttr(formatDateDMY(op.fecha))}</span>
                        </div>
                        <span id="batch-card-${uid}-sena-wrap" style="font-size:11px; color:#fcd34d; align-items:center; gap:4px; ${isOrder ? 'display:inline-flex;' : 'display:none;'}">Seña: $<input type="number" value="${op.sena || 0}" oninput="updateBatchItemField('${uid}', 'sena', this.value)" style="width:74px; padding:4px 6px; font-size:11.5px;" /></span>
                        <label style="display:${!isTask ? 'inline-flex' : 'none'}; align-items:center; gap:4px; margin-left:auto; font-size:11.5px; color:#93c5fd; font-weight:700;">
                          <span>$</span>
                          <input type="number" id="batch-card-${uid}-monto" min="0" step="any" value="${op.totalCalculado}" oninput="updateBatchItemField('${uid}', 'totalCalculado', this.value)" style="width:110px; padding:6px 8px; text-align:right; font-weight:700;" />
                        </label>
                      </div>

                      <div id="batch-card-${uid}-picker-wrap" style="${showPicker ? 'display:block;' : 'display:none;'}">
                        ${buildInlineProductPickerHtml({
                          inputId: `batch-prod-${uid}`,
                          qtyId: `batch-qty-${uid}`,
                          boxId: `batch-prod-sug-${uid}`,
                          editBtnId: `batch-edit-prod-${uid}`,
                          selectFnName: 'selectBatchProductChip',
                          prefixArg: uid,
                          addFnExpr: `addBatchOpProduct('${uid}')`,
                          mode: `batch:${uid}`
                        })}
                        <div id="batch-card-${uid}-items" class="cart-list" style="margin-top:6px;"></div>
                      </div>

                      <div id="batch-card-${uid}-abono-wrap" style="align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; ${showAbonoParcial ? 'display:flex;' : 'display:none;'}">
                        <label style="font-size:11.5px; color:#94a3b8; font-weight:600; display:flex; align-items:center; gap:6px;">
                          <span>Abono / entrega ($):</span>
                          <button type="button" id="batch-card-${uid}-fill-debt" class="btn-sm btn-pay" style="padding:2px 7px; font-size:10.5px; ${showAbonoParcial && deuda > 0 ? 'display:inline-block;' : 'display:none;'}" onclick="fillBatchItemPendingDebt('${uid}')">⚡ ${fmtMoney(deuda)}</button>
                        </label>
                        <input type="number" id="batch-card-${uid}-abono" min="0" step="any" value="${op.abonoParcial || 0}" oninput="updateBatchItemField('${uid}', 'abonoParcial', this.value)" style="width:120px; padding:5px 8px; text-align:right; font-size:12px;" />
                      </div>

                      <div class="batch-subop-text-grid">
                        <input type="text" id="batch-card-${uid}-detalle" value="${escapeAttr(op.detalle || '')}" placeholder="Detalle / productos..." oninput="updateBatchItemField('${uid}', 'detalle', this.value)" style="padding:5px 8px; font-size:11.5px;" />
                        <input type="text" id="batch-card-${uid}-obs" value="${escapeAttr(op.obs || '')}" placeholder="Nota (opcional)" oninput="updateBatchItemField('${uid}', 'obs', this.value)" style="padding:5px 8px; font-size:11.5px;" />
                      </div>

                      <div id="batch-card-${uid}-unlinked-chip" class="batch-unlinked-chip" style="${showUnlinkedChip ? 'display:flex;' : 'display:none;'}">
                        <span>✓ Se guardará con texto manual (sin vincular al stock)</span>
                        <button type="button" class="btn-link-inline" onclick="toggleBatchUnlinkedProduct('${uid}', false)">Deshacer</button>
                      </div>
                      <div id="batch-card-${uid}-balance" class="batch-balance-strip" style="${balHtml ? 'display:block;' : 'display:none;'}">${balHtml}</div>
                      <div id="batch-card-${uid}-profit" style="${pHtml ? 'display:block;' : 'display:none;'}">${pHtml}</div>
                      <div id="batch-card-${uid}-error" class="batch-subop-error-strip" style="display:none;"></div>
                    </div>
                  `;
                }).join('')}
              </div>

              <button type="button" class="btn-ghost btn-full mov-add-subop-btn" style="margin-top:4px;" onclick="addSubOpToBatchGroup('${gid}')">+ Agregar otra operación para este cliente</button>
            </div>
          `;
        }).join('')}
      </div>
      <button type="button" id="btn-save-batch" class="btn-primary btn-full" style="margin-top:12px;" onclick="saveAllBatchOperations()">✅ Confirmar y Guardar Todas (${pendingBatchOps.length})</button>
    </div>
  `;
  pendingBatchOps.forEach(op => renderBatchOpItemsList(op._uid));
  showToast(`📋 Modo Lote: ${pendingBatchOps.length} operación(es) lista(s)`);
}

function removeBatchItemByUid(uid) {
  const idx = pendingBatchOps.findIndex(x => x._uid === uid);
  if (idx === -1) return;
  pendingBatchOps.splice(idx, 1);
  if (!pendingBatchOps.length) {
    closeBatchReview();
    return;
  }
  renderBatchReview(pendingBatchOps);
}

function removeBatchItem(idx) {
  const item = pendingBatchOps[idx];
  if (item && item._uid) removeBatchItemByUid(item._uid);
}

function closeBatchReview() {
  pendingBatchOps = [];
  const box = document.getElementById('batch-review-container');
  if (box) box.style.display = 'none';
}

function ensureClientExists(barberiaStr, barberoStr, zonaStr = '') {
  const b1 = (barberiaStr || '').trim().toUpperCase();
  const b2 = (barberoStr || '').trim().toUpperCase();
  if (!b1 || isAnonymousClientName(b1) || (b2 && isAnonymousClientName(`${b1} | ${b2}`))) return null;

  const normB1 = normalizeComparisonText(b1);
  const normB2 = normalizeComparisonText(b2);
  const existing = (db.clients || []).find(c => {
    const cB1 = normalizeComparisonText(c.barberia || '');
    const cB2 = normalizeComparisonText(c.barbero || '');
    if (normB2) {
      return (cB1 === normB1 && cB2 === normB2) || (cB1 === normB2 && cB2 === normB1);
    }
    return cB1 === normB1 || cB2 === normB1;
  });

  if (existing) return existing;

  const inferredZone = normalizeZoneName(zonaStr || (normB1.includes('CELINA') ? 'VILLA CELINA' : ''));
  const created = {
    id: 'CLI-' + (Date.now() + Math.floor(Math.random() * 9999)),
    barberia: b1,
    barbero: b2 || b1,
    zona: inferredZone,
    ruta: (normB1.includes('CELINA') || inferredZone.includes('CELINA')) ? 'LUNES / VIERNES' : 'A DEFINIR',
    telefono: '',
    categoria: 'COBRE',
    direccion: '',
    deudaBase: 0,
    notas: 'Creado automáticamente desde carga rápida',
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  db.clients.unshift(created);
  return created;
}

let lastBatchValidationReport = null;

function validateBatchOperations(ops = pendingBatchOps) {
  const runningExtraDebt = new Map();
  const issues = [];
  const validOps = [];
  const invalidUidSet = new Set();
  const invalidGroupSet = new Set();
  const creditBlocks = [];

  (Array.isArray(ops) ? ops : []).forEach((op, idx) => {
    const rowNum = idx + 1;
    const normOpTipo = normalizeOpType(op.tipo);
    const rawCli = String(op.cliente || '').trim();
    const isAnonText = Boolean(rawCli) && isAnonymousClientName(rawCli);
    const isAnon = !rawCli || isAnonText;
    const itemsArr = Array.isArray(op.resolvedItems) ? op.resolvedItems : [];
    const opDet = String(op.detalle || '').trim();
    const opObs = String(op.obs || '').trim();
    const opMonto = Math.max(0, Number(op.totalCalculado) || 0);
    const reasons = [];
    let severity = 'warning';
    let creditCheck = null;
    let primaryFocusKind = '';
    let hasProductIssue = false;
    let hasUnlinkedProductText = false;

    // 1. Validar cliente
    let matchedCli = null;
    let compKey = rawCli;
    if (normOpTipo === 'VENTA A CREDITO' || normOpTipo === 'ABONO / PAGO' || normOpTipo === 'PEDIDO') {
      if (isAnon) {
        if (isAnonText) {
          reasons.push(
            normOpTipo === 'ABONO / PAGO'
              ? 'Elegí un cliente real (no se puede registrar un abono a Consumidor Final)'
              : 'Elegí un cliente real (no se puede fiar ni hacer pedido a Consumidor Final)'
          );
        } else {
          reasons.push('falta elegir cliente');
        }
        severity = 'error';
        if (!primaryFocusKind) primaryFocusKind = 'client';
      } else {
        let b1 = rawCli, b2 = '';
        if (rawCli.includes('|')) {
          const parts = rawCli.split('|');
          b1 = parts[0].trim();
          b2 = parts[1].trim();
        } else {
          const liveBatchInfo = findLiveClientMatchInfo(rawCli);
          if (liveBatchInfo.matched && liveBatchInfo.matchCount === 1) {
            b1 = liveBatchInfo.matched.barberia;
            b2 = liveBatchInfo.matched.barbero;
          }
        }
        compKey = b2 ? `${b1.toUpperCase()} | ${b2.toUpperCase()}` : b1.toUpperCase();
        matchedCli = findClientByComposite(compKey);
        if (!matchedCli) {
          reasons.push('falta vincular cliente (o crealo con + Crear cliente)');
          if (!primaryFocusKind) primaryFocusKind = 'client';
        }
      }
    } else if (normOpTipo === 'VENTA CONTADO' && !isAnon) {
      const liveBatchInfo = findLiveClientMatchInfo(rawCli);
      matchedCli = liveBatchInfo.matched || findClientByComposite(rawCli);
      if (!matchedCli) {
        reasons.push('falta vincular cliente (o marcá Mostrador)');
        if (!primaryFocusKind) primaryFocusKind = 'client';
      }
    }

    // 2. Validar producto
    if (normOpTipo === 'VENTA A CREDITO' || normOpTipo === 'VENTA CONTADO' || normOpTipo === 'PEDIDO') {
      if (!itemsArr.length) {
        if (!opDet) {
          reasons.push('falta vincular producto');
          severity = 'error';
          hasProductIssue = true;
          if (!primaryFocusKind) primaryFocusKind = 'product';
        } else if (!op.allowUnlinkedProduct) {
          reasons.push('falta vincular producto del stock');
          hasProductIssue = true;
          hasUnlinkedProductText = true;
          if (!primaryFocusKind) primaryFocusKind = 'product';
        }
      }
    } else if (normOpTipo === 'TAREA') {
      if (!opDet && !opObs && !String(op.notas || '').trim()) {
        reasons.push('falta detalle de la tarea');
        severity = 'error';
        if (!primaryFocusKind) primaryFocusKind = 'detalle';
      }
    }

    // 3. Validar monto
    if (normOpTipo !== 'TAREA' && opMonto <= 0) {
      reasons.push('falta monto');
      severity = 'error';
      if (!primaryFocusKind) primaryFocusKind = 'monto';
    }

    // 4. Validar tope de crédito acumulado (solo si el cliente está vinculado y tiene monto)
    if (normOpTipo === 'VENTA A CREDITO' && !isAnon && opMonto > 0 && matchedCli) {
      const clientMapKey = matchedCli ? matchedCli.id : compKey;
      const extraDebt = runningExtraDebt.get(clientMapKey) || 0;
      const check = checkCreditLimitForOperation({
        client: matchedCli,
        rawCliente: compKey,
        tipo: normOpTipo,
        montoVenta: opMonto,
        extraDeuda: extraDebt
      });
      if (check.blocked) {
        creditCheck = check;
        creditBlocks.push(check);
        reasons.push(`supera tope Nivel ${check.tier.label} por ${fmtMoney(check.exceso)}`);
        severity = 'error';
        if (!primaryFocusKind) primaryFocusKind = 'credit';
      } else {
        runningExtraDebt.set(clientMapKey, extraDebt + opMonto);
      }
    }

    if (reasons.length > 0) {
      invalidUidSet.add(op._uid);
      if (op._groupId) invalidGroupSet.add(op._groupId);
      issues.push({
        uid: op._uid,
        groupId: op._groupId || '',
        rowNum,
        clienteLabel: rawCli || 'Sin cliente',
        tipoLabel: getOpTypeLabel(normOpTipo),
        reasons,
        severity,
        creditCheck,
        primaryFocusKind: primaryFocusKind || 'product',
        hasProductIssue,
        hasUnlinkedProductText,
        onlyUnlinkedProductWarning: Boolean(hasUnlinkedProductText && reasons.length === 1)
      });
    } else {
      validOps.push(op);
    }
  });

  return { validOps, issues, invalidUidSet, invalidGroupSet, creditBlocks };
}

function syncBatchUnlinkedChipUI(uid) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  const chip = document.getElementById(`batch-card-${uid}-unlinked-chip`);
  if (!chip || !op) return;
  const show = Boolean(op.allowUnlinkedProduct && !(op.resolvedItems || []).length && op.tipo !== 'TAREA' && op.tipo !== 'ABONO / PAGO');
  chip.style.display = show ? 'flex' : 'none';
}

function toggleBatchUnlinkedProduct(uid, allow) {
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (!op) return;
  op.allowUnlinkedProduct = Boolean(allow);
  syncBatchUnlinkedChipUI(uid);
  const report = validateBatchOperations(pendingBatchOps);
  if (report.issues.length) {
    applyBatchValidationUI(report);
  } else {
    lastBatchValidationReport = null;
    clearBatchValidationHighlights();
  }
  showToast(allow
    ? '✓ Esta fila se guardará con su texto manual (sin vincular al stock)'
    : 'Se volvió a exigir vincular el producto del stock en esta fila');
}

function allowAllUnlinkedProductBatchOps() {
  const report = validateBatchOperations(pendingBatchOps);
  const targets = report.issues.filter(iss => iss.onlyUnlinkedProductWarning);
  if (!targets.length) {
    showToast('No hay filas pendientes que solo tengan falta de vínculo con stock');
    return;
  }

  let changedCount = 0;
  targets.forEach(iss => {
    const op = pendingBatchOps.find(x => x._uid === iss.uid);
    if (op && !op.allowUnlinkedProduct) {
      op.allowUnlinkedProduct = true;
      changedCount++;
      syncBatchUnlinkedChipUI(iss.uid);
    }
  });

  const nextReport = validateBatchOperations(pendingBatchOps);
  if (nextReport.issues.length) {
    applyBatchValidationUI(nextReport);
    showToast(`✓ ${changedCount} fila(s) marcadas sin vincular. Quedaron ${nextReport.issues.length} con otros datos por revisar.`);
  } else {
    lastBatchValidationReport = null;
    clearBatchValidationHighlights();
    showToast(`✓ ${changedCount} fila(s) marcadas sin vincular. ¡Ya podés confirmar y guardar todo el lote!`);
  }
}

async function saveBatchAllowingUnlinkedProducts() {
  const report = validateBatchOperations(pendingBatchOps);
  const targets = report.issues.filter(iss => iss.onlyUnlinkedProductWarning);
  targets.forEach(iss => {
    const op = pendingBatchOps.find(x => x._uid === iss.uid);
    if (op) {
      op.allowUnlinkedProduct = true;
      syncBatchUnlinkedChipUI(iss.uid);
    }
  });
  await saveAllBatchOperations();
}

function refreshBatchValidationIfActive() {
  if (!lastBatchValidationReport) return;
  const report = validateBatchOperations(pendingBatchOps);
  if (report.issues.length) {
    applyBatchValidationUI(report);
  } else {
    lastBatchValidationReport = null;
    clearBatchValidationHighlights();
  }
}

function clearBatchValidationHighlights() {
  const banner = document.getElementById('batch-validation-banner');
  if (banner) {
    banner.style.display = 'none';
    banner.innerHTML = '';
    banner.classList.remove('is-soft-warning');
  }
  const listEl = document.getElementById('batch-cards-list');
  if (listEl && typeof listEl.querySelectorAll === 'function') {
    listEl.querySelectorAll('.batch-subop-card').forEach(el => {
      el.classList.remove('is-incomplete-error', 'is-incomplete-warning', 'is-incomplete-pulse');
    });
    listEl.querySelectorAll('.batch-client-group').forEach(el => {
      el.classList.remove('is-incomplete-client-group');
    });
    listEl.querySelectorAll('.batch-subop-error-strip').forEach(el => {
      el.style.display = 'none';
      el.innerHTML = '';
    });
    listEl.querySelectorAll('.is-batch-field-highlight').forEach(el => {
      el.classList.remove('is-batch-field-highlight');
    });
  }
}

function applyBatchValidationUI(report) {
  lastBatchValidationReport = report;
  clearBatchValidationHighlights();
  if (!report || !report.issues.length) return;

  const listEl = document.getElementById('batch-cards-list');
  report.issues.forEach(issue => {
    const errStrip = document.getElementById(`batch-card-${issue.uid}-error`);
    if (errStrip) {
      const stripBtns = [];
      if (issue.hasProductIssue) {
        stripBtns.push(`<button type="button" class="batch-mini-action-btn" onclick="scrollToBatchOpByUid('${escapeAttr(issue.uid)}', 'product')">🔎 Buscar producto</button>`);
      }
      if (issue.hasUnlinkedProductText) {
        stripBtns.push(`<button type="button" class="batch-mini-action-btn is-allow" onclick="toggleBatchUnlinkedProduct('${escapeAttr(issue.uid)}', true)">✓ Guardar sin vincular</button>`);
      }
      errStrip.className = `batch-subop-error-strip ${issue.severity === 'error' ? 'is-error' : 'is-warning'}`;
      errStrip.innerHTML = `
        <span class="batch-strip-msg">⚠️ Fila global #${issue.rowNum}: ${escapeAttr(issue.reasons.join(' · '))}</span>
        ${stripBtns.length ? `<span class="batch-strip-actions">${stripBtns.join('')}</span>` : ''}
      `;
      errStrip.style.display = 'flex';
    }
    if (issue.hasProductIssue) {
      const prodInp = document.getElementById(`batch-prod-${issue.uid}`);
      if (prodInp) prodInp.classList.add('is-batch-field-highlight');
    }
    if (listEl && typeof listEl.querySelector === 'function') {
      const cardEl = listEl.querySelector(`[data-batch-uid="${issue.uid}"]`);
      if (cardEl) {
        cardEl.classList.add(issue.severity === 'error' ? 'is-incomplete-error' : 'is-incomplete-warning');
      }
      if (issue.groupId) {
        const grpEl = listEl.querySelector(`[data-group-id="${issue.groupId}"]`);
        if (grpEl) grpEl.classList.add('is-incomplete-client-group');
      }
    }
  });

  const banner = document.getElementById('batch-validation-banner');
  if (banner) {
    const errCount = report.issues.length;
    const validCount = report.validOps.length;
    const firstIssue = report.issues[0];
    const onlyUnlinkedIssues = report.issues.filter(i => i.onlyUnlinkedProductWarning);
    const onlyUnlinkedCount = onlyUnlinkedIssues.length;
    const allIssuesAreUnlinkedOnly = onlyUnlinkedCount > 0 && onlyUnlinkedCount === errCount;
    const itemsHtml = report.issues.map(iss => {
      const inlineBtns = [];
      if (iss.hasProductIssue) {
        inlineBtns.push(`<button type="button" class="batch-mini-action-btn" onclick="event.stopPropagation(); scrollToBatchOpByUid('${escapeAttr(iss.uid)}', 'product')">🔎 Producto</button>`);
      }
      if (iss.hasUnlinkedProductText) {
        inlineBtns.push(`<button type="button" class="batch-mini-action-btn is-allow" onclick="event.stopPropagation(); toggleBatchUnlinkedProduct('${escapeAttr(iss.uid)}', true)">✓ Sin vincular</button>`);
      }
      return `
        <li class="batch-val-item ${iss.severity === 'error' ? 'is-error' : 'is-warning'}" onclick="scrollToBatchOpByUid('${escapeAttr(iss.uid)}', '${escapeAttr(iss.primaryFocusKind)}')">
          <div class="batch-val-item-row">
            <span>
              <strong>Fila #${iss.rowNum}</strong> · <span>${escapeAttr(iss.clienteLabel)}</span>
              <span class="batch-val-type">(${escapeAttr(iss.tipoLabel)})</span>:
              <span class="batch-val-reason">${escapeAttr(iss.reasons.join(', '))}</span>
            </span>
            ${inlineBtns.length ? `<span class="batch-val-item-btns">${inlineBtns.join('')}</span>` : ''}
          </div>
        </li>
      `;
    }).join('');

    banner.classList.toggle('is-soft-warning', allIssuesAreUnlinkedOnly);
    banner.style.display = 'flex';
    banner.innerHTML = `
      <div class="batch-val-head">
        <strong>${allIssuesAreUnlinkedOnly
          ? `ℹ️ ${errCount} operación(es) tienen texto manual sin vincular al stock — podés vincularlas o guardarlas así`
          : `⚠️ ${errCount} operación(es) con problemas — revisá antes de guardar`}</strong>
        <span class="batch-val-count-meta">${validCount} lista(s) · ${errCount} ${allIssuesAreUnlinkedOnly ? 'sin vincular' : 'incompleta(s)'}</span>
      </div>
      <ul class="batch-val-list">${itemsHtml}</ul>
      <div class="batch-val-actions">
        ${onlyUnlinkedCount > 0 ? `<button type="button" class="btn-sm batch-btn-allow-all" onclick="allowAllUnlinkedProductBatchOps()">✓ Marcar todas sin vincular (${onlyUnlinkedCount})</button>` : ''}
        ${allIssuesAreUnlinkedOnly
          ? `<button type="button" class="btn-primary btn-sm" onclick="saveBatchAllowingUnlinkedProducts()">💾 Guardar igual con texto manual (${pendingBatchOps.length})</button>`
          : (validCount > 0 ? `<button type="button" class="btn-primary btn-sm" onclick="saveValidBatchOperationsOnly()">💾 Guardar solo las válidas (${validCount}) y dejar pendientes (${errCount})</button>` : '')}
        <button type="button" class="btn-ghost btn-sm" onclick="scrollToBatchOpByUid('${escapeAttr(firstIssue.uid)}', '${escapeAttr(firstIssue.primaryFocusKind)}')">🎯 Ir a la primera incompleta</button>
      </div>
    `;
  }
}

function scrollToBatchOpByUid(uid, focusKind = '') {
  const listEl = document.getElementById('batch-cards-list');
  const cardEl = listEl && typeof listEl.querySelector === 'function'
    ? listEl.querySelector(`[data-batch-uid="${uid}"]`)
    : null;
  if (cardEl) {
    if (typeof cardEl.scrollIntoView === 'function') {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    cardEl.classList.remove('is-incomplete-pulse');
    void cardEl.offsetWidth;
    cardEl.classList.add('is-incomplete-pulse');
    setTimeout(() => cardEl.classList.remove('is-incomplete-pulse'), 1800);
  }
  const op = pendingBatchOps.find(x => x._uid === uid);
  if (op) {
    let focusTarget = null;
    if (focusKind === 'product') {
      focusTarget = document.getElementById(`batch-prod-${uid}`);
    } else if (focusKind === 'client') {
      focusTarget = document.getElementById(`batch-group-${op._groupId}-cliente`);
    } else if (focusKind === 'monto') {
      focusTarget = document.getElementById(`batch-card-${uid}-monto`);
    } else if (focusKind === 'detalle') {
      focusTarget = document.getElementById(`batch-card-${uid}-detalle`);
    }
    if (!focusTarget) {
      focusTarget =
        document.getElementById(`batch-prod-${uid}`) ||
        document.getElementById(`batch-group-${op._groupId}-cliente`) ||
        document.getElementById(`batch-card-${uid}-monto`);
    }
    if (focusTarget) {
      focusTarget.classList.remove('is-batch-field-highlight');
      void focusTarget.offsetWidth;
      focusTarget.classList.add('is-batch-field-highlight');
      if (typeof focusTarget.scrollIntoView === 'function') {
        focusTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (typeof focusTarget.focus === 'function') {
        setTimeout(() => {
          focusTarget.focus();
          if (typeof focusTarget.select === 'function') focusTarget.select();
        }, 180);
      }
    }
  }
}

function scrollToFirstIncompleteBatchOp() {
  const firstIssue = lastBatchValidationReport?.issues?.[0];
  if (firstIssue?.uid) scrollToBatchOpByUid(firstIssue.uid, firstIssue.primaryFocusKind || '');
}

function persistBatchOpsList(opsToSave) {
  const fallbackFecha = document.getElementById('mov-fecha')?.value || todayISO();
  let totalSobrante = 0;
  const batchBaseTs = Date.now();

  opsToSave.forEach((op, index) => {
    const opTs = batchBaseTs + index * 10;
    const normOpTipo = normalizeOpType(op.tipo);
    const opFecha = normalizeOperationDateISO(op.fecha || op.fechaProgramada || fallbackFecha);
    const rawCli = (op.cliente || '').trim();
    let barberia = rawCli, barbero = '';

    if (isAnonymousClientName(rawCli)) {
      barberia = CONSUMIDOR_FINAL_BARBERIA;
      barbero = CONSUMIDOR_FINAL_BARBERO;
    } else if (rawCli.includes('|')) {
      const parts = rawCli.split('|');
      barberia = parts[0].trim();
      barbero = parts[1].trim();
    } else {
      const liveBatchInfo = findLiveClientMatchInfo(rawCli);
      if (liveBatchInfo.matched && liveBatchInfo.matchCount === 1) {
        barberia = liveBatchInfo.matched.barberia;
        barbero = liveBatchInfo.matched.barbero;
      }
    }

    ensureClientExists(barberia, barbero, op.zona);
    rebuildMemoryIndexes(db);
    const resolvedZona = normalizeZoneName(op.zona || resolveOperationZona({ barberia, barbero, cliente: rawCli }));
    const itemsArr = Array.isArray(op.resolvedItems) ? [...op.resolvedItems] : [];
    const opDet = String(op.detalle || '').trim();
    const opObs = String(op.obs || '').trim();

    const safeTotal = Math.max(0, Number(op.totalCalculado) || 0);

    if (normOpTipo === 'TAREA') {
      db.tasks.unshift({
        id: 'TSK-' + opTs,
        fecha: normalizeOperationDateISO(op.fechaProgramada || opFecha),
        categoria: normalizeTaskCategory('', op.subtipoTarea || 'GENERAL'),
        tags: normalizeTaskTags([], op.subtipoTarea),
        titulo: opDet || op.notas || 'Tarea programada',
        desc: opObs,
        images: [],
        done: false,
        createdAt: opTs,
        updatedAt: opTs
      });
    } else if (normOpTipo === 'PEDIDO') {
      const matched = findClientByComposite(barbero ? `${barberia} | ${barbero}` : rawCli);
      const batchOrderDetail = itemsArr.length ? '' : (opDet || op.notas || 'Pedido por lote');
      db.orders.unshift(attachProfitFieldsToRecord({
        id: 'ORD-' + opTs,
        fecha: opFecha,
        createdAt: opTs,
        cliente: barbero ? `${barberia.toUpperCase()} | ${barbero.toUpperCase()}` : (isAnonymousClientName(barberia) ? CONSUMIDOR_FINAL_BARBERIA : barberia.toUpperCase()),
        zona: resolvedZona,
        ruta: matched ? (matched.ruta || 'A DEFINIR') : 'A DEFINIR',
        marca: normalizeOrderBrand(op.marca || 'AUTO', { items: itemsArr, detalleManual: batchOrderDetail, notas: opObs || op.notas || '' }),
        items: itemsArr,
        detalleManual: batchOrderDetail,
        totalEstimado: safeTotal,
        sena: Math.max(0, Number(op.sena) || 0),
        estado: 'PENDIENTE',
        stockDeducted: false,
        notas: opObs || opDet || op.notas || ''
      }, itemsArr, safeTotal, 'PEDIDO'));
    } else {
      if (itemsArr.length && normOpTipo !== 'ABONO / PAGO') {
        itemsArr.forEach(item => {
          applyInventoryStockDelta(item.codigo, -Number(item.qty));
        });
      }

      const detalleText = opDet || (itemsArr.length
        ? itemsArr.map(i => `${i.qty}x ${i.producto}`).join(', ')
        : (op.notas || getOpTypeLabel(normOpTipo)));

      const finalBarberia = isAnonymousClientName(barberia) ? CONSUMIDOR_FINAL_BARBERIA : barberia.toUpperCase();
      const finalBarbero = isAnonymousClientName(barberia) ? '' : barbero.toUpperCase();
      const matchedBatchCli = (finalBarberia && !isAnonymousClientName(finalBarberia))
        ? findClientByComposite(finalBarbero ? `${finalBarberia} | ${finalBarbero}` : finalBarberia)
        : null;
      const prevDebt = matchedBatchCli ? getClientBalance(matchedBatchCli) : 0;

      if (normOpTipo === 'ABONO / PAGO') {
        const applied = Math.min(safeTotal, prevDebt);
        const sobrante = Math.max(0, safeTotal - prevDebt);
        totalSobrante += sobrante;
        if (applied > 0) {
          db.movs.push({
            id: 'MOV-' + opTs,
            fecha: opFecha,
            createdAt: opTs,
            barberia: finalBarberia,
            barbero: finalBarbero,
            zona: resolvedZona,
            tipo: normOpTipo,
            detalle: detalleText,
            medio: op.medio || 'EFECTIVO',
            monto: applied,
            items: [],
            obs: sobrante > 0 ? `${opObs ? opObs + ' · ' : ''}Sobrante: ${fmtMoney(sobrante)}` : opObs
          });
        }
      } else {
        db.movs.push(attachProfitFieldsToRecord({
          id: 'MOV-' + opTs,
          fecha: opFecha,
          createdAt: opTs,
          barberia: finalBarberia,
          barbero: finalBarbero,
          zona: resolvedZona,
          tipo: normOpTipo,
          detalle: detalleText,
          medio: op.medio || 'EFECTIVO',
          monto: safeTotal,
          items: itemsArr,
          obs: opObs
        }, itemsArr, safeTotal, normOpTipo));

        const abonoParcialVal = Math.max(0, Number(op.abonoParcial) || 0);
        if ((normOpTipo === 'VENTA A CREDITO' || normOpTipo === 'VENTA CONTADO') && abonoParcialVal > 0 && !isAnonymousClientName(finalBarberia)) {
          const baseAvailable = normOpTipo === 'VENTA A CREDITO' ? (prevDebt + safeTotal) : prevDebt;
          const appliedAbono = Math.min(abonoParcialVal, baseAvailable);
          const sobrante = Math.max(0, abonoParcialVal - baseAvailable);
          totalSobrante += sobrante;
          if (appliedAbono > 0) {
            db.movs.push({
              id: 'MOV-' + (opTs + 1),
              fecha: opFecha,
              createdAt: opTs + 1,
              barberia: finalBarberia,
              barbero: finalBarbero,
              zona: resolvedZona,
              tipo: 'ABONO / PAGO',
              detalle: normOpTipo === 'VENTA CONTADO' ? 'Abono a deuda previa' : 'Entrega a cuenta',
              medio: op.medio === 'CUENTA CORRIENTE' ? 'EFECTIVO' : (op.medio || 'EFECTIVO'),
              monto: appliedAbono,
              items: [],
              obs: sobrante > 0 ? `Sobrante: ${fmtMoney(sobrante)}` : ''
            });
          }
        }
      }
      rebuildMemoryIndexes(db);
    }
  });

  return { count: opsToSave.length, totalSobrante };
}

async function saveValidBatchOperationsOnly() {
  if (!pendingBatchOps.length) return;
  const report = validateBatchOperations(pendingBatchOps);
  if (!report.validOps.length) {
    applyBatchValidationUI(report);
    showToast('No hay operaciones válidas listas para guardar todavía');
    return;
  }

  const savedUids = new Set(report.validOps.map(op => op._uid));
  const { count, totalSobrante } = persistBatchOpsList(report.validOps);
  const remainingOps = pendingBatchOps.filter(op => !savedUids.has(op._uid));

  await persistData();

  if (remainingOps.length) {
    renderBatchReview(remainingOps);
    const nextReport = validateBatchOperations(pendingBatchOps);
    applyBatchValidationUI(nextReport);
    const fb = `✅ ${count} válida(s) guardada(s). Quedaron ${remainingOps.length} operación(es) pendiente(s) por revisar.`;
    showMovLastFeedback(fb);
    showToast(fb);
  } else {
    lastBatchValidationReport = null;
    closeBatchReview();
    resetMovementForm();
    const fb = totalSobrante > 0
      ? `✅ ¡${count} operaciones guardadas! Deuda(s) saldadas en $0. Sobrante total: ${fmtMoney(totalSobrante)}.`
      : `✅ ¡${count} operaciones guardadas correctamente!`;
    showMovLastFeedback(fb);
    showToast(fb);
  }
}

async function saveAllBatchOperations() {
  if (!pendingBatchOps.length) return;

  const report = validateBatchOperations(pendingBatchOps);
  if (report.issues.length > 0) {
    const onlyCreditBlocks = report.issues.every(i => Boolean(i.creditCheck));
    applyBatchValidationUI(report);
    if (onlyCreditBlocks && report.creditBlocks.length > 0) {
      showCreditLimitBlockModal(report.creditBlocks[0], 'batch');
      return;
    }
    const first = report.issues[0];
    const allUnlinkedOnly = report.issues.every(i => i.onlyUnlinkedProductWarning);
    showToast(allUnlinkedOnly
      ? `ℹ️ ${report.issues.length} fila(s) con texto manual sin vincular. Podés tocar "Marcar todas sin vincular" o "Guardar igual con texto manual".`
      : `⚠️ ${report.issues.length} operación(es) con problemas (primera: Fila #${first.rowNum} · ${first.reasons[0]})`);
    const banner = document.getElementById('batch-validation-banner');
    if (banner && typeof banner.scrollIntoView === 'function') {
      banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    return;
  }

  const btn = document.getElementById('btn-save-batch');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Guardando operaciones...';
  }

  const { count, totalSobrante } = persistBatchOpsList(pendingBatchOps);
  lastBatchValidationReport = null;
  closeBatchReview();
  resetMovementForm();
  if (totalSobrante > 0) {
    showMovLastFeedback(`✅ ¡${count} operaciones guardadas! Deuda(s) saldadas en $0. Sobrante total: ${fmtMoney(totalSobrante)}.`);
  } else {
    showMovLastFeedback(`✅ ¡${count} operaciones guardadas correctamente!`);
  }
  const dropHint = document.getElementById('drop-hint-text');
  if (dropHint) dropHint.innerHTML = '1 cliente = carga instantánea · Varios = lista editable (formato: CLIENTE | TIPO | PRODUCTOS | MONTO | PAGO | NOTA)';

  await persistData();
  showToast(totalSobrante > 0 ? `✅ ${count} ops · Sobrante ${fmtMoney(totalSobrante)}` : `✅ ¡${count} operaciones guardadas!`);
}

function applyParsedCommandToForm(parsed) {
  currentCart = [];
  renderCart();
  document.getElementById('mov-abono-parcial').value = '';
  document.getElementById('mov-monto').value = '';
  document.getElementById('mov-detalle').value = '';
  document.getElementById('mov-obs').value = parsed.notas || '';

  const parsedFecha = normalizeOperationDateISO(parsed.fecha || parsed.fechaProgramada || todayISO());
  if (document.getElementById('mov-fecha')) {
    document.getElementById('mov-fecha').value = parsedFecha;
  }

  const normTipo = normalizeOpType(parsed.tipo);
  if (normTipo) document.getElementById('mov-tipo').value = normTipo;
  toggleProductPicker();

  if (parsed.cliente && !isAnonymousClientName(parsed.cliente)) {
    document.getElementById('mov-cliente-search').value = parsed.cliente;
  } else if (normTipo === 'VENTA CONTADO') {
    document.getElementById('mov-cliente-search').value = '';
  }

  if (parsed.medio) document.getElementById('mov-medio').value = parsed.medio;
  if (Number(parsed.abonoParcial) > 0) {
    document.getElementById('mov-abono-parcial').value = Number(parsed.abonoParcial);
  }

  if (parsed.items && parsed.items.length) {
    parsed.items.forEach(it => {
      const prod = db.inv.find(p => p.codigo === it.codigo);
      if (prod) currentCart.push({ codigo: prod.codigo, producto: prod.producto, qty: Number(it.qty) || 1, precio: Number(prod.venta) || 0 });
    });
    renderCart();
    if (parsed.montoManual > 0) {
      document.getElementById('mov-monto').value = parsed.montoManual;
    }
  } else if (parsed.montoManual) {
    document.getElementById('mov-monto').value = parsed.montoManual;
    if (parsed.notas) document.getElementById('mov-detalle').value = parsed.notas;
  }

  updateAbonoParcialVisibility();
  updateMovClientBalanceNotice();

  const banner = document.getElementById('detected-order-banner');
  if (normTipo === 'PEDIDO') {
    lastDetectedOrder = parsed;
    const summaryItems = currentCart.length
      ? currentCart.map(i => `${i.qty}x ${i.producto}`).join(', ')
      : (parsed.notas || document.getElementById('voice-input').value);
    document.getElementById('detected-order-summary').textContent = `${parsed.cliente || 'Cliente'}: ${summaryItems}`;
    banner.style.display = 'flex';
  } else {
    lastDetectedOrder = null;
    banner.style.display = 'none';
  }
}

async function saveDetectedOrder() {
  if (!lastDetectedOrder) return;
  const rawCli = document.getElementById('mov-cliente-search').value.trim() || lastDetectedOrder.cliente || CONSUMIDOR_FINAL_COMPOSITE;
  const matched = findClientByComposite(rawCli);

  const ordTs = Date.now();
  const detOrderTotal = Number(document.getElementById('mov-monto').value) || 0;
  db.orders.unshift(attachProfitFieldsToRecord({
    id: 'ORD-' + ordTs,
    fecha: document.getElementById('mov-fecha').value || todayISO(),
    createdAt: ordTs,
    cliente: rawCli.toUpperCase(),
    zona: normalizeZoneName(lastDetectedOrder.zona || (matched ? matched.zona : '')),
    ruta: matched ? (matched.ruta || 'A DEFINIR') : 'A DEFINIR',
    items: [...currentCart],
    detalleManual: currentCart.length ? '' : (document.getElementById('mov-detalle').value.trim() || document.getElementById('voice-input').value.trim()),
    totalEstimado: detOrderTotal,
    sena: Number(lastDetectedOrder.sena) || 0,
    estado: 'PENDIENTE',
    stockDeducted: false,
    notas: document.getElementById('mov-obs').value.trim()
  }, currentCart, detOrderTotal, 'PEDIDO'));

  resetMovementForm();
  await persistData();
  showToast('📦 Pedido guardado');
}

/* --- DICTADO POR VOZ E INTERPRETACIÓN INTELIGENTE DE 2 MODOS --- */
function startDictation() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return showToast('Tu navegador no soporta dictado; usá el micrófono del teclado o subí el audio');

  const btn = document.getElementById('btn-mic');
  const rec = new SpeechRecognition();
  rec.lang = 'es-AR';
  rec.interimResults = false;

  rec.onstart = () => { btn.classList.add('recording'); btn.textContent = '🔴 Escuchando...'; };
  rec.onend = () => { btn.classList.remove('recording'); btn.textContent = '🎙️ Dictar'; };
  rec.onresult = (e) => {
    document.getElementById('voice-input').value = e.results[0][0].transcript;
    parseSmartCommand();
  };
  rec.start();
}

async function parseSmartCommand() {
  const text = document.getElementById('voice-input').value.trim();
  if (!text) return showToast('Escribí, pegá una lista o subí un audio');

  const dropHint = document.getElementById('drop-hint-text');
  const instantLocalOps = parseStructuredSummaryLocally(text);

  // MODO RÁPIDO (1 solo cliente, 1 operación no-tarea) -> Edición directa en línea sin salto abajo
  if (instantLocalOps.length === 1 && instantLocalOps[0].tipo !== 'TAREA') {
    closeBatchReview();
    const banner = document.getElementById('detected-order-banner');
    if (banner) banner.style.display = 'none';
    showQuickSinglePreview(instantLocalOps[0]);
    if (dropHint) dropHint.innerHTML = '⚡ Modo Rápido: editá aquí mismo y confirmá';
    showToast('⚡ Modo Rápido: editá y confirmá aquí mismo');
    return;
  }

  // MODO LOTE (2+ operaciones o tareas) -> Lista editable aislada por cliente
  if (instantLocalOps.length >= 2 || (instantLocalOps.length === 1 && instantLocalOps[0].tipo === 'TAREA')) {
    document.getElementById('detected-order-banner').style.display = 'none';
    renderBatchReview(instantLocalOps);
    if (dropHint) dropHint.innerHTML = `📋 Modo Lote: ${instantLocalOps.length} acciones detectadas`;
    return;
  }

  // Respaldo con Gemini si el texto no sigue formato estructurado
  if (config.geminiKey) {
    const aiBtn = document.querySelector('button[onclick="parseSmartCommand()"]');
    const originalBtnText = aiBtn ? aiBtn.innerHTML : '✨ Interpretar';
    if (aiBtn) {
      aiBtn.disabled = true;
      aiBtn.innerHTML = '⏳ Analizando...';
    }
    if (dropHint) dropHint.innerHTML = '⏳ Interpretando con IA...';

    try {
      const prompt = buildSmartExtractionPrompt(text);
      const parsed = await callGeminiWithFallback([{ text: prompt }]);
      const ops = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.operaciones) ? parsed.operaciones : [parsed]);

      if (ops.length === 1 && ops[0].tipo !== 'TAREA') {
        closeBatchReview();
        const banner = document.getElementById('detected-order-banner');
        if (banner) banner.style.display = 'none';
        showQuickSinglePreview(ops[0] || {});
      } else if (ops.length > 0) {
        document.getElementById('detected-order-banner').style.display = 'none';
        renderBatchReview(ops);
      }
      if (dropHint) dropHint.innerHTML = `✅ ${ops.length} acciones listas`;
    } catch (err) {
      console.error('Error Gemini Texto:', err);
      if (dropHint) dropHint.innerHTML = `❌ Error IA: ${escapeAttr(err.message)}`;
      showToast(`Error IA: ${err.message}`);
    } finally {
      if (aiBtn) {
        aiBtn.disabled = false;
        aiBtn.innerHTML = originalBtnText;
      }
    }
  } else {
    showToast('Formato no reconocido. Probá: "Lucas (Liniers): 2 capas $10000 contado"');
  }
}

/* --- MULTI-OPERACIÓN EN NUEVA OPERACIÓN (#mov-form) --- */
function updateMovSubmitBtnLabel() {
  const btn = document.getElementById('mov-submit-btn');
  if (!btn) return;
  const totalOps = 1 + (Array.isArray(movExtraOps) ? movExtraOps.length : 0);
  btn.textContent = totalOps > 1
    ? `Guardar Todas (${totalOps} operaciones)`
    : 'Guardar Operación';
}

function addMovExtraOp() {
  const primaryFecha = document.getElementById('mov-fecha')?.value || todayISO();
  const primaryTipo = normalizeOpType(document.getElementById('mov-tipo')?.value || 'VENTA A CREDITO');
  const nextTipo = primaryTipo === 'ABONO / PAGO' ? 'PEDIDO' : 'ABONO / PAGO';
  const uid = 'EOP-' + (extraOpUidSeq++);
  movExtraOps.push({
    _uid: uid,
    tipo: nextTipo,
    fecha: primaryFecha,
    medio: nextTipo === 'VENTA A CREDITO' ? 'CUENTA CORRIENTE' : (nextTipo === 'PEDIDO' ? 'ENCARGO' : 'EFECTIVO'),
    sena: 0,
    abonoParcial: 0,
    totalCalculado: 0,
    detalle: '',
    obs: '',
    resolvedItems: []
  });
  renderMovExtraOpsList();
  updateMovSubmitBtnLabel();
  showToast('➕ Otra operación agregada para este cliente');
}

function removeMovExtraOp(uid) {
  const idx = movExtraOps.findIndex(x => x._uid === uid);
  if (idx === -1) return;
  movExtraOps.splice(idx, 1);
  renderMovExtraOpsList();
  updateMovSubmitBtnLabel();
}

function getMovExtraOpProfitHtml(op) {
  if (!op || op.tipo === 'ABONO / PAGO') return '';
  const items = Array.isArray(op.resolvedItems) ? op.resolvedItems : [];
  const total = Math.max(0, Number(op.totalCalculado) || 0);
  if (!items.length && total <= 0) return '';
  const metrics = computeOperationProfitMetrics(items, total, op.tipo);
  return renderOperationProfitSummaryHtml(metrics, { compact: true });
}

function updateMovExtraOpField(uid, field, value) {
  const op = movExtraOps.find(x => x._uid === uid);
  if (!op) return;
  if (field === 'tipo') {
    op.tipo = normalizeOpType(value);
    if (op.tipo === 'VENTA A CREDITO') op.medio = 'CUENTA CORRIENTE';
    else if (op.tipo === 'PEDIDO') op.medio = 'ENCARGO';
    else if (op.medio === 'CUENTA CORRIENTE' || op.medio === 'ENCARGO') op.medio = 'EFECTIVO';
    if (op.tipo === 'ABONO / PAGO') {
      op.resolvedItems = [];
      op.sena = 0;
      op.abonoParcial = 0;
    }
    renderMovExtraOpsList();
    return;
  }
  if (field === 'totalCalculado' || field === 'sena' || field === 'abonoParcial') {
    op[field] = Math.max(0, Number(value) || 0);
  } else if (field === 'fecha') {
    op.fecha = normalizeOperationDateISO(value || todayISO());
    const dmyEl = document.getElementById(`extra-op-${uid}-fecha-dmy`);
    if (dmyEl) dmyEl.textContent = formatDateDMY(op.fecha);
  } else {
    op[field] = value;
  }
  const profitEl = document.getElementById(`extra-op-${uid}-profit`);
  if (profitEl) {
    const pHtml = getMovExtraOpProfitHtml(op);
    profitEl.style.display = pHtml ? 'block' : 'none';
    profitEl.innerHTML = pHtml;
  }
}

function syncMovExtraOpTotalsFromItems(uid) {
  const op = movExtraOps.find(x => x._uid === uid);
  if (!op) return;
  const items = Array.isArray(op.resolvedItems) ? op.resolvedItems : [];
  if (items.length) {
    op.totalCalculado = items.reduce((acc, it) => acc + ((Math.max(1, Number(it.qty) || 1)) * (Math.max(0, Number(it.precio) || 0))), 0);
    op.detalle = items.map(i => `${i.qty}x ${i.producto}`).join(', ');
  } else {
    op.totalCalculado = 0;
  }
  const montoEl = document.getElementById(`extra-op-${uid}-monto`);
  if (montoEl) montoEl.value = op.totalCalculado;
  const detEl = document.getElementById(`extra-op-${uid}-detalle`);
  if (detEl && items.length) detEl.value = op.detalle;
  const profitEl = document.getElementById(`extra-op-${uid}-profit`);
  if (profitEl) {
    const pHtml = getMovExtraOpProfitHtml(op);
    profitEl.style.display = pHtml ? 'block' : 'none';
    profitEl.innerHTML = pHtml;
  }
}

function renderMovExtraOpItemsList(uid) {
  const op = movExtraOps.find(x => x._uid === uid);
  const box = document.getElementById(`extra-op-${uid}-items`);
  if (!box || !op) return;
  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const jsUid = escJs(uid);
  box.innerHTML = buildInlineCartItemsHtml(op.resolvedItems || [], `extra-${uid}`, {
    editCartContext: `extra-prod-${uid}`,
    onRemove: (idx) => `removeMovExtraOpProduct('${jsUid}', ${idx})`,
    onQtyDelta: (idx, delta) => `changeMovExtraOpProductQty('${jsUid}', ${idx}, ${delta})`,
    onQtySet: (idx, valExpr, commit) => `setMovExtraOpProductQty('${jsUid}', ${idx}, ${valExpr}, ${commit})`,
    onPriceSet: (idx, valExpr, commit) => `setMovExtraOpProductPrice('${jsUid}', ${idx}, ${valExpr}, ${commit})`
  });
}

function addMovExtraOpProduct(uid, forcedCodigo = null) {
  const op = movExtraOps.find(x => x._uid === uid);
  if (!op) return;
  const prod = resolveProductToAddFromPicker(`extra-prod-${uid}`, forcedCodigo);
  if (!prod) {
    showToast('Seleccioná un producto válido del stock');
    return;
  }
  const qtyInput = document.getElementById(`extra-qty-${uid}`);
  const qty = Math.max(1, parseInt(qtyInput?.value, 10) || 1);
  if (!Array.isArray(op.resolvedItems)) op.resolvedItems = [];
  const existing = op.resolvedItems.find(it => String(it.codigo || '').toUpperCase() === String(prod.codigo || '').toUpperCase());
  if (existing) {
    existing.qty = Math.max(1, Number(existing.qty) || 1) + qty;
  } else {
    op.resolvedItems.push({
      codigo: prod.codigo,
      producto: prod.producto,
      qty,
      precio: Math.max(0, Number(prod.venta) || 0)
    });
  }
  const searchEl = document.getElementById(`extra-prod-${uid}`);
  if (searchEl) searchEl.value = '';
  if (qtyInput) qtyInput.value = 1;
  hideSuggestionBox(`extra-prod-sug-${uid}`);
  updateOpProductEditBtn(`extra-prod-${uid}`, `extra-edit-prod-${uid}`);
  renderMovExtraOpItemsList(uid);
  syncMovExtraOpTotalsFromItems(uid);
}

function removeMovExtraOpProduct(uid, idx) {
  const op = movExtraOps.find(x => x._uid === uid);
  if (!op || !Array.isArray(op.resolvedItems)) return;
  op.resolvedItems.splice(idx, 1);
  renderMovExtraOpItemsList(uid);
  syncMovExtraOpTotalsFromItems(uid);
}

function changeMovExtraOpProductQty(uid, idx, delta) {
  const op = movExtraOps.find(x => x._uid === uid);
  if (!op || !op.resolvedItems || !op.resolvedItems[idx]) return;
  const nextQty = Math.max(1, (Number(op.resolvedItems[idx].qty) || 1) + Number(delta || 0));
  op.resolvedItems[idx].qty = nextQty;
  renderMovExtraOpItemsList(uid);
  syncMovExtraOpTotalsFromItems(uid);
}

function setMovExtraOpProductQty(uid, idx, rawVal, commit = false) {
  const op = movExtraOps.find(x => x._uid === uid);
  if (!op || !op.resolvedItems || !op.resolvedItems[idx]) return;
  const parsed = parseInt(rawVal, 10);
  if (Number.isFinite(parsed) && parsed >= 1) {
    op.resolvedItems[idx].qty = parsed;
    const subEl = document.getElementById(`extra-${uid}-sub-${idx}`);
    if (subEl) subEl.textContent = fmtMoney(parsed * (Number(op.resolvedItems[idx].precio) || 0));
    syncMovExtraOpTotalsFromItems(uid);
  } else if (commit) {
    op.resolvedItems[idx].qty = 1;
    renderMovExtraOpItemsList(uid);
    syncMovExtraOpTotalsFromItems(uid);
  }
}

function setMovExtraOpProductPrice(uid, idx, rawVal, commit = false) {
  const op = movExtraOps.find(x => x._uid === uid);
  if (!op || !op.resolvedItems || !op.resolvedItems[idx]) return;
  const parsed = Number(rawVal);
  if (Number.isFinite(parsed) && parsed >= 0) {
    op.resolvedItems[idx].precio = parsed;
    const subEl = document.getElementById(`extra-${uid}-sub-${idx}`);
    if (subEl) subEl.textContent = fmtMoney((Number(op.resolvedItems[idx].qty) || 1) * parsed);
    syncMovExtraOpTotalsFromItems(uid);
  } else if (commit) {
    op.resolvedItems[idx].precio = 0;
    renderMovExtraOpItemsList(uid);
    syncMovExtraOpTotalsFromItems(uid);
  }
}

function renderMovExtraOpsList() {
  const wrap = document.getElementById('mov-extra-ops-list');
  if (!wrap) return;
  if (!Array.isArray(movExtraOps) || !movExtraOps.length) {
    wrap.innerHTML = '';
    updateMovSubmitBtnLabel();
    return;
  }

  const rawCli = document.getElementById('mov-cliente-search')?.value.trim() || '';
  const isAnon = !rawCli || isAnonymousClientName(rawCli);

  wrap.innerHTML = movExtraOps.map((op, i) => {
    const uid = op._uid;
    const isOrder = op.tipo === 'PEDIDO';
    const isAbono = op.tipo === 'ABONO / PAGO';
    const isSale = op.tipo === 'VENTA A CREDITO' || op.tipo === 'VENTA CONTADO';
    const showPicker = !isAbono;
    const showAbonoParcial = isSale && !isAnon;
    const pHtml = getMovExtraOpProfitHtml(op);

    return `
      <div class="mov-extra-op-card" data-extra-uid="${escapeAttr(uid)}">
        <div class="batch-subop-head">
          <span class="batch-subop-num">+${i + 2}</span>
          <select onchange="updateMovExtraOpField('${uid}', 'tipo', this.value)" class="batch-subop-type-select">
            <option value="VENTA A CREDITO" ${op.tipo === 'VENTA A CREDITO' ? 'selected' : ''}>📝 VENTA A CRÉDITO</option>
            <option value="VENTA CONTADO" ${op.tipo === 'VENTA CONTADO' ? 'selected' : ''}>✅ VENTA DE CONTADO</option>
            <option value="ABONO / PAGO" ${op.tipo === 'ABONO / PAGO' ? 'selected' : ''}>💵 ABONO / PAGO</option>
            <option value="PEDIDO" ${op.tipo === 'PEDIDO' ? 'selected' : ''}>📦 PEDIDO</option>
          </select>
          <select onchange="updateMovExtraOpField('${uid}', 'medio', this.value)" style="padding:5px 8px; font-size:11px; width:auto; ${!isOrder ? '' : 'display:none;'}">
            <option value="EFECTIVO" ${op.medio === 'EFECTIVO' ? 'selected' : ''}>Efectivo</option>
            <option value="TRANSFERENCIA" ${op.medio === 'TRANSFERENCIA' ? 'selected' : ''}>Transferencia</option>
            <option value="CUENTA CORRIENTE" ${op.medio === 'CUENTA CORRIENTE' ? 'selected' : ''}>Cta. Cte.</option>
          </select>
          <button type="button" class="btn-icon btn-icon-del" onclick="removeMovExtraOp('${uid}')" style="margin-left:auto;" title="Quitar esta operación adicional">✕</button>
        </div>

        <div class="batch-subop-row">
          <div class="date-input-with-dmy">
            <input type="date" value="${escapeAttr(op.fecha)}" onchange="updateMovExtraOpField('${uid}', 'fecha', this.value)" />
            <span id="extra-op-${uid}-fecha-dmy" class="date-dmy-chip">${escapeAttr(formatDateDMY(op.fecha))}</span>
          </div>
          <span style="font-size:11px; color:#fcd34d; align-items:center; gap:4px; ${isOrder ? 'display:inline-flex;' : 'display:none;'}">
            Seña: $<input type="number" min="0" step="any" value="${op.sena || 0}" oninput="updateMovExtraOpField('${uid}', 'sena', this.value)" style="width:74px; padding:4px 6px; font-size:11.5px;" />
          </span>
          <label style="display:inline-flex; align-items:center; gap:4px; margin-left:auto; font-size:11.5px; color:#93c5fd; font-weight:700;">
            <span>$</span>
            <input type="number" id="extra-op-${uid}-monto" min="0" step="any" value="${op.totalCalculado || 0}" oninput="updateMovExtraOpField('${uid}', 'totalCalculado', this.value)" style="width:110px; padding:6px 8px; text-align:right; font-weight:700;" />
          </label>
        </div>

        <div style="${showPicker ? 'display:block;' : 'display:none;'}">
          ${buildInlineProductPickerHtml({
            inputId: `extra-prod-${uid}`,
            qtyId: `extra-qty-${uid}`,
            boxId: `extra-prod-sug-${uid}`,
            editBtnId: `extra-edit-prod-${uid}`,
            selectFnName: 'selectExtraOpProductChip',
            prefixArg: uid,
            addFnExpr: `addMovExtraOpProduct('${uid}')`,
            mode: `extra:${uid}`
          })}
          <div id="extra-op-${uid}-items" class="cart-list" style="margin-top:6px;"></div>
        </div>

        <div style="align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; ${showAbonoParcial ? 'display:flex;' : 'display:none;'}">
          <label style="font-size:11.5px; color:#94a3b8; font-weight:600;">Abono / entrega ($):</label>
          <input type="number" min="0" step="any" value="${op.abonoParcial || 0}" oninput="updateMovExtraOpField('${uid}', 'abonoParcial', this.value)" style="width:120px; padding:5px 8px; text-align:right; font-size:12px;" />
        </div>

        <div class="batch-subop-text-grid">
          <input type="text" id="extra-op-${uid}-detalle" value="${escapeAttr(op.detalle || '')}" placeholder="Detalle / productos..." oninput="updateMovExtraOpField('${uid}', 'detalle', this.value)" style="padding:5px 8px; font-size:11.5px;" />
          <input type="text" id="extra-op-${uid}-obs" value="${escapeAttr(op.obs || '')}" placeholder="Nota (opcional)" oninput="updateMovExtraOpField('${uid}', 'obs', this.value)" style="padding:5px 8px; font-size:11.5px;" />
        </div>
        <div id="extra-op-${uid}-profit" style="${pHtml ? 'display:block;' : 'display:none;'}">${pHtml}</div>
      </div>
    `;
  }).join('');

  movExtraOps.forEach(op => renderMovExtraOpItemsList(op._uid));
  updateMovSubmitBtnLabel();
}

function saveMovExtraOperationsSequentially({ extraOps, baseTs, storedBarberia, storedBarbero, resolvedZona, isAnonContado }) {
  let savedCount = 0;
  let totalSobrante = 0;

  extraOps.forEach((op, idx) => {
    const opTs = baseTs + (idx + 1) * 10;
    const normOpTipo = normalizeOpType(op.tipo);
    const opFecha = normalizeOperationDateISO(op.fecha || todayISO());
    const itemsArr = Array.isArray(op.resolvedItems) ? [...op.resolvedItems] : [];
    const opDet = String(op.detalle || '').trim();
    const opObs = String(op.obs || '').trim();
    const opMonto = Math.max(0, Number(op.totalCalculado) || 0);
    const opMedio = op.medio || (normOpTipo === 'VENTA A CREDITO' ? 'CUENTA CORRIENTE' : (normOpTipo === 'PEDIDO' ? 'ENCARGO' : 'EFECTIVO'));

    if (normOpTipo === 'PEDIDO') {
      const matched = !isAnonContado
        ? findClientByComposite(storedBarbero ? `${storedBarberia} | ${storedBarbero}` : storedBarberia)
        : null;
      const orderDetail = itemsArr.length ? '' : (opDet || opObs || 'Pedido adicional');
      db.orders.unshift(attachProfitFieldsToRecord({
        id: 'ORD-' + opTs,
        fecha: opFecha,
        createdAt: opTs,
        cliente: storedBarbero ? `${storedBarberia} | ${storedBarbero}` : storedBarberia,
        zona: resolvedZona,
        ruta: matched ? (matched.ruta || 'A DEFINIR') : 'A DEFINIR',
        marca: normalizeOrderBrand('AUTO', { items: itemsArr, detalleManual: orderDetail, notas: opObs }),
        items: itemsArr,
        detalleManual: orderDetail,
        totalEstimado: opMonto,
        sena: Math.max(0, Number(op.sena) || 0),
        estado: 'PENDIENTE',
        stockDeducted: false,
        notas: opObs || opDet
      }, itemsArr, opMonto, 'PEDIDO'));
      savedCount++;
      return;
    }

    const matchedCli = !isAnonContado
      ? findClientByComposite(storedBarbero ? `${storedBarberia} | ${storedBarbero}` : storedBarberia)
      : null;
    const prevDebt = matchedCli ? getClientBalance(matchedCli) : 0;

    if (normOpTipo === 'ABONO / PAGO') {
      const applied = Math.min(opMonto, prevDebt);
      const sobrante = Math.max(0, opMonto - prevDebt);
      totalSobrante += sobrante;
      if (applied > 0) {
        db.movs.push({
          id: 'MOV-' + opTs,
          fecha: opFecha,
          createdAt: opTs,
          barberia: storedBarberia,
          barbero: storedBarbero,
          zona: resolvedZona,
          tipo: 'ABONO / PAGO',
          detalle: opDet || 'Abono de saldo pendiente',
          medio: opMedio === 'CUENTA CORRIENTE' ? 'EFECTIVO' : opMedio,
          monto: applied,
          items: [],
          obs: sobrante > 0 ? `${opObs ? opObs + ' · ' : ''}Pago recibido: ${fmtMoney(opMonto)} · Sobrante: ${fmtMoney(sobrante)}` : opObs
        });
      }
      savedCount++;
    } else {
      if (itemsArr.length) {
        itemsArr.forEach(item => {
          applyInventoryStockDelta(item.codigo, -Number(item.qty));
        });
      }
      db.movs.push(attachProfitFieldsToRecord({
        id: 'MOV-' + opTs,
        fecha: opFecha,
        createdAt: opTs,
        barberia: storedBarberia,
        barbero: storedBarbero,
        zona: resolvedZona,
        tipo: normOpTipo,
        detalle: opDet || (itemsArr.length ? itemsArr.map(i => `${i.qty}x ${i.producto}`).join(', ') : getOpTypeLabel(normOpTipo)),
        medio: opMedio,
        monto: opMonto,
        items: itemsArr,
        obs: opObs
      }, itemsArr, opMonto, normOpTipo));

      const abonoParcialVal = Math.max(0, Number(op.abonoParcial) || 0);
      if ((normOpTipo === 'VENTA A CREDITO' || normOpTipo === 'VENTA CONTADO') && abonoParcialVal > 0 && !isAnonContado) {
        const baseAvailable = normOpTipo === 'VENTA A CREDITO' ? (prevDebt + opMonto) : prevDebt;
        const appliedAbono = Math.min(abonoParcialVal, baseAvailable);
        const sobrante = Math.max(0, abonoParcialVal - baseAvailable);
        totalSobrante += sobrante;
        if (appliedAbono > 0) {
          db.movs.push({
            id: 'MOV-' + (opTs + 1),
            fecha: opFecha,
            createdAt: opTs + 1,
            barberia: storedBarberia,
            barbero: storedBarbero,
            zona: resolvedZona,
            tipo: 'ABONO / PAGO',
            detalle: normOpTipo === 'VENTA CONTADO' ? 'Abono a deuda previa' : 'Entrega a cuenta',
            medio: opMedio === 'CUENTA CORRIENTE' ? 'EFECTIVO' : opMedio,
            monto: appliedAbono,
            items: [],
            obs: sobrante > 0 ? `Sobrante: ${fmtMoney(sobrante)}` : ''
          });
        }
      }
      savedCount++;
    }
    rebuildMemoryIndexes(db);
  });

  return { savedCount, totalSobrante };
}

async function saveMovement(e) {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const origText = submitBtn ? submitBtn.textContent : 'Guardar Operación';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '⏳ Guardando...';
  }

  try {
    const tipo = normalizeOpType(document.getElementById('mov-tipo').value);
    const fecha = document.getElementById('mov-fecha').value || todayISO();
    const medio = document.getElementById('mov-medio').value;
    const detalleInput = document.getElementById('mov-detalle').value.trim();
    const obsInput = document.getElementById('mov-obs').value.trim();
    const montoCheck = Math.max(0, Number(document.getElementById('mov-monto').value) || 0);
    const movTs = Date.now();
    const extraOpsSnapshot = Array.isArray(movExtraOps) ? movExtraOps.map(op => ({
      ...op,
      resolvedItems: Array.isArray(op.resolvedItems) ? op.resolvedItems.map(it => ({ ...it })) : []
    })) : [];

    if (tipo === 'PAGO FACTURA') {
      const invoiceId = document.getElementById('mov-invoice-select')?.value || '';
      const inv = (db.invoices || []).find(x => x.id === invoiceId);
      if (!inv) {
        showToast('Seleccioná una factura a crédito pendiente');
        document.getElementById('mov-invoice-select')?.focus();
        return;
      }
      normalizeInvoiceRecord(inv);
      const saldoPendiente = Math.max(0, (Number(inv.monto) || 0) - (Number(inv.montoPagado) || 0));
      if (saldoPendiente <= 0) {
        showToast('Esta factura ya no tiene saldo pendiente');
        return;
      }
      if (montoCheck <= 0) {
        showToast('Ingresá un monto mayor a $0 para abonar la factura');
        document.getElementById('mov-monto')?.focus();
        return;
      }

      const applied = Math.min(montoCheck, saldoPendiente);
      const sobrante = Math.max(0, montoCheck - saldoPendiente);
      inv.montoPagado = Math.min(inv.monto, (Number(inv.montoPagado) || 0) + applied);
      normalizeInvoiceRecord(inv);
      inv.updatedAt = movTs;

      const meta = getInvoiceBrandMeta(inv.empresa) || INVOICE_BRANDS.OTRA;
      const nuevoSaldoInv = Math.max(0, inv.monto - inv.montoPagado);

      db.movs.push({
        id: 'MOV-' + movTs,
        fecha,
        createdAt: movTs,
        barberia: `${meta.label.toUpperCase()} (${inv.numero || 'S/N'})`,
        barbero: (inv.cliente || '').toUpperCase(),
        zona: 'PROVEEDOR',
        tipo: 'PAGO FACTURA',
        invoiceId: inv.id,
        invoiceNumero: inv.numero || '',
        detalle: detalleInput || `Abono factura ${meta.label} N° ${inv.numero || '-'}`,
        medio: medio === 'CUENTA CORRIENTE' ? 'EFECTIVO' : medio,
        monto: applied,
        items: [],
        obs: sobrante > 0
          ? `${obsInput ? obsInput + ' · ' : ''}Monto ingresado: ${fmtMoney(montoCheck)} · Excedente no aplicado: ${fmtMoney(sobrante)}`
          : obsInput
      });

      resetMovementForm();
      const fbMsg = nuevoSaldoInv <= 0
        ? `✅ Factura ${meta.label} N° ${inv.numero || '-'} saldada por completo (${fmtMoney(applied)}).`
        : `🧾 Abono a factura ${meta.label} N° ${inv.numero || '-'} (${fmtMoney(applied)}). Saldo pendiente: ${fmtMoney(nuevoSaldoInv)}.`;
      showMovLastFeedback(fbMsg);
      await persistData();
      showToast(nuevoSaldoInv <= 0 ? '✅ Factura saldada por completo' : `🧾 Abono guardado · Saldo factura: ${fmtMoney(nuevoSaldoInv)}`);
      return;
    }

    const rawCli = document.getElementById('mov-cliente-search').value.trim();
    const hasExtraNamedRequired = extraOpsSnapshot.some(op => {
      const t = normalizeOpType(op.tipo);
      return t === 'VENTA A CREDITO' || t === 'ABONO / PAGO' || t === 'PEDIDO';
    });

    if ((tipo === 'VENTA A CREDITO' || hasExtraNamedRequired) && (!rawCli || isAnonymousClientName(rawCli))) {
      const msg = hasExtraNamedRequired && tipo === 'VENTA CONTADO'
        ? 'Si agregás crédito, abono o pedido adicional, seleccioná o creá un cliente'
        : 'Las ventas a crédito requieren seleccionar o crear un cliente';
      showMovClientAlert(msg);
      showToast(msg);
      document.getElementById('mov-cliente-search').focus();
      return;
    }

    if ((tipo === 'ABONO / PAGO' || tipo === 'PEDIDO') && (!rawCli || isAnonymousClientName(rawCli))) {
      const msg = 'Seleccioná o creá un cliente para este tipo de operación';
      showMovClientAlert(msg);
      showToast(msg);
      document.getElementById('mov-cliente-search').focus();
      return;
    }

    hideMovClientAlert();

    let barberia = rawCli, barbero = '';
    const isAnonContado = tipo === 'VENTA CONTADO' && (!rawCli || isAnonymousClientName(rawCli));

    if (isAnonContado) {
      barberia = CONSUMIDOR_FINAL_BARBERIA;
      barbero = CONSUMIDOR_FINAL_BARBERO;
    } else if (rawCli.includes('|')) {
      const parts = rawCli.split('|');
      barberia = parts[0].trim();
      barbero = parts[1].trim();
    } else {
      const matchedExisting = findClientByComposite(rawCli);
      if (matchedExisting) {
        barberia = matchedExisting.barberia;
        barbero = matchedExisting.barbero;
      }
    }

    const compositeCheck = barbero ? `${barberia.toUpperCase()} | ${barbero.toUpperCase()}` : barberia.toUpperCase();
    const matchedForCheck = !isAnonContado ? findClientByComposite(compositeCheck) : null;
    let cumulativeExtraDebt = 0;

    if (tipo === 'VENTA A CREDITO') {
      const creditCheck = checkCreditLimitForOperation({
        client: matchedForCheck,
        rawCliente: compositeCheck,
        tipo,
        montoVenta: montoCheck,
        extraDeuda: cumulativeExtraDebt
      });
      if (creditCheck.blocked) {
        showMovClientAlert(creditCheck.message);
        showCreditLimitBlockModal(creditCheck, 'mov-form');
        return;
      }
      cumulativeExtraDebt += montoCheck;
    }

    for (let i = 0; i < extraOpsSnapshot.length; i++) {
      const eop = extraOpsSnapshot[i];
      if (normalizeOpType(eop.tipo) === 'VENTA A CREDITO') {
        const eMonto = Math.max(0, Number(eop.totalCalculado) || 0);
        const creditCheckExtra = checkCreditLimitForOperation({
          client: matchedForCheck,
          rawCliente: compositeCheck,
          tipo: 'VENTA A CREDITO',
          montoVenta: eMonto,
          extraDeuda: cumulativeExtraDebt
        });
        if (creditCheckExtra.blocked) {
          showMovClientAlert(creditCheckExtra.message);
          showCreditLimitBlockModal(creditCheckExtra, 'mov-form');
          return;
        }
        cumulativeExtraDebt += eMonto;
      }
    }

    if (!isAnonContado) {
      ensureClientExists(barberia, barbero);
      rebuildMemoryIndexes(db);
    }

    const resolvedZona = resolveOperationZona({ barberia, barbero, cliente: rawCli });
    const storedBarberia = isAnonContado ? CONSUMIDOR_FINAL_BARBERIA : barberia.toUpperCase();
    const storedBarbero = isAnonContado ? '' : barbero.toUpperCase();

    const monto = montoCheck;
    const abonoParcial = Math.max(0, Number(document.getElementById('mov-abono-parcial').value) || 0);

    let feedbackMsg = '✅ Operación guardada correctamente.';
    let toastMsg = '✅ Operación guardada';

    if (tipo === 'PEDIDO') {
      const matched = findClientByComposite(rawCli);
      const rawMarca = document.getElementById('mov-order-marca')?.value || 'AUTO';
      const resolvedMarca = normalizeOrderBrand(rawMarca, {
        items: currentCart,
        detalleManual: detalleInput,
        notas: obsInput
      });
      db.orders.unshift(attachProfitFieldsToRecord({
        id: 'ORD-' + movTs,
        fecha,
        createdAt: movTs,
        cliente: storedBarbero ? `${storedBarberia} | ${storedBarbero}` : storedBarberia,
        zona: resolvedZona,
        ruta: matched ? (matched.ruta || 'A DEFINIR') : 'A DEFINIR',
        marca: resolvedMarca,
        items: [...currentCart],
        detalleManual: currentCart.length ? '' : detalleInput,
        totalEstimado: monto,
        sena: 0,
        estado: 'PENDIENTE',
        stockDeducted: false,
        notas: obsInput
      }, currentCart, monto, 'PEDIDO'));

      feedbackMsg = `📦 Pedido guardado (${getOrderBrandMeta(resolvedMarca).label}).`;
      toastMsg = `📦 Pedido guardado (${getOrderBrandMeta(resolvedMarca).label})`;
    } else {
      const matchedClient = !isAnonContado
        ? findClientByComposite(storedBarbero ? `${storedBarberia} | ${storedBarbero}` : storedBarberia)
        : null;
      const deudaPrevia = matchedClient ? getClientBalance(matchedClient) : 0;

      if (tipo === 'ABONO / PAGO') {
        const appliedAbono = Math.min(monto, deudaPrevia);
        const sobrante = Math.max(0, monto - deudaPrevia);

        if (appliedAbono > 0) {
          db.movs.push({
            id: 'MOV-' + movTs,
            fecha,
            createdAt: movTs,
            barberia: storedBarberia,
            barbero: storedBarbero,
            zona: resolvedZona,
            tipo: 'ABONO / PAGO',
            detalle: detalleInput || 'Abono de saldo pendiente',
            medio,
            monto: appliedAbono,
            items: [],
            obs: sobrante > 0
              ? `${obsInput ? obsInput + ' · ' : ''}Pago recibido: ${fmtMoney(monto)} · Sobrante: ${fmtMoney(sobrante)}`
              : obsInput
          });
        }

        if (sobrante > 0) {
          feedbackMsg = `✅ Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}.`;
          toastMsg = `Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}`;
        } else {
          const nuevoSaldo = Math.max(0, deudaPrevia - appliedAbono);
          feedbackMsg = `✅ Abono registrado (${fmtMoney(appliedAbono)}). Nuevo saldo: ${fmtMoney(nuevoSaldo)}.`;
          toastMsg = `✅ Abono guardado · Saldo: ${fmtMoney(nuevoSaldo)}`;
        }
      } else {
        if (currentCart.length) {
          currentCart.forEach(item => {
            applyInventoryStockDelta(item.codigo, -Number(item.qty));
          });
        }

        db.movs.push(attachProfitFieldsToRecord({
          id: 'MOV-' + movTs,
          fecha,
          createdAt: movTs,
          barberia: storedBarberia,
          barbero: storedBarbero,
          zona: resolvedZona,
          tipo,
          detalle: detalleInput || getOpTypeLabel(tipo),
          medio,
          monto,
          items: [...currentCart],
          obs: obsInput
        }, currentCart, monto, tipo));

        if (tipo === 'VENTA CONTADO') {
          if (abonoParcial > 0 && !isAnonContado) {
            const appliedAbono = Math.min(abonoParcial, deudaPrevia);
            const sobrante = Math.max(0, abonoParcial - deudaPrevia);

            if (appliedAbono > 0) {
              db.movs.push({
                id: 'MOV-' + (movTs + 1),
                fecha,
                createdAt: movTs + 1,
                barberia: storedBarberia,
                barbero: storedBarbero,
                zona: resolvedZona,
                tipo: 'ABONO / PAGO',
                detalle: 'Abono a deuda previa (junto con compra de contado)',
                medio: medio === 'CUENTA CORRIENTE' ? 'EFECTIVO' : medio,
                monto: appliedAbono,
                items: [],
                obs: sobrante > 0 ? `Sobrante: ${fmtMoney(sobrante)}` : ''
              });
            }

            const nuevoSaldo = Math.max(0, deudaPrevia - appliedAbono);
            if (sobrante > 0) {
              feedbackMsg = `✅ Compra de contado (${fmtMoney(monto)}) registrada. Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}.`;
              toastMsg = `Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}`;
            } else {
              feedbackMsg = `✅ Compra de contado (${fmtMoney(monto)}) + abono (${fmtMoney(appliedAbono)}) registrados. Nuevo saldo: ${fmtMoney(nuevoSaldo)}.`;
              toastMsg = `✅ Venta + abono guardados · Saldo: ${fmtMoney(nuevoSaldo)}`;
            }
          } else {
            feedbackMsg = `✅ Venta de contado (${fmtMoney(monto)}) registrada.`;
          }
        } else if (tipo === 'VENTA A CREDITO') {
          const saldoTrasVenta = deudaPrevia + monto;
          if (abonoParcial > 0) {
            const appliedAbono = Math.min(abonoParcial, saldoTrasVenta);
            const sobrante = Math.max(0, abonoParcial - saldoTrasVenta);

            if (appliedAbono > 0) {
              db.movs.push({
                id: 'MOV-' + (movTs + 1),
                fecha,
                createdAt: movTs + 1,
                barberia: storedBarberia,
                barbero: storedBarbero,
                zona: resolvedZona,
                tipo: 'ABONO / PAGO',
                detalle: 'Entrega a cuenta',
                medio: medio === 'CUENTA CORRIENTE' ? 'EFECTIVO' : medio,
                monto: appliedAbono,
                items: [],
                obs: sobrante > 0 ? `Sobrante: ${fmtMoney(sobrante)}` : ''
              });
            }

            const nuevoSaldo = Math.max(0, saldoTrasVenta - appliedAbono);
            if (sobrante > 0) {
              feedbackMsg = `✅ Venta a crédito (${fmtMoney(monto)}) + abono registrados. Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}.`;
              toastMsg = `Deuda saldada en $0. Sobrante de ${fmtMoney(sobrante)}`;
            } else {
              feedbackMsg = `✅ Venta a crédito (${fmtMoney(monto)}) - abono (${fmtMoney(appliedAbono)}). Nuevo saldo pendiente: ${fmtMoney(nuevoSaldo)}.`;
              toastMsg = `✅ Crédito + abono guardados · Saldo: ${fmtMoney(nuevoSaldo)}`;
            }
          } else {
            feedbackMsg = `✅ Venta a crédito (${fmtMoney(monto)}) registrada. Nuevo saldo pendiente: ${fmtMoney(saldoTrasVenta)}.`;
          }
        }
      }
    }

    if (extraOpsSnapshot.length > 0) {
      rebuildMemoryIndexes(db);
      const { savedCount, totalSobrante } = saveMovExtraOperationsSequentially({
        extraOps: extraOpsSnapshot,
        baseTs: movTs,
        storedBarberia,
        storedBarbero,
        resolvedZona,
        isAnonContado
      });
      const totalSaved = 1 + savedCount;
      feedbackMsg = totalSobrante > 0
        ? `✅ ¡${totalSaved} operaciones guardadas para este cliente! Sobrante total: ${fmtMoney(totalSobrante)}.`
        : `✅ ¡${totalSaved} operaciones guardadas para este cliente!`;
      toastMsg = totalSobrante > 0
        ? `✅ ${totalSaved} ops · Sobrante ${fmtMoney(totalSobrante)}`
        : `✅ ${totalSaved} operaciones guardadas`;
    }

    resetMovementForm();
    showMovLastFeedback(feedbackMsg);
    await persistData();
    showToast(toastMsg);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = origText;
      updateMovSubmitBtnLabel();
    }
  }
}

function deleteMovement(id, onConfirmed = null) {
  const mov = (db.movs || []).find(m => m.id === id);
  if (!mov) return;
  const normTipo = normalizeOpType(mov.tipo);
  const willRevertStock = Boolean(mov.items && mov.items.length && normTipo !== 'ABONO / PAGO' && normTipo !== 'PAGO FACTURA');
  const extraParts = [];
  if (willRevertStock) extraParts.push('Se devolverá el stock descontado y se recalculará el saldo.');
  else extraParts.push('Se recalculará el saldo correspondiente al quitar este movimiento.');

  openTrashConfirmModal({
    typeLabel: `💸 Operación (${mov.tipo || 'Movimiento'})`,
    itemTitle: `${mov.barberia || 'Sin cliente'}${mov.barbero ? ' · ' + mov.barbero : ''} — ${fmtMoney(mov.monto)}`,
    itemSub: `${mov.fecha || ''} · ${mov.detalle || 'Sin detalle'}`,
    question: '¿Estás seguro de borrar este movimiento y ponerlo en la papelera?',
    extraWarning: extraParts.join(' '),
    onConfirm: async () => {
      moveMovementToTrash(id);
      if (typeof onConfirmed === 'function') onConfirmed();
      await persistData();
      showToast('🗑️ Movimiento movido a la papelera (24h)');
    }
  });
}

function setReportZoneFilter(zone) {
  movsDisplayLimit = LIST_PAGE_SIZE;
  const cleanZone = zone || 'TODAS';
  activeReportZone = (activeReportZone === cleanZone && cleanZone !== 'TODAS') ? 'TODAS' : cleanZone;
  const sel = document.getElementById('report-zone-filter');
  if (sel) sel.value = activeReportZone;
  renderMovements();
}

function toggleSearchClearBtn(inputId) {
  const inp = document.getElementById(inputId);
  const btn = document.getElementById('clear-x-' + inputId);
  if (!btn) return;
  const hasVal = Boolean(inp && inp.value && inp.value.length > 0);
  btn.classList.toggle('is-visible', hasVal);
}

function clearSearchInput(inputId, renderFn) {
  if (inputId === 'movs-history-search') movsDisplayLimit = LIST_PAGE_SIZE;
  if (inputId === 'inv-search') invDisplayLimit = LIST_PAGE_SIZE;
  const inp = document.getElementById(inputId);
  if (inp) {
    inp.value = '';
    inp.focus();
  }
  toggleSearchClearBtn(inputId);
  if (typeof renderFn === 'function') renderFn();
}

function syncMovementsQuickTypeChips(typeVal) {
  const cleanType = typeVal || 'TODOS';
  const selectEl = document.getElementById('movs-type-filter');
  if (selectEl && selectEl.value !== cleanType) selectEl.value = cleanType;
  document.querySelectorAll('#movs-quick-type-chips .chip').forEach(btn => {
    btn.classList.toggle('active', btn.dataset?.movType === cleanType);
  });
}

function setMovementsTypeFilter(typeVal) {
  movsDisplayLimit = LIST_PAGE_SIZE;
  syncMovementsQuickTypeChips(typeVal || 'TODOS');
  renderMovements({ historyOnly: true });
}

function resetMovementsFilters() {
  movsDisplayLimit = LIST_PAGE_SIZE;
  const searchEl = document.getElementById('movs-history-search');
  if (searchEl) searchEl.value = '';
  toggleSearchClearBtn('movs-history-search');
  syncMovementsQuickTypeChips('TODOS');
  const chkContado = document.getElementById('chk-sum-contado');
  const chkCredito = document.getElementById('chk-sum-credito');
  const chkPedido = document.getElementById('chk-sum-pedido');
  if (chkContado) chkContado.checked = true;
  if (chkCredito) chkCredito.checked = true;
  if (chkPedido) chkPedido.checked = true;
  const startEl = document.getElementById('report-start-date');
  if (startEl) startEl.value = '';
  const endEl = document.getElementById('report-end-date');
  if (endEl) endEl.value = '';
  activeReportPreset = 'ALL';
  activeReportZone = 'TODAS';
  activeReportClient = 'TODOS';
  const zoneSel = document.getElementById('report-zone-filter');
  if (zoneSel) zoneSel.value = 'TODAS';
  const cliSel = document.getElementById('report-client-filter');
  if (cliSel) cliSel.value = 'TODOS';
  const cliBtn = document.getElementById('btn-open-report-client-history');
  if (cliBtn) cliBtn.style.display = 'none';
  renderMovements();
}

function buildClientFilterKey(barberia, barbero) {
  const b1 = stripAccents(String(barberia || '')).trim().toUpperCase();
  const b2 = stripAccents(String(barbero || '')).trim().toUpperCase();
  return `${b1}||${b2}`;
}

function parseEntryClientNames(entry) {
  if (!entry || typeof entry !== 'object') return { barberia: '', barbero: '' };
  if (entry.barberia || entry.barbero) {
    return {
      barberia: String(entry.barberia || '').trim().toUpperCase(),
      barbero: String(entry.barbero || '').trim().toUpperCase()
    };
  }
  const parts = String(entry.cliente || '').split('|');
  return {
    barberia: String(parts[0] || '').trim().toUpperCase(),
    barbero: String(parts[1] || '').trim().toUpperCase()
  };
}

function doesRecordMatchClientKey(rec, filterKey) {
  if (!filterKey || filterKey === 'TODOS') return true;
  const { barberia, barbero } = parseEntryClientNames(rec);
  return buildClientFilterKey(barberia, barbero) === filterKey;
}

function doesRecordMatchClient(rec, client) {
  if (!client || !rec) return false;
  const targetKey = buildClientFilterKey(client.barberia, client.barbero);
  return doesRecordMatchClientKey(rec, targetKey);
}

function findClientRecordByFilterKey(filterKey) {
  if (!filterKey || filterKey === 'TODOS') return null;
  return (db.clients || []).find(c => buildClientFilterKey(c.barberia, c.barbero) === filterKey) || null;
}

function updateReportClientHistoryBtn() {
  const btn = document.getElementById('btn-open-report-client-history');
  if (!btn) return;
  const matched = findClientRecordByFilterKey(activeReportClient);
  btn.style.display = matched ? 'inline-flex' : 'none';
}

function populateReportClientDropdown() {
  const sel = document.getElementById('report-client-filter');
  if (!sel) return;
  const map = new Map();
  const addOption = (barberia, barbero) => {
    const b1 = String(barberia || '').trim().toUpperCase();
    const b2 = String(barbero || '').trim().toUpperCase();
    if (!b1 && !b2) return;
    const key = buildClientFilterKey(b1, b2);
    if (map.has(key)) return;
    const label = b2 ? `${b1 || 'SIN BARBERÍA'} · ${b2}` : b1;
    map.set(key, label);
  };
  (db.clients || []).forEach(c => addOption(c.barberia, c.barbero));
  (db.movs || []).forEach(m => addOption(m.barberia, m.barbero));
  (db.orders || []).forEach(o => {
    const names = parseEntryClientNames(o);
    addOption(names.barberia, names.barbero);
  });
  (db.trash || []).forEach(t => {
    if (t && (t.type === 'MOVEMENT' || t.type === 'ORDER') && t.data) {
      const names = parseEntryClientNames(t.data);
      addOption(names.barberia, names.barbero);
    }
  });

  if (activeReportClient !== 'TODOS' && !map.has(activeReportClient)) {
    activeReportClient = 'TODOS';
  }
  const sorted = Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  const signature = sorted.map(([k, l]) => `${k}::${l}`).join('\n');
  if (signature !== lastClientDropdownSignature) {
    lastClientDropdownSignature = signature;
    sel.innerHTML = `<option value="TODOS">Todos los clientes</option>` +
      sorted.map(([k, l]) => `<option value="${escapeAttr(k)}">${escapeAttr(l)}</option>`).join('');
  }
  sel.value = activeReportClient;
  updateReportClientHistoryBtn();
}

function setReportClientFilter(val) {
  movsDisplayLimit = LIST_PAGE_SIZE;
  activeReportClient = val || 'TODOS';
  updateReportClientHistoryBtn();
  renderMovements();
}

function openSelectedReportClientHistory() {
  const matched = findClientRecordByFilterKey(activeReportClient);
  if (!matched) {
    showToast('Este registro no tiene ficha de cliente guardada en Clientes');
    return;
  }
  openClientHistoryModal(matched.id);
}

function getCancelledEntriesFromTrash() {
  const out = [];
  (db.trash || []).forEach(entry => {
    if (!entry || (entry.type !== 'MOVEMENT' && entry.type !== 'ORDER')) return;
    const d = entry.data || {};
    const isOrder = entry.type === 'ORDER';
    const { barberia, barbero } = parseEntryClientNames(d);
    const zona = resolveOperationZona({ ...d, barberia, barbero });
    const fecha = String(d.fecha || '').trim() || (entry.deletedAt ? new Date(entry.deletedAt).toISOString().slice(0, 10) : todayISO());
    const origLabel = isOrder
      ? `Pedido (${d.estado || 'PENDIENTE'})`
      : getOpTypeLabel(normalizeOpType(d.tipo));
    const desc = isOrder
      ? ((Array.isArray(d.items) && d.items.length)
          ? d.items.map(i => `${i.qty}x ${i.producto}`).join(', ')
          : (d.detalleManual || d.notas || 'Pedido cancelado'))
      : (d.detalle || '');
    const monto = Math.max(0, Number(isOrder ? d.totalEstimado : d.monto) || 0);
    const tsMs = Number(entry.deletedAt) || parseCreatedAtMs(d.createdAt) || 0;
    const detalleFull = `${origLabel}${desc ? ' · ' + desc : ''}`;
    out.push({
      id: entry.trashId || ('TR-' + tsMs),
      fecha,
      createdAt: entry.deletedAt || d.createdAt || tsMs,
      createdAtMs: tsMs,
      deletedAt: entry.deletedAt || tsMs,
      barberia: barberia || 'VENTA RÁPIDA',
      barbero,
      zona,
      tipo: 'CANCELACION',
      origTipo: isOrder ? 'PEDIDO' : normalizeOpType(d.tipo),
      origLabel,
      detalle: detalleFull,
      monto,
      items: Array.isArray(d.items) ? d.items : [],
      isOrder,
      isCancelled: true,
      estadoLabel: 'CANCELADA / PAPELERA',
      _searchBlob: stripAccents(`${barberia} ${barbero} ${zona} ${origLabel} ${desc} ${fecha} ${formatDateDMY(fecha)} cancelada papelera`).toLowerCase()
    });
  });
  return out.sort((a, b) => {
    const cmp = (b.fecha || '').localeCompare(a.fecha || '');
    return cmp !== 0 ? cmp : (b.createdAtMs - a.createdAtMs);
  });
}

function populateReportZoneDropdown() {
  const sel = document.getElementById('report-zone-filter');
  if (!sel) return;
  const zonesSet = new Set();

  (db.clients || []).forEach(c => {
    const z = normalizeZoneName(c.zona || '');
    if (z) zonesSet.add(z);
  });
  (db.movs || []).forEach(m => {
    const z = resolveOperationZona(m);
    if (z) zonesSet.add(z);
  });
  (db.orders || []).forEach(o => {
    const z = resolveOperationZona(o);
    if (z) zonesSet.add(z);
  });

  if (activeReportZone !== 'TODAS' && !zonesSet.has(activeReportZone)) {
    zonesSet.add(activeReportZone);
  }
  const sortedZones = Array.from(zonesSet).sort((a, b) => a.localeCompare(b));
  const signature = sortedZones.join('\n');

  if (signature !== lastZoneDropdownSignature) {
    lastZoneDropdownSignature = signature;
    sel.innerHTML = `<option value="TODAS">Todas las zonas</option>` +
      sortedZones.map(z => `<option value="${escapeAttr(z)}">${escapeAttr(z)}</option>`).join('');
  }
  sel.value = activeReportZone;
}

function renderMovements(options = {}) {
  const historyOnly = Boolean(options && options.historyOnly);
  const startInput = document.getElementById('report-start-date');
  const endInput = document.getElementById('report-end-date');
  let startDate = (startInput && startInput.value) ? startInput.value.trim() : '';
  let endDate = (endInput && endInput.value) ? endInput.value.trim() : '';

  if (startDate && endDate && startDate > endDate) {
    const tmp = startDate;
    startDate = endDate;
    endDate = tmp;
  }

  const hasDateFilter = Boolean(startDate || endDate);
  const todayStr = todayISO();
  let detectedPreset = 'ALL';
  if (hasDateFilter) {
    if (startDate === todayStr && endDate === todayStr) detectedPreset = 'TODAY';
    else if (startDate === getPresetStartDateISO('WEEK') && endDate === todayStr) detectedPreset = 'WEEK';
    else if (startDate === getPresetStartDateISO('30D') && endDate === todayStr) detectedPreset = '30D';
    else if (startDate === getPresetStartDateISO('MONTH') && endDate === todayStr) detectedPreset = 'MONTH';
    else detectedPreset = 'CUSTOM';
  }
  activeReportPreset = detectedPreset;

  const isInDateRange = (fechaStr) => {
    if (!hasDateFilter) return true;
    const f = String(fechaStr || '').trim();
    if (!f) return false;
    if (startDate && f < startDate) return false;
    if (endDate && f > endDate) return false;
    return true;
  };

  let rangeHumanLabel = 'Todo el historial';
  if (hasDateFilter) {
    if (detectedPreset === 'TODAY') rangeHumanLabel = `Hoy (${formatDateDMY(startDate)})`;
    else if (detectedPreset === 'WEEK') rangeHumanLabel = 'Últimos 7 días';
    else if (detectedPreset === '30D') rangeHumanLabel = 'Últimos 30 días';
    else if (detectedPreset === 'MONTH') rangeHumanLabel = 'Este mes';
    else if (startDate && endDate && startDate === endDate) rangeHumanLabel = formatDateDMY(startDate);
    else if (startDate && endDate) rangeHumanLabel = `${formatDateDMY(startDate)} → ${formatDateDMY(endDate)}`;
    else if (startDate) rangeHumanLabel = `Desde ${formatDateDMY(startDate)}`;
    else rangeHumanLabel = `Hasta ${formatDateDMY(endDate)}`;
  }

  const typeFilter = document.getElementById('movs-type-filter')?.value || 'TODOS';
  syncMovementsQuickTypeChips(typeFilter);
  const incContado = document.getElementById('chk-sum-contado')?.checked ?? true;
  const incCredito = document.getElementById('chk-sum-credito')?.checked ?? true;
  const incPedido = document.getElementById('chk-sum-pedido')?.checked ?? true;

  if (!historyOnly) {
    document.querySelectorAll('#report-date-presets .chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset?.preset === activeReportPreset);
    });

    populateReportZoneDropdown();
    const selZoneEl = document.getElementById('report-zone-filter');
    activeReportZone = selZoneEl ? (selZoneEl.value || 'TODAS') : 'TODAS';
    populateReportClientDropdown();
    const selCliEl = document.getElementById('report-client-filter');
    if (selCliEl) activeReportClient = selCliEl.value || 'TODOS';
    updateReportClientHistoryBtn();

    let rangeContado = 0, rangeContadoCount = 0;
    let rangeCredito = 0, rangeCreditoCount = 0;
    let rangePedido = 0, rangePedidoCount = 0;
    let rangeCobrado = 0;
    const zoneSalesMap = {};

    (db.movs || []).forEach(m => {
      if (!isInDateRange(m.fecha)) return;
      if (activeReportClient !== 'TODOS' && !doesRecordMatchClientKey(m, activeReportClient)) return;
      const monto = Number(m.monto) || 0;
      const normTipo = normalizeOpType(m.tipo);
      const zona = resolveOperationZona(m);

      const includeInZoneChart = (normTipo === 'VENTA CONTADO' && incContado) || (normTipo === 'VENTA A CREDITO' && incCredito);
      if (includeInZoneChart && monto > 0) {
        if (!zoneSalesMap[zona]) zoneSalesMap[zona] = { total: 0, count: 0 };
        zoneSalesMap[zona].total += monto;
        zoneSalesMap[zona].count += 1;
      }

      if (activeReportZone !== 'TODAS' && zona !== activeReportZone) return;

      if (normTipo === 'VENTA CONTADO') { rangeContado += monto; rangeContadoCount++; }
      if (normTipo === 'VENTA A CREDITO') { rangeCredito += monto; rangeCreditoCount++; }
      if (normTipo === 'ABONO / PAGO') { rangeCobrado += monto; }
    });

    (db.orders || []).forEach(o => {
      if (!isInDateRange(o.fecha)) return;
      if (activeReportClient !== 'TODOS' && !doesRecordMatchClientKey(o, activeReportClient)) return;
      const monto = Number(o.totalEstimado) || 0;
      const zona = resolveOperationZona(o);

      if (incPedido && monto > 0) {
        if (!zoneSalesMap[zona]) zoneSalesMap[zona] = { total: 0, count: 0 };
        zoneSalesMap[zona].total += monto;
        zoneSalesMap[zona].count += 1;
      }

      if (activeReportZone !== 'TODAS' && zona !== activeReportZone) return;

      rangePedido += monto;
      rangePedidoCount++;
    });

    let totalSeleccionado = 0;
    let countSeleccionado = 0;
    const activeLabels = [];

    if (incContado) {
      totalSeleccionado += rangeContado;
      countSeleccionado += rangeContadoCount;
      activeLabels.push('Contado');
    }
    if (incCredito) {
      totalSeleccionado += rangeCredito;
      countSeleccionado += rangeCreditoCount;
      activeLabels.push('Crédito');
    }
    if (incPedido) {
      totalSeleccionado += rangePedido;
      countSeleccionado += rangePedidoCount;
      activeLabels.push('Pedidos');
    }

    if (document.getElementById('report-total-seleccionado')) {
      document.getElementById('report-total-seleccionado').textContent = fmtMoney(totalSeleccionado);
      const zoneTag = activeReportZone !== 'TODAS' ? ` · ${activeReportZone}` : '';
      document.getElementById('report-selected-tags').textContent = (activeLabels.length ? activeLabels.join(' + ') : 'Ninguno') + zoneTag;
      document.getElementById('report-total-count').innerHTML = `${countSeleccionado} ops · Cobrado: <b class="text-green">${fmtMoney(rangeCobrado)}</b>`;

      document.getElementById('report-contado-monto').textContent = fmtMoney(rangeContado);
      document.getElementById('report-contado-count').textContent = `${rangeContadoCount} ${rangeContadoCount === 1 ? 'venta' : 'ventas'}`;

      document.getElementById('report-credito-monto').textContent = fmtMoney(rangeCredito);
      document.getElementById('report-credito-count').textContent = `${rangeCreditoCount} ${rangeCreditoCount === 1 ? 'venta' : 'ventas'}`;

      document.getElementById('report-pedido-monto').textContent = fmtMoney(rangePedido);
      document.getElementById('report-pedido-count').textContent = `${rangePedidoCount} ${rangePedidoCount === 1 ? 'pedido' : 'pedidos'}`;

      const rangeLabelEl = document.getElementById('report-range-label');
      if (rangeLabelEl) rangeLabelEl.textContent = rangeHumanLabel;
    }

    const zoneListEl = document.getElementById('sales-by-zone-list');
    if (zoneListEl) {
      const zoneEntries = Object.entries(zoneSalesMap).sort((a, b) => b[1].total - a[1].total);
      const maxZone = Math.max(...zoneEntries.map(([, v]) => v.total), 1);
      zoneListEl.innerHTML = zoneEntries.length ? zoneEntries.map(([zona, stat]) => {
        const isActive = activeReportZone === zona;
        const pct = Math.max(4, Math.round((stat.total / maxZone) * 100));
        return `
          <div class="bar-row zone-bar-row ${isActive ? 'is-active' : ''}" onclick="setReportZoneFilter('${zona.replace(/'/g, "\\'")}')">
            <div class="bar-labels">
              <span><strong>${escapeAttr(zona)}</strong> <span class="muted">(${stat.count})</span></span>
              <span class="font-bold">${fmtMoney(stat.total)}</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          </div>
        `;
      }).join('') : '<p class="muted" style="font-size:12px;">Sin ventas registradas en este período.</p>';
    }
  } else {
    const selZoneEl = document.getElementById('report-zone-filter');
    if (selZoneEl && selZoneEl.value) activeReportZone = selZoneEl.value;
    const selCliEl = document.getElementById('report-client-filter');
    if (selCliEl && selCliEl.value) activeReportClient = selCliEl.value;
    updateReportClientHistoryBtn();
  }

  const cardContado = document.getElementById('card-chk-contado');
  const cardCredito = document.getElementById('card-chk-credito');
  const cardPedido = document.getElementById('card-chk-pedido');
  if (cardContado) {
    cardContado.classList.toggle('report-card-off', !incContado);
    cardContado.classList.toggle('is-kpi-highlighted', typeFilter === 'VENTAS' || typeFilter === 'VENTA CONTADO');
    cardContado.classList.toggle('is-kpi-dimmed', typeFilter !== 'TODOS' && typeFilter !== 'VENTAS' && typeFilter !== 'VENTA CONTADO');
  }
  if (cardCredito) {
    cardCredito.classList.toggle('report-card-off', !incCredito);
    cardCredito.classList.toggle('is-kpi-highlighted', typeFilter === 'VENTAS' || typeFilter === 'VENTA A CREDITO');
    cardCredito.classList.toggle('is-kpi-dimmed', typeFilter !== 'TODOS' && typeFilter !== 'VENTAS' && typeFilter !== 'VENTA A CREDITO');
  }
  if (cardPedido) {
    cardPedido.classList.toggle('report-card-off', !incPedido);
    cardPedido.classList.toggle('is-kpi-highlighted', typeFilter === 'PEDIDO');
    cardPedido.classList.toggle('is-kpi-dimmed', typeFilter !== 'TODOS' && typeFilter !== 'PEDIDO');
  }

  const activeChipEl = document.getElementById('report-active-filter-chip');
  if (activeChipEl) {
    const typeLabelMap = {
      TODOS: '',
      VENTAS: 'Solo Ventas',
      'VENTA CONTADO': 'Solo Contado',
      'VENTA A CREDITO': 'Solo Crédito',
      PEDIDO: 'Solo Pedidos',
      'ABONO / PAGO': 'Solo Abonos',
      'PAGO FACTURA': 'Solo Pagos a Facturas',
      CANCELACION: 'Solo Cancelaciones'
    };
    const chipParts = [
      rangeHumanLabel,
      activeReportZone === 'TODAS' ? 'Todas las zonas' : activeReportZone
    ];
    if (activeReportClient !== 'TODOS') {
      const selOpt = document.getElementById('report-client-filter')?.selectedOptions?.[0];
      chipParts.push(selOpt ? selOpt.textContent : activeReportClient.replace('||', ' · '));
    }
    if (typeLabelMap[typeFilter]) chipParts.push(typeLabelMap[typeFilter]);
    activeChipEl.textContent = chipParts.join(' · ');
  }

  const tbody = document.getElementById('all-movs-body');
  if (!tbody) return;

  const qRaw = (document.getElementById('movs-history-search')?.value || '').trim();
  const q = stripAccents(qRaw).toLowerCase();
  toggleSearchClearBtn('movs-history-search');

  const sourceList = typeFilter === 'CANCELACION' ? getCancelledEntriesFromTrash() : getUnifiedOperationsList();
  const unifiedList = sourceList.filter(item => {
    const itemFecha = item.fecha || '';
    if (hasDateFilter && !isInDateRange(itemFecha)) return false;
    if (activeReportZone !== 'TODAS' && item.zona !== activeReportZone) return false;
    if (activeReportClient !== 'TODOS' && !doesRecordMatchClientKey(item, activeReportClient)) return false;

    if (typeFilter !== 'CANCELACION') {
      const normTipo = normalizeOpType(item.tipo);
      if (typeFilter === 'VENTAS' && normTipo !== 'VENTA A CREDITO' && normTipo !== 'VENTA CONTADO') return false;
      if (typeFilter === 'VENTA CONTADO' && normTipo !== 'VENTA CONTADO') return false;
      if (typeFilter === 'VENTA A CREDITO' && normTipo !== 'VENTA A CREDITO') return false;
      if (typeFilter === 'PEDIDO' && !item.isOrder) return false;
      if (typeFilter === 'ABONO / PAGO' && normTipo !== 'ABONO / PAGO') return false;
      if (typeFilter === 'PAGO FACTURA' && normTipo !== 'PAGO FACTURA') return false;
    }

    if (q) {
      const hay = item._searchBlob || stripAccents(`${item.barberia} ${item.barbero} ${item.zona || ''} ${item.detalle} ${getOpTypeLabel(item.tipo)} ${itemFecha} ${formatDateDMY(itemFecha)}`).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const historyCountEl = document.getElementById('movs-history-count');
  if (historyCountEl) {
    const opsCountLabel = typeFilter === 'CANCELACION'
      ? `${unifiedList.length} ${unifiedList.length === 1 ? 'cancelación' : 'cancelaciones'}`
      : `${unifiedList.length} ${unifiedList.length === 1 ? 'operación' : 'operaciones'}`;
    historyCountEl.textContent = hasDateFilter ? `${opsCountLabel} · ${rangeHumanLabel}` : opsCountLabel;
  }

  const pageItems = unifiedList.slice(0, movsDisplayLimit);

  tbody.innerHTML = pageItems.length ? pageItems.map(m => {
    if (m.isCancelled) {
      return `
        <tr class="row-cancelled">
          <td class="op-date-cell">${formatOpDateTimeHtml(m.fecha, m.deletedAt, 0)}</td>
          <td>
            <div class="font-bold">${escapeAttr(m.barberia)}${m.barbero ? ' · ' + escapeAttr(m.barbero) : ''}</div>
            <div class="muted" style="font-size:11.5px;">${m.zona && m.zona !== 'MOSTRADOR / SIN ZONA' && m.zona !== 'SIN ZONA' ? escapeAttr(m.zona) + ' · ' : ''}${escapeAttr(m.detalle || '')}</div>
          </td>
          <td><span class="kpi-badge badge-red">🗑️ ${escapeAttr(m.estadoLabel || 'CANCELADA / PAPELERA')}</span></td>
          <td class="text-right font-bold muted">
            <div>${fmtMoney(m.monto)}</div>
          </td>
          <td class="text-right" style="white-space:nowrap;">
            <span class="muted" style="font-size:11.5px;">En papelera</span>
          </td>
        </tr>
      `;
    }

    const normTipo = normalizeOpType(m.tipo);
    let badgeClass = 'badge-blue';
    if (normTipo === 'ABONO / PAGO') badgeClass = 'badge-green';
    else if (normTipo === 'VENTA A CREDITO') badgeClass = 'badge-amber';
    else if (normTipo === 'PAGO FACTURA') badgeClass = 'badge-purple';
    else if (m.isOrder) badgeClass = m.orderEstado === 'ENTREGADO' ? 'badge-green' : 'badge-purple';

    const delAction = m.isOrder ? `deleteOrder('${m.id}')` : `deleteMovement('${m.id}')`;
    const badgeText = m.isOrder ? '📦 ' + m.tipo : (normTipo === 'PAGO FACTURA' ? '🧾 PAGO A FACTURA' : getOpTypeLabel(m.tipo));
    const itemThumbsHtml = (Array.isArray(m.items) && m.items.length)
      ? m.items.slice(0, 4).map(it => {
          const itCode = String(it.codigo || '').trim().toUpperCase();
          const prod = (invByCode.size > 0 ? invByCode.get(itCode) : null)
            || (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === itCode);
          const thumbSrc = prod ? getInvThumbSrc(prod) : '';
          if (!thumbSrc) return '';
          const escCode = String(prod.codigo || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          return `<button type="button" class="mov-history-thumb-btn" onclick="openProductLightbox('${escCode}')" title="${escapeAttr(it.qty + 'x ' + (prod.producto || it.producto || ''))}"><img src="${thumbSrc}" alt="${escapeAttr(prod.producto || '')}" /></button>`;
        }).filter(Boolean).join('')
      : '';

    const profitHtml = renderHistoryProfitBadgeHtml(m);

    return `
      <tr>
        <td class="op-date-cell">${formatOpDateTimeHtml(m.fecha, m.createdAt, m.updatedAt)}</td>
        <td>
          <div class="font-bold">${escapeAttr(m.barberia)}${m.barbero ? ' · ' + escapeAttr(m.barbero) : ''}</div>
          <div class="muted" style="font-size:11.5px;">${m.zona && m.zona !== 'MOSTRADOR / SIN ZONA' && m.zona !== 'SIN ZONA' ? escapeAttr(m.zona) + ' · ' : ''}${escapeAttr(m.detalle || '')}</div>
          ${itemThumbsHtml ? `<div class="mov-history-items-thumbs">${itemThumbsHtml}</div>` : ''}
        </td>
        <td><span class="kpi-badge ${badgeClass}">${badgeText}</span></td>
        <td class="text-right font-bold">
          <div>${fmtMoney(m.monto)}</div>
          ${profitHtml}
        </td>
        <td class="text-right" style="white-space:nowrap;">
          <div class="action-icon-group">
            <button type="button" class="btn-sm btn-edit-op" onclick="openEditOperationModal('${m.id}', ${m.isOrder})" title="Editar operación">✏️ Editar</button>
            <button type="button" class="btn-icon btn-icon-del" onclick="${delAction}" title="Eliminar">🗑</button>
          </div>
        </td>
      </tr>
    `;
  }).join('') : `<tr><td colspan="5" class="text-center muted" style="padding:24px;">No hay operaciones registradas con este filtro.</td></tr>`;

  const movsLoadWrap = document.getElementById('movs-load-more-wrap');
  if (movsLoadWrap) {
    const remaining = Math.max(0, unifiedList.length - pageItems.length);
    if (remaining > 0) {
      movsLoadWrap.style.display = 'flex';
      movsLoadWrap.innerHTML = `<button type="button" class="btn-ghost btn-load-more" onclick="loadMoreMovements()">Ver más (${pageItems.length} de ${unifiedList.length} · quedan ${remaining})</button>`;
    } else {
      movsLoadWrap.style.display = 'none';
      movsLoadWrap.innerHTML = '';
    }
  }
}

/* --- BANDEJA DE PEDIDOS SIMPLIFICADOS (CON CLASIFICACIÓN POR MARCA/PROVEEDOR, ZONA, BARBERÍA Y BARBERO) --- */
function detectOrderBrandFromText(text) {
  const clean = stripAccents(String(text || '')).toUpperCase();
  if (/\bVGR\b/.test(clean) || /\bV-\d{2,4}\b/.test(clean)) return 'VGR';
  if (/\bWMARK\b|\bW-MARK\b|\bNG-\d{2,4}\b/.test(clean)) return 'WMARK';
  if (/\bMOSKU\b/.test(clean)) return 'MOSKU';
  return 'OTRA';
}

function normalizeOrderBrand(rawBrand, orderObj = null) {
  const clean = stripAccents(String(rawBrand || '')).trim().toUpperCase();
  if (clean === 'WMARK' || clean === 'W-MARK') return 'WMARK';
  if (clean === 'VGR') return 'VGR';
  if (clean === 'MOSKU') return 'MOSKU';
  if (clean === 'OTRA' || clean === 'OTRO') return 'OTRA';
  if (orderObj) {
    const itemsText = Array.isArray(orderObj.items) ? orderObj.items.map(i => `${i.producto || ''} ${i.codigo || ''}`).join(' ') : '';
    const fullText = `${itemsText} ${orderObj.detalleManual || ''} ${orderObj.notas || ''}`;
    return detectOrderBrandFromText(fullText);
  }
  return 'OTRA';
}

function getOrderBrandMeta(brandKey) {
  const key = normalizeOrderBrand(brandKey);
  return INVOICE_BRANDS[key] || INVOICE_BRANDS.OTRA;
}

function resolveOrderMetadata(o) {
  const rawCli = (o?.cliente || '').trim();
  const matched = findClientByComposite(rawCli);

  let zona = resolveOperationZona(o);
  if ((!zona || zona === 'SIN ZONA' || zona === 'MOSTRADOR / SIN ZONA') && matched && matched.zona && matched.zona.trim()) {
    zona = normalizeZoneName(matched.zona);
  }
  if (!zona || zona === 'MOSTRADOR / SIN ZONA') {
    zona = 'SIN ZONA';
  }

  let barberia = '';
  let barbero = '';
  if (rawCli.includes('|')) {
    const parts = rawCli.split('|');
    barberia = (parts[0] || '').trim().toUpperCase();
    barbero = parts.slice(1).join('|').trim().toUpperCase();
  } else if (rawCli && !isAnonymousClientName(rawCli)) {
    if (matched) {
      barberia = (matched.barberia || '').trim().toUpperCase() || rawCli.toUpperCase();
      barbero = (matched.barbero || '').trim().toUpperCase();
    } else {
      barberia = rawCli.toUpperCase();
    }
  }

  if (!barberia && matched && matched.barberia) {
    barberia = matched.barberia.trim().toUpperCase();
  }
  if (!barbero && matched && matched.barbero) {
    barbero = matched.barbero.trim().toUpperCase();
  }

  const marcaKey = normalizeOrderBrand(o?.marca || '', o);
  const marcaMeta = getOrderBrandMeta(marcaKey);

  return {
    zona: zona || 'SIN ZONA',
    barberia: barberia || 'SIN BARBERÍA',
    barbero: barbero || 'SIN BARBERO',
    marca: marcaKey,
    marcaLabel: marcaMeta.label,
    matched
  };
}

function sortOrderTaxonomyValues(valuesSet, fallbackLast) {
  return Array.from(valuesSet).sort((a, b) => {
    if (a === fallbackLast && b !== fallbackLast) return 1;
    if (b === fallbackLast && a !== fallbackLast) return -1;
    return a.localeCompare(b);
  });
}

function populateOrderFilterSelects() {
  const zonaSel = document.getElementById('order-filter-zona');
  const barberiaSel = document.getElementById('order-filter-barberia');
  const barberoSel = document.getElementById('order-filter-barbero');
  if (!zonaSel || !barberiaSel || !barberoSel) return;

  const prevZona = zonaSel.value || 'TODAS';
  const prevBarberia = barberiaSel.value || 'TODAS';
  const prevBarbero = barberoSel.value || 'TODOS';

  const zonesSet = new Set();
  const barberiasSet = new Set();
  const barberosSet = new Set();

  (db.clients || []).forEach(c => {
    const z = normalizeZoneName(c.zona || '');
    if (z) zonesSet.add(z);
    const b1 = (c.barberia || '').trim().toUpperCase();
    if (b1) barberiasSet.add(b1);
    const b2 = (c.barbero || '').trim().toUpperCase();
    if (b2) barberosSet.add(b2);
  });

  (db.orders || []).forEach(o => {
    const meta = resolveOrderMetadata(o);
    if (meta.zona) zonesSet.add(meta.zona);
    if (meta.barberia) barberiasSet.add(meta.barberia);
    if (meta.barbero) barberosSet.add(meta.barbero);
  });

  const sortedZones = sortOrderTaxonomyValues(zonesSet, 'SIN ZONA');
  const sortedBarberias = sortOrderTaxonomyValues(barberiasSet, 'SIN BARBERÍA');
  const sortedBarberos = sortOrderTaxonomyValues(barberosSet, 'SIN BARBERO');

  zonaSel.innerHTML = `<option value="TODAS">Zona: Todas</option>` +
    sortedZones.map(z => `<option value="${escapeAttr(z)}">${escapeAttr(z)}</option>`).join('');

  barberiaSel.innerHTML = `<option value="TODAS">Barbería: Todas</option>` +
    sortedBarberias.map(b => `<option value="${escapeAttr(b)}">${escapeAttr(b)}</option>`).join('');

  barberoSel.innerHTML = `<option value="TODOS">Barbero: Todos</option>` +
    sortedBarberos.map(b => `<option value="${escapeAttr(b)}">${escapeAttr(b)}</option>`).join('');

  zonaSel.value = Array.from(zonaSel.options).some(opt => opt.value === prevZona) ? prevZona : 'TODAS';
  barberiaSel.value = Array.from(barberiaSel.options).some(opt => opt.value === prevBarberia) ? prevBarberia : 'TODAS';
  barberoSel.value = Array.from(barberoSel.options).some(opt => opt.value === prevBarbero) ? prevBarbero : 'TODOS';
}

function setOrderFilter(status, btn) {
  activeOrderFilter = status;
  document.querySelectorAll('#order-status-filters .chip').forEach(c => c.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderOrders();
}

function setOrderViewMode(mode, btn) {
  activeOrderViewMode = mode === 'GROUPED' ? 'GROUPED' : 'TABLE';
  document.querySelectorAll('#order-view-mode-filters .chip').forEach(c => {
    const isMatch = c.dataset?.view === activeOrderViewMode || (c.getAttribute('onclick') || '').includes(`'${activeOrderViewMode}'`);
    c.classList.toggle('active', Boolean(btn ? c === btn : isMatch));
  });
  renderOrders();
}

function setOrderGroupBy(groupBy) {
  const valid = ['ZONA', 'MARCA', 'BARBERIA', 'BARBERO'].includes(groupBy) ? groupBy : 'ZONA';
  activeOrderGroupBy = valid;
  if (activeOrderViewMode !== 'GROUPED') {
    setOrderViewMode('GROUPED');
    return;
  }
  renderOrders();
}

function toggleOrderGroupCollapse(storageKey, isOpen) {
  if (isOpen) collapsedOrderGroups.delete(storageKey);
  else collapsedOrderGroups.add(storageKey);
}

function resetOrderFilters() {
  const searchEl = document.getElementById('order-search');
  if (searchEl) searchEl.value = '';
  if (document.getElementById('order-filter-marca')) document.getElementById('order-filter-marca').value = 'TODAS';
  if (document.getElementById('order-filter-zona')) document.getElementById('order-filter-zona').value = 'TODAS';
  if (document.getElementById('order-filter-barberia')) document.getElementById('order-filter-barberia').value = 'TODAS';
  if (document.getElementById('order-filter-barbero')) document.getElementById('order-filter-barbero').value = 'TODOS';

  activeOrderFilter = 'TODOS';
  const chips = document.querySelectorAll('#order-status-filters .chip');
  chips.forEach(c => {
    const isAll = (c.getAttribute('onclick') || '').includes("'TODOS'");
    c.classList.toggle('active', isAll);
  });
  renderOrders();
}

function getOrderStatusBadgeHtml(est) {
  if (est === 'PREPARADO') return '<span class="kpi-badge badge-purple">📦 Comprado / Preparado</span>';
  if (est === 'ENTREGADO') return '<span class="kpi-badge badge-green">✓ Entregado</span>';
  return '<span class="kpi-badge badge-amber">⏳ Pendiente</span>';
}

function getOrderActionButtonsHtml(o) {
  const est = o.estado || 'PENDIENTE';
  let actionBtns = '';
  if (est === 'PENDIENTE') {
    actionBtns = `
      <button class="btn-sm btn-prep" onclick="setOrderStatus('${o.id}', 'PREPARADO')" title="Marcar Comprado / Preparado">✓ Comprado</button>
      <button class="btn-sm btn-deliver" onclick="setOrderStatus('${o.id}', 'ENTREGADO')" title="Marcar Entregado y descontar stock">🚚 Entregar</button>
    `;
  } else if (est === 'PREPARADO') {
    actionBtns = `
      <button class="btn-sm btn-deliver" onclick="setOrderStatus('${o.id}', 'ENTREGADO')" title="Marcar Entregado y descontar stock">🚚 Entregar</button>
    `;
  }
  return `
    <div class="action-icon-group">
      ${actionBtns}
      <button class="btn-icon" onclick="openEditOperationModal('${o.id}', true)" title="Editar pedido">✏️</button>
      <button class="btn-icon btn-icon-del" onclick="deleteOrder('${o.id}')" title="Eliminar">🗑</button>
    </div>
  `;
}

function renderOrders() {
  populateOrderFilterSelects();

  const q = (document.getElementById('order-search')?.value || '').trim().toLowerCase();
  toggleSearchClearBtn('order-search');
  const marcaFilter = document.getElementById('order-filter-marca')?.value || 'TODAS';
  const zonaFilter = document.getElementById('order-filter-zona')?.value || 'TODAS';
  const barberiaFilter = document.getElementById('order-filter-barberia')?.value || 'TODAS';
  const barberoFilter = document.getElementById('order-filter-barbero')?.value || 'TODOS';

  const enrichedOrders = (db.orders || []).map(o => {
    const meta = resolveOrderMetadata(o);
    return { order: o, meta };
  });

  const filtered = enrichedOrders.filter(({ order: o, meta }) => {
    const est = o.estado || 'PENDIENTE';
    if (activeOrderFilter !== 'TODOS' && est !== activeOrderFilter) return false;
    if (marcaFilter !== 'TODAS' && meta.marca !== marcaFilter) return false;
    if (zonaFilter !== 'TODAS' && meta.zona !== zonaFilter) return false;
    if (barberiaFilter !== 'TODAS' && meta.barberia !== barberiaFilter) return false;
    if (barberoFilter !== 'TODOS' && meta.barbero !== barberoFilter) return false;

    if (q) {
      const itemsStr = (o.items || []).map(i => i.producto).join(' ').toLowerCase();
      const hay = `${o.cliente || ''} ${meta.marcaLabel} ${meta.marca} ${meta.zona} ${meta.barberia} ${meta.barbero} ${o.ruta || ''} ${o.fecha || ''} ${formatDateDMY(o.fecha || '')} ${itemsStr} ${o.detalleManual || ''} ${o.notas || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  let countTotal = 0;
  let countPendientes = 0;
  let countPreparados = 0;
  let countEntregados = 0;
  let totalMontoEstimado = 0;

  filtered.forEach(({ order: o }) => {
    const est = o.estado || 'PENDIENTE';
    countTotal++;
    if (est === 'PENDIENTE') countPendientes++;
    else if (est === 'PREPARADO') countPreparados++;
    else if (est === 'ENTREGADO') countEntregados++;
    totalMontoEstimado += Number(o.totalEstimado) || 0;
  });

  const metricTotalEl = document.getElementById('order-metric-total');
  const metricPendEl = document.getElementById('order-metric-pendientes');
  const metricPrepEl = document.getElementById('order-metric-preparados');
  const metricDelivEl = document.getElementById('order-metric-entregados');
  if (metricTotalEl) metricTotalEl.textContent = String(countTotal);
  if (metricPendEl) metricPendEl.textContent = `${countPendientes} ${countPendientes === 1 ? 'pendiente' : 'pendientes'}`;
  if (metricPrepEl) metricPrepEl.textContent = String(countPreparados);
  if (metricDelivEl) metricDelivEl.textContent = String(countEntregados);

  const summaryEl = document.getElementById('orders-filter-summary');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <span>Mostrando <strong>${filtered.length}</strong> de <strong>${(db.orders || []).length}</strong> pedidos</span>
      <span>Monto estimado: <strong class="text-amber">${fmtMoney(totalMontoEstimado)}</strong></span>
    `;
  }

  const groupWrapEl = document.getElementById('order-group-by-wrap');
  const groupSelectEl = document.getElementById('order-group-by');
  if (groupSelectEl) groupSelectEl.value = activeOrderGroupBy;
  if (groupWrapEl) groupWrapEl.style.display = activeOrderViewMode === 'GROUPED' ? 'inline-flex' : 'none';

  const tableWrap = document.getElementById('orders-table-wrap');
  const groupedContainer = document.getElementById('orders-grouped-container');
  const tbody = document.getElementById('orders-body');

  if (tableWrap) tableWrap.style.display = activeOrderViewMode === 'TABLE' ? 'block' : 'none';
  if (groupedContainer) groupedContainer.style.display = activeOrderViewMode === 'GROUPED' ? 'flex' : 'none';

  if (tbody) {
    tbody.innerHTML = filtered.length ? filtered.map(({ order: o, meta }) => {
      const desc = (o.items && o.items.length)
        ? o.items.map(i => `${i.qty}x ${i.producto}`).join(', ')
        : (o.detalleManual || o.notas || 'Pedido sin detalle');
      const est = o.estado || 'PENDIENTE';
      const total = Number(o.totalEstimado) || 0;
      const sena = Number(o.sena) || 0;
      const marcaBadge = `<span class="order-brand-badge brand-chip-${meta.marca.toLowerCase()}">${escapeAttr(meta.marcaLabel)}</span>`;
      const zonaTag = `<span class="order-zone-tag ${meta.zona === 'SIN ZONA' ? 'is-empty' : ''}">${meta.zona === 'SIN ZONA' ? 'Sin zona' : '📍 ' + escapeAttr(meta.zona)}</span>`;
      const senaStr = sena > 0 ? `<div class="muted" style="font-size:11px;">Seña: ${fmtMoney(sena)} · Resta: ${fmtMoney(Math.max(0, total - sena))}</div>` : '';

      return `
        <tr>
          <td><div class="font-bold">${escapeAttr(formatDateDMY(o.fecha))}</div><div class="muted" style="font-size:11px;">${escapeAttr(o.ruta || 'A DEFINIR')}</div></td>
          <td>${marcaBadge}</td>
          <td>${zonaTag}</td>
          <td>
            <div class="font-bold">${escapeAttr(meta.barberia)}</div>
            <div class="muted" style="font-size:11.5px;">✂️ ${escapeAttr(meta.barbero)}</div>
            ${o.notas ? `<div class="muted" style="font-size:11px;">${escapeAttr(o.notas)}</div>` : ''}
          </td>
          <td><div>${escapeAttr(desc)}</div></td>
          <td class="text-right">
            <div class="font-bold">${fmtMoney(total)}</div>
            ${senaStr}
          </td>
          <td>${getOrderStatusBadgeHtml(est)}</td>
          <td class="text-right" style="white-space:nowrap;">${getOrderActionButtonsHtml(o)}</td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="8" class="text-center muted" style="padding:24px;">No hay pedidos con los filtros seleccionados.</td></tr>`;
  }

  if (groupedContainer) {
    if (!filtered.length) {
      groupedContainer.innerHTML = `<div class="muted text-center" style="padding:24px;">No hay pedidos con los filtros seleccionados.</div>`;
    } else {
      const groupsMap = new Map();
      const groupField = activeOrderGroupBy === 'MARCA'
        ? 'marcaLabel'
        : (activeOrderGroupBy === 'BARBERIA' ? 'barberia' : (activeOrderGroupBy === 'BARBERO' ? 'barbero' : 'zona'));
      const groupIcon = activeOrderGroupBy === 'MARCA'
        ? '🏷️'
        : (activeOrderGroupBy === 'BARBERIA' ? '💈' : (activeOrderGroupBy === 'BARBERO' ? '✂️' : '📍'));
      const fallbackLast = activeOrderGroupBy === 'MARCA'
        ? 'Otra'
        : (activeOrderGroupBy === 'BARBERIA' ? 'SIN BARBERÍA' : (activeOrderGroupBy === 'BARBERO' ? 'SIN BARBERO' : 'SIN ZONA'));

      filtered.forEach(entry => {
        const key = entry.meta[groupField] || fallbackLast;
        if (!groupsMap.has(key)) {
          groupsMap.set(key, { key, entries: [], total: 0, pendientes: 0, preparados: 0, entregados: 0, monto: 0 });
        }
        const g = groupsMap.get(key);
        g.entries.push(entry);
        g.total++;
        const est = entry.order.estado || 'PENDIENTE';
        if (est === 'PENDIENTE') g.pendientes++;
        else if (est === 'PREPARADO') g.preparados++;
        else if (est === 'ENTREGADO') g.entregados++;
        g.monto += Number(entry.order.totalEstimado) || 0;
      });

      const sortedKeys = sortOrderTaxonomyValues(new Set(groupsMap.keys()), fallbackLast);
      groupedContainer.innerHTML = sortedKeys.map(key => {
        const g = groupsMap.get(key);
        const storageKey = `${activeOrderGroupBy}:${key}`;
        const isOpenAttr = collapsedOrderGroups.has(storageKey) ? '' : ' open';
        const safeStorageKey = storageKey.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

        const itemsHtml = g.entries.map(({ order: o, meta }) => {
          const desc = (o.items && o.items.length)
            ? o.items.map(i => `${i.qty}x ${i.producto}`).join(', ')
            : (o.detalleManual || o.notas || 'Pedido sin detalle');
          const est = o.estado || 'PENDIENTE';
          const total = Number(o.totalEstimado) || 0;
          const sena = Number(o.sena) || 0;
          const senaStr = sena > 0 ? `<span class="muted" style="font-size:11px;">(Seña: ${fmtMoney(sena)} · Resta: ${fmtMoney(Math.max(0, total - sena))})</span>` : '';
          const marcaBadge = `<span class="order-brand-badge brand-chip-${meta.marca.toLowerCase()}">${escapeAttr(meta.marcaLabel)}</span>`;

          return `
            <div class="order-group-item">
              <div class="order-group-item-main">
                <div class="order-group-item-top">
                  ${marcaBadge}
                  <strong>${escapeAttr(meta.barberia)}</strong>
                  <span class="muted">· ✂️ ${escapeAttr(meta.barbero)}</span>
                  <span class="order-zone-tag ${meta.zona === 'SIN ZONA' ? 'is-empty' : ''}">${meta.zona === 'SIN ZONA' ? 'Sin zona' : '📍 ' + escapeAttr(meta.zona)}</span>
                  ${getOrderStatusBadgeHtml(est)}
                </div>
                <div style="font-size:13px;">${escapeAttr(desc)}</div>
                <div class="muted" style="font-size:11.5px;">
                  ${escapeAttr(formatDateDMY(o.fecha))} · ${escapeAttr(o.ruta || 'A DEFINIR')}${o.notas ? ' · Nota: ' + escapeAttr(o.notas) : ''}
                </div>
              </div>
              <div class="order-group-item-right">
                <div class="text-right">
                  <div class="font-bold">${fmtMoney(total)}</div>
                  ${senaStr}
                </div>
                ${getOrderActionButtonsHtml(o)}
              </div>
            </div>
          `;
        }).join('');

        return `
          <details class="order-group-card"${isOpenAttr} ontoggle="toggleOrderGroupCollapse('${safeStorageKey}', this.open)">
            <summary class="order-group-summary">
              <div class="order-group-title-wrap">
                <span class="order-group-chevron">▶</span>
                <span>${groupIcon} ${escapeAttr(key)}</span>
              </div>
              <div class="order-group-badges">
                <span class="order-group-stat">Pedidos: <strong>${g.total}</strong>${g.pendientes ? ` (${g.pendientes} pend.)` : ''}</span>
                <span class="order-group-stat stat-prep">Comprados: <strong>${g.preparados}</strong></span>
                <span class="order-group-stat stat-deliv">Entregados: <strong>${g.entregados}</strong></span>
                <span class="order-group-stat stat-amount">${fmtMoney(g.monto)}</span>
              </div>
            </summary>
            <div class="order-group-items">
              ${itemsHtml}
            </div>
          </details>
        `;
      }).join('');
    }
  }
}

function resetQuickOrderForm() {
  const form = document.getElementById('quick-order-form');
  if (form) form.reset();
  if (document.getElementById('quick-order-cli')) document.getElementById('quick-order-cli').value = '';
  if (document.getElementById('quick-order-marca')) document.getElementById('quick-order-marca').value = 'AUTO';
  if (document.getElementById('quick-order-detail')) document.getElementById('quick-order-detail').value = '';
  if (document.getElementById('quick-order-total')) document.getElementById('quick-order-total').value = 0;
  if (document.getElementById('quick-order-nota')) document.getElementById('quick-order-nota').value = '';
  hideSuggestionBox('quick-order-client-suggestions');
}

async function saveQuickOrder(e) {
  e.preventDefault();
  const rawCli = document.getElementById('quick-order-cli').value.trim();
  const rawMarca = document.getElementById('quick-order-marca')?.value || 'AUTO';
  const detail = document.getElementById('quick-order-detail').value.trim();
  const total = Math.max(0, Number(document.getElementById('quick-order-total').value) || 0);
  const nota = document.getElementById('quick-order-nota').value.trim();
  const matched = findClientByComposite(rawCli);
  const matchedItems = matchInventoryItemsFromLine(detail);
  const detalleManual = matchedItems.length ? '' : detail;
  const resolvedMarca = normalizeOrderBrand(rawMarca, { items: matchedItems, detalleManual: detail, notas: nota });

  const qOrdTs = Date.now();
  db.orders.unshift(attachProfitFieldsToRecord({
    id: 'ORD-' + qOrdTs,
    fecha: todayISO(),
    createdAt: qOrdTs,
    cliente: rawCli.toUpperCase(),
    zona: matched ? normalizeZoneName(matched.zona || '') : '',
    ruta: matched ? (matched.ruta || 'A DEFINIR') : 'A DEFINIR',
    marca: resolvedMarca,
    items: matchedItems,
    detalleManual,
    totalEstimado: total,
    sena: 0,
    estado: 'PENDIENTE',
    stockDeducted: false,
    notas: nota
  }, matchedItems, total, 'PEDIDO'));

  resetQuickOrderForm();
  await persistData();
  showToast(`📦 Pedido guardado (${getOrderBrandMeta(resolvedMarca).label})`);
}

async function setOrderStatus(orderId, targetStatus) {
  const ord = (db.orders || []).find(o => o.id === orderId);
  if (!ord) return;

  const prevStatus = ord.estado || 'PENDIENTE';
  const alreadyDeducted = Boolean(ord.stockDeducted || prevStatus === 'ENTREGADO');

  if (targetStatus === 'ENTREGADO' && !alreadyDeducted) {
    if (ord.items && ord.items.length) {
      ord.items.forEach(item => {
        applyInventoryStockDelta(item.codigo, -Number(item.qty));
      });
    }
    ord.stockDeducted = true;
  } else if (targetStatus !== 'ENTREGADO' && alreadyDeducted) {
    if (ord.items && ord.items.length) {
      ord.items.forEach(item => {
        applyInventoryStockDelta(item.codigo, Number(item.qty));
      });
    }
    ord.stockDeducted = false;
  }

  ord.estado = targetStatus;
  await persistData();

  if (targetStatus === 'PREPARADO') showToast('📦 Pedido marcado como Comprado / Preparado');
  else if (targetStatus === 'ENTREGADO') showToast('✅ Pedido entregado y stock actualizado');
  else showToast('Estado de pedido actualizado');
}

function deleteOrder(id, onConfirmed = null) {
  const ord = (db.orders || []).find(o => o.id === id);
  if (!ord) return;
  const willRevertStock = Boolean((ord.stockDeducted || ord.estado === 'ENTREGADO') && ord.items && ord.items.length);
  openTrashConfirmModal({
    typeLabel: '📋 Pedido',
    itemTitle: `${String(ord.cliente || 'Cliente').replace('|', ' · ')} — ${fmtMoney(ord.total)}`,
    itemSub: `${ord.fecha || ''} · Estado: ${ord.estado || 'PENDIENTE'}`,
    question: '¿Estás seguro de borrar este pedido y ponerlo en la papelera?',
    extraWarning: willRevertStock ? 'Como ya estaba entregado, se devolverá el stock al moverlo a la papelera.' : '',
    onConfirm: async () => {
      moveOrderToTrash(id);
      if (typeof onConfirmed === 'function') onConfirmed();
      await persistData();
      showToast('🗑️ Pedido movido a la papelera (24h)');
    }
  });
}

/* --- CLIENTES (FILTRADO AVANZADO, CREAR, EDITAR, DEUDA BASE Y ELIMINAR) --- */
function populateClientFilterSelects() {
  const zonaSel = document.getElementById('cli-filter-zona');
  const barberoSel = document.getElementById('cli-filter-barbero');
  if (!zonaSel || !barberoSel) return;

  const prevZona = zonaSel.value || 'TODAS';
  const prevBarbero = barberoSel.value || 'TODOS';

  const zonesSet = new Set();
  const barberosSet = new Set();
  let hasEmptyZona = false;

  (db.clients || []).forEach(c => {
    const z = normalizeZoneName(c.zona || '');
    if (z) zonesSet.add(z);
    else hasEmptyZona = true;

    const b = (c.barbero || '').trim().toUpperCase();
    if (b) barberosSet.add(b);
  });

  const sortedZones = Array.from(zonesSet).sort((a, b) => a.localeCompare(b, 'es'));
  const sortedBarberos = Array.from(barberosSet).sort((a, b) => a.localeCompare(b, 'es'));

  zonaSel.innerHTML = `<option value="TODAS">Zona: Todas</option>` +
    sortedZones.map(z => `<option value="${escapeAttr(z)}">${escapeAttr(z)}</option>`).join('') +
    (hasEmptyZona ? `<option value="__SIN_ZONA__">Sin zona</option>` : '');

  barberoSel.innerHTML = `<option value="TODOS">Barber / Encargado: Todos</option>` +
    sortedBarberos.map(b => `<option value="${escapeAttr(b)}">${escapeAttr(b)}</option>`).join('');

  zonaSel.value = Array.from(zonaSel.options).some(o => o.value === prevZona) ? prevZona : 'TODAS';
  barberoSel.value = Array.from(barberoSel.options).some(o => o.value === prevBarbero) ? prevBarbero : 'TODOS';
}

function resetClientFilters() {
  if (document.getElementById('cli-search')) document.getElementById('cli-search').value = '';
  if (document.getElementById('cli-filter-estado')) document.getElementById('cli-filter-estado').value = 'TODOS';
  if (document.getElementById('cli-filter-zona')) document.getElementById('cli-filter-zona').value = 'TODAS';
  if (document.getElementById('cli-filter-barbero')) document.getElementById('cli-filter-barbero').value = 'TODOS';
  renderClients();
}

function renderClients() {
  populateClientFilterSelects();

  const q = (document.getElementById('cli-search')?.value || '').toLowerCase();
  toggleSearchClearBtn('cli-search');
  const estadoFilter = document.getElementById('cli-filter-estado')?.value || 'TODOS';
  const zonaFilter = document.getElementById('cli-filter-zona')?.value || 'TODAS';
  const barberoFilter = document.getElementById('cli-filter-barbero')?.value || 'TODOS';

  const withBalance = (db.clients || []).map(c => ({
    ...c,
    saldoActual: Math.max(0, getClientBalance(c))
  }));

  let conDeudaCount = 0;
  let sinDeudaCount = 0;
  withBalance.forEach(c => {
    if (c.saldoActual > 0) conDeudaCount++;
    else if (c.saldoActual === 0) sinDeudaCount++;
  });

  const conDeudaEl = document.getElementById('cli-count-con-deuda');
  const sinDeudaEl = document.getElementById('cli-count-sin-deuda');
  if (conDeudaEl) conDeudaEl.textContent = String(conDeudaCount);
  if (sinDeudaEl) sinDeudaEl.textContent = String(sinDeudaCount);

  const filtered = withBalance.filter(c => {
    const matchesText = !q ||
      (c.barberia || '').toLowerCase().includes(q) ||
      (c.barbero || '').toLowerCase().includes(q) ||
      (c.zona || '').toLowerCase().includes(q) ||
      (c.ruta || '').toLowerCase().includes(q) ||
      (c.direccion || '').toLowerCase().includes(q);
    if (!matchesText) return false;

    if (estadoFilter === 'CON_DEUDA' && c.saldoActual <= 0) return false;
    if (estadoFilter === 'SIN_DEUDA' && c.saldoActual > 0) return false;

    const cliZona = normalizeZoneName(c.zona || '');
    if (zonaFilter === '__SIN_ZONA__' && cliZona !== '') return false;
    if (zonaFilter !== 'TODAS' && zonaFilter !== '__SIN_ZONA__' && cliZona !== zonaFilter) return false;

    const cliBarbero = (c.barbero || '').trim().toUpperCase();
    if (barberoFilter !== 'TODOS' && cliBarbero !== barberoFilter) return false;

    return true;
  });

  let totalAdeudadoSeleccion = 0;
  filtered.forEach(c => {
    if (c.saldoActual > 0) totalAdeudadoSeleccion += c.saldoActual;
  });

  const summaryEl = document.getElementById('cli-filter-summary');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <span>Mostrando <strong>${filtered.length}</strong> de <strong>${db.clients.length}</strong> clientes</span>
      <span>Total adeudado de la selección: <strong class="text-amber">${fmtMoney(totalAdeudadoSeleccion)}</strong></span>
    `;
  }

  const tbody = document.getElementById('clients-body');
  if (!tbody) return;

  tbody.innerHTML = filtered.length ? filtered.map(c => {
    const saldo = Math.max(0, c.saldoActual);
    const tier = getClientTierMeta(c.categoria);
    const pct = Math.min(100, Math.round((saldo / tier.limit) * 100));
    const isCapReached = saldo >= tier.limit;
    const isNearCap = !isCapReached && pct >= 80;
    const barCls = isCapReached ? 'is-capped' : (isNearCap ? 'is-near' : '');
    const saldoTextCls = saldo > 0 ? (isCapReached ? 'text-red' : 'text-amber') : 'text-green';
    const isDebtFlashing = Boolean(lastEditedClientFlash && lastEditedClientFlash.clientId === c.id && lastEditedClientFlash.until > Date.now());
    const safeClientId = escapeAttr(c.id);

    return `
      <tr>
        <td class="font-bold">${escapeAttr(c.barberia)}</td>
        <td>${escapeAttr(c.barbero)}</td>
        <td><div>${escapeAttr(c.zona || '-')}</div><div class="muted" style="font-size:11.5px;">${escapeAttr(c.direccion || '')}</div></td>
        <td>${escapeAttr(c.ruta || '-')}</td>
        <td>
          <div class="cli-tier-cell">
            <span class="tag-tier tier-${escapeAttr(tier.key)}">${escapeAttr(tier.emoji)} ${escapeAttr(tier.label)}</span>
            <span class="muted" style="font-size:11px;">Tope ${fmtMoney(tier.limit)}</span>
          </div>
        </td>
        <td class="text-right ${isDebtFlashing ? 'inv-cell-flash' : ''}">
          <div class="cli-debt-progress-wrap">
            <div class="cli-debt-progress-head">
              <div class="cli-inline-debt-slot">
                <button type="button" class="cli-inline-debt-btn ${saldoTextCls}" data-cli-debt-id="${safeClientId}" onclick="startInlineClientDebtEdit(this, '${safeClientId}')" title="Tocá para editar rápido la deuda (Tope ${fmtMoney(tier.limit)})">
                  <span>${fmtMoney(saldo)}</span>
                  <span class="inv-pencil-hint" aria-hidden="true">✎</span>
                </button>
              </div>
              ${isCapReached ? `<span class="badge-cap-reached">TOPE ALCANZADO</span>` : ''}
            </div>
            <div class="cli-debt-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
              <div class="cli-debt-bar-fill ${barCls}" style="width:${pct}%"></div>
            </div>
            <div class="cli-debt-progress-caption">${fmtMoney(saldo)} / ${fmtMoney(tier.limit)} - Nivel ${escapeAttr(tier.label)}</div>
          </div>
        </td>
        <td class="text-right" style="white-space:nowrap;">
          <div class="action-icon-group">
            ${(() => {
              const waDirectUrl = buildDirectWhatsAppUrl(c.telefono);
              if (!waDirectUrl) return '';
              const waTargetName = escapeAttr(c.barberia || c.barbero || 'cliente');
              return `<a href="${escapeAttr(waDirectUrl)}" target="_blank" rel="noopener noreferrer" class="btn-whatsapp-client" title="Enviar mensaje por WhatsApp" aria-label="Enviar mensaje por WhatsApp a ${waTargetName}">
                <svg class="wa-client-icon" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                  <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.96L.05 24l6.3-1.65a11.86 11.86 0 0 0 5.71 1.46h.01c6.55 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.43zm-8.46 18.31h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.44 9.88-9.91 9.88zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z"/>
                </svg>
              </a>`;
            })()}
            <button type="button" class="btn-icon" onclick="openClientHistoryModal('${safeClientId}')" title="Ver historial completo">🕒</button>
            <button class="btn-icon" onclick="openOperationWithClient('${safeClientId}')" title="Nueva operación para este cliente">📝</button>
            <button class="btn-icon" onclick="openClientModal('${safeClientId}')" title="Editar cliente">✏️</button>
            <button class="btn-icon btn-icon-del" onclick="deleteClient('${safeClientId}')" title="Eliminar cliente">🗑</button>
          </div>
        </td>
      </tr>
    `;
  }).join('') : `<tr><td colspan="7" class="text-center muted" style="padding:24px;">No hay clientes que coincidan con los filtros seleccionados.</td></tr>`;
}

function getClientHistoryEntries(client) {
  if (!client) return [];
  const activeOps = getUnifiedOperationsList()
    .filter(item => doesRecordMatchClient(item, client))
    .map(item => {
      const normTipo = normalizeOpType(item.tipo);
      let estadoLabel = 'REGISTRADA';
      let statusTone = 'is-green';
      if (item.isOrder) {
        estadoLabel = item.orderEstado || 'PENDIENTE';
        statusTone = item.orderEstado === 'ENTREGADO' ? 'is-green' : 'is-amber';
      } else if (normTipo === 'VENTA A CREDITO') {
        estadoLabel = 'A CRÉDITO';
        statusTone = 'is-amber';
      } else if (normTipo === 'VENTA CONTADO') {
        estadoLabel = 'CONTADO';
        statusTone = 'is-green';
      } else if (normTipo === 'ABONO / PAGO') {
        estadoLabel = 'COBRADO';
        statusTone = 'is-green';
      } else if (normTipo === 'PAGO FACTURA') {
        estadoLabel = 'PAGO FACTURA';
        statusTone = 'is-green';
      }
      return {
        ...item,
        normTipo,
        isCancelled: false,
        estadoLabel,
        statusTone
      };
    });

  const cancelledOps = getCancelledEntriesFromTrash()
    .filter(item => doesRecordMatchClient(item, client))
    .map(item => ({
      ...item,
      normTipo: 'CANCELACION',
      isCancelled: true,
      estadoLabel: 'CANCELADA / PAPELERA',
      statusTone: 'is-red'
    }));

  return [...activeOps, ...cancelledOps].sort((a, b) => {
    const cmp = String(b.fecha || '').localeCompare(String(a.fecha || ''));
    if (cmp !== 0) return cmp;
    return (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0);
  });
}

function openClientHistoryModal(clientId) {
  const client = (db.clients || []).find(c => c.id === clientId);
  if (!client) {
    showToast('No se encontró la ficha del cliente');
    return;
  }
  activeClientHistoryId = client.id;
  activeClientHistoryType = 'TODOS';
  const searchEl = document.getElementById('cli-hist-search');
  if (searchEl) searchEl.value = '';
  toggleSearchClearBtn('cli-hist-search');
  renderClientHistoryModal();
  const modal = document.getElementById('client-history-modal');
  if (modal) modal.style.display = 'flex';
}

function closeClientHistoryModal() {
  activeClientHistoryId = '';
  const modal = document.getElementById('client-history-modal');
  if (modal) modal.style.display = 'none';
}

function setClientHistoryTypeFilter(typeVal) {
  activeClientHistoryType = typeVal || 'TODOS';
  renderClientHistoryModal();
}

function newOpFromClientHistory() {
  const id = activeClientHistoryId;
  closeClientHistoryModal();
  if (id) openOperationWithClient(id);
}

function renderClientHistoryModal() {
  const client = (db.clients || []).find(c => c.id === activeClientHistoryId);
  if (!client) return;

  const titleEl = document.getElementById('cli-hist-title');
  const subEl = document.getElementById('cli-hist-subtitle');
  const waLink = document.getElementById('cli-hist-wa-link');
  const kpisEl = document.getElementById('cli-hist-kpis');
  const countEl = document.getElementById('cli-hist-count');
  const listEl = document.getElementById('cli-hist-list');

  const fullName = `${client.barberia || 'Sin barbería'}${client.barbero ? ' · ' + client.barbero : ''}`;
  const tier = getClientTierMeta(client);
  const saldo = getClientBalance(client);

  if (titleEl) titleEl.textContent = `🕒 ${fullName}`;
  if (subEl) {
    subEl.textContent = `${client.zona || 'Sin zona'} · ${tier.emoji} ${tier.label}${client.telefono ? ' · Tel: ' + client.telefono : ''}`;
  }
  if (waLink) {
    const waUrl = buildDirectWhatsAppUrl(client.telefono);
    if (waUrl) {
      waLink.href = waUrl;
      waLink.style.display = 'inline-flex';
    } else {
      waLink.style.display = 'none';
    }
  }

  document.querySelectorAll('#cli-hist-type-chips .chip').forEach(btn => {
    btn.classList.toggle('active', btn.dataset?.chType === activeClientHistoryType);
  });

  const allEntries = getClientHistoryEntries(client);
  let totalVentas = 0;
  let totalAbonos = 0;
  let pedidosCount = 0;
  let cancelCount = 0;

  allEntries.forEach(item => {
    if (item.isCancelled) {
      cancelCount++;
      return;
    }
    const amt = Math.max(0, Number(item.monto) || 0);
    if (item.isOrder) {
      pedidosCount++;
    } else if (item.normTipo === 'VENTA CONTADO' || item.normTipo === 'VENTA A CREDITO') {
      totalVentas += amt;
    } else if (item.normTipo === 'ABONO / PAGO') {
      totalAbonos += amt;
    }
  });

  if (kpisEl) {
    kpisEl.innerHTML = `
      <div class="cli-hist-kpi">
        <span>Saldo Actual</span>
        <strong class="${saldo > 0 ? 'text-amber' : 'text-green'}">${fmtMoney(saldo)}</strong>
      </div>
      <div class="cli-hist-kpi">
        <span>Total Compras</span>
        <strong>${fmtMoney(totalVentas)}</strong>
      </div>
      <div class="cli-hist-kpi">
        <span>Total Abonado</span>
        <strong class="text-green">${fmtMoney(totalAbonos)}</strong>
      </div>
      <div class="cli-hist-kpi">
        <span>Pedidos / Cancel.</span>
        <strong>${pedidosCount} / <span class="${cancelCount > 0 ? 'text-red' : 'muted'}">${cancelCount}</span></strong>
      </div>
    `;
  }

  const qRaw = (document.getElementById('cli-hist-search')?.value || '').trim();
  const q = stripAccents(qRaw).toLowerCase();
  toggleSearchClearBtn('cli-hist-search');

  const filtered = allEntries.filter(item => {
    if (activeClientHistoryType === 'VENTAS' && (item.isCancelled || item.isOrder || (item.normTipo !== 'VENTA CONTADO' && item.normTipo !== 'VENTA A CREDITO'))) return false;
    if (activeClientHistoryType === 'PEDIDOS' && (item.isCancelled || !item.isOrder)) return false;
    if (activeClientHistoryType === 'ABONOS' && (item.isCancelled || item.normTipo !== 'ABONO / PAGO')) return false;
    if (activeClientHistoryType === 'FACTURAS' && (item.isCancelled || item.normTipo !== 'PAGO FACTURA')) return false;
    if (activeClientHistoryType === 'CANCELACIONES' && !item.isCancelled) return false;
    if (q) {
      const hay = item._searchBlob || stripAccents(`${item.barberia} ${item.barbero} ${item.detalle} ${item.tipo} ${item.estadoLabel} ${item.fecha} ${formatDateDMY(item.fecha)}`).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (countEl) {
    countEl.textContent = `Mostrando ${filtered.length} de ${allEntries.length} ${allEntries.length === 1 ? 'registro' : 'registros'} (más reciente primero)`;
  }

  if (listEl) {
    listEl.innerHTML = filtered.length ? filtered.map(item => {
      let badgeClass = 'badge-blue';
      let typeLabel = getOpTypeLabel(item.normTipo);
      if (item.isCancelled) {
        badgeClass = 'badge-red';
        typeLabel = '🗑️ CANCELADA';
      } else if (item.isOrder) {
        badgeClass = item.orderEstado === 'ENTREGADO' ? 'badge-green' : 'badge-purple';
        typeLabel = '📦 ' + item.tipo;
      } else if (item.normTipo === 'ABONO / PAGO') {
        badgeClass = 'badge-green';
      } else if (item.normTipo === 'VENTA A CREDITO') {
        badgeClass = 'badge-amber';
      } else if (item.normTipo === 'PAGO FACTURA') {
        badgeClass = 'badge-purple';
        typeLabel = '🧾 PAGO A FACTURA';
      }

      const dateText = formatDateDMY(item.fecha || '');
      const editBtnHtml = !item.isCancelled
        ? `<button type="button" class="btn-sm btn-ghost" onclick="closeClientHistoryModal(); openEditOperationModal('${escapeAttr(item.id)}', ${Boolean(item.isOrder)})" title="Editar operación">✏️</button>`
        : '';

      return `
        <div class="cli-hist-card ${item.isCancelled ? 'is-cancelled' : ''}">
          <div class="cli-hist-card-top">
            <div class="cli-hist-card-badges">
              <span class="muted" style="font-size:12px; font-weight:600;">${escapeAttr(dateText)}</span>
              <span class="kpi-badge ${badgeClass}">${escapeAttr(typeLabel)}</span>
              <span class="cli-hist-status-pill ${item.statusTone}">${escapeAttr(item.estadoLabel)}</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <strong class="cli-hist-amount ${item.isCancelled ? 'muted' : ''}">${fmtMoney(item.monto)}</strong>
              ${editBtnHtml}
            </div>
          </div>
          <div class="cli-hist-card-body">
            <div class="cli-hist-detail">${escapeAttr(item.detalle || 'Sin detalle')}</div>
          </div>
        </div>
      `;
    }).join('') : `<div class="inv-empty-card muted" style="padding:20px; text-align:center;">No hay operaciones registradas para este cliente con este filtro.</div>`;
  }
}

function applyClientDebtAdjustment(c, currentSaldo, targetSaldo) {
  if (!c || targetSaldo === currentSaldo) return false;
  const ts = Date.now();
  const b1 = (c.barberia || '').trim().toUpperCase();
  const b2 = (c.barbero || '').trim().toUpperCase();
  const z = normalizeZoneName(c.zona || '');

  if (targetSaldo > currentSaldo) {
    const diff = targetSaldo - currentSaldo;
    db.movs.push({
      id: 'MOV-' + ts,
      fecha: todayISO(),
      createdAt: ts,
      barberia: b1,
      barbero: b2,
      zona: z,
      tipo: 'VENTA A CREDITO',
      detalle: 'Ajuste rápido de deuda (Clientes)',
      medio: 'CUENTA CORRIENTE',
      monto: diff,
      items: [],
      obs: 'Editado en línea desde Clientes'
    });
  } else {
    const diff = currentSaldo - targetSaldo;
    db.movs.push({
      id: 'MOV-' + ts,
      fecha: todayISO(),
      createdAt: ts,
      barberia: b1,
      barbero: b2,
      zona: z,
      tipo: 'ABONO / PAGO',
      detalle: 'Ajuste / Abono rápido de deuda (Clientes)',
      medio: 'EFECTIVO',
      monto: diff,
      items: [],
      obs: 'Editado en línea desde Clientes'
    });
  }
  return true;
}

function startInlineClientDebtEdit(triggerEl, clientId) {
  const c = (db.clients || []).find(x => x.id === clientId);
  if (!c || !triggerEl || !triggerEl.parentElement) return;

  const slot = triggerEl.parentElement;
  if (slot.querySelector('.cli-inline-debt-input')) return;

  const currentSaldo = Math.max(0, getClientBalance(c));
  const tier = getClientTierMeta(c);

  const wrap = document.createElement('div');
  wrap.className = 'cli-inline-debt-edit-wrap';

  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.step = 'any';
  input.inputMode = 'decimal';
  input.className = 'cli-inline-debt-input';
  input.value = String(currentSaldo);
  input.setAttribute('aria-label', `Deuda de ${c.barberia}`);

  const guide = document.createElement('div');
  guide.className = 'cli-inline-debt-guide';
  guide.textContent = `Enter guarda · Esc cancela · Tope ${fmtMoney(tier.limit)}`;

  input.addEventListener('input', () => {
    const candidate = Math.max(0, Math.round(Number(input.value) || 0));
    if (candidate > currentSaldo && candidate > tier.limit) {
      guide.classList.add('is-over');
      guide.textContent = `⛔ Supera tope ${fmtMoney(tier.limit)} por ${fmtMoney(candidate - tier.limit)}`;
    } else {
      guide.classList.remove('is-over');
      guide.textContent = `Enter guarda · Esc cancela · Tope ${fmtMoney(tier.limit)}`;
    }
  });

  wrap.appendChild(input);
  wrap.appendChild(guide);

  let finished = false;
  const finish = async (save) => {
    if (finished) return;
    finished = true;

    if (!save || input.value.trim() === '') {
      renderClients();
      return;
    }

    const targetSaldo = Math.max(0, Math.round(Number(input.value) || 0));
    if (targetSaldo === currentSaldo) {
      renderClients();
      return;
    }

    if (targetSaldo > currentSaldo && targetSaldo > tier.limit) {
      renderClients();
      showCreditLimitBlockModal({
        clientId: c.id,
        clientLabel: `${c.barberia} | ${c.barbero}`,
        tier,
        deudaActual: currentSaldo,
        tope: tier.limit,
        monto: targetSaldo - currentSaldo,
        nuevoTotal: targetSaldo,
        exceso: targetSaldo - tier.limit
      }, 'client-inline-debt');
      return;
    }

    applyClientDebtAdjustment(c, currentSaldo, targetSaldo);
    lastEditedClientFlash = { clientId: c.id, until: Date.now() + 1800 };
    await persistData();
    showToast(`💳 Deuda de ${c.barberia} actualizada a ${fmtMoney(targetSaldo)}`);
  };

  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      finish(true);
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      finish(false);
    }
  });
  input.addEventListener('blur', () => finish(true));

  slot.innerHTML = '';
  slot.appendChild(wrap);
  input.focus();
  input.select();
}

function openOperationWithClient(clientId) {
  const c = (db.clients || []).find(x => x.id === clientId);
  if (!c) return;
  switchTab('movimientos');
  const tipoEl = document.getElementById('mov-tipo');
  if (tipoEl && normalizeOpType(tipoEl.value) === 'PAGO FACTURA') {
    tipoEl.value = 'VENTA A CREDITO';
  }
  toggleProductPicker();
  const cliInput = document.getElementById('mov-cliente-search');
  if (cliInput) {
    cliInput.value = c.barbero ? `${c.barberia} | ${c.barbero}` : c.barberia;
    onMovClientInput();
  }
  document.getElementById('prod-pick-search')?.focus();
  showToast(`👤 Cliente ${c.barberia} listo en Operaciones`);
}

function updateClientModalDebtPreview() {
  const tierHintEl = document.getElementById('cli-tier-limit-hint');
  const selectedCat = document.getElementById('cli-cat')?.value || 'COBRE';
  const tier = getClientTierMeta(selectedCat);
  if (tierHintEl) {
    tierHintEl.innerHTML = `Tope máximo de deuda: <strong>${fmtMoney(tier.limit)}</strong> (${escapeAttr(tier.emoji)} Nivel ${escapeAttr(tier.label)})`;
  }

  const hintEl = document.getElementById('cli-deuda-prev-info');
  if (!hintEl) return;

  const id = document.getElementById('edit-cli-id')?.value || '';
  const inputDeudaBase = Math.max(0, Number(document.getElementById('cli-deuda')?.value) || 0);

  if (!id) {
    if (inputDeudaBase > tier.limit) {
      hintEl.className = 'inline-alert inline-alert-error';
      hintEl.innerHTML = `⛔ La deuda inicial (${fmtMoney(inputDeudaBase)}) supera el tope del Nivel ${escapeAttr(tier.label)} (${fmtMoney(tier.limit)}).`;
      hintEl.style.display = 'block';
    } else {
      hintEl.style.display = 'none';
    }
    return;
  }

  const c = db.clients.find(x => x.id === id);
  if (!c) {
    hintEl.style.display = 'none';
    return;
  }

  const prevSaldo = getClientBalance(c);
  const nuevoSaldo = computeClientBalanceWithBase(c, inputDeudaBase);
  const exceeds = nuevoSaldo > tier.limit;

  const prevClass = prevSaldo > 0 ? 'text-amber' : 'text-green';
  const newClass = exceeds ? 'text-red' : (nuevoSaldo > 0 ? 'text-amber' : 'text-green');

  hintEl.className = exceeds ? 'inline-alert inline-alert-error' : 'field-hint-box';
  hintEl.innerHTML = `
    <div>Saldo previo total: <strong class="${prevClass}">${fmtMoney(prevSaldo)}</strong></div>
    <div>Nuevo saldo resultante: <strong class="${newClass}">${fmtMoney(nuevoSaldo)}</strong> / Tope ${fmtMoney(tier.limit)}</div>
    ${exceeds ? `<div class="text-red" style="margin-top:4px; font-weight:700;">⛔ Excede el tope del Nivel ${escapeAttr(tier.label)} por ${fmtMoney(nuevoSaldo - tier.limit)}.</div>` : ''}
  `;
  hintEl.style.display = 'block';
}

function findDuplicateClientMatches({ barberia = '', barbero = '', telefono = '', excludeId = '' } = {}) {
  const normB1 = normalizeComparisonText(barberia);
  const normB2 = normalizeComparisonText(barbero);
  const normTel = normalizePhoneDigits(telefono);
  const results = [];

  (db.clients || []).forEach(c => {
    if (!c || (excludeId && c.id === excludeId)) return;
    const cB1 = normalizeComparisonText(c.barberia || '');
    const cB2 = normalizeComparisonText(c.barbero || '');
    const reasons = [];

    const exactPair = normB1 && normB2 && cB1 === normB1 && cB2 === normB2;
    const swappedPair = normB1 && normB2 && cB1 === normB2 && cB2 === normB1;
    if (exactPair || swappedPair) {
      reasons.push('Mismo local y barbero');
    } else {
      if (normB1.length >= 2 && (cB1 === normB1 || cB2 === normB1)) {
        reasons.push('Coincide barbería/nombre');
      }
      if (normB2.length >= 2 && (cB2 === normB2 || cB1 === normB2)) {
        reasons.push('Coincide barbero');
      }
    }

    if (normTel.length >= 6 && phonesEquivalent(normTel, c.telefono || '')) {
      reasons.push('Mismo WhatsApp');
    }

    if (reasons.length) {
      results.push({ client: c, reasons, isStrongPair: Boolean(exactPair || swappedPair) });
    }
  });

  results.sort((a, b) => Number(b.isStrongPair) - Number(a.isStrongPair) || b.reasons.length - a.reasons.length);
  return results;
}

function clearClientDuplicateWarning() {
  allowDuplicateClientConfirm = false;
  const box = document.getElementById('cli-duplicate-warning');
  if (box) {
    box.style.display = 'none';
    box.innerHTML = '';
  }
}

function renderClientDuplicateWarning(matches) {
  const box = document.getElementById('cli-duplicate-warning');
  if (!box) return;
  if (!matches || !matches.length) {
    clearClientDuplicateWarning();
    return;
  }

  const rowsHtml = matches.slice(0, 4).map(({ client, reasons }) => {
    const safeId = escapeAttr(client.id);
    const title = `${escapeAttr(client.barberia)}${client.barbero ? ' · ' + escapeAttr(client.barbero) : ''}`;
    const meta = [
      client.zona ? `Zona: ${escapeAttr(client.zona)}` : 'Sin zona',
      client.telefono ? `WhatsApp: ${escapeAttr(client.telefono)}` : '',
      reasons.join(' · ')
    ].filter(Boolean).join(' · ');
    return `
      <div class="dup-match-item">
        <div class="dup-match-info">
          <div class="dup-match-name">${title}</div>
          <div class="dup-match-meta">${meta}</div>
        </div>
        <button type="button" class="btn-sm btn-ghost" onclick="editDuplicateClientFromWarning('${safeId}')">✏️ Editar existente</button>
      </div>
    `;
  }).join('');

  box.innerHTML = `
    <div class="dup-warning-title">⚠️ Ya existe un cliente muy parecido o con el mismo WhatsApp. Revisá antes de duplicar:</div>
    <div class="dup-match-list">${rowsHtml}</div>
    <div class="dup-warning-actions">
      <button type="button" class="btn-sm btn-pay" onclick="confirmDuplicateClientSave()">✅ Guardar igual</button>
      <button type="button" class="btn-sm btn-ghost" onclick="clearClientDuplicateWarning()">Cancelar</button>
    </div>
  `;
  box.style.display = 'flex';
  if (typeof box.scrollIntoView === 'function') {
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function editDuplicateClientFromWarning(existingId) {
  clearClientDuplicateWarning();
  if (returnNewClientToSaleForm && !returnEditedClientContext) {
    returnEditedClientContext = { targetInputId: 'mov-cliente-search' };
  }
  openClientModal(existingId);
}

function confirmDuplicateClientSave() {
  allowDuplicateClientConfirm = true;
  const form = document.getElementById('client-form');
  if (form && typeof form.requestSubmit === 'function') {
    form.requestSubmit();
  } else if (form) {
    saveClient({ preventDefault: () => {} });
  }
}

function resetClientModalForm() {
  const form = document.getElementById('client-form');
  if (form) form.reset();
  ['edit-cli-id','cli-barberia','cli-barbero','cli-zona','cli-tel','cli-dir','cli-notas'].forEach(k => {
    const el = document.getElementById(k);
    if (el) el.value = '';
  });
  if (document.getElementById('cli-ruta')) document.getElementById('cli-ruta').value = 'LUNES / VIERNES';
  if (document.getElementById('cli-cat')) document.getElementById('cli-cat').value = 'COBRE';
  if (document.getElementById('cli-deuda')) document.getElementById('cli-deuda').value = 0;
  const hintEl = document.getElementById('cli-deuda-prev-info');
  if (hintEl) hintEl.style.display = 'none';
  clearClientDuplicateWarning();
  closeZoneDropdown();
  updateClientModalDebtPreview();
}

function openClientModal(id = null) {
  clearClientDuplicateWarning();
  closeZoneDropdown();
  document.getElementById('client-modal').style.display = 'flex';
  if (id) {
    returnNewClientToSaleForm = false;
    const c = db.clients.find(x => x.id === id);
    document.getElementById('client-modal-title').textContent = '✏️ Editar Cliente';
    document.getElementById('edit-cli-id').value = c.id;
    document.getElementById('cli-barberia').value = c.barberia || '';
    document.getElementById('cli-barbero').value = c.barbero || '';
    document.getElementById('cli-zona').value = normalizeZoneName(c.zona || '');
    document.getElementById('cli-ruta').value = c.ruta || 'A DEFINIR';
    document.getElementById('cli-tel').value = c.telefono || '';
    document.getElementById('cli-cat').value = normalizeClientTier(c.categoria);
    document.getElementById('cli-dir').value = c.direccion || '';
    document.getElementById('cli-deuda').value = Math.max(0, Number(c.deudaBase) || 0);
    document.getElementById('cli-notas').value = c.notas || '';
    updateClientModalDebtPreview();
  } else {
    returnEditedClientContext = null;
    document.getElementById('client-modal-title').textContent = 'Nuevo Cliente';
    resetClientModalForm();
  }
}

function openDeudaBaseModal(clientId = null) {
  if (!db.clients || !db.clients.length) {
    showToast('Primero agregá un cliente para editar su saldo');
    return;
  }

  const sel = document.getElementById('db-client-select');
  if (!sel) return;

  const sortedClients = [...db.clients].sort((a, b) =>
    `${a.barberia} | ${a.barbero}`.localeCompare(`${b.barberia} | ${b.barbero}`)
  );

  sel.innerHTML = sortedClients.map(c => {
    const saldo = getClientBalance(c);
    return `<option value="${escapeAttr(c.id)}">${escapeAttr(c.barberia)} | ${escapeAttr(c.barbero)} (${fmtMoney(saldo)})</option>`;
  }).join('');

  if (clientId && sortedClients.some(c => c.id === clientId)) {
    sel.value = clientId;
  }

  setDeudaBaseMode('SET', false);
  onDeudaBaseClientChange();
  document.getElementById('deuda-base-modal').style.display = 'flex';
}

function setDeudaBaseMode(mode, refreshInput = true) {
  const cleanMode = ['SET', 'ADD', 'SUB'].includes(mode) ? mode : 'SET';
  const hidden = document.getElementById('db-mode');
  if (hidden) hidden.value = cleanMode;
  document.querySelectorAll('#db-mode-switch .inv-seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset?.dbMode === cleanMode);
  });

  const labelEl = document.getElementById('db-client-monto-label');
  if (labelEl) {
    if (cleanMode === 'ADD') labelEl.textContent = 'Monto a Sumar a la Deuda ($ ARS) *';
    else if (cleanMode === 'SUB') labelEl.textContent = 'Monto a Descontar / Abonar ($ ARS) *';
    else labelEl.textContent = 'Nuevo Saldo Total ($ ARS) *';
  }

  if (refreshInput) {
    const montoInput = document.getElementById('db-client-monto');
    const sel = document.getElementById('db-client-select');
    const c = sel ? db.clients.find(x => x.id === sel.value) : null;
    if (montoInput) {
      if (cleanMode === 'SET' && c) montoInput.value = getClientBalance(c);
      else montoInput.value = '';
      montoInput.focus();
    }
    updateDeudaBaseModalPreview();
  }
}

function onDeudaBaseClientChange() {
  const sel = document.getElementById('db-client-select');
  const montoInput = document.getElementById('db-client-monto');
  const tierBadge = document.getElementById('db-client-tier-badge');
  if (!sel || !montoInput) return;

  const c = db.clients.find(x => x.id === sel.value);
  if (!c) {
    if (tierBadge) tierBadge.style.display = 'none';
    return;
  }

  const saldoActual = getClientBalance(c);
  const tier = getClientTierMeta(c);
  const mode = document.getElementById('db-mode')?.value || 'SET';

  if (tierBadge) {
    const pct = Math.min(100, Math.round((saldoActual / tier.limit) * 100));
    tierBadge.className = 'field-hint-box';
    tierBadge.style.display = 'block';
    tierBadge.innerHTML = `
      <span class="tag-tier tier-${escapeAttr(tier.key)}">${escapeAttr(tier.emoji)} Nivel ${escapeAttr(tier.label)}</span>
      · Tope máximo: <strong>${fmtMoney(tier.limit)}</strong> · Deuda actual: <strong>${fmtMoney(saldoActual)}</strong> (${pct}%)
    `;
  }

  if (mode === 'SET') {
    montoInput.value = saldoActual;
  }
  updateDeudaBaseModalPreview();
}

function computeDeudaBaseTargetSaldo(client, mode, rawInputVal) {
  const saldoPrevio = getClientBalance(client);
  const val = Math.max(0, Number(rawInputVal) || 0);
  if (mode === 'ADD') return saldoPrevio + val;
  if (mode === 'SUB') return Math.max(0, saldoPrevio - val);
  return val;
}

function updateDeudaBaseModalPreview() {
  const sel = document.getElementById('db-client-select');
  const montoInput = document.getElementById('db-client-monto');
  const hintEl = document.getElementById('db-client-prev-info');
  if (!sel || !montoInput || !hintEl) return;

  const c = db.clients.find(x => x.id === sel.value);
  if (!c) {
    hintEl.style.display = 'none';
    return;
  }

  const mode = document.getElementById('db-mode')?.value || 'SET';
  const saldoPrevio = getClientBalance(c);
  const nuevoSaldo = computeDeudaBaseTargetSaldo(c, mode, montoInput.value);
  const tier = getClientTierMeta(c);
  const exceeds = nuevoSaldo > tier.limit && nuevoSaldo > saldoPrevio;

  const prevClass = saldoPrevio > 0 ? 'text-amber' : 'text-green';
  const newClass = exceeds ? 'text-red' : (nuevoSaldo > 0 ? 'text-amber' : 'text-green');

  hintEl.className = exceeds ? 'inline-alert inline-alert-error' : 'field-hint-box';
  hintEl.innerHTML = `
    <div>Saldo previo: <strong class="${prevClass}">${fmtMoney(saldoPrevio)}</strong></div>
    <div>Nuevo saldo al guardar: <strong class="${newClass}">${fmtMoney(nuevoSaldo)}</strong> / Tope ${fmtMoney(tier.limit)}</div>
    ${exceeds
      ? `<div class="text-red" style="margin-top:4px; font-weight:700;">⛔ Bloqueado: supera el tope de Nivel ${escapeAttr(tier.label)} por ${fmtMoney(nuevoSaldo - tier.limit)}.</div>`
      : (nuevoSaldo !== saldoPrevio
        ? `<div class="muted" style="font-size:11.5px; margin-top:4px;">Se registrará automáticamente en <strong>Operaciones</strong> como ${nuevoSaldo > saldoPrevio ? 'Venta a Crédito (+deuda)' : 'Abono / Pago (−deuda)'} por ${fmtMoney(Math.abs(nuevoSaldo - saldoPrevio))}.</div>`
        : '')}
  `;
  hintEl.style.display = 'block';
}

function resetDeudaBaseModalForm() {
  const form = document.getElementById('deuda-base-form');
  if (form) form.reset();
  if (document.getElementById('db-client-monto')) document.getElementById('db-client-monto').value = '';
  if (document.getElementById('db-client-motivo')) document.getElementById('db-client-motivo').value = '';
  if (document.getElementById('db-client-tier-badge')) document.getElementById('db-client-tier-badge').style.display = 'none';
  const hintEl = document.getElementById('db-client-prev-info');
  if (hintEl) hintEl.style.display = 'none';
  setDeudaBaseMode('SET', false);
}

async function saveDeudaBaseModal(e) {
  e.preventDefault();
  const sel = document.getElementById('db-client-select');
  const montoInput = document.getElementById('db-client-monto');
  if (!sel || !montoInput) return;

  const c = db.clients.find(x => x.id === sel.value);
  if (!c) return;

  const mode = document.getElementById('db-mode')?.value || 'SET';
  const currentSaldo = getClientBalance(c);
  const targetSaldo = computeDeudaBaseTargetSaldo(c, mode, montoInput.value);
  const tier = getClientTierMeta(c);
  const motivo = (document.getElementById('db-client-motivo')?.value || '').trim();

  if (targetSaldo > currentSaldo && targetSaldo > tier.limit) {
    showCreditLimitBlockModal({
      clientId: c.id,
      clientLabel: `${c.barberia} | ${c.barbero}`,
      tier,
      deudaActual: currentSaldo,
      tope: tier.limit,
      monto: targetSaldo - currentSaldo,
      nuevoTotal: targetSaldo,
      exceso: targetSaldo - tier.limit
    }, 'deuda-base');
    return;
  }

  if (targetSaldo === currentSaldo) {
    resetDeudaBaseModalForm();
    closeModal('deuda-base-modal');
    showToast('Sin cambios en el saldo del cliente');
    return;
  }

  const ts = Date.now();
  const b1 = (c.barberia || '').trim().toUpperCase();
  const b2 = (c.barbero || '').trim().toUpperCase();
  const z = normalizeZoneName(c.zona || '');

  if (targetSaldo > currentSaldo) {
    const diff = targetSaldo - currentSaldo;
    db.movs.push({
      id: 'MOV-' + ts,
      fecha: todayISO(),
      createdAt: ts,
      barberia: b1,
      barbero: b2,
      zona: z,
      tipo: 'VENTA A CREDITO',
      detalle: motivo || 'Ajuste / Suma de deuda manual (Clientes)',
      medio: 'CUENTA CORRIENTE',
      monto: diff,
      items: [],
      obs: 'Sincronizado desde Clientes → Editar Deuda / Saldo'
    });
  } else {
    const diff = currentSaldo - targetSaldo;
    db.movs.push({
      id: 'MOV-' + ts,
      fecha: todayISO(),
      createdAt: ts,
      barberia: b1,
      barbero: b2,
      zona: z,
      tipo: 'ABONO / PAGO',
      detalle: motivo || 'Descuento / Abono manual de saldo (Clientes)',
      medio: 'EFECTIVO',
      monto: diff,
      items: [],
      obs: 'Sincronizado desde Clientes → Editar Deuda / Saldo'
    });
  }

  resetDeudaBaseModalForm();
  closeModal('deuda-base-modal');
  await persistData();
  showToast(`💳 Saldo actualizado a ${fmtMoney(targetSaldo)} y registrado en Operaciones`);
}

function propagateClientRenameToHistory(oldCli, newPayload) {
  if (!oldCli || !newPayload) return;
  const oldB1 = (oldCli.barberia || '').trim().toUpperCase();
  const oldB2 = (oldCli.barbero || '').trim().toUpperCase();
  const oldZona = normalizeZoneName(oldCli.zona || '');
  const newB1 = (newPayload.barberia || '').trim().toUpperCase();
  const newB2 = (newPayload.barbero || '').trim().toUpperCase();
  const newZona = normalizeZoneName(newPayload.zona || '');
  const newComposite = newB2 ? `${newB1} | ${newB2}` : newB1;

  (db.movs || []).forEach(m => {
    const mb1 = (m.barberia || '').trim().toUpperCase();
    const mb2 = (m.barbero || '').trim().toUpperCase();
    if (mb1 === oldB1 && mb2 === oldB2) {
      m.barberia = newB1;
      m.barbero = newB2;
      if (!m.zona || normalizeZoneName(m.zona) === oldZona) {
        m.zona = newZona;
      }
    }
  });

  (db.orders || []).forEach(o => {
    const parts = String(o.cliente || '').split('|');
    const ob1 = (parts[0] || '').trim().toUpperCase();
    const ob2 = (parts[1] || '').trim().toUpperCase();
    if (ob1 === oldB1 && (!oldB2 || ob2 === oldB2 || !ob2)) {
      o.cliente = newComposite;
      if (!o.zona || normalizeZoneName(o.zona) === oldZona) {
        o.zona = newZona;
      }
      if (newPayload.ruta) o.ruta = newPayload.ruta;
    }
  });
}

function saveClient(e) {
  e.preventDefault();
  const id = document.getElementById('edit-cli-id').value;
  const nowTs = Date.now();
  const existingCli = id ? db.clients.find(x => x.id === id) : null;
  const payload = {
    id: id || ('CLI-' + nowTs),
    barberia: document.getElementById('cli-barberia').value.trim().toUpperCase(),
    barbero: document.getElementById('cli-barbero').value.trim().toUpperCase(),
    zona: normalizeZoneName(document.getElementById('cli-zona').value),
    ruta: document.getElementById('cli-ruta').value,
    telefono: document.getElementById('cli-tel').value.trim(),
    categoria: normalizeClientTier(document.getElementById('cli-cat').value),
    direccion: document.getElementById('cli-dir').value.trim().toUpperCase(),
    deudaBase: Math.max(0, Number(document.getElementById('cli-deuda').value) || 0),
    notas: document.getElementById('cli-notas').value.trim(),
    createdAt: existingCli && existingCli.createdAt ? existingCli.createdAt : nowTs,
    updatedAt: nowTs
  };

  const dupMatches = findDuplicateClientMatches({
    barberia: payload.barberia,
    barbero: payload.barbero,
    telefono: payload.telefono,
    excludeId: id || ''
  });
  if (dupMatches.length && !allowDuplicateClientConfirm) {
    renderClientDuplicateWarning(dupMatches);
    showToast('⚠️ Cliente similar encontrado: revisá antes de guardar');
    return;
  }
  allowDuplicateClientConfirm = false;

  const tier = getClientTierMeta(payload.categoria);
  const prevSaldo = existingCli ? getClientBalance(existingCli) : 0;
  const candidateSaldo = existingCli
    ? computeClientBalanceWithBase(existingCli, payload.deudaBase)
    : payload.deudaBase;

  if (candidateSaldo > tier.limit && (!existingCli || candidateSaldo > prevSaldo || payload.deudaBase > (Number(existingCli.deudaBase) || 0))) {
    showCreditLimitBlockModal({
      clientId: existingCli ? existingCli.id : '',
      clientLabel: `${payload.barberia} | ${payload.barbero}`,
      tier,
      deudaActual: prevSaldo,
      tope: tier.limit,
      monto: Math.max(0, candidateSaldo - prevSaldo),
      nuevoTotal: candidateSaldo,
      exceso: candidateSaldo - tier.limit
    }, 'client-modal');
    return;
  }

  if (id) {
    const idx = db.clients.findIndex(x => x.id === id);
    if (idx !== -1) {
      const oldCli = { ...db.clients[idx] };
      db.clients[idx] = payload;
      propagateClientRenameToHistory(oldCli, payload);
    }
  } else {
    db.clients.unshift(payload);
  }

  const fromSale = returnNewClientToSaleForm;
  const editCtx = returnEditedClientContext;
  returnNewClientToSaleForm = false;
  returnEditedClientContext = null;
  resetClientModalForm();
  closeModal('client-modal');
  persistData();

  const compositeVal = payload.barbero ? `${payload.barberia} | ${payload.barbero}` : payload.barberia;
  if (editCtx && editCtx.targetInputId) {
    const targetInput = document.getElementById(editCtx.targetInputId);
    if (targetInput) targetInput.value = compositeVal;
    if (editCtx.targetInputId === 'mov-cliente-search') {
      hideMovClientAlert();
      updateAbonoParcialVisibility();
      updateMovClientBalanceNotice();
      updateMovClientEditBtn();
    } else if (editCtx.targetInputId === 'edit-op-cliente') {
      updateEditOpClientEditBtn();
    } else if (editCtx.targetInputId === 'quick-preview-cliente' && quickSingleDraft) {
      quickSingleDraft.cliente = compositeVal;
      quickSingleDraft.zona = normalizeZoneName(payload.zona || '');
      lastQuickSingleOp = { ...quickSingleDraft };
      updateQuickSingleCardUI();
    } else if (editCtx.batchGroupId) {
      pendingBatchOps.forEach(op => {
        if (op._groupId === editCtx.batchGroupId) {
          op.cliente = compositeVal;
          op.zona = normalizeZoneName(payload.zona || '');
        }
      });
      renderBatchReview(pendingBatchOps);
    }
    showToast(editCtx.isCreate ? '✅ Cliente creado y vinculado' : '✅ Datos del cliente actualizados en la operación');
  } else if (fromSale) {
    const cliInput = document.getElementById('mov-cliente-search');
    if (cliInput) {
      cliInput.value = compositeVal;
      hideMovClientAlert();
      updateAbonoParcialVisibility();
      updateMovClientBalanceNotice();
      updateMovClientEditBtn();
    }
    showToast('✅ Cliente creado y seleccionado en la venta');
  } else {
    showToast('Cliente guardado y sincronizado');
  }
}

function deleteClient(id) {
  const c = (db.clients || []).find(x => x.id === id);
  if (!c) return;
  const b1 = (c.barberia || '').trim().toUpperCase();
  const b2 = (c.barbero || '').trim().toUpperCase();
  const linkedMovs = (db.movs || []).filter(m =>
    (m.barberia || '').trim().toUpperCase() === b1 && (m.barbero || '').trim().toUpperCase() === b2
  ).length;
  const linkedOrders = (db.orders || []).filter(o => {
    const parts = String(o.cliente || '').split('|');
    return (parts[0] || '').trim().toUpperCase() === b1 && (!b2 || (parts[1] || '').trim().toUpperCase() === b2);
  }).length;
  const extraMsg = (linkedMovs || linkedOrders)
    ? `Tiene ${linkedMovs} operación(es) y ${linkedOrders} pedido(s) en el historial (se conservarán como registro histórico).`
    : '';
  const tier = getClientTierMeta(c);

  openTrashConfirmModal({
    typeLabel: '👥 Cliente',
    itemTitle: `${c.barberia || 'Sin nombre'}${c.barbero ? ' · ' + c.barbero : ''}`,
    itemSub: `${c.zona || 'Sin zona'} · ${tier.emoji} Nivel ${tier.label}`,
    question: '¿Estás seguro de borrar este cliente y ponerlo en la papelera?',
    extraWarning: extraMsg,
    onConfirm: async () => {
      moveClientToTrash(id);
      await persistData();
      showToast('🗑️ Cliente movido a la papelera (24h)');
    }
  });
}

/* --- INVENTARIO (FOTOS, CARGA RÁPIDA/LOTE IA, IMPORTADOR ANTI-DUPLICADOS, TARJETAS MÓVILES) --- */
function normalizeProductName(str) {
  return stripAccents(String(str || ''))
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function getNextProductCode(list = db.inv) {
  let maxNum = 0;
  const used = new Set();
  (list || []).forEach(p => {
    const code = String(p.codigo || '').trim().toUpperCase();
    if (code) used.add(code);
    const m = code.match(/^ART-(\d+)$/i);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  });
  let nextNum = Math.max(maxNum + 1, (list || []).length + 1);
  let candidate = 'ART-' + String(nextNum).padStart(3, '0');
  while (used.has(candidate)) {
    nextNum++;
    candidate = 'ART-' + String(nextNum).padStart(3, '0');
  }
  return candidate;
}

function findExactInventoryMatch(name, codigo = '', invList = db.inv, explicitId = '') {
  const list = Array.isArray(invList) ? invList : (db.inv || []);
  const cleanId = String(explicitId || '').trim().toUpperCase();
  if (cleanId) {
    const byId = list.find(p => String(p?.id || '').trim().toUpperCase() === cleanId);
    if (byId) return byId;
  }
  const cleanCode = String(codigo || '').trim().toUpperCase();
  if (cleanCode) {
    const byCode = list.find(p => String(p?.codigo || '').trim().toUpperCase() === cleanCode);
    if (byCode) return byCode;
  }
  const rawName = String(name || '').trim();
  const normBasic = normalizeProductName(rawName);
  const normSmart = normalizarTexto(rawName);
  if (normBasic || normSmart) {
    const byName = list.find(p => {
      if (normBasic && normalizeProductName(p.producto) === normBasic) return true;
      if (normSmart && normalizarTexto(p.producto) === normSmart) return true;
      return false;
    });
    if (byName) return byName;

    const byAlias = list.find(p => Array.isArray(p.aliases) && p.aliases.some(a =>
      (normBasic && normalizeProductName(a) === normBasic) ||
      (normSmart && normalizarTexto(a) === normSmart)
    ));
    if (byAlias) return byAlias;
  }
  return null;
}

function extractModelCodeTokens(str) {
  const raw = stripAccents(String(str || '')).toLowerCase();
  const modelCodes = new Set();
  const modelNumbers = new Set();

  // Códigos alfanuméricos tipo V-377, NG108, KM-1986, K32S
  const alphaNumMatches = raw.match(/\b[a-z]{1,4}[-_\s]?\d{2,5}[a-z]?\b/g) || [];
  alphaNumMatches.forEach(m => {
    const compact = m.replace(/[-_\s]+/g, '');
    if (/(?:ml|gr|kg|cm|mm|oz|hs)$/.test(compact)) return;
    modelCodes.add(compact);
    const numPart = compact.match(/\d{2,5}/);
    if (numPart) modelNumbers.add(numPart[0].replace(/^0+/, '') || numPart[0]);
  });

  // Números sueltos >= 2 dígitos que pueden ser modelo (ej: "377", "108") ignorando medidas/precios comunes
  const tokens = raw.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1] || '';
    if (/^\d{2,5}$/.test(tok) && !['ml', 'gr', 'g', 'kg', 'cm', 'mm', 'oz', 'u', 'x', 'hs'].includes(next)) {
      modelNumbers.add(tok.replace(/^0+/, '') || tok);
    }
  }

  return { modelCodes, modelNumbers };
}

function detectInventoryImportMatch(importedName, importedCode = '', invList = db.inv, explicitId = '') {
  const list = Array.isArray(invList) ? invList : (db.inv || []);
  const exact = findExactInventoryMatch(importedName, importedCode, list, explicitId);
  if (exact) {
    const cleanId = String(explicitId || '').trim().toUpperCase();
    const byId = cleanId && String(exact.id || '').trim().toUpperCase() === cleanId;
    const cleanCode = String(importedCode || '').trim().toUpperCase();
    const byCode = !byId && cleanCode && String(exact.codigo || '').trim().toUpperCase() === cleanCode;
    return {
      status: 'EXACT',
      target: exact,
      scorePct: 100,
      reason: byId
        ? `Mismo ID (${exact.id})`
        : (byCode ? `Mismo código (${exact.codigo})` : 'Coincidencia exacta en nombre o etiqueta')
    };
  }

  const qTokens = tokenizeNormalizedSearch(importedName);
  const { modelCodes: qModelCodes, modelNumbers: qModelNums } = extractModelCodeTokens(importedName);
  let bestMatch = null;

  list.forEach(p => {
    if (!p || !p.producto) return;
    const candidateNames = [p.producto, ...(Array.isArray(p.aliases) ? p.aliases : [])];
    let itemBestPct = 0;
    let itemReason = '';

    for (const cName of candidateNames) {
      const pTokens = tokenizeNormalizedSearch(cName);
      if (qTokens.length && pTokens.length) {
        let matched = 0;
        for (const qt of qTokens) {
          const hit = pTokens.some(pt =>
            pt === qt ||
            (qt.length >= 4 && pt.length >= 4 && levenshteinBounded(qt, pt, 1) <= 1) ||
            (qt.length >= 4 && (pt.startsWith(qt) || qt.startsWith(pt)))
          );
          if (hit) matched++;
        }
        const dicePct = Math.round(((2 * matched) / (qTokens.length + pTokens.length)) * 100);
        const minCovPct = Math.round((matched / Math.min(qTokens.length, pTokens.length)) * 100);
        const simPct = (matched >= 2 && minCovPct >= 75) ? Math.max(dicePct, Math.min(95, Math.round((dicePct + minCovPct) / 2))) : dicePct;
        if (simPct > itemBestPct) {
          itemBestPct = simPct;
          itemReason = `Similitud del ${simPct}% en palabras clave`;
        }
      }

      const { modelCodes: pModelCodes, modelNumbers: pModelNums } = extractModelCodeTokens(cName);
      let modelHit = '';
      for (const mc of qModelCodes) {
        if (pModelCodes.has(mc)) {
          modelHit = mc.toUpperCase();
          break;
        }
      }
      if (!modelHit) {
        for (const mn of qModelNums) {
          if (pModelNums.has(mn) && (mn.length >= 3 || qModelCodes.size > 0 || pModelCodes.size > 0)) {
            modelHit = mn;
            break;
          }
        }
      }
      if (modelHit) {
        const modelPct = Math.max(itemBestPct, 85);
        itemBestPct = modelPct;
        itemReason = `Mismo modelo / número (${modelHit})`;
      }
    }

    if (itemBestPct >= 70 && (!bestMatch || itemBestPct > bestMatch.scorePct)) {
      bestMatch = {
        status: 'SIMILAR',
        target: p,
        scorePct: itemBestPct,
        reason: itemReason
      };
    }
  });

  return bestMatch || { status: 'NEW', target: null, scorePct: 0, reason: '' };
}

function findBestInventoryMatch(queryOrCode) {
  const raw = String(queryOrCode || '').trim();
  if (!raw) return null;

  const codeMatch = raw.match(/\b((?:ART|CMB)-\d+)\b/i);
  if (codeMatch) {
    const byCode = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === codeMatch[1].toUpperCase());
    if (byCode) return byCode;
  }

  const aliasedRaw = typeof normalizeWhatsAppProductAlias === 'function'
    ? normalizeWhatsAppProductAlias(raw)
    : raw;

  const exact = findExactInventoryMatch(aliasedRaw, raw) || findExactInventoryMatch(raw, raw);
  if (exact) return exact;

  const topSuggestions = findProductSuggestions(raw, 1);
  if (topSuggestions.length && topSuggestions[0].score >= 520) {
    return topSuggestions[0].product;
  }
  return null;
}

function getInvThumbSrc(item) {
  if (!item) return '';
  const code = String(item.codigo || '').trim().toUpperCase();
  const cached = invPhotoCache.get(code);
  const extUrl = normalizeExternalPhotoUrl(item.photoUrl);
  return (cached && (cached.thumbDataUrl || cached.fullDataUrl)) || item.thumb || item.foto || extUrl || '';
}

function renderInvThumbHtml(item) {
  const safeCode = escapeAttr(item.codigo);
  const thumbSrc = getInvThumbSrc(item);
  const dropHandlers = `ondragenter="handleInvRowPhotoDragOver(event, this)" ondragover="handleInvRowPhotoDragOver(event, this)" ondragleave="handleInvRowPhotoDragLeave(event, this)" ondrop="handleQuickProductPhotoDrop(event, '${safeCode}', this)"`;
  if (thumbSrc) {
    return `
      <button type="button" class="inv-thumb-btn" ${dropHandlers} onclick="openProductLightbox('${safeCode}')" title="Tocar para ampliar · Arrastrá una imagen para reemplazar" aria-label="Ver foto de ${escapeAttr(item.producto)}">
        <img src="${escapeAttr(thumbSrc)}" class="inv-thumb" alt="${escapeAttr(item.producto)}" />
        <span class="inv-thumb-zoom" aria-hidden="true">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/></svg>
        </span>
      </button>
    `;
  }
  const hasCloudPhoto = hasCloudMediaEntry('INV::' + String(item.codigo || '').trim().toUpperCase());
  if (hasCloudPhoto) {
    return `
      <button type="button" class="inv-thumb-placeholder inv-thumb-upload-btn" ${dropHandlers} onclick="openProductLightbox('${safeCode}')" title="Tocar para ver foto desde la nube · Arrastrá una imagen para reemplazar" aria-label="Ver foto de ${escapeAttr(item.producto)}">
        <span style="font-size:15px; line-height:1;">☁️</span>
      </button>
    `;
  }
  return `
    <button type="button" class="inv-thumb-placeholder inv-thumb-upload-btn" ${dropHandlers} onclick="triggerQuickProductPhotoUpload('${safeCode}')" title="Tocar o arrastrar una imagen para subir foto" aria-label="Subir foto de ${escapeAttr(item.producto)}">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
      <span class="inv-thumb-add-dot">+</span>
    </button>
  `;
}

function handleInvRowPhotoDragOver(event, el) {
  if (!hasDragFiles(event)) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  if (el && el.classList && !el.classList.contains('is-photo-dragover')) {
    document.querySelectorAll('.is-photo-dragover').forEach(node => {
      if (node !== el) node.classList.remove('is-photo-dragover');
    });
    el.classList.add('is-photo-dragover');
  }
}

function handleInvRowPhotoDragLeave(event, el) {
  event.preventDefault();
  event.stopPropagation();
  if (!el || !el.classList) return;
  if (event.relatedTarget && el.contains && el.contains(event.relatedTarget)) return;
  el.classList.remove('is-photo-dragover');
}

function triggerQuickProductPhotoUpload(codigo) {
  pendingQuickPhotoCodigo = String(codigo || '').trim().toUpperCase();
  const input = document.getElementById('inv-quick-photo-input');
  if (input) {
    input.value = '';
    input.click();
  }
}

async function uploadQuickProductPhotoFile(targetCode, file) {
  const cleanCode = String(targetCode || '').trim().toUpperCase();
  if (!file || !cleanCode) return false;
  if (!isImageFile(file)) {
    showToast('⚠️ Arrastrá un archivo de imagen válido');
    return false;
  }

  const prod = (db.inv || []).find(x => String(x.codigo || '').trim().toUpperCase() === cleanCode);
  if (!prod) return false;

  try {
    const { fullDataUrl, thumbDataUrl } = await processProductPhotoVariants(file);
    const nowTs = Date.now();
    const rec = { codigo: cleanCode, fullDataUrl, thumbDataUrl, updatedAt: nowTs };
    invPhotoCache.set(cleanCode, rec);
    await idbPut(MEDIA_STORE_PHOTOS, rec);
    prod.hasPhoto = true;
    prod.thumb = thumbDataUrl;
    prod.updatedAt = nowTs;
    delete prod.foto;
    delete prod.photoUrl;
    enqueueMediaSync('INV::' + cleanCode, false);
    await persistData();
    showToast(`📷 Foto guardada en ${prod.producto}`);
    return true;
  } catch (err) {
    console.error('Error subiendo foto rápida:', err);
    showToast('No se pudo procesar la foto');
    return false;
  }
}

async function handleQuickProductPhotoUpload(event) {
  const file = event.target.files && event.target.files[0];
  const targetCode = pendingQuickPhotoCodigo;
  pendingQuickPhotoCodigo = '';
  event.target.value = '';
  if (!file || !targetCode) return;
  await uploadQuickProductPhotoFile(targetCode, file);
}

async function handleQuickProductPhotoDrop(event, codigo, highlightEl) {
  event.preventDefault();
  event.stopPropagation();
  if (highlightEl && highlightEl.classList) highlightEl.classList.remove('is-photo-dragover');
  clearAllImageDragHighlights();
  const files = extractDroppedImageFiles(event);
  if (!files.length) return;
  await uploadQuickProductPhotoFile(codigo, files[0]);
}

function extractProductCodeFromFilename(fileName) {
  const baseName = String(fileName || '').split(/[\\/]/).pop() || '';
  const withoutExt = baseName.replace(/\.[^/.]+$/, '');
  return stripAccents(withoutExt).trim().toUpperCase();
}

function findProductByBulkPhotoCode(extractedCode, invList = db.inv) {
  const cleanCode = String(extractedCode || '').trim().toUpperCase();
  if (!cleanCode || !Array.isArray(invList) || !invList.length) return null;

  const exact = invList.find(p => stripAccents(String(p?.codigo || '')).trim().toUpperCase() === cleanCode);
  if (exact) return exact;

  const dashNorm = cleanCode.replace(/[\s_]+/g, '-');
  const byDash = invList.find(p => stripAccents(String(p?.codigo || '')).trim().toUpperCase().replace(/[\s_]+/g, '-') === dashNorm);
  if (byDash) return byDash;

  const numMatch = dashNorm.match(/^([A-Z]+)-?0*(\d+)$/);
  if (numMatch) {
    const [, prefix, numDigits] = numMatch;
    const strippedNum = String(Number(numDigits));
    const candidates = invList.filter(p => {
      const pc = stripAccents(String(p?.codigo || '')).trim().toUpperCase().replace(/[\s_]+/g, '-');
      const pm = pc.match(/^([A-Z]+)-?0*(\d+)$/);
      return pm && pm[1] === prefix && String(Number(pm[2])) === strippedNum;
    });
    if (candidates.length === 1) return candidates[0];
  }
  return null;
}

function triggerBulkInvPhotoUpload(source = 'inv') {
  bulkPhotoUploadSource = source === 'excel' ? 'excel' : 'inv';
  const input = document.getElementById('inv-bulk-photo-input');
  if (input) {
    input.value = '';
    input.click();
  }
}

function closeBulkPhotoSummary() {
  ['inv-bulk-photo-summary', 'excel-bulk-photo-summary'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.style.display = 'none';
      el.innerHTML = '';
    }
  });
}

function renderBulkPhotoSummary({ total = 0, processed = 0, inProgress = false, linked = [], unmatched = [], failed = [] } = {}) {
  const targets = ['inv-bulk-photo-summary', 'excel-bulk-photo-summary']
    .map(id => document.getElementById(id))
    .filter(Boolean);
  if (!targets.length) return;

  let html = '';
  let stateClass = '';

  if (inProgress) {
    html = `
      <div class="inv-bulk-summary-head">
        <strong>📸 Procesando y comprimiendo fotos en lote (${processed}/${total})...</strong>
      </div>
      <div class="muted" style="font-size:12px;">Guardando miniaturas optimizadas en IndexedDB y sincronizando con Firebase...</div>
    `;
  } else {
    const hasIssues = unmatched.length > 0 || failed.length > 0;
    stateClass = hasIssues ? 'is-warn' : 'is-ok';
    const linkedPreview = linked.length
      ? `<div class="muted" style="font-size:12px;">Códigos vinculados: ${linked.slice(0, 12).map(x => `<strong>${escapeAttr(x.codigo)}</strong>`).join(', ')}${linked.length > 12 ? ` y ${linked.length - 12} más` : ''}</div>`
      : '';
    const unmatchedHtml = unmatched.length
      ? `
        <div>
          <div style="font-size:12.5px; font-weight:600; color:#fde68a; margin-bottom:4px;">⚠️ ${unmatched.length} archivo(s) no coincidieron con ningún Código del Stock:</div>
          <div class="inv-bulk-unmatched-list">
            ${unmatched.map(name => `<span class="inv-bulk-unmatched-item">${escapeAttr(name)}</span>`).join('')}
          </div>
        </div>
      `
      : '';
    const failedHtml = failed.length
      ? `
        <div>
          <div style="font-size:12.5px; font-weight:600; color:#fca5a5; margin-bottom:4px;">❌ ${failed.length} archivo(s) no se pudieron procesar:</div>
          <div class="inv-bulk-unmatched-list">
            ${failed.map(name => `<span class="inv-bulk-unmatched-item">${escapeAttr(name)}</span>`).join('')}
          </div>
        </div>
      `
      : '';

    html = `
      <div class="inv-bulk-summary-head">
        <div>
          <strong>📸 Carga masiva de fotos finalizada: <span class="${linked.length ? 'text-green' : 'muted'}">${linked.length} vinculada(s)</span>${unmatched.length ? ` · <span class="text-amber">${unmatched.length} sin coincidencia</span>` : ''}${failed.length ? ` · <span class="text-red">${failed.length} error(es)</span>` : ''}</strong>
        </div>
        <button type="button" class="btn-icon" onclick="closeBulkPhotoSummary()" aria-label="Cerrar resumen" title="Cerrar resumen">✕</button>
      </div>
      ${linkedPreview}
      ${unmatchedHtml}
      ${failedHtml}
    `;
  }

  targets.forEach(el => {
    el.className = `inv-bulk-photo-summary ${stateClass}`.trim();
    el.innerHTML = html;
    el.style.display = 'flex';
  });

  if (!inProgress) {
    const preferredId = bulkPhotoUploadSource === 'excel' ? 'excel-bulk-photo-summary' : 'inv-bulk-photo-summary';
    const preferredEl = document.getElementById(preferredId);
    if (preferredEl && typeof preferredEl.scrollIntoView === 'function') {
      preferredEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
}

async function handleBulkInvPhotoSelect(event) {
  const files = Array.from(event?.target?.files || []);
  if (event?.target) event.target.value = '';
  if (!files.length) return;

  ensureDbArrays();
  const linked = [];
  const unmatched = [];
  const failed = [];
  const total = files.length;

  renderBulkPhotoSummary({ total, processed: 0, inProgress: true });

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const fileName = String(file.name || `archivo_${i + 1}`);
    if (!isImageFile(file)) {
      failed.push(`${fileName} (no es imagen)`);
      renderBulkPhotoSummary({ total, processed: i + 1, inProgress: true });
      continue;
    }

    const extractedCode = extractProductCodeFromFilename(fileName);
    const prod = findProductByBulkPhotoCode(extractedCode, db.inv);
    if (!prod) {
      unmatched.push(fileName);
      renderBulkPhotoSummary({ total, processed: i + 1, inProgress: true });
      continue;
    }

    try {
      const cleanCode = String(prod.codigo || '').trim().toUpperCase();
      const { fullDataUrl, thumbDataUrl } = await processProductPhotoVariants(file);
      const nowTs = Date.now();
      const rec = { codigo: cleanCode, fullDataUrl, thumbDataUrl, updatedAt: nowTs };
      invPhotoCache.set(cleanCode, rec);
      await idbPut(MEDIA_STORE_PHOTOS, rec);
      prod.hasPhoto = true;
      prod.thumb = thumbDataUrl;
      prod.updatedAt = nowTs;
      delete prod.foto;
      delete prod.photoUrl;
      enqueueMediaSync('INV::' + cleanCode, false);
      linked.push({ codigo: cleanCode, producto: prod.producto, fileName });
    } catch (err) {
      console.error('Error procesando foto en lote:', fileName, err);
      failed.push(fileName);
    }

    renderBulkPhotoSummary({ total, processed: i + 1, inProgress: true });
  }

  if (linked.length > 0) {
    await persistData();
  }

  renderBulkPhotoSummary({ total, processed: total, inProgress: false, linked, unmatched, failed });

  if (linked.length > 0 && unmatched.length === 0 && failed.length === 0) {
    showToast(`📸 ${linked.length} foto(s) vinculada(s) y sincronizadas ✓`);
  } else if (linked.length > 0) {
    showToast(`📸 ${linked.length} vinculada(s) · ${unmatched.length} sin coincidencia`);
  } else {
    showToast(`⚠️ Ninguna foto coincidió con códigos del Stock (${unmatched.length} sin coincidencia)`);
  }
}

async function openProductLightbox(codigo) {
  const code = String(codigo || '').trim().toUpperCase();
  const prod = (db.inv || []).find(x => String(x.codigo || '').trim().toUpperCase() === code);
  const cached = invPhotoCache.get(code);
  if (cached && cached.fullDataUrl) {
    openLightbox(cached.fullDataUrl);
    return;
  }
  const idbRec = await idbGet(MEDIA_STORE_PHOTOS, code);
  if (idbRec && idbRec.fullDataUrl) {
    invPhotoCache.set(code, idbRec);
    openLightbox(idbRec.fullDataUrl);
    return;
  }
  if (hasCloudMediaEntry('INV::' + code)) {
    showToast('☁️ Descargando foto...');
    await ensureMediaItemDownloaded('INV::' + code);
    const syncedRec = invPhotoCache.get(code);
    if (syncedRec && (syncedRec.fullDataUrl || syncedRec.thumbDataUrl)) {
      openLightbox(syncedRec.fullDataUrl || syncedRec.thumbDataUrl);
      return;
    }
  }
  const extUrl = prod ? normalizeExternalPhotoUrl(prod.photoUrl) : '';
  const fallback = (cached && cached.thumbDataUrl) || (prod && (prod.foto || extUrl || prod.thumb));
  if (fallback) {
    openLightbox(fallback);
  } else {
    showToast('Este artículo aún no tiene foto guardada');
  }
}

function openCurrentProductModalLightbox() {
  if (currentProductModalFoto) {
    openLightbox(currentProductModalFoto);
  }
}

function renderProductModalPhotoPreview() {
  const wrap = document.getElementById('prod-foto-preview-wrap');
  const emptyState = document.getElementById('prod-foto-empty-state');
  const img = document.getElementById('prod-foto-preview-img');
  const lbl = document.getElementById('prod-foto-btn-label');
  if (!wrap || !img) return;
  if (currentProductModalFoto) {
    img.src = currentProductModalFoto;
    wrap.style.display = 'flex';
    if (emptyState) emptyState.style.display = 'none';
    if (lbl) lbl.textContent = 'Cambiar foto o arrastrar otra';
  } else {
    img.src = '';
    wrap.style.display = 'none';
    if (emptyState) emptyState.style.display = 'flex';
    if (lbl) lbl.textContent = 'Tocá o arrastrá una imagen aquí';
  }
}

async function applyProductModalImageFile(file) {
  if (!file) return false;
  if (!isImageFile(file)) {
    showToast('⚠️ Arrastrá un archivo de imagen válido');
    return false;
  }
  try {
    const { fullDataUrl, thumbDataUrl } = await processProductPhotoVariants(file);
    currentProductModalFoto = fullDataUrl;
    currentProductModalThumb = thumbDataUrl;
    renderProductModalPhotoPreview();
    showToast('📷 Foto optimizada y lista');
    return true;
  } catch (err) {
    console.error('Error procesando imagen de producto:', err);
    showToast('No se pudo procesar la imagen');
    return false;
  }
}

async function handleProductImageSelect(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  await applyProductModalImageFile(file);
}

async function handleProductModalPhotoDrop(event) {
  event.preventDefault();
  event.stopPropagation();
  clearAllImageDragHighlights();
  const files = extractDroppedImageFiles(event);
  if (!files.length) return;
  await applyProductModalImageFile(files[0]);
}

function removeProductModalPhoto() {
  currentProductModalFoto = '';
  currentProductModalThumb = '';
  const input = document.getElementById('prod-foto-input');
  if (input) input.value = '';
  renderProductModalPhotoPreview();
}

function setInventoryFilter(filter, btnEl) {
  invDisplayLimit = LIST_PAGE_SIZE;
  activeInvFilter = filter || 'TODOS';
  document.querySelectorAll('#inv-status-filters .chip').forEach(c => c.classList.remove('active'));
  if (btnEl) {
    btnEl.classList.add('active');
  } else {
    const matchBtn = document.querySelector(`#inv-status-filters .chip[data-inv-filter="${activeInvFilter}"]`);
    if (matchBtn) matchBtn.classList.add('active');
  }
  renderInventory();
}

function resetInventoryFilters() {
  const searchEl = document.getElementById('inv-search');
  if (searchEl) searchEl.value = '';
  toggleSearchClearBtn('inv-search');
  setInventoryFilter('TODOS');
}

function showInvStockFeedback(msg) {
  const el = document.getElementById('inv-stock-feedback');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  if (invFeedbackTimer) clearTimeout(invFeedbackTimer);
  invFeedbackTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 3200);
}

function parseInvPriceNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return 0;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : 0;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
}

function getEffectiveInvCost(item) {
  if (!item) return 0;
  if (isInvCombo(item)) {
    const direct = parseInvPriceNumber(item.costo);
    return direct > 0 ? direct : parseInvPriceNumber(computeComboCost(item));
  }
  return parseInvPriceNumber(item.costo);
}

function getEffectiveInvSale(item) {
  if (!item) return 0;
  return parseInvPriceNumber(item.venta);
}

function matchesInventoryStatusFilter(item, filterKey = activeInvFilter) {
  if (!item) return false;
  const st = getEffectiveInvStock(item);
  const c = getEffectiveInvCost(item);
  const v = getEffectiveInvSale(item);
  const key = String(filterKey || 'TODOS').trim().toUpperCase();
  if (key === 'EN_STOCK') return st > 0;
  if (key === 'BAJO' || key === 'BAJO_STOCK') return st > 0 && st <= 3;
  if (key === 'SIN_STOCK') return st <= 0;
  if (key === 'SIN_PRECIO_VENTA') return v <= 0;
  if (key === 'SIN_PRECIO_COSTO') return c <= 0;
  if (key === 'SIN_GANANCIA') return c > 0 && v > 0 && (v - c) <= 0;
  if (key === 'SIN_PRECIO') return c <= 0 || v <= 0;
  return true;
}

function updateInventoryFilterChipCounts(baseItems) {
  const list = Array.isArray(baseItems) ? baseItems : (db.inv || []);
  const keys = ['TODOS', 'EN_STOCK', 'BAJO', 'SIN_STOCK', 'SIN_PRECIO', 'SIN_PRECIO_VENTA', 'SIN_PRECIO_COSTO', 'SIN_GANANCIA'];
  const counts = {};
  keys.forEach(k => { counts[k] = 0; });

  list.forEach(item => {
    const st = getEffectiveInvStock(item);
    const c = getEffectiveInvCost(item);
    const v = getEffectiveInvSale(item);
    counts.TODOS++;
    if (st > 0) counts.EN_STOCK++;
    if (st > 0 && st <= 3) counts.BAJO++;
    if (st <= 0) counts.SIN_STOCK++;
    if (c <= 0 || v <= 0) counts.SIN_PRECIO++;
    if (v <= 0) counts.SIN_PRECIO_VENTA++;
    if (c <= 0) counts.SIN_PRECIO_COSTO++;
    if (c > 0 && v > 0 && (v - c) <= 0) counts.SIN_GANANCIA++;
  });

  const alertKeys = new Set(['BAJO', 'SIN_STOCK', 'SIN_PRECIO', 'SIN_PRECIO_VENTA', 'SIN_PRECIO_COSTO', 'SIN_GANANCIA']);
  keys.forEach(k => {
    const el = document.getElementById(`inv-chip-cnt-${k}`);
    if (el) {
      el.textContent = String(counts[k]);
      el.classList.toggle('is-alert', alertKeys.has(k) && counts[k] > 0);
    }
  });
}

function getFilteredInventoryItems(options = {}) {
  const searchEl = document.getElementById('inv-search');
  const rawQ = (searchEl ? searchEl.value : '').trim();
  toggleSearchClearBtn('inv-search');

  let baseItems;
  if (!rawQ) {
    baseItems = db.inv || [];
  } else {
    const scored = [];
    (db.inv || []).forEach((item, originalIdx) => {
      const { score } = computeProductSearchScore(rawQ, item);
      if (score > 0) {
        scored.push({ item, score, originalIdx });
      }
    });
    scored.sort((a, b) => (b.score - a.score) || (a.originalIdx - b.originalIdx));
    baseItems = scored.map(entry => entry.item);
  }

  if (options && options.updateChipCounts) {
    updateInventoryFilterChipCounts(baseItems);
  }

  return baseItems.filter(item => matchesInventoryStatusFilter(item, activeInvFilter));
}

function pruneInvSelection() {
  const validCodes = new Set((db.inv || []).map(i => String(i.codigo || '')));
  Array.from(selectedInvCodes).forEach(code => {
    if (!validCodes.has(code)) selectedInvCodes.delete(code);
  });
}

function setInvSummaryScope(scope) {
  activeInvSummaryScope = scope === 'SELECTED' ? 'SELECTED' : 'ALL';
  renderInventory();
}

function setInvSummaryBasis(basis) {
  activeInvSummaryBasis = basis === 'UNIT' ? 'UNIT' : 'STOCK';
  renderInventorySummary();
}

function clearInvSelection() {
  selectedInvCodes.clear();
  activeInvSummaryScope = 'ALL';
  renderInventory();
}

function toggleInvRowSelection(codigo, checked) {
  const code = String(codigo || '');
  if (!code) return;
  if (checked) {
    selectedInvCodes.add(code);
    activeInvSummaryScope = 'SELECTED';
  } else {
    selectedInvCodes.delete(code);
  }
  renderInventory();
}

function toggleSelectAllVisibleInv(checked) {
  const visibleItems = getFilteredInventoryItems();
  visibleItems.forEach(item => {
    const code = String(item.codigo || '');
    if (!code) return;
    if (checked) selectedInvCodes.add(code);
    else selectedInvCodes.delete(code);
  });
  if (checked && selectedInvCodes.size > 0) {
    activeInvSummaryScope = 'SELECTED';
  }
  renderInventory();
}

function renderInventorySummary(filteredItemsArg = null, options = {}) {
  if (!options || !options.skipComboSync) {
    syncComboDerivedFields();
  }
  pruneInvSelection();
  const visibleItems = Array.isArray(filteredItemsArg) ? filteredItemsArg : getFilteredInventoryItems();
  const selectedCount = selectedInvCodes.size;

  const isSelectedScope = activeInvSummaryScope === 'SELECTED';
  const rawTargetItems = isSelectedScope
    ? (db.inv || []).filter(i => selectedInvCodes.has(String(i.codigo || '')))
    : visibleItems;
  // Excluir combos para nunca duplicar capital físico en el Resumen Valorizado
  const targetItems = rawTargetItems.filter(i => !isInvCombo(i));
  const physicalTotalCount = (db.inv || []).filter(i => !isInvCombo(i)).length;
  const skippedCombosCount = rawTargetItems.length - targetItems.length;

  const invTabEl = document.getElementById('tab-inventario');
  if (invTabEl) invTabEl.classList.toggle('inv-selection-active', isSelectedScope);

  const scopeAllBtn = document.getElementById('inv-scope-all-btn');
  const scopeSelBtn = document.getElementById('inv-scope-selected-btn');
  const clearSelBtn = document.getElementById('inv-clear-selection-btn');
  const selCountEl = document.getElementById('inv-selected-count');
  const selBarEl = document.getElementById('inv-selection-bar');
  const selBarTextEl = document.getElementById('inv-selection-bar-text');
  const selBarDeleteBtn = document.getElementById('inv-bar-delete-btn');
  const selBarClearBtn = document.getElementById('inv-bar-clear-btn');
  const scopeDescEl = document.getElementById('inv-summary-scope-desc');

  if (selCountEl) selCountEl.textContent = String(selectedCount);
  if (scopeAllBtn) scopeAllBtn.classList.toggle('active', !isSelectedScope);
  if (scopeSelBtn) scopeSelBtn.classList.toggle('active', isSelectedScope);
  if (clearSelBtn) clearSelBtn.style.display = selectedCount > 0 ? 'inline-flex' : 'none';

  if (selBarEl) {
    selBarEl.style.display = (isSelectedScope || selectedCount > 0) ? 'flex' : 'none';
    if (selBarTextEl) {
      selBarTextEl.textContent = selectedCount > 0
        ? `☑️ ${selectedCount} ${selectedCount === 1 ? 'producto seleccionado' : 'productos seleccionados'}`
        : '☑️ Modo selección activo · Marcá los casilleros en la lista de abajo';
    }
    if (selBarDeleteBtn) {
      selBarDeleteBtn.style.display = selectedCount > 0 ? 'inline-flex' : 'none';
      selBarDeleteBtn.textContent = `🗑️ Eliminar seleccionados (${selectedCount})`;
    }
    if (selBarClearBtn) {
      selBarClearBtn.style.display = selectedCount > 0 ? 'inline-flex' : 'none';
    }
  }

  const basisStockBtn = document.getElementById('inv-basis-stock-btn');
  const basisUnitBtn = document.getElementById('inv-basis-unit-btn');
  const isUnitBasis = activeInvSummaryBasis === 'UNIT';
  if (basisStockBtn) basisStockBtn.classList.toggle('active', !isUnitBasis);
  if (basisUnitBtn) basisUnitBtn.classList.toggle('active', isUnitBasis);

  if (scopeDescEl) {
    const qtyTxt = `${targetItems.length} ${targetItems.length === 1 ? 'producto físico' : 'productos físicos'}`;
    const comboSkipTxt = skippedCombosCount > 0 ? ` · combos excluidos para no duplicar capital` : '';
    if (isSelectedScope) {
      scopeDescEl.textContent = isUnitBasis
        ? `Calculando suma de 1 unidad de cada producto marcado (${qtyTxt}${comboSkipTxt})`
        : `Calculando valor total de los productos marcados según su stock (${qtyTxt}${comboSkipTxt})`;
    } else {
      const filterSuffix = targetItems.length < physicalTotalCount ? ` · filtro activo: ${qtyTxt}` : '';
      scopeDescEl.textContent = isUnitBasis
        ? `Calculando suma de 1 unidad de cada producto de tu stock${filterSuffix}${comboSkipTxt}`
        : `Calculando valor total de todo tu stock físico${filterSuffix}${comboSkipTxt}`;
    }
  }

  let stockCosto = 0;
  let stockVenta = 0;
  let stockGanancia = 0;
  let unitCosto = 0;
  let unitVenta = 0;
  let unitGanancia = 0;
  let totalUnidades = 0;
  let countWithCost = 0;

  targetItems.forEach(item => {
    const st = Math.max(0, Number(item.stock) || 0);
    const costo = Math.max(0, Number(item.costo) || 0);
    const venta = Math.max(0, Number(item.venta) || 0);
    const gan = costo > 0 ? (venta - costo) : 0;
    if (costo > 0) countWithCost++;

    totalUnidades += st;
    stockCosto += costo * st;
    stockVenta += venta * st;
    stockGanancia += gan * st;

    unitCosto += costo;
    unitVenta += venta;
    unitGanancia += gan;
  });

  const mainCosto = isUnitBasis ? unitCosto : stockCosto;
  const mainVenta = isUnitBasis ? unitVenta : stockVenta;
  const mainGanancia = isUnitBasis ? unitGanancia : stockGanancia;

  const incCosto = document.getElementById('inv-chk-sum-costo')?.checked ?? true;
  const incVenta = document.getElementById('inv-chk-sum-venta')?.checked ?? true;
  const incGanancia = document.getElementById('inv-chk-sum-ganancia')?.checked ?? true;

  let totalSeleccionado = 0;
  let equivSeleccionado = 0;
  const activeLabels = [];

  if (incCosto) {
    totalSeleccionado += mainCosto;
    equivSeleccionado += isUnitBasis ? stockCosto : unitCosto;
    activeLabels.push('Costo');
  }
  if (incVenta) {
    totalSeleccionado += mainVenta;
    equivSeleccionado += isUnitBasis ? stockVenta : unitVenta;
    activeLabels.push('Venta');
  }
  if (incGanancia) {
    totalSeleccionado += mainGanancia;
    equivSeleccionado += isUnitBasis ? stockGanancia : unitGanancia;
    activeLabels.push('Ganancia');
  }

  const totalValEl = document.getElementById('inv-summary-total-val');
  const totalTagsEl = document.getElementById('inv-summary-active-tags');
  const totalSubEl = document.getElementById('inv-summary-total-sub');
  if (totalValEl) {
    totalValEl.textContent = fmtInvProfit(totalSeleccionado);
    totalValEl.classList.toggle('text-red', totalSeleccionado < 0);
  }
  if (totalTagsEl) {
    totalTagsEl.textContent = activeLabels.length
      ? `Sumando: ${activeLabels.join(' + ')}`
      : 'Ninguno seleccionado';
  }
  if (totalSubEl) {
    totalSubEl.textContent = isUnitBasis
      ? `Valorizado por stock (${totalUnidades} u.): ${fmtInvProfit(equivSeleccionado)}`
      : `Equivalente unitario (1 c/u): ${fmtInvProfit(equivSeleccionado)} · ${totalUnidades} u. en stock`;
  }

  const costoValEl = document.getElementById('inv-sum-costo-val');
  const costoEquivEl = document.getElementById('inv-sum-costo-equiv');
  if (costoValEl) costoValEl.textContent = fmtMoney(mainCosto);
  if (costoEquivEl) costoEquivEl.textContent = isUnitBasis ? `Por stock: ${fmtMoney(stockCosto)}` : `1 unidad c/u: ${fmtMoney(unitCosto)}`;

  const ventaValEl = document.getElementById('inv-sum-venta-val');
  const ventaEquivEl = document.getElementById('inv-sum-venta-equiv');
  if (ventaValEl) ventaValEl.textContent = fmtMoney(mainVenta);
  if (ventaEquivEl) ventaEquivEl.textContent = isUnitBasis ? `Por stock: ${fmtMoney(stockVenta)}` : `1 unidad c/u: ${fmtMoney(unitVenta)}`;

  const ganValEl = document.getElementById('inv-sum-ganancia-val');
  const ganEquivEl = document.getElementById('inv-sum-ganancia-equiv');
  if (ganValEl) {
    ganValEl.textContent = (targetItems.length > 0 && countWithCost === 0) ? '—' : fmtInvProfit(mainGanancia);
    ganValEl.classList.remove('text-green', 'text-red', 'muted');
    if (targetItems.length > 0 && countWithCost === 0) {
      ganValEl.classList.add('muted');
    } else {
      ganValEl.classList.add(mainGanancia > 0 ? 'text-green' : (mainGanancia < 0 ? 'text-red' : 'muted'));
    }
  }
  if (ganEquivEl) {
    ganEquivEl.textContent = (targetItems.length > 0 && countWithCost === 0)
      ? 'Cargá costos para calcular'
      : (isUnitBasis ? `Por stock: ${fmtInvProfit(stockGanancia)}` : `1 unidad c/u: ${fmtInvProfit(unitGanancia)}`);
  }

  document.getElementById('inv-card-chk-costo')?.classList.toggle('report-card-off', !incCosto);
  document.getElementById('inv-card-chk-venta')?.classList.toggle('report-card-off', !incVenta);
  document.getElementById('inv-card-chk-ganancia')?.classList.toggle('report-card-off', !incGanancia);
}

function isInvCellFlashing(codigo, field) {
  if (!lastEditedInvFlash) return false;
  if (Date.now() > lastEditedInvFlash.until) {
    lastEditedInvFlash = null;
    return false;
  }
  return lastEditedInvFlash.codigo === codigo && lastEditedInvFlash.field === field;
}

function renderInvPriceButtonHtml(item, field, isMobile = false) {
  const safeCode = escapeAttr(item.codigo);
  const val = Math.max(0, Number(item[field]) || 0);
  const isCosto = field === 'costo';
  if (isComboCostoLocked(item, field)) {
    return `<span class="inv-combo-auto-cost" title="Costo calculado sumando los componentes del combo">${val > 0 ? fmtMoney(val) : '—'} <small>(auto)</small></span>`;
  }
  const titleTxt = isCosto
    ? 'Lo que pagás (Costo) · Tocá para editar rápido'
    : 'A cuánto lo vendés (Venta) · Tocá para editar rápido';

  if (isCosto && val <= 0) {
    return `<button type="button" class="inv-inline-price-btn inv-inline-price-btn--empty ${isMobile ? 'inv-inline-price-btn--mobile' : ''}" data-inv-code="${safeCode}" data-inv-field="costo" onclick="startInlinePriceEdit(this, '${safeCode}', 'costo')" title="${titleTxt}"><span>+$ Costo</span></button>`;
  }

  return `<button type="button" class="inv-inline-price-btn ${isMobile ? 'inv-inline-price-btn--mobile' : ''}" data-inv-code="${safeCode}" data-inv-field="${field}" onclick="startInlinePriceEdit(this, '${safeCode}', '${field}')" title="${titleTxt}"><span>${fmtMoney(val)}</span> <span class="inv-pencil-hint" aria-hidden="true">✎</span></button>`;
}

function isComboCostoLocked(item, field) {
  return isInvCombo(item) && field === 'costo';
}

function renderInvProfitHtml(item, isMobile = false) {
  const costo = Math.max(0, Number(item.costo) || 0);
  const venta = Math.max(0, Number(item.venta) || 0);

  if (costo <= 0) {
    return isMobile
      ? `<div class="inv-profit-val inv-profit-empty muted" title="Cargá el costo para ver ganancia">—</div>`
      : `<div class="inv-profit-cell-wrap"><span class="inv-profit-val inv-profit-empty muted" title="Cargá el costo para ver ganancia">—</span></div>`;
  }

  const gan = venta - costo;
  const marginPct = calcInvMarginPct(costo, venta);
  const colorCls = gan > 0 ? 'text-green' : (gan < 0 ? 'text-red' : 'muted');
  const ganStr = gan > 0 ? `+${fmtMoney(gan)}` : fmtInvProfit(gan);
  const marginStr = marginPct !== null ? `${marginPct > 0 ? '+' : ''}${marginPct}%` : '';

  if (isMobile) {
    return `
      <div class="inv-profit-val ${colorCls}">${ganStr}</div>
      ${gan < 0
        ? `<div class="inv-profit-warn">Pérdida (${marginStr})</div>`
        : (marginStr ? `<div class="inv-profit-margin">${marginStr}</div>` : '')
      }
    `;
  }

  return `
    <div class="inv-profit-cell-wrap">
      <span class="inv-profit-val ${colorCls}">${ganStr}</span>
      ${marginStr ? `<span class="inv-profit-margin ${gan < 0 ? 'text-red' : ''}">${marginStr}</span>` : ''}
      ${gan < 0 ? `<div class="inv-profit-warn">Estás perdiendo dinero</div>` : ''}
    </div>
  `;
}

function renderComboComponentsText(item) {
  if (!isInvCombo(item) || !Array.isArray(item.components) || !item.components.length) return '';
  return item.components.map(c => `${c.qty}x ${c.producto}`).join(' + ');
}

function renderInvStockStepperHtml(item, isMobile = false) {
  const isCombo = isInvCombo(item);
  const st = getEffectiveInvStock(item);
  const badgeCls = st <= 0 ? 'inv-badge-zero' : (st <= 3 ? 'inv-badge-low' : 'inv-badge-ok');
  const stLabel = isCombo
    ? (st <= 0 ? '0 disp.' : `${st} disp.`)
    : (st <= 0 ? '0 u.' : `${st} u.`);
  const safeCode = escapeAttr(item.codigo);
  return `
    <div class="inv-stock-stepper-wrap ${isMobile ? 'inv-stock-stepper-mobile' : ''}">
      <button type="button" class="inv-stock-step-btn" onclick="adjustStock('${safeCode}', -1)" aria-label="Restar 1" title="${isCombo ? 'Descontar 1 combo' : 'Restar 1'}">−</button>
      <div class="inv-inline-stock-slot">
        <button type="button" class="inv-stock-badge inv-stock-val-btn ${badgeCls}" onclick="startInlineStockEdit(this, '${safeCode}')" title="${isCombo ? 'Stock calculado por componentes (tocá para ver o usá − / +)' : 'Tocá el número para editar el stock directo'}">${stLabel}</button>
      </div>
      <button type="button" class="inv-stock-step-btn" onclick="adjustStock('${safeCode}', 1)" aria-label="Sumar 1" title="${isCombo ? 'Devolver 1 combo' : 'Sumar 1'}">+</button>
    </div>
  `;
}

function renderInventory() {
  syncComboDerivedFields();
  pruneInvSelection();
  const items = getFilteredInventoryItems({ updateChipCounts: true });
  const isSelectionMode = activeInvSummaryScope === 'SELECTED';

  const countEl = document.getElementById('inv-filter-count');
  if (countEl) {
    const combosCnt = items.filter(isInvCombo).length;
    const baseTxt = `${items.length} ${items.length === 1 ? 'ítem' : 'ítems'}`;
    countEl.textContent = combosCnt > 0 ? `${baseTxt} (${combosCnt} ${combosCnt === 1 ? 'combo' : 'combos'})` : `${items.length} ${items.length === 1 ? 'producto' : 'productos'}`;
  }

  const selectAllEl = document.getElementById('inv-select-all-chk');
  if (selectAllEl) {
    const visibleSelectedCount = items.filter(i => selectedInvCodes.has(String(i.codigo || ''))).length;
    selectAllEl.checked = items.length > 0 && visibleSelectedCount === items.length;
    selectAllEl.indeterminate = visibleSelectedCount > 0 && visibleSelectedCount < items.length;
  }

  const pageItems = items.slice(0, invDisplayLimit);

  const isMobileInvView = typeof window !== 'undefined' && window.innerWidth <= 768;
  lastInvViewportIsMobile = isMobileInvView;

  const tbody = document.getElementById('inv-body');
  if (tbody) {
    if (isMobileInvView) {
      tbody.innerHTML = '';
    } else {
      tbody.innerHTML = pageItems.length ? pageItems.map(i => {
      const isCombo = isInvCombo(i);
      const safeCode = escapeAttr(i.codigo);
      const isChecked = selectedInvCodes.has(String(i.codigo || ''));
      const thumbHtml = renderInvThumbHtml(i);
      const flashCostoCls = isInvCellFlashing(i.codigo, 'costo') ? 'inv-cell-flash' : '';
      const flashVentaCls = isInvCellFlashing(i.codigo, 'venta') ? 'inv-cell-flash' : '';
      const flashStockCls = isInvCellFlashing(i.codigo, 'stock') ? 'inv-cell-flash' : '';
      const flashProfitCls = (flashCostoCls || flashVentaCls) ? 'inv-cell-flash' : '';
      const comboSub = isCombo ? renderComboComponentsText(i) : '';
      const editAction = `openProductModal('${safeCode}')`;
      const aliasesList = Array.isArray(i.aliases) ? i.aliases : [];
      const aliasesHtml = aliasesList.length
        ? `<div class="inv-aliases-inline">${aliasesList.slice(0, 3).map(a => `<span class="prod-alias-chip-sm">🏷️ ${escapeAttr(a)}</span>`).join('')}${aliasesList.length > 3 ? `<span class="prod-alias-chip-sm">+${aliasesList.length - 3}</span>` : ''}</div>`
        : '';

      return `
        <tr class="inv-photo-drop-row ${isChecked ? 'inv-row-selected' : ''} ${isCombo ? 'inv-row-combo' : ''}" ondragenter="handleInvRowPhotoDragOver(event, this)" ondragover="handleInvRowPhotoDragOver(event, this)" ondragleave="handleInvRowPhotoDragLeave(event, this)" ondrop="handleQuickProductPhotoDrop(event, '${safeCode}', this)">
          <td class="inv-col-chk">
            <input type="checkbox" class="inv-row-chk" ${isChecked ? 'checked' : ''} onchange="toggleInvRowSelection('${safeCode}', this.checked)" aria-label="Seleccionar ${escapeAttr(i.producto)}" title="Marcar para sumar en el resumen" />
          </td>
          <td class="muted">${safeCode}</td>
          <td>
            <div class="inv-prod-cell">
              ${thumbHtml}
              <div style="min-width:0;">
                <div class="inv-prod-title-line">
                  <span class="font-bold">${escapeAttr(i.producto)}</span>
                  ${isCombo ? `<span class="inv-combo-badge">COMBO</span>` : ''}
                </div>
                ${isCombo && comboSub ? `<div class="inv-combo-sub">${escapeAttr(comboSub)}</div>` : (i.categoria ? `<div class="muted" style="font-size:11px;">${escapeAttr(i.categoria)}</div>` : '')}
                ${aliasesHtml}
                <div class="inv-row-drop-pill">📷 Soltá aquí para guardar foto</div>
              </div>
            </div>
          </td>
          <td class="text-center ${flashStockCls}">
            ${renderInvStockStepperHtml(i, false)}
          </td>
          <td class="text-right inv-price-td ${flashCostoCls}">
            <div class="inv-inline-price-slot">${renderInvPriceButtonHtml(i, 'costo', false)}</div>
          </td>
          <td class="text-right inv-price-td ${flashVentaCls}">
            <div class="inv-inline-price-slot">${renderInvPriceButtonHtml(i, 'venta', false)}</div>
          </td>
          <td class="text-right inv-profit-td ${flashProfitCls}">
            ${renderInvProfitHtml(i, false)}
          </td>
          <td class="text-right" style="white-space:nowrap;">
            <div class="action-icon-group">
              <button type="button" class="btn-sm btn-pay" onclick="openOperationWithProduct('${safeCode}')" title="Cargar venta o pedido con este producto en Operaciones">📝 Operar</button>
              <button type="button" class="btn-icon" onclick="openMergeProductModal('${safeCode}')" title="Unificar con otro artículo">🔀</button>
              <button type="button" class="btn-icon" onclick="${editAction}" title="${isCombo ? 'Editar combo' : 'Editar artículo'}">✏️</button>
              <button type="button" class="btn-icon btn-icon-del" onclick="deleteProduct('${safeCode}')" title="${isCombo ? 'Eliminar combo' : 'Eliminar artículo'}">🗑</button>
            </div>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="${isSelectionMode ? 8 : 7}" class="text-center muted" style="padding:24px;">No hay productos que coincidan con este filtro.</td></tr>`;
    }
  }

  const cardsEl = document.getElementById('inv-cards-list');
  if (cardsEl) {
    if (!isMobileInvView) {
      cardsEl.innerHTML = '';
    } else {
      cardsEl.innerHTML = pageItems.length ? pageItems.map(i => {
      const isCombo = isInvCombo(i);
      const safeCode = escapeAttr(i.codigo);
      const isChecked = selectedInvCodes.has(String(i.codigo || ''));
      const metaSub = isCombo ? `COMBO · ${safeCode}` : (i.categoria ? `${escapeAttr(i.categoria)} · ${safeCode}` : safeCode);
      const thumbHtml = renderInvThumbHtml(i);
      const flashCostoCls = isInvCellFlashing(i.codigo, 'costo') ? 'inv-cell-flash' : '';
      const flashVentaCls = isInvCellFlashing(i.codigo, 'venta') ? 'inv-cell-flash' : '';
      const flashProfitCls = (flashCostoCls || flashVentaCls) ? 'inv-cell-flash' : '';
      const costoNum = Math.max(0, Number(i.costo) || 0);
      const ventaNum = Math.max(0, Number(i.venta) || 0);
      const gan = ventaNum - costoNum;
      const profitTileState = costoNum <= 0 ? '' : (gan > 0 ? 'is-positive' : (gan < 0 ? 'is-negative' : ''));
      const comboSub = isCombo ? renderComboComponentsText(i) : '';
      const editAction = `openProductModal('${safeCode}')`;
      const aliasesList = Array.isArray(i.aliases) ? i.aliases : [];
      const aliasesHtml = aliasesList.length
        ? `<div class="inv-aliases-inline">${aliasesList.slice(0, 3).map(a => `<span class="prod-alias-chip-sm">🏷️ ${escapeAttr(a)}</span>`).join('')}${aliasesList.length > 3 ? `<span class="prod-alias-chip-sm">+${aliasesList.length - 3}</span>` : ''}</div>`
        : '';

      return `
        <div class="inv-card inv-photo-drop-card ${isChecked ? 'inv-card-selected' : ''} ${isCombo ? 'inv-card-combo' : ''}" ondragenter="handleInvRowPhotoDragOver(event, this)" ondragover="handleInvRowPhotoDragOver(event, this)" ondragleave="handleInvRowPhotoDragLeave(event, this)" ondrop="handleQuickProductPhotoDrop(event, '${safeCode}', this)">
          <div class="inv-card-top">
            <div class="inv-card-title-wrap">
              <label class="inv-card-chk-wrap" title="Marcar para sumar en el resumen">
                <input type="checkbox" class="inv-row-chk" ${isChecked ? 'checked' : ''} onchange="toggleInvRowSelection('${safeCode}', this.checked)" aria-label="Seleccionar ${escapeAttr(i.producto)}" />
              </label>
              ${thumbHtml}
              <div style="min-width:0; flex:1;">
                <div class="inv-card-title">
                  ${escapeAttr(i.producto)}
                  ${isCombo ? `<span class="inv-combo-badge">COMBO</span>` : ''}
                </div>
                <div class="inv-card-sub">${metaSub}</div>
                ${isCombo && comboSub ? `<div class="inv-combo-sub">${escapeAttr(comboSub)}</div>` : ''}
                ${aliasesHtml}
                <div class="inv-row-drop-pill">📷 Soltá aquí para guardar foto</div>
              </div>
            </div>
            ${renderInvStockStepperHtml(i, true)}
          </div>

          <div class="inv-card-prices-grid">
            <div class="inv-price-tile ${flashCostoCls}">
              <span class="inv-price-tile-label" title="Lo que pagás (Costo)">Costo</span>
              <div class="inv-price-tile-slot">${renderInvPriceButtonHtml(i, 'costo', true)}</div>
            </div>
            <div class="inv-price-tile ${flashVentaCls}">
              <span class="inv-price-tile-label" title="A cuánto lo vendés (Venta)">Venta</span>
              <div class="inv-price-tile-slot">${renderInvPriceButtonHtml(i, 'venta', true)}</div>
            </div>
            <div class="inv-price-tile inv-price-tile-profit ${profitTileState} ${flashProfitCls}">
              <span class="inv-price-tile-label" title="Lo que te queda limpio (Ganancia)">Ganancia</span>
              ${renderInvProfitHtml(i, true)}
            </div>
          </div>

          <div class="inv-card-bottom">
            <div class="inv-card-actions" style="width:100%; justify-content:flex-end;">
              <button type="button" class="inv-touch-btn inv-touch-add" onclick="openOperationWithProduct('${safeCode}')" title="Operar con este producto">📝 Operar</button>
              <button type="button" class="inv-touch-btn inv-touch-icon" onclick="openMergeProductModal('${safeCode}')" aria-label="Unificar con otro artículo" title="Unificar con otro artículo">🔀</button>
              <button type="button" class="inv-touch-btn inv-touch-icon" onclick="${editAction}" aria-label="${isCombo ? 'Editar combo' : 'Editar producto'}" title="${isCombo ? 'Editar combo' : 'Editar artículo'}">✏️</button>
              <button type="button" class="inv-touch-btn inv-touch-icon btn-icon-del" onclick="deleteProduct('${safeCode}')" aria-label="Eliminar producto" title="Eliminar artículo">🗑</button>
            </div>
          </div>
        </div>
      `;
    }).join('') : `<div class="inv-empty-card muted">No hay productos que coincidan con este filtro.</div>`;
    }
  }

  const invLoadWrap = document.getElementById('inv-load-more-wrap');
  if (invLoadWrap) {
    const remaining = Math.max(0, items.length - pageItems.length);
    if (remaining > 0) {
      invLoadWrap.style.display = 'flex';
      invLoadWrap.innerHTML = `<button type="button" class="btn-ghost btn-load-more" onclick="loadMoreInventory()">Ver más (${pageItems.length} de ${items.length} · quedan ${remaining})</button>`;
    } else {
      invLoadWrap.style.display = 'none';
      invLoadWrap.innerHTML = '';
    }
  }

  renderInventorySummary(items, { skipComboSync: true });
}

/* --- UNIFICAR ARTÍCULO DUPLICADO CON OTRO EXISTENTE --- */
function getInventoryPhotoStatusBadgeHtml(prod) {
  if (!prod) return '<span class="merge-photo-pill is-empty">Sin foto</span>';
  const extUrl = normalizeExternalPhotoUrl(prod.photoUrl);
  const code = String(prod.codigo || '').trim().toUpperCase();
  if (extUrl) return '<span class="merge-photo-pill is-ok">🌐 URL foto</span>';
  if (prod.hasPhoto || prod.thumb || invPhotoCache.has(code) || hasCloudMediaEntry('INV::' + code)) {
    return '<span class="merge-photo-pill is-ok">📷 LOCAL_OK</span>';
  }
  return '<span class="merge-photo-pill is-empty">Sin foto</span>';
}

function openMergeProductModal(sourceCode) {
  const cleanCode = String(sourceCode || '').trim().toUpperCase();
  const origin = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === cleanCode);
  if (!origin) {
    showToast('No se encontró el artículo seleccionado');
    return;
  }

  const sourceEl = document.getElementById('merge-source-code');
  const targetEl = document.getElementById('merge-target-code');
  const searchEl = document.getElementById('merge-target-search');
  const summaryEl = document.getElementById('merge-source-summary');
  const confirmBoxEl = document.getElementById('merge-confirm-box');
  const confirmBtn = document.getElementById('merge-confirm-btn');

  if (sourceEl) sourceEl.value = origin.codigo;
  if (targetEl) targetEl.value = '';
  if (searchEl) searchEl.value = '';
  toggleSearchClearBtn('merge-target-search');
  if (confirmBoxEl) {
    confirmBoxEl.style.display = 'none';
    confirmBoxEl.innerHTML = '';
  }
  if (confirmBtn) confirmBtn.disabled = true;

  if (summaryEl) {
    const thumbSrc = getInvThumbSrc(origin);
    summaryEl.innerHTML = `
      <div style="font-size:11.5px; font-weight:700; color:#fcd34d;">ARTÍCULO DUPLICADO A UNIFICAR Y ELIMINAR:</div>
      <div style="display:flex; align-items:center; gap:10px; margin-top:4px;">
        ${thumbSrc
          ? `<img src="${escapeAttr(thumbSrc)}" class="merge-target-thumb" alt="${escapeAttr(origin.producto)}" />`
          : `<span class="merge-target-placeholder">${isInvCombo(origin) ? '🎁' : '📦'}</span>`
        }
        <div style="min-width:0;">
          <div style="font-size:13.5px; font-weight:700; color:#fff;">${escapeAttr(origin.codigo)} · ${escapeAttr(origin.producto)}</div>
          <div class="merge-target-meta">
            <span>Stock: <strong>${getEffectiveInvStock(origin)} u.</strong></span>
            <span>· Costo: <strong>${fmtMoney(origin.costo || 0)}</strong></span>
            <span>· Venta: <strong>${fmtMoney(origin.venta || 0)}</strong></span>
            ${getInventoryPhotoStatusBadgeHtml(origin)}
          </div>
        </div>
      </div>
    `;
  }

  renderMergeProductTargets();
  document.getElementById('merge-product-modal').style.display = 'flex';
  setTimeout(() => searchEl?.focus(), 60);
}

function renderMergeProductTargets() {
  const sourceCode = String(document.getElementById('merge-source-code')?.value || '').trim().toUpperCase();
  const targetSelected = String(document.getElementById('merge-target-code')?.value || '').trim().toUpperCase();
  const searchVal = String(document.getElementById('merge-target-search')?.value || '').trim();
  toggleSearchClearBtn('merge-target-search');

  const listEl = document.getElementById('merge-target-results');
  if (!listEl) return;

  const origin = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === sourceCode);
  const candidates = (db.inv || []).filter(p => String(p.codigo || '').trim().toUpperCase() !== sourceCode);

  const scored = candidates.map(p => {
    let score = 0;
    if (searchVal) {
      score = computeProductSearchScore(searchVal, p).score;
    } else if (origin) {
      const sim = detectInventoryImportMatch(origin.producto, '', [p]);
      const baseSearch = computeProductSearchScore(origin.producto, p).score;
      score = (sim.status !== 'NEW' ? sim.scorePct * 12 : 0) + baseSearch;
      if (getInvThumbSrc(p) || p.hasPhoto || p.photoUrl) score += 250;
      if ((Number(p.costo) || 0) > 0) score += 120;
    }
    return { product: p, score };
  });

  const filtered = searchVal ? scored.filter(x => x.score > 0) : scored;
  filtered.sort((a, b) => (b.score - a.score) || String(a.product.producto || '').localeCompare(String(b.product.producto || '')));

  if (!filtered.length) {
    listEl.innerHTML = `<div class="muted" style="padding:14px; text-align:center; font-size:12.5px;">No se encontraron artículos destino con esa búsqueda.</div>`;
    return;
  }

  const escJs = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  listEl.innerHTML = filtered.slice(0, 30).map(({ product: p }) => {
    const codeUpper = String(p.codigo || '').trim().toUpperCase();
    const isSelected = Boolean(targetSelected && targetSelected === codeUpper);
    const thumbSrc = getInvThumbSrc(p);
    const aliases = Array.isArray(p.aliases) ? p.aliases : [];
    return `
      <button type="button" class="merge-target-card ${isSelected ? 'is-selected' : ''}" onclick="selectMergeTarget('${escJs(p.codigo)}')">
        ${thumbSrc
          ? `<img src="${escapeAttr(thumbSrc)}" class="merge-target-thumb" alt="${escapeAttr(p.producto)}" />`
          : `<span class="merge-target-placeholder">${isInvCombo(p) ? '🎁' : '📦'}</span>`
        }
        <span class="merge-target-info">
          <span class="merge-target-title">
            <span>${escapeAttr(p.codigo)} · ${escapeAttr(p.producto)}</span>
            ${getInventoryPhotoStatusBadgeHtml(p)}
          </span>
          <span class="merge-target-meta">
            <span>Stock actual: <strong>${getEffectiveInvStock(p)} u.</strong></span>
            <span>· Costo: <strong>${fmtMoney(p.costo || 0)}</strong></span>
            <span>· Venta: <strong>${fmtMoney(p.venta || 0)}</strong></span>
            ${aliases.length ? `<span>· 🏷️ ${escapeAttr(aliases.slice(0, 2).join(', '))}${aliases.length > 2 ? '…' : ''}</span>` : ''}
          </span>
        </span>
      </button>
    `;
  }).join('');
}

function selectMergeTarget(targetCode) {
  const sourceCode = String(document.getElementById('merge-source-code')?.value || '').trim().toUpperCase();
  const cleanTarget = String(targetCode || '').trim().toUpperCase();
  const origin = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === sourceCode);
  const target = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === cleanTarget);
  if (!origin || !target) return;

  const targetInput = document.getElementById('merge-target-code');
  if (targetInput) targetInput.value = target.codigo;

  const confirmBtn = document.getElementById('merge-confirm-btn');
  if (confirmBtn) confirmBtn.disabled = false;

  const box = document.getElementById('merge-confirm-box');
  if (box) {
    const originStock = Math.max(0, Number(origin.stock) || 0);
    const targetStock = Math.max(0, Number(target.stock) || 0);
    const nextStock = isInvCombo(target) ? getEffectiveInvStock(target) : (targetStock + originStock);
    const targetCosto = Math.max(0, Number(target.costo) || 0);
    const originCosto = Math.max(0, Number(origin.costo) || 0);
    const finalCosto = targetCosto > 0 ? targetCosto : originCosto;
    const inheritedCostNote = (targetCosto <= 0 && originCosto > 0) ? ' (heredado del duplicado)' : ' (conservado del destino)';

    box.innerHTML = `
      <div style="font-weight:700; margin-bottom:5px;">✅ Vista previa de la unificación en "${escapeAttr(target.producto)}":</div>
      <div>• Stock resultante: <strong>${targetStock} + ${originStock} = ${nextStock} u.</strong></div>
      <div>• Foto del destino: ${getInventoryPhotoStatusBadgeHtml(target)} (se conserva intacta)</div>
      <div>• Costo final: <strong>${fmtMoney(finalCosto)}</strong>${inheritedCostNote}</div>
      <div>• Nueva etiqueta guardada en destino: <strong>🏷️ ${escapeAttr(origin.producto)}</strong></div>
      <div style="margin-top:4px; color:#fde68a;">• El artículo duplicado (${escapeAttr(origin.codigo)}) será eliminado del inventario.</div>
    `;
    box.style.display = 'block';
  }

  renderMergeProductTargets();
}

async function executeUnifyInventoryProducts(sourceCode, targetCode) {
  const cleanOriginCode = String(sourceCode || '').trim().toUpperCase();
  const cleanTargetCode = String(targetCode || '').trim().toUpperCase();
  if (!cleanOriginCode || !cleanTargetCode || cleanOriginCode === cleanTargetCode) {
    return { ok: false };
  }

  const originIdx = (db.inv || []).findIndex(p => String(p.codigo || '').trim().toUpperCase() === cleanOriginCode);
  const targetIdx = (db.inv || []).findIndex(p => String(p.codigo || '').trim().toUpperCase() === cleanTargetCode);
  if (originIdx === -1 || targetIdx === -1) return { ok: false };

  const origin = db.inv[originIdx];
  const target = db.inv[targetIdx];
  const nowTs = Date.now();

  if (!isInvCombo(target)) {
    const addQty = Math.max(0, Number(origin.stock) || 0);
    target.stock = Math.max(0, Number(target.stock) || 0) + addQty;
  }

  // Conserva foto y costo del destino; si destino tiene costo 0 y origen tiene costo > 0, hereda el costo
  const targetCost = Math.max(0, Number(target.costo) || 0);
  const originCost = Math.max(0, Number(origin.costo) || 0);
  const inheritedCost = targetCost <= 0 && originCost > 0;
  if (inheritedCost) {
    target.costo = originCost;
  }
  if ((Number(target.venta) || 0) <= 0 && (Number(origin.venta) || 0) > 0) {
    target.venta = Math.max(0, Number(origin.venta) || 0);
  }

  const extraAliases = [origin.producto, ...(Array.isArray(origin.aliases) ? origin.aliases : [])];
  mergeAliasesIntoProduct(target, extraAliases);
  target.updatedAt = nowTs;

  // Redirigir combos y carritos activos que apunten al duplicado hacia el destino
  (db.inv || []).forEach(c => {
    if (!isInvCombo(c) || !Array.isArray(c.components)) return;
    if (String(c.codigo || '').trim().toUpperCase() === cleanOriginCode) return;
    let touched = false;
    const dedupMap = new Map();
    c.components.forEach(comp => {
      const cc = String(comp.codigo || '').trim().toUpperCase();
      const mappedCode = cc === cleanOriginCode ? target.codigo : cc;
      if (mappedCode === String(c.codigo || '').trim().toUpperCase()) return;
      if (cc === cleanOriginCode) touched = true;
      const prev = dedupMap.get(mappedCode);
      if (prev) {
        prev.qty = (Number(prev.qty) || 1) + (Number(comp.qty) || 1);
      } else {
        dedupMap.set(mappedCode, {
          codigo: mappedCode,
          producto: mappedCode === target.codigo ? target.producto : comp.producto,
          qty: Math.max(1, Math.round(Number(comp.qty) || 1))
        });
      }
    });
    if (touched) {
      c.components = Array.from(dedupMap.values());
      c.updatedAt = nowTs;
    }
  });

  [currentCart, editOpCart].forEach(cartArr => {
    if (!Array.isArray(cartArr)) return;
    cartArr.forEach(it => {
      if (String(it.codigo || '').trim().toUpperCase() === cleanOriginCode) {
        it.codigo = target.codigo;
        it.producto = target.producto;
      }
    });
  });

  // Eliminar artículo duplicado y limpiar su caché local/nube
  db.inv.splice(originIdx, 1);
  selectedInvCodes.delete(cleanOriginCode);

  const hadOriginPhoto = Boolean(origin.hasPhoto || invPhotoCache.has(cleanOriginCode) || hasCloudMediaEntry('INV::' + cleanOriginCode));
  invPhotoCache.delete(cleanOriginCode);
  await idbDelete(MEDIA_STORE_PHOTOS, cleanOriginCode);
  if (hadOriginPhoto) {
    enqueueMediaSync('INV::' + cleanOriginCode, true);
  }

  try {
    const map = loadInvAliasesMapFromStorage();
    if (map[cleanOriginCode]) {
      delete map[cleanOriginCode];
      localStorage.setItem(RAPIBARBE_INV_ALIASES_KEY, JSON.stringify(map));
    }
  } catch (e) {}
  syncInvAliasesToLocalStorage(db.inv);
  syncComboDerivedFields(db.inv);
  if (typeof renderCart === 'function' && currentCart.length) renderCart();
  if (typeof renderEditOpCart === 'function' && editOpCart.length) renderEditOpCart(true);

  return { ok: true, origin, target, inheritedCost };
}

async function confirmMergeInventoryProducts() {
  const sourceCode = document.getElementById('merge-source-code')?.value || '';
  const targetCode = document.getElementById('merge-target-code')?.value || '';
  if (!sourceCode || !targetCode) {
    showToast('Elegí primero el artículo destino');
    return;
  }

  const res = await executeUnifyInventoryProducts(sourceCode, targetCode);
  if (!res.ok) {
    showToast('No se pudo unificar el artículo');
    return;
  }

  closeModal('merge-product-modal');
  await persistData();
  const msg = `🔀 Unificado en "${res.target.producto}" (Stock: ${getEffectiveInvStock(res.target)} u.) · Etiqueta guardada`;
  showInvStockFeedback(msg);
  showToast(msg);
}

const QUICK_PRICE_CATEGORY_ORDER = [
  '🎁 COMBOS Y PACKS',
  '✂️ MÁQUINAS Y CORTADORAS',
  '💨 SECADORES Y SOPLADORES',
  '🔪 CUCHILLAS, ALZAS Y REPUESTOS',
  '🪒 TIJERAS, NAVAJAS Y FILOS',
  '🧴 COSMÉTICA Y BARBERÍA',
  '🧰 CAPAS, ACCESORIOS E INSUMOS',
  '📦 OTROS ARTÍCULOS'
];

function inferInventoryCategory(item) {
  const explicitCat = String(item && item.categoria || '').trim().toUpperCase();
  if (explicitCat) return explicitCat;
  if (item && isInvCombo(item)) return '🎁 COMBOS Y PACKS';

  const name = stripAccents(String(item && item.producto || '')).toUpperCase();
  if (/\b(?:CUCHILLA|PEINE|ALZA|PORTA\s*ALZA|REPUESTO|GUIA|RESORTE|CARGADOR|BATERIA|TORNILLO)\b/i.test(name)) {
    return '🔪 CUCHILLAS, ALZAS Y REPUESTOS';
  }
  if (/\b(?:TIJERA|NAVAJA|PORTA\s*NAVAJA|FILO|HOJA|GILLETTE|ENTRESACADORA|PULIDORA)\b/i.test(name)) {
    return '🪒 TIJERAS, NAVAJAS Y FILOS';
  }
  if (/\b(?:SOPLADOR|SECADOR|DIFUSOR|PLANCHITA|PISTOLA)\b/i.test(name)) {
    return '💨 SECADORES Y SOPLADORES';
  }
  if (/\b(?:MAQUINA|CLIPPER|TRIMMER|SHAVER|PATILLERA|CORTADORA|WAHL|WMARK|VGR|KEMEI|BABYLISS|JRL)\b/i.test(name) &&
      !/\b(?:CAPA|PAPEL|CUELLO|ACEITE|CEPILLO|PULVERIZADOR|ESPEJO)\b/i.test(name)) {
    return '✂️ MÁQUINAS Y CORTADORAS';
  }
  if (/\b(?:AFTER\s*SHAVE|GEL|CERA|POMADA|POLVO|TEXTURIZADOR|TALCO|SHAMPOO|ACONDICIONADOR|LOCION|COLONIA|ACEITE|LUBRICANTE|COOL\s*CARE|DESINFECTANTE|ALCOHOL|ESPUMA|CREMA|TINTE|COLOR|DECOLORANTE)\b/i.test(name)) {
    return '🧴 COSMÉTICA Y BARBERÍA';
  }
  if (/\b(?:CAPA|PAPEL|CUELLO|QUITAPELO|CEPILLO|BROCHA|PEINETA|PULVERIZADOR|ROCIADOR|ESPEJO|MALETIN|ESTUCHE|BOLSO|DELANTAL|TOALLA|COLLAR|BANDA|GUANTE)\b/i.test(name)) {
    return '🧰 CAPAS, ACCESORIOS E INSUMOS';
  }
  return '📦 OTROS ARTÍCULOS';
}

function buildQuickWhatsAppPriceListText() {
  syncComboDerivedFields();
  const available = (db.inv || []).filter(item => getEffectiveInvStock(item) > 0);
  if (!available.length) return { text: '', count: 0 };

  const grouped = new Map();
  available.forEach(item => {
    const cat = inferInventoryCategory(item);
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat).push(item);
  });

  const sortedCategories = Array.from(grouped.keys()).sort((a, b) => {
    const idxA = QUICK_PRICE_CATEGORY_ORDER.indexOf(a);
    const idxB = QUICK_PRICE_CATEGORY_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b, 'es');
  });

  const sections = sortedCategories.map(cat => {
    const list = grouped.get(cat)
      .slice()
      .sort((a, b) => String(a.producto || '').localeCompare(String(b.producto || ''), 'es'));
    const lines = list.map(it => `${String(it.producto || '').trim()} — ${fmtMoney(Math.max(0, Number(it.venta) || 0))}`);
    return `*${cat}*\n${lines.join('\n')}`;
  });

  return {
    text: `📋 *LISTA DE PRECIOS RAPIBARBE*\n\n${sections.join('\n\n')}`,
    count: available.length
  };
}

function copyQuickWhatsAppPriceList() {
  const { text, count } = buildQuickWhatsAppPriceListText();
  if (!count || !text) {
    showToast('No hay productos con stock disponible (stock > 0) para copiar');
    return;
  }

  const label = `Lista rápida WhatsApp (${count} productos)`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(`📋 ${label} copiada al portapapeles`))
      .catch(() => fallbackCopyText(text, label));
  } else {
    fallbackCopyText(text, label);
  }
}

function setExactStock(codigo, nextStock) {
  const prod = (db.inv || []).find(x => x.codigo === codigo);
  if (!prod) return false;
  if (isInvCombo(prod)) {
    showToast('El stock del combo se calcula desde sus componentes (usá − / + o editá componentes)');
    return false;
  }
  const cleanQty = Math.max(0, Math.round(Number(nextStock) || 0));
  prod.stock = cleanQty;
  lastEditedInvFlash = { codigo: prod.codigo, field: 'stock', until: Date.now() + 1600 };
  syncComboDerivedFields();
  persistData();
  showInvStockFeedback(`✓ Stock actualizado (${prod.producto}: ${cleanQty} u.)`);
  showToast(`✓ Stock guardado (${cleanQty} u.)`);
  return true;
}

function startInlineStockEdit(triggerEl, codigo) {
  const prod = (db.inv || []).find(x => x.codigo === codigo);
  if (!prod || !triggerEl || !triggerEl.parentElement) return;
  if (isInvCombo(prod)) {
    showToast('Combo dinámico: usá − / + para descontar/reponer o editá sus componentes');
    openProductModal(codigo);
    return;
  }

  const slot = triggerEl.parentElement;
  if (slot.querySelector('.inv-inline-stock-input')) return;
  const currentVal = Math.max(0, Math.round(Number(prod.stock) || 0));

  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.step = '1';
  input.inputMode = 'numeric';
  input.className = 'inv-inline-stock-input';
  input.value = String(currentVal);
  input.setAttribute('aria-label', `Cantidad de stock de ${prod.producto}`);

  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    if (save) {
      const nextVal = Math.max(0, Math.round(Number(input.value) || 0));
      if (nextVal !== currentVal) {
        setExactStock(prod.codigo, nextVal);
        return;
      }
    }
    renderInventory();
  };

  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      finish(true);
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      finish(false);
    }
  });
  input.addEventListener('blur', () => finish(true));

  slot.innerHTML = '';
  slot.appendChild(input);
  input.focus();
  input.select();
}

function openOperationWithProduct(codigo) {
  const prod = (db.inv || []).find(x => x.codigo === codigo);
  if (!prod) return;
  switchTab('movimientos');
  const tipoEl = document.getElementById('mov-tipo');
  if (tipoEl && (tipoEl.value === 'ABONO / PAGO' || tipoEl.value === 'PAGO FACTURA')) {
    tipoEl.value = 'VENTA A CREDITO';
  }
  toggleProductPicker();
  const existing = currentCart.find(x => x.codigo === prod.codigo);
  if (existing) existing.qty += 1;
  else currentCart.push({ codigo: prod.codigo, producto: prod.producto, qty: 1, precio: Number(prod.venta) || 0 });
  renderCart();
  showToast(`📦 ${prod.producto} agregado a Operaciones`);
  document.getElementById('mov-cliente-search')?.focus();
}

function startInlinePriceEdit(triggerEl, codigo, field = 'venta') {
  const cleanField = field === 'costo' ? 'costo' : 'venta';
  const prod = (db.inv || []).find(x => x.codigo === codigo);
  if (!prod || !triggerEl || !triggerEl.parentElement) return;
  if (isComboCostoLocked(prod, cleanField)) {
    showToast('El costo del combo se calcula automáticamente desde sus productos');
    return;
  }

  const container = triggerEl.parentElement;
  if (container.querySelector('.inv-inline-price-input')) return;

  const inMobileCards = !!container.closest('#inv-cards-list');
  const currentVal = Math.max(0, Number(prod[cleanField]) || 0);

  const wrap = document.createElement('div');
  wrap.className = 'inv-inline-edit-wrap';

  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.step = 'any';
  input.inputMode = 'decimal';
  input.className = 'inv-inline-price-input';
  input.value = String(currentVal);
  input.setAttribute('aria-label', `${cleanField === 'costo' ? 'Costo' : 'Precio de venta'} de ${prod.producto}`);

  const guide = document.createElement('div');
  guide.className = 'inv-inline-edit-guide';
  guide.textContent = cleanField === 'costo'
    ? 'Enter guarda · Tab pasa a Venta · Esc cancela'
    : 'Enter guarda · Esc cancela';

  wrap.appendChild(input);
  wrap.appendChild(guide);

  let finished = false;
  const finish = (save, openVentaAfter = false) => {
    if (finished) return;
    finished = true;
    if (save) {
      const nextVal = Math.max(0, Number(input.value) || 0);
      if (nextVal !== currentVal) {
        prod[cleanField] = nextVal;
        lastEditedInvFlash = { codigo: prod.codigo, field: cleanField, until: Date.now() + 1800 };
        persistData();
        const label = cleanField === 'costo' ? 'Costo' : 'Venta';
        showInvStockFeedback(`✓ ${label} guardado (${prod.producto}: ${fmtMoney(nextVal)}) · Ganancia actualizada al instante`);
        showToast(`✓ ${label} guardado · Ganancia actualizada al instante`);
      } else {
        renderInventory();
      }
    } else {
      renderInventory();
    }

    if (openVentaAfter && cleanField === 'costo') {
      const scopeRoot = inMobileCards
        ? document.getElementById('inv-cards-list')
        : document.getElementById('inv-body');
      if (scopeRoot) {
        const nextBtn = Array.from(scopeRoot.querySelectorAll('button[data-inv-field="venta"]'))
          .find(b => b.dataset.invCode === prod.codigo);
        if (nextBtn) {
          startInlinePriceEdit(nextBtn, prod.codigo, 'venta');
        }
      }
    }
  };

  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      finish(true, false);
    } else if (ev.key === 'Tab' && !ev.shiftKey && cleanField === 'costo') {
      ev.preventDefault();
      finish(true, true);
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      finish(false, false);
    }
  });
  input.addEventListener('blur', () => finish(true, false));

  container.innerHTML = '';
  container.appendChild(wrap);
  input.focus();
  input.select();
}

/* --- CARGA RÁPIDA / LOTE INTELIGENTE DE STOCK --- */
function toggleInvVoiceBox() {
  invVoiceCollapsed = !invVoiceCollapsed;
  const body = document.getElementById('inv-voice-body');
  const chev = document.getElementById('inv-voice-chevron');
  const btn = document.getElementById('inv-voice-toggle-btn');
  if (body) body.style.display = invVoiceCollapsed ? 'none' : 'block';
  if (chev) chev.textContent = invVoiceCollapsed ? '▸' : '▾';
  if (btn) btn.setAttribute('aria-expanded', String(!invVoiceCollapsed));
}

function setupInvAudioDropzone() {
  const zone = document.getElementById('inv-audio-dropzone');
  if (!zone) return;

  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(evtName => {
    zone.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });

  zone.addEventListener('dragover', () => zone.classList.add('drag-over'));
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', (e) => {
    zone.classList.remove('drag-over');
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) {
      if (invVoiceCollapsed) toggleInvVoiceBox();
      processInvWhatsAppAudioFile(files[0]);
    }
  });
}

function handleInvAudioFileSelect(e) {
  const file = e.target.files && e.target.files[0];
  if (file) {
    if (invVoiceCollapsed) toggleInvVoiceBox();
    processInvWhatsAppAudioFile(file);
    e.target.value = '';
  }
}

function buildInvExtractionPrompt(extraText = '') {
  const invList = (db.inv || []).map(p => `${p.codigo}: ${p.producto} (Stock: ${p.stock}, Costo: $${Number(p.costo) || 0}, Venta: $${Number(p.venta) || 0})`).join('; ');
  return `Sos el asistente administrativo de inventario de Rapibarbe (insumos de barbería en Argentina).
Analizá este audio o texto de novedades de stock y convertilo en una lista de acciones individuales sobre el inventario.
${extraText ? `Texto recibido:\n"""\n${extraText}\n"""` : ''}

Inventario actual: [${invList}]

Reglas estrictas:
1. Cada acción debe tener "tipo" entre exactamente estos 4 valores:
   - "INGRESO": entra mercadería de un producto EXISTENTE (suma cantidad al stock actual).
   - "NUEVO": producto que NO existe en el inventario actual. Si el producto ya existe o es muy similar a uno del listado actual, NO uses "NUEVO": usá "INGRESO" (si suma mercadería) o "MODIFICAR" (si cambia costo, venta o stock exacto) con su "targetCodigo".
   - "MODIFICAR": cambia precio de costo, precio de venta, stock exacto o nombre de un producto existente.
   - "ELIMINAR": borra un producto del inventario existente.
2. Si existe coincidencia en el inventario actual, devolvé su código exacto en "targetCodigo" (ej: "ART-004").
3. Respondé únicamente JSON válido con esta estructura:
{
  "transcripcion": "texto breve de lo interpretado",
  "acciones": [
    {
      "tipo": "INGRESO | NUEVO | MODIFICAR | ELIMINAR",
      "targetCodigo": "ART-XXX o vacio si es NUEVO",
      "nombre": "NOMBRE DEL PRODUCTO",
      "cantidad": 0,
      "stock": null,
      "costo": null,
      "venta": null,
      "nota": "detalle corto opcional"
    }
  ]
}
Notas de campos:
- Para INGRESO: "cantidad" = unidades que entraron (>0), "costo" = null (salvo que informe costo), "venta" = null (salvo que informe nuevo precio de venta).
- Para NUEVO: "stock" = stock inicial (>=0), "costo" = precio de costo (>=0, o null si no se menciona), "venta" = precio de venta (>=0).
- Para MODIFICAR: "costo" = nuevo costo si se modifica (si no, null), "venta" = nuevo precio de venta si se modifica (si no, null), "stock" = nuevo stock exacto si se fija un stock exacto (si no, null), "nombre" = nombre actualizado o actual.
- Para ELIMINAR: "targetCodigo" y/o "nombre" del producto a borrar.`;
}

function processInvWhatsAppAudioFile(file) {
  if (!config.geminiKey) {
    showToast('Configurá tu Gemini API Key en "Nube & IA" para leer audios de WhatsApp.');
    switchTab('nube');
    return;
  }

  const dropHint = document.getElementById('inv-drop-hint-text');
  if (dropHint) dropHint.innerHTML = `⏳ Escuchando audio <strong>${escapeAttr(file.name)}</strong>...`;
  showToast('Analizando audio de stock con Gemini...');

  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const base64Data = reader.result.split(',')[1];
      const mimeType = getAudioMimeType(file);
      const prompt = buildInvExtractionPrompt();

      const parsed = await callGeminiWithFallback([
        { text: prompt },
        { inline_data: { mime_type: mimeType, data: base64Data } }
      ]);

      if (parsed.transcripcion) {
        const inputEl = document.getElementById('inv-voice-input');
        if (inputEl) inputEl.value = parsed.transcripcion;
      }

      const rawActions = Array.isArray(parsed)
        ? parsed
        : (Array.isArray(parsed.acciones) ? parsed.acciones : (Array.isArray(parsed.operaciones) ? parsed.operaciones : [parsed]));
      presentInvParsedActions(rawActions, 'audio');
      if (dropHint) dropHint.innerHTML = `✅ Audio procesado (${rawActions.length} ${rawActions.length === 1 ? 'acción' : 'acciones'})`;
    } catch (err) {
      console.error('Error Gemini Audio Stock:', err);
      if (dropHint) dropHint.innerHTML = `❌ Error IA: ${escapeAttr(err.message)}`;
      showToast(`Error IA: ${err.message}`);
    }
  };
  reader.readAsDataURL(file);
}

function startInvDictation() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    return showToast('Tu navegador no soporta dictado; usá el micrófono del teclado o subí el audio');
  }
  if (invVoiceCollapsed) toggleInvVoiceBox();

  const btn = document.getElementById('inv-btn-mic');
  const rec = new SpeechRecognition();
  rec.lang = 'es-AR';
  rec.interimResults = false;

  rec.onstart = () => {
    if (btn) { btn.classList.add('recording'); btn.textContent = '🔴 Escuchando...'; }
  };
  rec.onend = () => {
    if (btn) { btn.classList.remove('recording'); btn.textContent = '🎙️ Dictar'; }
  };
  rec.onresult = (e) => {
    const inputEl = document.getElementById('inv-voice-input');
    if (inputEl) inputEl.value = e.results[0][0].transcript;
    parseInvSmartCommand();
  };
  rec.start();
}

function normalizeInvActionType(tipo) {
  const t = stripAccents(String(tipo || '')).trim().toUpperCase();
  if (t.includes('ELIMIN') || t.includes('BORR') || t.includes('QUIT')) return 'ELIMINAR';
  if (t.includes('MODIF') || t.includes('ACTUAL') || t.includes('PRECIO') || t.includes('EDIT') || t.includes('CAMBI')) return 'MODIFICAR';
  if (t.includes('NUEV') || t.includes('ALTA') || t.includes('CREAR')) return 'NUEVO';
  return 'INGRESO';
}

function normalizeInvAction(raw) {
  let tipo = normalizeInvActionType(raw?.tipo);
  let targetCodigo = String(raw?.targetCodigo || raw?.codigo || '').trim().toUpperCase();
  let nombre = String(raw?.nombre || raw?.producto || '').trim().toUpperCase();
  let cantidad = raw?.cantidad !== undefined && raw?.cantidad !== null && raw?.cantidad !== '' ? Math.max(0, Math.round(Number(raw.cantidad) || 0)) : 0;
  let stock = raw?.stock !== undefined && raw?.stock !== null && raw?.stock !== '' ? Math.max(0, Math.round(Number(raw.stock) || 0)) : null;
  let costo = raw?.costo !== undefined && raw?.costo !== null && raw?.costo !== '' ? Math.max(0, Math.round(Number(raw.costo) || 0)) : null;
  const rawVenta = raw?.venta !== undefined ? raw.venta : raw?.precio;
  let precio = rawVenta !== undefined && rawVenta !== null && rawVenta !== '' ? Math.max(0, Math.round(Number(rawVenta) || 0)) : null;
  let duplicateWarning = '';

  let matched = null;
  if (targetCodigo) {
    matched = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === targetCodigo) || null;
  }

  if (tipo === 'NUEVO') {
    const existing = findExactInventoryMatch(nombre, targetCodigo);
    if (existing) {
      matched = existing;
      targetCodigo = existing.codigo;
      nombre = existing.producto;
      if (cantidad > 0 || (stock !== null && stock > 0)) {
        const addedQty = cantidad > 0 ? cantidad : stock;
        tipo = 'INGRESO';
        cantidad = addedQty;
        stock = null;
        duplicateWarning = `⚠️ "${existing.producto}" (${existing.codigo}) ya existe en stock. Convertido automáticamente a INGRESO (+${addedQty} u.) para evitar duplicado.`;
      } else {
        tipo = 'MODIFICAR';
        stock = Number(existing.stock) || 0;
        if (costo === null) costo = Number(existing.costo) || 0;
        if (precio === null) precio = Number(existing.venta) || 0;
        duplicateWarning = `⚠️ "${existing.producto}" (${existing.codigo}) ya existe en stock. Convertido automáticamente a MODIFICAR para evitar duplicado.`;
      }
    }
  } else {
    if (!matched && nombre) {
      matched = findBestInventoryMatch(nombre);
    }
    if (matched) {
      targetCodigo = matched.codigo;
      if (tipo !== 'MODIFICAR' || !nombre) {
        nombre = matched.producto;
      }
      if (tipo === 'MODIFICAR') {
        if (stock === null) stock = Number(matched.stock) || 0;
        if (costo === null) costo = Number(matched.costo) || 0;
        if (precio === null) precio = Number(matched.venta) || 0;
        if (!nombre) nombre = matched.producto;
      }
      if (tipo === 'INGRESO' && cantidad <= 0) {
        cantidad = stock !== null && stock > 0 ? stock : 1;
      }
    } else if (tipo === 'INGRESO') {
      if (cantidad <= 0) cantidad = stock !== null && stock > 0 ? stock : 1;
    }
  }

  return {
    _uid: raw?._uid || ('INVACT-' + (invBatchUidSeq++)),
    tipo,
    targetCodigo,
    nombre: nombre || (matched ? matched.producto : ''),
    cantidad: tipo === 'INGRESO' ? Math.max(1, cantidad || 1) : cantidad,
    stock: stock !== null ? stock : (tipo === 'NUEVO' ? 0 : null),
    costo: costo !== null ? costo : (tipo === 'NUEVO' ? 0 : null),
    precio: precio !== null ? precio : (tipo === 'NUEVO' ? 0 : null),
    foto: raw?.foto || '',
    nota: String(raw?.nota || '').trim(),
    duplicateWarning
  };
}

function extractInvCostoAndVentaFromText(rawText, preferCostoIfUnspecified = false) {
  let body = String(rawText || '');
  let costo = null;
  let venta = null;

  const costoMatch = body.match(/\b(?:precio\s+de\s+costo|costo)\s*(?:a|en|:|=)?\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)\b/i);
  if (costoMatch) {
    costo = parseArsAmount(costoMatch[1]);
    body = body.replace(costoMatch[0], ' ');
  }

  const ventaMatch = body.match(/\b(?:precio\s+de\s+venta|venta|precio)\s*(?:a|en|:|=)?\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)\b/i);
  if (ventaMatch) {
    venta = parseArsAmount(ventaMatch[1]);
    body = body.replace(ventaMatch[0], ' ');
  }

  const dollarMatch = body.match(/(?:\ba\b|\ben\b)?\s*\$\s*([\d.,]+(?:\s*(?:mil|k))?)/i);
  if (dollarMatch) {
    const val = parseArsAmount(dollarMatch[1]);
    if (preferCostoIfUnspecified && costo === null && venta === null) {
      costo = val;
    } else if (venta === null) {
      venta = val;
    } else if (costo === null) {
      costo = val;
    }
    body = body.replace(dollarMatch[0], ' ');
  }

  return { costo, venta, rest: body };
}

function splitInvClauses(text) {
  const src = String(text || '').trim();
  if (!src) return [];
  const rawLines = src.split(/\r?\n|;/).map(s => s.trim()).filter(Boolean);
  const out = [];
  rawLines.forEach(line => {
    const cleanLine = line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim();
    if (!cleanLine) return;
    // Separa por comas que no formen parte de decimales/miles ($8,500)
    const parts = cleanLine.split(/(?<!\d),\s*|\s*,\s+(?=[A-Za-zÁÉÍÓÚÑáéíóúñ+\d])/);
    parts.forEach(p => {
      const trimmed = p.trim();
      if (trimmed) out.push(trimmed);
    });
  });
  return out;
}

function parseInvCommandLocally(text) {
  const clauses = splitInvClauses(text);
  const actions = [];
  let hasUnparsed = false;

  for (const clause of clauses) {
    const clean = clause.trim();
    if (!clean) continue;

    // 1. ELIMINAR
    if (/^(?:eliminar|borrar|quitar|sacar|dar\s+de\s+baja)\b/i.test(clean)) {
      const target = clean.replace(/^(?:eliminar|borrar|quitar|sacar|dar\s+de\s+baja)\s*(?:producto|articulo|art[ií]culo)?\s*:?\s*/i, '').trim();
      const matched = findBestInventoryMatch(target);
      actions.push({
        tipo: 'ELIMINAR',
        targetCodigo: matched ? matched.codigo : (target.match(/\b(ART-\d+)\b/i)?.[1]?.toUpperCase() || ''),
        nombre: matched ? matched.producto : target.toUpperCase(),
        cantidad: 0,
        stock: null,
        costo: null,
        precio: null
      });
      continue;
    }

    // 2. PRODUCTO NUEVO
    if (/^(?:producto\s+nuevo|nuevo\s+producto|nuevo|agregar\s+producto|crear\s+producto|alta)\s*:?/i.test(clean)) {
      let body = clean.replace(/^(?:producto\s+nuevo|nuevo\s+producto|nuevo|agregar\s+producto|crear\s+producto|alta)\s*:?\s*/i, '').trim();
      let stock = 0;
      let codigo = '';

      const codeM = body.match(/\b(ART-\d+)\b/i);
      if (codeM) {
        codigo = codeM[1].toUpperCase();
        body = body.replace(codeM[0], ' ');
      }

      const stockExplicit = body.match(/\b(?:stock|cant(?:idad)?|unidades?|u\.?)\s*:?\s*(\d+)\b/i) || body.match(/\b(\d+)\s*x\b/i) || body.match(/\bx\s*(\d+)\b/i);
      if (stockExplicit) {
        stock = Math.max(0, Number(stockExplicit[1]) || 0);
        body = body.replace(stockExplicit[0], ' ');
      }

      const extracted = extractInvCostoAndVentaFromText(body, false);
      body = extracted.rest;
      const costo = extracted.costo !== null ? extracted.costo : 0;
      const precio = extracted.venta !== null ? extracted.venta : 0;

      const leadingQty = !stockExplicit ? body.match(/^(\d+)\s+(?=[a-zA-ZáéíóúñÁÉÍÓÚÑ])/) : null;
      if (leadingQty) {
        stock = Math.max(0, Number(leadingQty[1]) || 0);
        body = body.replace(leadingQty[0], ' ');
      }

      const nombre = body.replace(/[-–:|]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
      if (nombre) {
        actions.push({
          tipo: 'NUEVO',
          targetCodigo: codigo,
          nombre,
          cantidad: stock,
          stock,
          costo,
          precio
        });
        continue;
      }
    }

    // 3. MODIFICAR (costo, venta, stock exacto o renombrar)
    if (/^(?:subir|bajar|cambiar|modificar|actualizar|editar|poner|fijar|precio|costo|venta|stock\s+de)\b/i.test(clean)
      || /\b(?:nuevo\s+precio|a\s+\$?\s*\d|precio\s*:?\s*\$?\s*\d|costo\s*:?\s*\$?\s*\d|venta\s*:?\s*\$?\s*\d)\b/i.test(clean)) {
      const preferCosto = /\bcosto\b/i.test(clean) && !/\b(?:venta|precio)\b/i.test(clean);
      let body = clean
        .replace(/^(?:subir|bajar|cambiar|modificar|actualizar|editar|poner|fijar)\s+(?:el\s+|la\s+)?(?:(?:precio\s+de\s+|precio\s+)?(?:venta\s+|costo\s+)?(?:de\s+|del\s+)?|stock\s+(?:de\s+|del\s+)?)?/i, '')
        .trim();

      const extracted = extractInvCostoAndVentaFromText(body, preferCosto);
      body = extracted.rest;
      let costo = extracted.costo;
      let precio = extracted.venta;

      if (precio === null && costo === null) {
        const bareA = clean.match(/(?:subir|bajar|precio|costo)[^$\d]{1,40}\ba\s*\$?\s*([\d.,]+(?:\s*(?:mil|k))?)/i);
        if (bareA) {
          const val = parseArsAmount(bareA[1]);
          if (preferCosto) costo = val;
          else precio = val;
          body = body.replace(/\ba\s*\$?\s*[\d.,]+(?:\s*(?:mil|k))?/i, ' ');
        }
      }

      let stock = null;
      const stockM = body.match(/\b(?:stock|dejar\s+en|fijar\s+en)\s*(?:a|en|:)?\s*(\d+)\b/i);
      if (stockM) {
        stock = Math.max(0, Number(stockM[1]) || 0);
        body = body.replace(stockM[0], ' ');
      }

      const targetText = body.replace(/\b(?:a|en|de|del|el|la|precio|costo|venta|stock)\b/gi, ' ').replace(/\s+/g, ' ').trim();
      const matched = findBestInventoryMatch(targetText || clean);
      if (matched && (precio !== null || costo !== null || stock !== null)) {
        actions.push({
          tipo: 'MODIFICAR',
          targetCodigo: matched.codigo,
          nombre: matched.producto,
          cantidad: 0,
          stock: stock !== null ? stock : Number(matched.stock) || 0,
          costo: costo !== null ? costo : Number(matched.costo) || 0,
          precio: precio !== null ? precio : Number(matched.venta) || 0
        });
        continue;
      }
    }

    // 4. INGRESO (entraron 12 filos, sumar 6 cera, +10 navajas, 10x capa)
    const ingresoMatch = clean.match(/^(?:entraron|entr[oó]|ingresaron|ingres[oó]|sumar|agregar|llegaron|compra(?:mos)?|compr[eé]|\+)\s*(\d+)\s*(?:x\s*|u\.?\s*|unidades?\s*(?:de\s+)?)?(.+)$/i)
      || clean.match(/^(\d+)\s*(?:x\s*|u\.?\s*|unidades?\s*(?:de\s+)?)(.+)$/i);
    if (ingresoMatch) {
      const qty = Math.max(1, Number(ingresoMatch[1]) || 1);
      const extracted = extractInvCostoAndVentaFromText(ingresoMatch[2].trim(), false);
      const rest = extracted.rest.replace(/\s+/g, ' ').trim();
      const matched = findBestInventoryMatch(rest);
      actions.push({
        tipo: 'INGRESO',
        targetCodigo: matched ? matched.codigo : '',
        nombre: matched ? matched.producto : rest.toUpperCase(),
        cantidad: qty,
        stock: null,
        costo: extracted.costo,
        precio: extracted.venta
      });
      continue;
    }

    hasUnparsed = true;
  }

  return { actions, hasUnparsed };
}

async function parseInvSmartCommand() {
  const text = (document.getElementById('inv-voice-input')?.value || '').trim();
  if (!text) return showToast('Escribí o pegá una novedad de stock');

  const dropHint = document.getElementById('inv-drop-hint-text');
  const { actions: localActions, hasUnparsed } = parseInvCommandLocally(text);

  if (localActions.length > 0 && (!hasUnparsed || !config.geminiKey)) {
    presentInvParsedActions(localActions, 'local');
    if (dropHint) {
      dropHint.innerHTML = localActions.length === 1
        ? '⚡ 1 acción detectada: revisá y aplicá'
        : `📋 ${localActions.length} acciones detectadas: revisá y aplicá`;
    }
    return;
  }

  if (config.geminiKey) {
    const btn = document.getElementById('inv-btn-parse');
    const origText = btn ? btn.innerHTML : '✨ Interpretar Stock';
    if (btn) { btn.disabled = true; btn.innerHTML = '⏳ Analizando...'; }
    if (dropHint) dropHint.innerHTML = '⏳ Interpretando novedades con IA...';

    try {
      const prompt = buildInvExtractionPrompt(text);
      const parsed = await callGeminiWithFallback([{ text: prompt }]);
      const rawActions = Array.isArray(parsed)
        ? parsed
        : (Array.isArray(parsed.acciones) ? parsed.acciones : (Array.isArray(parsed.operaciones) ? parsed.operaciones : [parsed]));
      if (!rawActions.length) {
        showToast('No se detectaron acciones de stock');
      } else {
        presentInvParsedActions(rawActions, 'ia');
        if (dropHint) dropHint.innerHTML = `✅ ${rawActions.length} ${rawActions.length === 1 ? 'acción lista' : 'acciones listas'}`;
      }
    } catch (err) {
      console.error('Error Gemini Stock:', err);
      if (localActions.length > 0) {
        presentInvParsedActions(localActions, 'local');
        showToast('⚠️ Se aplicó análisis local (error IA)');
      } else {
        if (dropHint) dropHint.innerHTML = `❌ Error IA: ${escapeAttr(err.message)}`;
        showToast(`Error IA: ${err.message}`);
      }
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = origText; }
    }
  } else {
    showToast('No se pudo interpretar. Ej: "Entraron 12 filos Gillette, subir polvo a $8500"');
  }
}

function presentInvParsedActions(rawActions) {
  const normalized = (rawActions || []).map(normalizeInvAction).filter(a => a.nombre || a.targetCodigo);
  if (!normalized.length) {
    showToast('No se detectaron productos válidos');
    return;
  }
  if (normalized.length === 1) {
    closeInvBatchReview();
    showInvQuickSinglePreview(normalized[0]);
  } else {
    dismissInvQuickSinglePreview();
    renderInvBatchReview(normalized);
  }
}

function buildInvProductSelectOptions(selectedCode = '') {
  const sel = String(selectedCode || '').trim().toUpperCase();
  const opts = ['<option value="">-- Elegir producto existente --</option>'];
  (db.inv || []).forEach(p => {
    const code = String(p.codigo || '').trim().toUpperCase();
    opts.push(`<option value="${escapeAttr(code)}" ${code === sel ? 'selected' : ''}>${escapeAttr(p.codigo)} · ${escapeAttr(p.producto)} (Stock: ${p.stock} · ${fmtMoney(p.venta)})</option>`);
  });
  return opts.join('');
}

function showInvQuickSinglePreview(action) {
  const box = document.getElementById('inv-quick-single-preview');
  if (!box) return;
  invQuickSingleDraft = { ...action };
  box.style.display = 'flex';
  renderInvQuickSingleCard();
  showToast('⚡ 1 acción lista para confirmar');
}

function getInvActionProfitSummaryText(act) {
  if (!act || act.tipo === 'ELIMINAR') return '';
  const matched = act.targetCodigo ? (db.inv || []).find(p => p.codigo === act.targetCodigo) : null;
  const effCosto = act.costo !== null && act.costo !== undefined && act.costo !== ''
    ? Math.max(0, Number(act.costo) || 0)
    : (matched ? Math.max(0, Number(matched.costo) || 0) : 0);
  const effVenta = act.precio !== null && act.precio !== undefined && act.precio !== ''
    ? Math.max(0, Number(act.precio) || 0)
    : (matched ? Math.max(0, Number(matched.venta) || 0) : 0);

  const gan = effVenta - effCosto;
  const marginPct = calcInvMarginPct(effCosto, effVenta);
  const cls = gan > 0 ? 'text-green' : (gan < 0 ? 'text-red' : 'muted');
  const marginTxt = marginPct !== null ? ` (${marginPct > 0 ? '+' : ''}${marginPct}% margen)` : '';
  const warnTxt = gan < 0 ? ' · Estás perdiendo dinero en este ítem' : '';
  return `Lo que pagás: <strong>${fmtMoney(effCosto)}</strong> · Vendés: <strong>${fmtMoney(effVenta)}</strong> · Ganancia: <strong class="${cls}">${fmtInvProfit(gan)}${marginTxt}</strong>${warnTxt}`;
}

function renderInvQuickSingleCard() {
  const box = document.getElementById('inv-quick-single-preview');
  const act = invQuickSingleDraft;
  if (!box || !act) return;

  const isIngreso = act.tipo === 'INGRESO';
  const isNuevo = act.tipo === 'NUEVO';
  const isMod = act.tipo === 'MODIFICAR';
  const isDel = act.tipo === 'ELIMINAR';

  box.innerHTML = `
    <div class="quick-preview-top">
      <span class="kpi-badge badge-green">⚡ Acción Rápida de Stock</span>
      <button type="button" class="btn-icon" onclick="dismissInvQuickSinglePreview()" title="Cerrar">✕</button>
    </div>

    ${act.duplicateWarning ? `<div class="inv-batch-warn">${escapeAttr(act.duplicateWarning)}</div>` : ''}

    <div class="quick-preview-grid">
      <div class="quick-preview-field">
        <label for="inv-qs-tipo">Acción</label>
        <select id="inv-qs-tipo" onchange="updateInvQuickSingleField('tipo', this.value)">
          <option value="INGRESO" ${isIngreso ? 'selected' : ''}>📦 INGRESO (+ Stock)</option>
          <option value="NUEVO" ${isNuevo ? 'selected' : ''}>✨ NUEVO Producto</option>
          <option value="MODIFICAR" ${isMod ? 'selected' : ''}>✏️ MODIFICAR</option>
          <option value="ELIMINAR" ${isDel ? 'selected' : ''}>🗑 ELIMINAR</option>
        </select>
      </div>

      ${!isNuevo ? `
      <div class="quick-preview-field">
        <label for="inv-qs-target">Producto en Stock</label>
        <select id="inv-qs-target" onchange="updateInvQuickSingleField('targetCodigo', this.value)">
          ${buildInvProductSelectOptions(act.targetCodigo)}
        </select>
      </div>` : `
      <div class="quick-preview-field">
        <label for="inv-qs-codigo">Código (opcional)</label>
        <input type="text" id="inv-qs-codigo" value="${escapeAttr(act.targetCodigo || '')}" placeholder="Automático ART-XXX" oninput="updateInvQuickSingleField('targetCodigo', this.value)" />
      </div>`}

      ${(isNuevo || isMod) ? `
      <div class="quick-preview-field quick-preview-field-full">
        <label for="inv-qs-nombre">${isMod ? 'Nombre del producto' : 'Nombre del nuevo producto *'}</label>
        <input type="text" id="inv-qs-nombre" value="${escapeAttr(act.nombre || '')}" placeholder="Ej: CERA MATE" oninput="updateInvQuickSingleField('nombre', this.value)" />
      </div>` : ''}

      ${isIngreso ? `
      <div class="quick-preview-field">
        <label for="inv-qs-cantidad">Cantidad que entra (+)</label>
        <input type="number" id="inv-qs-cantidad" min="1" step="1" value="${act.cantidad || 1}" oninput="updateInvQuickSingleField('cantidad', this.value)" />
      </div>` : ''}

      ${(isNuevo || isMod) ? `
      <div class="quick-preview-field">
        <label for="inv-qs-stock">${isNuevo ? 'Stock inicial' : 'Stock exacto'}</label>
        <input type="number" id="inv-qs-stock" min="0" step="1" value="${act.stock !== null && act.stock !== undefined ? act.stock : 0}" oninput="updateInvQuickSingleField('stock', this.value)" />
      </div>` : ''}

      ${!isDel ? `
      <div class="quick-preview-field">
        <label for="inv-qs-costo">${isIngreso ? 'Costo (opcional)' : 'Lo que pagás · Costo ($)'}</label>
        <input type="number" id="inv-qs-costo" min="0" step="any" value="${act.costo !== null && act.costo !== undefined ? act.costo : ''}" placeholder="${isIngreso ? 'Mantener actual' : '0'}" oninput="updateInvQuickSingleField('costo', this.value)" />
      </div>
      <div class="quick-preview-field">
        <label for="inv-qs-precio">${isIngreso ? 'Venta (opcional)' : 'A cuánto lo vendés · Venta ($)'}</label>
        <input type="number" id="inv-qs-precio" min="0" step="any" value="${act.precio !== null && act.precio !== undefined ? act.precio : ''}" placeholder="${isIngreso ? 'Mantener actual' : '0'}" oninput="updateInvQuickSingleField('precio', this.value)" />
      </div>
      <div class="quick-preview-field quick-preview-field-full">
        <div id="inv-qs-profit-strip" class="field-hint-box" style="margin-top:0;">${getInvActionProfitSummaryText(act)}</div>
      </div>` : ''}

      ${!isDel ? `
      <div class="quick-preview-field quick-preview-field-full">
        <label>Foto del producto (opcional)</label>
        <div
          class="img-dropzone img-dropzone-compact ${act.foto ? 'img-dropzone-compact-has-photo' : ''}"
          role="button"
          tabindex="0"
          onclick="triggerChildFileInput(event, 'inv-qs-photo-input')"
          ondragenter="handleImageDropzoneDragOver(event, this)"
          ondragover="handleImageDropzoneDragOver(event, this)"
          ondragleave="handleImageDropzoneDragLeave(event, this)"
          ondrop="handleInvQuickSinglePhotoDrop(event)"
        >
          <input type="file" id="inv-qs-photo-input" accept="image/*" onchange="handleInvQuickSinglePhotoSelect(event)" hidden />
          ${act.foto ? `
            <div class="img-dropzone-compact-left">
              <img src="${act.foto}" class="inv-photo-mini" alt="Foto" onclick="event.stopPropagation(); openLightbox('${act._fullFoto || act.foto}')" />
              <div class="img-dropzone-text">
                <div class="img-dropzone-title">Foto lista</div>
                <div class="img-dropzone-sub">Arrastrá otra imagen encima para reemplazar</div>
              </div>
            </div>
            <div class="img-dropzone-preview-actions">
              <button type="button" class="btn-sm btn-ghost" onclick="event.stopPropagation(); document.getElementById('inv-qs-photo-input').click()">🔄 Cambiar</button>
              <button type="button" class="btn-sm btn-danger-outline" onclick="event.stopPropagation(); removeInvQuickSinglePhoto()">✕</button>
            </div>
          ` : `
            <div class="img-dropzone-content">
              <div class="img-dropzone-icon">📷</div>
              <div class="img-dropzone-text">
                <div class="img-dropzone-title">Tocá o arrastrá una foto aquí</div>
                <div class="img-dropzone-sub">También podés soltar la imagen en cualquier parte de esta tarjeta</div>
              </div>
            </div>
          `}
        </div>
      </div>` : ''}
    </div>

    <div class="quick-preview-actions">
      <button type="button" class="btn-primary" style="flex:1; padding:10px 14px;" onclick="confirmInvQuickSinglePreview()">✅ Confirmar y Aplicar al Stock</button>
    </div>
  `;

  if (!isDel) {
    box.ondragenter = (ev) => handleInvRowPhotoDragOver(ev, box);
    box.ondragover = (ev) => handleInvRowPhotoDragOver(ev, box);
    box.ondragleave = (ev) => handleInvRowPhotoDragLeave(ev, box);
    box.ondrop = (ev) => handleInvQuickSinglePhotoDrop(ev);
  } else {
    box.ondragenter = null;
    box.ondragover = null;
    box.ondragleave = null;
    box.ondrop = null;
  }
}

function updateInvQuickSingleField(field, value) {
  if (!invQuickSingleDraft) return;
  if (field === 'tipo') {
    invQuickSingleDraft.tipo = normalizeInvActionType(value);
    invQuickSingleDraft.duplicateWarning = '';
    if (invQuickSingleDraft.tipo === 'INGRESO' && (!invQuickSingleDraft.cantidad || invQuickSingleDraft.cantidad <= 0)) {
      invQuickSingleDraft.cantidad = 1;
    }
    if (invQuickSingleDraft.tipo === 'MODIFICAR' && invQuickSingleDraft.targetCodigo) {
      const m = db.inv.find(p => p.codigo === invQuickSingleDraft.targetCodigo);
      if (m) {
        if (invQuickSingleDraft.stock === null) invQuickSingleDraft.stock = Number(m.stock) || 0;
        if (invQuickSingleDraft.costo === null) invQuickSingleDraft.costo = Number(m.costo) || 0;
        if (invQuickSingleDraft.precio === null) invQuickSingleDraft.precio = Number(m.venta) || 0;
        if (!invQuickSingleDraft.nombre) invQuickSingleDraft.nombre = m.producto;
      }
    }
    renderInvQuickSingleCard();
    return;
  }
  if (field === 'targetCodigo') {
    invQuickSingleDraft.targetCodigo = String(value || '').trim().toUpperCase();
    if (invQuickSingleDraft.tipo !== 'NUEVO') {
      const m = db.inv.find(p => p.codigo === invQuickSingleDraft.targetCodigo);
      if (m) {
        invQuickSingleDraft.nombre = m.producto;
        if (invQuickSingleDraft.tipo === 'MODIFICAR') {
          invQuickSingleDraft.stock = Number(m.stock) || 0;
          invQuickSingleDraft.costo = Number(m.costo) || 0;
          invQuickSingleDraft.precio = Number(m.venta) || 0;
          renderInvQuickSingleCard();
          return;
        }
      }
    }
    const profitEl = document.getElementById('inv-qs-profit-strip');
    if (profitEl) profitEl.innerHTML = getInvActionProfitSummaryText(invQuickSingleDraft);
    return;
  }
  if (field === 'nombre') invQuickSingleDraft.nombre = String(value || '').toUpperCase();
  if (field === 'cantidad') invQuickSingleDraft.cantidad = Math.max(0, Math.round(Number(value) || 0));
  if (field === 'stock') invQuickSingleDraft.stock = value === '' ? null : Math.max(0, Math.round(Number(value) || 0));
  if (field === 'costo') invQuickSingleDraft.costo = value === '' ? null : Math.max(0, Math.round(Number(value) || 0));
  if (field === 'precio') invQuickSingleDraft.precio = value === '' ? null : Math.max(0, Math.round(Number(value) || 0));

  const profitEl = document.getElementById('inv-qs-profit-strip');
  if (profitEl) profitEl.innerHTML = getInvActionProfitSummaryText(invQuickSingleDraft);
}

async function applyInvQuickSinglePhotoFile(file) {
  if (!file || !invQuickSingleDraft) return false;
  if (!isImageFile(file)) {
    showToast('⚠️ Arrastrá un archivo de imagen válido');
    return false;
  }
  try {
    const { fullDataUrl, thumbDataUrl } = await processProductPhotoVariants(file);
    invQuickSingleDraft.foto = thumbDataUrl;
    invQuickSingleDraft._fullFoto = fullDataUrl;
    renderInvQuickSingleCard();
    showToast('📷 Foto adjuntada');
    return true;
  } catch (err) {
    showToast('Error procesando la foto');
    return false;
  }
}

async function handleInvQuickSinglePhotoSelect(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  await applyInvQuickSinglePhotoFile(file);
}

async function handleInvQuickSinglePhotoDrop(event) {
  event.preventDefault();
  event.stopPropagation();
  clearAllImageDragHighlights();
  const files = extractDroppedImageFiles(event);
  if (!files.length) return;
  await applyInvQuickSinglePhotoFile(files[0]);
}

function removeInvQuickSinglePhoto() {
  if (!invQuickSingleDraft) return;
  invQuickSingleDraft.foto = '';
  invQuickSingleDraft._fullFoto = '';
  renderInvQuickSingleCard();
}

function dismissInvQuickSinglePreview() {
  invQuickSingleDraft = null;
  const box = document.getElementById('inv-quick-single-preview');
  if (box) box.style.display = 'none';
}

function persistInvActionPhotoToIdb(codigo, act) {
  if (!codigo || !act) return null;
  const cleanCode = String(codigo).trim().toUpperCase();
  const full = act._fullFoto || act.foto || '';
  const thumb = (act._fullFoto ? act.foto : (act.thumb || (full.length <= 2800 ? full : ''))) || '';
  if (!full && !thumb) return null;
  const rec = { codigo: cleanCode, fullDataUrl: full || thumb, thumbDataUrl: thumb || full, updatedAt: Date.now() };
  invPhotoCache.set(cleanCode, rec);
  idbPut(MEDIA_STORE_PHOTOS, rec);
  enqueueMediaSync('INV::' + cleanCode, false);
  return rec;
}

function applySingleInvActionToDb(act) {
  const tipo = normalizeInvActionType(act.tipo);

  if (tipo === 'INGRESO') {
    const qty = Math.max(1, Math.round(Number(act.cantidad) || 0));
    const prod = (act.targetCodigo ? db.inv.find(p => p.codigo === act.targetCodigo) : null)
      || findExactInventoryMatch(act.nombre, act.targetCodigo)
      || findBestInventoryMatch(act.nombre);
    if (!prod) return { ok: false, reason: `No se encontró "${act.nombre || 'producto'}" para ingresar stock.` };
    prod.stock = (Number(prod.stock) || 0) + qty;
    if (act.costo !== null && act.costo !== undefined && act.costo !== '') {
      prod.costo = Math.max(0, Math.round(Number(act.costo) || 0));
    }
    if (act.precio !== null && act.precio !== undefined && act.precio !== '' && Number(act.precio) > 0) {
      prod.venta = Math.max(0, Math.round(Number(act.precio) || 0));
    }
    const rec = persistInvActionPhotoToIdb(prod.codigo, act);
    if (rec) {
      prod.hasPhoto = true;
      prod.thumb = rec.thumbDataUrl;
      delete prod.foto;
    }
    return { ok: true, msg: `+${qty} u. en ${prod.producto}` };
  }

  if (tipo === 'NUEVO') {
    const nombre = String(act.nombre || '').trim().toUpperCase();
    if (!nombre) return { ok: false, reason: 'Falta el nombre del nuevo producto.' };

    // Doble chequeo anti-duplicados antes de insertar
    const existing = findExactInventoryMatch(nombre, act.targetCodigo);
    if (existing) {
      const addQty = Math.max(0, Math.round(Number(act.cantidad || act.stock) || 0));
      existing.stock = (Number(existing.stock) || 0) + addQty;
      if (act.costo !== null && act.costo !== undefined && act.costo !== '' && Number(act.costo) > 0) {
        existing.costo = Math.max(0, Math.round(Number(act.costo) || 0));
      }
      if (act.precio !== null && act.precio !== undefined && act.precio !== '' && Number(act.precio) > 0) {
        existing.venta = Math.max(0, Math.round(Number(act.precio) || 0));
      }
      const rec = persistInvActionPhotoToIdb(existing.codigo, act);
      if (rec) {
        existing.hasPhoto = true;
        existing.thumb = rec.thumbDataUrl;
        delete existing.foto;
      }
      return { ok: true, msg: `Fusionado en ${existing.producto} (+${addQty} u.)` };
    }

    const code = (act.targetCodigo && !db.inv.some(p => p.codigo === act.targetCodigo))
      ? act.targetCodigo
      : getNextProductCode(db.inv);
    const stock = Math.max(0, Math.round(Number(act.stock ?? act.cantidad) || 0));
    const costo = Math.max(0, Math.round(Number(act.costo) || 0));
    const venta = Math.max(0, Math.round(Number(act.precio) || 0));
    const newItem = { id: generateFixedProductId(), codigo: code, producto: nombre, stock, costo, venta, updatedAt: Date.now() };
    const rec = persistInvActionPhotoToIdb(code, act);
    if (rec) {
      newItem.hasPhoto = true;
      newItem.thumb = rec.thumbDataUrl;
    }
    db.inv.unshift(newItem);
    return { ok: true, msg: `Creado ${nombre} (${code})` };
  }

  if (tipo === 'MODIFICAR') {
    const prod = (act.targetCodigo ? db.inv.find(p => p.codigo === act.targetCodigo) : null)
      || findExactInventoryMatch(act.nombre, act.targetCodigo)
      || findBestInventoryMatch(act.nombre);
    if (!prod) return { ok: false, reason: `No se encontró "${act.nombre || 'producto'}" para modificar.` };
    if (act.nombre && String(act.nombre).trim()) {
      prod.producto = String(act.nombre).trim().toUpperCase();
    }
    if (act.stock !== null && act.stock !== undefined && act.stock !== '') {
      prod.stock = Math.max(0, Math.round(Number(act.stock) || 0));
    }
    if (act.costo !== null && act.costo !== undefined && act.costo !== '') {
      prod.costo = Math.max(0, Math.round(Number(act.costo) || 0));
    }
    if (act.precio !== null && act.precio !== undefined && act.precio !== '') {
      prod.venta = Math.max(0, Math.round(Number(act.precio) || 0));
    }
    const rec = persistInvActionPhotoToIdb(prod.codigo, act);
    if (rec) {
      prod.hasPhoto = true;
      prod.thumb = rec.thumbDataUrl;
      delete prod.foto;
    }
    return { ok: true, msg: `Actualizado ${prod.producto}` };
  }

  if (tipo === 'ELIMINAR') {
    const prod = (act.targetCodigo ? db.inv.find(p => p.codigo === act.targetCodigo) : null)
      || findExactInventoryMatch(act.nombre, act.targetCodigo)
      || findBestInventoryMatch(act.nombre);
    if (!prod) return { ok: false, reason: `No se encontró "${act.nombre || act.targetCodigo || 'producto'}" para eliminar.` };
    const moved = moveProductToTrash(prod.codigo);
    if (!moved) return { ok: false, reason: `No se pudo mover "${prod.producto}" a la papelera.` };
    return { ok: true, msg: `Enviado a papelera: ${prod.producto}` };
  }

  return { ok: false, reason: 'Acción no reconocida' };
}

async function confirmInvQuickSinglePreview() {
  if (!invQuickSingleDraft) return;
  const execConfirm = async () => {
    const res = applySingleInvActionToDb(invQuickSingleDraft);
    if (!res.ok) {
      showToast(`⚠️ ${res.reason}`);
      return;
    }
    dismissInvQuickSinglePreview();
    const voiceEl = document.getElementById('inv-voice-input');
    if (voiceEl) voiceEl.value = '';
    const hintEl = document.getElementById('inv-drop-hint-text');
    if (hintEl) hintEl.textContent = 'Ingresá stock, cambiá precios, creá productos o eliminá (con detección anti-duplicados)';
    await persistData();
    showInvStockFeedback(`✅ ${res.msg}`);
    showToast(`✅ ${res.msg}`);
  };

  if (normalizeInvActionType(invQuickSingleDraft.tipo) === 'ELIMINAR') {
    const prod = (invQuickSingleDraft.targetCodigo ? db.inv.find(p => p.codigo === invQuickSingleDraft.targetCodigo) : null)
      || findExactInventoryMatch(invQuickSingleDraft.nombre, invQuickSingleDraft.targetCodigo)
      || findBestInventoryMatch(invQuickSingleDraft.nombre);
    openTrashConfirmModal({
      typeLabel: '📦 Artículo de Stock',
      itemTitle: prod ? `${prod.producto} (${prod.codigo})` : (invQuickSingleDraft.nombre || invQuickSingleDraft.targetCodigo || 'Artículo'),
      itemSub: prod ? `Stock actual: ${prod.stock} · Venta: ${fmtMoney(prod.venta)}` : '',
      question: '¿Estás seguro de borrar este artículo y ponerlo en la papelera?',
      onConfirm: execConfirm
    });
    return;
  }

  await execConfirm();
}

function renderInvBatchReview(actions) {
  invPendingBatchOps = (actions || []).map(a => ({ ...a, _uid: a._uid || ('INVACT-' + (invBatchUidSeq++)) }));
  const box = document.getElementById('inv-batch-review-container');
  if (!box) return;

  if (!invPendingBatchOps.length) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }

  box.style.display = 'block';
  box.innerHTML = `
    <div style="background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.45); border-radius:14px; padding:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px;">
        <strong style="color:#6ee7b7; font-size:13px;">📋 Lote de Stock: ${invPendingBatchOps.length} acciones</strong>
        <button type="button" class="btn-icon" onclick="closeInvBatchReview()" title="Cancelar lote">✕</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:8px; max-height:460px; overflow-y:auto; padding-right:2px;">
        ${invPendingBatchOps.map(act => renderInvBatchCardHtml(act)).join('')}
      </div>
      <button type="button" class="btn-primary btn-full" style="margin-top:12px;" onclick="applyAllInvBatchActions()">✅ Confirmar y Aplicar al Stock (${invPendingBatchOps.length})</button>
    </div>
  `;
  showToast(`📋 ${invPendingBatchOps.length} acciones de stock listas`);
}

function renderInvBatchCardHtml(act) {
  const uid = act._uid;
  const isIngreso = act.tipo === 'INGRESO';
  const isNuevo = act.tipo === 'NUEVO';
  const isMod = act.tipo === 'MODIFICAR';
  const isDel = act.tipo === 'ELIMINAR';

  return `
    <div class="batch-card" data-inv-batch-uid="${uid}" ${!isDel ? `ondragenter="handleInvRowPhotoDragOver(event, this)" ondragover="handleInvRowPhotoDragOver(event, this)" ondragleave="handleInvRowPhotoDragLeave(event, this)" ondrop="handleInvBatchPhotoDrop(event, '${uid}')"` : ''}>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
        <select onchange="updateInvBatchField('${uid}', 'tipo', this.value)" style="padding:5px 8px; font-size:11.5px; font-weight:700; width:auto;">
          <option value="INGRESO" ${isIngreso ? 'selected' : ''}>📦 INGRESO (+)</option>
          <option value="NUEVO" ${isNuevo ? 'selected' : ''}>✨ NUEVO</option>
          <option value="MODIFICAR" ${isMod ? 'selected' : ''}>✏️ MODIFICAR</option>
          <option value="ELIMINAR" ${isDel ? 'selected' : ''}>🗑 ELIMINAR</option>
        </select>
        <button type="button" class="btn-icon btn-icon-del" onclick="removeInvBatchItem('${uid}')" style="font-size:14px; margin-left:auto;" title="Quitar">🗑</button>
      </div>

      ${act.duplicateWarning ? `<div class="inv-batch-warn">${escapeAttr(act.duplicateWarning)}</div>` : ''}

      ${!isNuevo ? `
      <select onchange="updateInvBatchField('${uid}', 'targetCodigo', this.value)" style="padding:6px 8px; font-size:12px; width:100%;">
        ${buildInvProductSelectOptions(act.targetCodigo)}
      </select>` : ''}

      ${(isNuevo || isMod) ? `
      <input type="text" value="${escapeAttr(act.nombre || '')}" placeholder="Nombre del producto" oninput="updateInvBatchField('${uid}', 'nombre', this.value)" style="padding:6px 9px; font-size:12.5px; font-weight:700; width:100%;" />` : ''}

      <div class="inv-batch-card-row" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        ${isIngreso ? `
        <div style="flex:1; min-width:95px;">
          <label style="font-size:10.5px; color:#93c5fd; display:block; margin-bottom:2px;">Cantidad (+)</label>
          <input type="number" min="1" step="1" value="${act.cantidad || 1}" oninput="updateInvBatchField('${uid}', 'cantidad', this.value)" style="padding:6px 8px; font-size:12.5px; font-weight:700;" />
        </div>` : ''}

        ${(isNuevo || isMod) ? `
        <div style="flex:1; min-width:95px;">
          <label style="font-size:10.5px; color:#93c5fd; display:block; margin-bottom:2px;">${isNuevo ? 'Stock inicial' : 'Stock exacto'}</label>
          <input type="number" min="0" step="1" value="${act.stock !== null && act.stock !== undefined ? act.stock : 0}" oninput="updateInvBatchField('${uid}', 'stock', this.value)" style="padding:6px 8px; font-size:12.5px; font-weight:700;" />
        </div>` : ''}

        ${!isDel ? `
        <div style="flex:1; min-width:95px;">
          <label style="font-size:10.5px; color:#93c5fd; display:block; margin-bottom:2px;">${isIngreso ? 'Costo (opc.)' : 'Costo ($)'}</label>
          <input type="number" min="0" step="any" value="${act.costo !== null && act.costo !== undefined ? act.costo : ''}" placeholder="${isIngreso ? 'Actual' : '0'}" oninput="updateInvBatchField('${uid}', 'costo', this.value)" style="padding:6px 8px; font-size:12.5px; font-weight:700;" />
        </div>
        <div style="flex:1; min-width:95px;">
          <label style="font-size:10.5px; color:#93c5fd; display:block; margin-bottom:2px;">${isIngreso ? 'Venta (opc.)' : 'Venta ($)'}</label>
          <input type="number" min="0" step="any" value="${act.precio !== null && act.precio !== undefined ? act.precio : ''}" placeholder="${isIngreso ? 'Actual' : '0'}" oninput="updateInvBatchField('${uid}', 'precio', this.value)" style="padding:6px 8px; font-size:12.5px; font-weight:700;" />
        </div>` : ''}
      </div>

      ${!isDel ? `
      <div class="field-hint-box" style="margin-top:2px; font-size:11.5px;" data-inv-batch-profit="${uid}">${getInvActionProfitSummaryText(act)}</div>
      <div
        class="img-dropzone img-dropzone-compact ${act.foto ? 'img-dropzone-compact-has-photo' : ''}"
        role="button"
        tabindex="0"
        onclick="triggerChildFileInput(event, 'inv-batch-photo-input-${uid}')"
        ondragenter="handleImageDropzoneDragOver(event, this)"
        ondragover="handleImageDropzoneDragOver(event, this)"
        ondragleave="handleImageDropzoneDragLeave(event, this)"
        ondrop="handleInvBatchPhotoDrop(event, '${uid}')"
      >
        <input type="file" id="inv-batch-photo-input-${uid}" accept="image/*" onchange="handleInvBatchPhotoSelect(event, '${uid}')" hidden />
        ${act.foto ? `
          <div class="img-dropzone-compact-left">
            <img src="${act.foto}" class="inv-photo-mini" alt="Foto" onclick="event.stopPropagation(); openLightbox('${act._fullFoto || act.foto}')" />
            <div class="img-dropzone-text">
              <div class="img-dropzone-title">Foto lista</div>
              <div class="img-dropzone-sub">Arrastrá otra encima para reemplazar</div>
            </div>
          </div>
          <div class="img-dropzone-preview-actions">
            <button type="button" class="btn-sm btn-ghost" onclick="event.stopPropagation(); document.getElementById('inv-batch-photo-input-${uid}').click()">🔄 Cambiar</button>
            <button type="button" class="btn-sm btn-danger-outline" onclick="event.stopPropagation(); removeInvBatchPhoto('${uid}')">✕</button>
          </div>
        ` : `
          <div class="img-dropzone-content">
            <div class="img-dropzone-icon">📷</div>
            <div class="img-dropzone-text">
              <div class="img-dropzone-title">Tocá o arrastrá una foto aquí</div>
              <div class="img-dropzone-sub">También podés soltarla en cualquier parte de esta tarjeta</div>
            </div>
          </div>
        `}
      </div>` : ''}
    </div>
  `;
}

function updateInvBatchField(uid, field, value) {
  const act = invPendingBatchOps.find(x => x._uid === uid);
  if (!act) return;
  if (field === 'tipo') {
    act.tipo = normalizeInvActionType(value);
    act.duplicateWarning = '';
    if (act.tipo === 'INGRESO' && (!act.cantidad || act.cantidad <= 0)) act.cantidad = 1;
    if (act.tipo === 'MODIFICAR' && act.targetCodigo) {
      const m = db.inv.find(p => p.codigo === act.targetCodigo);
      if (m) {
        if (act.stock === null) act.stock = Number(m.stock) || 0;
        if (act.costo === null) act.costo = Number(m.costo) || 0;
        if (act.precio === null) act.precio = Number(m.venta) || 0;
        if (!act.nombre) act.nombre = m.producto;
      }
    }
    renderInvBatchReview(invPendingBatchOps);
    return;
  }
  if (field === 'targetCodigo') {
    act.targetCodigo = String(value || '').trim().toUpperCase();
    const m = db.inv.find(p => p.codigo === act.targetCodigo);
    if (m) {
      act.nombre = m.producto;
      if (act.tipo === 'MODIFICAR') {
        act.stock = Number(m.stock) || 0;
        act.costo = Number(m.costo) || 0;
        act.precio = Number(m.venta) || 0;
        renderInvBatchReview(invPendingBatchOps);
        return;
      }
    }
    const strip = document.querySelector(`[data-inv-batch-profit="${uid}"]`);
    if (strip) strip.innerHTML = getInvActionProfitSummaryText(act);
    return;
  }
  if (field === 'nombre') act.nombre = String(value || '').toUpperCase();
  if (field === 'cantidad') act.cantidad = Math.max(0, Math.round(Number(value) || 0));
  if (field === 'stock') act.stock = value === '' ? null : Math.max(0, Math.round(Number(value) || 0));
  if (field === 'costo') act.costo = value === '' ? null : Math.max(0, Math.round(Number(value) || 0));
  if (field === 'precio') act.precio = value === '' ? null : Math.max(0, Math.round(Number(value) || 0));

  const strip = document.querySelector(`[data-inv-batch-profit="${uid}"]`);
  if (strip) strip.innerHTML = getInvActionProfitSummaryText(act);
}

async function applyInvBatchPhotoFile(file, uid) {
  const act = invPendingBatchOps.find(x => x._uid === uid);
  if (!file || !act) return false;
  if (!isImageFile(file)) {
    showToast('⚠️ Arrastrá un archivo de imagen válido');
    return false;
  }
  try {
    const { fullDataUrl, thumbDataUrl } = await processProductPhotoVariants(file);
    act.foto = thumbDataUrl;
    act._fullFoto = fullDataUrl;
    renderInvBatchReview(invPendingBatchOps);
    showToast('📷 Foto adjuntada');
    return true;
  } catch (err) {
    showToast('Error procesando la foto');
    return false;
  }
}

async function handleInvBatchPhotoSelect(event, uid) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  await applyInvBatchPhotoFile(file, uid);
}

async function handleInvBatchPhotoDrop(event, uid) {
  event.preventDefault();
  event.stopPropagation();
  clearAllImageDragHighlights();
  const files = extractDroppedImageFiles(event);
  if (!files.length) return;
  await applyInvBatchPhotoFile(files[0], uid);
}

function removeInvBatchPhoto(uid) {
  const act = invPendingBatchOps.find(x => x._uid === uid);
  if (!act) return;
  act.foto = '';
  act._fullFoto = '';
  renderInvBatchReview(invPendingBatchOps);
}

function removeInvBatchItem(uid) {
  invPendingBatchOps = invPendingBatchOps.filter(x => x._uid !== uid);
  renderInvBatchReview(invPendingBatchOps);
}

function closeInvBatchReview() {
  invPendingBatchOps = [];
  const box = document.getElementById('inv-batch-review-container');
  if (box) {
    box.style.display = 'none';
    box.innerHTML = '';
  }
}

async function applyAllInvBatchActions() {
  if (!invPendingBatchOps.length) return;
  const execBatch = async () => {
    let okCount = 0;
    const errors = [];

    for (const act of invPendingBatchOps) {
      const res = applySingleInvActionToDb(act);
      if (res.ok) okCount++;
      else errors.push(res.reason);
    }

    if (okCount > 0) {
      closeInvBatchReview();
      const voiceEl = document.getElementById('inv-voice-input');
      if (voiceEl) voiceEl.value = '';
      const hintEl = document.getElementById('inv-drop-hint-text');
      if (hintEl) hintEl.textContent = 'Ingresá stock, cambiá precios, creá productos o eliminá (con detección anti-duplicados)';
      await persistData();
      const msg = errors.length
        ? `✅ ${okCount} acciones aplicadas (${errors.length} sin coincidencia)`
        : `✅ ${okCount} cambios aplicados al stock`;
      showInvStockFeedback(msg);
      showToast(msg);
    } else {
      showToast(`⚠️ ${errors[0] || 'No se pudo aplicar ninguna acción'}`);
    }
  };

  const deleteOps = invPendingBatchOps.filter(a => normalizeInvActionType(a.tipo) === 'ELIMINAR');
  if (deleteOps.length > 0) {
    const names = deleteOps.map(a => a.nombre || a.targetCodigo || 'Artículo').slice(0, 4).join(', ');
    openTrashConfirmModal({
      typeLabel: `📦 Lote con ${deleteOps.length} eliminación(es)`,
      itemTitle: deleteOps.length > 4 ? `${names} y ${deleteOps.length - 4} más` : names,
      itemSub: `Total de acciones en el lote: ${invPendingBatchOps.length}`,
      question: '¿Estás seguro de borrar los artículos marcados y ponerlos en la papelera?',
      onConfirm: execBatch
    });
    return;
  }

  await execBatch();
}

/* --- IMPORTADOR / REEMPLAZO MASIVO ANTI-DUPLICADOS --- */
function sanitizeProductCodeForFirestore(rawCode) {
  const cleaned = stripAccents(String(rawCode || ''))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');
  return cleaned.slice(0, 120);
}

function parseCleanMoneyOrNull(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.max(0, Math.round(val)) : null;
  }
  const raw = String(val).trim();
  if (!raw) return null;
  let cleaned = raw
    .replace(/(?:ARS|USD|US\$|\$)/gi, '')
    .replace(/\s+/g, '');
  // Quitar letras/unidades sueltas que no formen parte de números
  cleaned = cleaned.replace(/[^0-9.,-]/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return null;

  let num;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    // Formato AR/EU: 1.200.000 o 1.200,50
    num = Number(cleaned.replace(/\./g, '').replace(',', '.'));
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    // Formato US: 1,200,000 o 1,200.50
    num = Number(cleaned.replace(/,/g, ''));
  } else if (/^-?\d+\.\d{3}$/.test(cleaned)) {
    // Ej: 12.500 -> miles
    num = Number(cleaned.replace(/\./g, ''));
  } else if (/^-?\d+,\d{3}$/.test(cleaned)) {
    // Ej: 12,500 -> miles
    num = Number(cleaned.replace(/,/g, ''));
  } else {
    num = Number(cleaned.replace(/,/g, '.'));
  }
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : null;
}

function parseCleanStockOrNull(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.round(val) : null;
  }
  const raw = String(val).trim();
  if (!raw) return null;
  let cleaned = raw
    .replace(/(?:u\.?|unid(?:ades)?|pcs?|cant\.?|stock|\$)/gi, '')
    .replace(/\s+/g, '')
    .replace(/[^0-9.,-]/g, '');
  if (!cleaned || !/\d/.test(cleaned)) return null;

  let num;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    num = Number(cleaned.replace(/\./g, '').replace(',', '.'));
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    num = Number(cleaned.replace(/,/g, ''));
  } else {
    num = Number(cleaned.replace(/,/g, '.'));
  }
  return Number.isFinite(num) ? Math.round(num) : null;
}

function parseBulkInventoryLine(line) {
  const clean = String(line || '').replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim();
  if (!clean) return null;

  // Ignorar cabeceras CSV/TSV típicas
  if (/^(?:c[oó]digo|sku|code|id_sistema|art[ií]culo)[,;|\t]\s*(?:producto|nombre|descripci[oó]n)/i.test(clean)
    || /^(?:producto|nombre)[,;|\t]\s*(?:stock|cantidad)/i.test(clean)) {
    return null;
  }

  // Formato delimitado por |, ;, tab o CSV con >= 2 columnas
  let delim = null;
  if (clean.includes('|')) delim = '|';
  else if (clean.includes('\t')) delim = '\t';
  else if (clean.includes(';')) delim = ';';
  else if ((clean.match(/,/g) || []).length >= 2) delim = ',';

  if (delim) {
    const cols = clean.split(delim).map(c => c.trim());
    while (cols.length > 0 && cols[cols.length - 1] === '') cols.pop();
    if (cols.length >= 2) {
      let codigo = '';
      let stock = null;
      let costo = null;
      let venta = null;
      let startIdx = 0;

      const firstColNorm = cols[0].replace(/^["']|["']$/g, '').trim();
      if (/^(?:ART-\d+|CMB-\d+|[A-Z]{2,6}[-_][A-Z0-9_-]+)$/i.test(firstColNorm)) {
        codigo = sanitizeProductCodeForFirestore(firstColNorm);
        startIdx = 1;
      }
      const producto = (cols[startIdx] || '').replace(/^["']|["']$/g, '').trim().toUpperCase();
      if (/^(?:PRODUCTO|NOMBRE|ARTICULO)$/i.test(stripAccents(producto)) && startIdx <= 1) {
        return null;
      }
      const restCols = cols.slice(startIdx + 1);
      if (restCols.length === 1) {
        if (restCols[0].includes('$')) venta = parseCleanMoneyOrNull(restCols[0]);
        else stock = parseCleanStockOrNull(restCols[0]);
      } else if (restCols.length === 2) {
        stock = parseCleanStockOrNull(restCols[0]);
        venta = parseCleanMoneyOrNull(restCols[1]);
      } else if (restCols.length >= 3) {
        // Producto | Stock | Costo | Venta (compatible con listas de 4 o 5 cols con código)
        stock = parseCleanStockOrNull(restCols[0]);
        costo = parseCleanMoneyOrNull(restCols[1]);
        venta = parseCleanMoneyOrNull(restCols[2]);
      }
      if (stock !== null && stock < 0) stock = 0;
      if (producto) return { codigo, producto, stock, costo, venta };
    }
  }

  // Formato texto libre: "10x Capa Barbería costo $4000 venta $8000", "10x Capa Barbería $8000", etc.
  let work = clean;
  let codigo = '';
  let stock = 0;

  const codeM = work.match(/\b((?:ART|CMB)-\d+)\b/i);
  if (codeM) {
    codigo = sanitizeProductCodeForFirestore(codeM[1]);
    work = work.replace(codeM[0], ' ');
  }

  const extracted = extractInvCostoAndVentaFromText(work, false);
  work = extracted.rest;
  const costo = extracted.costo;
  let venta = extracted.venta !== null ? extracted.venta : null;

  const frontQty = work.match(/^(\d+)\s*(?:x\s*|u\.?\s*)?(.+)$/i);
  if (frontQty) {
    stock = Math.max(0, Number(frontQty[1]) || 0);
    work = frontQty[2];
  } else {
    const explicitStock = work.match(/\b(?:stock|cant(?:idad)?)\s*:?\s*(\d+)\b/i) || work.match(/\bx\s*(\d+)\b/i);
    if (explicitStock) {
      stock = Math.max(0, Number(explicitStock[1]) || 0);
      work = work.replace(explicitStock[0], ' ');
    }
  }

  if (venta === null) {
    const trailingNum = work.match(/\s+(\d{3,})$/);
    if (trailingNum) {
      venta = Math.round(Number(trailingNum[1]) || 0);
      work = work.slice(0, trailingNum.index);
    }
  }

  const producto = work.replace(/[-–:|]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!producto) return null;
  return { codigo, producto, stock, costo, venta };
}

function parseBulkInventoryText(rawText) {
  const src = String(rawText || '').trim();
  if (!src) return { items: [], duplicatesCollapsed: 0 };

  let rawItems = [];
  if (src.startsWith('[') || src.startsWith('{')) {
    try {
      const json = JSON.parse(src);
      const arr = Array.isArray(json) ? json : (Array.isArray(json.inv) ? json.inv : (Array.isArray(json.productos) ? json.productos : []));
      rawItems = arr.map(it => ({
        codigo: sanitizeProductCodeForFirestore(it.codigo || ''),
        producto: String(it.producto || it.nombre || '').trim().toUpperCase(),
        aliases: normalizeAliasList(it.aliases || it.etiquetas || []),
        stock: parseCleanStockOrNull(it.stock ?? it.cantidad),
        costo: parseCleanMoneyOrNull(it.costo),
        venta: parseCleanMoneyOrNull(it.venta ?? it.precio),
        foto: it.foto || ''
      })).filter(it => it.producto);
    } catch (e) {
      rawItems = [];
    }
  }

  if (!rawItems.length) {
    const lines = src.split(/\r?\n/);
    for (const line of lines) {
      const parsed = parseBulkInventoryLine(line);
      if (parsed) rawItems.push(parsed);
    }
  }

  // Deduplicación interna por código o nombre normalizado (suma stocks y conserva último precio/costo/código válido)
  const dedupMap = new Map();
  let duplicatesCollapsed = 0;

  rawItems.forEach(item => {
    const normCode = sanitizeProductCodeForFirestore(item.codigo);
    const normName = normalizarTexto(item.producto) || normalizeProductName(item.producto);
    const key = normCode ? `CODE::${normCode}` : (normName ? `NAME::${normName}` : '');
    if (!key) return;
    if (dedupMap.has(key)) {
      duplicatesCollapsed++;
      const prev = dedupMap.get(key);
      if (item.stock !== null && item.stock !== undefined) {
        prev.stock = (Number(prev.stock) || 0) + Math.max(0, Number(item.stock) || 0);
      }
      if (item.costo !== null && item.costo !== undefined) prev.costo = item.costo;
      if (item.venta !== null && item.venta !== undefined && item.venta > 0) prev.venta = item.venta;
      if (Array.isArray(item.aliases) && item.aliases.length) {
        prev.aliases = normalizeAliasList([...(prev.aliases || []), ...item.aliases], prev.producto);
      }
      if (normCode) prev.codigo = normCode;
      if (item.foto) prev.foto = item.foto;
    } else {
      dedupMap.set(key, {
        ...item,
        aliases: normalizeAliasList(item.aliases || [], item.producto),
        codigo: normCode,
        stock: (item.stock !== null && item.stock !== undefined) ? Math.max(0, Number(item.stock) || 0) : null
      });
    }
  });

  return { items: Array.from(dedupMap.values()), duplicatesCollapsed };
}

let pendingBulkImportSourceLabel = '';
let pendingBulkImportRawItems = null;

function downloadPreImportJsonBackup(fileName = 'importacion.xlsx') {
  const backupSnapshot = {
    savedAt: Date.now(),
    fileName,
    db: JSON.parse(JSON.stringify(db))
  };
  try {
    localStorage.setItem(RAPIBARBE_PRE_IMPORT_BACKUP_KEY, JSON.stringify(backupSnapshot));
  } catch (e) {
    console.warn('No se pudo guardar snapshot pre-importación en localStorage:', e);
  }
  const blob = new Blob([JSON.stringify(backupSnapshot.db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rapibarbe_PreImport_Backup_${todayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function savePreImportSnapshotOnly(fileName = 'importacion.xlsx') {
  const backupSnapshot = {
    savedAt: Date.now(),
    fileName,
    db: JSON.parse(JSON.stringify(db))
  };
  try {
    localStorage.setItem(RAPIBARBE_PRE_IMPORT_BACKUP_KEY, JSON.stringify(backupSnapshot));
  } catch (e) {
    console.warn('No se pudo guardar snapshot pre-importación en localStorage:', e);
  }
}

async function preserveInventoryPhotoForEntry(entry, oldMatch, nextCode, nowTs) {
  if (!entry || !oldMatch) return;
  const oldCode = String(oldMatch.codigo || '').trim().toUpperCase();
  const cachedOld = invPhotoCache.get(oldCode) || await idbGet(MEDIA_STORE_PHOTOS, oldCode);
  if (cachedOld) {
    if (oldCode && oldCode !== nextCode) {
      const movedRec = { ...cachedOld, codigo: nextCode, updatedAt: nowTs };
      invPhotoCache.set(nextCode, movedRec);
      await idbPut(MEDIA_STORE_PHOTOS, movedRec);
      enqueueMediaSync('INV::' + nextCode, false);
    }
    entry.hasPhoto = true;
    if (cachedOld.thumbDataUrl) entry.thumb = cachedOld.thumbDataUrl;
  } else if (oldMatch.hasPhoto || oldMatch.thumb) {
    entry.hasPhoto = Boolean(oldMatch.hasPhoto);
    if (oldMatch.thumb) entry.thumb = oldMatch.thumb;
  }
  if (oldMatch.photoUrl) {
    entry.photoUrl = oldMatch.photoUrl;
  }
}

function queueInventoryCloudDeletes(removedItems, nextInv, nowTs = Date.now()) {
  if (!Array.isArray(removedItems) || !removedItems.length) return 0;
  const keptIds = new Set(
    (nextInv || []).map(p => String(p?.id || '').trim()).filter(Boolean)
  );
  const keptCodes = new Set(
    (nextInv || []).map(p => String(p?.codigo || '').trim().toUpperCase()).filter(Boolean)
  );
  let queued = 0;
  removedItems.forEach(oldItem => {
    if (!oldItem) return;
    const oldId = String(oldItem.id || '').trim();
    const oldCode = String(oldItem.codigo || '').trim().toUpperCase();
    const deleteDocId = oldId || oldCode;
    if (!deleteDocId) return;
    if (oldId && keptIds.has(oldId)) return;
    if (!oldId && oldCode && keptCodes.has(oldCode)) return;
    if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.queueDelete === 'function') {
      window.RapibarbeFirebase.queueDelete('inv', deleteDocId, nowTs);
      queued++;
    }
    if (oldCode && !keptCodes.has(oldCode)) {
      invPhotoCache.delete(oldCode);
      idbDelete(MEDIA_STORE_PHOTOS, oldCode).catch(() => {});
      if (oldItem.hasPhoto) {
        enqueueMediaSync('INV::' + oldCode, true);
      }
    }
  });
  return queued;
}

function computeInventoryReplaceStats(items, currentInv = db.inv) {
  const oldInv = Array.isArray(currentInv) ? currentInv : [];
  const matchedOldIds = new Set();
  const matchedOldCodes = new Set();
  let keptCount = 0;
  let newCount = 0;

  (items || []).forEach(it => {
    const cleanCode = sanitizeProductCodeForFirestore(it.codigo);
    const oldMatch = findExactInventoryMatch(it.producto, cleanCode || it.codigo, oldInv, it.id || '');
    if (oldMatch) {
      const mId = String(oldMatch.id || '').trim();
      const mCode = String(oldMatch.codigo || '').trim().toUpperCase();
      const alreadyCounted = (mId && matchedOldIds.has(mId)) || (!mId && mCode && matchedOldCodes.has(mCode));
      if (!alreadyCounted) {
        keptCount++;
        if (mId) matchedOldIds.add(mId);
        if (mCode) matchedOldCodes.add(mCode);
      }
    } else {
      newCount++;
    }
  });

  const removedItems = oldInv.filter(oldP => {
    const oId = String(oldP?.id || '').trim();
    const oCode = String(oldP?.codigo || '').trim().toUpperCase();
    if (oId && matchedOldIds.has(oId)) return false;
    if (oCode && matchedOldCodes.has(oCode)) return false;
    return true;
  });

  return { keptCount, newCount, removedItems, removeCount: removedItems.length };
}

function parseInventorySheetToItems(ws) {
  if (!ws || typeof XLSX === 'undefined') return { items: [], duplicatesCollapsed: 0, warnings: [] };
  const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  const dedupMap = new Map();
  let duplicatesCollapsed = 0;
  const warnings = [];

  rawRows.forEach((rawRow, idx) => {
    if (isEmptyExcelRow(rawRow)) return;
    const get = parseExcelRowReader(rawRow);
    const rawId = String(get('ID_Sistema', 'ID', 'ProductID', 'ProductoID') || '').trim();
    const rawCodeCell = String(get('Codigo', 'Code', 'SKU') || '').trim();
    const rawCode = sanitizeProductCodeForFirestore(rawCodeCell);
    const producto = String(get('Producto', 'Nombre', 'Articulo', 'Descripcion') || '').trim().toUpperCase();
    if (!rawId && !rawCode && !producto) return;
    if (isRepeatedExcelHeaderRow('inv', { rawCode: rawCodeCell, producto })) return;

    const stockParsed = parseCleanStockOrNull(get('Stock', 'Cantidad'));
    if (stockParsed !== null && stockParsed < 0) {
      warnings.push(`Fila ${idx + 2}: Stock negativo ajustado a 0 (${rawCode || producto}).`);
    }
    const costoParsed = parseCleanMoneyOrNull(get('Costo', 'PrecioCosto'));
    const ventaParsed = parseCleanMoneyOrNull(get('Venta', 'PrecioVenta', 'Precio'));
    const tipoRaw = stripAccents(String(get('Tipo') || '')).trim().toUpperCase();
    const isCombo = tipoRaw === 'COMBO';
    const comboItems = isCombo ? parseComboComponentsFromExcel(get('Combos_Componentes', 'Componentes')) : [];
    const aliases = normalizeAliasList(String(get('Etiquetas', 'Aliases', 'Tags', 'Nombres_Alternativos') || '').trim(), producto);
    const rawImgUrl = String(get('Imagen_URL', 'Imagen URL', 'ImagenUrl', 'URL_Imagen', 'Foto_URL') ?? '').trim();
    const normalizedUrl = normalizeExternalPhotoUrl(rawImgUrl);
    const photoUrl = normalizedUrl || '';

    const key = rawId
      ? `ID::${rawId.toUpperCase()}`
      : (rawCode ? `CODE::${rawCode}` : `NAME::${normalizeProductName(producto) || normalizarTexto(producto)}`);

    const item = {
      id: rawId,
      codigo: rawCode,
      producto: producto || rawCode || rawId,
      stock: stockParsed !== null ? Math.max(0, stockParsed) : null,
      costo: costoParsed !== null ? Math.max(0, costoParsed) : null,
      venta: ventaParsed !== null ? Math.max(0, ventaParsed) : null,
      aliases,
      photoUrl,
      isCombo,
      comboItems
    };

    if (dedupMap.has(key)) {
      duplicatesCollapsed++;
      const prev = dedupMap.get(key);
      if (item.stock !== null) prev.stock = (prev.stock || 0) + item.stock;
      if (item.costo !== null && item.costo > 0) prev.costo = item.costo;
      if (item.venta !== null && item.venta > 0) prev.venta = item.venta;
      prev.aliases = normalizeAliasList([...(prev.aliases || []), ...(item.aliases || [])], prev.producto);
      if (item.photoUrl) prev.photoUrl = item.photoUrl;
      if (item.isCombo && item.comboItems.length) {
        prev.isCombo = true;
        prev.comboItems = item.comboItems;
      }
    } else {
      dedupMap.set(key, item);
    }
  });

  return { items: Array.from(dedupMap.values()), duplicatesCollapsed, warnings };
}

function openInvImportModal() {
  resetInvImportModalForm();
  document.getElementById('inv-import-modal').style.display = 'flex';
  setTimeout(() => {
    const ta = document.getElementById('inv-import-text');
    if (ta) ta.focus();
  }, 60);
}

function resetInvImportModalForm() {
  const form = document.getElementById('inv-import-form');
  if (form) form.reset();
  const autoBk = document.getElementById('inv-import-auto-backup');
  if (autoBk) autoBk.checked = true;
  pendingBulkImportPlan = null;
  pendingBulkImportSourceLabel = '';
  pendingBulkImportRawItems = null;
  const statusEl = document.getElementById('inv-import-file-status');
  if (statusEl) {
    statusEl.innerHTML = '';
    statusEl.style.display = 'none';
  }
  const prevEl = document.getElementById('inv-import-preview');
  if (prevEl) {
    prevEl.innerHTML = '';
    prevEl.style.display = 'none';
  }
  const warnEl = document.getElementById('inv-import-replace-warn');
  if (warnEl) warnEl.style.display = 'none';
}

function clearInvImportFileSelection() {
  pendingBulkImportSourceLabel = '';
  pendingBulkImportRawItems = null;
  const fileInp = document.getElementById('inv-import-file');
  if (fileInp) fileInp.value = '';
  const statusEl = document.getElementById('inv-import-file-status');
  if (statusEl) {
    statusEl.innerHTML = '';
    statusEl.style.display = 'none';
  }
  updateInvImportPreview();
}

function onInvImportTextInput() {
  if (pendingBulkImportRawItems) {
    pendingBulkImportRawItems = null;
    pendingBulkImportSourceLabel = '';
    const statusEl = document.getElementById('inv-import-file-status');
    if (statusEl) {
      statusEl.innerHTML = '';
      statusEl.style.display = 'none';
    }
  }
  updateInvImportPreview();
}

function handleInvImportFileSelect(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (typeof XLSX === 'undefined') {
    showToast('La librería Excel (SheetJS) no está disponible todavía');
    return;
  }

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array', cellDates: false });
      const detected = findWorkbookSheetByModule(wb, 'inv', { fallbackToFirst: true, returnMeta: true });
      if (!detected || !detected.sheet) {
        showToast('No se encontró ninguna hoja con datos en el archivo');
        return;
      }
      const parsed = parseInventorySheetToItems(detected.sheet);
      if (!parsed.items.length) {
        pendingBulkImportRawItems = null;
        pendingBulkImportPlan = null;
        showToast('El archivo no contiene filas válidas de productos');
        updateInvImportPreview();
        return;
      }
      pendingBulkImportRawItems = parsed;
      pendingBulkImportSourceLabel = file.name || 'archivo.xlsx';
      const statusEl = document.getElementById('inv-import-file-status');
      if (statusEl) {
        statusEl.style.display = 'flex';
        statusEl.innerHTML = `
          <span>📄 <strong>${escapeAttr(pendingBulkImportSourceLabel)}</strong> · Hoja: <strong>${escapeAttr(detected.name)}</strong> (${parsed.items.length} productos)</span>
          <button type="button" class="btn-link-inline" onclick="clearInvImportFileSelection()">Quitar</button>
        `;
      }
      const ta = document.getElementById('inv-import-text');
      if (ta) ta.value = '';
      updateInvImportPreview();
    } catch (err) {
      console.error('Error leyendo archivo en Stock:', err);
      showToast('No se pudo leer el archivo (.xlsx / .xls / .csv)');
    }
  };
  reader.readAsArrayBuffer(file);
}

function buildBulkImportPlanFromItems(rawItems, duplicatesCollapsed = 0) {
  const items = Array.isArray(rawItems) ? rawItems : [];
  const prevDecisions = new Map();
  if (pendingBulkImportPlan && Array.isArray(pendingBulkImportPlan.items)) {
    pendingBulkImportPlan.items.forEach(oldIt => {
      const sig = `${oldIt.id || ''}::${oldIt.codigo || ''}::${normalizarTexto(oldIt.producto)}`;
      if (oldIt.matchStatus === 'SIMILAR') {
        prevDecisions.set(sig, oldIt.decision || 'UNIFY');
      }
    });
  }

  let exactCount = 0;
  let similarCount = 0;
  let newCount = 0;

  const planItems = items.map(it => {
    const cleanCode = sanitizeProductCodeForFirestore(it.codigo);
    const cleanId = String(it.id || '').trim();
    const match = detectInventoryImportMatch(it.producto, cleanCode || it.codigo, db.inv, cleanId);
    const sig = `${cleanId}::${cleanCode}::${normalizarTexto(it.producto)}`;
    let decision;
    if (match.status === 'EXACT') {
      exactCount++;
      decision = 'AUTO_SUM';
    } else if (match.status === 'SIMILAR') {
      similarCount++;
      decision = prevDecisions.get(sig) || 'UNIFY';
    } else {
      newCount++;
      decision = 'CREATE';
    }
    return {
      ...it,
      id: cleanId,
      codigo: cleanCode,
      matchStatus: match.status,
      targetCodigo: match.target ? match.target.codigo : '',
      targetId: match.target ? (match.target.id || '') : '',
      scorePct: match.scorePct || 0,
      matchReason: match.reason || '',
      decision
    };
  });

  return { items: planItems, duplicatesCollapsed, exactCount, similarCount, newCount };
}

function buildBulkImportPlan(rawText) {
  const { items, duplicatesCollapsed } = parseBulkInventoryText(rawText);
  return buildBulkImportPlanFromItems(items, duplicatesCollapsed);
}

function renderBulkImportReviewHtml(plan) {
  const similarItems = (plan.items || [])
    .map((it, idx) => ({ it, idx }))
    .filter(x => x.it.matchStatus === 'SIMILAR');

  if (!similarItems.length) return '';

  const rowsHtml = similarItems.map(({ it, idx }) => {
    const target = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === String(it.targetCodigo || '').trim().toUpperCase());
    if (!target) return '';
    const thumbSrc = getInvThumbSrc(target);
    const isUnify = it.decision !== 'CREATE';
    const addStockTxt = (it.stock !== null && it.stock !== undefined) ? `+${Math.max(0, Number(it.stock) || 0)} u.` : 'sin cambio stock';
    return `
      <div class="import-review-row ${isUnify ? 'is-unify' : ''}">
        <div class="import-review-compare">
          <div>
            <strong>Importado:</strong> ${escapeAttr(it.producto)} <span class="muted">(${escapeAttr(addStockTxt)})</span>
            <span class="kpi-badge badge-amber" style="margin-left:4px;">${escapeAttr(it.matchReason || `${it.scorePct}% similar`)}</span>
          </div>
          <div class="import-review-existing">
            <span><strong>Ya existe:</strong></span>
            ${thumbSrc ? `<img src="${escapeAttr(thumbSrc)}" class="import-review-thumb" alt="${escapeAttr(target.producto)}" />` : ''}
            <strong>${escapeAttr(target.producto)}</strong>
            ${getInventoryPhotoStatusBadgeHtml(target)}
            <span>· Stock actual: <strong>${getEffectiveInvStock(target)} u.</strong></span>
          </div>
        </div>
        <div class="import-decision-group">
          <button type="button" class="import-decision-btn ${isUnify ? 'active-unify' : ''}" onclick="setBulkInvReviewDecision(${idx}, 'UNIFY')">🔀 Unificar y sumar stock</button>
          <button type="button" class="import-decision-btn ${!isUnify ? 'active-new' : ''}" onclick="setBulkInvReviewDecision(${idx}, 'CREATE')">✨ Crear como nuevo</button>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="import-review-section">
      <div class="import-review-title">⚠️ Revisión anti-duplicados (${similarItems.length} parecido${similarItems.length === 1 ? '' : 's'}): elegí qué hacer antes de aplicar</div>
      <div class="import-review-list">${rowsHtml}</div>
    </div>
  `;
}

function setBulkInvReviewDecision(idx, decision) {
  if (!pendingBulkImportPlan || !Array.isArray(pendingBulkImportPlan.items)) return;
  const item = pendingBulkImportPlan.items[idx];
  if (!item || item.matchStatus !== 'SIMILAR') return;
  item.decision = decision === 'CREATE' ? 'CREATE' : 'UNIFY';
  renderBulkImportPreviewUi();
}

function renderBulkImportPreviewUi() {
  const mode = document.getElementById('inv-import-mode')?.value || 'MERGE';
  const prevEl = document.getElementById('inv-import-preview');
  const plan = pendingBulkImportPlan;
  if (!prevEl || !plan) return;

  const { items, duplicatesCollapsed, exactCount } = plan;
  const withCostCount = items.filter(it => it.costo !== null && it.costo !== undefined).length;
  const costInfo = withCostCount > 0 ? ` · ${withCostCount} con costo` : '';
  const dupInfo = duplicatesCollapsed > 0 ? ` · ${duplicatesCollapsed} repetido(s) unificado(s)` : '';

  if (mode === 'REPLACE') {
    const stats = computeInventoryReplaceStats(items, db.inv);
    const sampleDel = stats.removedItems.slice(0, 6).map(p => escapeAttr(p.producto || p.codigo || 'Sin nombre')).join(', ');
    prevEl.innerHTML = `
      <div>
        <strong>Vista previa (REEMPLAZAR):</strong> ${items.length} producto(s) en la lista${costInfo}${dupInfo}.
      </div>
      <div class="inv-replace-stats-row">
        <span class="kpi-badge badge-green">🔄 ${stats.keptCount} se mantienen / actualizan</span>
        <span class="kpi-badge badge-blue">✨ ${stats.newCount} nuevos</span>
        <span class="kpi-badge ${stats.removeCount > 0 ? 'badge-red' : 'badge-purple'}">🗑 ${stats.removeCount} viejos a eliminar</span>
      </div>
      ${stats.removeCount > 0 ? `<div class="muted" style="font-size:11.5px; margin-top:4px;">Se eliminarán (local y nube): ${sampleDel}${stats.removeCount > 6 ? ` y ${stats.removeCount - 6} más...` : ''}</div>` : ''}
    `;
    prevEl.style.display = 'block';
    return;
  }

  let unifyCount = 0;
  let createCount = 0;
  items.forEach(it => {
    if (it.matchStatus === 'SIMILAR') {
      if (it.decision === 'CREATE') createCount++;
      else unifyCount++;
    } else if (it.matchStatus === 'NEW') {
      createCount++;
    }
  });

  const reviewHtml = renderBulkImportReviewHtml(plan);
  prevEl.innerHTML = `
    <div>
      Detectados <strong>${items.length}</strong> productos únicos${costInfo}${dupInfo}:
      <strong class="text-green">${exactCount}</strong> sumarán stock automáticamente
      ${plan.similarCount ? ` · <strong class="text-amber">${unifyCount}</strong> a unificar (aprende etiqueta)` : ''}
      · <strong style="color:#93c5fd;">${createCount}</strong> nuevos.
    </div>
    ${reviewHtml}
  `;
  prevEl.style.display = 'block';
}

function updateInvImportPreview() {
  const mode = document.getElementById('inv-import-mode')?.value || 'MERGE';
  const raw = document.getElementById('inv-import-text')?.value || '';
  const warnEl = document.getElementById('inv-import-replace-warn');
  const prevEl = document.getElementById('inv-import-preview');
  const submitBtn = document.getElementById('inv-import-submit-btn');
  if (warnEl) warnEl.style.display = mode === 'REPLACE' ? 'block' : 'none';
  if (submitBtn) {
    submitBtn.textContent = mode === 'REPLACE'
      ? '⚠️ Confirmar y Reemplazar Inventario'
      : '✅ Aplicar Lista al Stock';
  }
  if (!prevEl) return;

  let plan;
  if (pendingBulkImportRawItems && Array.isArray(pendingBulkImportRawItems.items) && pendingBulkImportRawItems.items.length) {
    plan = buildBulkImportPlanFromItems(pendingBulkImportRawItems.items, pendingBulkImportRawItems.duplicatesCollapsed || 0);
  } else if (raw.trim()) {
    plan = buildBulkImportPlan(raw);
  } else {
    pendingBulkImportPlan = null;
    prevEl.style.display = 'none';
    prevEl.innerHTML = '';
    return;
  }

  if (!plan.items.length) {
    pendingBulkImportPlan = null;
    prevEl.innerHTML = 'No se detectaron productos válidos todavía.';
    prevEl.style.display = 'block';
    return;
  }

  pendingBulkImportPlan = plan;
  renderBulkImportPreviewUi();
}

async function applyInvBulkImport(e) {
  e.preventDefault();
  const mode = document.getElementById('inv-import-mode')?.value || 'MERGE';
  const raw = document.getElementById('inv-import-text')?.value || '';
  const plan = (pendingBulkImportPlan && Array.isArray(pendingBulkImportPlan.items) && pendingBulkImportPlan.items.length)
    ? pendingBulkImportPlan
    : (pendingBulkImportRawItems ? buildBulkImportPlanFromItems(pendingBulkImportRawItems.items, pendingBulkImportRawItems.duplicatesCollapsed || 0) : buildBulkImportPlan(raw));
  const { items, duplicatesCollapsed } = plan;

  if (!items.length) {
    showToast('Subí un archivo Excel/CSV o pegá al menos un producto válido para importar');
    return;
  }

  const nowTs = Date.now();

  if (mode === 'REPLACE') {
    const stats = computeInventoryReplaceStats(items, db.inv);
    const runReplaceInventory = async () => {
      const autoDownload = document.getElementById('inv-import-auto-backup')?.checked !== false;
      const srcName = pendingBulkImportSourceLabel || 'lista_stock.txt';
      if (autoDownload) downloadPreImportJsonBackup(srcName);
      else savePreImportSnapshotOnly(srcName);

      const oldInv = [...(db.inv || [])];
      const nextInv = [];
      for (const it of items) {
        const cleanItemCode = sanitizeProductCodeForFirestore(it.codigo);
        const oldMatch = findExactInventoryMatch(it.producto, cleanItemCode || it.codigo, oldInv, it.id || '');
        const oldMatchCode = oldMatch ? sanitizeProductCodeForFirestore(oldMatch.codigo) : '';
        const rawCandidateCode = cleanItemCode || oldMatchCode;
        const code = (rawCandidateCode && !nextInv.some(p => String(p.codigo || '').toUpperCase() === rawCandidateCode))
          ? rawCandidateCode
          : getNextProductCode(nextInv);
        const entry = {
          id: (oldMatch && oldMatch.id) ? oldMatch.id : (it.id || generateFixedProductId()),
          codigo: code,
          producto: it.producto || (oldMatch ? oldMatch.producto : code),
          aliases: normalizeAliasList([...(oldMatch?.aliases || []), ...(it.aliases || [])], it.producto || (oldMatch ? oldMatch.producto : code)),
          stock: (it.stock !== null && it.stock !== undefined) ? Math.max(0, Number(it.stock) || 0) : (oldMatch ? Math.max(0, Number(oldMatch.stock) || 0) : 0),
          costo: (it.costo !== null && it.costo !== undefined) ? Math.max(0, Number(it.costo) || 0) : (oldMatch ? Math.max(0, Number(oldMatch.costo) || 0) : 0),
          venta: (it.venta !== null && it.venta !== undefined) ? Math.max(0, Number(it.venta) || 0) : (oldMatch ? Math.max(0, Number(oldMatch.venta) || 0) : 0),
          hasPhoto: false,
          thumb: '',
          updatedAt: nowTs
        };
        if (it.isCombo && Array.isArray(it.comboItems) && it.comboItems.length) {
          entry.isCombo = true;
          entry.components = it.comboItems;
        } else if (oldMatch && oldMatch.isCombo && Array.isArray(oldMatch.components)) {
          entry.isCombo = true;
          entry.components = oldMatch.components;
        }
        if (it.foto) {
          const variants = await processProductPhotoVariants(it.foto);
          const rec = { codigo: code, ...variants, updatedAt: nowTs };
          invPhotoCache.set(code, rec);
          await idbPut(MEDIA_STORE_PHOTOS, rec);
          enqueueMediaSync('INV::' + code, false);
          entry.hasPhoto = true;
          entry.thumb = variants.thumbDataUrl || '';
        } else if (oldMatch) {
          await preserveInventoryPhotoForEntry(entry, oldMatch, code, nowTs);
        }
        if (it.photoUrl && !it.foto) {
          const cleanExt = normalizeExternalPhotoUrl(it.photoUrl);
          if (cleanExt) {
            entry.photoUrl = cleanExt;
            if (!entry.thumb || normalizeExternalPhotoUrl(oldMatch?.photoUrl) !== cleanExt) {
              const genThumb = await generateThumbFromExternalUrl(cleanExt);
              if (genThumb) entry.thumb = genThumb;
            }
          }
        }
        nextInv.push(entry);
      }

      const finalStats = computeInventoryReplaceStats(items, oldInv);
      db.inv = nextInv;
      queueInventoryCloudDeletes(finalStats.removedItems, nextInv, nowTs);
      syncInvAliasesToLocalStorage(db.inv);
      syncComboDerivedFields(db.inv);
      closeModal('inv-import-modal');
      await persistData();
      renderPreImportRestoreBar();
      const msg = `✅ Inventario reemplazado: ${nextInv.length} productos (${finalStats.keptCount} mantenidos · ${finalStats.newCount} nuevos · ${finalStats.removeCount} eliminados)${duplicatesCollapsed ? ` · ${duplicatesCollapsed} duplicados unificados` : ''}`;
      showInvStockFeedback(msg);
      showToast(msg);
    };

    openTrashConfirmModal({
      modalTitle: '⚠️ ¿Reemplazar TODO el inventario?',
      typeLabel: '📦 Importación masiva (REEMPLAZAR)',
      itemTitle: `${stats.keptCount} se mantienen · ${stats.newCount} nuevos · ${stats.removeCount} viejos se eliminarán`,
      itemSub: 'No se borrarán clientes, movimientos, pedidos ni tareas. Las fotos de los productos que se mantengan se conservan.',
      question: stats.removeCount > 0
        ? `Se eliminarán ${stats.removeCount} producto(s) viejos (también en la nube). ¿Confirmás reemplazar todo el inventario?`
        : '¿Confirmás reemplazar todo el inventario actual por esta nueva lista?',
      extraWarning: stats.removeCount > 0
        ? 'Los productos que no figuren en la nueva lista quedarán fuera del stock y se borrarán en Firebase.'
        : '',
      retentionText: '',
      confirmBtnText: '⚠️ Sí, reemplazar inventario',
      onConfirm: runReplaceInventory
    });
    return;
  }

  // MODO FUSIONAR (MERGE) — suma stock automáticamente en coincidencias exactas o unificadas, y aprende aliases
  let updated = 0;
  let unified = 0;
  let added = 0;

  for (const it of items) {
    const cleanItemCode = sanitizeProductCodeForFirestore(it.codigo);
    let targetExisting = null;
    let learnAlias = false;

    if (it.matchStatus === 'EXACT') {
      targetExisting = findExactInventoryMatch(it.producto, cleanItemCode || it.codigo, db.inv, it.id || '');
    } else if (it.matchStatus === 'SIMILAR' && it.decision !== 'CREATE') {
      targetExisting = (it.targetId ? (db.inv || []).find(p => String(p.id || '').trim() === String(it.targetId).trim()) : null)
        || (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === String(it.targetCodigo || '').trim().toUpperCase())
        || findExactInventoryMatch(it.producto, cleanItemCode || it.codigo, db.inv, it.id || '');
      learnAlias = true;
    }

    if (targetExisting) {
      if (!isInvCombo(targetExisting) && it.stock !== null && it.stock !== undefined) {
        targetExisting.stock = Math.max(0, Number(targetExisting.stock) || 0) + Math.max(0, Number(it.stock) || 0);
      }
      if (it.costo !== null && it.costo !== undefined && it.costo > 0) {
        if ((Number(targetExisting.costo) || 0) <= 0 || !learnAlias) {
          targetExisting.costo = Math.max(0, Number(it.costo) || 0);
        }
      }
      if (it.venta !== null && it.venta !== undefined && it.venta > 0) {
        if ((Number(targetExisting.venta) || 0) <= 0 || !learnAlias) {
          targetExisting.venta = Math.max(0, Number(it.venta) || 0);
        }
      }
      if (learnAlias || (it.aliases && it.aliases.length)) {
        mergeAliasesIntoProduct(targetExisting, [
          ...(learnAlias ? [it.producto] : []),
          ...(Array.isArray(it.aliases) ? it.aliases : [])
        ]);
      }
      targetExisting.updatedAt = nowTs;

      const exCode = String(targetExisting.codigo || '').trim().toUpperCase();
      if (it.foto && !targetExisting.hasPhoto && !invPhotoCache.has(exCode)) {
        const variants = await processProductPhotoVariants(it.foto);
        const rec = { codigo: exCode, ...variants, updatedAt: nowTs };
        invPhotoCache.set(exCode, rec);
        await idbPut(MEDIA_STORE_PHOTOS, rec);
        enqueueMediaSync('INV::' + exCode, false);
        targetExisting.hasPhoto = true;
        if (variants.thumbDataUrl) targetExisting.thumb = variants.thumbDataUrl;
      }
      if (learnAlias) unified++;
      else updated++;
    } else {
      const code = (cleanItemCode && !db.inv.some(p => String(p.codigo || '').trim().toUpperCase() === cleanItemCode))
        ? cleanItemCode
        : getNextProductCode(db.inv);
      const entry = {
        id: generateFixedProductId(),
        codigo: code,
        producto: it.producto,
        aliases: normalizeAliasList(it.aliases || [], it.producto),
        stock: (it.stock !== null && it.stock !== undefined) ? Math.max(0, Number(it.stock) || 0) : 0,
        costo: (it.costo !== null && it.costo !== undefined) ? Math.max(0, Number(it.costo) || 0) : 0,
        venta: (it.venta !== null && it.venta !== undefined) ? Math.max(0, Number(it.venta) || 0) : 0,
        hasPhoto: false,
        thumb: '',
        updatedAt: nowTs
      };
      if (it.foto) {
        const variants = await processProductPhotoVariants(it.foto);
        const rec = { codigo: code, ...variants, updatedAt: nowTs };
        invPhotoCache.set(code, rec);
        await idbPut(MEDIA_STORE_PHOTOS, rec);
        enqueueMediaSync('INV::' + code, false);
        entry.hasPhoto = true;
        if (variants.thumbDataUrl) entry.thumb = variants.thumbDataUrl;
      }
      db.inv.unshift(entry);
      added++;
    }
  }

  pendingBulkImportPlan = null;
  syncInvAliasesToLocalStorage(db.inv);
  syncComboDerivedFields(db.inv);
  closeModal('inv-import-modal');
  await persistData();
  const parts = [];
  if (updated) parts.push(`${updated} stock sumado(s)`);
  if (unified) parts.push(`${unified} unificado(s) con etiqueta`);
  if (added) parts.push(`${added} nuevos`);
  const msg = `✅ Lista aplicada sin duplicar: ${parts.join(' · ') || 'sin cambios'}`;
  showInvStockFeedback(msg);
  showToast(msg);
}

function adjustStock(codigo, delta) {
  const item = db.inv.find(x => x.codigo === codigo);
  if (!item) return;
  if (isInvCombo(item)) {
    const curAvail = getComboAvailableStock(item);
    if (delta < 0 && curAvail <= 0) {
      showToast('Este combo ya está en 0 disponibles');
      return;
    }
    applyInventoryStockDelta(codigo, delta);
    persistData();
    const nextAvail = getComboAvailableStock(item);
    showInvStockFeedback(`✅ Combo actualizado (${item.producto}: ${nextAvail} disponibles)`);
    showToast('✅ Componentes del combo actualizados');
    return;
  }

  const current = Number(item.stock) || 0;
  item.stock = (current >= 0 && delta < 0) ? Math.max(0, current + delta) : (current + delta);
  syncComboDerivedFields();
  persistData();
  showInvStockFeedback(`✅ Stock actualizado (${item.producto}: ${item.stock} u.)`);
  showToast('✅ Stock actualizado');
}

function openQuickAddStockModal(codigo) {
  const prod = db.inv.find(x => x.codigo === codigo);
  if (!prod) return;
  document.getElementById('quick-add-stock-code').value = prod.codigo;
  document.getElementById('quick-add-prod-name').textContent = isInvCombo(prod) ? `🎁 ${prod.producto} (Combo)` : prod.producto;
  const curStock = getEffectiveInvStock(prod);
  document.getElementById('quick-add-prod-current').textContent = isInvCombo(prod)
    ? `Disponibles hoy: ${curStock} combos · Al descontar/devolver ajusta sus productos · ${prod.codigo}`
    : `Stock actual: ${curStock} u. · ${prod.codigo}`;
  const qtyEl = document.getElementById('quick-add-qty');
  if (qtyEl) qtyEl.value = '0';
  setQuickStockMode(isInvCombo(prod) ? 'SUB' : 'ADD');
  document.getElementById('quick-add-stock-modal').style.display = 'flex';
  setTimeout(() => {
    if (qtyEl) {
      qtyEl.focus();
      qtyEl.select();
    }
  }, 60);
}

function setQuickStockMode(mode) {
  const cleanMode = mode === 'SUB' ? 'SUB' : 'ADD';
  const modeEl = document.getElementById('quick-stock-mode');
  if (modeEl) modeEl.value = cleanMode;
  document.querySelectorAll('.quick-mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-mode') === cleanMode);
  });
  const labelEl = document.getElementById('quick-add-qty-label');
  if (labelEl) {
    labelEl.textContent = cleanMode === 'SUB' ? 'Cantidad a descontar / merma *' : 'Cantidad a ingresar *';
  }
  const btnEl = document.getElementById('quick-stock-submit-btn');
  if (btnEl) {
    btnEl.textContent = cleanMode === 'SUB' ? 'Confirmar Descuento' : 'Confirmar Ingreso';
  }
  updateQuickAddStockPreview();
}

function addQuickStockAmount(delta) {
  const qtyEl = document.getElementById('quick-add-qty');
  if (!qtyEl) return;
  const current = Math.max(0, Math.round(Number(qtyEl.value) || 0));
  qtyEl.value = String(current + delta);
  updateQuickAddStockPreview();
}

function clearQuickStockAmount() {
  const qtyEl = document.getElementById('quick-add-qty');
  if (!qtyEl) return;
  qtyEl.value = '0';
  updateQuickAddStockPreview();
  qtyEl.focus();
  qtyEl.select();
}

function setQuickAddStockPreset(val) {
  addQuickStockAmount(val);
}

function updateQuickAddStockPreview() {
  const code = document.getElementById('quick-add-stock-code')?.value;
  const prod = db.inv.find(x => x.codigo === code);
  const mode = document.getElementById('quick-stock-mode')?.value === 'SUB' ? 'SUB' : 'ADD';
  const qty = Math.max(0, Math.round(Number(document.getElementById('quick-add-qty')?.value) || 0));
  const prevEl = document.getElementById('quick-add-preview');
  if (!prevEl) return;
  if (!prod) {
    prevEl.style.display = 'none';
    return;
  }
  const cur = getEffectiveInvStock(prod);
  const next = mode === 'SUB' ? Math.max(0, cur - qty) : cur + qty;
  const nextCls = next <= 0 ? 'text-red' : (mode === 'SUB' ? 'text-amber' : 'text-green');
  prevEl.innerHTML = `Stock actual: <strong>${cur} ${isInvCombo(prod) ? 'disp.' : 'u.'}</strong> → Nuevo stock: <strong class="${nextCls}">${next} ${isInvCombo(prod) ? 'disp.' : 'u.'}</strong>`;
  prevEl.style.display = 'block';
}

function saveQuickAddStock(e) {
  e.preventDefault();
  const code = document.getElementById('quick-add-stock-code').value;
  const mode = document.getElementById('quick-stock-mode')?.value === 'SUB' ? 'SUB' : 'ADD';
  const qty = Math.max(0, Math.round(Number(document.getElementById('quick-add-qty').value) || 0));
  if (qty <= 0) {
    showToast('Ingresá una cantidad mayor a 0');
    return;
  }
  const prod = db.inv.find(x => x.codigo === code);
  if (!prod) return;

  if (isInvCombo(prod)) {
    const signedDelta = mode === 'SUB' ? -qty : qty;
    applyInventoryStockDelta(prod.codigo, signedDelta);
    const nextAvail = getComboAvailableStock(prod);
    const actionSign = mode === 'SUB' ? `-${qty}` : `+${qty}`;
    closeModal('quick-add-stock-modal');
    persistData();
    showInvStockFeedback(`✅ Combo actualizado (${actionSign}): ${prod.producto} · ${nextAvail} disponibles`);
    showToast(`✅ Componentes actualizados (${actionSign} combo)`);
    return;
  }

  const cur = Number(prod.stock) || 0;
  prod.stock = mode === 'SUB' ? Math.max(0, cur - qty) : (cur + qty);
  syncComboDerivedFields();
  const actionSign = mode === 'SUB' ? `-${qty}` : `+${qty}`;
  closeModal('quick-add-stock-modal');
  persistData();
  showInvStockFeedback(`✅ Stock actualizado: ${actionSign} u. en ${prod.producto} (Total: ${prod.stock} u.)`);
  showToast(`✅ Stock actualizado (${actionSign} u.)`);
}

function resetQuickAddStockForm() {
  const form = document.getElementById('quick-add-stock-form');
  if (form) form.reset();
  if (document.getElementById('quick-add-qty')) document.getElementById('quick-add-qty').value = '0';
  if (document.getElementById('quick-stock-mode')) document.getElementById('quick-stock-mode').value = 'ADD';
  const prevEl = document.getElementById('quick-add-preview');
  if (prevEl) prevEl.style.display = 'none';
}

function getActiveProductModalCost() {
  const mode = document.getElementById('prod-modal-mode')?.value === 'COMBO' ? 'COMBO' : 'SINGLE';
  if (mode === 'COMBO') {
    return computeComboCost({ isCombo: true, components: currentComboComponents });
  }
  return Math.max(0, Number(document.getElementById('prod-costo')?.value) || 0);
}

function syncProductModalMarginFromPrices(costoOverride = null) {
  const margenEl = document.getElementById('prod-margen-pct');
  if (!margenEl || document.activeElement === margenEl) return;
  const costo = costoOverride !== null ? Math.max(0, Number(costoOverride) || 0) : getActiveProductModalCost();
  const venta = Math.max(0, Number(document.getElementById('prod-venta')?.value) || 0);
  if (costo <= 0) {
    margenEl.value = '';
    return;
  }
  const pct = calcInvMarginPct(costo, venta);
  margenEl.value = pct !== null ? String(pct) : '';
}

function onProductModalCostoInput() {
  const costo = Math.max(0, Number(document.getElementById('prod-costo')?.value) || 0);
  const margenEl = document.getElementById('prod-margen-pct');
  const rawMargin = margenEl ? margenEl.value.trim() : '';
  const ventaEl = document.getElementById('prod-venta');
  if (costo > 0 && rawMargin !== '' && Number.isFinite(Number(rawMargin)) && ventaEl && (!ventaEl.value || Number(ventaEl.value) === 0)) {
    const computedVenta = computeSalePriceFromMarginPct(costo, Number(rawMargin));
    if (computedVenta !== null) ventaEl.value = computedVenta;
  } else {
    syncProductModalMarginFromPrices(costo);
  }
  updateProductModalProfitPreview();
}

function onProductModalMarginInput() {
  const margenEl = document.getElementById('prod-margen-pct');
  const ventaEl = document.getElementById('prod-venta');
  if (!margenEl || !ventaEl) return;
  const raw = margenEl.value.trim();
  const mode = document.getElementById('prod-modal-mode')?.value === 'COMBO' ? 'COMBO' : 'SINGLE';
  const costo = getActiveProductModalCost();
  if (raw !== '' && costo > 0 && Number.isFinite(Number(raw))) {
    const nextVenta = computeSalePriceFromMarginPct(costo, Number(raw));
    if (nextVenta !== null) ventaEl.value = nextVenta;
  }
  if (mode === 'COMBO') updateComboModalSummary();
  else updateProductModalProfitPreview();
}

function updateProductModalProfitPreview() {
  const el = document.getElementById('prod-profit-preview');
  if (!el) return;
  const stock = Math.max(0, Math.round(Number(document.getElementById('prod-stock')?.value) || 0));
  const costo = Math.max(0, Number(document.getElementById('prod-costo')?.value) || 0);
  const venta = Math.max(0, Number(document.getElementById('prod-venta')?.value) || 0);

  syncProductModalMarginFromPrices(costo);

  if (costo <= 0) {
    el.className = 'field-hint-box inv-modal-profit-preview';
    el.innerHTML = `Cargá el <strong>Costo</strong> para ver tu ganancia real por unidad y sobre tus <strong>${stock}</strong> unidades (Venta actual: <strong>${fmtMoney(venta)}</strong>).`;
    return;
  }

  const ganUnit = venta - costo;
  const ganTotal = ganUnit * stock;
  const marginPct = calcInvMarginPct(costo, venta);
  const pctStr = marginPct !== null ? ` (${marginPct > 0 ? '+' : ''}${marginPct}%)` : '';
  const cls = ganUnit > 0 ? 'text-green' : (ganUnit < 0 ? 'text-red' : 'muted');

  if (ganUnit < 0) {
    el.className = 'field-hint-box inv-modal-profit-preview is-loss';
    el.innerHTML = `⚠️ Estás perdiendo dinero en este ítem: <strong class="text-red">${fmtInvProfit(ganUnit)}${pctStr}</strong> por unidad. Con tu stock actual de <strong>${stock}</strong> unidades, perderías <strong class="text-red">${fmtInvProfit(ganTotal)}</strong>.`;
    return;
  }

  const ganUnitTxt = ganUnit > 0 ? `+${fmtMoney(ganUnit)}` : fmtInvProfit(ganUnit);
  const ganTotalTxt = ganTotal > 0 ? `+${fmtMoney(ganTotal)}` : fmtInvProfit(ganTotal);
  el.className = 'field-hint-box inv-modal-profit-preview';
  el.innerHTML = `Por cada unidad ganás <strong class="${cls}">${ganUnitTxt}${pctStr}</strong>. Con tu stock actual de <strong>${stock}</strong> unidades, tu ganancia total estimada es <strong class="${cls}">${ganTotalTxt}</strong>.`;
}

function setProductModalMode(mode = 'SINGLE') {
  const normalized = mode === 'COMBO' ? 'COMBO' : 'SINGLE';
  const modeInput = document.getElementById('prod-modal-mode');
  if (modeInput) modeInput.value = normalized;

  const btnSingle = document.getElementById('prod-mode-btn-single');
  const btnCombo = document.getElementById('prod-mode-btn-combo');
  if (btnSingle) btnSingle.classList.toggle('active', normalized === 'SINGLE');
  if (btnCombo) btnCombo.classList.toggle('active', normalized === 'COMBO');

  const stockGroup = document.getElementById('prod-stock-group');
  const stockInput = document.getElementById('prod-stock');
  const costoGroup = document.getElementById('prod-costo-group');
  const comboSection = document.getElementById('prod-combo-section');
  const singleProfit = document.getElementById('prod-profit-preview');
  const comboSummary = document.getElementById('combo-live-summary');
  const nombreLabel = document.getElementById('prod-nombre-label');
  const ventaLabel = document.getElementById('prod-venta-label');
  const fotoLabel = document.getElementById('prod-foto-section-label');
  const submitBtn = document.getElementById('prod-save-submit-btn');
  const editCode = (document.getElementById('edit-prod-original-code')?.value || '').trim();

  if (normalized === 'COMBO') {
    if (stockGroup) stockGroup.style.display = 'none';
    if (stockInput) stockInput.required = false;
    if (costoGroup) costoGroup.style.display = 'none';
    if (comboSection) comboSection.style.display = 'block';
    if (singleProfit) singleProfit.style.display = 'none';
    if (comboSummary) comboSummary.style.display = 'block';
    if (nombreLabel) nombreLabel.textContent = 'Nombre del Combo / Pack *';
    if (ventaLabel) ventaLabel.textContent = 'Precio de Venta Combo ($) *';
    if (fotoLabel) fotoLabel.textContent = 'Foto del Combo (opcional)';
    if (submitBtn) submitBtn.textContent = editCode ? 'Guardar Cambios del Combo' : 'Guardar Combo';
    renderComboComponentsList();
  } else {
    if (stockGroup) stockGroup.style.display = 'flex';
    if (stockInput) stockInput.required = true;
    if (costoGroup) costoGroup.style.display = 'flex';
    if (comboSection) comboSection.style.display = 'none';
    if (singleProfit) singleProfit.style.display = 'block';
    if (comboSummary) comboSummary.style.display = 'none';
    if (nombreLabel) nombreLabel.textContent = 'Nombre del Producto *';
    if (ventaLabel) ventaLabel.textContent = 'Precio Venta ($) *';
    if (fotoLabel) fotoLabel.textContent = 'Foto del Producto (opcional)';
    if (submitBtn) submitBtn.textContent = editCode ? 'Guardar Cambios' : 'Guardar Artículo';
    updateProductModalProfitPreview();
  }
}

function onProductModalPriceInput() {
  const mode = document.getElementById('prod-modal-mode')?.value === 'COMBO' ? 'COMBO' : 'SINGLE';
  syncProductModalMarginFromPrices();
  if (mode === 'COMBO') updateComboModalSummary();
  else updateProductModalProfitPreview();
}

function findDuplicateProductMatches({ codigo = '', nombre = '', excludeOriginalCode = '' } = {}) {
  const cleanCode = String(codigo || '').trim().toUpperCase();
  const cleanExclude = String(excludeOriginalCode || '').trim().toUpperCase();
  const normName = normalizeComparisonText(nombre);
  const smartNorm = normalizarTexto(nombre);
  const results = [];

  (db.inv || []).forEach(p => {
    if (!p) return;
    const pCode = String(p.codigo || '').trim().toUpperCase();
    if (cleanExclude && pCode === cleanExclude) return;
    const pNormName = normalizeComparisonText(p.producto || '');
    const pSmartNorm = normalizarTexto(p.producto || '');
    const codeMatch = Boolean(cleanCode && pCode === cleanCode);
    const nameMatch = Boolean((normName && normName.length >= 2 && pNormName === normName) || (smartNorm && pSmartNorm === smartNorm));
    const aliasMatch = Boolean(smartNorm && Array.isArray(p.aliases) && p.aliases.some(a => normalizarTexto(a) === smartNorm));
    if (codeMatch || nameMatch || aliasMatch) {
      const reasons = [];
      if (codeMatch) reasons.push(`Mismo código (${pCode})`);
      if (nameMatch) reasons.push('Mismo nombre en Stock');
      if (aliasMatch) reasons.push('Coincide con una etiqueta guardada');
      results.push({ product: p, codeMatch, nameMatch: nameMatch || aliasMatch, reasons });
    }
  });

  results.sort((a, b) => Number(b.codeMatch) - Number(a.codeMatch));
  return results;
}

function clearProductDuplicateWarning() {
  allowDuplicateProductConfirm = false;
  const box = document.getElementById('prod-duplicate-warning');
  if (box) {
    box.style.display = 'none';
    box.innerHTML = '';
  }
}

function renderProductDuplicateWarning(matches, hasCodeCollision = false) {
  const box = document.getElementById('prod-duplicate-warning');
  if (!box) return;
  if (!matches || !matches.length) {
    clearProductDuplicateWarning();
    return;
  }

  const nextFreeCode = getNextProductCode(db.inv);
  const rowsHtml = matches.slice(0, 4).map(({ product, reasons }) => {
    const safeCodeAttr = escapeAttr(product.codigo);
    const safeCodeJs = String(product.codigo || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const stockVal = getEffectiveInvStock(product);
    const meta = [
      `Código: ${safeCodeAttr}`,
      `Stock: ${stockVal} u.`,
      `Costo: ${fmtMoney(product.costo || 0)}`,
      `Venta: ${fmtMoney(product.venta || 0)}`,
      reasons.join(' · ')
    ].join(' · ');
    return `
      <div class="dup-match-item">
        <div class="dup-match-info">
          <div class="dup-match-name">${escapeAttr(product.producto)}</div>
          <div class="dup-match-meta">${meta}</div>
        </div>
        <button type="button" class="btn-sm btn-ghost" onclick="editDuplicateProductFromWarning('${safeCodeJs}')">✏️ Editar existente</button>
      </div>
    `;
  }).join('');

  box.innerHTML = `
    <div class="dup-warning-title">${hasCodeCollision
      ? '⛔ Ese código o artículo ya existe en Stock. Elegí editar el existente o asigná un código libre:'
      : '⚠️ Ya existe un artículo con el mismo nombre en Stock. Revisá antes de duplicar:'}</div>
    <div class="dup-match-list">${rowsHtml}</div>
    <div class="dup-warning-actions">
      ${hasCodeCollision
        ? `<button type="button" class="btn-sm btn-pay" onclick="useFreeProductCodeFromWarning()">🔢 Usar código libre (${escapeAttr(nextFreeCode)})</button>`
        : `<button type="button" class="btn-sm btn-pay" onclick="confirmDuplicateProductSave()">✅ Guardar igual</button>`}
      <button type="button" class="btn-sm btn-ghost" onclick="clearProductDuplicateWarning()">Cancelar</button>
    </div>
  `;
  box.style.display = 'flex';
  if (typeof box.scrollIntoView === 'function') {
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function editDuplicateProductFromWarning(codigo) {
  clearProductDuplicateWarning();
  openProductModal(codigo);
}

function useFreeProductCodeFromWarning() {
  const codeEl = document.getElementById('prod-codigo');
  if (codeEl) {
    codeEl.value = getNextProductCode(db.inv);
  }
  clearProductDuplicateWarning();
  const nombre = (document.getElementById('prod-nombre')?.value || '').trim();
  const origCode = (document.getElementById('edit-prod-original-code')?.value || '').trim();
  const nextMatches = findDuplicateProductMatches({
    codigo: codeEl?.value || '',
    nombre,
    excludeOriginalCode: origCode
  });
  if (nextMatches.length) {
    renderProductDuplicateWarning(nextMatches, false);
  }
}

function confirmDuplicateProductSave() {
  allowDuplicateProductConfirm = true;
  const form = document.getElementById('product-form');
  if (form && typeof form.requestSubmit === 'function') {
    form.requestSubmit();
  } else if (form) {
    saveProduct({ preventDefault: () => {} });
  }
}

function renderProductModalAliases() {
  const listEl = document.getElementById('prod-aliases-list');
  if (!listEl) return;
  if (!currentProductModalAliases.length) {
    listEl.innerHTML = `<span class="muted" style="font-size:11px;">Sin etiquetas aún. Sumá apodos o nombres de proveedores para encontrarlo rápido.</span>`;
    return;
  }
  listEl.innerHTML = currentProductModalAliases.map((alias, idx) => `
    <span class="prod-alias-chip">
      <span>🏷️ ${escapeAttr(alias)}</span>
      <button type="button" class="prod-alias-remove" onclick="removeProductModalAlias(${idx})" aria-label="Quitar etiqueta" title="Quitar etiqueta">×</button>
    </span>
  `).join('');
}

function addProductModalAliasFromInput() {
  const inp = document.getElementById('prod-alias-input');
  if (!inp) return;
  const raw = String(inp.value || '').trim();
  if (!raw) return;
  const prodName = document.getElementById('prod-nombre')?.value || '';
  currentProductModalAliases = normalizeAliasList([...currentProductModalAliases, ...raw.split(/[,;\n]+/)], prodName);
  inp.value = '';
  renderProductModalAliases();
}

function handleProductAliasKeydown(e) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    e.stopPropagation();
    addProductModalAliasFromInput();
  }
}

function removeProductModalAlias(idx) {
  currentProductModalAliases.splice(idx, 1);
  renderProductModalAliases();
}

function resetProductModalForm() {
  const form = document.getElementById('product-form');
  if (form) form.reset();
  if (document.getElementById('edit-prod-original-code')) document.getElementById('edit-prod-original-code').value = '';
  if (document.getElementById('prod-modal-mode')) document.getElementById('prod-modal-mode').value = 'SINGLE';
  if (document.getElementById('prod-codigo')) document.getElementById('prod-codigo').value = '';
  if (document.getElementById('prod-nombre')) document.getElementById('prod-nombre').value = '';
  if (document.getElementById('prod-alias-input')) document.getElementById('prod-alias-input').value = '';
  if (document.getElementById('prod-stock')) document.getElementById('prod-stock').value = 0;
  if (document.getElementById('prod-costo')) document.getElementById('prod-costo').value = 0;
  if (document.getElementById('prod-margen-pct')) document.getElementById('prod-margen-pct').value = '';
  if (document.getElementById('prod-venta')) document.getElementById('prod-venta').value = 0;
  if (document.getElementById('prod-foto-input')) document.getElementById('prod-foto-input').value = '';
  if (document.getElementById('combo-comp-search')) document.getElementById('combo-comp-search').value = '';
  if (document.getElementById('combo-comp-qty')) document.getElementById('combo-comp-qty').value = 1;
  hideSuggestionBox('combo-comp-suggestions');
  clearProductDuplicateWarning();
  const delBtn = document.getElementById('prod-delete-btn');
  if (delBtn) delBtn.style.display = 'none';
  currentProductModalFoto = '';
  currentProductModalAliases = [];
  currentComboComponents = [];
  renderProductModalAliases();
  renderProductModalPhotoPreview();
  setProductModalMode('SINGLE');
}

function openProductModal(codigo = null, forcedMode = null) {
  resetProductModalForm();
  currentProductModalThumb = '';
  const delBtn = document.getElementById('prod-delete-btn');
  const fotoInput = document.getElementById('prod-foto-input');
  if (fotoInput) fotoInput.value = '';

  if (codigo) {
    const prod = db.inv.find(x => x.codigo === codigo);
    if (!prod) return;
    const isCombo = isInvCombo(prod);
    document.getElementById('product-modal-title').textContent = isCombo ? '✏️ Editar Combo de Inventario' : '✏️ Editar Artículo de Stock';
    document.getElementById('edit-prod-original-code').value = prod.codigo;
    document.getElementById('prod-codigo').value = prod.codigo;
    document.getElementById('prod-nombre').value = prod.producto;
    currentProductModalAliases = normalizeAliasList(prod.aliases || [], prod.producto);
    renderProductModalAliases();
    document.getElementById('prod-stock').value = Number(prod.stock) || 0;
    const costoEl = document.getElementById('prod-costo');
    if (costoEl) costoEl.value = Math.max(0, Number(prod.costo) || 0);
    document.getElementById('prod-venta').value = Math.max(0, Number(prod.venta) || 0);
    if (delBtn) {
      delBtn.style.display = 'block';
      delBtn.textContent = isCombo ? '🗑️ Eliminar combo' : '🗑️ Eliminar artículo';
    }
    const cleanCode = String(prod.codigo || '').trim().toUpperCase();
    const cached = invPhotoCache.get(cleanCode);
    const extUrl = normalizeExternalPhotoUrl(prod.photoUrl);
    currentProductModalFoto = (cached && cached.fullDataUrl) || prod.foto || extUrl || prod.thumb || '';
    currentProductModalThumb = (cached && cached.thumbDataUrl) || prod.thumb || '';
    currentComboComponents = isCombo ? JSON.parse(JSON.stringify(prod.components || [])) : [];
    renderProductModalPhotoPreview();
    setProductModalMode(isCombo ? 'COMBO' : 'SINGLE');
    syncProductModalMarginFromPrices(isCombo ? computeComboCost(prod) : (Number(prod.costo) || 0));

    if (!cached?.fullDataUrl && (prod.hasPhoto || hasCloudMediaEntry('INV::' + cleanCode))) {
      idbGet(MEDIA_STORE_PHOTOS, cleanCode).then(async rec => {
        if (!rec?.fullDataUrl && hasCloudMediaEntry('INV::' + cleanCode)) {
          await ensureMediaItemDownloaded('INV::' + cleanCode);
          rec = invPhotoCache.get(cleanCode);
        }
        if (rec && rec.fullDataUrl && document.getElementById('edit-prod-original-code')?.value === prod.codigo) {
          invPhotoCache.set(cleanCode, rec);
          currentProductModalFoto = rec.fullDataUrl;
          currentProductModalThumb = rec.thumbDataUrl || currentProductModalThumb;
          renderProductModalPhotoPreview();
        }
      });
    }
  } else {
    const mode = forcedMode === 'COMBO' ? 'COMBO' : 'SINGLE';
    document.getElementById('product-modal-title').textContent = mode === 'COMBO' ? '🎁 Nuevo Combo / Pack' : 'Nuevo Artículo de Stock';
    document.getElementById('prod-codigo').value = getNextProductCode(db.inv);
    if (delBtn) delBtn.style.display = 'none';
    renderProductModalAliases();
    setProductModalMode(mode);
  }

  document.getElementById('product-modal').style.display = 'flex';
  if (!codigo) {
    setTimeout(() => {
      document.getElementById('prod-nombre')?.focus();
    }, 40);
  }
}

function openComboModal(codigo = null) {
  openProductModal(codigo, 'COMBO');
}

async function applyProductModalPhotoToRecord(prod, targetCode, oldCode = '') {
  const cleanNew = String(targetCode || '').trim().toUpperCase();
  const cleanOld = String(oldCode || '').trim().toUpperCase();
  if (cleanOld && cleanOld !== cleanNew) {
    invPhotoCache.delete(cleanOld);
    await idbDelete(MEDIA_STORE_PHOTOS, cleanOld);
    enqueueMediaSync('INV::' + cleanOld, true);
  }
  if (currentProductModalFoto) {
    const extUrl = normalizeExternalPhotoUrl(currentProductModalFoto);
    if (extUrl) {
      prod.photoUrl = extUrl;
      let thumbDataUrl = currentProductModalThumb;
      if (!thumbDataUrl || thumbDataUrl.length > 4500) {
        thumbDataUrl = await generateThumbFromExternalUrl(extUrl);
      }
      prod.hasPhoto = false;
      prod.thumb = (thumbDataUrl && thumbDataUrl.length <= 4500) ? thumbDataUrl : '';
      delete prod.foto;
      return;
    }
    let fullDataUrl = currentProductModalFoto;
    let thumbDataUrl = currentProductModalThumb;
    if (!thumbDataUrl || thumbDataUrl.length > 3500) {
      const variants = await processProductPhotoVariants(fullDataUrl);
      fullDataUrl = variants.fullDataUrl;
      thumbDataUrl = variants.thumbDataUrl;
    }
    const rec = { codigo: cleanNew, fullDataUrl, thumbDataUrl, updatedAt: Date.now() };
    invPhotoCache.set(cleanNew, rec);
    await idbPut(MEDIA_STORE_PHOTOS, rec);
    enqueueMediaSync('INV::' + cleanNew, false);
    prod.hasPhoto = true;
    prod.thumb = thumbDataUrl;
    delete prod.foto;
    delete prod.photoUrl;
  } else {
    const hadPhoto = Boolean(prod.hasPhoto || invPhotoCache.has(cleanNew) || hasCloudMediaEntry('INV::' + cleanNew));
    delete prod.hasPhoto;
    delete prod.thumb;
    delete prod.foto;
    delete prod.photoUrl;
    invPhotoCache.delete(cleanNew);
    await idbDelete(MEDIA_STORE_PHOTOS, cleanNew);
    if (hadPhoto) enqueueMediaSync('INV::' + cleanNew, true);
  }
}

function propagateProductChangesToCartsAndCombos(oldCode, newCode, newName, newPrice) {
  const prevUpper = String(oldCode || '').trim().toUpperCase();
  const nextUpper = String(newCode || oldCode || '').trim().toUpperCase();
  if (prevUpper && nextUpper !== prevUpper) {
    (db.inv || []).forEach(c => {
      if (isInvCombo(c) && Array.isArray(c.components)) {
        c.components.forEach(comp => {
          if (String(comp.codigo || '').toUpperCase() === prevUpper) {
            comp.codigo = nextUpper;
            comp.producto = newName;
          }
        });
      }
    });
  }
  [currentCart, editOpCart].forEach(cartArr => {
    if (!Array.isArray(cartArr)) return;
    cartArr.forEach(it => {
      if (String(it.codigo || '').toUpperCase() === prevUpper) {
        it.codigo = nextUpper;
        it.producto = newName;
        if (Number.isFinite(Number(newPrice))) it.precio = Number(newPrice);
      }
    });
  });
  let quickChanged = false;
  if (quickSingleDraft && Array.isArray(quickSingleDraft.resolvedItems)) {
    quickSingleDraft.resolvedItems.forEach(it => {
      if (String(it.codigo || '').toUpperCase() === prevUpper) {
        it.codigo = nextUpper;
        it.producto = newName;
        if (Number.isFinite(Number(newPrice))) it.precio = Number(newPrice);
        quickChanged = true;
      }
    });
  }
  const changedBatchUids = new Set();
  if (Array.isArray(pendingBatchOps)) {
    pendingBatchOps.forEach(op => {
      if (!Array.isArray(op.resolvedItems)) return;
      op.resolvedItems.forEach(it => {
        if (String(it.codigo || '').toUpperCase() === prevUpper) {
          it.codigo = nextUpper;
          it.producto = newName;
          if (Number.isFinite(Number(newPrice))) it.precio = Number(newPrice);
          changedBatchUids.add(op._uid);
        }
      });
    });
  }
  const changedExtraUids = new Set();
  if (Array.isArray(movExtraOps)) {
    movExtraOps.forEach(op => {
      if (!Array.isArray(op.resolvedItems)) return;
      op.resolvedItems.forEach(it => {
        if (String(it.codigo || '').toUpperCase() === prevUpper) {
          it.codigo = nextUpper;
          it.producto = newName;
          if (Number.isFinite(Number(newPrice))) it.precio = Number(newPrice);
          changedExtraUids.add(op._uid);
        }
      });
    });
  }
  if (typeof renderCart === 'function' && currentCart.length) renderCart();
  if (typeof renderEditOpCart === 'function' && editOpCart.length) renderEditOpCart(true);
  if (quickChanged && typeof renderQuickSingleItemsList === 'function') {
    renderQuickSingleItemsList();
    syncQuickSingleTotalsFromItems();
  }
  changedBatchUids.forEach(uid => {
    renderBatchOpItemsList(uid);
    syncBatchOpTotalsFromItems(uid);
  });
  changedExtraUids.forEach(uid => {
    renderMovExtraOpItemsList(uid);
    syncMovExtraOpTotalsFromItems(uid);
  });
}

async function saveProduct(e) {
  e.preventDefault();
  addProductModalAliasFromInput();
  const mode = document.getElementById('prod-modal-mode')?.value === 'COMBO' ? 'COMBO' : 'SINGLE';
  const originalCode = document.getElementById('edit-prod-original-code').value;
  const customCode = document.getElementById('prod-codigo').value.trim().toUpperCase();
  const nombre = document.getElementById('prod-nombre').value.trim().toUpperCase();
  const venta = Math.max(0, Number(document.getElementById('prod-venta').value) || 0);
  const cleanAliases = normalizeAliasList(currentProductModalAliases, nombre);

  if (!nombre) {
    showToast('Ingresá el nombre del artículo');
    document.getElementById('prod-nombre')?.focus();
    return;
  }

  if (mode === 'COMBO' && !currentComboComponents.length) {
    showToast('Agregá al menos 1 producto existente al combo');
    document.getElementById('combo-comp-search')?.focus();
    return;
  }

  const dupMatches = findDuplicateProductMatches({
    codigo: customCode,
    nombre,
    excludeOriginalCode: originalCode || ''
  });
  const hasCodeCollision = dupMatches.some(m => m.codeMatch);
  if (hasCodeCollision) {
    renderProductDuplicateWarning(dupMatches, true);
    showToast('⚠️ Ese código ya existe en Stock');
    return;
  }
  if (dupMatches.length && !allowDuplicateProductConfirm) {
    renderProductDuplicateWarning(dupMatches, false);
    showToast('⚠️ Producto ya existente en Stock: revisá antes de duplicar');
    return;
  }

  allowDuplicateProductConfirm = false;
  const opCtx = returnProductModalContext;
  returnProductModalContext = null;

  let savedFinalCode = '';
  if (mode === 'COMBO') {
    const cleanComponents = currentComboComponents.map(c => ({
      codigo: String(c.codigo).trim().toUpperCase(),
      producto: String(c.producto).trim().toUpperCase(),
      qty: Math.max(1, Math.round(Number(c.qty) || 1))
    }));

    if (originalCode) {
      const prod = db.inv.find(x => x.codigo === originalCode);
      if (prod) {
        if (!prod.id) {
          prod.id = sanitizeProductCodeForFirestore(originalCode) || generateFixedProductId();
        }
        const nextCode = customCode || originalCode;
        prod.codigo = nextCode;
        prod.producto = nombre;
        prod.aliases = cleanAliases;
        prod.isCombo = true;
        prod.components = cleanComponents;
        prod.venta = venta;
        prod.updatedAt = Date.now();
        await applyProductModalPhotoToRecord(prod, nextCode, originalCode);
        propagateProductChangesToCartsAndCombos(originalCode, nextCode, nombre, venta);
        savedFinalCode = nextCode;
      }
      syncComboDerivedFields();
      showInvStockFeedback(`✅ Combo actualizado (${nombre}) · Sincronizado en Operaciones`);
      showToast('✅ Combo actualizado');
    } else {
      const newCode = (customCode && !db.inv.some(p => p.codigo === customCode)) ? customCode : getNextProductCode(db.inv);
      const newCombo = {
        id: generateFixedProductId(),
        codigo: newCode,
        producto: nombre,
        aliases: cleanAliases,
        isCombo: true,
        components: cleanComponents,
        costo: 0,
        venta,
        stock: 0,
        updatedAt: Date.now()
      };
      await applyProductModalPhotoToRecord(newCombo, newCode);
      db.inv.unshift(newCombo);
      syncComboDerivedFields();
      savedFinalCode = newCode;
      showInvStockFeedback(`✅ Combo creado (${nombre}: ${getComboAvailableStock(newCombo)} disponibles)`);
      showToast('✅ Combo creado en inventario');
    }
  } else {
    const stock = Math.max(0, Math.round(Number(document.getElementById('prod-stock')?.value || 0) || 0));
    const costo = Math.max(0, Number(document.getElementById('prod-costo')?.value || 0) || 0);

    if (originalCode) {
      const prod = db.inv.find(x => x.codigo === originalCode);
      if (prod) {
        if (!prod.id) {
          prod.id = sanitizeProductCodeForFirestore(originalCode) || generateFixedProductId();
        }
        const nextCode = customCode || originalCode;
        prod.codigo = nextCode;
        prod.producto = nombre;
        prod.aliases = cleanAliases;
        delete prod.isCombo;
        delete prod.components;
        prod.stock = stock;
        prod.costo = costo;
        prod.venta = venta;
        prod.updatedAt = Date.now();
        await applyProductModalPhotoToRecord(prod, nextCode, originalCode);
        propagateProductChangesToCartsAndCombos(originalCode, nextCode, nombre, venta);
        savedFinalCode = nextCode;
      }
      syncComboDerivedFields();
      showInvStockFeedback(`✅ Stock actualizado (${nombre}: ${stock} u.) · Sincronizado en Operaciones`);
      showToast('✅ Artículo actualizado');
    } else {
      const newCode = (customCode && !db.inv.some(p => p.codigo === customCode)) ? customCode : getNextProductCode(db.inv);
      const newProd = {
        id: generateFixedProductId(),
        codigo: newCode,
        producto: nombre,
        aliases: cleanAliases,
        stock,
        costo,
        venta,
        updatedAt: Date.now()
      };
      await applyProductModalPhotoToRecord(newProd, newCode);
      db.inv.unshift(newProd);
      savedFinalCode = newCode;
      showInvStockFeedback(`✅ Producto agregado al stock (${nombre}: ${stock} u.)`);
      showToast('✅ Producto agregado al stock');
    }
  }

  syncInvAliasesToLocalStorage(db.inv);
  resetProductModalForm();
  currentProductModalThumb = '';
  closeModal('product-modal');
  await persistData();

  if (opCtx && savedFinalCode) {
    if (opCtx.autoAddCreated && opCtx.sourceContext === 'prod-pick-search') {
      addCartItem(savedFinalCode);
    } else if (opCtx.autoAddCreated && opCtx.sourceContext === 'edit-op-prod-search') {
      addEditOpCartItem(savedFinalCode);
    } else if (opCtx.autoAddCreated && opCtx.sourceContext === 'quick-prod-pick-search') {
      addQuickSingleProduct(savedFinalCode);
    } else if (opCtx.autoAddCreated && typeof opCtx.sourceContext === 'string' && opCtx.sourceContext.startsWith('batch-prod-')) {
      addBatchOpProduct(opCtx.sourceContext.slice(11), savedFinalCode);
    } else if (opCtx.autoAddCreated && typeof opCtx.sourceContext === 'string' && opCtx.sourceContext.startsWith('extra-prod-')) {
      addMovExtraOpProduct(opCtx.sourceContext.slice(11), savedFinalCode);
    } else {
      if (currentCart.length && typeof renderCart === 'function') renderCart();
      if (editOpCart.length && typeof renderEditOpCart === 'function') renderEditOpCart(false);
    }
    const movSugBox = document.getElementById('prod-pick-suggestions');
    if (movSugBox && movSugBox.style.display !== 'none') {
      renderProductSuggestions('prod-pick-search', 'prod-pick-suggestions', 'selectMovProductChip');
    }
    updateOpProductEditBtn('prod-pick-search', 'mov-edit-prod-btn');
    updateOpProductEditBtn('edit-op-prod-search', 'edit-op-edit-prod-btn');
    updateOpProductEditBtn('quick-prod-pick-search', 'quick-edit-prod-btn');
  } else {
    if (currentCart.length && typeof renderCart === 'function') renderCart();
    if (editOpCart.length && typeof renderEditOpCart === 'function') renderEditOpCart(false);
  }
}

function deleteProduct(codigo, onConfirmed = null) {
  const prod = (db.inv || []).find(x => x.codigo === codigo);
  if (!prod) return false;
  const isCombo = isInvCombo(prod);
  const cleanCode = String(prod.codigo || '').trim().toUpperCase();
  const pendingOrdersCount = (db.orders || []).filter(o =>
    (o.estado || 'PENDIENTE') !== 'ENTREGADO' &&
    Array.isArray(o.items) &&
    o.items.some(it => String(it.codigo || '').toUpperCase() === cleanCode)
  ).length;

  const extraMsg = pendingOrdersCount > 0
    ? `Figura en ${pendingOrdersCount} pedido(s) pendiente(s). Si lo movés a papelera, los movimientos históricos conservarán su registro.`
    : '';

  openTrashConfirmModal({
    typeLabel: isCombo ? '📦 Combo de Stock' : '📦 Artículo de Stock',
    itemTitle: `${prod.producto} (${prod.codigo})`,
    itemSub: `Stock: ${getEffectiveInvStock(prod)} · Venta: ${fmtMoney(prod.venta)}`,
    question: `¿Estás seguro de borrar este ${isCombo ? 'combo' : 'artículo'} y ponerlo en la papelera?`,
    extraWarning: extraMsg,
    onConfirm: async () => {
      moveProductToTrash(codigo);
      if (typeof onConfirmed === 'function') onConfirmed();
      await persistData();
      showInvStockFeedback(`🗑️ Enviado a papelera (${prod.producto})`);
      showToast('🗑️ Artículo movido a la papelera (24h)');
    }
  });
  return true;
}

function deleteProductFromModal() {
  const originalCode = document.getElementById('edit-prod-original-code')?.value;
  if (!originalCode) return;
  deleteProduct(originalCode, () => closeModal('product-modal'));
}

function deleteSelectedInventoryItems() {
  pruneInvSelection();
  const selectedCodes = Array.from(selectedInvCodes);
  if (!selectedCodes.length) {
    showToast('Marcá al menos un producto para eliminar');
    return false;
  }

  const codeSet = new Set(selectedCodes.map(c => String(c || '').trim().toUpperCase()));
  const targets = (db.inv || []).filter(p => codeSet.has(String(p.codigo || '').trim().toUpperCase()));
  if (!targets.length) {
    clearInvSelection();
    return false;
  }

  const targetCount = targets.length;
  const previewNames = targets.slice(0, 3).map(p => `${p.producto} (${p.codigo})`).join(', ');
  const itemSubTxt = targetCount > 3
    ? `${previewNames} y ${targetCount - 3} más`
    : previewNames;

  const pendingOrdersCount = (db.orders || []).filter(o =>
    (o.estado || 'PENDIENTE') !== 'ENTREGADO' &&
    Array.isArray(o.items) &&
    o.items.some(it => codeSet.has(String(it.codigo || '').trim().toUpperCase()))
  ).length;

  const affectedCombosCount = (db.inv || []).filter(c =>
    isInvCombo(c) &&
    !codeSet.has(String(c.codigo || '').trim().toUpperCase()) &&
    Array.isArray(c.components) &&
    c.components.some(comp => codeSet.has(String(comp.codigo || '').trim().toUpperCase()))
  ).length;

  const extraParts = [];
  if (pendingOrdersCount > 0) {
    extraParts.push(`Incluye artículos presentes en ${pendingOrdersCount} pedido(s) pendiente(s).`);
  }
  if (affectedCombosCount > 0) {
    extraParts.push(`${affectedCombosCount} combo(s) recalcularán sus componentes automáticamente.`);
  }

  openTrashConfirmModal({
    modalTitle: '🗑️ ¿Mover seleccionados a la Papelera?',
    typeLabel: `📦 ${targetCount} ${targetCount === 1 ? 'producto seleccionado' : 'productos seleccionados'}`,
    itemTitle: targetCount === 1
      ? `${targets[0].producto} (${targets[0].codigo})`
      : `Se moverán ${targetCount} productos a la Papelera (24h)`,
    itemSub: itemSubTxt,
    question: targetCount === 1
      ? '¿Confirmás mover este producto a la Papelera de 24h?'
      : `¿Confirmás mover estos ${targetCount} productos a la Papelera de 24h?`,
    extraWarning: extraParts.join(' '),
    confirmBtnText: `🗑️ Sí, mover (${targetCount}) a Papelera`,
    onConfirm: async () => {
      let movedCount = 0;

      targets.forEach(prod => {
        const entry = moveProductToTrash(prod.codigo, { deferSync: true });
        if (entry) movedCount++;
      });

      selectedInvCodes.clear();
      activeInvSummaryScope = 'ALL';
      if (typeof renderCart === 'function') renderCart();
      if (typeof renderEditOpCart === 'function') renderEditOpCart(true);
      syncComboDerivedFields();

      await persistData();
      showInvStockFeedback(`🗑️ ${movedCount} ${movedCount === 1 ? 'producto movido' : 'productos movidos'} a la papelera`);
      showToast(`🗑️ ${movedCount} ${movedCount === 1 ? 'producto movido' : 'productos movidos'} a la papelera (24h)`);
    }
  });
  return true;
}

/* --- COMBOS DINÁMICOS EN INVENTARIO (INTEGRADOS EN MODAL DE PRODUCTO) --- */
function renderComboComponentsList() {
  const listEl = document.getElementById('combo-components-list');
  if (!listEl) return;
  if (!currentComboComponents.length) {
    listEl.innerHTML = '<div class="muted" style="font-size:12px; padding:8px 2px;">Agregá al menos 1 producto físico para armar el combo.</div>';
    updateComboModalSummary();
    return;
  }

  listEl.innerHTML = currentComboComponents.map((comp, idx) => {
    const ref = (db.inv || []).find(x => x.codigo === comp.codigo && !isInvCombo(x));
    const st = ref ? Math.max(0, Number(ref.stock) || 0) : 0;
    const unitCost = ref ? Math.max(0, Number(ref.costo) || 0) : 0;
    const maxForThis = Math.floor(st / Math.max(1, comp.qty));
    return `
      <div class="combo-comp-item">
        <div class="combo-comp-info">
          <div class="font-bold">${escapeAttr(ref ? ref.producto : comp.producto)}</div>
          <div class="muted" style="font-size:11px;">Stock actual: ${st} u. · Alcanza p/ ${maxForThis} combos${unitCost > 0 ? ` · Costo u.: ${fmtMoney(unitCost)}` : ''}</div>
        </div>
        <div class="combo-comp-controls">
          <button type="button" class="step-btn" onclick="updateComboComponentQty(${idx}, -1)" title="Menos">−</button>
          <span class="combo-comp-qty-val">${comp.qty}x</span>
          <button type="button" class="step-btn" onclick="updateComboComponentQty(${idx}, 1)" title="Más">+</button>
          <button type="button" class="btn-icon btn-icon-del" onclick="removeComboComponentRow(${idx})" title="Quitar componente">✕</button>
        </div>
      </div>
    `;
  }).join('');

  updateComboModalSummary();
}

function addComboComponentRow(forcedCode = null) {
  const searchEl = document.getElementById('combo-comp-search');
  const qtyEl = document.getElementById('combo-comp-qty');
  const raw = (forcedCode || searchEl?.value || '').trim();
  const qty = Math.max(1, Math.round(Number(qtyEl?.value) || 1));

  if (!raw) {
    showToast('Buscá y seleccioná un producto del stock');
    if (searchEl) searchEl.focus();
    return;
  }

  const code = raw.split('|')[0].trim().toUpperCase();
  let prod = (db.inv || []).find(p => !isInvCombo(p) && String(p.codigo || '').toUpperCase() === code);
  if (!prod) {
    const matches = findProductSuggestions(raw, 1, { excludeCombos: true });
    if (matches.length) prod = matches[0].product;
  }
  if (!prod) {
    showToast('No se encontró un producto físico coincidente');
    return;
  }

  const existing = currentComboComponents.find(c => c.codigo === prod.codigo);
  if (existing) existing.qty += qty;
  else currentComboComponents.push({ codigo: prod.codigo, producto: prod.producto, qty });

  if (searchEl) searchEl.value = '';
  if (qtyEl) qtyEl.value = 1;
  hideSuggestionBox('combo-comp-suggestions');
  renderComboComponentsList();
  if (searchEl) searchEl.focus();
}

function updateComboComponentQty(idx, delta) {
  const item = currentComboComponents[idx];
  if (!item) return;
  const next = Math.max(1, (Number(item.qty) || 1) + delta);
  item.qty = next;
  renderComboComponentsList();
}

function removeComboComponentRow(idx) {
  currentComboComponents.splice(idx, 1);
  renderComboComponentsList();
}

function updateComboModalSummary() {
  const el = document.getElementById('combo-live-summary');
  if (!el) return;
  if (!currentComboComponents.length) {
    syncProductModalMarginFromPrices(0);
    el.className = 'field-hint-box inv-modal-profit-preview';
    el.innerHTML = 'Agregá productos arriba para calcular el <strong>stock disponible</strong>, el <strong>costo total</strong> y la <strong>ganancia</strong> del combo.';
    return;
  }

  const tempCombo = { isCombo: true, components: currentComboComponents };
  const avail = getComboAvailableStock(tempCombo);
  const costoTotal = computeComboCost(tempCombo);
  syncProductModalMarginFromPrices(costoTotal);
  const venta = Math.max(0, Number(document.getElementById('prod-venta')?.value) || 0);
  const ganancia = venta - costoTotal;
  const marginPct = calcInvMarginPct(costoTotal, venta);
  const pctStr = marginPct !== null ? ` (${marginPct > 0 ? '+' : ''}${marginPct}%)` : '';
  const ganCls = ganancia > 0 ? 'text-green' : (ganancia < 0 ? 'text-red' : 'muted');

  el.className = (costoTotal > 0 && ganancia < 0)
    ? 'field-hint-box inv-modal-profit-preview is-loss'
    : 'field-hint-box inv-modal-profit-preview';

  el.innerHTML = `
    <div>📦 Stock calculado automáticamente: <strong class="${avail <= 0 ? 'text-red' : 'text-green'}">${avail} combos disponibles</strong></div>
    <div>💵 Costo sumado de componentes: <strong>${costoTotal > 0 ? fmtMoney(costoTotal) : '$0 (sin costos cargados)'}</strong></div>
    <div>📈 Ganancia estimada por combo: <strong class="${ganCls}">${costoTotal > 0 ? `${ganancia > 0 ? '+' : ''}${fmtInvProfit(ganancia)}${pctStr}` : '—'}</strong></div>
  `;
}

/* --- FACTURAS (WMARK, VGR, MOSKU, OTRA) + ADJUNTOS MULTI-FORMATO + IA --- */
function getInvoiceBrandMeta(empresa) {
  const clean = stripAccents(String(empresa || '')).trim().toUpperCase();
  if (clean === 'WMARK') return INVOICE_BRANDS.WMARK;
  if (clean === 'VGR') return INVOICE_BRANDS.VGR;
  if (clean === 'MOSKU') return INVOICE_BRANDS.MOSKU;
  if (clean === 'OTRA' || clean === 'OTRO' || clean === 'EXTERNA') return INVOICE_BRANDS.OTRA;
  return null;
}

function getNextInvoiceNumber(empresa) {
  const meta = getInvoiceBrandMeta(empresa);
  const prefix = meta ? meta.prefix : 'FAC';
  const count = (db.invoices || []).filter(inv => (getInvoiceBrandMeta(inv.empresa)?.key || 'OTRA') === (meta ? meta.key : 'OTRA')).length + 1;
  return `${prefix}-${String(count).padStart(4, '0')}`;
}

function setInvoiceBrandFilter(brand, btnEl = null) {
  activeInvoiceBrandFilter = brand || 'TODAS';
  document.querySelectorAll('#invoice-brand-filters .chip').forEach(c => {
    c.classList.toggle('active', c.getAttribute('data-brand') === activeInvoiceBrandFilter);
  });
  document.querySelectorAll('.invoice-brand-card').forEach(card => {
    card.classList.toggle('active', card.getAttribute('data-brand-card') === activeInvoiceBrandFilter);
  });
  if (btnEl) btnEl.classList.add('active');
  renderInvoices();
}

function formatFileSizeShort(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function clearActivePreviewBlobUrls() {
  while (activePreviewBlobUrls.length) {
    const u = activePreviewBlobUrls.pop();
    try { URL.revokeObjectURL(u); } catch (e) {}
  }
}

function dataUrlToBlobUrl(dataUrl, fallbackMime = 'application/octet-stream') {
  try {
    const parts = String(dataUrl || '').split(',');
    if (parts.length < 2) return dataUrl;
    const mimeMatch = parts[0].match(/data:([^;]+);/i);
    const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: mime });
    const url = URL.createObjectURL(blob);
    activePreviewBlobUrls.push(url);
    return url;
  } catch (e) {
    return dataUrl;
  }
}

function detectInvoiceFileKind(fileName = '', mimeType = '') {
  const name = String(fileName || '').toLowerCase();
  const mime = String(mimeType || '').toLowerCase();
  if (mime.includes('pdf') || name.endsWith('.pdf')) return 'PDF';
  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(name)) return 'IMAGE';
  if (/\.(xlsx|xls|csv)$/i.test(name) || mime.includes('spreadsheet') || mime.includes('excel') || mime.includes('csv')) return 'EXCEL';
  if (name.endsWith('.docx') || mime.includes('wordprocessingml')) return 'DOCX';
  if (name.endsWith('.doc') || mime.includes('msword')) return 'DOC';
  if (name.endsWith('.txt') || mime.startsWith('text/')) return 'TXT';
  return 'OTHER';
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsTextUtf8(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsText(file, 'utf-8');
  });
}

function extractReadableTextFromLegacyDoc(arrayBuffer) {
  try {
    const bytes = new Uint8Array(arrayBuffer);
    let asciiRun = '';
    const lines = [];
    for (let i = 0; i < bytes.length; i++) {
      const ch = bytes[i];
      if ((ch >= 32 && ch <= 126) || ch === 10 || ch === 13 || (ch >= 160 && ch <= 255)) {
        asciiRun += String.fromCharCode(ch);
      } else {
        if (asciiRun.trim().length >= 4) lines.push(asciiRun.trim());
        asciiRun = '';
      }
    }
    if (asciiRun.trim().length >= 4) lines.push(asciiRun.trim());
    const joined = lines.filter(l => /[a-zA-Z0-9]{3,}/.test(l)).join('\n');
    return joined.slice(0, 12000);
  } catch (e) {
    return '';
  }
}

function sanitizeSheetTableHtml(rawHtml) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(rawHtml || ''), 'text/html');
  const table = doc.querySelector('table');
  if (!table) return '';
  table.className = 'invoice-excel-table';
  const rows = Array.from(table.querySelectorAll('tr'));
  rows.slice(180).forEach(r => r.remove());
  table.querySelectorAll('script, style, iframe, object, embed').forEach(el => el.remove());
  table.querySelectorAll('*').forEach(el => {
    Array.from(el.attributes).forEach(attr => {
      if (attr.name.toLowerCase().startsWith('on')) el.removeAttribute(attr.name);
    });
  });
  return table.outerHTML;
}

async function parseInvoiceAttachmentFile(file) {
  const fileName = file.name || 'comprobante';
  const fileType = file.type || '';
  const fileSize = file.size || 0;
  const kind = detectInvoiceFileKind(fileName, fileType);
  const dataUrl = await readFileAsDataUrl(file);
  let previewText = '';
  let previewTableHtml = '';

  if (kind === 'EXCEL') {
    if (typeof XLSX !== 'undefined') {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetNames = wb.SheetNames.slice(0, 2);
      const htmlBlocks = [];
      const textBlocks = [];
      sheetNames.forEach(sheetName => {
        const ws = wb.Sheets[sheetName];
        if (!ws) return;
        const rawTbl = XLSX.utils.sheet_to_html(ws, { editable: false });
        const cleanTbl = sanitizeSheetTableHtml(rawTbl);
        if (cleanTbl) {
          htmlBlocks.push(`<div class="invoice-sheet-title">Hoja: ${escapeAttr(sheetName)}</div>${cleanTbl}`);
        }
        const csvTxt = XLSX.utils.sheet_to_csv(ws);
        if (csvTxt && csvTxt.trim()) {
          textBlocks.push(`--- HOJA: ${sheetName} ---\n${csvTxt}`);
        }
      });
      previewTableHtml = htmlBlocks.join('');
      previewText = textBlocks.join('\n\n').slice(0, 24000);
    } else if (/\.csv$/i.test(fileName)) {
      previewText = await readFileAsTextUtf8(file);
    }
  } else if (kind === 'DOCX') {
    if (typeof mammoth !== 'undefined') {
      const buf = await file.arrayBuffer();
      const res = await mammoth.extractRawText({ arrayBuffer: buf });
      previewText = String(res.value || '').trim().slice(0, 24000);
    }
  } else if (kind === 'TXT') {
    previewText = (await readFileAsTextUtf8(file)).slice(0, 24000);
  } else if (kind === 'DOC') {
    const buf = await file.arrayBuffer();
    previewText = extractReadableTextFromLegacyDoc(buf);
  }

  return {
    fileName,
    fileType: fileType || kind,
    fileSize,
    kind,
    dataUrl,
    previewText,
    previewTableHtml,
    updatedAt: Date.now()
  };
}

function renderInvoicePreviewIntoElement(containerEl, att) {
  if (!containerEl) return;
  if (!att) {
    containerEl.style.display = 'none';
    containerEl.innerHTML = '';
    return;
  }

  const kind = att.kind || detectInvoiceFileKind(att.fileName, att.fileType);
  containerEl.style.display = 'block';

  if (kind === 'PDF') {
    const pdfUrl = dataUrlToBlobUrl(att.dataUrl, 'application/pdf');
    containerEl.innerHTML = `
      <div class="invoice-preview-head">Vista previa PDF · ${escapeAttr(att.fileName)}</div>
      <iframe class="invoice-preview-iframe" src="${pdfUrl}" title="Vista previa de factura PDF"></iframe>
    `;
    return;
  }

  if (kind === 'IMAGE') {
    containerEl.innerHTML = `
      <div class="invoice-preview-head">Vista previa de Imagen · Tocá para ampliar</div>
      <img src="${att.dataUrl}" class="invoice-preview-img" alt="${escapeAttr(att.fileName)}" onclick="openLightbox('${att.dataUrl}')" />
    `;
    return;
  }

  if (kind === 'EXCEL' && att.previewTableHtml) {
    containerEl.innerHTML = `
      <div class="invoice-preview-head">Planilla Excel / CSV · ${escapeAttr(att.fileName)}</div>
      <div class="invoice-preview-table-wrap">${att.previewTableHtml}</div>
    `;
    return;
  }

  if (att.previewText) {
    containerEl.innerHTML = `
      <div class="invoice-preview-head">Contenido del documento · ${escapeAttr(att.fileName)}</div>
      <pre class="invoice-preview-text">${escapeAttr(att.previewText)}</pre>
    `;
    return;
  }

  containerEl.innerHTML = `
    <div class="invoice-preview-head">${escapeAttr(att.fileName)}</div>
    <div class="muted" style="font-size:12.5px; padding:10px;">Archivo adjuntado correctamente (${escapeAttr(formatFileSizeShort(att.fileSize))}). Podés analizarlo con IA o guardarlo con la factura.</div>
  `;
}

function renderInvoiceModalAttachmentUI() {
  const dropzone = document.getElementById('invoice-file-dropzone');
  const bar = document.getElementById('invoice-attached-file-bar');
  const badgeEl = document.getElementById('invoice-attached-badge');
  const nameEl = document.getElementById('invoice-attached-name');
  const sizeEl = document.getElementById('invoice-attached-size');
  const previewBox = document.getElementById('invoice-file-preview-box');

  if (!currentInvoiceAttachment) {
    if (dropzone) dropzone.style.display = 'flex';
    if (bar) bar.style.display = 'none';
    if (previewBox) {
      previewBox.style.display = 'none';
      previewBox.innerHTML = '';
    }
    return;
  }

  const kind = currentInvoiceAttachment.kind || detectInvoiceFileKind(currentInvoiceAttachment.fileName, currentInvoiceAttachment.fileType);
  if (dropzone) dropzone.style.display = 'none';
  if (bar) bar.style.display = 'flex';
  if (badgeEl) badgeEl.textContent = kind;
  if (nameEl) nameEl.textContent = currentInvoiceAttachment.fileName || 'Documento adjunto';
  if (sizeEl) sizeEl.textContent = `${formatFileSizeShort(currentInvoiceAttachment.fileSize)} · Arrastrá otro archivo encima para reemplazar`;
  renderInvoicePreviewIntoElement(previewBox, currentInvoiceAttachment);
}

function setInvoiceModalMode(mode) {
  activeInvoiceModalMode = mode === 'MANUAL' ? 'MANUAL' : 'ATTACH';
  const btnAttach = document.getElementById('inv-mode-btn-attach');
  const btnManual = document.getElementById('inv-mode-btn-manual');
  const attachPanel = document.getElementById('invoice-attach-panel');
  const notasGroup = document.getElementById('invoice-notas-group');
  if (btnAttach) btnAttach.classList.toggle('active', activeInvoiceModalMode === 'ATTACH');
  if (btnManual) btnManual.classList.toggle('active', activeInvoiceModalMode === 'MANUAL');
  if (attachPanel) attachPanel.style.display = activeInvoiceModalMode === 'ATTACH' ? 'flex' : 'none';
  if (notasGroup) notasGroup.style.display = activeInvoiceModalMode === 'MANUAL' ? 'flex' : 'none';
}

function handleInvoiceDropzoneDrag(event, isOver) {
  if (isOver && !hasDragFiles(event)) return;
  event.preventDefault();
  event.stopPropagation();
  const panel = document.getElementById('invoice-attach-panel');
  const dz = document.getElementById('invoice-file-dropzone');
  if (!isOver && panel && event.relatedTarget && panel.contains && panel.contains(event.relatedTarget)) {
    return;
  }
  if (isOver && event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  if (dz) dz.classList.toggle('is-dragover', Boolean(isOver));
  if (panel) panel.classList.toggle('is-dragover', Boolean(isOver));
}

async function handleInvoiceFileDrop(event) {
  event.preventDefault();
  event.stopPropagation();
  const panel = document.getElementById('invoice-attach-panel');
  const dz = document.getElementById('invoice-file-dropzone');
  if (dz) dz.classList.remove('is-dragover');
  if (panel) panel.classList.remove('is-dragover');
  clearAllImageDragHighlights();
  const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
  if (file) await loadInvoiceFileIntoModal(file);
}

async function handleInvoiceFileSelect(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (file) await loadInvoiceFileIntoModal(file);
}

async function loadInvoiceFileIntoModal(file) {
  try {
    clearActivePreviewBlobUrls();
    const parsed = await parseInvoiceAttachmentFile(file);
    currentInvoiceAttachment = parsed;
    currentInvoiceAttachmentRemoved = false;
    renderInvoiceModalAttachmentUI();
    setInvoiceAiStatus('');
    showToast(`📎 Archivo listo: ${parsed.fileName}`);
  } catch (err) {
    console.error('Error leyendo archivo de factura:', err);
    showToast('No se pudo leer ese archivo');
  }
}

function removeInvoiceModalAttachment() {
  clearActivePreviewBlobUrls();
  currentInvoiceAttachment = null;
  currentInvoiceAttachmentRemoved = true;
  const input = document.getElementById('invoice-file-input');
  if (input) input.value = '';
  renderInvoiceModalAttachmentUI();
  setInvoiceAiStatus('');
}

function getInlineDataPayloadFromDataUrl(dataUrl, fallbackMime = 'application/pdf') {
  const raw = String(dataUrl || '');
  const idx = raw.indexOf(',');
  if (idx === -1) return null;
  const header = raw.slice(0, idx);
  const base64Data = raw.slice(idx + 1);
  const mimeMatch = header.match(/data:([^;]+);/i);
  return {
    mime_type: mimeMatch ? mimeMatch[1] : fallbackMime,
    data: base64Data
  };
}

let pendingInvoiceItemPhotoUid = '';

function sanitizeInvoiceItemCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

function getNextUniqueInvoiceProductCode(extraUsedCodes = []) {
  const virtualInv = [...(db.inv || []), ...extraUsedCodes.map(c => ({ codigo: c }))];
  return getNextProductCode(virtualInv);
}

function buildMatchedAiInvoiceItems(rawItems) {
  const items = Array.isArray(rawItems) ? rawItems : [];
  const usedCodes = [];

  return items.map((it, idx) => {
    const rawName = String(it.nombre || it.producto || it.descripcion || '').trim().toUpperCase();
    const qty = Math.max(1, Math.round(Number(it.cantidad ?? it.qty) || 1));
    const costoU = Math.max(0, Math.round(Number(it.costoUnitario ?? it.costo ?? it.precioUnitario) || 0));
    const subtotal = Math.max(0, Math.round(Number(it.subtotal) || (qty * costoU)));
    const matched = rawName ? findBestInventoryMatch(rawName) : null;

    let predictedCode = '';
    if (!matched) {
      predictedCode = getNextUniqueInvoiceProductCode(usedCodes);
      usedCodes.push(predictedCode);
    }

    const effectiveCosto = costoU || (qty > 0 ? Math.round(subtotal / qty) : 0);

    return {
      _uid: 'FACIT-' + (idx + 1) + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      codigo: matched ? String(matched.codigo || '').trim().toUpperCase() : predictedCode,
      nombre: rawName || (matched ? String(matched.producto || '').trim().toUpperCase() : 'PRODUCTO SIN NOMBRE'),
      _nameEdited: false,
      cantidad: qty,
      costoUnitario: effectiveCosto,
      subtotal: qty * effectiveCosto,
      matchedCodigo: matched ? matched.codigo : '__NEW__',
      predictedNewCode: predictedCode,
      ventaSugerida: matched ? Math.max(0, Number(matched.venta) || 0) : '',
      _photoFullDataUrl: '',
      _photoThumbDataUrl: '',
      _searchOpen: false,
      _searchQuery: ''
    };
  });
}

function getInvoiceItemMarginMeta(costo, venta) {
  const c = Math.max(0, Number(costo) || 0);
  const hasVenta = venta !== '' && venta !== null && venta !== undefined && Number(venta) > 0;
  if (!hasVenta || c <= 0) {
    return { text: 'Ganancia: —', cls: '' };
  }
  const pct = calcInvMarginPct(c, Number(venta) || 0);
  if (pct === null) return { text: 'Ganancia: —', cls: '' };
  const cls = pct > 0 ? 'is-positive' : (pct < 0 ? 'is-negative' : 'is-zero');
  const sign = pct > 0 ? '+' : '';
  return { text: `Ganancia: ${sign}${pct}%`, cls };
}

function syncInvoiceTotalsFromItems(forceUpdateForm = true) {
  if (!currentInvoiceAiDraft) return 0;
  const items = Array.isArray(currentInvoiceAiDraft.items) ? currentInvoiceAiDraft.items : [];
  const total = items.reduce((acc, it) => {
    const q = Math.max(1, Math.round(Number(it.cantidad) || 1));
    const c = Math.max(0, Math.round(Number(it.costoUnitario) || 0));
    it.subtotal = q * c;
    return acc + it.subtotal;
  }, 0);
  currentInvoiceAiDraft.montoTotal = total;

  const chip = document.getElementById('invoice-ai-total-chip');
  if (chip) chip.textContent = `Total ítems: ${fmtMoney(total)}`;

  if (forceUpdateForm) {
    const montoEl = document.getElementById('invoice-monto');
    if (montoEl) montoEl.value = total;
    const detalleEl = document.getElementById('invoice-detalle');
    if (detalleEl) {
      const summary = items
        .map(it => `${Math.max(1, Math.round(Number(it.cantidad) || 1))}x ${String(it.nombre || 'PRODUCTO').trim()}`)
        .filter(Boolean)
        .join(', ')
        .slice(0, 2000);
      detalleEl.value = summary || currentInvoiceAiDraft.observaciones || '';
    }
    const condEl = document.getElementById('invoice-condicion');
    const pagadoEl = document.getElementById('invoice-pagado');
    if (condEl && condEl.value === 'CONTADO' && pagadoEl) {
      pagadoEl.value = total;
    }
    onInvoiceCondicionChange();
  }
  return total;
}

function syncInvoiceAiDraftToFormFields() {
  if (!currentInvoiceAiDraft) return;
  const d = currentInvoiceAiDraft;
  if (d.empresa) selectInvoiceFormBrand(d.empresa);
  if (d.fecha && document.getElementById('invoice-fecha')) {
    document.getElementById('invoice-fecha').value = d.fecha;
  }
  if (d.numero && document.getElementById('invoice-numero')) {
    document.getElementById('invoice-numero').value = d.numero;
  }
  if (d.proveedorOCliente && document.getElementById('invoice-cliente')) {
    document.getElementById('invoice-cliente').value = d.proveedorOCliente;
  }
  const isCredit = d.condicion === 'CREDITO' || d.estado === 'PENDIENTE';
  if (document.getElementById('invoice-condicion')) {
    document.getElementById('invoice-condicion').value = isCredit ? 'CREDITO' : 'CONTADO';
  }
  if (document.getElementById('invoice-pagado')) {
    document.getElementById('invoice-pagado').value = isCredit ? 0 : Math.round(d.montoTotal || 0);
  }
  if ((d.items || []).length > 0) {
    syncInvoiceTotalsFromItems(true);
  } else {
    if (d.montoTotal > 0 && document.getElementById('invoice-monto')) {
      document.getElementById('invoice-monto').value = Math.round(d.montoTotal);
    }
    onInvoiceCondicionChange();
    if (document.getElementById('invoice-detalle')) {
      document.getElementById('invoice-detalle').value = (d.observaciones || '').slice(0, 2000);
    }
  }
  if (d.observaciones && document.getElementById('invoice-notas')) {
    document.getElementById('invoice-notas').value = d.observaciones;
  }
}

function updateInvoiceSaveButtonLabel() {
  const btn = document.getElementById('invoice-save-btn');
  if (!btn) return;
  const willImpact = Boolean(
    currentInvoiceAiDraft &&
    currentInvoiceAiDraft.impactStock &&
    Array.isArray(currentInvoiceAiDraft.items) &&
    currentInvoiceAiDraft.items.length > 0
  );
  btn.textContent = willImpact ? '✅ Guardar Factura e Impactar en Stock' : '💾 Guardar Factura';
}

function renderInvoiceItemSuggestionsHtml(uid, queryText) {
  const q = String(queryText || '').trim();
  const candidates = q
    ? findProductSuggestions(q, 8).map(s => s.product).filter(p => p && !isInvCombo(p))
    : (db.inv || []).filter(p => !isInvCombo(p)).slice(0, 8);

  if (!candidates.length) {
    return `<div class="muted" style="font-size:11.5px; padding:4px 2px;">Sin coincidencias en Stock. Podés crearlo como producto nuevo.</div>`;
  }

  return candidates.map(p => {
    const thumb = getInvThumbSrc(p);
    const safeCode = escapeAttr(p.codigo);
    return `
      <button type="button" class="invoice-item-suggest-opt" onclick="selectInvoiceAiItemProduct('${escapeAttr(uid)}', '${safeCode}')">
        ${thumb
          ? `<img src="${escapeAttr(thumb)}" class="invoice-item-suggest-thumb" alt="" />`
          : `<span class="invoice-item-suggest-thumb">📦</span>`}
        <div class="invoice-item-suggest-meta">
          <span class="invoice-item-suggest-title">${escapeAttr(p.codigo)} · ${escapeAttr(p.producto)}</span>
          <span class="invoice-item-suggest-sub">Stock: ${Number(p.stock) || 0} · Costo: ${fmtMoney(p.costo || 0)} · Venta: ${fmtMoney(p.venta || 0)}</span>
        </div>
      </button>
    `;
  }).join('');
}

function renderInvoiceAiReview() {
  const card = document.getElementById('invoice-ai-review-card');
  const manualBar = document.getElementById('invoice-manual-items-bar');
  if (!card) return;
  if (!currentInvoiceAiDraft) {
    card.style.display = 'none';
    card.innerHTML = '';
    if (manualBar) manualBar.style.display = 'flex';
    updateInvoiceSaveButtonLabel();
    return;
  }
  if (manualBar) manualBar.style.display = 'none';

  const d = currentInvoiceAiDraft;
  const isCompra = d.direccion === 'COMPRA_PROVEEDOR';
  const physProducts = (db.inv || []).filter(p => !isInvCombo(p));
  const itemsTotal = (d.items || []).reduce((acc, it) => acc + ((Math.max(1, Math.round(Number(it.cantidad) || 1))) * (Math.max(0, Math.round(Number(it.costoUnitario) || 0)))), 0);

  const itemsHtml = (d.items || []).length
    ? d.items.map(it => {
        const uidAttr = escapeAttr(it._uid);
        const matchedProd = (it.matchedCodigo && it.matchedCodigo !== '__NEW__')
          ? physProducts.find(p => p.codigo === it.matchedCodigo)
          : null;
        const isExisting = Boolean(matchedProd);
        const newStockVal = isExisting ? ((Number(matchedProd.stock) || 0) + (Math.max(1, Math.round(Number(it.cantidad) || 1)))) : (Math.max(1, Math.round(Number(it.cantidad) || 1)));
        const existingThumb = isExisting ? getInvThumbSrc(matchedProd) : '';
        const stagedThumb = it._photoThumbDataUrl || it._photoFullDataUrl || '';
        const displayThumb = stagedThumb || existingThumb;
        const displayCode = isExisting ? matchedProd.codigo : (it.codigo || it.predictedNewCode || 'AUTO');
        const rowSubtotal = Math.max(1, Math.round(Number(it.cantidad) || 1)) * Math.max(0, Math.round(Number(it.costoUnitario) || 0));
        const marginMeta = getInvoiceItemMarginMeta(it.costoUnitario, it.ventaSugerida);

        return `
          <div class="invoice-ai-item-row ${isExisting ? 'is-existing' : 'is-new'}" id="inv-ai-row-${uidAttr}">
            <div class="invoice-ai-item-head">
              <span class="kpi-badge ${isExisting ? 'badge-green' : 'badge-amber'}">
                ${isExisting ? `En Stock (${escapeAttr(matchedProd.codigo)})` : `✨ Producto Nuevo (${escapeAttr(displayCode)})`}
              </span>
              <span class="invoice-ai-stock-diff" id="inv-ai-diff-${uidAttr}">
                ${isExisting
                  ? `Stock: ${Number(matchedProd.stock) || 0} → <strong>${newStockVal}</strong> · Costo: ${fmtMoney(matchedProd.costo || 0)} → <strong>${fmtMoney(it.costoUnitario)}</strong>`
                  : `Stock inicial: <strong>${it.cantidad}</strong>`}
              </span>
              <div class="invoice-ai-item-head-actions">
                <button type="button" class="btn-sm btn-ghost" onclick="toggleInvoiceAiItemSearch('${uidAttr}')" title="Buscar y vincular producto en Inventario">${isExisting ? '🔎 Cambiar' : '🔎 Vincular'}</button>
                <button type="button" class="btn-icon btn-icon-del" onclick="removeInvoiceAiItem('${uidAttr}')" title="Eliminar producto">✕</button>
              </div>
            </div>

            ${it._searchOpen ? `
            <div class="invoice-item-search-box" id="inv-ai-searchbox-${uidAttr}">
              <div class="invoice-item-search-row">
                <input type="text" id="inv-ai-search-${uidAttr}" value="${escapeAttr(it._searchQuery || '')}" placeholder="Buscar por código o nombre en Stock..." oninput="onInvoiceAiItemSearchInput('${uidAttr}', this.value)" />
                ${isExisting ? `<button type="button" class="btn-sm btn-ghost" onclick="markInvoiceAiItemAsNew('${uidAttr}')">✨ Marcar nuevo</button>` : ''}
                <button type="button" class="btn-icon" onclick="toggleInvoiceAiItemSearch('${uidAttr}')" title="Cerrar buscador">✕</button>
              </div>
              <div class="invoice-item-suggest-list" id="inv-ai-suggest-${uidAttr}">
                ${renderInvoiceItemSuggestionsHtml(it._uid, it._searchQuery || '')}
              </div>
            </div>` : ''}

            <div class="invoice-ai-item-body">
              <div class="invoice-item-photo-wrap">
                <button
                  type="button"
                  class="invoice-item-photo-drop ${displayThumb ? 'has-photo' : ''}"
                  onclick="triggerInvoiceItemPhotoUpload('${uidAttr}')"
                  ondragenter="handleInvoiceItemPhotoDragOver(event, this)"
                  ondragover="handleInvoiceItemPhotoDragOver(event, this)"
                  ondragleave="handleInvoiceItemPhotoDragLeave(event, this)"
                  ondrop="handleInvoiceItemPhotoDrop(event, '${uidAttr}', this)"
                  title="Tocá o arrastrá una imagen para asignar foto a este producto"
                >
                  ${displayThumb
                    ? `<img src="${escapeAttr(displayThumb)}" alt="${escapeAttr(it.nombre)}" />
                       ${stagedThumb ? `<span class="invoice-item-photo-badge">Nueva</span>` : ''}`
                    : `<span style="font-size:18px; line-height:1;">📷</span>
                       <span class="invoice-item-photo-hint">Soltar o subir</span>`}
                </button>
                ${stagedThumb ? `<button type="button" class="invoice-item-photo-clear" onclick="clearInvoiceAiItemPhoto('${uidAttr}')" title="Quitar foto cargada">Quitar</button>` : ''}
              </div>

              <div class="invoice-ai-item-fields">
                <div class="invoice-ai-top-fields">
                  <div class="invoice-ai-field">
                    <label>Código ${isExisting ? '(vinculado)' : '(opc./auto)'}</label>
                    <input type="text" value="${escapeAttr(displayCode)}" ${isExisting ? 'readonly title="Para cambiar el código usá Cambiar / Vincular o Marcar nuevo"' : ''} placeholder="AUTO" oninput="updateInvoiceAiItemField('${uidAttr}', 'codigo', this.value)" />
                  </div>
                  <div class="invoice-ai-field">
                    <label>Nombre del producto</label>
                    <input type="text" value="${escapeAttr(it.nombre)}" placeholder="Ej: CLIPPER WMARK NG-202" oninput="updateInvoiceAiItemField('${uidAttr}', 'nombre', this.value)" />
                  </div>
                </div>

                <div class="invoice-ai-item-grid">
                  <div class="invoice-ai-field">
                    <label>Cant.</label>
                    <input type="number" min="1" step="1" value="${it.cantidad}" oninput="updateInvoiceAiItemField('${uidAttr}', 'cantidad', this.value)" />
                  </div>
                  <div class="invoice-ai-field">
                    <label>Costo u. ($)</label>
                    <input type="number" min="0" step="any" value="${it.costoUnitario}" oninput="updateInvoiceAiItemField('${uidAttr}', 'costoUnitario', this.value)" />
                  </div>
                  <div class="invoice-ai-field">
                    <label>${isExisting ? 'Venta u. ($)' : 'Precio Venta ($)'}</label>
                    <input type="number" min="0" step="any" value="${it.ventaSugerida !== '' ? it.ventaSugerida : ''}" placeholder="${isExisting ? String(Math.max(0, Number(matchedProd.venta) || 0)) : '0'}" oninput="updateInvoiceAiItemField('${uidAttr}', 'ventaSugerida', this.value)" />
                  </div>
                </div>

                <div class="invoice-ai-metrics-row">
                  <span>Subtotal: <strong id="inv-ai-sub-${uidAttr}">${fmtMoney(rowSubtotal)}</strong></span>
                  <span class="invoice-margin-pill ${marginMeta.cls}" id="inv-ai-margin-${uidAttr}">${marginMeta.text}</span>
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('')
    : `<div class="muted" style="font-size:12.5px; padding:8px 0;">No hay productos en la lista. Tocá <strong>"+ Agregar producto"</strong> para sumar ítems manualmente.</div>`;

  card.style.display = 'flex';
  card.innerHTML = `
    <div class="invoice-ai-review-head">
      <div class="invoice-ai-direction-pills">
        <button type="button" class="inv-seg-btn ${isCompra ? 'active' : ''}" onclick="setInvoiceAiDirection('COMPRA_PROVEEDOR')">📥 Compra a Proveedor → Ingresa a Stock</button>
        <button type="button" class="inv-seg-btn ${!isCompra ? 'active' : ''}" onclick="setInvoiceAiDirection('VENTA_CLIENTE')">📤 Factura a Cliente</button>
      </div>
      <button type="button" class="btn-icon" onclick="dismissInvoiceAiReview()" title="Ocultar lista de productos">✕</button>
    </div>

    <div class="invoice-ai-items-list">${itemsHtml}</div>

    <div class="invoice-ai-footer-bar">
      <button type="button" class="btn-sm btn-ghost" onclick="addInvoiceAiItem()">➕ Agregar producto</button>
      <span class="invoice-ai-total-chip" id="invoice-ai-total-chip">Total ítems: ${fmtMoney(itemsTotal)}</span>
    </div>

    ${(d.items || []).length ? `
    <label class="invoice-ai-impact-check">
      <input type="checkbox" id="invoice-impact-stock-chk" ${d.impactStock ? 'checked' : ''} onchange="toggleInvoiceAiImpactStock(this.checked)" />
      <span><strong>Actualizar stock y precios en Inventario al guardar</strong> (suma cantidades, actualiza costo/venta/foto y crea productos nuevos con ID PROD_…)${d._isEditingExisting ? `<span class="muted" style="display:block; font-size:11.5px; margin-top:2px;">(Edición: desactivado por defecto para no duplicar stock ya sumado)</span>` : ''}</span>
    </label>` : ''}
  `;
  updateInvoiceSaveButtonLabel();
}

function setInvoiceAiDirection(dir) {
  if (!currentInvoiceAiDraft) return;
  currentInvoiceAiDraft.direccion = dir === 'VENTA_CLIENTE' ? 'VENTA_CLIENTE' : 'COMPRA_PROVEEDOR';
  currentInvoiceAiDraft.impactStock = currentInvoiceAiDraft.direccion === 'COMPRA_PROVEEDOR' && (currentInvoiceAiDraft.items || []).length > 0;
  renderInvoiceAiReview();
}

function toggleInvoiceAiImpactStock(checked) {
  if (!currentInvoiceAiDraft) return;
  currentInvoiceAiDraft.impactStock = Boolean(checked);
  updateInvoiceSaveButtonLabel();
}

function ensureInvoiceAiDraftAndAddItem() {
  if (!currentInvoiceAiDraft) {
    currentInvoiceAiDraft = {
      direccion: 'COMPRA_PROVEEDOR',
      empresa: document.getElementById('invoice-empresa')?.value || 'OTRA',
      proveedorOCliente: document.getElementById('invoice-cliente')?.value || '',
      fecha: document.getElementById('invoice-fecha')?.value || todayISO(),
      numero: document.getElementById('invoice-numero')?.value || '',
      montoTotal: Math.max(0, Number(document.getElementById('invoice-monto')?.value) || 0),
      condicion: document.getElementById('invoice-condicion')?.value === 'CREDITO' ? 'CREDITO' : 'CONTADO',
      estado: document.getElementById('invoice-estado')?.value || 'PAGADA',
      observaciones: document.getElementById('invoice-notas')?.value || '',
      items: [],
      impactStock: true
    };
  }
  addInvoiceAiItem();
}

function addInvoiceAiItem() {
  if (!currentInvoiceAiDraft) {
    ensureInvoiceAiDraftAndAddItem();
    return;
  }
  if (!Array.isArray(currentInvoiceAiDraft.items)) currentInvoiceAiDraft.items = [];
  const usedCodes = currentInvoiceAiDraft.items
    .filter(x => x.matchedCodigo === '__NEW__')
    .map(x => x.codigo || x.predictedNewCode)
    .filter(Boolean);
  const newCode = getNextUniqueInvoiceProductCode(usedCodes);
  const newItem = {
    _uid: 'FACIT-MAN-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
    codigo: newCode,
    nombre: '',
    _nameEdited: true,
    cantidad: 1,
    costoUnitario: 0,
    subtotal: 0,
    matchedCodigo: '__NEW__',
    predictedNewCode: newCode,
    ventaSugerida: '',
    _photoFullDataUrl: '',
    _photoThumbDataUrl: '',
    _searchOpen: true,
    _searchQuery: ''
  };
  currentInvoiceAiDraft.items.push(newItem);
  if (currentInvoiceAiDraft.direccion === 'COMPRA_PROVEEDOR') {
    currentInvoiceAiDraft.impactStock = true;
  }
  renderInvoiceAiReview();
  syncInvoiceTotalsFromItems(true);
  setTimeout(() => {
    const searchEl = document.getElementById('inv-ai-search-' + newItem._uid);
    if (searchEl && typeof searchEl.focus === 'function') searchEl.focus();
  }, 20);
}

function toggleInvoiceAiItemSearch(uid) {
  if (!currentInvoiceAiDraft) return;
  const item = (currentInvoiceAiDraft.items || []).find(x => x._uid === uid);
  if (!item) return;
  item._searchOpen = !item._searchOpen;
  if (item._searchOpen && !item._searchQuery) {
    item._searchQuery = item.matchedCodigo === '__NEW__' ? (item.nombre || '') : '';
  }
  renderInvoiceAiReview();
  if (item._searchOpen) {
    setTimeout(() => {
      const el = document.getElementById('inv-ai-search-' + uid);
      if (el && typeof el.focus === 'function') el.focus();
    }, 20);
  }
}

function onInvoiceAiItemSearchInput(uid, val) {
  if (!currentInvoiceAiDraft) return;
  const item = (currentInvoiceAiDraft.items || []).find(x => x._uid === uid);
  if (!item) return;
  item._searchQuery = String(val || '');
  const listEl = document.getElementById('inv-ai-suggest-' + uid);
  if (listEl) {
    listEl.innerHTML = renderInvoiceItemSuggestionsHtml(uid, item._searchQuery);
  }
}

function selectInvoiceAiItemProduct(uid, codigo) {
  if (!currentInvoiceAiDraft) return;
  const item = (currentInvoiceAiDraft.items || []).find(x => x._uid === uid);
  if (!item) return;
  const cleanCode = String(codigo || '').trim().toUpperCase();
  const prod = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === cleanCode && !isInvCombo(p));
  if (!prod) return;

  item.matchedCodigo = prod.codigo;
  item.codigo = prod.codigo;
  item.nombre = String(prod.producto || '').trim().toUpperCase();
  item._nameEdited = false;
  if (!(Number(item.costoUnitario) > 0) && Number(prod.costo) > 0) {
    item.costoUnitario = Math.round(Number(prod.costo) || 0);
  }
  item.ventaSugerida = Math.max(0, Math.round(Number(prod.venta) || 0));
  item.subtotal = item.cantidad * item.costoUnitario;
  item._searchOpen = false;
  item._searchQuery = '';
  renderInvoiceAiReview();
  syncInvoiceTotalsFromItems(true);
}

function markInvoiceAiItemAsNew(uid) {
  if (!currentInvoiceAiDraft) return;
  const item = (currentInvoiceAiDraft.items || []).find(x => x._uid === uid);
  if (!item) return;
  const usedCodes = (currentInvoiceAiDraft.items || [])
    .filter(x => x._uid !== uid && x.matchedCodigo === '__NEW__')
    .map(x => x.codigo || x.predictedNewCode)
    .filter(Boolean);
  const newCode = item.predictedNewCode || getNextUniqueInvoiceProductCode(usedCodes);
  item.matchedCodigo = '__NEW__';
  item.predictedNewCode = newCode;
  item.codigo = newCode;
  item._nameEdited = true;
  item._searchOpen = false;
  item._searchQuery = '';
  renderInvoiceAiReview();
}

function triggerInvoiceItemPhotoUpload(uid) {
  pendingInvoiceItemPhotoUid = String(uid || '');
  const input = document.getElementById('invoice-item-photo-input');
  if (input) {
    input.value = '';
    input.click();
  }
}

async function applyPhotoFileToInvoiceAiItem(uid, file) {
  if (!currentInvoiceAiDraft || !uid || !file) return false;
  if (!isImageFile(file)) {
    showToast('⚠️ Arrastrá o elegí un archivo de imagen válido');
    return false;
  }
  const item = (currentInvoiceAiDraft.items || []).find(x => x._uid === uid);
  if (!item) return false;

  try {
    const { fullDataUrl, thumbDataUrl } = await processProductPhotoVariants(file);
    item._photoFullDataUrl = fullDataUrl;
    item._photoThumbDataUrl = thumbDataUrl;
    renderInvoiceAiReview();
    showToast(`📷 Foto lista para "${item.nombre || 'este producto'}" (se guarda al confirmar la factura)`);
    return true;
  } catch (err) {
    console.error('Error procesando foto de ítem de factura:', err);
    showToast('No se pudo procesar esa foto');
    return false;
  }
}

async function handleInvoiceItemPhotoSelect(event) {
  const file = event?.target?.files?.[0];
  const uid = pendingInvoiceItemPhotoUid;
  pendingInvoiceItemPhotoUid = '';
  if (event?.target) event.target.value = '';
  if (!file || !uid) return;
  await applyPhotoFileToInvoiceAiItem(uid, file);
}

function clearInvoiceAiItemPhoto(uid) {
  if (!currentInvoiceAiDraft) return;
  const item = (currentInvoiceAiDraft.items || []).find(x => x._uid === uid);
  if (!item) return;
  item._photoFullDataUrl = '';
  item._photoThumbDataUrl = '';
  renderInvoiceAiReview();
}

function clearInvoicePanelDragHighlightOnly() {
  const panel = document.getElementById('invoice-attach-panel');
  const dz = document.getElementById('invoice-file-dropzone');
  if (panel) panel.classList.remove('is-dragover');
  if (dz) dz.classList.remove('is-dragover');
}

function handleInvoiceItemPhotoDragOver(event, el) {
  if (!hasDragFiles(event)) return;
  event.preventDefault();
  event.stopPropagation();
  clearInvoicePanelDragHighlightOnly();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  if (el && el.classList && !el.classList.contains('is-photo-dragover')) {
    document.querySelectorAll('.is-photo-dragover').forEach(node => {
      if (node !== el) node.classList.remove('is-photo-dragover');
    });
    el.classList.add('is-photo-dragover');
  }
}

function handleInvoiceItemPhotoDragLeave(event, el) {
  event.preventDefault();
  event.stopPropagation();
  if (!el || !el.classList) return;
  if (event.relatedTarget && el.contains && el.contains(event.relatedTarget)) return;
  el.classList.remove('is-photo-dragover');
}

async function handleInvoiceItemPhotoDrop(event, uid, el) {
  event.preventDefault();
  event.stopPropagation();
  if (el && el.classList) el.classList.remove('is-photo-dragover');
  clearInvoicePanelDragHighlightOnly();
  clearAllImageDragHighlights();
  const files = extractDroppedImageFiles(event);
  if (!files.length) {
    showToast('⚠️ Soltá una imagen válida (JPG, PNG o WEBP) para la foto del producto');
    return;
  }
  await applyPhotoFileToInvoiceAiItem(uid, files[0]);
}

function updateInvoiceAiItemField(uid, field, val) {
  if (!currentInvoiceAiDraft) return;
  const item = (currentInvoiceAiDraft.items || []).find(x => x._uid === uid);
  if (!item) return;

  if (field === 'matchedCodigo') {
    if (val && val !== '__NEW__') {
      selectInvoiceAiItemProduct(uid, val);
    } else {
      markInvoiceAiItemAsNew(uid);
    }
    return;
  }
  if (field === 'codigo' && item.matchedCodigo === '__NEW__') {
    const clean = sanitizeInvoiceItemCode(val);
    item.codigo = clean;
    item.predictedNewCode = clean;
    return;
  }
  if (field === 'nombre') {
    item.nombre = String(val || '').toUpperCase();
    item._nameEdited = true;
    syncInvoiceTotalsFromItems(true);
    return;
  }
  if (field === 'cantidad') {
    item.cantidad = Math.max(1, Math.round(Number(val) || 1));
    item.subtotal = item.cantidad * item.costoUnitario;
  }
  if (field === 'costoUnitario') {
    item.costoUnitario = Math.max(0, Math.round(Number(val) || 0));
    item.subtotal = item.cantidad * item.costoUnitario;
  }
  if (field === 'ventaSugerida') {
    item.ventaSugerida = val === '' ? '' : Math.max(0, Math.round(Number(val) || 0));
  }

  const subEl = document.getElementById('inv-ai-sub-' + uid);
  if (subEl) subEl.textContent = fmtMoney(item.subtotal);
  const marginEl = document.getElementById('inv-ai-margin-' + uid);
  if (marginEl) {
    const mm = getInvoiceItemMarginMeta(item.costoUnitario, item.ventaSugerida);
    marginEl.textContent = mm.text;
    marginEl.className = `invoice-margin-pill ${mm.cls}`.trim();
  }
  const diffEl = document.getElementById('inv-ai-diff-' + uid);
  if (diffEl) {
    const matchedProd = (item.matchedCodigo && item.matchedCodigo !== '__NEW__')
      ? (db.inv || []).find(p => p.codigo === item.matchedCodigo && !isInvCombo(p))
      : null;
    if (matchedProd) {
      const nextStock = (Number(matchedProd.stock) || 0) + item.cantidad;
      diffEl.innerHTML = `Stock: ${Number(matchedProd.stock) || 0} → <strong>${nextStock}</strong> · Costo: ${fmtMoney(matchedProd.costo || 0)} → <strong>${fmtMoney(item.costoUnitario)}</strong>`;
    } else {
      diffEl.innerHTML = `Stock inicial: <strong>${item.cantidad}</strong>`;
    }
  }
  syncInvoiceTotalsFromItems(true);
}

function removeInvoiceAiItem(uid) {
  if (!currentInvoiceAiDraft) return;
  currentInvoiceAiDraft.items = (currentInvoiceAiDraft.items || []).filter(x => x._uid !== uid);
  if (!currentInvoiceAiDraft.items.length) currentInvoiceAiDraft.impactStock = false;
  syncInvoiceTotalsFromItems(true);
  renderInvoiceAiReview();
}

let isAnalyzingInvoiceAi = false;
const invoiceAiCompressedCache = new WeakMap();

const INVOICE_AI_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    direccion: { type: 'string', enum: ['COMPRA_PROVEEDOR', 'VENTA_CLIENTE'] },
    empresa: { type: 'string', enum: ['WMARK', 'VGR', 'MOSKU', 'OTRA'] },
    proveedorOCliente: { type: 'string' },
    fecha: { type: 'string' },
    numero: { type: 'string' },
    montoTotal: { type: 'number' },
    estado: { type: 'string', enum: ['PAGADA', 'PENDIENTE'] },
    observaciones: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          nombre: { type: 'string' },
          cantidad: { type: 'number' },
          costoUnitario: { type: 'number' },
          subtotal: { type: 'number' }
        },
        required: ['nombre', 'cantidad', 'costoUnitario', 'subtotal']
      }
    }
  },
  required: ['direccion', 'empresa', 'proveedorOCliente', 'fecha', 'numero', 'montoTotal', 'estado', 'items']
};

function setInvoiceAiStatus(message = '', state = '') {
  const el = document.getElementById('invoice-ai-status');
  if (!el) return;
  if (!message) {
    el.style.display = 'none';
    el.textContent = '';
    el.className = 'invoice-ai-status';
    return;
  }
  el.textContent = message;
  el.className = `invoice-ai-status${state ? ' is-' + state : ''}`;
  el.style.display = 'flex';
}

function estimateBase64DataUrlBytes(dataUrl) {
  const raw = String(dataUrl || '');
  const idx = raw.indexOf(',');
  if (idx === -1) return 0;
  const b64 = raw.slice(idx + 1).replace(/\s+/g, '');
  const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

async function compressInvoiceImageForAI(dataUrl, maxSide = 1440, quality = 0.78) {
  const originalBytes = estimateBase64DataUrlBytes(dataUrl);
  const img = await loadImageElementFromSrc(dataUrl);
  let width = img.naturalWidth || img.width || 0;
  let height = img.naturalHeight || img.height || 0;
  if (!width || !height) {
    return { dataUrl, originalBytes, compressedBytes: originalBytes, width, height, didCompress: false };
  }

  const needsResize = width > maxSide || height > maxSide;
  if (needsResize) {
    if (width >= height) {
      height = Math.max(1, Math.round((height * maxSide) / width));
      width = maxSide;
    } else {
      width = Math.max(1, Math.round((width * maxSide) / height));
      height = maxSide;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const jpegUrl = canvas.toDataURL('image/jpeg', quality);
  const compressedBytes = estimateBase64DataUrlBytes(jpegUrl);
  const isAlreadySmallJpeg = /^data:image\/jpeg;base64,/i.test(String(dataUrl || '')) && !needsResize;

  if (isAlreadySmallJpeg || (compressedBytes > 0 && originalBytes > 0 && compressedBytes >= originalBytes)) {
    return { dataUrl, originalBytes, compressedBytes: originalBytes, width: img.naturalWidth || width, height: img.naturalHeight || height, didCompress: false };
  }
  return { dataUrl: jpegUrl, originalBytes, compressedBytes, width, height, didCompress: true };
}

function compactInvoiceTextForAI(text, maxChars = 12000) {
  return String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .filter(line => line && !/^[,;\s|]+$/.test(line))
    .join('\n')
    .slice(0, maxChars)
    .trim();
}

function buildCompactInvoiceCatalogHint(textHint = '') {
  const cleaned = compactInvoiceTextForAI(textHint, 4000);
  if (!cleaned) return '';
  const norm = (s) => stripAccents(String(s || '').toLowerCase());
  const haystack = norm(cleaned);
  const tokens = Array.from(new Set(haystack.split(/[^a-z0-9]+/).filter(t => t.length >= 3)));
  if (!tokens.length) return '';

  const ranked = (db.inv || [])
    .filter(p => !isInvCombo(p) && p.producto)
    .map(p => {
      const nameNorm = norm(`${p.codigo || ''} ${p.producto || ''}`);
      let score = 0;
      if (p.codigo && haystack.includes(norm(p.codigo))) score += 5;
      for (const tok of tokens) {
        if (nameNorm.includes(tok)) score += 1;
      }
      return { p, score };
    })
    .filter(entry => entry.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map(({ p }) => `${p.codigo}:${String(p.producto).slice(0, 38)}`);

  return ranked.length ? `Referencia breve: ${ranked.join(' | ')}\n` : '';
}

function dismissInvoiceAiReview() {
  currentInvoiceAiDraft = null;
  renderInvoiceAiReview();
  setInvoiceAiStatus('');
}

async function analyzeInvoiceWithAI() {
  if (isAnalyzingInvoiceAi) return;

  if (!config.geminiKey) {
    showToast('Configurá tu Gemini API Key en Nube & IA para usar la IA');
    closeModal('invoice-modal');
    switchTab('nube');
    return;
  }

  const rawText = (document.getElementById('invoice-raw-text')?.value || '').trim();
  const att = currentInvoiceAttachment;
  if (!att && !rawText) {
    showToast('Adjuntá un archivo o pegá el texto de la factura para analizarla');
    return;
  }

  isAnalyzingInvoiceAi = true;
  const startedAt = performance.now();
  const btn = document.getElementById('btn-analyze-invoice-ai');
  const prevBtnText = btn ? btn.textContent : '✨ Analizar Factura con IA';
  const setBtnLabel = (txt) => {
    if (!btn) return;
    btn.disabled = true;
    btn.classList.add('is-loading');
    btn.textContent = txt;
  };

  let sizeNote = '';

  try {
    const parts = [];
    const compactedPreview = att && att.previewText ? compactInvoiceTextForAI(att.previewText, 12000) : '';
    const compactedRaw = compactInvoiceTextForAI(rawText, 3000);

    if (att) {
      const kind = att.kind || detectInvoiceFileKind(att.fileName, att.fileType);
      if (kind === 'IMAGE') {
        let compressed = invoiceAiCompressedCache.get(att);
        if (!compressed) {
          setBtnLabel('Optimizando imagen...');
          setInvoiceAiStatus('Optimizando imagen para enviarla más rápido...', 'working');
          compressed = await compressInvoiceImageForAI(att.dataUrl, 1440, 0.78);
          invoiceAiCompressedCache.set(att, compressed);
        }
        if (compressed.didCompress && compressed.originalBytes > compressed.compressedBytes) {
          sizeNote = ` (${formatFileSizeShort(compressed.originalBytes)} → ${formatFileSizeShort(compressed.compressedBytes)})`;
        }
        const inlineObj = getInlineDataPayloadFromDataUrl(compressed.dataUrl, 'image/jpeg');
        if (inlineObj) parts.push({ inline_data: inlineObj });
      } else if (kind === 'PDF') {
        const inlineObj = getInlineDataPayloadFromDataUrl(att.dataUrl, 'application/pdf');
        if (inlineObj) parts.push({ inline_data: inlineObj });
      }
      if (compactedPreview) {
        parts.push({ text: `TEXTO DEL ARCHIVO (${att.fileName}):\n${compactedPreview}` });
      }
    }

    if (compactedRaw) {
      parts.push({ text: `ACLARACIÓN:\n${compactedRaw}` });
    }

    setBtnLabel('Leyendo factura...');
    setInvoiceAiStatus(`Leyendo factura con IA...${sizeNote}`, 'working');

    const catalogHint = buildCompactInvoiceCatalogHint([compactedPreview, compactedRaw].filter(Boolean).join('\n'));
    const promptText = `Extraé datos de esta factura de barbería (Argentina, ARS). Respondé SOLO el JSON del esquema.
${catalogHint}Reglas: compra a proveedor/mayorista (Wmark/VGR/Mosku/otro)=COMPRA_PROVEEDOR; venta a cliente=VENTA_CLIENTE. Marca WMARK/VGR/MOSKU/OTRA. Montos numéricos positivos sin $. Si falta fecha usá ${todayISO()}. Incluí cada producto en items con nombre en MAYÚSCULAS, cantidad, costoUnitario y subtotal.`;

    parts.push({ text: promptText });

    const rawAi = await callGeminiWithFallback(parts, {
      responseSchema: INVOICE_AI_RESPONSE_SCHEMA,
      thinkingLevel: 'minimal'
    });
    const data = Array.isArray(rawAi?.operaciones) ? (rawAi.operaciones[0] || {}) : (rawAi || {});

    const dir = String(data.direccion || '').toUpperCase().includes('VENTA') ? 'VENTA_CLIENTE' : 'COMPRA_PROVEEDOR';
    const brandMeta = getInvoiceBrandMeta(data.empresa) || INVOICE_BRANDS.OTRA;
    const rawDate = String(data.fecha || '').trim();
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();
    const matchedItems = buildMatchedAiInvoiceItems(data.items);
    const itemsSum = matchedItems.reduce((acc, it) => acc + (Number(it.subtotal) || 0), 0);
    const montoTotal = Math.max(0, Math.round(Number(data.montoTotal) || itemsSum || 0));

    const aiEstado = String(data.estado || '').toUpperCase().includes('PEND') ? 'PENDIENTE' : 'PAGADA';
    currentInvoiceAiDraft = {
      direccion: dir,
      empresa: brandMeta.key,
      proveedorOCliente: String(data.proveedorOCliente || data.cliente || data.proveedor || '').trim().toUpperCase(),
      fecha: validDate,
      numero: String(data.numero || '').trim().toUpperCase(),
      montoTotal,
      condicion: aiEstado === 'PENDIENTE' ? 'CREDITO' : 'CONTADO',
      estado: aiEstado,
      observaciones: String(data.observaciones || '').trim(),
      items: matchedItems,
      impactStock: dir === 'COMPRA_PROVEEDOR' && matchedItems.length > 0
    };

    syncInvoiceAiDraftToFormFields();
    renderInvoiceAiReview();
    const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(1);
    setInvoiceAiStatus(`✓ Listo en ${elapsedSec}s · ${matchedItems.length} ítem(s) detectado(s)${sizeNote}`, 'done');
    showToast(`✨ Factura analizada en ${elapsedSec}s: ${matchedItems.length} ítem(s)`);
  } catch (err) {
    console.error('Error analizando factura con IA:', err);
    const errMsg = err.message || 'No se pudo analizar la factura con IA';
    setInvoiceAiStatus(`⚠️ ${errMsg}`, 'error');
    showToast(`⚠️ ${errMsg}`);
  } finally {
    isAnalyzingInvoiceAi = false;
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('is-loading');
      btn.textContent = prevBtnText || '✨ Analizar Factura con IA';
    }
  }
}

async function persistInvoiceItemPhotoToStock(prod, fullDataUrl, thumbDataUrl, nowTs) {
  if (!prod || !fullDataUrl) return false;
  const cleanCode = String(prod.codigo || '').trim().toUpperCase();
  if (!cleanCode) return false;
  const rec = {
    codigo: cleanCode,
    fullDataUrl,
    thumbDataUrl: thumbDataUrl || '',
    updatedAt: nowTs
  };
  invPhotoCache.set(cleanCode, rec);
  await idbPut(MEDIA_STORE_PHOTOS, rec);
  prod.hasPhoto = true;
  prod.thumb = thumbDataUrl || '';
  prod.updatedAt = nowTs;
  delete prod.foto;
  delete prod.photoUrl;
  enqueueMediaSync('INV::' + cleanCode, false);
  return true;
}

async function applyInvoiceAiStockImpact() {
  if (!currentInvoiceAiDraft || !currentInvoiceAiDraft.impactStock) return { updated: 0, created: 0, photosSaved: 0 };
  let updated = 0;
  let created = 0;
  let photosSaved = 0;
  const nowTs = Date.now();

  for (const it of (currentInvoiceAiDraft.items || [])) {
    const qty = Math.max(1, Math.round(Number(it.cantidad) || 1));
    const costo = Math.max(0, Math.round(Number(it.costoUnitario) || 0));
    const hasVenta = it.ventaSugerida !== '' && it.ventaSugerida !== null && it.ventaSugerida !== undefined && Number(it.ventaSugerida) > 0;
    const ventaVal = hasVenta ? Math.max(0, Math.round(Number(it.ventaSugerida) || 0)) : 0;
    const cleanName = String(it.nombre || '').trim().toUpperCase();
    const hasStagedPhoto = Boolean(it._photoFullDataUrl);

    if (it.matchedCodigo && it.matchedCodigo !== '__NEW__') {
      const prod = (db.inv || []).find(p => p.codigo === it.matchedCodigo && !isInvCombo(p));
      if (prod) {
        prod.stock = (Number(prod.stock) || 0) + qty;
        if (costo > 0) prod.costo = costo;
        if (hasVenta) prod.venta = ventaVal;
        if (it._nameEdited && cleanName) prod.producto = cleanName;
        prod.updatedAt = nowTs;
        if (hasStagedPhoto) {
          await persistInvoiceItemPhotoToStock(prod, it._photoFullDataUrl, it._photoThumbDataUrl, nowTs);
          photosSaved++;
        }
        it._resolvedProductId = prod.id || '';
        it._resolvedCodigo = prod.codigo || '';
        updated++;
        continue;
      }
    }

    if (!cleanName) continue;
    const exact = findExactInventoryMatch(cleanName);
    if (exact && !isInvCombo(exact)) {
      exact.stock = (Number(exact.stock) || 0) + qty;
      if (costo > 0) exact.costo = costo;
      if (hasVenta) exact.venta = ventaVal;
      exact.updatedAt = nowTs;
      if (hasStagedPhoto) {
        await persistInvoiceItemPhotoToStock(exact, it._photoFullDataUrl, it._photoThumbDataUrl, nowTs);
        photosSaved++;
      }
      it._resolvedProductId = exact.id || '';
      it._resolvedCodigo = exact.codigo || '';
      updated++;
    } else {
      const desiredCode = sanitizeInvoiceItemCode(it.codigo || it.predictedNewCode);
      const codeExists = desiredCode && (db.inv || []).some(p => String(p.codigo || '').trim().toUpperCase() === desiredCode);
      const newCode = (desiredCode && !codeExists) ? desiredCode : getNextProductCode(db.inv);
      const newProd = {
        id: generateFixedProductId(),
        codigo: newCode,
        producto: cleanName,
        stock: qty,
        costo,
        venta: ventaVal,
        hasPhoto: false,
        thumb: '',
        isCombo: false,
        components: [],
        updatedAt: nowTs
      };
      db.inv.unshift(newProd);
      if (hasStagedPhoto) {
        await persistInvoiceItemPhotoToStock(newProd, it._photoFullDataUrl, it._photoThumbDataUrl, nowTs);
        photosSaved++;
      }
      it._resolvedProductId = newProd.id || '';
      it._resolvedCodigo = newProd.codigo || '';
      created++;
    }
  }

  if (updated > 0 || created > 0) {
    rebuildMemoryIndexes(db);
    syncComboDerivedFields(db.inv);
  }
  return { updated, created, photosSaved };
}

function getInvoicePaymentSummary(inv) {
  normalizeInvoiceRecord(inv);
  const monto = Math.max(0, Number(inv.monto) || 0);
  const isCredit = inv.condicion === 'CREDITO';
  const montoPagado = isCredit ? Math.max(0, Math.min(monto, Number(inv.montoPagado) || 0)) : monto;
  const saldoPendiente = Math.max(0, monto - montoPagado);
  const isPaid = !isCredit || saldoPendiente <= 0;
  const isPartial = isCredit && montoPagado > 0 && saldoPendiente > 0;
  return {
    condicion: inv.condicion,
    isCredit,
    monto,
    montoPagado,
    saldoPendiente,
    isPaid,
    isPartial
  };
}

function setInvoiceStatusFilter(status, btnEl) {
  activeInvoiceStatusFilter = ['TODAS', 'PAGADAS', 'CREDITO_PENDIENTE', 'CREDITO'].includes(status) ? status : 'TODAS';
  document.querySelectorAll('#invoice-status-filters .chip').forEach(btn => {
    btn.classList.toggle('active', Boolean(btnEl ? btn === btnEl : btn.dataset?.invStatus === activeInvoiceStatusFilter));
  });
  renderInvoices();
}

function onInvoiceCondicionChange() {
  const condEl = document.getElementById('invoice-condicion');
  const pagadoGroup = document.getElementById('invoice-pagado-group');
  const pagadoEl = document.getElementById('invoice-pagado');
  const montoEl = document.getElementById('invoice-monto');
  const estadoEl = document.getElementById('invoice-estado');
  const hintEl = document.getElementById('invoice-saldo-hint');
  if (!condEl) return;

  const isCredit = condEl.value === 'CREDITO';
  if (pagadoGroup) pagadoGroup.style.display = isCredit ? 'flex' : 'none';

  const monto = Math.max(0, Number(montoEl?.value) || 0);
  const pagado = isCredit ? Math.max(0, Math.min(monto, Number(pagadoEl?.value) || 0)) : monto;
  const saldo = Math.max(0, monto - pagado);

  if (estadoEl) {
    estadoEl.value = (!isCredit || (monto > 0 && saldo <= 0)) ? 'PAGADA' : 'PENDIENTE';
  }
  if (hintEl) {
    if (!isCredit) {
      hintEl.textContent = '';
    } else if (saldo <= 0 && monto > 0) {
      hintEl.innerHTML = `<span class="text-green">✅ Cubierta por completo ($0 pendiente)</span>`;
    } else {
      hintEl.innerHTML = `Saldo pendiente: <strong class="text-amber">${fmtMoney(saldo)}</strong>`;
    }
  }
}

function getInvoiceBadgeMetaHtml(inv) {
  const s = getInvoicePaymentSummary(inv);
  if (!s.isCredit) {
    return {
      badgeHtml: `<span class="kpi-badge badge-green">Pagada</span>`,
      subHtml: ''
    };
  }
  if (s.isPaid) {
    return {
      badgeHtml: `<span class="kpi-badge badge-green">Crédito · Pagada</span>`,
      subHtml: ''
    };
  }
  if (s.isPartial) {
    return {
      badgeHtml: `<span class="kpi-badge badge-amber">Parcial</span>`,
      subHtml: `<div class="muted" style="font-size:11px; margin-top:3px;">Abonado ${fmtMoney(s.montoPagado)} · <strong class="text-amber">Saldo ${fmtMoney(s.saldoPendiente)}</strong></div>`
    };
  }
  return {
    badgeHtml: `<span class="kpi-badge badge-amber">Pendiente</span>`,
    subHtml: `<div class="muted" style="font-size:11px; margin-top:3px;"><strong class="text-amber">Saldo ${fmtMoney(s.saldoPendiente)}</strong></div>`
  };
}

function renderInvoices() {
  const all = Array.isArray(db.invoices) ? db.invoices : [];
  all.forEach(inv => normalizeInvoiceRecord(inv));

  const totals = { TODAS: 0, WMARK: 0, VGR: 0, MOSKU: 0, OTRA: 0 };
  const counts = { TODAS: 0, WMARK: 0, VGR: 0, MOSKU: 0, OTRA: 0 };

  all.forEach(inv => {
    const monto = Math.max(0, Number(inv.monto) || 0);
    const meta = getInvoiceBrandMeta(inv.empresa) || INVOICE_BRANDS.OTRA;
    totals.TODAS += monto;
    counts.TODAS += 1;
    totals[meta.key] = (totals[meta.key] || 0) + monto;
    counts[meta.key] = (counts[meta.key] || 0) + 1;
  });

  ['TODAS', 'WMARK', 'VGR', 'MOSKU', 'OTRA'].forEach(key => {
    const tEl = document.getElementById(`inv-brand-total-${key}`);
    const cEl = document.getElementById(`inv-brand-count-${key}`);
    if (tEl) tEl.textContent = fmtMoney(totals[key] || 0);
    if (cEl) cEl.textContent = `${counts[key] || 0} ${(counts[key] || 0) === 1 ? 'fac.' : 'facs.'}`;
  });

  const countPill = document.getElementById('invoices-count-pill');
  if (countPill) countPill.textContent = `${all.length} ${all.length === 1 ? 'factura' : 'facturas'}`;

  const q = stripAccents(document.getElementById('invoice-search')?.value || '').trim().toUpperCase();
  toggleSearchClearBtn('invoice-search');

  const filtered = all
    .filter(inv => {
      const meta = getInvoiceBrandMeta(inv.empresa) || INVOICE_BRANDS.OTRA;
      if (activeInvoiceBrandFilter !== 'TODAS' && meta.key !== activeInvoiceBrandFilter) return false;

      const pay = getInvoicePaymentSummary(inv);
      if (activeInvoiceStatusFilter === 'PAGADAS' && !pay.isPaid) return false;
      if (activeInvoiceStatusFilter === 'CREDITO_PENDIENTE' && !(pay.isCredit && pay.saldoPendiente > 0)) return false;
      if (activeInvoiceStatusFilter === 'CREDITO' && !pay.isCredit) return false;

      if (!q) return true;
      const haystack = stripAccents(`${inv.empresa || ''} ${inv.numero || ''} ${inv.cliente || ''} ${inv.detalle || ''} ${inv.notas || ''} ${inv.fileName || ''} ${pay.condicion}`).toUpperCase();
      return haystack.includes(q);
    })
    .sort((a, b) => {
      const cmp = (b.fecha || '').localeCompare(a.fecha || '');
      return cmp !== 0 ? cmp : (parseCreatedAtMs(b.createdAt) - parseCreatedAtMs(a.createdAt));
    });

  const filteredCreditPending = filtered.reduce((acc, inv) => acc + getInvoicePaymentSummary(inv).saldoPendiente, 0);
  const summaryEl = document.getElementById('invoices-filter-summary');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <span>Mostrando <strong>${filtered.length}</strong> de <strong>${all.length}</strong></span>
      ${filteredCreditPending > 0 ? `<span>Saldo pendiente: <strong class="text-amber">${fmtMoney(filteredCreditPending)}</strong></span>` : ''}
    `;
  }

  const tbody = document.getElementById('invoices-body');
  if (tbody) {
    tbody.innerHTML = filtered.length ? filtered.map(inv => {
      const meta = getInvoiceBrandMeta(inv.empresa) || INVOICE_BRANDS.OTRA;
      const pay = getInvoicePaymentSummary(inv);
      const { badgeHtml, subHtml } = getInvoiceBadgeMetaHtml(inv);
      const safeId = escapeAttr(inv.id);
      const hasAttachment = Boolean(inv.hasFile || invoiceFileCache.has(inv.id));
      const conceptoTitle = `${inv.numero ? `#${inv.numero} ` : ''}${inv.cliente || inv.detalle || '-'}`.trim();

      return `
        <tr>
          <td>
            <span class="invoice-brand-chip brand-chip-${meta.key.toLowerCase()}">${escapeAttr(meta.label)}</span>
          </td>
          <td class="font-bold">${escapeAttr(formatDateDMY(inv.fecha || ''))}</td>
          <td>
            <div class="font-bold">
              ${escapeAttr(conceptoTitle)}
              ${Array.isArray(inv.items) && inv.items.length > 0 ? `<span class="inv-table-items-chip">📦 ${inv.items.length} prod.</span>` : ''}
            </div>
            ${inv.detalle && inv.detalle !== inv.cliente ? `<div class="muted" style="font-size:11.5px;">${escapeAttr(inv.detalle)}</div>` : ''}
            ${inv.notas ? `<div class="muted" style="font-size:11px;">${escapeAttr(inv.notas)}</div>` : ''}
          </td>
          <td class="text-right font-bold">
            <div>${fmtMoney(inv.monto)}</div>
          </td>
          <td>${badgeHtml}${subHtml}</td>
          <td class="text-right" style="white-space:nowrap;">
            <div class="action-icon-group">
              <button type="button" class="btn-sm btn-view-file" onclick="openInvoicePrintPreview('${safeId}')" title="Ver comprobante${hasAttachment ? ' y adjunto' : ''}">👁️ Ver${hasAttachment ? ' 📎' : ''}</button>
              ${pay.saldoPendiente > 0 ? `<button type="button" class="btn-sm btn-pay" onclick="payInvoiceInOperations('${safeId}')" title="Abonar esta factura">💵 Abonar</button>` : ''}
              <button type="button" class="btn-icon" onclick="openInvoiceModal('${safeId}')" title="Editar factura">✏️</button>
              <button type="button" class="btn-icon btn-icon-del" onclick="deleteInvoice('${safeId}')" title="Eliminar factura">🗑</button>
            </div>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="6" class="text-center muted" style="padding:24px;">No hay facturas registradas para este filtro.</td></tr>`;
  }

  const cardsEl = document.getElementById('invoices-cards-list');
  if (cardsEl) {
    cardsEl.innerHTML = filtered.length ? filtered.map(inv => {
      const meta = getInvoiceBrandMeta(inv.empresa) || INVOICE_BRANDS.OTRA;
      const pay = getInvoicePaymentSummary(inv);
      const { badgeHtml, subHtml } = getInvoiceBadgeMetaHtml(inv);
      const safeId = escapeAttr(inv.id);
      const hasAttachment = Boolean(inv.hasFile || invoiceFileCache.has(inv.id));
      const conceptoTitle = `${inv.numero ? `#${inv.numero} · ` : ''}${inv.cliente || inv.detalle || 'Comprobante'}`;

      return `
        <div class="inv-card invoice-mobile-card">
          <div class="invoice-mobile-card-head">
            <span class="invoice-brand-chip brand-chip-${meta.key.toLowerCase()}">${escapeAttr(meta.label)}</span>
            <div>${badgeHtml}</div>
          </div>
          <div class="invoice-mobile-card-main">
            <div style="min-width:0;">
              <div class="font-bold" style="font-size:15px;">
                ${escapeAttr(conceptoTitle)}
                ${Array.isArray(inv.items) && inv.items.length > 0 ? `<span class="inv-table-items-chip">📦 ${inv.items.length} prod.</span>` : ''}
              </div>
              <div class="muted" style="font-size:12px;">${escapeAttr(formatDateDMY(inv.fecha || ''))}</div>
              ${subHtml}
            </div>
            <strong class="invoice-mobile-amount">${fmtMoney(inv.monto)}</strong>
          </div>
          ${inv.detalle && inv.detalle !== inv.cliente ? `<div class="invoice-mobile-detail">${escapeAttr(inv.detalle)}</div>` : ''}
          ${inv.notas ? `<div class="muted" style="font-size:11.5px;">${escapeAttr(inv.notas)}</div>` : ''}
          <div class="invoice-mobile-actions">
            <button type="button" class="btn-sm btn-view-file" onclick="openInvoicePrintPreview('${safeId}')">👁️ Ver${hasAttachment ? ' 📎' : ''}</button>
            ${pay.saldoPendiente > 0 ? `<button type="button" class="btn-sm btn-pay" onclick="payInvoiceInOperations('${safeId}')">💵 Abonar</button>` : ''}
            <button type="button" class="btn-icon" onclick="openInvoiceModal('${safeId}')" title="Editar">✏️</button>
            <button type="button" class="btn-icon btn-icon-del" onclick="deleteInvoice('${safeId}')" title="Eliminar">🗑</button>
          </div>
        </div>
      `;
    }).join('') : `<div class="inv-empty-card muted">No hay facturas registradas para este filtro.</div>`;
  }
}

function selectInvoiceFormBrand(brandKey) {
  const meta = getInvoiceBrandMeta(brandKey);
  const hidden = document.getElementById('invoice-empresa');
  if (hidden) hidden.value = meta ? meta.key : '';
  document.querySelectorAll('#invoice-brand-selector .brand-select-btn').forEach(btn => {
    btn.classList.toggle('active', meta && btn.getAttribute('data-brand') === meta.key);
  });
  const errEl = document.getElementById('invoice-brand-error');
  if (errEl) errEl.style.display = 'none';

  const editId = document.getElementById('edit-invoice-id')?.value || '';
  const numEl = document.getElementById('invoice-numero');
  if (!editId && numEl && meta) {
    const curVal = numEl.value.trim();
    if (curVal && /^(WM|VGR|MK|FAC)-\d+$/i.test(curVal)) {
      numEl.value = getNextInvoiceNumber(meta.key);
    }
  }
}

function resetInvoiceModalForm() {
  clearActivePreviewBlobUrls();
  const form = document.getElementById('invoice-form');
  if (form) form.reset();
  if (document.getElementById('edit-invoice-id')) document.getElementById('edit-invoice-id').value = '';
  if (document.getElementById('invoice-empresa')) document.getElementById('invoice-empresa').value = '';
  if (document.getElementById('invoice-fecha')) document.getElementById('invoice-fecha').value = todayISO();
  if (document.getElementById('invoice-numero')) document.getElementById('invoice-numero').value = '';
  if (document.getElementById('invoice-condicion')) document.getElementById('invoice-condicion').value = 'CONTADO';
  if (document.getElementById('invoice-pagado')) document.getElementById('invoice-pagado').value = 0;
  if (document.getElementById('invoice-estado')) document.getElementById('invoice-estado').value = 'PAGADA';
  if (document.getElementById('invoice-raw-text')) document.getElementById('invoice-raw-text').value = '';
  onInvoiceCondicionChange();
  hideSuggestionBox('invoice-client-suggestions');
  document.querySelectorAll('#invoice-brand-selector .brand-select-btn').forEach(btn => btn.classList.remove('active'));
  const errEl = document.getElementById('invoice-brand-error');
  if (errEl) errEl.style.display = 'none';
  currentInvoiceAttachment = null;
  currentInvoiceAttachmentRemoved = false;
  currentInvoiceAiDraft = null;
  pendingInvoiceItemPhotoUid = '';
  renderInvoiceModalAttachmentUI();
  renderInvoiceAiReview();
  setInvoiceAiStatus('');
  setInvoiceModalMode('ATTACH');
}

function resolveInvoiceProductMatch(item) {
  if (!item || typeof item !== 'object') return null;
  const invList = Array.isArray(db.inv) ? db.inv : [];
  const pid = String(item.productId || '').trim();
  if (pid) {
    const byId = invList.find(p => p && p.id === pid);
    if (byId) return byId;
  }
  const code = String(item.codigo || '').trim().toUpperCase();
  if (code) {
    const byCode = invList.find(p => p && String(p.codigo || '').trim().toUpperCase() === code);
    if (byCode) return byCode;
  }
  return null;
}

function serializeInvoiceAiItemsForRecord(draftItems) {
  if (!Array.isArray(draftItems)) return [];
  const invList = Array.isArray(db.inv) ? db.inv : [];
  return draftItems
    .filter(it => it && typeof it === 'object')
    .slice(0, 200)
    .map(it => {
      const qty = Math.max(1, Math.round(Number(it.cantidad) || 1));
      const costoUnitario = Math.max(0, Math.round(Number(it.costoUnitario) || 0));
      const hasVenta = it.ventaSugerida !== '' && it.ventaSugerida !== null && it.ventaSugerida !== undefined && Number(it.ventaSugerida) > 0;
      const precioVenta = hasVenta ? Math.max(0, Math.round(Number(it.ventaSugerida) || 0)) : 0;
      const subtotal = Math.max(0, qty * costoUnitario);
      const resolvedCode = String(
        it._resolvedCodigo ||
        (it.matchedCodigo && it.matchedCodigo !== '__NEW__' ? it.matchedCodigo : (it.codigo || it.predictedNewCode || ''))
      ).trim().toUpperCase();
      const prodMatch = it._resolvedProductId
        ? invList.find(p => p && p.id === it._resolvedProductId)
        : (resolvedCode ? invList.find(p => p && String(p.codigo || '').trim().toUpperCase() === resolvedCode) : null);
      return {
        productId: String(it._resolvedProductId || (prodMatch && prodMatch.id) || '').trim().slice(0, 80),
        codigo: String((prodMatch && prodMatch.codigo) || resolvedCode || '').trim().toUpperCase().slice(0, 60),
        producto: String(it.nombre || (prodMatch && prodMatch.producto) || '').trim().toUpperCase().slice(0, 180),
        qty,
        costoUnitario,
        precioVenta: precioVenta || (prodMatch ? Math.max(0, Math.round(Number(prodMatch.venta) || 0)) : 0),
        subtotal
      };
    });
}

function buildInvoiceDraftFromSavedInvoice(inv) {
  const rawItems = Array.isArray(inv?.items) ? inv.items : [];
  const usedNewCodes = [];
  const mappedItems = rawItems.map((it, idx) => {
    const matchedProd = resolveInvoiceProductMatch(it);
    const isExisting = Boolean(matchedProd && !isInvCombo(matchedProd));
    const qty = Math.max(1, Math.round(Number(it.qty ?? it.cantidad) || 1));
    const costo = Math.max(0, Math.round(Number(it.costoUnitario ?? it.costo) || 0));
    const rawVenta = it.precioVenta ?? it.venta;
    const ventaSug = (rawVenta !== undefined && rawVenta !== null && rawVenta !== '' && Number(rawVenta) > 0)
      ? Math.max(0, Math.round(Number(rawVenta) || 0))
      : (isExisting && Number(matchedProd.venta) > 0 ? Math.round(Number(matchedProd.venta)) : '');
    let newCode = '';
    if (!isExisting) {
      const cleanCode = sanitizeInvoiceItemCode(it.codigo);
      newCode = cleanCode || getNextUniqueInvoiceProductCode(usedNewCodes);
      usedNewCodes.push(newCode);
    }
    return {
      _uid: `FACIT-EDIT-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      codigo: isExisting ? matchedProd.codigo : newCode,
      nombre: String(it.producto || (matchedProd && matchedProd.producto) || '').trim().toUpperCase(),
      _nameEdited: false,
      cantidad: qty,
      costoUnitario: costo,
      subtotal: qty * costo,
      matchedCodigo: isExisting ? matchedProd.codigo : '__NEW__',
      predictedNewCode: newCode,
      ventaSugerida: ventaSug,
      _photoFullDataUrl: '',
      _photoThumbDataUrl: '',
      _searchOpen: false,
      _searchQuery: ''
    };
  });

  return {
    direccion: inv.direccion === 'VENTA_CLIENTE' ? 'VENTA_CLIENTE' : 'COMPRA_PROVEEDOR',
    empresa: inv.empresa || 'OTRA',
    proveedorOCliente: inv.cliente || '',
    fecha: inv.fecha || todayISO(),
    numero: inv.numero || '',
    montoTotal: Math.max(0, Number(inv.monto) || 0),
    condicion: inv.condicion === 'CREDITO' ? 'CREDITO' : 'CONTADO',
    estado: inv.estado || 'PAGADA',
    observaciones: inv.notas || '',
    items: mappedItems,
    impactStock: false,
    _isEditingExisting: true
  };
}

async function openInvoiceModal(id = null) {
  resetInvoiceModalForm();
  if (id) {
    const inv = (db.invoices || []).find(x => x.id === id);
    if (!inv) return;
    normalizeInvoiceRecord(inv);
    document.getElementById('invoice-modal-title').textContent = '✏️ Editar Factura';
    document.getElementById('edit-invoice-id').value = inv.id;
    selectInvoiceFormBrand(inv.empresa || 'OTRA');
    document.getElementById('invoice-fecha').value = inv.fecha || todayISO();
    document.getElementById('invoice-numero').value = inv.numero || '';
    document.getElementById('invoice-cliente').value = inv.cliente || '';
    document.getElementById('invoice-monto').value = Math.max(0, Number(inv.monto) || 0);
    if (document.getElementById('invoice-condicion')) {
      document.getElementById('invoice-condicion').value = inv.condicion === 'CREDITO' ? 'CREDITO' : 'CONTADO';
    }
    if (document.getElementById('invoice-pagado')) {
      document.getElementById('invoice-pagado').value = Math.max(0, Number(inv.montoPagado) || 0);
    }
    if (document.getElementById('invoice-estado')) {
      document.getElementById('invoice-estado').value = inv.estado || 'PAGADA';
    }
    onInvoiceCondicionChange();
    document.getElementById('invoice-detalle').value = inv.detalle || '';
    document.getElementById('invoice-notas').value = inv.notas || '';

    if (Array.isArray(inv.items) && inv.items.length > 0) {
      currentInvoiceAiDraft = buildInvoiceDraftFromSavedInvoice(inv);
      renderInvoiceAiReview();
    }

    if (inv.hasFile || invoiceFileCache.has(inv.id) || hasCloudMediaEntry('FAC::' + inv.id)) {
      setInvoiceModalMode('ATTACH');
      let cachedFile = invoiceFileCache.get(inv.id) || await idbGet(MEDIA_STORE_INVOICES, inv.id);
      if (!cachedFile && hasCloudMediaEntry('FAC::' + inv.id)) {
        await ensureMediaItemDownloaded('FAC::' + inv.id);
        cachedFile = invoiceFileCache.get(inv.id);
      }
      if (cachedFile) {
        invoiceFileCache.set(inv.id, cachedFile);
        currentInvoiceAttachment = cachedFile;
        renderInvoiceModalAttachmentUI();
      }
    } else {
      setInvoiceModalMode('MANUAL');
    }
  } else {
    document.getElementById('invoice-modal-title').textContent = '🧾 Nueva Factura';
    setInvoiceModalMode('ATTACH');
    if (activeInvoiceBrandFilter !== 'TODAS') {
      selectInvoiceFormBrand(activeInvoiceBrandFilter);
    }
  }
  document.getElementById('invoice-modal').style.display = 'flex';
}

async function saveInvoice(e) {
  e.preventDefault();
  const empresaRaw = document.getElementById('invoice-empresa')?.value || '';
  const meta = getInvoiceBrandMeta(empresaRaw);
  if (!meta) {
    const errEl = document.getElementById('invoice-brand-error');
    if (errEl) errEl.style.display = 'block';
    showToast('Seleccioná una empresa (Wmark, VGR, Mosku u Otra)');
    return;
  }

  const editId = document.getElementById('edit-invoice-id')?.value || '';
  const fecha = document.getElementById('invoice-fecha').value || todayISO();
  const numero = document.getElementById('invoice-numero').value.trim().toUpperCase() || getNextInvoiceNumber(meta.key);
  const cliente = (document.getElementById('invoice-cliente').value.trim() || meta.label).toUpperCase();
  const condicion = document.getElementById('invoice-condicion')?.value === 'CREDITO' ? 'CREDITO' : 'CONTADO';
  const monto = Math.max(0, Number(document.getElementById('invoice-monto').value) || 0);
  const rawPagado = Math.max(0, Number(document.getElementById('invoice-pagado')?.value) || 0);
  const montoPagado = condicion === 'CONTADO' ? monto : Math.min(monto, rawPagado);
  const estado = (!condicion || condicion === 'CONTADO' || (monto > 0 && montoPagado >= monto)) ? 'PAGADA' : 'PENDIENTE';
  const rawDetalle = document.getElementById('invoice-detalle').value.trim();
  const detalle = rawDetalle || (currentInvoiceAttachment ? `Adjunto: ${currentInvoiceAttachment.fileName}` : 'Comprobante comercial');
  const notas = document.getElementById('invoice-notas').value.trim();
  const direccion = currentInvoiceAiDraft ? currentInvoiceAiDraft.direccion : '';

  let targetInvoiceId = editId;
  let invRecord;

  if (editId) {
    invRecord = (db.invoices || []).find(x => x.id === editId);
    if (invRecord) {
      invRecord.empresa = meta.key;
      invRecord.fecha = fecha;
      invRecord.numero = numero;
      invRecord.cliente = cliente;
      invRecord.condicion = condicion;
      invRecord.montoPagado = montoPagado;
      invRecord.estado = estado;
      invRecord.detalle = detalle;
      invRecord.monto = monto;
      invRecord.notas = notas;
      if (direccion) invRecord.direccion = direccion;
      invRecord.updatedAt = Date.now();
      normalizeInvoiceRecord(invRecord);
    }
  } else {
    const ts = Date.now();
    targetInvoiceId = 'FAC-' + ts;
    invRecord = {
      id: targetInvoiceId,
      empresa: meta.key,
      fecha,
      numero,
      cliente,
      condicion,
      montoPagado,
      estado,
      detalle,
      monto,
      notas,
      createdAt: ts
    };
    if (direccion) invRecord.direccion = direccion;
    normalizeInvoiceRecord(invRecord);
    db.invoices.unshift(invRecord);
  }

  if (invRecord) {
    if (currentInvoiceAttachment) {
      const kind = currentInvoiceAttachment.kind || detectInvoiceFileKind(currentInvoiceAttachment.fileName, currentInvoiceAttachment.fileType);
      let attDataUrl = currentInvoiceAttachment.dataUrl || '';
      if (kind === 'IMAGE' && attDataUrl && attDataUrl.length > 52000) {
        try {
          attDataUrl = await compressImageToTargetBytes(attDataUrl, 900, 0.72, 50000);
        } catch (e) {}
      }
      const fileRecord = {
        invoiceId: targetInvoiceId,
        fileName: currentInvoiceAttachment.fileName,
        fileType: currentInvoiceAttachment.fileType,
        fileSize: currentInvoiceAttachment.fileSize,
        kind,
        dataUrl: attDataUrl,
        previewText: currentInvoiceAttachment.previewText || '',
        previewTableHtml: currentInvoiceAttachment.previewTableHtml || '',
        updatedAt: Date.now()
      };
      invoiceFileCache.set(targetInvoiceId, fileRecord);
      await idbPut(MEDIA_STORE_INVOICES, fileRecord);
      enqueueMediaSync('FAC::' + targetInvoiceId, false);
      invRecord.hasFile = true;
      invRecord.fileName = fileRecord.fileName;
      invRecord.fileType = fileRecord.fileType;
      invRecord.fileSize = fileRecord.fileSize;
    } else if (currentInvoiceAttachmentRemoved) {
      const hadFile = Boolean(invRecord.hasFile || invoiceFileCache.has(targetInvoiceId) || hasCloudMediaEntry('FAC::' + targetInvoiceId));
      invoiceFileCache.delete(targetInvoiceId);
      await idbDelete(MEDIA_STORE_INVOICES, targetInvoiceId);
      if (hadFile) enqueueMediaSync('FAC::' + targetInvoiceId, true);
      delete invRecord.hasFile;
      delete invRecord.fileName;
      delete invRecord.fileType;
      delete invRecord.fileSize;
    }
  }

  const hadInvoiceDraft = Boolean(currentInvoiceAiDraft && Array.isArray(currentInvoiceAiDraft.items));
  const draftItemsSnapshot = hadInvoiceDraft ? currentInvoiceAiDraft.items : null;
  const stockRes = await applyInvoiceAiStockImpact();

  if (invRecord && hadInvoiceDraft) {
    invRecord.items = serializeInvoiceAiItemsForRecord(draftItemsSnapshot);
  }

  resetInvoiceModalForm();
  closeModal('invoice-modal');
  await persistData();

  if (stockRes.updated > 0 || stockRes.created > 0) {
    const photoNote = stockRes.photosSaved > 0 ? `, ${stockRes.photosSaved} foto(s)` : '';
    showToast(`✅ Factura ${numero} guardada · Stock: ${stockRes.updated} actualizados, ${stockRes.created} nuevos${photoNote}`);
  } else {
    showToast(editId ? `✅ Factura ${meta.label} actualizada` : `🧾 Factura ${meta.label} (${numero}) guardada`);
  }
}

function deleteInvoice(id) {
  const inv = (db.invoices || []).find(x => x.id === id);
  if (!inv) return;
  openTrashConfirmModal({
    typeLabel: '🧾 Factura',
    itemTitle: `${inv.numero || 'Sin N°'} — ${inv.empresa || 'Otra'}`,
    itemSub: `${inv.fecha || ''} · Total: ${fmtMoney(inv.monto)} (${inv.estado || 'PAGADA'})`,
    question: '¿Estás seguro de borrar esta factura y ponerla en la papelera?',
    onConfirm: async () => {
      moveInvoiceToTrash(id);
      await persistData();
      showToast('🗑️ Factura movida a la papelera (24h)');
    }
  });
}

async function openInvoiceAttachmentViewer(id) {
  return openInvoicePrintPreview(id);
}

function downloadViewedInvoiceAttachment() {
  const att = invoiceFileCache.get(currentViewedInvoiceFileId || currentPrintInvoiceId);
  if (!att || !att.dataUrl) {
    showToast('No hay archivo para descargar');
    return;
  }
  const a = document.createElement('a');
  a.href = att.dataUrl;
  a.download = att.fileName || 'factura_adjunta';
  a.click();
  showToast(`⬇ Descargando ${att.fileName || 'archivo'}`);
}

function downloadCurrentDetailInvoiceAttachment() {
  const id = currentPrintInvoiceId;
  const att = invoiceFileCache.get(id);
  if (!att || !att.dataUrl) {
    showToast('Esta factura no tiene un archivo adjunto disponible en este dispositivo');
    return;
  }
  const a = document.createElement('a');
  a.href = att.dataUrl;
  a.download = att.fileName || 'factura_adjunta';
  a.click();
  showToast(`⬇ Descargando ${att.fileName || 'archivo'}`);
}

function payCurrentDetailInvoiceInOperations() {
  const id = currentPrintInvoiceId;
  if (!id) return;
  closeModal('invoice-print-modal');
  payInvoiceInOperations(id);
}

function editCurrentDetailInvoice() {
  const id = currentPrintInvoiceId;
  if (!id) return;
  closeModal('invoice-print-modal');
  openInvoiceModal(id);
}

function buildPrintableInvoiceHtml(inv) {
  const meta = getInvoiceBrandMeta(inv.empresa) || INVOICE_BRANDS.OTRA;
  const pay = getInvoicePaymentSummary(inv);
  const { badgeHtml } = getInvoiceBadgeMetaHtml(inv);
  const hasAtt = Boolean(inv.hasFile || invoiceFileCache.has(inv.id));
  const savedItems = Array.isArray(inv.items) ? inv.items : [];

  const paymentStatsHtml = pay.isCredit
    ? `
      <div class="inv-detail-meta-grid">
        <div class="inv-detail-stat">
          <span>Monto Total</span>
          <strong>${fmtMoney(pay.monto)}</strong>
        </div>
        <div class="inv-detail-stat">
          <span>Abonado</span>
          <strong class="text-green">${fmtMoney(pay.montoPagado)}</strong>
        </div>
        <div class="inv-detail-stat">
          <span>Saldo Pendiente</span>
          <strong class="${pay.saldoPendiente > 0 ? 'text-amber' : 'text-green'}">${fmtMoney(pay.saldoPendiente)}</strong>
        </div>
      </div>`
    : `
      <div class="inv-detail-meta-grid">
        <div class="inv-detail-stat">
          <span>Monto Pagado</span>
          <strong>${fmtMoney(pay.monto)}</strong>
        </div>
        <div class="inv-detail-stat">
          <span>Condición</span>
          <strong class="text-green">Contado · Pagada</strong>
        </div>
      </div>`;

  const itemsSectionHtml = savedItems.length > 0
    ? `
      <div class="inv-detail-items-section">
        <div class="inv-detail-items-head">
          <span>📦 Productos de la factura (${savedItems.length})</span>
          <span class="muted" style="font-size:11.5px;">Total ítems: ${fmtMoney(savedItems.reduce((acc, it) => acc + (Math.max(0, Number(it.subtotal) || ((Number(it.qty) || 1) * (Number(it.costoUnitario) || 0)))), 0))}</span>
        </div>
        <div class="inv-detail-items-list">
          ${savedItems.map((it, idx) => {
            const prod = resolveInvoiceProductMatch(it);
            const thumbSrc = prod ? getInvThumbSrc(prod) : '';
            const codeDisplay = String((prod && prod.codigo) || it.codigo || '').trim().toUpperCase();
            const hasCloud = codeDisplay ? hasCloudMediaEntry('INV::' + codeDisplay) : false;
            const qty = Math.max(1, Math.round(Number(it.qty ?? it.cantidad) || 1));
            const costo = Math.max(0, Math.round(Number(it.costoUnitario) || 0));
            const venta = Math.max(0, Math.round(Number(it.precioVenta ?? (prod && prod.venta)) || 0));
            const subtotal = Math.max(0, Math.round(Number(it.subtotal) || (qty * costo)));
            const marginMeta = venta > 0 ? getInvoiceItemMarginMeta(costo, venta) : null;
            return `
              <div class="inv-detail-item-card">
                <div class="inv-detail-item-thumb" id="inv-detail-item-thumb-${idx}">
                  ${thumbSrc
                    ? `<img src="${escapeAttr(thumbSrc)}" alt="${escapeAttr(it.producto || '')}" />`
                    : `<span style="font-size:18px; line-height:1;">${hasCloud ? '☁️' : '📦'}</span>`}
                </div>
                <div class="inv-detail-item-info">
                  <div class="inv-detail-item-title">
                    <strong>${escapeAttr(it.producto || (prod && prod.producto) || 'Producto sin nombre')}</strong>
                    ${codeDisplay ? `<span class="inv-detail-item-code">${escapeAttr(codeDisplay)}</span>` : ''}
                  </div>
                  <div class="inv-detail-item-metrics">
                    <span>Cant.: <strong>${qty}</strong></span>
                    <span>Costo u.: <strong>${fmtMoney(costo)}</strong></span>
                    ${venta > 0 ? `<span>Venta u.: <strong>${fmtMoney(venta)}</strong></span>` : ''}
                    ${marginMeta && marginMeta.text ? `<span class="invoice-margin-pill ${marginMeta.cls}">${marginMeta.text}</span>` : ''}
                  </div>
                </div>
                <div class="inv-detail-item-sub">
                  <span class="muted" style="font-size:11px;">Subtotal</span>
                  <strong>${fmtMoney(subtotal)}</strong>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>`
    : '';

  return `
    <div class="inv-detail-card">
      <div class="inv-detail-head">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <span class="invoice-brand-chip brand-chip-${meta.key.toLowerCase()}">${escapeAttr(meta.label)}</span>
          <strong style="font-size:17px;">N° ${escapeAttr(inv.numero || '-')}</strong>
          <span class="muted" style="font-size:12.5px;">${escapeAttr(formatDateDMY(inv.fecha || ''))}</span>
        </div>
        <div>${badgeHtml}</div>
      </div>

      ${paymentStatsHtml}

      <div class="inv-detail-info-list">
        <div><span class="muted">Proveedor / Concepto:</span> <strong>${escapeAttr(inv.cliente || '-')}</strong></div>
        ${inv.detalle ? `<div><span class="muted">Detalle:</span> ${escapeAttr(inv.detalle)}</div>` : ''}
        ${inv.notas ? `<div><span class="muted">Observaciones:</span> ${escapeAttr(inv.notas)}</div>` : ''}
      </div>

      ${itemsSectionHtml}

      <div id="invoice-detail-attachment-frame" class="inv-detail-attachment-frame">
        ${hasAtt
          ? `<div class="muted" style="font-size:12.5px; padding:12px;">Cargando archivo adjunto (${escapeAttr(inv.fileName || 'documento')})...</div>`
          : `<div class="muted" style="font-size:12.5px; padding:12px;">Sin archivo adjunto.</div>`}
      </div>
    </div>
  `;
}

async function hydrateInvoiceDetailItemPhotos(inv) {
  const id = inv?.id;
  const savedItems = Array.isArray(inv?.items) ? inv.items : [];
  if (!id || !savedItems.length) return;
  for (let idx = 0; idx < savedItems.length; idx++) {
    if (currentPrintInvoiceId !== id) return;
    const it = savedItems[idx];
    const prod = resolveInvoiceProductMatch(it);
    const code = String((prod && prod.codigo) || it.codigo || '').trim().toUpperCase();
    if (!code) continue;
    const currentSrc = prod ? getInvThumbSrc(prod) : '';
    if (currentSrc) continue;
    let cached = invPhotoCache.get(code) || await idbGet(MEDIA_STORE_PHOTOS, code);
    if (!cached && hasCloudMediaEntry('INV::' + code)) {
      await ensureMediaItemDownloaded('INV::' + code);
      cached = invPhotoCache.get(code);
    }
    if (currentPrintInvoiceId !== id) return;
    const thumbSrc = cached && (cached.thumbDataUrl || cached.fullDataUrl);
    if (thumbSrc) {
      invPhotoCache.set(code, cached);
      const slot = document.getElementById(`inv-detail-item-thumb-${idx}`);
      if (slot) {
        slot.innerHTML = `<img src="${escapeAttr(thumbSrc)}" alt="${escapeAttr(it.producto || '')}" />`;
      }
    }
  }
}

async function openInvoicePrintPreview(id) {
  const inv = (db.invoices || []).find(x => x.id === id);
  if (!inv) return;
  clearActivePreviewBlobUrls();
  currentPrintInvoiceId = id;
  currentViewedInvoiceFileId = id;

  const pay = getInvoicePaymentSummary(inv);
  const sheet = document.getElementById('invoice-print-sheet');
  if (sheet) sheet.innerHTML = buildPrintableInvoiceHtml(inv);

  const payBtn = document.getElementById('invoice-detail-pay-btn');
  if (payBtn) payBtn.style.display = pay.saldoPendiente > 0 ? 'inline-flex' : 'none';

  const dlBtn = document.getElementById('invoice-detail-download-btn');
  if (dlBtn) dlBtn.style.display = 'none';

  document.getElementById('invoice-print-modal').style.display = 'flex';

  hydrateInvoiceDetailItemPhotos(inv).catch(() => {});

  if (inv.hasFile || invoiceFileCache.has(id) || hasCloudMediaEntry('FAC::' + id)) {
    let att = invoiceFileCache.get(id) || await idbGet(MEDIA_STORE_INVOICES, id);
    if (!att && hasCloudMediaEntry('FAC::' + id)) {
      await ensureMediaItemDownloaded('FAC::' + id);
      att = invoiceFileCache.get(id);
    }
    if (currentPrintInvoiceId !== id) return;
    const frameEl = document.getElementById('invoice-detail-attachment-frame');
    if (att) {
      invoiceFileCache.set(id, att);
      if (dlBtn) dlBtn.style.display = att.dataUrl ? 'inline-flex' : 'none';
      if (frameEl) renderInvoicePreviewIntoElement(frameEl, att);
    } else if (frameEl) {
      frameEl.innerHTML = `<div class="muted" style="font-size:12.5px; padding:12px;">El archivo adjunto no pudo descargarse aún o supera el límite de la nube gratuita.</div>`;
    }
  }
}

function closeModal(id) {
  hideAllSuggestionDropdowns();
  if (id === 'client-modal') {
    returnNewClientToSaleForm = false;
    returnEditedClientContext = null;
    resetClientModalForm();
  } else if (id === 'deuda-base-modal') {
    resetDeudaBaseModalForm();
  } else if (id === 'product-modal') {
    returnProductModalContext = null;
    resetProductModalForm();
    currentProductModalThumb = '';
  } else if (id === 'quick-add-stock-modal') {
    resetQuickAddStockForm();
  } else if (id === 'inv-import-modal') {
    resetInvImportModalForm();
  } else if (id === 'task-modal') {
    resetEditTaskForm();
  } else if (id === 'edit-op-modal') {
    resetEditOpModalForm();
  } else if (id === 'invoice-modal') {
    resetInvoiceModalForm();
  } else if (id === 'invoice-print-modal') {
    clearActivePreviewBlobUrls();
    currentPrintInvoiceId = '';
    currentViewedInvoiceFileId = '';
    const sheet = document.getElementById('invoice-print-sheet');
    if (sheet) sheet.innerHTML = '';
  } else if (id === 'invoice-file-viewer-modal') {
    clearActivePreviewBlobUrls();
    currentViewedInvoiceFileId = '';
    const bodyEl = document.getElementById('invoice-viewer-body');
    if (bodyEl) bodyEl.innerHTML = '';
  }
  const modalEl = document.getElementById(id);
  if (modalEl) modalEl.style.display = 'none';
}

/* --- EXPORTACIÓN E IMPORTACIÓN MULTI-MÓDULO EN EXCEL (.XLSX) --- */
const EXCEL_MODULE_LABELS = {
  inv: 'Inventario',
  clients: 'Clientes',
  orders: 'Pedidos',
  tasks: 'Tareas',
  invoices: 'Facturas'
};

function getSelectedExcelModules(kind = 'export') {
  const name = kind === 'import' ? 'excel-imp-mod' : 'excel-exp-mod';
  return Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)).map(el => el.value);
}

function toggleAllExcelModules(kind, checked) {
  const name = kind === 'import' ? 'excel-imp-mod' : 'excel-exp-mod';
  document.querySelectorAll(`input[name="${name}"]`).forEach(el => {
    el.checked = Boolean(checked);
  });
  if (kind === 'import') refreshExcelImportPreview();
}

function syncExcelAllCheckbox(kind) {
  const name = kind === 'import' ? 'excel-imp-mod' : 'excel-exp-mod';
  const allId = kind === 'import' ? 'excel-imp-all' : 'excel-exp-all';
  const allBoxes = Array.from(document.querySelectorAll(`input[name="${name}"]`));
  const master = document.getElementById(allId);
  if (master && allBoxes.length) {
    master.checked = allBoxes.every(el => el.checked);
  }
}

function serializeComboComponentsForExcel(p) {
  const list = Array.isArray(p?.components) ? p.components : (Array.isArray(p?.comboItems) ? p.comboItems : []);
  if (!isInvCombo(p) || !list.length) return '';
  return list.map(it => `${it.codigo}:${Math.max(1, Number(it.qty) || 1)}`).join('; ');
}

function parseComboComponentsFromExcel(rawStr) {
  const str = String(rawStr || '').trim();
  if (!str) return [];
  return str.split(/[;,]+/).map(part => {
    const [rawCode, rawQty] = part.split(':');
    const codigo = String(rawCode || '').trim().toUpperCase();
    const qty = Math.max(1, Math.round(Number(rawQty) || 1));
    return codigo ? { codigo, qty } : null;
  }).filter(Boolean);
}

function applyExcelSheetStyling(ws, moduleType, rowsData) {
  if (!ws || !ws['!ref'] || typeof XLSX === 'undefined') return;
  const range = XLSX.utils.decode_range(ws['!ref']);

  const cleanHex = (hex) => String(hex || '').replace('#', '').trim().toUpperCase();

  const borderThin = {
    top: { style: 'thin', color: { rgb: cleanHex('CBD5E1') } },
    bottom: { style: 'thin', color: { rgb: cleanHex('CBD5E1') } },
    left: { style: 'thin', color: { rgb: cleanHex('CBD5E1') } },
    right: { style: 'thin', color: { rgb: cleanHex('CBD5E1') } }
  };

  const headerBorder = {
    top: { style: 'thin', color: { rgb: cleanHex('334155') } },
    bottom: { style: 'medium', color: { rgb: cleanHex('0F172A') } },
    left: { style: 'thin', color: { rgb: cleanHex('334155') } },
    right: { style: 'thin', color: { rgb: cleanHex('334155') } }
  };

  // Fila de encabezado: fondo gris oscuro/negro, texto blanco en negrita
  const headerStyle = {
    fill: { fgColor: { rgb: cleanHex('1E293B') } },
    font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: cleanHex('FFFFFF') } },
    alignment: { vertical: 'center', horizontal: 'center' },
    border: headerBorder
  };

  // Inventario Stock > 0: verde suave (#DCFCE7)
  const inStockStyle = {
    fill: { fgColor: { rgb: cleanHex('DCFCE7') } },
    font: { name: 'Calibri', sz: 11, color: { rgb: cleanHex('14532D') } },
    alignment: { vertical: 'center' },
    border: borderThin
  };

  // Inventario Stock <= 0: rojo suave (#FEE2E2)
  const outOfStockStyle = {
    fill: { fgColor: { rgb: cleanHex('FEE2E2') } },
    font: { name: 'Calibri', sz: 11, color: { rgb: cleanHex('7F1D1D') } },
    alignment: { vertical: 'center' },
    border: borderThin
  };

  // Clientes con deuda (> 0): amarillo suave (#FEF9C3)
  const debtStyle = {
    fill: { fgColor: { rgb: cleanHex('FEF9C3') } },
    font: { name: 'Calibri', sz: 11, color: { rgb: cleanHex('713F12') } },
    alignment: { vertical: 'center' },
    border: borderThin
  };

  // Clientes sin deuda (<= 0) o filas estándar: blanco (#FFFFFF)
  const whiteStyle = {
    fill: { fgColor: { rgb: cleanHex('FFFFFF') } },
    font: { name: 'Calibri', sz: 11, color: { rgb: cleanHex('0F172A') } },
    alignment: { vertical: 'center' },
    border: borderThin
  };

  // 1. Estilar fila de encabezado (R = 0)
  for (let C = range.s.c; C <= range.e.c; ++C) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c: C });
    if (!ws[cellRef]) ws[cellRef] = { t: 's', v: '' };
    ws[cellRef].s = headerStyle;
  }

  if (!ws['!rows']) ws['!rows'] = [];
  ws['!rows'][0] = { hpt: 24 };

  // 2. Estilar filas de datos (R >= 1)
  for (let R = 1; R <= range.e.r; ++R) {
    const rowObj = (Array.isArray(rowsData) && rowsData[R - 1]) ? rowsData[R - 1] : null;
    let rowStyle = whiteStyle;

    if (moduleType === 'inv') {
      const stockVal = rowObj ? Number(rowObj.Stock) : NaN;
      rowStyle = (!Number.isNaN(stockVal) && stockVal > 0) ? inStockStyle : outOfStockStyle;
    } else if (moduleType === 'clients') {
      const saldoVal = rowObj ? (Number(rowObj.Saldo_Actual) || 0) : 0;
      rowStyle = saldoVal > 0 ? debtStyle : whiteStyle;
    }

    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      if (!ws[cellRef]) {
        ws[cellRef] = { t: 's', v: '', s: rowStyle };
      } else {
        ws[cellRef].s = rowStyle;
      }
    }
  }
}

function exportSelectedModulesToExcel() {
  if (typeof XLSX === 'undefined') {
    showToast('La librería Excel no está cargada todavía');
    return;
  }
  ensureDbArrays();
  const selected = getSelectedExcelModules('export');
  if (!selected.length) {
    showToast('Seleccioná al menos un módulo para exportar a Excel');
    return;
  }

  const wb = XLSX.utils.book_new();
  const exportedNames = [];

  if (selected.includes('inv')) {
    const rows = (db.inv || []).map(p => {
      const isCombo = isInvCombo(p);
      const effStock = getEffectiveInvStock(p);
      const costo = Math.max(0, Number(p.costo) || 0);
      const venta = Math.max(0, Number(p.venta) || 0);
      const extUrl = normalizeExternalPhotoUrl(p.photoUrl);
      const imagenUrlVal = extUrl ? extUrl : (p.hasPhoto === true ? 'LOCAL_OK' : '');
      const etiquetasVal = normalizeAliasList(p.aliases || [], p.producto).join(', ');
      return {
        ID_Sistema: String(p.id || '').trim(),
        Codigo: String(p.codigo || '').trim().toUpperCase(),
        Producto: String(p.producto || '').trim(),
        Tipo: isCombo ? 'COMBO' : 'PRODUCTO',
        Stock: effStock,
        Costo: costo,
        Venta: venta,
        Ganancia_Unitaria: venta - costo,
        Combos_Componentes: serializeComboComponentsForExcel(p),
        Etiquetas: etiquetasVal,
        Imagen_URL: imagenUrlVal
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{
      Codigo: '', Producto: '', Tipo: 'PRODUCTO', Stock: 0, Costo: 0, Venta: 0, Ganancia_Unitaria: 0, Combos_Componentes: '', Etiquetas: '', Imagen_URL: ''
    }]);
    ws['!cols'] = [{ wch: 12 }, { wch: 36 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 24 }, { wch: 28 }, { wch: 38 }];
    applyExcelSheetStyling(ws, 'inv', rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
    exportedNames.push('Inventario');
  }

  if (selected.includes('clients')) {
    const rows = (db.clients || []).map(c => ({
      ID_Sistema: c.id || '',
      Barberia: c.barberia || '',
      Barbero: c.barbero || '',
      Zona: c.zona || '',
      Ruta: c.ruta || 'A DEFINIR',
      Telefono: c.telefono || '',
      Nivel: normalizeClientTier(c.categoria),
      Saldo_Actual: getClientBalance(c),
      Deuda_Base: Math.max(0, Number(c.deudaBase) || 0),
      Notas: c.notas || ''
    }));
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{
      ID_Sistema: '', Barberia: '', Barbero: '', Zona: '', Ruta: 'A DEFINIR', Telefono: '', Nivel: 'COBRE', Saldo_Actual: 0, Deuda_Base: 0, Notas: ''
    }]);
    ws['!cols'] = [{ wch: 18 }, { wch: 24 }, { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 28 }];
    applyExcelSheetStyling(ws, 'clients', rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Clientes');
    exportedNames.push('Clientes');
  }

  if (selected.includes('orders')) {
    const rows = (db.orders || []).map(o => {
      const meta = resolveOrderMetadata(o);
      const det = (o.items && o.items.length)
        ? o.items.map(i => `${i.qty}x ${i.producto}`).join(', ')
        : (o.detalleManual || '');
      return {
        ID_Sistema: o.id || '',
        Fecha: o.fecha || '',
        Marca: meta.marca,
        Cliente: o.cliente || '',
        Zona: meta.zona === 'SIN ZONA' ? '' : meta.zona,
        Ruta: o.ruta || 'A DEFINIR',
        Detalle: det,
        Total_Estimado: Math.max(0, Number(o.totalEstimado) || 0),
        Sena: Math.max(0, Number(o.sena) || 0),
        Estado: o.estado || 'PENDIENTE',
        Notas: o.notas || ''
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{
      ID_Sistema: '', Fecha: todayISO(), Marca: 'OTRA', Cliente: '', Zona: '', Ruta: 'A DEFINIR', Detalle: '', Total_Estimado: 0, Sena: 0, Estado: 'PENDIENTE', Notas: ''
    }]);
    ws['!cols'] = [{ wch: 18 }, { wch: 12 }, { wch: 10 }, { wch: 26 }, { wch: 14 }, { wch: 16 }, { wch: 32 }, { wch: 14 }, { wch: 10 }, { wch: 12 }, { wch: 24 }];
    applyExcelSheetStyling(ws, 'orders', rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Pedidos');
    exportedNames.push('Pedidos');
  }

  if (selected.includes('tasks')) {
    const rows = (db.tasks || []).map(t => ({
      ID_Sistema: t.id || '',
      Titulo: t.titulo || '',
      Categoria: normalizeTaskCategory(t.categoria, t.tipo),
      Etiquetas: normalizeTaskTags(t.tags).join(', '),
      Fecha_Programada: t.fecha || '',
      Completada: t.done ? 'SI' : 'NO',
      Creada: formatFullDateTimeStamp(t.createdAt) || '',
      Modificada: formatFullDateTimeStamp(t.updatedAt || t.createdAt) || '',
      Notas: t.notas || ''
    }));
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{
      ID_Sistema: '', Titulo: '', Categoria: 'GENERAL', Etiquetas: '', Fecha_Programada: todayISO(), Completada: 'NO', Creada: '', Modificada: '', Notas: ''
    }]);
    ws['!cols'] = [{ wch: 18 }, { wch: 34 }, { wch: 12 }, { wch: 24 }, { wch: 14 }, { wch: 11 }, { wch: 18 }, { wch: 18 }, { wch: 28 }];
    applyExcelSheetStyling(ws, 'tasks', rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Tareas');
    exportedNames.push('Tareas');
  }

  if (selected.includes('invoices')) {
    const rows = (db.invoices || []).map(inv => {
      const pay = getInvoicePaymentSummary(inv);
      return {
        ID_Sistema: inv.id || '',
        Empresa: inv.empresa || 'OTRA',
        Direccion: inv.direccion || 'COMPRA_PROVEEDOR',
        Numero: inv.numero || '',
        Fecha: inv.fecha || '',
        Proveedor_Cliente: inv.cliente || '',
        Condicion: pay.condicion,
        Monto_Total: pay.monto,
        Monto_Abonado: pay.montoPagado,
        Saldo_Pendiente: pay.saldoPendiente,
        Estado: inv.estado || 'PAGADA',
        Detalle: inv.detalle || '',
        Notas: inv.notas || ''
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{
      ID_Sistema: '', Empresa: 'WMARK', Direccion: 'COMPRA_PROVEEDOR', Numero: '', Fecha: todayISO(), Proveedor_Cliente: '', Condicion: 'CONTADO', Monto_Total: 0, Monto_Abonado: 0, Saldo_Pendiente: 0, Estado: 'PAGADA', Detalle: '', Notas: ''
    }]);
    ws['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 18 }, { wch: 14 }, { wch: 12 }, { wch: 24 }, { wch: 11 }, { wch: 14 }, { wch: 14 }, { wch: 15 }, { wch: 11 }, { wch: 30 }, { wch: 24 }];
    applyExcelSheetStyling(ws, 'invoices', rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Facturas');
    exportedNames.push('Facturas');
  }

  const fileName = `Rapibarbe_Excel_${todayISO()}.xlsx`;
  XLSX.writeFile(wb, fileName);
  showToast(`📊 Excel exportado con colores (${exportedNames.join(', ')})`);
}

function parseExcelMoney(val) {
  const parsed = parseCleanMoneyOrNull(val);
  return parsed !== null ? parsed : 0;
}

function isEmptyExcelRow(rawRow) {
  if (!rawRow || typeof rawRow !== 'object') return true;
  return Object.values(rawRow).every(v => String(v ?? '').trim() === '');
}

function isRepeatedExcelHeaderRow(modKey, rawValues) {
  const clean = (v) => stripAccents(String(v ?? '')).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
  if (modKey === 'inv') {
    const c = clean(rawValues.rawCode);
    const p = clean(rawValues.producto);
    return ['CODIGO', 'CODE', 'ID_SISTEMA', 'SKU'].includes(c)
      || ['PRODUCTO', 'NOMBRE', 'ARTICULO', 'DESCRIPCION'].includes(p);
  }
  if (modKey === 'clients') {
    const id = clean(rawValues.sysId);
    const b = clean(rawValues.barberia);
    return ['ID_SISTEMA', 'ID', 'CLIENTID'].includes(id)
      || ['BARBERIA', 'LOCAL', 'NOMBRE'].includes(b);
  }
  if (modKey === 'orders') {
    const id = clean(rawValues.sysId);
    const c = clean(rawValues.cliente);
    return ['ID_SISTEMA', 'ID'].includes(id) && ['CLIENTE', 'BARBERIA'].includes(c);
  }
  if (modKey === 'tasks') {
    const id = clean(rawValues.sysId);
    const t = clean(rawValues.titulo);
    return ['ID_SISTEMA', 'ID'].includes(id) && ['TITULO', 'TAREA', 'DESCRIPCION'].includes(t);
  }
  if (modKey === 'invoices') {
    const id = clean(rawValues.sysId);
    const n = clean(rawValues.numero);
    return ['ID_SISTEMA', 'ID'].includes(id) && ['NUMERO', 'COMPROBANTE'].includes(n);
  }
  return false;
}

function parseExcelCellDateToISO(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && Number.isFinite(val) && typeof XLSX !== 'undefined' && XLSX.SSF?.parse_date_code) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const raw = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const dmy = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})/);
  if (dmy) {
    let y = Number(dmy[3]);
    if (y < 100) y += 2000;
    return `${String(y).padStart(4, '0')}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
  }
  return '';
}

function parseExcelRowReader(row) {
  const map = new Map();
  Object.entries(row || {}).forEach(([k, v]) => {
    const normKey = stripAccents(String(k || '')).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normKey && !map.has(normKey)) map.set(normKey, v);
  });
  return (...candidates) => {
    for (const c of candidates) {
      const key = stripAccents(String(c)).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (map.has(key)) return map.get(key);
    }
    return '';
  };
}

function findWorkbookSheetByModule(wb, modKey, { fallbackToFirst = false, returnMeta = false } = {}) {
  if (!wb || !Array.isArray(wb.SheetNames) || !wb.SheetNames.length) return null;
  const aliases = {
    inv: ['INVENTARIO', 'STOCK', 'PRODUCTOS'],
    clients: ['CLIENTES', 'CLIENTES_DIRECTORIO'],
    orders: ['PEDIDOS', 'ENCARGOS'],
    tasks: ['TAREAS', 'AGENDA'],
    invoices: ['FACTURAS', 'COMPROBANTES']
  }[modKey] || [];
  for (const sheetName of wb.SheetNames) {
    const norm = stripAccents(sheetName).trim().toUpperCase();
    if (aliases.includes(norm)) {
      return returnMeta ? { name: sheetName, sheet: wb.Sheets[sheetName] } : wb.Sheets[sheetName];
    }
  }
  if (fallbackToFirst) {
    const firstName = wb.SheetNames[0];
    return returnMeta ? { name: firstName, sheet: wb.Sheets[firstName] } : wb.Sheets[firstName];
  }
  return null;
}

function getExcelInvImportMode() {
  const val = document.getElementById('excel-inv-import-mode')?.value || 'MERGE';
  return val === 'REPLACE' ? 'REPLACE' : 'MERGE';
}

function onExcelInvImportModeChange() {
  const mode = getExcelInvImportMode();
  const warnEl = document.getElementById('excel-inv-replace-warn');
  if (warnEl) warnEl.style.display = mode === 'REPLACE' ? 'block' : 'none';
  refreshExcelImportPreview();
}

function buildExcelImportPlan(wb, selectedMods) {
  const invMode = getExcelInvImportMode();
  const plan = {
    selectedMods: [...selectedMods],
    invMode,
    modules: {},
    warnings: [],
    totalUpdates: 0,
    totalCreates: 0,
    totalDeletes: 0
  };
  if (!wb || typeof XLSX === 'undefined') return plan;

  if (selectedMods.includes('inv')) {
    const detected = findWorkbookSheetByModule(wb, 'inv', {
      fallbackToFirst: selectedMods.length === 1 && wb.SheetNames.length >= 1,
      returnMeta: true
    });
    const ws = detected ? detected.sheet : null;
    if (!ws) {
      plan.warnings.push('No se encontró la hoja "Inventario" en el Excel.');
    } else {
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
      const items = [];
      const virtualInv = [...(db.inv || [])];
      let updates = 0, creates = 0, similars = 0;

      rawRows.forEach((rawRow, idx) => {
        if (isEmptyExcelRow(rawRow)) return;
        const get = parseExcelRowReader(rawRow);
        const rawId = String(get('ID_Sistema', 'ID', 'ProductID', 'ProductoID') || '').trim();
        const rawCodeCell = String(get('Codigo', 'Code', 'SKU') || '').trim();
        const rawCode = sanitizeProductCodeForFirestore(rawCodeCell);
        const producto = String(get('Producto', 'Nombre', 'Articulo', 'Descripcion') || '').trim().toUpperCase();
        if (!rawId && !rawCode && !producto) return;
        if (isRepeatedExcelHeaderRow('inv', { rawCode: rawCodeCell, producto })) return;

        const match = detectInventoryImportMatch(producto, rawCode || rawCodeCell, db.inv || [], rawId);
        const existing = match.status === 'EXACT' ? match.target : null;
        const simTarget = match.status === 'SIMILAR' ? match.target : null;
        const tipoRaw = stripAccents(String(get('Tipo') || '')).trim().toUpperCase();
        const isCombo = tipoRaw === 'COMBO' || (existing && isInvCombo(existing));
        const stockParsed = parseCleanStockOrNull(get('Stock', 'Cantidad'));
        if (stockParsed !== null && stockParsed < 0) {
          plan.warnings.push(`Inventario fila ${idx + 2}: Stock negativo ajustado a 0 (${rawCode || producto}).`);
        }
        const importedStock = stockParsed !== null ? Math.max(0, stockParsed) : 0;

        const costoParsed = parseCleanMoneyOrNull(get('Costo', 'PrecioCosto'));
        const ventaParsed = parseCleanMoneyOrNull(get('Venta', 'PrecioVenta', 'Precio'));
        const costo = costoParsed !== null ? costoParsed : 0;
        const venta = ventaParsed !== null ? ventaParsed : 0;
        const comboRaw = get('Combos_Componentes', 'Componentes');
        const comboItems = isCombo ? parseComboComponentsFromExcel(comboRaw) : [];

        const aliasesRaw = String(get('Etiquetas', 'Aliases', 'Tags', 'Nombres_Alternativos') || '').trim();
        const aliases = normalizeAliasList(aliasesRaw, producto);

        const rawImgUrl = String(get('Imagen_URL', 'Imagen URL', 'ImagenUrl', 'URL_Imagen', 'Foto_URL') ?? '').trim();
        const normalizedUrl = normalizeExternalPhotoUrl(rawImgUrl);
        const isLocalOkMarker = rawImgUrl.toUpperCase() === 'LOCAL_OK';
        let photoAction = 'PRESERVE';
        let photoUrl = '';
        if (normalizedUrl) {
          photoAction = 'SET_URL';
          photoUrl = normalizedUrl;
        } else if (rawImgUrl && !isLocalOkMarker) {
          plan.warnings.push(`Inventario fila ${idx + 2}: Imagen_URL ignorada (${rawCode || producto}). Usá http(s)://, LOCAL_OK o vacío.`);
        }

        const codigo = existing
          ? String(existing.codigo || '').trim().toUpperCase()
          : (rawCode && !virtualInv.some(p => String(p.codigo || '').trim().toUpperCase() === rawCode)
            ? rawCode
            : getNextProductCode(virtualInv));
        if (match.status === 'EXACT') {
          updates++;
        } else if (match.status === 'SIMILAR' && invMode !== 'REPLACE') {
          similars++;
          updates++;
        } else {
          virtualInv.push({ codigo, producto: producto || codigo });
          creates++;
        }
        items.push({
          matchStatus: invMode === 'REPLACE' && match.status === 'SIMILAR' ? 'NEW' : match.status,
          isUpdate: Boolean(existing),
          decision: match.status === 'SIMILAR' && invMode !== 'REPLACE' ? 'UNIFY' : (match.status === 'EXACT' ? 'AUTO_SUM' : 'CREATE'),
          targetId: existing ? String(existing.id || '').trim() : '',
          candidateCodigo: simTarget ? String(simTarget.codigo || '').trim().toUpperCase() : '',
          similarityPct: match.scorePct || 0,
          matchReason: match.reason || '',
          id: rawId,
          codigo,
          rawCodigo: rawCode,
          producto: producto || (existing ? existing.producto : codigo),
          isCombo,
          stockDelta: importedStock,
          hasStockCol: stockParsed !== null,
          costo,
          hasCostoCol: costoParsed !== null,
          venta,
          hasVentaCol: ventaParsed !== null,
          comboItems,
          aliases,
          photoAction,
          photoUrl
        });
      });

      let removeCount = 0;
      let removedItems = [];
      let keptCount = updates;
      let newCount = creates;
      if (invMode === 'REPLACE') {
        const stats = computeInventoryReplaceStats(
          items.map(it => ({ ...it, codigo: it.rawCodigo || '' })),
          db.inv || []
        );
        keptCount = stats.keptCount;
        newCount = stats.newCount;
        removedItems = stats.removedItems;
        removeCount = stats.removeCount;
        updates = keptCount;
        creates = newCount;
        plan.totalDeletes += removeCount;
      }

      plan.modules.inv = {
        mode: invMode,
        sheetName: detected.name,
        updates,
        creates,
        similars: invMode === 'REPLACE' ? 0 : similars,
        keptCount,
        newCount,
        removeCount,
        removedItems,
        items
      };
      plan.totalUpdates += updates;
      plan.totalCreates += creates;
    }
  }

  if (selectedMods.includes('clients')) {
    const ws = findWorkbookSheetByModule(wb, 'clients');
    if (!ws) {
      plan.warnings.push('No se encontró la hoja "Clientes" en el Excel.');
    } else {
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
      const items = [];
      let updates = 0, creates = 0;

      rawRows.forEach((rawRow, idx) => {
        if (isEmptyExcelRow(rawRow)) return;
        const get = parseExcelRowReader(rawRow);
        const sysId = String(get('ID_Sistema', 'ID', 'ClientID') || '').trim();
        const barberia = String(get('Barberia', 'Local', 'Nombre') || '').trim().toUpperCase();
        const barbero = String(get('Barbero', 'Encargado') || '').trim().toUpperCase();
        if (!sysId && !barberia) return;
        if (isRepeatedExcelHeaderRow('clients', { sysId, barberia })) return;

        let existing = sysId ? (db.clients || []).find(c => c.id === sysId) : null;
        if (!existing && barberia) {
          existing = (db.clients || []).find(c =>
            (c.barberia || '').trim().toUpperCase() === barberia &&
            (c.barbero || '').trim().toUpperCase() === barbero
          );
        }

        const zona = String(get('Zona') || '').trim().toUpperCase();
        const ruta = String(get('Ruta') || '').trim().toUpperCase() || (existing?.ruta || 'A DEFINIR');
        const telefono = String(get('Telefono', 'Tel', 'WhatsApp') || '').trim();
        const categoria = normalizeClientTier(get('Nivel', 'Categoria', 'Tier') || existing?.categoria || 'COBRE');
        const deudaBase = parseExcelMoney(get('Deuda_Base', 'DeudaBase'));
        const notas = String(get('Notas', 'Observaciones') || '').trim();

        const tier = getClientTierMeta(categoria);
        const projectedSaldo = existing ? computeClientBalanceWithBase(existing, deudaBase) : deudaBase;
        if (projectedSaldo > tier.limit) {
          plan.warnings.push(`Clientes fila ${idx + 2} (${barberia}): saldo proyectado (${fmtMoney(projectedSaldo)}) supera tope ${tier.label} (${fmtMoney(tier.limit)}).`);
        }

        if (existing) updates++;
        else creates++;

        items.push({
          isUpdate: Boolean(existing),
          id: existing ? existing.id : (sysId || ('CLI-' + Date.now() + '-' + idx)),
          barberia: barberia || existing?.barberia || 'SIN NOMBRE',
          barbero,
          zona,
          ruta,
          telefono,
          categoria,
          direccion: existing?.direccion || '',
          deudaBase,
          notas
        });
      });

      plan.modules.clients = { updates, creates, items };
      plan.totalUpdates += updates;
      plan.totalCreates += creates;
    }
  }

  if (selectedMods.includes('orders')) {
    const ws = findWorkbookSheetByModule(wb, 'orders');
    if (!ws) {
      plan.warnings.push('No se encontró la hoja "Pedidos" en el Excel.');
    } else {
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
      const items = [];
      let updates = 0, creates = 0;

      rawRows.forEach((rawRow, idx) => {
        const get = parseExcelRowReader(rawRow);
        const sysId = String(get('ID_Sistema', 'ID') || '').trim();
        const cliente = String(get('Cliente', 'Barberia') || '').trim().toUpperCase();
        const detalle = String(get('Detalle', 'DetalleManual') || '').trim();
        if (!sysId && !cliente && !detalle) return;

        const existing = sysId ? (db.orders || []).find(o => o.id === sysId) : null;
        const fecha = parseExcelCellDateToISO(get('Fecha')) || existing?.fecha || todayISO();
        const rawEstado = stripAccents(String(get('Estado') || '')).trim().toUpperCase();
        const estado = ['PENDIENTE', 'PREPARADO', 'ENTREGADO'].includes(rawEstado) ? rawEstado : (existing?.estado || 'PENDIENTE');
        const totalEstimado = parseExcelMoney(get('Total_Estimado', 'Total'));
        const sena = parseExcelMoney(get('Sena', 'Adelanto'));
        const zona = String(get('Zona') || '').trim().toUpperCase();
        const ruta = String(get('Ruta') || '').trim().toUpperCase() || existing?.ruta || 'A DEFINIR';
        const notas = String(get('Notas', 'Observaciones') || '').trim();
        const marca = normalizeOrderBrand(get('Marca', 'Proveedor'), {
          items: existing?.items || [],
          detalleManual: detalle,
          notas
        });

        if (existing) updates++;
        else creates++;

        items.push({
          isUpdate: Boolean(existing),
          id: existing ? existing.id : (sysId || ('ORD-' + Date.now() + '-' + idx)),
          fecha,
          marca,
          cliente: cliente || existing?.cliente || 'SIN CLIENTE',
          zona,
          ruta,
          detalle,
          totalEstimado,
          sena,
          estado,
          notas
        });
      });

      plan.modules.orders = { updates, creates, items };
      plan.totalUpdates += updates;
      plan.totalCreates += creates;
    }
  }

  if (selectedMods.includes('tasks')) {
    const ws = findWorkbookSheetByModule(wb, 'tasks');
    if (!ws) {
      plan.warnings.push('No se encontró la hoja "Tareas" en el Excel.');
    } else {
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
      const items = [];
      let updates = 0, creates = 0;

      rawRows.forEach((rawRow, idx) => {
        const get = parseExcelRowReader(rawRow);
        const sysId = String(get('ID_Sistema', 'ID') || '').trim();
        const titulo = String(get('Titulo', 'Tarea', 'Descripcion') || '').trim();
        if (!sysId && !titulo) return;

        const existing = sysId ? (db.tasks || []).find(t => t.id === sysId) : null;
        const categoria = normalizeTaskCategory(get('Categoria') || existing?.categoria || 'GENERAL');
        const tagsRaw = String(get('Etiquetas', 'Tags') || '').trim();
        const tags = normalizeTaskTags(tagsRaw ? tagsRaw.split(/[;,]+/) : []);
        const fecha = parseExcelCellDateToISO(get('Fecha_Programada', 'Fecha')) || existing?.fecha || todayISO();
        const doneRaw = stripAccents(String(get('Completada', 'Hecha', 'Done') || '')).trim().toUpperCase();
        const done = ['SI', 'YES', 'TRUE', '1', 'COMPLETADA', 'HECHA'].includes(doneRaw);
        const notas = String(get('Notas', 'Observaciones') || '').trim();

        if (existing) updates++;
        else creates++;

        items.push({
          isUpdate: Boolean(existing),
          id: existing ? existing.id : (sysId || ('TSK-' + Date.now() + '-' + idx)),
          titulo: titulo || existing?.titulo || 'Tarea sin título',
          categoria,
          tags,
          fecha,
          done,
          notas
        });
      });

      plan.modules.tasks = { updates, creates, items };
      plan.totalUpdates += updates;
      plan.totalCreates += creates;
    }
  }

  if (selectedMods.includes('invoices')) {
    const ws = findWorkbookSheetByModule(wb, 'invoices');
    if (!ws) {
      plan.warnings.push('No se encontró la hoja "Facturas" en el Excel.');
    } else {
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
      const items = [];
      let updates = 0, creates = 0;

      rawRows.forEach((rawRow, idx) => {
        const get = parseExcelRowReader(rawRow);
        const sysId = String(get('ID_Sistema', 'ID') || '').trim();
        const numero = String(get('Numero', 'Comprobante') || '').trim().toUpperCase();
        const cliente = String(get('Proveedor_Cliente', 'Proveedor', 'Cliente') || '').trim().toUpperCase();
        const detalle = String(get('Detalle') || '').trim();
        if (!sysId && !numero && !cliente && !detalle) return;

        const existing = sysId ? (db.invoices || []).find(inv => inv.id === sysId) : null;
        const brandMeta = getInvoiceBrandMeta(get('Empresa', 'Marca') || existing?.empresa || 'OTRA') || INVOICE_BRANDS.OTRA;
        const dirRaw = stripAccents(String(get('Direccion') || '')).trim().toUpperCase();
        const direccion = dirRaw.includes('VENTA') ? 'VENTA_CLIENTE' : (dirRaw ? 'COMPRA_PROVEEDOR' : (existing?.direccion || 'COMPRA_PROVEEDOR'));
        const fecha = parseExcelCellDateToISO(get('Fecha')) || existing?.fecha || todayISO();
        const condRaw = stripAccents(String(get('Condicion') || '')).trim().toUpperCase();
        const estadoRaw = stripAccents(String(get('Estado') || '')).trim().toUpperCase();
        const condicion = (condRaw === 'CREDITO' || (!condRaw && estadoRaw === 'PENDIENTE')) ? 'CREDITO' : 'CONTADO';
        const monto = parseExcelMoney(get('Monto_Total', 'Monto'));
        const montoPagado = condicion === 'CONTADO' ? monto : Math.min(monto, parseExcelMoney(get('Monto_Abonado', 'Abonado')));
        const notas = String(get('Notas', 'Observaciones') || '').trim();

        if (existing) updates++;
        else creates++;

        items.push({
          isUpdate: Boolean(existing),
          id: existing ? existing.id : (sysId || ('FAC-' + Date.now() + '-' + idx)),
          empresa: brandMeta.key,
          direccion,
          numero: numero || existing?.numero || getNextInvoiceNumber(brandMeta.key),
          fecha,
          cliente: cliente || existing?.cliente || brandMeta.label.toUpperCase(),
          condicion,
          monto,
          montoPagado,
          detalle: detalle || existing?.detalle || 'Comprobante importado desde Excel',
          notas
        });
      });

      plan.modules.invoices = { updates, creates, items };
      plan.totalUpdates += updates;
      plan.totalCreates += creates;
    }
  }

  return plan;
}

function handleExcelImportFileSelect(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (typeof XLSX === 'undefined') {
    showToast('La librería Excel (SheetJS) no está disponible');
    return;
  }

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array', cellDates: false });
      pendingExcelImportWorkbook = wb;
      pendingExcelImportFileName = file.name || 'archivo.xlsx';
      refreshExcelImportPreview();
    } catch (err) {
      console.error('Error leyendo Excel:', err);
      showToast('No se pudo leer el archivo Excel (.xlsx)');
    }
  };
  reader.readAsArrayBuffer(file);
}

function refreshExcelImportPreview() {
  const previewEl = document.getElementById('excel-import-preview');
  if (!previewEl) return;
  if (!pendingExcelImportWorkbook) {
    previewEl.style.display = 'none';
    previewEl.innerHTML = '';
    pendingExcelImportPlan = null;
    return;
  }

  const selected = getSelectedExcelModules('import');
  if (!selected.length) {
    previewEl.style.display = 'block';
    previewEl.innerHTML = `<div class="muted" style="font-size:12.5px;">Marcá al menos un módulo arriba para previsualizar la importación de <strong>${escapeAttr(pendingExcelImportFileName)}</strong>.</div>`;
    pendingExcelImportPlan = null;
    return;
  }

  const plan = buildExcelImportPlan(pendingExcelImportWorkbook, selected);
  pendingExcelImportPlan = plan;
  renderExcelImportPreview(plan);
}

function setExcelInvReviewDecision(idx, decision) {
  const invMod = pendingExcelImportPlan?.modules?.inv;
  if (!invMod || !Array.isArray(invMod.items)) return;
  const item = invMod.items[idx];
  if (!item || item.matchStatus !== 'SIMILAR') return;
  item.decision = decision === 'CREATE' ? 'CREATE' : 'UNIFY';

  let unifyCount = 0;
  let exactCount = 0;
  let createCount = 0;
  invMod.items.forEach(it => {
    if (it.matchStatus === 'EXACT') exactCount++;
    else if (it.matchStatus === 'SIMILAR') {
      if (it.decision === 'CREATE') createCount++;
      else unifyCount++;
    } else createCount++;
  });
  invMod.updates = exactCount + unifyCount;
  invMod.creates = createCount;

  pendingExcelImportPlan.totalUpdates = Object.values(pendingExcelImportPlan.modules).reduce((s, m) => s + (m?.updates || 0), 0);
  pendingExcelImportPlan.totalCreates = Object.values(pendingExcelImportPlan.modules).reduce((s, m) => s + (m?.creates || 0), 0);
  renderExcelImportPreview(pendingExcelImportPlan);
}

function renderExcelImportReviewRowsHtml(plan) {
  const invItems = plan?.modules?.inv?.items;
  if (!Array.isArray(invItems)) return '';
  const similarRows = invItems
    .map((it, idx) => ({ it, idx }))
    .filter(x => x.it.matchStatus === 'SIMILAR');
  if (!similarRows.length) return '';

  const rowsHtml = similarRows.map(({ it, idx }) => {
    const target = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === String(it.candidateCodigo || '').trim().toUpperCase());
    if (!target) return '';
    const thumbSrc = getInvThumbSrc(target);
    const isUnify = it.decision !== 'CREATE';
    return `
      <div class="import-review-row ${isUnify ? 'is-unify' : ''}">
        <div class="import-review-compare">
          <div>
            <strong>Excel:</strong> ${escapeAttr(it.producto)} <span class="muted">(+${Math.max(0, Number(it.stockDelta) || 0)} u.)</span>
            <span class="kpi-badge badge-amber" style="margin-left:4px;">${escapeAttr(it.matchReason || `${it.similarityPct}% similar`)}</span>
          </div>
          <div class="import-review-existing">
            <span><strong>Ya existe:</strong></span>
            ${thumbSrc ? `<img src="${escapeAttr(thumbSrc)}" class="import-review-thumb" alt="${escapeAttr(target.producto)}" />` : ''}
            <strong>${escapeAttr(target.producto)}</strong>
            ${getInventoryPhotoStatusBadgeHtml(target)}
            <span>· Stock actual: <strong>${getEffectiveInvStock(target)} u.</strong></span>
          </div>
        </div>
        <div class="import-decision-group">
          <button type="button" class="import-decision-btn ${isUnify ? 'active-unify' : ''}" onclick="setExcelInvReviewDecision(${idx}, 'UNIFY')">🔀 Unificar y sumar stock</button>
          <button type="button" class="import-decision-btn ${!isUnify ? 'active-new' : ''}" onclick="setExcelInvReviewDecision(${idx}, 'CREATE')">✨ Crear como nuevo</button>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="import-review-section">
      <div class="import-review-title">⚠️ Posibles duplicados detectados en Inventario (${similarRows.length}):</div>
      <div class="import-review-list">${rowsHtml}</div>
    </div>
  `;
}

function renderExcelImportPreview(plan) {
  const previewEl = document.getElementById('excel-import-preview');
  if (!previewEl) return;

  const invMod = plan.modules?.inv;
  const isInvReplace = Boolean(invMod && invMod.mode === 'REPLACE');

  const summaryRows = plan.selectedMods.map(mod => {
    const label = EXCEL_MODULE_LABELS[mod] || mod;
    const info = plan.modules[mod];
    if (!info) {
      return `<li><strong>${escapeAttr(label)}:</strong> <span class="muted">Hoja no encontrada en el archivo</span></li>`;
    }
    if (mod === 'inv' && info.mode === 'REPLACE') {
      const sampleDel = (info.removedItems || []).slice(0, 6).map(p => escapeAttr(p.producto || p.codigo || 'Sin nombre')).join(', ');
      return `
        <li>
          <strong>${escapeAttr(label)} <span class="kpi-badge badge-red" style="margin-left:4px;">MODO REEMPLAZAR</span>:</strong>
          <span class="text-green">${info.keptCount} se mantienen / actualizan</span> ·
          <span class="text-amber">${info.newCount} nuevos</span> ·
          <strong class="text-red">${info.removeCount} viejos a ELIMINAR</strong>
          (hoja: <em>${escapeAttr(info.sheetName || 'Inventario')}</em>)
          ${info.removeCount > 0 ? `<div class="muted" style="font-size:11.5px; margin-top:2px;">Se borrarán en la app y en Firebase: ${sampleDel}${info.removeCount > 6 ? ` y ${info.removeCount - 6} más...` : ''}</div>` : ''}
        </li>
      `;
    }
    const extraNote = mod === 'inv'
      ? ` (suma stock automáticamente sin duplicar${info.similars ? ` · ${info.similars} para revisar` : ''})`
      : ' (se conservan registros previos y archivos/fotos)';
    return `<li><strong>${escapeAttr(label)}:</strong> <span class="text-green">${info.updates} actualizaciones</span> · <span class="text-amber">${info.creates} nuevos</span>${extraNote}</li>`;
  }).join('');

  const reviewHtml = isInvReplace ? '' : renderExcelImportReviewRowsHtml(plan);

  const warningsHtml = plan.warnings.length
    ? `<div class="inline-alert inline-alert-warn" style="margin-top:8px;"><strong>⚠️ Avisos de validación:</strong><br/>${plan.warnings.slice(0, 8).map(w => `• ${escapeAttr(w)}`).join('<br/>')}</div>`
    : '';

  const totalDeletes = Number(plan.totalDeletes) || 0;
  const hasChanges = (plan.totalUpdates + plan.totalCreates + totalDeletes) > 0;

  previewEl.style.display = 'block';
  previewEl.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
      <strong>📄 Vista previa: ${escapeAttr(pendingExcelImportFileName)}</strong>
      <span class="kpi-badge ${totalDeletes > 0 ? 'badge-red' : (hasChanges ? 'badge-blue' : 'badge-amber')}">${plan.totalUpdates} actualizaciones · ${plan.totalCreates} nuevos${totalDeletes > 0 ? ` · ${totalDeletes} a eliminar` : ''}</span>
    </div>
    <ul style="margin:0 0 8px 18px; padding:0; font-size:12.5px; line-height:1.55;">
      ${summaryRows}
    </ul>
    ${reviewHtml}
    ${warningsHtml}
    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
      ${hasChanges ? `<button type="button" class="${totalDeletes > 0 ? 'btn-danger-solid' : 'btn-primary'}" onclick="applyExcelImportPlan()">${totalDeletes > 0 ? `⚠️ Respaldar y Reemplazar (${totalDeletes} se borrarán)` : '💾 Crear Respaldo Automático y Aplicar Importación'}</button>` : ''}
      <button type="button" class="btn-ghost" onclick="cancelExcelImportPreview()">Cancelar</button>
    </div>
  `;
}

function cancelExcelImportPreview() {
  pendingExcelImportWorkbook = null;
  pendingExcelImportPlan = null;
  pendingExcelImportFileName = '';
  const previewEl = document.getElementById('excel-import-preview');
  if (previewEl) {
    previewEl.style.display = 'none';
    previewEl.innerHTML = '';
  }
}

async function applyExcelImportPlan() {
  if (!pendingExcelImportPlan) return;
  const plan = pendingExcelImportPlan;
  ensureDbArrays();

  const invMod = plan.modules?.inv;
  const isInvReplace = Boolean(invMod && invMod.mode === 'REPLACE');

  const executePlan = async () => {
    const autoDownload = document.getElementById('excel-auto-download-backup')?.checked !== false;
    const srcFileName = pendingExcelImportFileName || 'importacion.xlsx';
    if (autoDownload) {
      downloadPreImportJsonBackup(srcFileName);
    } else {
      savePreImportSnapshotOnly(srcFileName);
    }

    const nowTs = Date.now();

    if (invMod && isInvReplace) {
      const oldInv = [...(db.inv || [])];
      const nextInv = [];
      for (const item of invMod.items) {
        const matchCode = item.rawCodigo || '';
        const oldMatch = findExactInventoryMatch(item.producto, matchCode, oldInv, item.id || item.targetId || '');
        const cleanItemCode = sanitizeProductCodeForFirestore(item.rawCodigo || '');
        const oldMatchCode = oldMatch ? sanitizeProductCodeForFirestore(oldMatch.codigo) : '';
        const rawCandidateCode = cleanItemCode || oldMatchCode;
        const code = (rawCandidateCode && !nextInv.some(p => String(p.codigo || '').toUpperCase() === rawCandidateCode))
          ? rawCandidateCode
          : getNextProductCode(nextInv);

        const entry = {
          id: (oldMatch && oldMatch.id) ? oldMatch.id : (item.id || generateFixedProductId()),
          codigo: code,
          producto: item.producto || (oldMatch ? oldMatch.producto : code),
          aliases: normalizeAliasList([...(oldMatch?.aliases || []), ...(item.aliases || [])], item.producto || (oldMatch ? oldMatch.producto : code)),
          stock: item.hasStockCol
            ? Math.max(0, Number(item.stockDelta) || 0)
            : (oldMatch ? Math.max(0, Number(oldMatch.stock) || 0) : 0),
          costo: (item.hasCostoCol && item.costo >= 0)
            ? Math.max(0, Number(item.costo) || 0)
            : (oldMatch ? Math.max(0, Number(oldMatch.costo) || 0) : 0),
          venta: (item.hasVentaCol && item.venta >= 0)
            ? Math.max(0, Number(item.venta) || 0)
            : (oldMatch ? Math.max(0, Number(oldMatch.venta) || 0) : 0),
          hasPhoto: false,
          thumb: '',
          updatedAt: nowTs
        };

        if (item.isCombo && item.comboItems && item.comboItems.length) {
          entry.isCombo = true;
          entry.components = item.comboItems;
        } else if (oldMatch && oldMatch.isCombo && Array.isArray(oldMatch.components)) {
          entry.isCombo = true;
          entry.components = oldMatch.components;
        }

        if (oldMatch) {
          await preserveInventoryPhotoForEntry(entry, oldMatch, code, nowTs);
        }
        if (item.photoAction === 'SET_URL' && item.photoUrl) {
          const prevExtUrl = normalizeExternalPhotoUrl(oldMatch?.photoUrl);
          const urlChanged = prevExtUrl !== item.photoUrl;
          entry.photoUrl = item.photoUrl;
          if (urlChanged || !entry.thumb) {
            const generatedThumb = await generateThumbFromExternalUrl(item.photoUrl);
            if (generatedThumb) entry.thumb = generatedThumb;
          }
        }
        nextInv.push(entry);
        propagateProductChangesToCartsAndCombos(oldMatch ? oldMatch.codigo : code, code, entry.producto, entry.venta);
      }

      const replaceStats = computeInventoryReplaceStats(
        invMod.items.map(it => ({ ...it, codigo: it.rawCodigo || '' })),
        oldInv
      );
      db.inv = nextInv;
      queueInventoryCloudDeletes(replaceStats.removedItems, nextInv, nowTs);
      syncInvAliasesToLocalStorage(db.inv);
      syncComboDerivedFields(db.inv);
    } else if (invMod) {
      for (const item of invMod.items) {
        let existingTarget = null;
        let isUnifiedSimilar = false;

        if (item.matchStatus === 'EXACT') {
          const targetCode = String(item.codigo || '').trim().toUpperCase();
          existingTarget = findExactInventoryMatch(item.producto, item.rawCodigo || targetCode, db.inv, item.id || item.targetId || '');
        } else if (item.matchStatus === 'SIMILAR' && item.decision !== 'CREATE') {
          const candCode = String(item.candidateCodigo || '').trim().toUpperCase();
          existingTarget = (db.inv || []).find(p => String(p.codigo || '').trim().toUpperCase() === candCode);
          isUnifiedSimilar = Boolean(existingTarget);
        }

        if (existingTarget) {
          const cur = existingTarget;
          const cleanCode = String(cur.codigo || '').trim().toUpperCase();
          cur.codigo = sanitizeProductCodeForFirestore(cur.codigo) || cleanCode;
          if (!isUnifiedSimilar && item.producto && normalizarTexto(item.producto) === normalizarTexto(cur.producto)) {
            cur.producto = item.producto;
          }
          if (!isInvCombo(cur) && !item.isCombo) {
            if (item.hasStockCol) {
              cur.stock = Math.max(0, Number(cur.stock) || 0) + Math.max(0, Number(item.stockDelta) || 0);
            }
            if (item.hasCostoCol && item.costo > 0) {
              if ((Number(cur.costo) || 0) <= 0 || !isUnifiedSimilar) {
                cur.costo = Math.max(0, Number(item.costo) || 0);
              }
            }
          }
          if (item.hasVentaCol && item.venta > 0) {
            if ((Number(cur.venta) || 0) <= 0 || !isUnifiedSimilar) {
              cur.venta = Math.max(0, Number(item.venta) || 0);
            }
          }
          if (isUnifiedSimilar || (item.aliases && item.aliases.length)) {
            mergeAliasesIntoProduct(cur, [
              ...(isUnifiedSimilar ? [item.producto] : []),
              ...(Array.isArray(item.aliases) ? item.aliases : [])
            ]);
          }
          cur.updatedAt = nowTs;
          if (item.isCombo && item.comboItems.length) {
            cur.isCombo = true;
            cur.components = item.comboItems;
          }
          // Conservar siempre fotos y miniaturas previas (invPhotoCache / IndexedDB / hasPhoto / thumb / photoUrl)
          const cachedPhoto = invPhotoCache.get(cleanCode) || await idbGet(MEDIA_STORE_PHOTOS, cleanCode);
          if (cachedPhoto) {
            cur.hasPhoto = true;
            if (!cur.thumb && cachedPhoto.thumbDataUrl) {
              cur.thumb = cachedPhoto.thumbDataUrl;
            }
          }
          if (item.photoAction === 'SET_URL' && item.photoUrl) {
            const prevExtUrl = normalizeExternalPhotoUrl(cur.photoUrl);
            const urlChanged = prevExtUrl !== item.photoUrl;
            cur.photoUrl = item.photoUrl;
            if (urlChanged || !cur.thumb) {
              const generatedThumb = await generateThumbFromExternalUrl(item.photoUrl);
              if (generatedThumb) {
                cur.thumb = generatedThumb;
              }
            }
          }
          if (cur.hasPhoto === undefined) cur.hasPhoto = false;
          if (typeof cur.thumb !== 'string') cur.thumb = '';
          propagateProductChangesToCartsAndCombos(cur.codigo, cur.codigo, cur.producto, cur.venta);
        } else {
          const targetCode = String(item.rawCodigo || item.codigo || '').trim().toUpperCase();
          const isTaken = targetCode && (db.inv || []).some(p => String(p.codigo || '').trim().toUpperCase() === targetCode);
          const cleanNewCode = (!isTaken && sanitizeProductCodeForFirestore(targetCode))
            ? sanitizeProductCodeForFirestore(targetCode)
            : getNextProductCode(db.inv);
          const newProd = {
            id: item.id || generateFixedProductId(),
            codigo: cleanNewCode,
            producto: item.producto || cleanNewCode,
            aliases: normalizeAliasList(item.aliases || [], item.producto || cleanNewCode),
            stock: Math.max(0, Number(item.stockDelta) || 0),
            costo: Math.max(0, Number(item.costo) || 0),
            venta: Math.max(0, Number(item.venta) || 0),
            hasPhoto: false,
            thumb: '',
            updatedAt: nowTs
          };
          if (item.isCombo && item.comboItems.length) {
            newProd.isCombo = true;
            newProd.components = item.comboItems;
          }
          if (item.photoAction === 'SET_URL' && item.photoUrl) {
            newProd.photoUrl = item.photoUrl;
            const generatedThumb = await generateThumbFromExternalUrl(item.photoUrl);
            if (generatedThumb) newProd.thumb = generatedThumb;
          }
          db.inv.unshift(newProd);
        }
      }
      deduplicateInventoryItems({ silent: true });
      syncInvAliasesToLocalStorage(db.inv);
      syncComboDerivedFields(db.inv);
    }

  if (plan.modules.clients) {
    plan.modules.clients.items.forEach(item => {
      const idx = (db.clients || []).findIndex(c => c.id === item.id);
      if (idx !== -1) {
        const oldCli = { ...db.clients[idx] };
        const updatedCli = {
          ...oldCli,
          barberia: item.barberia,
          barbero: item.barbero,
          zona: item.zona,
          ruta: item.ruta,
          telefono: item.telefono,
          categoria: item.categoria,
          deudaBase: item.deudaBase,
          notas: item.notas
        };
        db.clients[idx] = updatedCli;
        propagateClientRenameToHistory(oldCli, updatedCli);
      } else {
        db.clients.unshift({
          id: item.id,
          barberia: item.barberia,
          barbero: item.barbero,
          zona: item.zona,
          ruta: item.ruta,
          telefono: item.telefono,
          categoria: item.categoria,
          direccion: item.direccion || '',
          deudaBase: item.deudaBase,
          notas: item.notas
        });
      }
    });
  }

  if (plan.modules.orders) {
    plan.modules.orders.items.forEach(item => {
      const idx = (db.orders || []).findIndex(o => o.id === item.id);
      if (idx !== -1) {
        const cur = db.orders[idx];
        const wasDeducted = Boolean(cur.stockDeducted || cur.estado === 'ENTREGADO');
        const willDeduct = item.estado === 'ENTREGADO';
        if (wasDeducted && !willDeduct && cur.items && cur.items.length) {
          cur.items.forEach(it => applyInventoryStockDelta(it.codigo, Number(it.qty)));
          cur.stockDeducted = false;
        } else if (!wasDeducted && willDeduct && cur.items && cur.items.length) {
          cur.items.forEach(it => applyInventoryStockDelta(it.codigo, -Number(it.qty)));
          cur.stockDeducted = true;
        }
        cur.fecha = item.fecha;
        cur.marca = item.marca;
        cur.cliente = item.cliente;
        cur.zona = item.zona;
        cur.ruta = item.ruta;
        if (!cur.items || !cur.items.length) cur.detalleManual = item.detalle;
        cur.totalEstimado = item.totalEstimado;
        cur.sena = item.sena;
        cur.estado = item.estado;
        cur.notas = item.notas;
        cur.updatedAt = nowTs;
      } else {
        db.orders.unshift({
          id: item.id,
          fecha: item.fecha,
          createdAt: nowTs,
          marca: item.marca,
          cliente: item.cliente,
          zona: item.zona,
          ruta: item.ruta,
          items: [],
          detalleManual: item.detalle,
          totalEstimado: item.totalEstimado,
          sena: item.sena,
          estado: item.estado,
          stockDeducted: item.estado === 'ENTREGADO',
          notas: item.notas
        });
      }
    });
  }

  if (plan.modules.tasks) {
    plan.modules.tasks.items.forEach(item => {
      const idx = (db.tasks || []).findIndex(t => t.id === item.id);
      if (idx !== -1) {
        const cur = db.tasks[idx];
        cur.titulo = item.titulo;
        cur.categoria = item.categoria;
        cur.tags = item.tags;
        cur.fecha = item.fecha;
        cur.done = item.done;
        cur.notas = item.notas;
        cur.updatedAt = nowTs;
      } else {
        db.tasks.unshift({
          id: item.id,
          titulo: item.titulo,
          categoria: item.categoria,
          tags: item.tags,
          fecha: item.fecha,
          notas: item.notas,
          done: item.done,
          images: [],
          createdAt: nowTs,
          updatedAt: nowTs
        });
      }
    });
  }

  if (plan.modules.invoices) {
    plan.modules.invoices.items.forEach(item => {
      const idx = (db.invoices || []).findIndex(inv => inv.id === item.id);
      if (idx !== -1) {
        const cur = db.invoices[idx];
        cur.empresa = item.empresa;
        cur.direccion = item.direccion;
        cur.numero = item.numero;
        cur.fecha = item.fecha;
        cur.cliente = item.cliente;
        cur.condicion = item.condicion;
        cur.monto = item.monto;
        cur.montoPagado = item.montoPagado;
        cur.detalle = item.detalle;
        cur.notas = item.notas;
        cur.updatedAt = nowTs;
        normalizeInvoiceRecord(cur);
      } else {
        const newInv = {
          id: item.id,
          empresa: item.empresa,
          direccion: item.direccion,
          numero: item.numero,
          fecha: item.fecha,
          cliente: item.cliente,
          condicion: item.condicion,
          monto: item.monto,
          montoPagado: item.montoPagado,
          detalle: item.detalle,
          notas: item.notas,
          createdAt: nowTs
        };
        normalizeInvoiceRecord(newInv);
        db.invoices.unshift(newInv);
      }
    });
  }

    cancelExcelImportPreview();
    await persistData();
    renderPreImportRestoreBar();
    const delSuffix = (Number(plan.totalDeletes) || 0) > 0 ? ` · ${plan.totalDeletes} eliminados` : '';
    showToast(`✅ Excel aplicado: ${plan.totalUpdates} actualizados · ${plan.totalCreates} nuevos${delSuffix} (con respaldo previo)`);
  };

  if (isInvReplace && (invMod.removeCount || 0) > 0) {
    openTrashConfirmModal({
      modalTitle: '⚠️ ¿Reemplazar TODO el inventario?',
      typeLabel: '📊 Importación Excel (REEMPLAZAR INVENTARIO)',
      itemTitle: `${invMod.keptCount} se mantienen · ${invMod.newCount} nuevos · ${invMod.removeCount} viejos se eliminarán`,
      itemSub: 'No se borrarán clientes, ventas, pedidos ni tareas. Las fotos de los productos que sigan existiendo se conservan.',
      question: `¿Confirmás reemplazar todo el inventario y eliminar ${invMod.removeCount} producto(s) viejos que no están en el Excel?`,
      extraWarning: 'Los productos eliminados también se borrarán en Firebase para que no vuelvan a aparecer.',
      retentionText: '',
      confirmBtnText: '⚠️ Sí, respaldar y reemplazar',
      onConfirm: executePlan
    });
    return;
  }

  await executePlan();
}

function renderPreImportRestoreBar() {
  const bar = document.getElementById('excel-preimport-restore-bar');
  if (!bar) return;
  const raw = localStorage.getItem(RAPIBARBE_PRE_IMPORT_BACKUP_KEY);
  if (!raw) {
    bar.style.display = 'none';
    bar.innerHTML = '';
    return;
  }
  try {
    const snap = JSON.parse(raw);
    if (!snap || !snap.db) {
      bar.style.display = 'none';
      return;
    }
    const when = formatFullDateTimeStamp(snap.savedAt) || 'reciente';
    bar.style.display = 'flex';
    bar.innerHTML = `
      <div>
        <strong>🛡️ Snapshot previo guardado (${escapeAttr(when)})</strong>
        <div class="muted" style="font-size:11.5px;">Antes de importar "${escapeAttr(snap.fileName || 'Excel')}". Podés volver atrás si algo no quedó como esperabas.</div>
      </div>
      <button type="button" class="btn-sm btn-pay" onclick="restorePreImportBackup()">↩️ Restaurar snapshot previo</button>
    `;
  } catch (e) {
    bar.style.display = 'none';
  }
}

async function restorePreImportBackup() {
  const raw = localStorage.getItem(RAPIBARBE_PRE_IMPORT_BACKUP_KEY);
  if (!raw) {
    showToast('No hay respaldo previo a la importación disponible');
    return;
  }
  openTrashConfirmModal({
    modalTitle: '↩️ ¿Restaurar respaldo previo?',
    typeLabel: '📊 Snapshot antes de importar Excel',
    itemTitle: 'Volver al estado anterior a la importación',
    itemSub: 'Se restaurarán clientes, inventario, movimientos, pedidos y tareas.',
    question: '¿Restaurar todos los datos al estado exacto anterior a la última importación de Excel?',
    extraWarning: '',
    retentionText: '',
    confirmBtnText: '↩️ Sí, restaurar datos',
    onConfirm: async () => {
      try {
        const snap = JSON.parse(raw);
        if (snap && snap.db && Array.isArray(snap.db.clients) && Array.isArray(snap.db.inv)) {
          db = snap.db;
          ensureDbArrays();
          hydrateInvAliasesIntoDb(db, true);
          rebuildMemoryIndexes(db);
          await persistData();
          renderPreImportRestoreBar();
          showToast('↩️ Snapshot previo restaurado correctamente');
        } else {
          showToast('El snapshot guardado no es válido');
        }
      } catch (e) {
        showToast('Error al restaurar el snapshot previo');
      }
    }
  });
}

function exportBackup() {
  ensureDbArrays();
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rapibarbe_Respaldo_${todayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('⬇ Respaldo (.json) exportado');
}

function importBackup(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (parsed && Array.isArray(parsed.clients) && Array.isArray(parsed.inv)) {
        db = parsed;
        hydrateInvAliasesIntoDb(db, true);
        ensureDbArrays();
        deduplicateInventoryItems({ silent: false });
        syncInvAliasesToLocalStorage(db.inv);
        rebuildMemoryIndexes(db);
        await persistData();
        showToast('✅ Respaldo (.json) restaurado correctamente');
      } else {
        showToast('El archivo JSON no tiene el formato de Rapibarbe');
      }
    } catch (err) {
      showToast('Archivo .json inválido');
    } finally {
      e.target.value = '';
    }
  };
  reader.readAsText(file);
}

function resetToExcelDefault() {
  openTrashConfirmModal({
    modalTitle: '⚠️ ¿Volver a los datos originales?',
    typeLabel: '🔄 Reinicio de base de datos',
    itemTitle: 'Restaurar datos originales del Excel',
    itemSub: 'Recomendamos exportar un respaldo .json antes de confirmar.',
    question: '¿Confirmás volver a los datos originales del Excel?',
    extraWarning: 'Esto reemplazará los cambios actuales en esta vista.',
    retentionText: '',
    confirmBtnText: '🔄 Sí, restaurar originales',
    onConfirm: async () => {
      db = { ...JSON.parse(JSON.stringify(INITIAL_DATA)), orders: [], tasks: [], invoices: [], trash: [] };
      ensureDbArrays();
      hydrateInvAliasesIntoDb(db, true);
      rebuildMemoryIndexes(db);
      currentCart = [];
      pendingBatchOps = [];
      movExtraOps = [];
      if (typeof closeBatchReview === 'function') closeBatchReview();
      if (typeof resetMovementForm === 'function') resetMovementForm();
      await persistData();
      showToast('Datos originales restaurados');
    }
  });
}

let toastHideTimer = null;
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  if (toastHideTimer) clearTimeout(toastHideTimer);
  toastHideTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

/* =====================================================
   PAPELERA DE RECICLAJE UNIVERSAL (RETENCIÓN 24 HORAS)
   ===================================================== */
const TRASH_TYPE_META = {
  CLIENT:   { label: '👥 Cliente',     short: 'Cliente' },
  PRODUCT:  { label: '📦 Artículo',    short: 'Artículo' },
  TASK:     { label: '📌 Tarea',       short: 'Tarea' },
  MOVEMENT: { label: '💸 Operación',   short: 'Operación' },
  ORDER:    { label: '📋 Pedido',      short: 'Pedido' },
  INVOICE:  { label: '🧾 Factura',     short: 'Factura' }
};

function makeTrashId() {
  return 'TRASH-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
}

function pushTrashEntry(type, title, subtitle, data, meta = {}) {
  ensureDbArrays();
  const now = Date.now();
  const entry = {
    trashId: makeTrashId(),
    type,
    title: String(title || 'Elemento borrado'),
    subtitle: String(subtitle || ''),
    deletedAt: now,
    expiresAt: now + TRASH_RETENTION_MS,
    data: JSON.parse(JSON.stringify(data || {})),
    meta: JSON.parse(JSON.stringify(meta || {}))
  };
  stripHeavyMediaFromDb({ trash: [entry] });
  db.trash.unshift(entry);
  if (window.RapibarbeFirebase && typeof window.RapibarbeFirebase.queueDelete === 'function') {
    const typeToCol = { CLIENT: 'clients', PRODUCT: 'inv', TASK: 'tasks', MOVEMENT: 'movs', ORDER: 'orders', INVOICE: 'invoices' };
    const colName = typeToCol[String(type || '').toUpperCase()];
    const srcId = colName === 'inv' ? (entry.data?.id || entry.data?.codigo) : entry.data?.id;
    if (colName && srcId) {
      window.RapibarbeFirebase.queueDelete(colName, srcId, now);
    }
  }
  return entry;
}

function moveClientToTrash(id) {
  const idx = (db.clients || []).findIndex(x => x.id === id);
  if (idx === -1) return null;
  const c = db.clients[idx];
  db.clients.splice(idx, 1);
  const tier = getClientTierMeta(c);
  return pushTrashEntry(
    'CLIENT',
    `${c.barberia || 'Sin barbería'}${c.barbero ? ' · ' + c.barbero : ''}`,
    `${c.zona || 'Sin zona'} · ${tier.emoji} ${tier.label}`,
    c
  );
}

function moveProductToTrash(codigo, opts = {}) {
  const deferSync = Boolean(opts && opts.deferSync);
  const cleanCode = String(codigo || '').trim().toUpperCase();
  const idx = (db.inv || []).findIndex(x => String(x.codigo || '').trim().toUpperCase() === cleanCode);
  if (idx === -1) return null;
  const prod = db.inv[idx];
  const isCombo = isInvCombo(prod);
  const snapshot = JSON.parse(JSON.stringify(prod));

  const comboRefs = [];
  (db.inv || []).forEach(c => {
    if (c.codigo !== prod.codigo && isInvCombo(c) && Array.isArray(c.components)) {
      const removed = c.components.filter(comp => String(comp.codigo || '').toUpperCase() === cleanCode);
      if (removed.length > 0) {
        comboRefs.push({ comboCodigo: c.codigo, components: JSON.parse(JSON.stringify(removed)) });
        c.components = c.components.filter(comp => String(comp.codigo || '').toUpperCase() !== cleanCode);
      }
    }
  });

  db.inv.splice(idx, 1);
  currentCart = currentCart.filter(it => String(it.codigo || '').toUpperCase() !== cleanCode);
  editOpCart = editOpCart.filter(it => String(it.codigo || '').toUpperCase() !== cleanCode);
  if (!deferSync) {
    if (typeof renderCart === 'function') renderCart();
    if (typeof renderEditOpCart === 'function') renderEditOpCart(true);
    syncComboDerivedFields();
  }

  return pushTrashEntry(
    'PRODUCT',
    `${prod.producto} (${prod.codigo})`,
    `${isCombo ? 'Combo · ' : ''}Stock: ${getEffectiveInvStock(prod)} · Venta: ${fmtMoney(prod.venta)}`,
    snapshot,
    { comboRefs }
  );
}

function moveTaskToTrash(id) {
  const idx = (db.tasks || []).findIndex(x => x.id === id);
  if (idx === -1) return null;
  const t = db.tasks[idx];
  db.tasks.splice(idx, 1);
  return pushTrashEntry(
    'TASK',
    t.titulo || 'Tarea sin título',
    `${t.fecha || ''}${t.categoria ? ' · ' + (TASK_CATEGORIES[t.categoria]?.label || t.categoria) : ''}${t.done ? ' · Completada' : ''}`,
    t
  );
}

function moveMovementToTrash(id) {
  const idx = (db.movs || []).findIndex(m => m.id === id);
  if (idx === -1) return null;
  const mov = db.movs[idx];
  const snapshot = JSON.parse(JSON.stringify(mov));
  const normTipo = normalizeOpType(mov.tipo);
  let stockReverted = false;
  let invoicePaymentReverted = 0;

  if (mov.items && mov.items.length && normTipo !== 'ABONO / PAGO' && normTipo !== 'PAGO FACTURA') {
    mov.items.forEach(it => {
      applyInventoryStockDelta(it.codigo, Number(it.qty));
    });
    stockReverted = true;
  }
  if (normTipo === 'PAGO FACTURA' && mov.invoiceId) {
    const inv = (db.invoices || []).find(x => x.id === mov.invoiceId);
    if (inv) {
      const prevPaid = Number(inv.montoPagado) || 0;
      const revertAmt = Number(mov.monto) || 0;
      inv.montoPagado = Math.max(0, prevPaid - revertAmt);
      inv.condicion = 'CREDITO';
      normalizeInvoiceRecord(inv);
      invoicePaymentReverted = Math.min(prevPaid, revertAmt);
    }
  }

  db.movs.splice(idx, 1);
  return pushTrashEntry(
    'MOVEMENT',
    `${mov.barberia || 'Venta rápida'}${mov.barbero ? ' · ' + mov.barbero : ''} — ${fmtMoney(mov.monto)}`,
    `${mov.fecha || ''} · ${mov.tipo || 'Operación'}${mov.detalle ? ' · ' + mov.detalle : ''}`,
    snapshot,
    { stockReverted, invoicePaymentReverted }
  );
}

function moveOrderToTrash(id) {
  const idx = (db.orders || []).findIndex(o => o.id === id);
  if (idx === -1) return null;
  const ord = db.orders[idx];
  const snapshot = JSON.parse(JSON.stringify(ord));
  let stockReverted = false;

  if ((ord.stockDeducted || ord.estado === 'ENTREGADO') && ord.items && ord.items.length) {
    ord.items.forEach(it => {
      applyInventoryStockDelta(it.codigo, Number(it.qty));
    });
    stockReverted = true;
  }

  db.orders.splice(idx, 1);
  return pushTrashEntry(
    'ORDER',
    `${String(ord.cliente || 'Cliente').replace('|', ' · ')} — ${fmtMoney(ord.total)}`,
    `${ord.fecha || ''} · Estado: ${ord.estado || 'PENDIENTE'}`,
    snapshot,
    { stockReverted }
  );
}

function moveInvoiceToTrash(id) {
  const idx = (db.invoices || []).findIndex(x => x.id === id);
  if (idx === -1) return null;
  const inv = db.invoices[idx];
  db.invoices.splice(idx, 1);
  return pushTrashEntry(
    'INVOICE',
    `${inv.numero || 'Sin N°'} — ${inv.empresa || 'Otra'}`,
    `${inv.fecha || ''} · ${fmtMoney(inv.monto)} · ${inv.estado || 'PAGADA'}`,
    inv
  );
}

function permanentlyDeleteTrashEntryMedia(entry) {
  if (!entry || !entry.data) return;
  if (entry.type === 'PRODUCT') {
    const cleanCode = String(entry.data.codigo || '').trim().toUpperCase();
    if (!cleanCode) return;
    const stillActiveOrInTrash = (db.inv || []).some(p => String(p.codigo || '').trim().toUpperCase() === cleanCode)
      || (db.trash || []).some(tr => tr !== entry && tr.type === 'PRODUCT' && String(tr.data?.codigo || '').trim().toUpperCase() === cleanCode);
    if (!stillActiveOrInTrash) {
      const hadPhoto = Boolean(entry.data.hasPhoto || invPhotoCache.has(cleanCode) || hasCloudMediaEntry('INV::' + cleanCode));
      invPhotoCache.delete(cleanCode);
      idbDelete(MEDIA_STORE_PHOTOS, cleanCode);
      if (hadPhoto) enqueueMediaSync('INV::' + cleanCode, true);
    }
  } else if (entry.type === 'TASK') {
    const tid = String(entry.data.id || '').trim();
    if (!tid) return;
    const stillActiveOrInTrash = (db.tasks || []).some(t => t.id === tid)
      || (db.trash || []).some(tr => tr !== entry && tr.type === 'TASK' && tr.data?.id === tid);
    if (!stillActiveOrInTrash) {
      const hadMedia = Boolean(entry.data.hasImages || taskPhotoCache.has(tid) || hasCloudMediaEntry(TASK_IDB_PREFIX + tid));
      taskPhotoCache.delete(tid);
      idbDelete(MEDIA_STORE_PHOTOS, TASK_IDB_PREFIX + tid);
      if (hadMedia) enqueueMediaSync(TASK_IDB_PREFIX + tid, true);
    }
  } else if (entry.type === 'INVOICE') {
    const invId = String(entry.data.id || '').trim();
    if (!invId) return;
    const stillActiveOrInTrash = (db.invoices || []).some(x => x.id === invId)
      || (db.trash || []).some(tr => tr !== entry && tr.type === 'INVOICE' && tr.data?.id === invId);
    if (!stillActiveOrInTrash) {
      const hadFile = Boolean(entry.data.hasFile || invoiceFileCache.has(invId) || hasCloudMediaEntry('FAC::' + invId));
      invoiceFileCache.delete(invId);
      idbDelete(MEDIA_STORE_INVOICES, invId);
      if (hadFile) enqueueMediaSync('FAC::' + invId, true);
    }
  }
}

function purgeExpiredTrashItemsCore(nowMs = Date.now(), allowSyncFlag = true) {
  if (!Array.isArray(db.trash) || db.trash.length === 0) return 0;
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const kept = [];
  const expired = [];

  for (const entry of db.trash) {
    if (!entry || typeof entry !== 'object') continue;
    const deletedAt = Number(entry.deletedAt) || 0;
    const expiresAt = Number(entry.expiresAt) || (deletedAt + TRASH_RETENTION_MS);
    if (now >= expiresAt || (deletedAt > 0 && (now - deletedAt) >= TRASH_RETENTION_MS)) {
      expired.push(entry);
    } else {
      kept.push(entry);
    }
  }

  if (expired.length === 0) return 0;
  db.trash = kept;
  expired.forEach(entry => {
    permanentlyDeleteTrashEntryMedia(entry);
    if (entry.trashId && window.RapibarbeFirebase && typeof window.RapibarbeFirebase.queueDelete === 'function') {
      window.RapibarbeFirebase.queueDelete('trash', entry.trashId, now);
    }
  });
  if (allowSyncFlag && expired.length > 0 && typeof setPendingCloudSyncFlag === 'function' && config.cloudKey && config.cloudBin) {
    setPendingCloudSyncFlag(true);
  }
  return expired.length;
}

async function purgeExpiredTrashItems(options = {}) {
  const purged = purgeExpiredTrashItemsCore(Date.now(), true);
  if (purged > 0) {
    await persistData();
    if (!options.silent) {
      showToast(`🗑️ Se eliminaron definitivamente ${purged} elemento(s) vencidos (24h)`);
    }
  }
  return purged;
}

async function restoreTrashItem(trashId) {
  const idx = (db.trash || []).findIndex(x => x.trashId === trashId);
  if (idx === -1) return false;
  const entry = db.trash[idx];
  const item = JSON.parse(JSON.stringify(entry.data || {}));

  if (entry.type === 'CLIENT') {
    if ((db.clients || []).some(c => c.id === item.id)) {
      item.id = 'CLI-' + Date.now();
    }
    item.categoria = normalizeClientTier(item.categoria);
    db.clients.unshift(item);
  } else if (entry.type === 'PRODUCT') {
    const origCode = String(item.codigo || '').trim().toUpperCase();
    const codeExists = (db.inv || []).some(p => String(p.codigo || '').trim().toUpperCase() === origCode);
    const finalCode = (!origCode || codeExists) ? getNextProductCode(db.inv) : origCode;
    const idExists = item.id && (db.inv || []).some(p => String(p.id || '') === String(item.id));
    if (!item.id || idExists) {
      item.id = generateFixedProductId();
    }
    item.codigo = finalCode;
    const cached = invPhotoCache.get(origCode);
    if (finalCode !== origCode && cached) {
      const clonedRec = { ...cached, codigo: finalCode, updatedAt: Date.now() };
      invPhotoCache.set(finalCode, clonedRec);
      idbPut(MEDIA_STORE_PHOTOS, clonedRec);
      enqueueMediaSync('INV::' + finalCode, false);
    } else if (cached) {
      item.hasPhoto = true;
      if (cached.thumbDataUrl && cached.thumbDataUrl.length <= 3500) item.thumb = cached.thumbDataUrl;
    }
    db.inv.unshift(item);

    const refs = Array.isArray(entry.meta?.comboRefs) ? entry.meta.comboRefs : [];
    refs.forEach(ref => {
      const combo = (db.inv || []).find(c => c.codigo === ref.comboCodigo && isInvCombo(c));
      if (combo && Array.isArray(ref.components)) {
        combo.components = combo.components || [];
        ref.components.forEach(rc => {
          const restoredComp = { ...rc, codigo: finalCode, producto: item.producto };
          if (!combo.components.some(x => String(x.codigo || '').toUpperCase() === finalCode)) {
            combo.components.push(restoredComp);
          }
        });
      }
    });
    syncComboDerivedFields();
  } else if (entry.type === 'TASK') {
    if ((db.tasks || []).some(t => t.id === item.id)) {
      item.id = 'TSK-' + Date.now();
    }
    item.categoria = normalizeTaskCategory(item.categoria, item.tipo);
    item.tags = normalizeTaskTags(item.tags, (!item.tags && !item.categoria) ? item.tipo : '');
    item.updatedAt = Date.now();
    db.tasks.unshift(item);
  } else if (entry.type === 'MOVEMENT') {
    if ((db.movs || []).some(m => m.id === item.id)) {
      item.id = 'MOV-' + Date.now();
    }
    const normTipo = normalizeOpType(item.tipo);
    if (entry.meta?.stockReverted && Array.isArray(item.items) && item.items.length && normTipo !== 'ABONO / PAGO' && normTipo !== 'PAGO FACTURA') {
      item.items.forEach(it => {
        applyInventoryStockDelta(it.codigo, -Number(it.qty));
      });
    }
    if (entry.meta?.invoicePaymentReverted > 0 && item.invoiceId) {
      const inv = (db.invoices || []).find(x => x.id === item.invoiceId);
      if (inv) {
        inv.montoPagado = (Number(inv.montoPagado) || 0) + Number(entry.meta.invoicePaymentReverted);
        normalizeInvoiceRecord(inv);
      }
    }
    db.movs.unshift(item);
  } else if (entry.type === 'ORDER') {
    if ((db.orders || []).some(o => o.id === item.id)) {
      item.id = 'ORD-' + Date.now();
    }
    if (entry.meta?.stockReverted && Array.isArray(item.items) && item.items.length) {
      item.items.forEach(it => {
        applyInventoryStockDelta(it.codigo, -Number(it.qty));
      });
    }
    db.orders.unshift(item);
  } else if (entry.type === 'INVOICE') {
    if ((db.invoices || []).some(x => x.id === item.id)) {
      item.id = 'FAC-' + Date.now();
    }
    normalizeInvoiceRecord(item);
    db.invoices.unshift(item);
  } else {
    return false;
  }

  db.trash.splice(idx, 1);
  await persistData();
  renderTrashModal();
  showToast(`♻️ Restaurado: ${entry.title}`);
  return true;
}

function deleteTrashItemPermanently(trashId) {
  const entry = (db.trash || []).find(x => x.trashId === trashId);
  if (!entry) return;
  const meta = TRASH_TYPE_META[entry.type] || { label: 'Elemento' };

  openTrashConfirmModal({
    modalTitle: '⛔ ¿Eliminar definitivamente?',
    typeLabel: meta.label,
    itemTitle: entry.title,
    itemSub: entry.subtitle,
    question: '¿Estás seguro de eliminarlo definitivamente ahora?',
    retentionText: '⚠️ Esta acción es irreversible: no se podrá recuperar ni restaurar luego.',
    confirmBtnText: '⛔ Sí, eliminar definitivamente',
    onConfirm: async () => {
      const idx = (db.trash || []).findIndex(x => x.trashId === trashId);
      if (idx !== -1) {
        const [removed] = db.trash.splice(idx, 1);
        permanentlyDeleteTrashEntryMedia(removed);
        if (removed && removed.trashId && window.RapibarbeFirebase && typeof window.RapibarbeFirebase.queueDelete === 'function') {
          window.RapibarbeFirebase.queueDelete('trash', removed.trashId, Date.now());
        }
        await persistData();
        renderTrashModal();
        showToast('Eliminado definitivamente');
      }
    }
  });
}

function emptyTrashNow() {
  const count = (db.trash || []).length;
  if (!count) return;
  openTrashConfirmModal({
    modalTitle: '⛔ ¿Vaciar toda la Papelera?',
    typeLabel: `🗑️ ${count} elemento(s) en papelera`,
    itemTitle: `Se eliminarán definitivamente los ${count} elemento(s)`,
    itemSub: 'Incluye clientes, artículos, tareas, operaciones, pedidos y facturas borrados.',
    question: '¿Estás seguro de vaciar la papelera por completo?',
    retentionText: '⚠️ Todos estos elementos y sus fotos/adjuntos asociados se perderán de forma permanente.',
    confirmBtnText: '⛔ Sí, vaciar papelera',
    onConfirm: async () => {
      const all = [...(db.trash || [])];
      db.trash = [];
      const nowDel = Date.now();
      all.forEach(entry => {
        permanentlyDeleteTrashEntryMedia(entry);
        if (entry && entry.trashId && window.RapibarbeFirebase && typeof window.RapibarbeFirebase.queueDelete === 'function') {
          window.RapibarbeFirebase.queueDelete('trash', entry.trashId, nowDel);
        }
      });
      await persistData();
      renderTrashModal();
      showToast('🗑️ Papelera vaciada definitivamente');
    }
  });
}

function formatTrashRemaining(expiresAt, nowMs = Date.now()) {
  const diff = Math.max(0, (Number(expiresAt) || 0) - nowMs);
  if (diff <= 60000) return { text: 'Menos de 1 min', urgent: true };
  const totalMins = Math.floor(diff / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const text = hours > 0 ? `${hours}h ${String(mins).padStart(2, '0')}m` : `${mins}m`;
  return { text, urgent: hours < 1 };
}

function updateTrashBadges() {
  const count = Array.isArray(db.trash) ? db.trash.length : 0;
  const topBadge = document.getElementById('trash-topbar-count');
  if (topBadge) {
    if (count > 0) {
      topBadge.textContent = count > 99 ? '99+' : String(count);
      topBadge.style.display = 'inline-block';
    } else {
      topBadge.style.display = 'none';
    }
  }
  const settingsCnt = document.getElementById('trash-settings-count');
  if (settingsCnt) settingsCnt.textContent = String(count);
}

function setTrashFilter(filter, btnEl) {
  activeTrashFilter = filter || 'TODOS';
  document.querySelectorAll('#trash-filter-bar .chip').forEach(c => c.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  else {
    const m = document.querySelector(`#trash-filter-bar .chip[data-trash-filter="${activeTrashFilter}"]`);
    if (m) m.classList.add('active');
  }
  renderTrashModal();
}

function renderTrashModal() {
  const listEl = document.getElementById('trash-list');
  if (!listEl) return;
  ensureDbArrays();
  updateTrashBadges();

  const items = db.trash || [];
  const counts = { TODOS: items.length, CLIENT: 0, PRODUCT: 0, TASK: 0, MOVEMENT: 0, ORDER: 0, INVOICE: 0 };
  items.forEach(it => {
    if (counts[it.type] !== undefined) counts[it.type]++;
  });
  Object.keys(counts).forEach(k => {
    const el = document.getElementById('trash-cnt-' + k);
    if (el) el.textContent = String(counts[k]);
  });

  const emptyBtn = document.getElementById('trash-empty-btn');
  if (emptyBtn) emptyBtn.style.display = items.length > 0 ? 'inline-flex' : 'none';

  const q = stripAccents(document.getElementById('trash-search')?.value || '').trim().toLowerCase();
  const filtered = items
    .filter(it => activeTrashFilter === 'TODOS' || it.type === activeTrashFilter)
    .filter(it => {
      if (!q) return true;
      const haystack = stripAccents(`${it.title || ''} ${it.subtitle || ''} ${TRASH_TYPE_META[it.type]?.short || ''}`).toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => (Number(b.deletedAt) || 0) - (Number(a.deletedAt) || 0));

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="trash-empty-state">
        <div class="trash-empty-icon">🗑️</div>
        <div class="font-bold" style="color:#e2e8f0; font-size:14px;">${items.length ? 'Sin coincidencias en la papelera' : 'La papelera está vacía'}</div>
        <div style="font-size:12.5px; max-width:380px; line-height:1.45;">
          ${items.length ? 'Probá con otro filtro o búsqueda.' : 'Todo lo que borres (clientes, artículos, tareas, operaciones, pedidos o facturas) se guardará acá por 24 horas antes de eliminarse definitivamente.'}
        </div>
      </div>
    `;
    return;
  }

  const now = Date.now();
  listEl.innerHTML = filtered.map(it => {
    const meta = TRASH_TYPE_META[it.type] || { label: 'Elemento' };
    const rem = formatTrashRemaining(it.expiresAt, now);
    const delDate = it.deletedAt ? new Date(it.deletedAt).toLocaleString('es-AR', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    }) : '';
    const safeId = escapeAttr(it.trashId);

    return `
      <div class="trash-row">
        <div class="trash-row-main">
          <div class="trash-row-meta">
            <span class="trash-row-type">${meta.label}</span>
            <span aria-hidden="true">·</span>
            <span>Borrado: ${escapeAttr(delDate)}</span>
            <span aria-hidden="true">·</span>
            <span class="trash-row-countdown ${rem.urgent ? 'is-urgent' : ''}">⏳ Se elimina en ${rem.text}</span>
          </div>
          <div class="trash-row-title">${escapeAttr(it.title)}</div>
          ${it.subtitle ? `<div class="trash-row-sub">${escapeAttr(it.subtitle)}</div>` : ''}
        </div>
        <div class="trash-row-actions">
          <button type="button" class="btn-sm btn-pay" onclick="restoreTrashItem('${safeId}')">♻️ Restaurar</button>
          <button type="button" class="btn-sm btn-danger-outline" onclick="deleteTrashItemPermanently('${safeId}')">✕ Borrar ya</button>
        </div>
      </div>
    `;
  }).join('');
}

async function openTrashModal() {
  await purgeExpiredTrashItems({ silent: true });
  const modal = document.getElementById('trash-modal');
  if (!modal) return;
  const searchEl = document.getElementById('trash-search');
  if (searchEl) searchEl.value = '';
  setTrashFilter('TODOS');
  modal.style.display = 'flex';
  if (trashCountdownTimer) clearInterval(trashCountdownTimer);
  trashCountdownTimer = setInterval(() => {
    const m = document.getElementById('trash-modal');
    if (m && m.style.display === 'flex') {
      purgeExpiredTrashItems({ silent: true }).then(() => renderTrashModal());
    }
  }, 30000);
}

function closeTrashModal() {
  const modal = document.getElementById('trash-modal');
  if (modal) modal.style.display = 'none';
  if (trashCountdownTimer) {
    clearInterval(trashCountdownTimer);
    trashCountdownTimer = null;
  }
}

function openTrashConfirmModal(opts = {}) {
  const modal = document.getElementById('trash-confirm-modal');
  if (!modal) {
    if (typeof opts.onConfirm === 'function') opts.onConfirm();
    return;
  }
  const titleEl = document.getElementById('trash-confirm-title');
  const typeEl = document.getElementById('trash-confirm-type');
  const nameEl = document.getElementById('trash-confirm-name');
  const subEl = document.getElementById('trash-confirm-sub');
  const qEl = document.getElementById('trash-confirm-question');
  const extraEl = document.getElementById('trash-confirm-extra');
  const retEl = document.getElementById('trash-confirm-retention');
  const okBtn = document.getElementById('trash-confirm-ok-btn');

  if (titleEl) titleEl.textContent = opts.modalTitle || '🗑️ ¿Mover a la Papelera?';
  if (typeEl) typeEl.textContent = opts.typeLabel || 'Elemento';
  if (nameEl) nameEl.textContent = opts.itemTitle || '';
  if (subEl) {
    subEl.textContent = opts.itemSub || '';
    subEl.style.display = opts.itemSub ? 'block' : 'none';
  }
  if (qEl) qEl.textContent = opts.question || '¿Estás seguro de borrarlo y ponerlo en la papelera?';
  if (extraEl) {
    extraEl.textContent = opts.extraWarning || '';
    extraEl.style.display = opts.extraWarning ? 'block' : 'none';
  }
  if (retEl) {
    if (opts.retentionText === '') {
      retEl.style.display = 'none';
      retEl.textContent = '';
    } else {
      retEl.style.display = 'block';
      retEl.textContent = opts.retentionText || '⏳ Se guardará en la Papelera y se eliminará definitivamente en 24 horas. Podés restaurarlo antes si te arrepentís.';
    }
  }
  if (okBtn) {
    okBtn.textContent = opts.confirmBtnText || '🗑️ Sí, mover a Papelera';
  }

  pendingTrashConfirmAction = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
  modal.style.display = 'flex';
}

function cancelTrashConfirmModal() {
  pendingTrashConfirmAction = null;
  const modal = document.getElementById('trash-confirm-modal');
  if (modal) modal.style.display = 'none';
}

async function confirmTrashModalAction() {
  const fn = pendingTrashConfirmAction;
  pendingTrashConfirmAction = null;
  const modal = document.getElementById('trash-confirm-modal');
  if (modal) modal.style.display = 'none';
  if (typeof fn === 'function') {
    await fn();
  }
}

/* =====================================================
   DEBOUNCE DE BÚSQUEDA, PAGINACIÓN (50 ITEMS), ALTA RÁPIDA,
   RESUMEN PARA JEFE Y MODO OFFLINE / PWA
   ===================================================== */
function onDebouncedSearchInput(target) {
  const renderMap = {
    dash: () => typeof renderDashboard === 'function' && renderDashboard(),
    agenda: () => typeof renderAgenda === 'function' && renderAgenda(),
    movs: () => {
      movsDisplayLimit = LIST_PAGE_SIZE;
      if (typeof renderMovements === 'function') renderMovements({ historyOnly: true });
    },
    orders: () => typeof renderOrders === 'function' && renderOrders(),
    clients: () => typeof renderClients === 'function' && renderClients(),
    inv: () => {
      invDisplayLimit = LIST_PAGE_SIZE;
      if (typeof renderInventory === 'function') renderInventory();
    },
    invoices: () => typeof renderInvoices === 'function' && renderInvoices()
  };

  if (target === 'movs') toggleSearchClearBtn('movs-history-search');
  if (target === 'inv') toggleSearchClearBtn('inv-search');
  if (target === 'clients') toggleSearchClearBtn('cli-search');
  if (target === 'orders') toggleSearchClearBtn('order-search');
  if (target === 'invoices') toggleSearchClearBtn('invoice-search');

  if (searchDebounceTimers[target]) {
    clearTimeout(searchDebounceTimers[target]);
  }
  searchDebounceTimers[target] = setTimeout(() => {
    delete searchDebounceTimers[target];
    const fn = renderMap[target];
    if (fn) fn();
  }, SEARCH_DEBOUNCE_MS);
}

function loadMoreMovements() {
  movsDisplayLimit += LIST_PAGE_SIZE;
  renderMovements({ historyOnly: true });
}

function loadMoreInventory() {
  invDisplayLimit += LIST_PAGE_SIZE;
  renderInventory();
}

function attachQuickProductEnterHandlers() {
  const quickIds = ['prod-codigo', 'prod-nombre', 'prod-stock', 'prod-costo', 'prod-venta'];
  quickIds.forEach(id => {
    const el = document.getElementById(id);
    if (!el || el.dataset.quickEnterBound === '1') return;
    el.dataset.quickEnterBound = '1';
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const form = document.getElementById('product-form');
      if (form && typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      } else {
        saveProduct({ preventDefault: () => {} });
      }
    });
  });
}

function buildBossDebtSummaryData() {
  const debtors = (db.clients || [])
    .map(c => ({
      client: c,
      barberia: String(c.barberia || 'Sin barbería').trim(),
      barbero: String(c.barbero || '').trim(),
      zona: normalizeZoneName(c.zona || '') || 'SIN ZONA',
      saldo: Math.max(0, getClientBalance(c))
    }))
    .filter(item => item.saldo > 0)
    .sort((a, b) => b.saldo - a.saldo);

  const totalDebt = debtors.reduce((sum, d) => sum + d.saldo, 0);

  const zonesMap = new Map();
  debtors.forEach(d => {
    const prev = zonesMap.get(d.zona) || { zona: d.zona, total: 0, count: 0 };
    prev.total += d.saldo;
    prev.count += 1;
    zonesMap.set(d.zona, prev);
  });

  const zones = Array.from(zonesMap.values()).sort((a, b) => b.total - a.total);
  const dateLabel = formatDateDMY(todayISO());
  const topLines = debtors.slice(0, 15).map((d, i) =>
    `${i + 1}. ${d.barberia}${d.barbero ? ` (${d.barbero})` : ''} [${d.zona}] -> ${fmtMoney(d.saldo)}`
  );
  const extraCount = Math.max(0, debtors.length - 15);
  const zoneLines = zones.map(z =>
    `• ${z.zona} (${z.count}): ${fmtMoney(z.total)}`
  );

  const whatsappText = [
    `📊 *RESUMEN DE COBRANZAS RAPIBARBE* (${dateLabel})`,
    `💰 *Total por cobrar:* ${fmtMoney(totalDebt)}`,
    `👥 *Deudores activos:* ${debtors.length}`,
    '',
    '📍 *DEUDA POR ZONA (Mayor a Menor):*',
    ...(zoneLines.length ? zoneLines : ['• Sin deudas pendientes']),
    '',
    '🏆 *RANKING DE DEUDORES (Mayor a Menor):*',
    ...(topLines.length ? topLines : ['• Todo cobrado al día']),
    ...(extraCount > 0 ? [`... y ${extraCount} deudor(es) más.`] : [])
  ].join('\n');

  return { debtors, zones, totalDebt, dateLabel, whatsappText };
}

function openBossSummaryModal() {
  ensureDbArrays();
  const data = buildBossDebtSummaryData();
  const subtitleEl = document.getElementById('boss-summary-subtitle');
  const kpisEl = document.getElementById('boss-summary-kpis');
  const zonesEl = document.getElementById('boss-summary-zones');
  const rankingEl = document.getElementById('boss-summary-ranking');
  const modal = document.getElementById('boss-summary-modal');

  if (subtitleEl) {
    subtitleEl.textContent = `Corte al ${data.dateLabel} · ${data.debtors.length} ${data.debtors.length === 1 ? 'deudor activo' : 'deudores activos'}`;
  }
  if (kpisEl) {
    const topZone = data.zones[0];
    kpisEl.innerHTML = `
      <div class="boss-summary-kpi">
        <span>Total por Cobrar</span>
        <strong class="text-amber">${fmtMoney(data.totalDebt)}</strong>
      </div>
      <div class="boss-summary-kpi">
        <span>Deudores Activos</span>
        <strong>${data.debtors.length}</strong>
      </div>
      <div class="boss-summary-kpi">
        <span>Zona Principal</span>
        <strong>${topZone ? `${escapeAttr(topZone.zona)} (${fmtMoney(topZone.total)})` : 'Sin deuda'}</strong>
      </div>
    `;
  }
  if (zonesEl) {
    zonesEl.innerHTML = data.zones.length
      ? data.zones.map(z => {
          const pct = data.totalDebt > 0 ? Math.max(4, Math.round((z.total / data.totalDebt) * 100)) : 0;
          return `
            <div class="boss-summary-row boss-summary-zone-row">
              <div class="boss-summary-row-top">
                <span><strong>${escapeAttr(z.zona)}</strong> <span class="muted">(${z.count})</span></span>
                <strong class="text-amber">${fmtMoney(z.total)}</strong>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')
      : '<div class="muted" style="padding:12px;">No hay deuda pendiente en ninguna zona.</div>';
  }
  if (rankingEl) {
    rankingEl.innerHTML = data.debtors.length
      ? data.debtors.map((d, idx) => `
          <div class="boss-summary-row">
            <div class="boss-summary-row-top">
              <div style="min-width:0;">
                <span class="boss-rank-num">#${idx + 1}</span>
                <strong>${escapeAttr(d.barberia)}</strong>${d.barbero ? ` <span class="muted">· ${escapeAttr(d.barbero)}</span>` : ''}
                <div class="muted" style="font-size:11.5px;">📍 ${escapeAttr(d.zona)}</div>
              </div>
              <strong class="text-amber" style="white-space:nowrap;">${fmtMoney(d.saldo)}</strong>
            </div>
          </div>
        `).join('')
      : '<div class="muted" style="padding:12px;">¡Excelente! Ningún cliente debe dinero hoy.</div>';
  }

  if (modal) modal.style.display = 'flex';
}

function copyBossSummaryWhatsApp() {
  const { whatsappText } = buildBossDebtSummaryData();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(whatsappText)
      .then(() => showToast('📋 Reporte para Jefe copiado para WhatsApp'))
      .catch(() => fallbackCopyText(whatsappText, 'Reporte para Jefe'));
  } else {
    fallbackCopyText(whatsappText, 'Reporte para Jefe');
  }
}

function isIosDeviceForPwa() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isAppRunningStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
  );
}

function updatePwaInstallButtonVisibility() {
  const btn = document.getElementById('pwa-install-btn');
  if (!btn) return;
  if (isAppRunningStandalone()) {
    btn.style.display = 'none';
    return;
  }
  const canInstallAndroidDesktop = Boolean(deferredPwaInstallPrompt);
  const canShowIosGuide = isIosDeviceForPwa();
  btn.style.display = (canInstallAndroidDesktop || canShowIosGuide) ? 'inline-flex' : 'none';
}

function setupPwaInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPwaInstallPrompt = e;
    updatePwaInstallButtonVisibility();
  });
  window.addEventListener('appinstalled', () => {
    deferredPwaInstallPrompt = null;
    updatePwaInstallButtonVisibility();
    showToast('✅ Rapibarbe instalada en tu dispositivo');
  });
  updatePwaInstallButtonVisibility();
}

async function triggerPwaInstall() {
  if (isAppRunningStandalone()) {
    showToast('La app ya está instalada en tu pantalla de inicio');
    return;
  }
  if (deferredPwaInstallPrompt) {
    deferredPwaInstallPrompt.prompt();
    try {
      const choice = await deferredPwaInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        deferredPwaInstallPrompt = null;
      }
    } catch (e) {}
    updatePwaInstallButtonVisibility();
    return;
  }
  if (isIosDeviceForPwa()) {
    const iosModal = document.getElementById('pwa-ios-install-modal');
    if (iosModal) iosModal.style.display = 'flex';
  }
}

function registerPwaServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloadedOnUpdate = false;
  if (hadController) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadedOnUpdate) return;
      reloadedOnUpdate = true;
      window.location.reload();
    });
  }
  navigator.serviceWorker.register('./sw.js', { scope: './' })
    .then((reg) => {
      try { reg.update(); } catch (e) {}
    })
    .catch((err) => {
      console.warn('No se pudo registrar el Service Worker PWA:', err);
    });
}

function updateOfflineBanner() {
  const banner = document.getElementById('offline-banner');
  const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const isOffline = browserOffline || !isRealOnlineState;
  if (banner) {
    banner.style.display = isOffline ? 'flex' : 'none';
  }
}

/* =====================================================
   PARTE 2: ALARMAS OFFLINE EN CALENDARIO (.ICS / GCAL)
   ===================================================== */
function padTwoDigits(n) {
  return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');
}

function formatLocalIcsDateTime(d) {
  return (
    d.getFullYear() +
    padTwoDigits(d.getMonth() + 1) +
    padTwoDigits(d.getDate()) +
    'T' +
    padTwoDigits(d.getHours()) +
    padTwoDigits(d.getMinutes()) +
    padTwoDigits(d.getSeconds())
  );
}

function formatUtcIcsDateTime(d) {
  return (
    d.getUTCFullYear() +
    padTwoDigits(d.getUTCMonth() + 1) +
    padTwoDigits(d.getUTCDate()) +
    'T' +
    padTwoDigits(d.getUTCHours()) +
    padTwoDigits(d.getUTCMinutes()) +
    padTwoDigits(d.getUTCSeconds()) +
    'Z'
  );
}

function escapeIcsText(raw) {
  return String(raw || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function buildTaskCalendarWindow(task) {
  const startDate = String(task?.fechaInicio || task?.fechaFin || task?.fecha || todayISO()).trim() || todayISO();
  const endDate = String(task?.fechaFin || task?.fecha || startDate).trim() || startDate;
  const startTime = String(task?.horaInicio || task?.horaFin || '09:00').trim();
  const endTime = String(task?.horaFin || '').trim();

  let startObj = new Date(`${startDate}T${startTime}:00`);
  if (Number.isNaN(startObj.getTime())) startObj = new Date();

  let endObj;
  if (endTime) {
    endObj = new Date(`${endDate}T${endTime}:00`);
    if (Number.isNaN(endObj.getTime()) || endObj.getTime() <= startObj.getTime()) {
      endObj = new Date(startObj.getTime() + 60 * 60 * 1000);
    }
  } else if (endDate > startDate) {
    endObj = new Date(`${endDate}T18:00:00`);
    if (Number.isNaN(endObj.getTime()) || endObj.getTime() <= startObj.getTime()) {
      endObj = new Date(startObj.getTime() + 60 * 60 * 1000);
    }
  } else {
    endObj = new Date(startObj.getTime() + 60 * 60 * 1000);
  }

  return { startObj, endObj, startDate, endDate, startTime, endTime };
}

function buildTaskIcsContent(task) {
  if (!task) return '';
  const { startObj, endObj } = buildTaskCalendarWindow(task);
  const reminderMin = Math.max(0, Math.min(43200, Math.round(Number(task.recordatorioMinutos) || 0)));
  const uid = `${String(task.id || 'TSK').replace(/[^a-zA-Z0-9_-]/g, '')}@rapibarbe.app`;
  const summary = escapeIcsText(`Rapibarbe: ${task.titulo || 'Tarea pendiente'}`);
  const descParts = [];
  if (task.desc) descParts.push(task.desc);
  if (Array.isArray(task.tags) && task.tags.length) descParts.push(`Etiquetas: ${task.tags.join(', ')}`);
  const description = escapeIcsText(descParts.join('\n') || 'Recordatorio generado desde Gestor de Rapibarbe');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rapibarbe//Gestor PWA//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatUtcIcsDateTime(new Date())}`,
    `DTSTART:${formatLocalIcsDateTime(startObj)}`,
    `DTEND:${formatLocalIcsDateTime(endObj)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`
  ];

  if (reminderMin > 0) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${summary}`,
      `TRIGGER:-PT${reminderMin}M`,
      'END:VALARM'
    );
  }

  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

function buildTaskGoogleCalendarUrl(task) {
  if (!task) return 'https://calendar.google.com/calendar/render?action=TEMPLATE';
  const { startObj, endObj } = buildTaskCalendarWindow(task);
  const datesParam = `${formatLocalIcsDateTime(startObj)}/${formatLocalIcsDateTime(endObj)}`;
  const title = `Rapibarbe: ${task.titulo || 'Tarea'}`;
  const detailsParts = [];
  if (task.desc) detailsParts.push(task.desc);
  const reminderLabel = formatReminderMinutesLabel(task.recordatorioMinutos);
  if (reminderLabel) detailsParts.push(`Recordatorio sugerido: ${reminderLabel}`);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: datesParam,
    details: detailsParts.join('\n')
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function openTaskAlarmModal(taskId) {
  const t = (db.tasks || []).find(x => x.id === taskId);
  if (!t) return;
  activeAlarmTaskId = t.id;

  const nameEl = document.getElementById('task-alarm-task-name');
  const schedEl = document.getElementById('task-alarm-schedule-text');
  const gcalLink = document.getElementById('task-alarm-gcal-link');
  const modal = document.getElementById('task-alarm-modal');

  if (nameEl) nameEl.textContent = t.titulo || 'Tarea sin título';
  if (schedEl) {
    const startDate = t.fechaInicio || t.fechaFin || t.fecha || todayISO();
    const endDate = t.fechaFin || t.fecha || startDate;
    const remTxt = formatReminderMinutesLabel(t.recordatorioMinutos) || 'Al comenzar la tarea';
    schedEl.innerHTML = [
      `🚀 Inicio: <strong>${escapeAttr(formatDateDMY(startDate))} ${escapeAttr(t.horaInicio || t.horaFin || '09:00')}</strong>`,
      `📅 Límite: <strong>${escapeAttr(formatDateDMY(endDate))}${t.horaFin ? ' ' + escapeAttr(t.horaFin) : ''}</strong>`,
      `🔔 Aviso previo: <strong>${escapeAttr(remTxt)}</strong>`
    ].join('<br />');
  }
  if (gcalLink) {
    gcalLink.setAttribute('href', buildTaskGoogleCalendarUrl(t));
  }
  if (modal) modal.style.display = 'flex';
}

function downloadActiveTaskIcs() {
  const t = (db.tasks || []).find(x => x.id === activeAlarmTaskId);
  if (!t) return;
  const icsText = buildTaskIcsContent(t);
  if (!icsText) return;
  const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const cleanTitle = stripAccents(t.titulo || 'tarea').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'alarma';
  a.href = url;
  a.download = `rapibarbe-${cleanTitle}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch (e) {}
  }, 2000);
  closeModal('task-alarm-modal');
  showToast('📅 Archivo de alarma (.ics) descargado · Abrilo para guardarlo en tu calendario');
}

/* =====================================================
   PARTE 3: CENTRO DE ALERTAS, NOTIFICACIONES NATIVAS Y SONIDOS OFFLINE
   ===================================================== */
function loadSeenAlertsRegistry() {
  try {
    const raw = localStorage.getItem(SEEN_ALERTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        seenAlertsRegistry = parsed;
        return;
      }
    }
  } catch (e) {}
  seenAlertsRegistry = {};
}

function saveSeenAlertsRegistry() {
  const cutoff = Date.now() - (45 * 24 * 60 * 60 * 1000);
  const pruned = {};
  Object.entries(seenAlertsRegistry || {}).forEach(([k, val]) => {
    if (!val || typeof val !== 'object') return;
    const latest = Math.max(Number(val.notifiedAt) || 0, Number(val.readAt) || 0);
    if (latest >= cutoff) pruned[k] = val;
  });
  seenAlertsRegistry = pruned;
  try {
    localStorage.setItem(SEEN_ALERTS_KEY, JSON.stringify(pruned));
  } catch (e) {}
}

function loadAlertsConfig() {
  try {
    const rawA = localStorage.getItem(ALERTS_CONFIG_KEY);
    if (rawA) {
      const parsedA = JSON.parse(rawA);
      if (parsedA && typeof parsedA === 'object') {
        alertsConfig = {
          lowStockThreshold: Math.max(0, Math.min(500, Math.round(Number(parsedA.lowStockThreshold ?? 3) || 0))),
          soundType: ['chime', 'bell', 'pulse', 'custom', 'mute'].includes(parsedA.soundType) ? parsedA.soundType : 'chime',
          customSoundName: String(parsedA.customSoundName || ''),
          browserNotify: Boolean(parsedA.browserNotify)
        };
      }
    }
  } catch (e) {}

  loadSeenAlertsRegistry();
  syncAlertsInputsUi();
}

function syncAlertsInputsUi() {
  const thEl = document.getElementById('alert-stock-threshold');
  if (thEl) thEl.value = String(alertsConfig.lowStockThreshold ?? 3);

  const soundEl = document.getElementById('alert-sound-select');
  if (soundEl) soundEl.value = alertsConfig.soundType || 'chime';

  const audioNameEl = document.getElementById('alert-custom-audio-name');
  const clearAudioBtn = document.getElementById('alert-custom-audio-clear');
  if (audioNameEl) {
    audioNameEl.textContent = alertsConfig.customSoundName
      ? `Audio cargado: ${alertsConfig.customSoundName}`
      : 'Sin audio personalizado cargado';
  }
  if (clearAudioBtn) {
    clearAudioBtn.style.display = alertsConfig.customSoundName ? 'inline-flex' : 'none';
  }

  updateBrowserNotifyStatusLabel();
}

function updateBrowserNotifyStatusLabel() {
  const el = document.getElementById('alert-browser-notify-status');
  if (!el) return;
  if (typeof Notification === 'undefined') {
    el.textContent = 'Estado: No compatible en este navegador';
    return;
  }
  if (Notification.permission === 'granted') {
    el.textContent = 'Estado: ✅ Permitido (activas en celular y PC)';
  } else if (Notification.permission === 'denied') {
    el.textContent = 'Estado: 🚫 Bloqueado (habilitalas desde el candado de la barra)';
  } else {
    el.textContent = 'Estado: ⏳ Pendiente (tocá "Activar notificaciones")';
  }
}

async function showNativeSystemNotification(title, opts = {}) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false;
  }
  const notifTitle = String(title || 'Gestor Rapibarbe');
  const notifOptions = {
    body: String(opts.body || ''),
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: String(opts.tag || 'rapibarbe-alert'),
    renotify: true,
    vibrate: [200, 100, 200],
    silent: false,
    data: {
      url: './',
      tab: String(opts.tab || 'dashboard'),
      alertKey: String(opts.tag || '')
    }
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise(resolve => setTimeout(() => resolve(null), 1500))
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(notifTitle, notifOptions);
        return true;
      }
    } catch (e) {}
  }

  try {
    new Notification(notifTitle, notifOptions);
    return true;
  } catch (e) {
    try {
      new Notification(notifTitle, {
        body: notifOptions.body,
        icon: './icon-192.png',
        tag: notifOptions.tag,
        silent: false
      });
      return true;
    } catch (e2) {
      return false;
    }
  }
}

async function requestBrowserNotificationPermission() {
  if (typeof Notification === 'undefined') {
    showToast('Este navegador no admite notificaciones del sistema');
    return;
  }
  try {
    const perm = await Notification.requestPermission();
    alertsConfig.browserNotify = perm === 'granted';
    localStorage.setItem(ALERTS_CONFIG_KEY, JSON.stringify(alertsConfig));
    updateBrowserNotifyStatusLabel();
    if (perm === 'granted') {
      showToast('🔔 Notificaciones activadas en este dispositivo');
      await showNativeSystemNotification('Gestor Rapibarbe', {
        body: 'Las alertas de stock, pedidos, deudas y tareas ya están activas.',
        tag: 'rapibarbe-perm-activated',
        tab: 'nube'
      });
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        playConfiguredAlertSound(false);
      }
    } else if (perm === 'denied') {
      showToast('🚫 Permiso bloqueado. Podés habilitarlo desde el ícono de candado junto a la dirección.');
    } else {
      showToast('⏳ Permiso pendiente de activar');
    }
  } catch (e) {
    updateBrowserNotifyStatusLabel();
  }
}

async function sendTestSystemNotification() {
  if (typeof Notification === 'undefined') {
    showToast('Este navegador no admite notificaciones del sistema');
    return;
  }
  if (Notification.permission === 'default') {
    await requestBrowserNotificationPermission();
    return;
  }
  if (Notification.permission !== 'granted') {
    updateBrowserNotifyStatusLabel();
    showToast('🚫 Las notificaciones están bloqueadas. Habilitalas desde el candado del navegador.');
    return;
  }

  const sent = await showNativeSystemNotification('🔔 Prueba real · Gestor Rapibarbe', {
    body: 'Así aparecen tus avisos en la barra superior del celular o abajo a la derecha en la PC.',
    tag: `rapibarbe-test-${Date.now()}`,
    tab: 'nube'
  });

  if (typeof document === 'undefined' || document.visibilityState === 'visible') {
    playConfiguredAlertSound(false);
  }

  if (sent) {
    showToast('📲 Notificación nativa enviada · Revisá tu barra o esquina de pantalla');
  } else {
    showToast('⚠️ El sistema bloqueó la notificación de prueba');
  }
}

async function hydrateCustomAlertAudioFromIdb() {
  try {
    const rec = await idbGet(APP_STATE_STORE, CUSTOM_ALERT_AUDIO_KEY);
    if (rec && rec.dataUrl) {
      customAlertAudioDataUrl = String(rec.dataUrl);
      customAlertAudioMime = String(rec.mime || '');
      if (rec.name && !alertsConfig.customSoundName) {
        alertsConfig.customSoundName = String(rec.name);
      }
      syncAlertsInputsUi();
    }
  } catch (e) {}
}

function handleCustomAlertAudioUpload(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  if (file.size > 3 * 1024 * 1024) {
    showToast('⚠️ El audio debe pesar menos de 3 MB');
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = String(reader.result || '');
    if (!dataUrl.startsWith('data:audio')) {
      showToast('⚠️ Seleccioná un archivo de audio válido (.mp3, .wav, .ogg)');
      return;
    }
    customAlertAudioDataUrl = dataUrl;
    customAlertAudioMime = file.type || 'audio/mpeg';
    alertsConfig.customSoundName = file.name || 'audio-alerta';
    alertsConfig.soundType = 'custom';
    try {
      await idbPut(APP_STATE_STORE, {
        key: CUSTOM_ALERT_AUDIO_KEY,
        dataUrl: customAlertAudioDataUrl,
        mime: customAlertAudioMime,
        name: alertsConfig.customSoundName,
        updatedAt: Date.now()
      });
      localStorage.setItem(ALERTS_CONFIG_KEY, JSON.stringify(alertsConfig));
    } catch (e) {}
    syncAlertsInputsUi();
    showToast(`🎵 Audio "${alertsConfig.customSoundName}" guardado offline`);
    playConfiguredAlertSound(true);
  };
  reader.readAsDataURL(file);
  event.target.value = '';
}

async function clearCustomAlertAudio() {
  customAlertAudioDataUrl = '';
  customAlertAudioMime = '';
  alertsConfig.customSoundName = '';
  if (alertsConfig.soundType === 'custom') alertsConfig.soundType = 'chime';
  try {
    await idbDelete(APP_STATE_STORE, CUSTOM_ALERT_AUDIO_KEY);
    localStorage.setItem(ALERTS_CONFIG_KEY, JSON.stringify(alertsConfig));
  } catch (e) {}
  syncAlertsInputsUi();
  showToast('Audio personalizado eliminado');
}

function onAlertSoundSelectChange() {
  const sel = document.getElementById('alert-sound-select');
  if (!sel) return;
  alertsConfig.soundType = sel.value || 'chime';
  try {
    localStorage.setItem(ALERTS_CONFIG_KEY, JSON.stringify(alertsConfig));
  } catch (e) {}
}

function playSynthesizedTone(kind = 'chime') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const scheduleNote = (freq, startOffset, duration, type = 'sine', peakGain = 0.14) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (kind === 'bell') {
      scheduleNote(880, 0, 0.35, 'triangle', 0.16);
      scheduleNote(1318.5, 0.03, 0.42, 'sine', 0.12);
    } else if (kind === 'pulse') {
      scheduleNote(784, 0, 0.15, 'square', 0.08);
      scheduleNote(784, 0.2, 0.18, 'square', 0.09);
      scheduleNote(987.77, 0.42, 0.24, 'triangle', 0.12);
    } else {
      scheduleNote(1046.5, 0, 0.22, 'sine', 0.13);
      scheduleNote(1318.51, 0.12, 0.32, 'sine', 0.14);
    }

    setTimeout(() => {
      try { ctx.close(); } catch (e) {}
    }, 1100);
    return true;
  } catch (e) {
    return false;
  }
}

async function playConfiguredAlertSound(isManualTest = false) {
  const mode = document.getElementById('alert-sound-select')?.value || alertsConfig.soundType || 'chime';
  if (mode === 'mute') {
    if (isManualTest) showToast('🔕 Tenés el sonido en Silencio');
    return false;
  }
  if (mode === 'custom') {
    if (!customAlertAudioDataUrl) {
      await hydrateCustomAlertAudioFromIdb();
    }
    if (customAlertAudioDataUrl) {
      try {
        const audio = new Audio(customAlertAudioDataUrl);
        audio.volume = 0.85;
        await audio.play();
        return true;
      } catch (e) {
        return playSynthesizedTone('chime');
      }
    }
  }
  return playSynthesizedTone(mode);
}

function saveAlertsConfig(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  const thresholdRaw = Number(document.getElementById('alert-stock-threshold')?.value ?? 3);
  alertsConfig.lowStockThreshold = Number.isFinite(thresholdRaw) ? Math.max(0, Math.min(500, Math.round(thresholdRaw))) : 3;
  alertsConfig.soundType = document.getElementById('alert-sound-select')?.value || 'chime';

  try {
    localStorage.setItem(ALERTS_CONFIG_KEY, JSON.stringify(alertsConfig));
  } catch (err) {}

  evaluateAlertCenter({ allowSound: false, allowBrowserNotify: false });
  showToast('💾 Configuración de alertas y sonido guardada');
}

function collectCurrentAlerts() {
  const alerts = [];
  const threshold = Math.max(0, Math.round(Number(alertsConfig.lowStockThreshold ?? 3) || 0));
  const nowMs = Date.now();
  const today = todayISO();
  const sevenDaysAgoDate = new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  // 1. Stock bajo / agotado
  (db.inv || []).forEach(p => {
    if (!p || isInvCombo(p)) return;
    const stock = Number(p.stock) || 0;
    if (stock <= threshold) {
      const code = String(p.codigo || p.id || '').trim().toUpperCase();
      alerts.push({
        key: `STOCK:${code}:${stock <= 0 ? 'ZERO' : 'LOW'}`,
        category: 'STOCK',
        severity: stock <= 0 ? 'critical' : 'warning',
        title: stock <= 0 ? `🔴 Sin stock: ${p.producto}` : `📦 Stock bajo (${stock} u.): ${p.producto}`,
        subtitle: `Código ${code} · Stock actual: ${stock} (umbral ≤ ${threshold})`,
        tab: 'inventario',
        ts: Number(p.updatedAt) || nowMs
      });
    }
  });

  // 2. Pedidos pendientes / preparados
  (db.orders || []).forEach(o => {
    const estado = String(o?.estado || 'PENDIENTE').toUpperCase();
    if (estado !== 'ENTREGADO') {
      const itemsPreview = Array.isArray(o.items) && o.items.length
        ? o.items.slice(0, 2).map(it => `${it.qty}x ${it.producto}`).join(', ')
        : (o.detalleManual || 'Pedido pendiente');
      alerts.push({
        key: `ORDER:${o.id}:${estado}`,
        category: 'PEDIDO',
        severity: estado === 'PENDIENTE' ? 'warning' : 'info',
        title: `📋 Pedido ${estado}: ${String(o.cliente || 'Cliente').replace('|', ' · ')}`,
        subtitle: `${itemsPreview} · ${fmtMoney(o.totalEstimado || 0)}`,
        tab: 'pedidos',
        ts: Number(o.createdAt) || nowMs
      });
    }
  });

  // 3. Deudas vencidas o cerca/sobre el límite de categoría
  (db.clients || []).forEach(c => {
    const saldo = getClientBalance(c);
    if (saldo <= 0) return;
    const tier = getClientTierMeta(c);
    const ratio = tier.limit > 0 ? saldo / tier.limit : 0;
    const b1 = (c.barberia || '').trim().toUpperCase();
    const b2 = (c.barbero || '').trim().toUpperCase();
    const clientMovs = movsByClientKey.size > 0
      ? (movsByClientKey.get(`${b1}||${b2}`) || []).map(x => x.m)
      : (db.movs || []).filter(m =>
          (m.barberia || '').trim().toUpperCase() === b1 && (m.barbero || '').trim().toUpperCase() === b2
        );
    const latestDate = clientMovs.reduce((max, m) => (m.fecha > max ? m.fecha : max), '');
    const isStale = !latestDate || latestDate < sevenDaysAgoDate;

    if (ratio >= 0.85 || isStale) {
      const overCap = ratio >= 1;
      alerts.push({
        key: `DEBT:${c.id}:${overCap ? 'OVERCAP' : (ratio >= 0.85 ? 'NEARCAP' : 'STALE')}`,
        category: 'DEUDA',
        severity: overCap ? 'critical' : 'warning',
        title: `${overCap ? '🚨 Límite superado' : '💸 Cobranza pendiente'}: ${c.barberia}${c.barbero ? ' · ' + c.barbero : ''}`,
        subtitle: `Saldo: ${fmtMoney(saldo)} · Nivel ${tier.label} (tope ${fmtMoney(tier.limit)})${isStale ? ' · +7 días sin abono' : ''}`,
        tab: 'clientes',
        ts: Number(c.updatedAt) || nowMs
      });
    }
  });

  // 4. Tareas vencidas o dentro de su ventana de recordatorio
  (db.tasks || []).forEach(t => {
    if (!t || t.done) return;
    const endDate = t.fechaFin || t.fecha || '';
    const dueMs = getTaskDueDateTimeMs(t);
    const isOverdue = (dueMs !== null && t.horaFin)
      ? (dueMs < nowMs)
      : Boolean(endDate && endDate < today);
    const triggerMs = getTaskTriggerDateTimeMs(t);
    const remMin = Math.max(0, Number(t.recordatorioMinutos) || 0);
    const inReminderWindow = triggerMs !== null && remMin > 0 && nowMs >= (triggerMs - remMin * 60000);
    const isDueToday = endDate === today || t.fechaInicio === today;

    if (isOverdue || inReminderWindow || isDueToday) {
      alerts.push({
        key: `TASK:${t.id}:${isOverdue ? 'OVER' : (inReminderWindow ? 'REM' : 'TODAY')}`,
        category: 'TAREA',
        severity: isOverdue ? 'critical' : 'warning',
        title: `${isOverdue ? '⚠️ Tarea vencida' : '⏰ Recordatorio de tarea'}: ${t.titulo}`,
        subtitle: `${endDate ? 'Límite ' + formatDateDMY(endDate) + (t.horaFin ? ' ' + t.horaFin : '') : 'Pendiente'}${remMin ? ' · ' + formatReminderMinutesLabel(remMin) : ''}`,
        tab: 'agenda',
        taskId: t.id,
        ts: Number(t.updatedAt) || Number(t.createdAt) || nowMs
      });
    }
  });

  const sevRank = { critical: 0, warning: 1, info: 2 };
  alerts.sort((a, b) => {
    const sDiff = (sevRank[a.severity] ?? 2) - (sevRank[b.severity] ?? 2);
    if (sDiff !== 0) return sDiff;
    return (b.ts || 0) - (a.ts || 0);
  });

  return alerts;
}

function updateAlertsTopbarBadge(precomputedAlerts = null) {
  const alerts = precomputedAlerts || collectCurrentAlerts();
  const unreadCount = alerts.filter(a => !(seenAlertsRegistry[a.key] && seenAlertsRegistry[a.key].readAt)).length;
  const badgeEl = document.getElementById('alerts-topbar-count');
  const btnEl = document.getElementById('alerts-topbar-btn');
  if (badgeEl) {
    if (unreadCount > 0) {
      badgeEl.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      badgeEl.style.display = 'inline-flex';
    } else {
      badgeEl.style.display = 'none';
    }
  }
  if (btnEl) {
    btnEl.classList.toggle('has-unread', unreadCount > 0);
  }
  return { alerts, unreadCount };
}

function evaluateAlertCenter(opts = {}) {
  const { alerts, unreadCount } = updateAlertsTopbarBadge();
  const nowMs = Date.now();
  const repeatCooldownMs = 6 * 60 * 60 * 1000;
  let registryChanged = false;
  const newlyTriggered = [];

  alerts.forEach(a => {
    const entry = seenAlertsRegistry[a.key] || {};
    const lastNotifiedAt = Number(entry.notifiedAt) || 0;
    if (!lastNotifiedAt || (nowMs - lastNotifiedAt) > repeatCooldownMs) {
      seenAlertsRegistry[a.key] = {
        readAt: Number(entry.readAt) || 0,
        notifiedAt: nowMs
      };
      registryChanged = true;
      newlyTriggered.push(a);
    }
  });

  if (registryChanged) {
    saveSeenAlertsRegistry();
  }

  if (!opts.seedOnly && newlyTriggered.length > 0) {
    const isForeground = typeof document === 'undefined' || document.visibilityState === 'visible';
    if (opts.allowSound && isForeground) {
      playConfiguredAlertSound(false);
    }
    if (opts.allowBrowserNotify && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      newlyTriggered.slice(0, 3).forEach(alertItem => {
        void showNativeSystemNotification(alertItem.title, {
          body: alertItem.subtitle,
          tag: alertItem.key,
          tab: alertItem.tab || 'dashboard'
        });
      });
    }
  }

  const alertsModal = document.getElementById('alerts-center-modal');
  if (alertsModal && alertsModal.style.display === 'flex') {
    renderAlertsCenterModal(alerts);
  }
  return { total: alerts.length, unreadCount };
}

function setAlertsModalFilter(filterKey, btn) {
  activeAlertsModalFilter = filterKey || 'TODAS';
  document.querySelectorAll('#alerts-center-filters .chip').forEach(c => c.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderAlertsCenterModal();
}

function openAlertsCenterModal() {
  const modal = document.getElementById('alerts-center-modal');
  if (!modal) return;
  renderAlertsCenterModal();
  modal.style.display = 'flex';
}

function markSingleAlertSeenAndGo(alertKey, targetTab) {
  if (alertKey) {
    const prev = seenAlertsRegistry[alertKey] || {};
    seenAlertsRegistry[alertKey] = {
      notifiedAt: Number(prev.notifiedAt) || Date.now(),
      readAt: Date.now()
    };
    saveSeenAlertsRegistry();
    updateAlertsTopbarBadge();
  }
  closeModal('alerts-center-modal');
  if (targetTab) switchTab(targetTab);
}

function markAllAlertsAsSeen() {
  const alerts = collectCurrentAlerts();
  const nowMs = Date.now();
  alerts.forEach(a => {
    const prev = seenAlertsRegistry[a.key] || {};
    seenAlertsRegistry[a.key] = {
      notifiedAt: Number(prev.notifiedAt) || nowMs,
      readAt: nowMs
    };
  });
  saveSeenAlertsRegistry();
  updateAlertsTopbarBadge(alerts);
  renderAlertsCenterModal(alerts);
  showToast('✓ Todas las alertas marcadas como vistas');
}

function renderAlertsCenterModal(precomputedAlerts = null) {
  const listEl = document.getElementById('alerts-center-list');
  const subEl = document.getElementById('alerts-center-subtitle');
  if (!listEl) return;

  const allAlerts = precomputedAlerts || collectCurrentAlerts();
  const unreadCount = allAlerts.filter(a => !(seenAlertsRegistry[a.key] && seenAlertsRegistry[a.key].readAt)).length;
  if (subEl) {
    subEl.textContent = allAlerts.length
      ? `${allAlerts.length} aviso(s) activos · ${unreadCount} sin revisar`
      : 'Todo al día: sin alertas pendientes';
  }

  const filtered = activeAlertsModalFilter === 'TODAS'
    ? allAlerts
    : allAlerts.filter(a => a.category === activeAlertsModalFilter);

  if (!filtered.length) {
    listEl.innerHTML = '<div class="muted" style="padding:20px; text-align:center;">🎉 No hay alertas activas en esta categoría.</div>';
    return;
  }

  listEl.innerHTML = filtered.map(a => {
    const isSeen = Boolean(seenAlertsRegistry[a.key] && seenAlertsRegistry[a.key].readAt);
    const sevClass = a.severity === 'critical' ? 'is-critical' : (a.severity === 'warning' ? 'is-warning' : '');
    const safeKey = escapeAttr(a.key);
    const safeTab = escapeAttr(a.tab || 'dashboard');
    const alarmBtn = a.taskId
      ? `<button type="button" class="task-alarm-btn" onclick="openTaskAlarmModal('${escapeAttr(a.taskId)}')">⏰ Alarma</button>`
      : '';
    return `
      <div class="alert-center-item ${sevClass} ${isSeen ? 'is-seen' : ''}">
        <div class="alert-center-item-main">
          <div class="alert-center-item-title">${escapeAttr(a.title)}</div>
          <div class="alert-center-item-sub">${escapeAttr(a.subtitle)}</div>
        </div>
        <div class="alert-center-item-actions">
          ${alarmBtn}
          <button type="button" class="btn-ghost btn-sm" onclick="markSingleAlertSeenAndGo('${safeKey}', '${safeTab}')">Ir →</button>
        </div>
      </div>
    `;
  }).join('');
}

