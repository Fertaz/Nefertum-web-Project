const fs = require('fs');
const path = require('path');
const { deriveStatsFromMetadata } = require('./data/fragranceStats.js');
const { hydrateCatalogData } = require('../assets/fragranceStats.js');

const DATA_DIR = path.join(__dirname, 'data');

let CACHED_PUBLIC = null;
let CACHED_ALL = [];
let CACHED_BY_ID = new Map();
let CATALOG_VERSION = 0;
let MERGED_VERSION = 0;
let CACHED_BRANDS = null;
let CACHED_ACCORDS_DETAILED = null;
let CACHED_ACCORDS_NAMES = null;
let CACHED_BASE_META = null;
let MERGED_CACHE = null;

function invalidateCatalogCache() {
  MERGED_VERSION++;
  MERGED_CACHE = null;
}

function resetDerivedCatalogCaches() {
  CATALOG_VERSION++;
  CACHED_BRANDS = null;
  CACHED_ACCORDS_DETAILED = null;
  CACHED_ACCORDS_NAMES = null;
  CACHED_BASE_META = null;
  invalidateCatalogCache();
}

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
        const parsed = hydrateCatalogData(JSON.parse(fs.readFileSync(jsonPath, 'utf8')));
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
        resetDerivedCatalogCaches();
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
    resetDerivedCatalogCaches();
    console.log(`[CatalogService] Loaded ${CACHED_ALL.length} total SKUs (${CACHED_PUBLIC.curated.length} Curated, ${CACHED_PUBLIC.expressions.length} Expressions, ${CACHED_PUBLIC.atelier.length} Atelier)`);
  } catch (err) {
    console.error('[CatalogService] Error loading catalogs:', err.message);
  }
}

// Initial load
loadCatalogs();

function resolveCatalogVariants(baseVariants, hostId, getOverrideFn) {
  if (!Array.isArray(baseVariants)) return baseVariants;
  const getOv = typeof getOverrideFn === 'function' ? getOverrideFn : () => null;
  const resolved = [];
  for (let idx = 0; idx < baseVariants.length; idx++) {
    const v = baseVariants[idx];
    if (!v) continue;
    const vId = v.id ? String(v.id) : null;
    const vOv = vId ? getOv(vId) : null;
    if (vOv && (vOv.status === 'archived' || vOv.status === 'draft')) {
      if (vId && vId !== hostId) continue;
    }
    let nextPrice = v.price;
    const isHost = (vId && vId === hostId) || (!vId && idx === 0);
    if (vOv) {
      if (vOv.priceOnRequest === true) {
        nextPrice = null;
      } else if (Number.isFinite(Number(vOv.sellPriceBdt)) && Number(vOv.sellPriceBdt) > 0) {
        if (!isHost || !Array.isArray(vOv.variants)) {
          nextPrice = Math.round(Number(vOv.sellPriceBdt));
        }
      } else if (
        vOv.priceOnRequest === false &&
        Number.isFinite(Number(vOv.startingPrice)) &&
        Number(vOv.startingPrice) > 0 &&
        !vOv.decantPrices
      ) {
        nextPrice = Math.round(Number(vOv.startingPrice));
      }
    }
    resolved.push({ ...v, price: nextPrice });
  }
  return resolved;
}

