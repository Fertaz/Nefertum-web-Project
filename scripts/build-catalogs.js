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
const { deriveStatsFromMetadata } = require('../src/data/fragranceStats.js');
const { parseCSV, mergeCatalogs } = require('./merge-catalogs-csv.js');

const UNIFIED_CSV_PATH = path.join(__dirname, '..', 'data', 'nerfertum_catalog_2026_unified.csv');

function classifyOriginTier(brand, rawCategory = '') {
  const b = (brand || '').toUpperCase();
  const c = (rawCategory || '').toUpperCase();

  if (c.includes('DESIGNER') || c.includes('HIGH-STREET') || c.includes('CELEBRITY')) return 'Original Designer';
  if (c.includes('NICHE') || c.includes('ORIGINAL LUXURY')) return 'Original Niche & Luxury';
  if (c.includes('DUPE') || c.includes('CLONE')) return 'Middle Eastern Dupe / Clone Houses';
  if (c.includes('ARABIAN') || c.includes('SAUDI') || c.includes('UAE') || c.includes('KUWAIT')) return 'Arabian / UAE & Saudi Luxury';

  const designerBrands = [
    'DIOR', 'CHRISTIAN DIOR', 'CHANEL', 'GUCCI', 'VERSACE', 'YVES SAINT LAURENT', 'YSL', 'GIORGIO ARMANI',
    'PRADA', 'AZZARO', 'BVLGARI', 'BURBERRY', 'CALVIN KLEIN', 'CAROLINA HERRERA', 'DAVIDOFF', 'DOLCE & GABBANA',
    'HUGO BOSS', 'ISSEY MIYAKE', 'JEAN PAUL GAULTIER', 'PACO RABANNE', 'SALVATORE FERRAGAMO', 'VIKTOR & ROLF',
    'HERMES', 'TOM FORD', 'CARTIER', 'COACH', 'RALPH LAUREN', 'LACOSTE', 'NARCISO RODRIGUEZ', 'MONTBLANC',
    'GIVENCHY', 'CHOPARD', 'VALENTINO', 'KENZO', 'MOSCHINO', 'MUGLER', 'DUNHILL', 'FERRARI', 'ZARA'
  ];
  if (designerBrands.some(db => b.includes(db))) return 'Original Designer';

  const nicheBrands = [
    'AMOUAGE', 'CREED', 'GUERLAIN', 'KILIAN', 'BY KILIAN', 'LALIQUE', 'MAISON FRANCIS KURKDJIAN', 'MANCERA',
    'MONTALE', 'NISHANE', 'ORTO PARISI', 'PARFUMS DE MARLY', 'ROJA', 'ROJA DOVE', 'ROJA PARFUMS', 'SERGE LUTENS',
    'THEODOROS KALOTINIS', 'UNIQUE\'E LUXURY', 'VAN CLEEF & ARPELS', 'XERJOFF', 'BYREDO', 'DIPTYQUE',
    'FREDERIC MALLE', 'PENHALIGON', 'INITIO', 'NASOMATTO', 'LE LABO', 'ATELIER DES ORS', 'MAISON MARGIELA',
    'TIZIANA TERENZI', 'SOSPIRO', 'CLIVE CHRISTIAN', 'ESSENTIAL PARFUMS', 'MAISON CRIVELLI'
  ];
  if (nicheBrands.some(nb => b.includes(nb))) return 'Original Niche & Luxury';

  const cloneBrands = [
    'AFNAN', 'ALBAIT ALDIMASHQI', 'ARMAF', 'EMIR', 'PARIS CORNER', 'FRAGRANCE WORLD', 'FRENCH AVENUE',
    'LATTAFA', 'MAISON ALHAMBRA', 'PARFUME.AE', 'ZIMAYA', 'MAISON ASRAR', 'RIIFFS', 'PENDORA', 'AMAZING CREATION'
  ];
  if (cloneBrands.some(cb => b.includes(cb))) return 'Middle Eastern Dupe / Clone Houses';

  return 'Arabian / UAE & Saudi Luxury';
}

