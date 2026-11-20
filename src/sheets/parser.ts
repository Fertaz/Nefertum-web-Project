/**
 * NEFERTUM Google Sheets Perfume List Parser & Serializer
 * Pure, dependency-free transformation between Google Sheets 2D cell arrays
 * and the canonical NEFERTUM storefront / Explore catalog schema.
 */

export type CatalogRange = 'atelier' | 'expressions' | 'curated';

export interface SheetAccordItem {
  name: string;
  weight: number;
  color: string;
  textColor: string;
}

export interface SheetCatalogItem {
  id: string;
  sl: number;
  name: string;
  rawName: string;
  brand: string;
  inspiredBy: string;
  range: CatalogRange;
  rangeLabel: string;
  isInspired: boolean;
  inspiredType: 'none' | 'bd_inspired' | 'imported_clone';
  originRegion: string;
  originTier: string;
  gender: string;
  concentration: string;
  family: string;
  sellPrices: Record<string, number>;
  sellPriceBdt: number | null;
  startingPrice: number;
  decantPrices: { '5ml': number; '10ml': number } | null;
  bottleSizeMl: number;
  image: string;
  description: string;
  source: 'google_sheets';
  stats: {
    brand: string;
    perfumeName: string;
    accords: SheetAccordItem[];
    pyramid: {
      top: string;
      heart: string;
      base: string;
    };
    metrics: {
      longevity: { rating: string; score: number };
      sillage: { rating: string; score: number };
      season: string;
      dayNight: string;
      rating: number;
      reviewsCount: number;
    };
  };
}

export interface ParsedSheetResult {
  items: SheetCatalogItem[];
  detectedColumns: Record<string, string>;
  skippedRows: number;
  headers: string[];
}

export interface NewPerfumeRowInput {
  id?: string;
  name: string;
  brand?: string;
  inspiredBy?: string;
  range?: string;
  gender?: string;
  concentration?: string;
  price6ml?: number | string | null;
  price30ml?: number | string | null;
  price50ml?: number | string | null;
  price100ml?: number | string | null;
  bottlePrice?: number | string | null;
  accords?: string;
  topNotes?: string;
  heartNotes?: string;
  baseNotes?: string;
  description?: string;
}

export const SHEET_HEADERS: readonly string[] = [
  'SKU / ID',
  'Perfume Name',
  'Brand / House',
  'Inspired By',
  'Range',
  'Gender',
  'Concentration',
  '6ml (BDT)',
  '30ml (BDT)',
  '50ml (BDT)',
  '100ml (BDT)',
  'Bottle Price (BDT)',
  'Main Accords',
  'Top Notes',
  'Heart Notes',
  'Base Notes',
  'Description'
] as const;

const ACCORD_COLOR_MAP: Record<string, { bg: string; text: string }> = {
  woody: { bg: '#5c4033', text: '#ffffff' },
  oud: { bg: '#4a2511', text: '#ffffff' },
  amber: { bg: '#7a4414', text: '#ffffff' },
  floral: { bg: '#9e2a5b', text: '#ffffff' },
  rose: { bg: '#9e1c4a', text: '#ffffff' },
  citrus: { bg: '#d99a00', text: '#17140f' },
  fresh: { bg: '#1e6b7b', text: '#ffffff' },
  'fresh spicy': { bg: '#2b633c', text: '#ffffff' },
  'warm spicy': { bg: '#a3320b', text: '#ffffff' },
  aromatic: { bg: '#2d5a47', text: '#ffffff' },
  vanilla: { bg: '#8a5a19', text: '#ffffff' },
  sweet: { bg: '#a63446', text: '#ffffff' },
  fruity: { bg: '#b84b14', text: '#ffffff' },
  musky: { bg: '#5a4e69', text: '#ffffff' },
  powdery: { bg: '#6d5c78', text: '#ffffff' },
  leather: { bg: '#3e2723', text: '#ffffff' },
  smoky: { bg: '#3d3935', text: '#ffffff' },
  aquatic: { bg: '#1a5f7a', text: '#ffffff' },
  gourmand: { bg: '#7a3e1b', text: '#ffffff' },
  oriental: { bg: '#6b2737', text: '#ffffff' },
};

const RANGE_LABELS: Record<CatalogRange, string> = {
  atelier: 'Atelier (Custom)',
  expressions: 'Expressions (Inspired)',
  curated: 'Curated (Authentic)',
};

