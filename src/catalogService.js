const fs = require('fs');
const path = require('path');
const { deriveStatsFromMetadata } = require('./data/fragranceStats.js');

const DATA_DIR = path.join(__dirname, 'data');

let CACHED_PUBLIC = null;
let CACHED_ALL = [];
let CACHED_BY_ID = new Map();

function parseCSV(text) {
  const lines = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '"') {
      if (inQuotes && next === '"') { cur += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (c === ',' && !inQuotes) {
      row.push(cur.trim());
      cur = '';
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && next === '\n') i++;
      row.push(cur.trim());
      if (row.length > 1 || row[0] !== '') lines.push(row);
      row = [];
      cur = '';
    } else {
      cur += c;
    }
  }
  if (cur || row.length > 0) { row.push(cur.trim()); lines.push(row); }
  return lines;
}

function loadCatalogs() {
  try {
    const publicPath = path.join(DATA_DIR, 'publicCatalog.json');
    if (fs.existsSync(publicPath)) {
      CACHED_PUBLIC = JSON.parse(fs.readFileSync(publicPath, 'utf8'));
    } else {
      // Fallback: parse directly from the master unified CSV
      const csvPath = path.join(__dirname, '..', 'data', 'nerfertum_catalog_2026_unified.csv');
      const rows = parseCSV(fs.readFileSync(csvPath, 'utf8'));
      const header = rows[0];
      const atelier = [];
      const expressions = [];
      const curated = [];

      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const rowObj = {};
        header.forEach((k, idx) => rowObj[k] = r[idx]);

        const range = rowObj.range;
        const item = {
          id: rowObj.catalog_id,
          name: rowObj.product_name,
          brand: rowObj.brand,
          range: rowObj.range,
          rangeLabel: rowObj.range_label,
          gender: rowObj.gender,
          categoryOrigin: rowObj.category_origin,
          concentration: rowObj.concentration,
          size: `${rowObj.size_ml}ML`,
          bottleSizeMl: parseInt(rowObj.size_ml, 10) || 100,
          isTester: rowObj.is_tester === 'true',
          inspiredBy: rowObj.inspired_by || '',
          startingPrice: Number(rowObj.starting_price_bdt) || Number(rowObj.sell_price_bdt) || Number(rowObj.sell_price_6ml) || 0
        };

        if (range === 'curated') {
          item.sellPriceBdt = Number(rowObj.sell_price_bdt) || 0;
          if (rowObj.regular_sell_price_bdt) item.regularPriceBdt = Number(rowObj.regular_sell_price_bdt);
          if (rowObj.decant_5ml_bdt) {
            item.decantPrices = { '5ml': Number(rowObj.decant_5ml_bdt), '10ml': Number(rowObj.decant_10ml_bdt) };
          }
          curated.push(item);
        } else if (range === 'expressions') {
          item.sellPrices = {
            '6ml': Number(rowObj.sell_price_6ml) || 0,
            '30ml': Number(rowObj.sell_price_30ml) || 0,
            '50ml': Number(rowObj.sell_price_50ml) || 0,
            '100ml': Number(rowObj.sell_price_100ml) || 0
          };
          if (rowObj.wholesale_price_bdt) item.wholesalePriceBdt = Number(rowObj.wholesale_price_bdt);
          expressions.push(item);
        } else if (range === 'atelier') {
          item.sellPrices = {
            '6ml': Number(rowObj.sell_price_6ml) || 0,
            '30ml': Number(rowObj.sell_price_30ml) || 0,
            '50ml': Number(rowObj.sell_price_50ml) || 0,
            '100ml': Number(rowObj.sell_price_100ml) || 0
          };
          if (rowObj.wholesale_price_bdt) item.wholesalePriceBdt = Number(rowObj.wholesale_price_bdt);
          atelier.push(item);
        }
      }

      CACHED_PUBLIC = { atelier, expressions, curated };
    }

    CACHED_ALL = [
      ...(CACHED_PUBLIC.atelier || []),
      ...(CACHED_PUBLIC.expressions || []),
      ...(CACHED_PUBLIC.curated || [])
    ];

    CACHED_BY_ID.clear();
    for (const item of CACHED_ALL) {
      CACHED_BY_ID.set(item.id, item);
      if (item.sl) CACHED_BY_ID.set(String(item.sl), item);
    }
    console.log(`[CatalogService] Loaded ${CACHED_ALL.length} total SKUs (${CACHED_PUBLIC.curated.length} Curated, ${CACHED_PUBLIC.expressions.length} Expressions, ${CACHED_PUBLIC.atelier.length} Atelier)`);
  } catch (err) {
    console.error('[CatalogService] Error loading catalogs:', err.message);
  }
}

// Initial load
loadCatalogs();