async function buildAllCatalogs() {
  console.log('--- INGESTING SINGLE UNIFIED 2026 CATALOG CSV ---');

  if (!fs.existsSync(UNIFIED_CSV_PATH)) {
    console.log('Unified CSV not found, building from source datasets...');
    mergeCatalogs();
  }

  const csvContent = fs.readFileSync(UNIFIED_CSV_PATH, 'utf8');
  const allRows = parseCSV(csvContent);
  console.log(`Loaded ${allRows.length} rows from unified CSV`);

  const atelierList = [];
  const expressionsList = [];
  const curatedRawList = [];

  for (const r of allRows) {
    const sl = parseInt(r.catalog_id.replace(/\D/g, ''), 10);
    const range = r.range;

    if (range === 'atelier') {
      const cost6ml = r.price_6ml ? Number(r.price_6ml) : null;
      const cost30ml = r.price_30ml ? Number(r.price_30ml) : null;
      const cost50ml = r.price_50ml ? Number(r.price_50ml) : null;
      const cost100ml = r.price_100ml ? Number(r.price_100ml) : null;
      const costKg = r.price_kg ? Number(r.price_kg) : null;

      const wholesalePriceBdt = costKg ? roundToNearest(costKg * (1 + pricingConfig.expressions.wholesaleMarkup), 50) : null;
      const sellPrices = {
        '6ml': calculateAtelierSellPrice(cost6ml, '6ml'),
        '30ml': calculateAtelierSellPrice(cost30ml, '30ml'),
        '50ml': calculateAtelierSellPrice(cost50ml, '50ml'),
        '100ml': calculateAtelierSellPrice(cost100ml, '100ml')
      };

      const stats = deriveStatsFromMetadata({
        name: r.product_name,
        brand: 'Nerfertum Atelier',
        range: 'atelier',
        concentration: r.concentration,
        mainAccords: r.main_accords
      });

      atelierList.push({
        id: r.catalog_id,
        sl,
        name: r.product_name,
        brand: 'Nerfertum Atelier',
        range: 'atelier',
        rangeLabel: 'Atelier (Custom)',
        isInspired: false,
        inspiredType: 'none',
        originRegion: 'Bangladesh',
        gender: r.gender || 'Unisex',
        concentration: r.concentration || 'Pure Perfume Oil / Attar',
        originTier: 'Nerfertum Atelier',
        costs: {
          '6ml': cost6ml,
          '30ml': cost30ml,
          '50ml': cost50ml,
          '100ml': cost100ml,
          '1kg': costKg
        },
        sellPrices,
        wholesalePriceBdt,
        startingPrice: sellPrices['6ml'] || sellPrices['30ml'] || sellPrices['50ml'],
        stats,
        description: `Handcrafted in our Gulshan salon in Dhaka. Pure artisanal oil formulation featuring raw ${r.product_name} essence cold-macerated for exceptional longevity.`
      });
    } else if (range === 'expressions') {
      const cost6ml = r.price_6ml ? Number(r.price_6ml) : null;
      const cost30ml = r.price_30ml ? Number(r.price_30ml) : null;
      const cost50ml = r.price_50ml ? Number(r.price_50ml) : null;
      const cost100ml = r.price_100ml ? Number(r.price_100ml) : null;
      const costKg = r.price_kg ? Number(r.price_kg) : null;

      const wholesalePriceBdt = costKg ? roundToNearest(costKg * (1 + pricingConfig.expressions.wholesaleMarkup), 50) : null;
      const sellPrices = {
        '6ml': calculateExpressionSellPrice(cost6ml, '6ml'),
        '30ml': calculateExpressionSellPrice(cost30ml, '30ml'),
        '50ml': calculateExpressionSellPrice(cost50ml, '50ml'),
        '100ml': calculateExpressionSellPrice(cost100ml, '100ml')
      };

      const stats = deriveStatsFromMetadata({
        name: r.product_name,
        brand: r.brand,
        inspiredBy: r.inspired_by,
        range: 'expressions',
        concentration: r.concentration,
        mainAccords: r.main_accords
      });

      expressionsList.push({
        id: r.catalog_id,
        sl,
        name: r.product_name,
        brand: r.brand,
        inspiredBy: r.inspired_by,
        isInspired: true,
        inspiredType: 'bd_inspired',
        originRegion: 'Bangladesh',
        range: 'expressions',
        rangeLabel: 'Expressions (Inspired)',
        gender: r.gender || 'Unisex',
        concentration: r.concentration || 'Extrait de Parfum (30% Concentration)',
        originTier: 'Inspired Expression',
        costs: {
          '6ml': cost6ml,
          '30ml': cost30ml,
          '50ml': cost50ml,
          '100ml': cost100ml,
          '1kg': costKg
        },
        sellPrices,
        wholesalePriceBdt,
        startingPrice: sellPrices['6ml'] || sellPrices['30ml'] || sellPrices['50ml'],
        stats,
        description: `Nefertum Expressions high-fidelity artisanal interpretation inspired by ${r.brand}'s classic ${r.product_name}. Compounded with 30% pure perfume oil in Dhaka.`
      });
    } else if (range === 'curated') {
      const storeCost = r.store_price_bdt ? parseInt(r.store_price_bdt, 10) : null;
      const regCost = r.regular_price_bdt ? parseInt(r.regular_price_bdt, 10) : null;
      const bottleSizeMl = r.size_ml ? parseInt(r.size_ml, 10) : 100;
      const size = `${bottleSizeMl}ML`;
      const isTester = r.is_tester === 'true';
      const isMiniature = bottleSizeMl <= 20;
      const isInspired = r.is_inspired === 'yes';

      const originTier = classifyOriginTier(r.brand, r.category_origin);
      const tierKey = isMiniature ? 'Miniature / Travel (<=20ml)' : originTier;

      const sellPrice = calculateCuratedSellPrice(storeCost, { tier: tierKey, size, bottleSizeMl });
      const regularSellPrice = (regCost && regCost > storeCost)
        ? calculateCuratedRegularPrice(regCost, { tier: tierKey, size, bottleSizeMl })
        : null;

      let decants = null;
      if (sellPrice && bottleSizeMl >= 50 && bottleSizeMl <= 200) {
        decants = calculateDecantPrices(sellPrice, bottleSizeMl);
      }

      let edition = 'Full Presentation';
      if (isTester) edition = 'Tester Bottle';
      else if (isMiniature) edition = 'Miniature Dab / Travel';

      const baseTitle = r.product_name
        .replace(/\b(100ML|50ML|60ML|75ML|80ML|90ML|110ML|120ML|125ML|150ML|200ML|EDP|EDT|PARFUM|EXTRAIT DE PARFUM|EXTRAIT|TESTER|SET BOX|MINIATURE)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim() || r.product_name;

      const familyKey = (r.brand + '::' + baseTitle).toLowerCase().replace(/[^a-z0-9]/g, '');

      const stats = deriveStatsFromMetadata({
        name: r.product_name,
        brand: r.brand,
        inspiredBy: r.inspired_by,
        range: 'curated',
        concentration: r.concentration,
        mainAccords: r.main_accords
      });

      const description = isInspired
        ? `Authentic factory-sealed imported presentation from ${r.brand}. Acclaimed international interpretation inspired by ${r.inspired_by}. Sourced from authorized distributors.`
        : `100% genuine factory sealed ${r.product_name} by ${r.brand}. Sourced from authorized international distributors with authenticity guarantee.`;

      curatedRawList.push({
        id: r.catalog_id,
        sl,
        familyKey,
        rawName: r.product_name,
        name: r.product_name,
        brand: r.brand,
        inspiredBy: r.inspired_by || '',
        isInspired,
        inspiredType: r.inspired_type || (isInspired ? 'imported_clone' : 'none'),
        originRegion: 'Imported',
        categoryOrigin: r.category_origin || 'Authentic Import',
        originTier,
        size,
        bottleSizeMl,
        concentration: r.concentration || 'EDP',
        edition,
        hasTester: isTester,
        gender: r.gender || 'Unisex',
        range: 'curated',
        rangeLabel: 'Curated (Authentic)',
        costPriceBdt: storeCost,
        regularCostBdt: regCost,
        sellPriceBdt: sellPrice,
        regularPriceBdt: regularSellPrice,
        priceOnRequest: sellPrice === null,
        decantPrices: decants,
        startingPrice: decants ? decants['5ml'] : sellPrice,
        stats,
        description
      });
    }
  }

  // Variant grouping for Curated
  const familyMap = new Map();
  for (const item of curatedRawList) {
    if (!familyMap.has(item.familyKey)) {
      familyMap.set(item.familyKey, []);
    }
    familyMap.get(item.familyKey).push(item);
  }

  for (const item of curatedRawList) {
    const siblings = familyMap.get(item.familyKey) || [item];
    item.variants = siblings.map(s => ({
      id: s.id,
      edition: s.edition,
      size: s.size,
      bottleSizeMl: s.bottleSizeMl,
      concentration: s.concentration,
      price: s.sellPriceBdt,
      regularPrice: s.regularPriceBdt,
      hasDecants: !!s.decantPrices
    }));
    item.hasTesterAvailable = siblings.some(s => s.hasTester);
  }

  console.log(`Extracted Atelier SKUs: ${atelierList.length} (Expected: 75)`);
  console.log(`Extracted Expressions SKUs: ${expressionsList.length} (Expected: 564)`);
  console.log(`Extracted Curated SKUs: ${curatedRawList.length} (Expected: 1,439) across ${familyMap.size} families`);
  console.log(`Total SKUs Processed: ${atelierList.length + expressionsList.length + curatedRawList.length} (Expected: 2,078)`);

  // Write Data Artifacts
  const dataDir = path.join(__dirname, '..', 'src', 'data');
  fs.writeFileSync(path.join(dataDir, 'atelierCatalog.json'), JSON.stringify(atelierList, null, 2), 'utf8');
  fs.writeFileSync(path.join(dataDir, 'expressionsCatalog.json'), JSON.stringify(expressionsList, null, 2), 'utf8');
  fs.writeFileSync(path.join(dataDir, 'curatedCatalog.json'), JSON.stringify(curatedRawList, null, 2), 'utf8');

  fs.writeFileSync(path.join(dataDir, 'atelierCatalog.ts'), `export const atelierCatalog = ${JSON.stringify(atelierList, null, 2)} as const;\n`, 'utf8');
  fs.writeFileSync(path.join(dataDir, 'expressionsCatalog.ts'), `export const expressionsCatalog = ${JSON.stringify(expressionsList, null, 2)} as const;\n`, 'utf8');
  fs.writeFileSync(path.join(dataDir, 'curatedCatalog.ts'), `export const curatedCatalog = ${JSON.stringify(curatedRawList, null, 2)} as const;\n`, 'utf8');

  // BUILD PUBLIC SANITIZED CATALOG (ZERO COST PRICES, ZERO SUPPLIER NAMES)
  function sanitizeItem(item) {
    const { costs, costPriceBdt, regularCostBdt, sl, ...sanitized } = item;
    return sanitized;
  }

  const publicCatalog = {
    atelier: atelierList.map(sanitizeItem),
    expressions: expressionsList.map(sanitizeItem),
    curated: curatedRawList.map(sanitizeItem)
  };

  fs.writeFileSync(path.join(dataDir, 'publicCatalog.json'), JSON.stringify(publicCatalog), 'utf8');
  fs.writeFileSync(path.join(__dirname, '..', 'assets', 'publicCatalog.json'), JSON.stringify(publicCatalog), 'utf8');

  console.log('✔ All catalog data files and public sanitized catalog written successfully');
}

if (require.main === module) {
  buildAllCatalogs().catch(err => {
    console.error('Extraction failed:', err);
    process.exit(1);
  });
}

module.exports = { buildAllCatalogs };