/**
 * Extracts a Google Spreadsheet ID from either a full Google Sheets URL
 * or a raw spreadsheet ID string.
 */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,})/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  // Raw Google Drive file / sheet ID (alphanumeric, hyphens, underscores, 15+ chars)
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Safely quotes a Google Sheets tab title for A1 notation ranges.
 * Single quotes inside tab names are escaped by doubling them.
 */
export function quoteSheetTab(tabName: string): string {
  const clean = String(tabName ?? '').trim();
  if (!clean) return "'Sheet'";
  return `'${clean.replace(/'/g, "''")}'`;
}

/**
 * Parses currency strings like "৳ 1,250", "BDT 900", "550 tk", "1300.00" into a positive integer.
 */
export function parsePriceValue(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
  }
  const str = String(raw).trim();
  if (!str) return null;
  // Strip currency markers, commas, spaces, units
  const cleaned = str
    .replace(/৳|bdt|tk\.?|taka|usd|\$|,/gi, '')
    .trim();
  const match = cleaned.match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

/**
 * Normalizes a range string into one of NEFERTUM's three canonical ranges.
 */
export function normalizeRangeValue(raw: unknown, inspiredBy = ''): CatalogRange {
  const text = String(raw ?? '').toLowerCase().trim();
  if (text.includes('atelier') || text.includes('custom') || text.includes('attar') || text.includes('oil')) {
    return 'atelier';
  }
  if (
    text.includes('expression') ||
    text.includes('inspir') ||
    text.includes('clone') ||
    text.includes('tribute') ||
    text.includes('impression')
  ) {
    return 'expressions';
  }
  if (text.includes('curated') || text.includes('authentic') || text.includes('niche') || text.includes('designer') || text.includes('original')) {
    return 'curated';
  }
  if (String(inspiredBy || '').trim()) {
    return 'expressions';
  }
  return 'curated';
}

function normalizeGender(raw: unknown): string {
  const s = String(raw ?? '').toLowerCase().trim();
  if (!s) return 'Unisex';
  if (s === 'm' || s.startsWith('men') || s.startsWith('male') || s.includes('masculine') || s.includes('pour homme')) {
    return 'Men';
  }
  if (s === 'f' || s === 'w' || s.startsWith('wom') || s.startsWith('fem') || s.includes('pour femme')) {
    return 'Women';
  }
  return 'Unisex';
}