function shallowArrayEqual(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function captureDbProductSnapshot(dbProducts) {
  const len = dbProducts.length;
  const refs = new Array(len);
  const sigs = new Array(len);
  for (let i = 0; i < len; i++) {
    const p = dbProducts[i];
    refs[i] = p;
    sigs[i] = p ? [
      p.id,
      p.sku,
      p.status,
      p.updatedAt,
      p.sellPriceBdt,
      p.startingPrice,
      p.priceOnRequest,
      p.name,
      p.brand,
      p.range,
      p.inspiredType,
      p.isInspired,
      p.decantPrices,
      p.sellPrices,
      p.variants,
      Array.isArray(p.variants) ? p.variants.length : -1
    ] : null;
  }
  return { refs, sigs };
}

function isMergedCacheValid(dbProducts, excludeList) {
  const cache = MERGED_CACHE;
  if (!cache) return false;
  if (cache.catalogVersion !== CATALOG_VERSION || cache.mergedVersion !== MERGED_VERSION) return false;
  if (cache.dbProductsRef !== dbProducts || cache.dbProductsLen !== dbProducts.length) return false;
  if (!shallowArrayEqual(cache.excludeIds, excludeList)) return false;
  const { itemRefs, sigs } = cache;
  for (let i = 0; i < dbProducts.length; i++) {
    const p = dbProducts[i];
    if (p !== itemRefs[i]) return false;
    const s = sigs[i];
    if (!p) {
      if (s !== null) return false;
      continue;
    }
    if (!s) return false;
    if (
      p.id !== s[0] ||
      p.sku !== s[1] ||
      p.status !== s[2] ||
      p.updatedAt !== s[3] ||
      p.sellPriceBdt !== s[4] ||
      p.startingPrice !== s[5] ||
      p.priceOnRequest !== s[6] ||
      p.name !== s[7] ||
      p.brand !== s[8] ||
      p.range !== s[9] ||
      p.inspiredType !== s[10] ||
      p.isInspired !== s[11] ||
      p.decantPrices !== s[12] ||
      p.sellPrices !== s[13] ||
      p.variants !== s[14] ||
      (Array.isArray(p.variants) ? p.variants.length : -1) !== s[15]
    ) {
      return false;
    }
  }
  return true;
}

function buildMergedCatalogItems(dbProducts, excludeAdditionIds) {
  if (!Array.isArray(dbProducts) || dbProducts.length === 0) {
    return CACHED_ALL;
  }
  const excludeList = Array.isArray(excludeAdditionIds) ? excludeAdditionIds : [];
  if (isMergedCacheValid(dbProducts, excludeList)) {
    return MERGED_CACHE.items;
  }
  const excludeSet = new Set(excludeList);
  const overrideById = new Map();
  for (const p of dbProducts) {
    if (!p || !p.id) continue;
    overrideById.set(String(p.id), p);
    if (p.sku) overrideById.set(String(p.sku), p);
  }
  const getOv = vid => overrideById.get(String(vid));

  const merged = [];
  const seenIds = new Set();

  for (const item of CACHED_ALL) {
    if (!item || !item.id) continue;
    seenIds.add(item.id);
    const ov = overrideById.get(item.id);
    if (ov) {
      if (ov.status === 'archived' || ov.status === 'draft') continue;
      const next = { ...item, ...ov };
      if (item.decantPrices || ov.decantPrices) {
        next.decantPrices = { ...(item.decantPrices || {}), ...(ov.decantPrices || {}) };
      }
      if (item.sellPrices || ov.sellPrices) {
        next.sellPrices = { ...(item.sellPrices || {}), ...(ov.sellPrices || {}) };
      }
      const hasValidOverrideSell = Number.isFinite(Number(ov.sellPriceBdt)) && Number(ov.sellPriceBdt) > 0;
      const hasValidOverrideStarting = Number.isFinite(Number(ov.startingPrice)) && Number(ov.startingPrice) > 0;
      const hasValidOverrideSellMap = Boolean(
        ov.sellPrices && Object.values(ov.sellPrices).some(v => Number.isFinite(Number(v)) && Number(v) > 0)
      );
      const hasValidOverrideVariant = Array.isArray(ov.variants) && ov.variants.some(v => Number.isFinite(Number(v?.price)) && Number(v.price) > 0);
      if (ov.priceOnRequest === true) {
        next.priceOnRequest = true;
        next.sellPriceBdt = null;
        const decantVals = next.decantPrices && typeof next.decantPrices === 'object'
          ? Object.values(next.decantPrices).map(Number).filter(n => Number.isFinite(n) && n > 0)
          : [];
        next.startingPrice = decantVals.length > 0 ? Math.min(...decantVals) : null;
      } else {
        if (hasValidOverrideSell) {
          const roundedSell = Math.round(Number(ov.sellPriceBdt));
          if ((item.range === 'expressions' || item.range === 'atelier') && !ov.sellPrices?.['50ml']) {
            next.sellPrices = next.sellPrices || {};
            next.sellPrices['50ml'] = roundedSell;
          }
          if (!ov.startingPrice) {
            next.startingPrice = item.decantPrices?.['5ml'] || next.sellPrices?.['6ml'] || roundedSell;
          }
        }
        const hasBottlePriceOverride = hasValidOverrideSell || hasValidOverrideSellMap || hasValidOverrideVariant ||
          (hasValidOverrideStarting && !(item.range === 'curated' && next.decantPrices && !hasValidOverrideSell));
        if (ov.priceOnRequest === false) {
          next.priceOnRequest = false;
        } else if (hasBottlePriceOverride) {
          next.priceOnRequest = false;
        }
      }
      const baseVariants = Array.isArray(ov.variants) ? ov.variants : item.variants;
      if (Array.isArray(baseVariants)) {
        next.variants = resolveCatalogVariants(baseVariants, item.id, getOv);
        if (next.hasTesterAvailable !== undefined) {
          next.hasTesterAvailable = next.variants.some(v => /tester/i.test(v?.edition || ''));
        }
      }
      merged.push(next);
    } else if (Array.isArray(item.variants) && item.variants.some(v => v?.id && overrideById.has(String(v.id)))) {
      const resolvedVariants = resolveCatalogVariants(item.variants, item.id, getOv);
      const nextItem = { ...item, variants: resolvedVariants };
      if (nextItem.hasTesterAvailable !== undefined) {
        nextItem.hasTesterAvailable = resolvedVariants.some(v => /tester/i.test(v?.edition || ''));
      }
      merged.push(nextItem);
    } else {
      merged.push(item);
    }
  }

  for (const p of dbProducts) {
    if (!p || !p.id || p.status === 'archived' || p.status === 'draft') continue;
    if (seenIds.has(p.id) || CACHED_BY_ID.has(p.id) || excludeSet.has(p.id)) continue;
    seenIds.add(p.id);
    const baseStats = p.stats && Array.isArray(p.stats.accords)
      ? p.stats
      : deriveStatsFromMetadata({
          name: p.name || p.id,
          brand: p.brand || 'Nefertum Atelier',
          inspiredBy: p.inspiredBy || '',
          range: p.range || 'curated',
          concentration: p.concentration || 'Extrait de Parfum',
          mainAccords: ''
        });
    merged.push({
      ...p,
      stats: baseStats,
      startingPrice: p.startingPrice || p.sellPriceBdt || p.sellPrices?.['6ml'] || null
    });
  }

  const snap = captureDbProductSnapshot(dbProducts);
  MERGED_CACHE = {
    catalogVersion: CATALOG_VERSION,
    mergedVersion: MERGED_VERSION,
    dbProductsRef: dbProducts,
    dbProductsLen: dbProducts.length,
    excludeIds: excludeList.slice(),
    itemRefs: snap.refs,
    sigs: snap.sigs,
    items: merged,
    metaCounts: null
  };

  return merged;
}

function queryCatalog(params = {}, options = {}) {
  if (!CACHED_PUBLIC) loadCatalogs();

  const pool = buildMergedCatalogItems(options?.dbProducts, options?.excludeAdditionIds);
  let items = pool;

  // 1. Range filter
  const range = (params.range || 'all').toLowerCase();
  if (range === 'expressions' || range === 'atelier' || range === 'curated') {
    items = (pool === CACHED_ALL && CACHED_PUBLIC[range])
      ? CACHED_PUBLIC[range]
      : pool.filter(i => (i.range || '').toLowerCase() === range);
  } else if (range === 'vault') {
    items = pool.filter(i => Boolean(i && (i.decantPrices || i.sellPrices?.['6ml'])));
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
    else if (av === 'tester') items = items.filter(i => i.hasTester || i.hasTesterAvailable || i.isTester || /tester/i.test(i.edition || ''));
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

  // 9. Full-text search (ID, SKU, Name, Brand, InspiredBy, Accords)
  const rawSearch = (params.search ?? params.q ?? '').trim();
  if (rawSearch) {
    const q = rawSearch.toLowerCase();
    items = items.filter(i => {
      const id = (i.id || '').toLowerCase();
      const sku = (i.sku || '').toLowerCase();
      const name = (i.name || '').toLowerCase();
      const rawName = (i.rawName || '').toLowerCase();
      const brand = (i.brand || '').toLowerCase();
      const inspired = (i.inspiredBy || '').toLowerCase();
      const accords = (i.stats?.accords || []).map(a => a.name.toLowerCase()).join(' ');
      return id.includes(q) || sku.includes(q) || name.includes(q) || rawName.includes(q) || brand.includes(q) || inspired.includes(q) || accords.includes(q);
    });
  }

  // 10. Sorting
  const sort = (params.sort || 'featured').toLowerCase();
  if (sort === 'alpha' || sort === 'a-z') {
    const keyed = items.map(item => ({ k: getSortName(item), item }));
    keyed.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
    items = keyed.map(entry => entry.item);
  } else {
    items = [...items];
    if (sort === 'price_asc' || sort === 'price-low') {
      items.sort((a, b) => (getItemEvaluatedSell(a, pricingTier) || a.startingPrice || 0) - (getItemEvaluatedSell(b, pricingTier) || b.startingPrice || 0));
    } else if (sort === 'price_desc' || sort === 'price-high') {
      items.sort((a, b) => (getItemEvaluatedSell(b, pricingTier) || b.startingPrice || 0) - (getItemEvaluatedSell(a, pricingTier) || a.startingPrice || 0));
    } else if (sort === 'rating') {
      items.sort((a, b) => ((b.stats?.metrics?.rating) || 4.2) - ((a.stats?.metrics?.rating) || 4.2));
    }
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

const SORT_NAME_CACHE = new WeakMap();
const NON_ASCII_RE = /[^\x00-\x7f]/;
const DIACRITIC_RE = /[\u0300-\u036f]/g;
const CURLY_APOS_RE = /[\u2018\u2019]/g;

function normalizeSortKey(raw) {
  const lower = String(raw).toLowerCase();
  if (!NON_ASCII_RE.test(lower)) return lower;
  return lower.normalize('NFD').replace(DIACRITIC_RE, '').replace(CURLY_APOS_RE, "'");
}

function getSortName(item) {
  const raw = item?.name || item?.id || '';
  if (item && typeof item === 'object') {
    const cached = SORT_NAME_CACHE.get(item);
    if (cached && cached.raw === raw) return cached.lower;
    const lower = normalizeSortKey(raw);
    SORT_NAME_CACHE.set(item, { raw, lower });
    return lower;
  }
  return normalizeSortKey(raw);
}

function getProductById(id) {
  if (!CACHED_PUBLIC) loadCatalogs();
  if (!id) return null;
  const cleanId = String(id).trim();
  if (CACHED_BY_ID.has(cleanId)) return CACHED_BY_ID.get(cleanId);

  const baseId = cleanId.replace(/-blend$/i, '');
  if (CACHED_BY_ID.has(baseId)) return CACHED_BY_ID.get(baseId);
  const upperBase = baseId.toUpperCase();
  if (CACHED_BY_ID.has(upperBase)) return CACHED_BY_ID.get(upperBase);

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

function ensureBrandsAndAccordsCache() {
  if (!CACHED_PUBLIC) loadCatalogs();
  if (CACHED_BRANDS && CACHED_ACCORDS_DETAILED && CACHED_ACCORDS_NAMES) return;
  const brands = new Set();
  const counts = new Map();
  for (const item of CACHED_ALL) {
    if (item.brand) brands.add(item.brand);
    if (item.inspiredBy) brands.add(item.inspiredBy);
    const rawAccords = item.stats?.accords || [];
    for (const a of rawAccords) {
      const name = a.name ? a.name.toLowerCase() : '';
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  CACHED_BRANDS = Array.from(brands).sort();
  CACHED_ACCORDS_DETAILED = Array.from(counts.entries())
    .map(([rawName, count]) => {
      const formattedName = rawName.replace(/(?:^|\s|-)\b\w/g, c => c.toUpperCase());
      return { name: formattedName, raw: rawName, count };
    })
    .sort((a, b) => b.count - a.count);
  CACHED_ACCORDS_NAMES = CACHED_ACCORDS_DETAILED.map(a => a.name);
}

function getAllBrands() {
  ensureBrandsAndAccordsCache();
  return CACHED_BRANDS.slice();
}

function getAllAccords(options = {}) {
  ensureBrandsAndAccordsCache();
  if (options.detailed) {
    return CACHED_ACCORDS_DETAILED.map(a => ({ ...a }));
  }
  return CACHED_ACCORDS_NAMES.slice();
}

function getDetailedAccords() {
  ensureBrandsAndAccordsCache();
  return CACHED_ACCORDS_DETAILED.map(a => ({ ...a }));
}

function computeCatalogMetaCounts(pool) {
  let expressions = 0;
  let atelier = 0;
  let curated = 0;
  let bdInspired = 0;
  let importedClone = 0;
  let authenticOriginal = 0;
  let inspiredAll = 0;
  for (let i = 0; i < pool.length; i++) {
    const item = pool[i];
    const range = (item.range || '').toLowerCase();
    if (range === 'expressions') expressions++;
    else if (range === 'atelier') atelier++;
    else if (range === 'curated') curated++;
    const inspiredType = (item.inspiredType || 'none').toLowerCase();
    if (inspiredType === 'bd_inspired') bdInspired++;
    else if (inspiredType === 'imported_clone') importedClone++;
    else if (inspiredType === 'none') authenticOriginal++;
    if (item.isInspired) inspiredAll++;
  }
  return {
    all: pool.length,
    expressions,
    atelier,
    curated,
    bdInspired,
    importedClone,
    authenticOriginal,
    inspiredAll
  };
}

function getCatalogMeta(options = {}) {
  ensureBrandsAndAccordsCache();
  const pool = buildMergedCatalogItems(options?.dbProducts, options?.excludeAdditionIds);
  let counts;
  if (pool === CACHED_ALL) {
    if (!CACHED_BASE_META) {
      CACHED_BASE_META = computeCatalogMetaCounts(CACHED_ALL);
    }
    counts = { ...CACHED_BASE_META };
  } else if (MERGED_CACHE && MERGED_CACHE.items === pool && MERGED_CACHE.metaCounts) {
    counts = { ...MERGED_CACHE.metaCounts };
  } else {
    const computed = computeCatalogMetaCounts(pool);
    if (MERGED_CACHE && MERGED_CACHE.items === pool) {
      MERGED_CACHE.metaCounts = computed;
    }
    counts = { ...computed };
  }
  return {
    counts,
    brands: CACHED_BRANDS.slice(),
    accords: CACHED_ACCORDS_NAMES.slice(),
    accordStats: CACHED_ACCORDS_DETAILED.map(a => ({ ...a }))
  };
}

module.exports = {
  parseCSV,
  loadCatalogs,
  queryCatalog,
  getProductById,
  getAllBrands,
  getAllAccords,
  getDetailedAccords,
  getCatalogMeta,
  buildMergedCatalogItems,
  invalidateCatalogCache,
  resolveCatalogVariants
};