function queryCatalog(params = {}) {
  if (!CACHED_PUBLIC) loadCatalogs();

  let items = CACHED_ALL;

  // 1. Range filter
  const range = (params.range || 'all').toLowerCase();
  if (range === 'expressions') {
    items = CACHED_PUBLIC.expressions || [];
  } else if (range === 'atelier') {
    items = CACHED_PUBLIC.atelier || [];
  } else if (range === 'curated') {
    items = CACHED_PUBLIC.curated || [];
  }

  // 2. Gender filter
  const gender = (params.gender || 'all').toLowerCase();
  if (gender !== 'all') {
    items = items.filter(i => (i.gender || 'unisex').toLowerCase() === gender);
  }

  // 3. Origin Tier filter
  if (params.originTier && params.originTier !== 'all') {
    const ot = params.originTier.toLowerCase();
    items = items.filter(i => (i.originTier || '').toLowerCase().includes(ot));
  }

  // 4. Brand filter
  if (params.brand && params.brand !== 'all') {
    const b = params.brand.toLowerCase();
    items = items.filter(i => (i.brand || '').toLowerCase() === b || (i.inspiredBy || '').toLowerCase() === b);
  }

  // 5. Accord filter
  if (params.accord && params.accord !== 'all') {
    const acc = params.accord.toLowerCase();
    items = items.filter(i => {
      const accords = i.stats?.accords || [];
      return accords.some(a => a.name.toLowerCase() === acc);
    });
  }

  // 6. Concentration filter
  if (params.concentration && params.concentration !== 'all') {
    const conc = params.concentration.toLowerCase();
    items = items.filter(i => (i.concentration || '').toLowerCase().includes(conc));
  }

  // 7. Availability filter
  if (params.availability) {
    const av = params.availability.toLowerCase();
    if (av === 'decant') items = items.filter(i => i.decantPrices !== null && i.decantPrices !== undefined);
    else if (av === 'tester') items = items.filter(i => i.hasTester || /tester/i.test(i.edition || ''));
    else if (av === 'bottle') items = items.filter(i => i.sellPriceBdt || (i.sellPrices && i.sellPrices['50ml']));
  }

  // 7b. Inspired filter ('all' | 'yes' | 'no')
  if (params.inspired && params.inspired !== 'all') {
    const wantInspired = params.inspired === 'yes' || params.inspired === 'true';
    items = items.filter(i => Boolean(i.isInspired) === wantInspired);
  }

  // 7c. Inspired Type filter ('all' | 'bd_inspired' | 'imported_clone' | 'none')
  if (params.inspiredType && params.inspiredType !== 'all') {
    const it = params.inspiredType.toLowerCase();
    items = items.filter(i => (i.inspiredType || 'none').toLowerCase() === it);
  }

  // 7d. Origin filter ('all' | 'bangladesh' | 'bd' | 'imported')
  if (params.origin && params.origin !== 'all') {
    const isBd = params.origin.toLowerCase().includes('bd') || params.origin.toLowerCase().includes('bangladesh');
    items = items.filter(i => (i.originRegion === 'Bangladesh') === isBd);
  }

  // 8. Price range filter
  const minP = Number(params.minPrice) || 0;
  const maxP = Number(params.maxPrice) || Infinity;
  if (minP > 0 || maxP < Infinity) {
    items = items.filter(i => {
      const p = i.startingPrice || i.sellPriceBdt || 0;
      return p >= minP && p <= maxP;
    });
  }

  // 9. Full-text search (Name, Brand, InspiredBy, Accords)
  if (params.search && params.search.trim()) {
    const q = params.search.trim().toLowerCase();
    items = items.filter(i => {
      const name = (i.name || '').toLowerCase();
      const rawName = (i.rawName || '').toLowerCase();
      const brand = (i.brand || '').toLowerCase();
      const inspired = (i.inspiredBy || '').toLowerCase();
      const accords = (i.stats?.accords || []).map(a => a.name.toLowerCase()).join(' ');
      return name.includes(q) || rawName.includes(q) || brand.includes(q) || inspired.includes(q) || accords.includes(q);
    });
  }

  // 10. Sorting
  const sort = (params.sort || 'featured').toLowerCase();
  items = [...items];
  if (sort === 'price_asc' || sort === 'price-low') {
    items.sort((a, b) => (a.startingPrice || 0) - (b.startingPrice || 0));
  } else if (sort === 'price_desc' || sort === 'price-high') {
    items.sort((a, b) => (b.startingPrice || 0) - (a.startingPrice || 0));
  } else if (sort === 'rating') {
    items.sort((a, b) => ((b.stats?.metrics?.rating) || 4.2) - ((a.stats?.metrics?.rating) || 4.2));
  } else if (sort === 'alpha' || sort === 'a-z') {
    items.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }

  // 11. Pagination
  const total = items.length;
  const page = Math.max(1, parseInt(params.page) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(params.limit) || 36));
  const offset = (page - 1) * limit;
  const pageItems = items.slice(offset, offset + limit);

  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    items: pageItems
  };
}

function getProductById(id) {
  if (!CACHED_PUBLIC) loadCatalogs();
  if (!id) return null;
  const cleanId = String(id).trim();
  if (CACHED_BY_ID.has(cleanId)) return CACHED_BY_ID.get(cleanId);

  const baseId = cleanId.replace(/-blend$/i, '');
  if (CACHED_BY_ID.has(baseId)) return CACHED_BY_ID.get(baseId);

  const m = baseId.match(/^([A-Za-z]+)-0*(\d+)$/);
  if (m) {
    const prefix = m[1].toUpperCase();
    const num = parseInt(m[2], 10);
    const candidates = [
      `${prefix}-${num}`,
      `${prefix}-${String(num).padStart(3, '0')}`,
      `${prefix}-${String(num).padStart(4, '0')}`
    ];
    for (const c of candidates) {
      if (CACHED_BY_ID.has(c)) return CACHED_BY_ID.get(c);
    }
  }

  return null;
}

function getAllBrands() {
  if (!CACHED_PUBLIC) loadCatalogs();
  const brands = new Set();
  for (const item of CACHED_ALL) {
    if (item.brand) brands.add(item.brand);
    if (item.inspiredBy) brands.add(item.inspiredBy);
  }
  return Array.from(brands).sort();
}

function getAllAccords() {
  return [
    'Woody', 'Vanilla', 'Fresh Spicy', 'Citrus', 'Oud', 'Sweet',
    'Amber', 'Floral', 'Aromatic', 'Leather', 'Musky', 'Aquatic',
    'Tobacco', 'Warm Spicy', 'Earthy', 'Powdery', 'Rose'
  ];
}

module.exports = {
  loadCatalogs,
  queryCatalog,
  getProductById,
  getAllBrands,
  getAllAccords
};