function normalizeHeaderKey(header: string): string {
  return String(header ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

type ColumnRole =
  | 'id'
  | 'name'
  | 'brand'
  | 'inspiredBy'
  | 'range'
  | 'gender'
  | 'concentration'
  | 'price6ml'
  | 'price30ml'
  | 'price50ml'
  | 'price100ml'
  | 'bottlePrice'
  | 'accords'
  | 'topNotes'
  | 'heartNotes'
  | 'baseNotes'
  | 'description'
  | 'image';

const HEADER_MATCHERS: Array<{ role: ColumnRole; patterns: RegExp[] }> = [
  { role: 'id', patterns: [/^(sku|id|code|sl|no|item id|product id|sku id|serial)$/] },
  {
    role: 'name',
    patterns: [
      /^(perfume|perfume name|fragrance|fragrance name|name|title|product|product name|scent|scent name|item|item name)$/,
      /perfume.*name|fragrance.*name/,
    ],
  },
  {
    role: 'brand',
    patterns: [/^(brand|house|brand house|perfume house|maker|designer|label|origin house)$/],
  },
  {
    role: 'inspiredBy',
    patterns: [/inspired/, /tribute/, /clone of/, /impression of/, /dupe/],
  },
  {
    role: 'range',
    patterns: [/^(range|collection|category|tier|line|series|type)$/],
  },
  {
    role: 'gender',
    patterns: [/^(gender|for|target|audience|sex)$/],
  },
  {
    role: 'concentration',
    patterns: [/concentration/, /^(strength|oil|edp edt|formulation|extrait)$/],
  },
  {
    role: 'price6ml',
    patterns: [/\b6\s*ml\b/, /tola/, /roll\s*on/, /attar.*price/],
  },
  {
    role: 'price30ml',
    patterns: [/\b30\s*ml\b/],
  },
  {
    role: 'price50ml',
    patterns: [/\b50\s*ml\b/],
  },
  {
    role: 'price100ml',
    patterns: [/\b100\s*ml\b/],
  },
  {
    role: 'bottlePrice',
    patterns: [/bottle.*price/, /^(price|sell price|retail price|bdt|price bdt|mrp|rate|selling price|starting price|cost)$/],
  },
  {
    role: 'accords',
    patterns: [/accord/, /family/, /scent profile/, /olfactory/],
  },
  {
    role: 'topNotes',
    patterns: [/top\s*note/, /^top$/],
  },
  {
    role: 'heartNotes',
    patterns: [/heart\s*note/, /middle\s*note/, /^heart$/, /^middle$/],
  },
  {
    role: 'baseNotes',
    patterns: [/base\s*note/, /^base$/],
  },
  {
    role: 'description',
    patterns: [/desc/, /summary/, /story/, /impression/, /^notes$/],
  },
  {
    role: 'image',
    patterns: [/image/, /photo/, /img/, /picture/, /thumbnail/],
  },
];

function detectColumns(headerRow: string[]): {
  indexByRole: Partial<Record<ColumnRole, number>>;
  detectedColumns: Record<string, string>;
} {
  const indexByRole: Partial<Record<ColumnRole, number>> = {};
  const detectedColumns: Record<string, string> = {};

  headerRow.forEach((rawHeader, colIdx) => {
    const norm = normalizeHeaderKey(rawHeader);
    if (!norm) return;
    for (const matcher of HEADER_MATCHERS) {
      if (indexByRole[matcher.role] !== undefined) continue;
      if (matcher.patterns.some(rx => rx.test(norm))) {
        indexByRole[matcher.role] = colIdx;
        detectedColumns[matcher.role] = String(rawHeader).trim();
        break;
      }
    }
  });

  // Fallback: if no explicit 'name' column matched, use the first non-ID text column
  if (indexByRole.name === undefined && headerRow.length > 0) {
    const fallbackIdx = indexByRole.id === 0 && headerRow.length > 1 ? 1 : 0;
    indexByRole.name = fallbackIdx;
    detectedColumns.name = String(headerRow[fallbackIdx] || `Column ${fallbackIdx + 1}`).trim();
  }

  return { indexByRole, detectedColumns };
}

function buildAccords(rawAccords: string, familyHint = ''): SheetAccordItem[] {
  const parts = String(rawAccords || '')
    .split(/[,;/|·]+/)
    .map(s => s.trim())
    .filter(Boolean);

  const list = parts.length ? parts : [familyHint || 'Woody', 'Amber'];
  return list.slice(0, 6).map((label, idx) => {
    const key = label.toLowerCase();
    const palette = ACCORD_COLOR_MAP[key] || { bg: '#6b4f35', text: '#ffffff' };
    return {
      name: key,
      weight: Math.max(40, 100 - idx * 14),
      color: palette.bg,
      textColor: palette.text,
    };
  });
}

function inferFamily(accords: SheetAccordItem[]): string {
  const first = (accords[0]?.name || '').toLowerCase();
  if (first.includes('floral') || first.includes('rose') || first.includes('jasmine') || first.includes('lotus')) return 'Floral';
  if (first.includes('citrus') || first.includes('fresh') || first.includes('aquatic') || first.includes('green')) return 'Fresh';
  if (first.includes('amber') || first.includes('resinous')) return 'Amber';
  if (first.includes('vanilla') || first.includes('sweet') || first.includes('gourmand') || first.includes('caramel')) return 'Gourmand';
  if (first.includes('oriental') || first.includes('spicy') || first.includes('incense')) return 'Oriental';
  return 'Woody';
}

function slugId(prefix: string, name: string, idx: number): string {
  const clean = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18);
  return `${prefix}-${clean || 'ITEM'}-${idx + 1}`;
}

/**
 * Converts a 2D Google Sheets value matrix (row 0 = headers) into NEFERTUM catalog items.
 */
export function parseSheetRowsToCatalog(
  rows: string[][],
  options: { sheetTitle?: string } = {}
): ParsedSheetResult {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { items: [], detectedColumns: {}, skippedRows: 0, headers: [] };
  }

  // Find first non-empty row as header row
  let headerRowIdx = rows.findIndex(r => Array.isArray(r) && r.some(cell => String(cell ?? '').trim() !== ''));
  if (headerRowIdx === -1) {
    return { items: [], detectedColumns: {}, skippedRows: 0, headers: [] };
  }

  const headers = rows[headerRowIdx].map(c => String(c ?? '').trim());
  const { indexByRole, detectedColumns } = detectColumns(headers);

  const items: SheetCatalogItem[] = [];
  const usedIds = new Set<string>();
  let skippedRows = 0;

  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    const getCell = (role: ColumnRole): string => {
      const idx = indexByRole[role];
      if (idx === undefined || idx < 0 || idx >= row.length) return '';
      return String(row[idx] ?? '').trim();
    };

    const name = getCell('name');
    if (!name) {
      skippedRows += 1;
      continue;
    }

    const inspiredBy = getCell('inspiredBy');
    const range = normalizeRangeValue(getCell('range'), inspiredBy);
    const brandRaw = getCell('brand');
    const brand =
      brandRaw ||
      (range === 'atelier' ? 'Nefertum Atelier' : range === 'expressions' ? 'Nefertum Expressions' : 'Nefertum Curated');

    const rawId = getCell('id');
    const prefix = range === 'atelier' ? 'SH-NAT' : range === 'expressions' ? 'SH-NEX' : 'SH-NCU';
    let id = rawId ? rawId.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 64) : slugId(prefix, name, items.length);
    if (usedIds.has(id)) {
      id = `${id}-${i}`;
    }
    usedIds.add(id);

    const p6 = parsePriceValue(getCell('price6ml'));
    const p30 = parsePriceValue(getCell('price30ml'));
    const p50 = parsePriceValue(getCell('price50ml'));
    const p100 = parsePriceValue(getCell('price100ml'));
    const pBottle = parsePriceValue(getCell('bottlePrice'));

    const sellPrices: Record<string, number> = {};
    if (p6) sellPrices['6ml'] = p6;
    if (p30) sellPrices['30ml'] = p30;
    if (p50) sellPrices['50ml'] = p50;
    if (p100) sellPrices['100ml'] = p100;

    // Synthesize coherent volume tiers if only a single price was supplied in the spreadsheet
    const basePrice = pBottle || p50 || p100 || p30 || p6 || (range === 'atelier' ? 550 : range === 'expressions' ? 950 : 4500);
    if (Object.keys(sellPrices).length === 0) {
      if (range === 'atelier' || range === 'expressions') {
        sellPrices['6ml'] = Math.max(150, Math.round(basePrice * 0.35));
        sellPrices['30ml'] = Math.max(350, Math.round(basePrice * 0.72));
        sellPrices['50ml'] = basePrice;
        sellPrices['100ml'] = Math.round(basePrice * 1.75);
      } else {
        sellPrices['100ml'] = basePrice;
      }
    }

    const numericPrices = Object.values(sellPrices).filter(v => Number.isFinite(v) && v > 0);
    const startingPrice = Math.min(...(numericPrices.length ? numericPrices : [basePrice]));
    const sellPriceBdt = range === 'curated' ? pBottle || p100 || p50 || basePrice : p50 || basePrice;

    const decantPrices =
      range === 'curated' && sellPriceBdt >= 1500
        ? {
            '5ml': Math.max(250, Math.round((sellPriceBdt / 100) * 6.5)),
            '10ml': Math.max(450, Math.round((sellPriceBdt / 100) * 12)),
          }
        : null;

    const accords = buildAccords(getCell('accords'));
    const family = inferFamily(accords);
    const topNotes = getCell('topNotes') || accords.slice(0, 2).map(a => a.name).join(', ');
    const heartNotes = getCell('heartNotes') || accords.slice(1, 3).map(a => a.name).join(', ') || 'Sacred Florals & Spices';
    const baseNotes = getCell('baseNotes') || accords.slice(-2).map(a => a.name).join(', ') || 'Ambergris, Woods & Musk';

    const gender = normalizeGender(getCell('gender'));
    const concentration =
      getCell('concentration') ||
      (range === 'atelier' ? 'Pure Perfume Oil / Attar' : range === 'expressions' ? 'Extrait de Parfum (30%)' : 'Eau de Parfum');

    const defaultImg =
      range === 'atelier'
        ? '/src/assets/images/nefertum_flacon_oud_1795070134997.jpg'
        : range === 'expressions'
          ? '/src/assets/images/nefertum_flacon_lotus_1795070135671.jpg'
          : '/src/assets/images/nefertum_flacon_niche_1795070135845.jpg';
    const rawImg = getCell('image');
    const image = /^https?:\/\/|^\//i.test(rawImg) ? rawImg : defaultImg;

    const description =
      getCell('description') ||
      (inspiredBy
        ? `${name} — High-concentration expression inspired by ${inspiredBy}, synced from ${options.sheetTitle || 'Google Sheets'}.`
        : `${name} by ${brand} — Synced live from ${options.sheetTitle || 'Google Sheets'}.`);

    const isInspired = range === 'expressions' || Boolean(inspiredBy);
    const inspiredType: 'none' | 'bd_inspired' | 'imported_clone' = isInspired
      ? brand.toLowerCase().includes('nefertum')
        ? 'bd_inspired'
        : 'imported_clone'
      : 'none';

    items.push({
      id,
      sl: items.length + 1,
      name,
      rawName: name,
      brand,
      inspiredBy,
      range,
      rangeLabel: RANGE_LABELS[range],
      isInspired,
      inspiredType,
      originRegion: range === 'curated' ? 'Imported' : 'Bangladesh',
      originTier: range === 'atelier' ? 'Nefertum Atelier' : range === 'expressions' ? 'BD Artisanal Extrait' : 'Authentic Import',
      gender,
      concentration,
      family,
      sellPrices,
      sellPriceBdt,
      startingPrice,
      decantPrices,
      bottleSizeMl: p100 ? 100 : p50 ? 50 : p30 ? 30 : 50,
      image,
      description,
      source: 'google_sheets',
      stats: {
        brand,
        perfumeName: name,
        accords,
        pyramid: {
          top: topNotes,
          heart: heartNotes,
          base: baseNotes,
        },
        metrics: {
          longevity: { rating: 'Very Long Lasting (12h+)', score: 88 },
          sillage: { rating: 'Strong Projection', score: 84 },
          season: 'All Season',
          dayNight: 'Day & Night',
          rating: 4.7,
          reviewsCount: 120,
        },
      },
    });
  }

  return { items, detectedColumns, skippedRows, headers };
}

