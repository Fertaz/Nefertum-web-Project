const fs = require('fs');
const path = require('path');
const { deriveStatsFromMetadata } = require('./data/fragranceStats.js');

const DATA_DIR = path.join(__dirname, 'data');

let CACHED_PUBLIC = null;
let CACHED_ALL = [];
let CACHED_BY_ID = new Map();

function parseCSV(text, { asObjects = false } = {}) {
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
  if (asObjects && lines.length > 0) {
    const header = lines[0];
    const objs = [];
    for (let i = 1; i < lines.length; i++) {
      const obj = {};
      header.forEach((k, idx) => {
        obj[k] = lines[i][idx] !== undefined ? lines[i][idx] : '';
      });
      objs.push(obj);
    }
    return objs;
  }
  return lines;
}

function getItemEvaluatedCost(item, tier = 'starting') {
  if (!item || item.costSource === 'missing') return null;
  if (tier === '6ml') return item.costs?.['6ml'] ?? null;
  if (tier === '30ml') return item.costs?.['30ml'] ?? null;
  if (tier === '50ml') return item.costs?.['50ml'] ?? null;
  if (tier === '100ml') return item.costs?.['100ml'] ?? null;
  if (tier === 'bottle') {
    if (item.range === 'curated') return item.costStorePriceBdt ?? item.costRegularPriceBdt ?? null;
    return item.costs?.['100ml'] ?? item.costs?.['50ml'] ?? null;
  }
  // 'starting' / default: lowest available cost tier
  return item.costs?.['6ml'] ?? item.costStorePriceBdt ?? item.costs?.['30ml'] ?? item.costs?.['50ml'] ?? null;
}

function getItemEvaluatedSell(item, tier = 'starting') {
  if (!item) return null;
  if (tier === '6ml') {
    if (item.sellPrices?.['6ml']) return item.sellPrices['6ml'];
    if (item.bottleSizeMl === 6) return item.sellPriceBdt ?? null;
    return null;
  }
  if (tier === '30ml') {
    if (item.sellPrices?.['30ml']) return item.sellPrices['30ml'];
    if (item.bottleSizeMl === 30) return item.sellPriceBdt ?? null;
    return null;
  }
  if (tier === '50ml') {
    if (item.sellPrices?.['50ml']) return item.sellPrices['50ml'];
    if (item.bottleSizeMl === 50) return item.sellPriceBdt ?? null;
    return null;
  }
  if (tier === '100ml') {
    if (item.sellPrices?.['100ml']) return item.sellPrices['100ml'];
    if (item.bottleSizeMl === 100) return item.sellPriceBdt ?? null;
    return null;
  }
  if (tier === 'bottle') {
    if (item.range === 'curated') return item.sellPriceBdt ?? null;
    return item.sellPrices?.['100ml'] ?? item.sellPrices?.['50ml'] ?? null;
  }
  // 'starting' / default
  return item.startingPrice ?? item.sellPriceBdt ?? item.sellPrices?.['6ml'] ?? null;
}

