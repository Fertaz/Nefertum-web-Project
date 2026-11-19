const fs = require('fs');
const path = require('path');
const {
  pricingConfig,
  calculateExpressionSellPrice,
  calculateAtelierSellPrice,
  calculateCuratedSellPrice,
  calculateCuratedRegularPrice,
  calculateDecantPrices,
  roundToNearest
} = require('../src/data/pricingConfig.js');

const CSV_PATH = path.join(__dirname, '..', 'data', 'nerfertum_catalog_2026_unified.csv');

function parseCSV(text) {
  const lines = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '"') {
      if (inQuotes && next === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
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
  if (cur || row.length > 0) {
    row.push(cur.trim());
    lines.push(row);
  }
  return lines;
}

function escapeCSV(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function classifyOriginTier(brand, rawCategory = '') {
  const b = (brand || '').toUpperCase();
  const c = (rawCategory || '').toUpperCase();

  const designerBrands = [
    'CHRISTIAN DIOR', 'DIOR', 'GIORGIO ARMANI', 'ARMANI', 'GIVENCHY', 'GUCCI', 'PRADA', 'VERSACE',
    'YVES SAINT LAURENT', 'YSL', 'AZZARO', 'BVLGARI', 'BURBERRY', 'CALVIN KLEIN', 'CAROLINA HERRERA',
    'DAVIDOFF', 'DOLCE & GABBANA', 'HUGO BOSS', 'ISSEY MIYAKE', 'JEAN PAUL GAULTIER', 'PACO RABANNE',
    'SALVATORE FERRAGAMO', 'VIKTOR & ROLF', 'TOMMY HILFIGER', 'LACOSTE', 'MONTBLANC', 'CARTIER',
    'KENZO', 'MOSCHINO', 'HERMES', 'RALPH LAUREN', 'CHOPARD', 'ROCHAS', 'FERRARI'
  ];
  if (designerBrands.some(db => b.includes(db)) || c.includes('ORIGINAL DESIGNER') || c.includes('ORIGINAL BRAND')) {
    return 'Original Designer';
  }

  const nicheBrands = [
    'AMOUAGE', 'GUERLAIN', 'KILIAN', 'LALIQUE', 'LANCOME', 'MAISON FRANCIS KURKDJIAN', 'MANCERA',
    'NISHANE', 'ORTO PARISI', 'PARFUMS DE MARLY', 'ROJA PARFUMS', 'SERGE LUTENS', 'THEODOROS KALOTINIS',
    'UNIQUE\'E LUXURY', 'VAN CLEEF & ARPELS', 'TOM FORD', 'CREED', 'XERJOFF', 'BYREDO', 'DIPTYQUE',
    'INITIO', 'PENHALIGON', 'SOSPIRO', 'NASOMATTO', 'FREDERIC MALLE', 'TIZIANA TERENZI', 'ESSENTIAL PARFUMS',
    'BOTANICAE', 'ATTAR COLLECTION'
  ];
  if (nicheBrands.some(nb => b.includes(nb)) || c.includes('ORIGINAL NICHE') || c.includes('ORIGINAL LUXURY')) {
    return 'Original Niche & Luxury';
  }

  const saudiOrArabian = [
    'AHMED AL MAGHRIBI', 'AL HARAMAIN', 'AJMAL', 'ARABIAN OUD', 'IBRAHIM AL QURASHI', 'GISSAH',
    'KHADLAJ', 'RASASI', 'RAYHAAN', 'SWISS ARABIAN', 'YUSUF BHAI', 'REEF PERFUMES', 'LAVERNE',
    'GHAWALI', 'GULF ORCHID', 'RIIFFS', 'ALEZZ OUD', 'SAATTCO', 'SURATTI'
  ];
  if (saudiOrArabian.some(ab => b.includes(ab)) || c.includes('SAUDI LUXURY') || c.includes('KUWAIT LUXURY') || c.includes('ARABIAN / UAE')) {
    return 'Arabian / UAE & Saudi Luxury';
  }

  return 'Middle Eastern Dupe / Clone Houses';
}

function updateCSV() {
  const content = fs.readFileSync(CSV_PATH, 'utf8');
  const rows = parseCSV(content);
  const header = rows[0];

  console.log(`Read ${rows.length - 1} rows from unified CSV`);

  const newHeader = [
    'catalog_id',
    'product_name',
    'brand',
    'is_inspired',
    'inspired_type',
    'origin_region',
    'inspired_by',
    'range',
    'range_label',
    'gender',
    'category_origin',
    'concentration',
    'size_ml',
    'is_tester',
    'main_accords',
    // Supplier Costs
    'cost_price_6ml',
    'cost_price_30ml',
    'cost_price_50ml',
    'cost_price_100ml',
    'cost_price_kg',
    'cost_store_price_bdt',
    'cost_regular_price_bdt',
    // Retail Selling Prices
    'sell_price_6ml',
    'sell_price_30ml',
    'sell_price_50ml',
    'sell_price_100ml',
    'sell_price_bdt',
    'regular_sell_price_bdt',
    'decant_5ml_bdt',
    'decant_10ml_bdt',
    'wholesale_price_bdt',
    'starting_price_bdt'
  ];

  const outLines = [newHeader.join(',')];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rowObj = {};
    header.forEach((k, idx) => rowObj[k] = r[idx]);

    const range = rowObj.range;
    let cost6 = rowObj.price_6ml || rowObj.cost_price_6ml || '';
    let cost30 = rowObj.price_30ml || rowObj.cost_price_30ml || '';
    let cost50 = rowObj.price_50ml || rowObj.cost_price_50ml || '';
    let cost100 = rowObj.price_100ml || rowObj.cost_price_100ml || '';
    let costKg = rowObj.price_kg || rowObj.cost_price_kg || '';
    let costStore = rowObj.store_price_bdt || rowObj.cost_store_price_bdt || '';
    let costReg = rowObj.regular_price_bdt || rowObj.cost_regular_price_bdt || '';

    let sell6 = '';
    let sell30 = '';
    let sell50 = '';
    let sell100 = '';
    let sellBdt = '';
    let regSellBdt = '';
    let decant5 = '';
    let decant10 = '';
    let wholesale = '';
    let startingPrice = '';

    if (range === 'expressions') {
      const c6 = cost6 ? Number(cost6) : null;
      const c30 = cost30 ? Number(cost30) : null;
      const c50 = cost50 ? Number(cost50) : null;
      const c100 = cost100 ? Number(cost100) : null;
      const cKg = costKg ? Number(costKg) : null;

      sell6 = calculateExpressionSellPrice(c6, '6ml') || '';
      sell30 = calculateExpressionSellPrice(c30, '30ml') || '';
      sell50 = calculateExpressionSellPrice(c50, '50ml') || '';
      sell100 = calculateExpressionSellPrice(c100, '100ml') || '';
      wholesale = cKg ? roundToNearest(cKg * (1 + pricingConfig.expressions.wholesaleMarkup), 50) : '';
      startingPrice = sell6 || sell30 || sell50 || '';
    } else if (range === 'atelier') {
      const c6 = cost6 ? Number(cost6) : null;
      const c30 = cost30 ? Number(cost30) : null;
      const c50 = cost50 ? Number(cost50) : null;
      const c100 = cost100 ? Number(cost100) : null;
      const cKg = costKg ? Number(costKg) : null;

      sell6 = calculateAtelierSellPrice(c6, '6ml') || '';
      sell30 = calculateAtelierSellPrice(c30, '30ml') || '';
      sell50 = calculateAtelierSellPrice(c50, '50ml') || '';
      sell100 = calculateAtelierSellPrice(c100, '100ml') || '';
      wholesale = cKg ? roundToNearest(cKg * (1 + pricingConfig.expressions.wholesaleMarkup), 50) : '';
      startingPrice = sell6 || sell30 || sell50 || '';
    } else if (range === 'curated') {
      const cStore = costStore ? parseInt(costStore, 10) : null;
      const cReg = costReg ? parseInt(costReg, 10) : null;
      const sizeMlNum = Number(rowObj.size_ml);
      const isNumericSize = Number.isFinite(sizeMlNum) && sizeMlNum > 0;
      const bottleSizeMl = isNumericSize ? Math.round(sizeMlNum) : 100;
      const size = `${bottleSizeMl}ML`;
      const isMiniature = bottleSizeMl <= 20;

      const originTier = classifyOriginTier(rowObj.brand, rowObj.category_origin);
      const tierKey = isMiniature ? 'Miniature / Travel (<=20ml)' : originTier;

      // Base unit cost selection
      const baseCost = (cStore && cStore > 0) ? cStore : ((cReg && cReg > 0) ? cReg : null);

      // Per-mL cost derivation for Curated volume tiers
      if (isNumericSize && baseCost && baseCost > 0) {
        const costPerMl = baseCost / sizeMlNum;
        if (!cost6) cost6 = Math.round(costPerMl * 6);
        if (!cost30) cost30 = Math.round(costPerMl * 30);
        if (!cost50) cost50 = Math.round(costPerMl * 50);
        if (!cost100) cost100 = Math.round(costPerMl * 100);
      }

      const pSell = calculateCuratedSellPrice(cStore, { tier: tierKey, size, bottleSizeMl });
      sellBdt = pSell || '';
      regSellBdt = (cReg && cReg > cStore) ? (calculateCuratedRegularPrice(cReg, { tier: tierKey, size, bottleSizeMl }) || '') : '';

      if (pSell && isNumericSize && bottleSizeMl >= 50 && bottleSizeMl <= 200) {
        const decants = calculateDecantPrices(pSell, bottleSizeMl);
        if (decants) {
          decant5 = decants['5ml'] || '';
          decant10 = decants['10ml'] || '';
        }
      }
      startingPrice = decant5 || sellBdt || '';
    }

    const outRow = [
      escapeCSV(rowObj.catalog_id),
      escapeCSV(rowObj.product_name),
      escapeCSV(rowObj.brand),
      escapeCSV(rowObj.is_inspired),
      escapeCSV(rowObj.inspired_type),
      escapeCSV(rowObj.origin_region),
      escapeCSV(rowObj.inspired_by),
      escapeCSV(rowObj.range),
      escapeCSV(rowObj.range_label),
      escapeCSV(rowObj.gender),
      escapeCSV(rowObj.category_origin),
      escapeCSV(rowObj.concentration),
      escapeCSV(rowObj.size_ml),
      escapeCSV(rowObj.is_tester),
      escapeCSV(rowObj.main_accords),
      escapeCSV(cost6),
      escapeCSV(cost30),
      escapeCSV(cost50),
      escapeCSV(cost100),
      escapeCSV(costKg),
      escapeCSV(costStore),
      escapeCSV(costReg),
      escapeCSV(sell6),
      escapeCSV(sell30),
      escapeCSV(sell50),
      escapeCSV(sell100),
      escapeCSV(sellBdt),
      escapeCSV(regSellBdt),
      escapeCSV(decant5),
      escapeCSV(decant10),
      escapeCSV(wholesale),
      escapeCSV(startingPrice)
    ];

    outLines.push(outRow.join(','));
  }

  fs.writeFileSync(CSV_PATH, outLines.join('\n'), 'utf8');
  console.log(`✔ Successfully updated ${CSV_PATH} with 2,078 retail selling prices!`);
}

updateCSV();