/**
 * Serializes NEFERTUM catalog items into a clean 2D array ready to write to Google Sheets.
 */
export function serializeCatalogToSheetRows(items: any[]): string[][] {
  const rows: string[][] = [[...SHEET_HEADERS]];
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || !item.name) continue;
    const sp = item.sellPrices || {};
    const accords = Array.isArray(item.stats?.accords)
      ? item.stats.accords.map((a: any) => a?.name).filter(Boolean).join(', ')
      : item.accord || '';
    const pyr = item.stats?.pyramid || item.pyramid || {};
    const bottlePrice = item.sellPriceBdt || sp['100ml'] || sp['50ml'] || item.startingPrice || '';

    rows.push([
      String(item.id || ''),
      String(item.name || ''),
      String(item.brand || 'Nefertum Atelier'),
      String(item.inspiredBy || ''),
      String(item.rangeLabel || item.range || 'curated'),
      String(item.gender || 'Unisex'),
      String(item.concentration || 'Extrait de Parfum'),
      sp['6ml'] ? String(sp['6ml']) : '',
      sp['30ml'] ? String(sp['30ml']) : '',
      sp['50ml'] ? String(sp['50ml']) : '',
      sp['100ml'] ? String(sp['100ml']) : '',
      bottlePrice ? String(bottlePrice) : '',
      String(accords),
      String(pyr.top || ''),
      String(pyr.heart || ''),
      String(pyr.base || ''),
      String(item.description || ''),
    ]);
  }
  return rows;
}