function loadCatalogs() {
  try {
    const primaryCsvPath = path.join(__dirname, '..', 'data', 'nefertum_catalog_2026_unified.csv');
    const legacyCsvPath = path.join(__dirname, '..', 'data', 'nerfertum_catalog_2026_unified.csv');
    const csvPath = fs.existsSync(primaryCsvPath) ? primaryCsvPath : legacyCsvPath;
    if (!fs.existsSync(csvPath)) {
      const jsonPath = path.join(__dirname, '..', 'assets', 'publicCatalog.json');
      if (fs.existsSync(jsonPath)) {
        const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        const atelier = Array.isArray(parsed.atelier) ? parsed.atelier : [];
        const expressions = Array.isArray(parsed.expressions) ? parsed.expressions : [];
        const curated = Array.isArray(parsed.curated) ? parsed.curated : [];
        CACHED_PUBLIC = { atelier, expressions, curated };
        CACHED_ALL = [...atelier, ...expressions, ...curated];
        CACHED_BY_ID.clear();
        for (const item of CACHED_ALL) {
          CACHED_BY_ID.set(item.id, item);
          if (item.sl) CACHED_BY_ID.set(String(item.sl), item);
        }
        console.log(`[CatalogService] Loaded ${CACHED_ALL.length} total SKUs from publicCatalog.json fallback (${curated.length} Curated, ${expressions.length} Expressions, ${atelier.length} Atelier)`);
        return;
      }
      console.error('[CatalogService] Master catalog CSV and publicCatalog.json fallback not found at:', csvPath);
      return;
    }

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
      const sizeMlNum = Number(rowObj.size_ml);
      const isNumericSize = Number.isFinite(sizeMlNum) && sizeMlNum > 0;
      const bottleSizeMl = isNumericSize ? Math.round(sizeMlNum) : null;

      const cost6 = rowObj.cost_price_6ml ? Number(rowObj.cost_price_6ml) : null;
      const cost30 = rowObj.cost_price_30ml ? Number(rowObj.cost_price_30ml) : null;
      const cost50 = rowObj.cost_price_50ml ? Number(rowObj.cost_price_50ml) : null;
      const cost100 = rowObj.cost_price_100ml ? Number(rowObj.cost_price_100ml) : null;
      const costKg = rowObj.cost_price_kg ? Number(rowObj.cost_price_kg) : null;
      const costStore = rowObj.cost_store_price_bdt ? Number(rowObj.cost_store_price_bdt) : null;
      const costReg = rowObj.cost_regular_price_bdt ? Number(rowObj.cost_regular_price_bdt) : null;
      const baseCost = costStore || costReg;

      let costSource = 'explicit';
      let costPerMlBdt = null;
      let isMiniatureExtrapolation = false;
      let cost5ml = null;
      let cost10ml = null;

      if (range === 'curated') {
        if (!baseCost) {
          costSource = 'missing';
        } else if (!isNumericSize) {
          costSource = 'full_unit_only';
        } else {
          costSource = 'derived_per_ml';
          costPerMlBdt = Number((baseCost / sizeMlNum).toFixed(2));
          isMiniatureExtrapolation = sizeMlNum <= 15;
          cost5ml = Math.round(costPerMlBdt * 5);
          cost10ml = Math.round(costPerMlBdt * 10);
        }
      } else {
        costSource = 'explicit';
        costPerMlBdt = cost50 ? Number((cost50 / 50).toFixed(2)) : (cost30 ? Number((cost30 / 30).toFixed(2)) : null);
        isMiniatureExtrapolation = false;
        cost5ml = cost6 ? Math.round((cost6 / 6) * 5) : null;
        cost10ml = cost30 ? Math.round((cost30 / 30) * 10) : null;
      }

      const item = {
        id: rowObj.catalog_id,
        sl: parseInt(rowObj.catalog_id.replace(/\D/g, ''), 10) || i,
        name: rowObj.product_name || rowObj.catalog_id,
        rawName: rowObj.product_name || rowObj.catalog_id,
        brand: rowObj.brand || '',
        range: rowObj.range,
        rangeLabel: rowObj.range_label,
        gender: rowObj.gender || 'Unisex',
        categoryOrigin: rowObj.category_origin || '',
        originRegion: rowObj.origin_region || 'Imported',
        concentration: rowObj.concentration || 'EDP',
        size: isNumericSize ? `${bottleSizeMl}ML` : (rowObj.size_ml || 'Standard'),
        sizeMl: rowObj.size_ml,
        bottleSizeMl,
        isTester: rowObj.is_tester === 'true',
        isInspired: rowObj.is_inspired === 'yes',
        inspiredType: rowObj.inspired_type || 'none',
        inspiredBy: rowObj.inspired_by || '',
        costs: {
          '5ml': cost5ml,
          '6ml': cost6,
          '10ml': cost10ml,
          '30ml': cost30,
          '50ml': cost50,
          '100ml': cost100,
          '1kg': costKg
        },
        costStorePriceBdt: costStore,
        costRegularPriceBdt: costReg,
        costPerMlBdt,
        costSource,
        isMiniatureExtrapolation,
        startingPrice: Number(rowObj.starting_price_bdt) || Number(rowObj.sell_price_bdt) || Number(rowObj.sell_price_6ml) || null
      };

      if (range === 'curated') {
        item.sellPriceBdt = Number(rowObj.sell_price_bdt) || null;
        if (rowObj.regular_sell_price_bdt) item.regularPriceBdt = Number(rowObj.regular_sell_price_bdt);
        if (rowObj.decant_5ml_bdt) {
          item.decantPrices = { '5ml': Number(rowObj.decant_5ml_bdt), '10ml': Number(rowObj.decant_10ml_bdt) };
        }
        item.priceOnRequest = item.sellPriceBdt === null;
        curated.push(item);
      } else if (range === 'expressions') {
        item.sellPrices = {
          '6ml': Number(rowObj.sell_price_6ml) || null,
          '30ml': Number(rowObj.sell_price_30ml) || null,
          '50ml': Number(rowObj.sell_price_50ml) || null,
          '100ml': Number(rowObj.sell_price_100ml) || null
        };
        if (rowObj.wholesale_price_bdt) item.wholesalePriceBdt = Number(rowObj.wholesale_price_bdt);
        expressions.push(item);
      } else if (range === 'atelier') {
        item.sellPrices = {
          '6ml': Number(rowObj.sell_price_6ml) || null,
          '30ml': Number(rowObj.sell_price_30ml) || null,
          '50ml': Number(rowObj.sell_price_50ml) || null,
          '100ml': Number(rowObj.sell_price_100ml) || null
        };
        if (rowObj.wholesale_price_bdt) item.wholesalePriceBdt = Number(rowObj.wholesale_price_bdt);
        atelier.push(item);
      }

      item.stats = deriveStatsFromMetadata({
        name: item.name,
        brand: item.brand,
        inspiredBy: item.inspiredBy,
        range: item.range,
        concentration: item.concentration,
        mainAccords: rowObj.main_accords
      });
    }

    CACHED_PUBLIC = { atelier, expressions, curated };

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

  // 8. Dual Price Filters: Volume Tier, Cost Price & Sell Price
  const pricingTier = (params.pricingTier || params.tier || 'starting').toLowerCase();

  // 8a. Cost Price Filter (BDT)
  const costMin = (params.costMin !== undefined && params.costMin !== '') ? Number(params.costMin) : null;
  const costMax = (params.costMax !== undefined && params.costMax !== '') ? Number(params.costMax) : null;
  if (costMin !== null || costMax !== null) {
    items = items.filter(i => {
      const c = getItemEvaluatedCost(i, pricingTier);
      if (c === null || !Number.isFinite(c)) return false;
      if (costMin !== null && c < costMin) return false;
      if (costMax !== null && c > costMax) return false;
      return true;
    });
  }

  // 8b. Sell Price Filter (BDT)
  const sellMin = (params.sellMin !== undefined && params.sellMin !== '')
    ? Number(params.sellMin)
    : ((params.minPrice !== undefined && params.minPrice !== '') ? Number(params.minPrice) : null);
  const sellMax = (params.sellMax !== undefined && params.sellMax !== '')
    ? Number(params.sellMax)
    : ((params.maxPrice !== undefined && params.maxPrice !== '') ? Number(params.maxPrice) : null);

  if (sellMin !== null || sellMax !== null) {
    items = items.filter(i => {
      const s = getItemEvaluatedSell(i, pricingTier);
      if (s === null || !Number.isFinite(s)) return false;
      if (sellMin !== null && s < sellMin) return false;
      if (sellMax !== null && s > sellMax) return false;
      return true;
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
    items.sort((a, b) => (getItemEvaluatedSell(a, pricingTier) || a.startingPrice || 0) - (getItemEvaluatedSell(b, pricingTier) || b.startingPrice || 0));
  } else if (sort === 'price_desc' || sort === 'price-high') {
    items.sort((a, b) => (getItemEvaluatedSell(b, pricingTier) || b.startingPrice || 0) - (getItemEvaluatedSell(a, pricingTier) || a.startingPrice || 0));
  } else if (sort === 'rating') {
    items.sort((a, b) => ((b.stats?.metrics?.rating) || 4.2) - ((a.stats?.metrics?.rating) || 4.2));
  } else if (sort === 'alpha' || sort === 'a-z') {
    items.sort((a, b) => (a.name || a.id || '').localeCompare(b.name || b.id || ''));
  }

  // 11. Pagination
  const total = items.length;
  const page = Math.max(1, parseInt(params.page) || 1);
  const limit = Math.max(1, Math.min(3000, parseInt(params.limit) || 36));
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

function getAllAccords(options = {}) {
  if (!CACHED_PUBLIC) loadCatalogs();
  const counts = new Map();
  for (const item of CACHED_ALL) {
    const rawAccords = item.stats?.accords || [];
    for (const a of rawAccords) {
      const name = a.name ? a.name.toLowerCase() : '';
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  const sorted = Array.from(counts.entries())
    .map(([rawName, count]) => {
      const formattedName = rawName.replace(/(?:^|\s|-)\b\w/g, c => c.toUpperCase());
      return { name: formattedName, raw: rawName, count };
    })
    .sort((a, b) => b.count - a.count);

  if (options.detailed) {
    return sorted;
  }
  return sorted.map(a => a.name);
}

function getDetailedAccords() {
  return getAllAccords({ detailed: true });
}

module.exports = {
  parseCSV,
  loadCatalogs,
  queryCatalog,
  getProductById,
  getAllBrands,
  getAllAccords,
  getDetailedAccords
};