/**
 * Builds a single row matching SHEET_HEADERS for appending a new perfume to Google Sheets.
 */
export function buildSinglePerfumeRow(input: NewPerfumeRowInput): string[] {
  const range = normalizeRangeValue(input.range, input.inspiredBy || '');
  const id =
    String(input.id || '').trim() ||
    slugId(range === 'atelier' ? 'NAT' : range === 'expressions' ? 'NEX' : 'NCU', input.name || 'PERFUME', Math.floor(Date.now() % 10000));

  const fmtPrice = (val: number | string | null | undefined): string => {
    const parsed = parsePriceValue(val);
    return parsed ? String(parsed) : '';
  };

  return [
    id,
    String(input.name || '').trim(),
    String(input.brand || (range === 'atelier' ? 'Nefertum Atelier' : 'Nefertum House')).trim(),
    String(input.inspiredBy || '').trim(),
    RANGE_LABELS[range],
    normalizeGender(input.gender),
    String(input.concentration || (range === 'atelier' ? 'Pure Perfume Oil / Attar' : 'Extrait de Parfum (30%)')).trim(),
    fmtPrice(input.price6ml),
    fmtPrice(input.price30ml),
    fmtPrice(input.price50ml),
    fmtPrice(input.price100ml),
    fmtPrice(input.bottlePrice || input.price50ml || input.price100ml),
    String(input.accords || 'Woody, Amber').trim(),
    String(input.topNotes || '').trim(),
    String(input.heartNotes || '').trim(),
    String(input.baseNotes || '').trim(),
    String(input.description || '').trim(),
  ];
}
