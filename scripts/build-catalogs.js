const fs = require('fs');
const path = require('path');
const { PDFParse } = require('pdf-parse');
const {
  calculateExpressionSellPrice,
  calculateAtelierSellPrice,
  calculateCuratedSellPrice,
  calculateCuratedRegularPrice,
  calculateDecantPrices,
  roundToNearest
} = require('../src/data/pricingConfig.js');
const { deriveStatsFromMetadata } = require('../src/data/fragranceStats.js');

const pFarhan = 'C:/Users/Fertaz.LAPTOP-0SRSTV72/.gemini/antigravity/brain/edc2a11d-e07e-43ce-a612-730f46169505/.user_uploaded/media_1795094834845_a8cbc1b9.pdf';
const pFragrantica = 'C:/Users/Fertaz.LAPTOP-0SRSTV72/.gemini/antigravity/brain/edc2a11d-e07e-43ce-a612-730f46169505/.user_uploaded/media_1795094825510_b0e291cf.pdf';

const FARHAN_BRANDS = [
  'ABDUL SAMAD AL QURAISHI', 'ABDUL SMAD AL QURAISHI', 'ABERCROMBIE & FITCH', 'ADIDAS', 'AFNAN', 'AHMED AL MAGHRIBI',
  'AHSAN', 'AJMAL', 'AL FARES', 'AL HARAMAIN', 'Al HARAMAIN', 'AL NUAIM', 'AL NAUIM', 'AL REHAB', 'AL WATANIAH',
  'ALEXANDRE.J', 'AMOUAGE', 'AMOUGE', 'ANFASIC DOKHOON', 'AQUOLINA', 'ARABIAN OUD', 'ARABIYAT', 'ARD AL ZAFRAN',
  'ARAMIS', 'ARIANA GRANDE', 'ARMAF', 'ATELIER DES ORS', 'ATTAR COLLECTION', 'AVRIL LAVIGNE', 'AXE', 'AZEEM OUD',
  'AZZARO', 'BATH & BODY WORKS', 'BEARDO', 'BILLIE EILISH', 'BLEND OUD', 'BOND NO.9 NEW YORK', 'BOND NO.9',
  'BRITNEY SPEARS', 'BURBERRY', 'BVLGARI', 'BYREDO', 'CACHAREL', 'CALVIN KLEIN', 'VINCE CAMUTO PERFUME', 'VINCE CAMUTO',
  'CAROLINA HERRERA', 'CAROLINA HERRER', 'CHANEL', 'CHARABOT', 'CHRISTIAN DIOR', 'CHOPARD', 'CLINIQUE', 'CLIVE CHRISTIAN',
  'CREED', 'CRISTIANO RONALDO', 'DAVID BECKHAM', 'DAVIDOFF', 'DEMETER FRAGRANCES', 'DENIM', 'DENVER', 'DIESEL',
  'DIPTYQUE', 'DKNY', 'DOLCE & GABBANA', 'DUNHILL', 'ELIE SAAB', 'ELIZABETH ARDEN', 'EMPER', 'ESTEE LAUDER',
  'EURO VALLEY', 'FABERGE', 'FARHAN', 'FERRARI', 'FOGG', 'FRANCK OLIVER', 'FREDERIC MALLE', 'GIARDINI DI TOSCANA',
  'GIORGIO ARMANI', 'GIVAUDAN', 'GIVENCHY', 'GLEN PERFUMES', 'GUCCI', 'GUERLAIN', 'GUY LAROCHE', 'HAMIL AL MUSK',
  'HAUTE FRAGRANCE COMPANY', 'HAVOC', 'HERMES', 'HUGO BOSS', 'IBRAHIM AL QURASHI', 'IBRAHEEM AL QURAISHI',
  'IMPERIAL', 'INITIO PARFUMS PRIVES', 'INTIO PARFUMS PRIVES', 'INITIO', 'ISSEY MIYAKE', 'ISSEY MEYAKE', 'JACQUES BOGART',
  'JAGUAR', 'JEAN PAUL GAULTIER', 'JENNIFER LOPEZ', 'JIMMY CHOO', 'JO MALONE LONDON', 'JO MALONE', 'JOHN PHILLIPS',
  'JOHN VARVATOS', 'JOVAN', 'JUICY COUTURE', 'JULIETTE HAS A GUN', 'KAMA SUTRA', 'KAYALI FRAGRANCES', 'KAYALI',
  'KENNETH COLE', 'KENZO', 'KILIAN', 'KILLAN', 'KORRES PERFUME', 'LACOSTE', 'LALIQUE', 'LANCOME', 'LAPIDUS',
  'LATTAFA', 'LE LABO', 'LILAS', 'LOMANI', 'LOREAL', 'LOUIS VUITTON', 'MAISON ALHAMBRA', 'MAISON ANTHONY MARMIN',
  'MAISON FRANCIS KURKDJIAN', 'MAISON MARGIELA', 'MAISON MARTIN MARGIELA', 'MANCERA', 'MANDARINA DUCK', 'MANE',
  'MARC JACOBS', 'MICHAEL KORS', 'MONTALE', 'MONTBLANC', 'MOSCHINO', 'MOSHINO', 'MUGLER', 'NARCISO RODRIGUEZ',
  'NASOMATTO', 'NAUTICA', 'NEMAT', 'NIKOS', 'NINA RICCI', 'NISHANE', 'NIVEA', 'OMAN LUXURY', 'ONE DIRECTION',
  'ORTO PARISI', 'OUD AL ANFAR', 'PACO RABBANE', 'PACO RABANNE', 'PARFUMS DE MARLY', 'PARIS HILTON', 'PENHALIGON\'S',
  'PENHALIGON', 'PRADA', 'PRINCE WAR', 'RALPH LAUREN', 'RAMON MONEGAL', 'RASASI', 'RAYHAAN', 'REMY LAYTOR', 'REVLON',
  'RIHANNA', 'RIYA', 'ROBERTO CAVALLI', 'ROGER & GALLET', 'ROJA DOVE', 'ROJA PARFUMS', 'ROYAL MIRAGE',
  'S MOHAMMAD AYUB MOHAMMAD YAQUB', 'S. H. KELKER', 'SAATTCO', 'SALVATORE FERRAGAMO', 'SHULTON COMPANY',
  'SOSPIRO', 'ST. LOUIS', 'SURATTI', 'SURRATI', 'SWISS ARABIAN', 'SYMRISE', 'TABAC', 'THOMAS KOSMALA',
  'TIZIANA TERENZI', 'TOM FORD', 'TOMMY HILFIGER', 'VALENTINO', 'VEMONT', 'VERSACE', 'VICTOR & ROLF',
  'VICTORIA’S SECRET', 'VICTORIA’S SECRECT', 'VICTORIA’S SECTRET', 'VICTORIA\'S SECRET', 'VICTORINOX SWISS ARMY',
  'VIKTOR & ROLF', 'VINA FRAGRANCE', 'WILD STONE', 'WILDSTONE', 'XERJOFF', 'YARDLEY LONDON', 'YARDLEY',
  'YVES SAINT LAURENT', 'YVES SAINT'
];
FARHAN_BRANDS.sort((a, b) => b.length - a.length);

function toTitleCase(str) {
  if (!str) return '';
  return str.toLowerCase().replace(/(?:^|\s|-|\/|\()\b\w/g, c => c.toUpperCase());
}

function cleanBrandName(rawBrand) {
  let b = rawBrand.trim().toUpperCase();
  if (b === 'AMOUGE') return 'Amouage';
  if (b === 'INTIO PARFUMS PRIVES') return 'Initio Parfums Prives';
  if (b === 'ISSEY MEYAKE') return 'Issey Miyake';
  if (b === 'KILLAN') return 'Kilian';
  if (b === 'MOSHINO') return 'Moschino';
  if (b === 'PACO RABBANE') return 'Paco Rabanne';
  if (b === 'CAROLINA HERRER') return 'Carolina Herrera';
  if (b === 'Al HARAMAIN' || b === 'AL HARAMAIN') return 'Al Haramain';
  if (b === 'AL NAUIM' || b === 'AL NUAIM') return 'Al Nuaim';
  if (b === 'ABDUL SMAD AL QURAISHI' || b === 'ABDUL SAMAD AL QURAISHI') return 'Abdul Samad Al Qurashi';
  if (b === 'IBRAHEEM AL QURAISHI' || b === 'IBRAHIM AL QURASHI') return 'Ibrahim Al Qurashi';
  if (b === 'ROJA DOVE' || b === 'ROJA PARFUMS') return 'Roja Parfums';
  if (b === 'YVES SAINT' || b === 'YVES SAINT LAURENT') return 'Yves Saint Laurent';
  if (b === 'WILDSTONE' || b === 'WILD STONE') return 'Wild Stone';
  if (b.startsWith('VICTORIA')) return "Victoria's Secret";
  if (b === 'VICTOR & ROLF' || b === 'VIKTOR & ROLF') return 'Viktor & Rolf';
  if (b === 'S. H. KELKER') return 'S. H. Kelkar';
  if (b === 'SURATTI' || b === 'SURRATI') return 'Surrati';
  if (b === 'FARHAN') return 'Nerfertum Atelier';
  return toTitleCase(rawBrand);
}

function getGenderHint(name) {
  const n = name.toUpperCase();
  if (/\b(WOMEN|WOMAN|FEMME|HER|LADY|GIRL|SHE)\b/.test(n)) return 'Women';
  if (/\b(MEN|MAN|HOMME|HIM|BOY|POUR HOMME)\b/.test(n)) return 'Men';
  return 'Unisex';
}

function classifyOriginTier(brand, rawCategory = '') {
  const b = (brand || '').toUpperCase();
  const c = (rawCategory || '').toUpperCase();

  if (c.includes('DESIGNER')) return 'Original Designer';
  if (c.includes('NICHE')) return 'Original Niche & Luxury';
  if (c.includes('SAUDI DUPE') || c.includes('MIDDLE EASTERN DUPE') || c.includes('CLONE')) return 'Middle Eastern Dupe / Clone Houses';
  if (c.includes('ARABIAN') || c.includes('SAUDI LUXURY') || c.includes('UAE')) return 'Arabian / UAE & Saudi Luxury';

  // Fallback by brand
  const designerBrands = [
    'DIOR', 'CHRISTIAN DIOR', 'CHANEL', 'GUCCI', 'VERSACE', 'YVES SAINT LAURENT', 'YSL', 'GIORGIO ARMANI',
    'PRADA', 'AZZARO', 'BVLGARI', 'BURBERRY', 'CALVIN KLEIN', 'CAROLINA HERRERA', 'DAVIDOFF', 'DOLCE & GABBANA',
    'HUGO BOSS', 'ISSEY MIYAKE', 'JEAN PAUL GAULTIER', 'PACO RABANNE', 'SALVATORE FERRAGAMO', 'VIKTOR & ROLF',
    'HERMES', 'TOM FORD', 'CARTIER', 'COACH', 'RALPH LAUREN', 'LACOSTE', 'NARCISO RODRIGUEZ', 'MONTBLANC',
    'GIVENCHY', 'CHOPARD', 'VALENTINO', 'KENZO', 'MOSCHINO', 'MUGLER', 'DUNHILL', 'FERRARI'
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
  console.log('--- EXTRACTING AND BUILDING NEFERTUM 2026 CATALOG ARCHITECTURE ---');

  // ================= 1. PARSE FARHAN PDF =================
  const bufFarhan = fs.readFileSync(pFarhan);
  const parserFarhan = new PDFParse({ data: bufFarhan });
  const farhanRes = await parserFarhan.getText();
  let ftFarhan = farhanRes.pages.map(p => p.text).join('\n');

  const reFarhan = /(\n|^)\s*(\d+)\.\s+/g;
  let matchesFarhan = [];
  let m;
  while ((m = reFarhan.exec(ftFarhan)) !== null) {
    matchesFarhan.push({ sl: parseInt(m[2]), index: m.index, matchLen: m[0].length });
  }
  console.log(`Farhan PDF: found ${matchesFarhan.length} items`);

  let expressionsList = [];
  let atelierList = [];

  for (let i = 0; i < matchesFarhan.length; i++) {
    const sl = matchesFarhan[i].sl;
    const start = matchesFarhan[i].index + matchesFarhan[i].matchLen;
    const end = (i + 1 < matchesFarhan.length) ? matchesFarhan[i + 1].index : ftFarhan.length;
    let block = ftFarhan.slice(start, end).replace(/-- \d+ of \d+ --/g, '').replace(/SL\.\s*NO\..*?PRICE\s*KG/gs, '').trim();
    let cleanBlock = block.replace(/\s+/g, ' ');
    const priceMatch = cleanBlock.match(/(\d+(?:\s+\d+){3,5})$/);
    let textPart = cleanBlock;
    let rawPrices = [];
    if (priceMatch) {
      rawPrices = priceMatch[1].split(/\s+/).map(Number);
      textPart = cleanBlock.slice(0, -priceMatch[0].length).trim();
    }

    let foundBrand = null;
    let prodNameRaw = textPart;
    for (const b of FARHAN_BRANDS) {
      if (textPart.toUpperCase().endsWith(b.toUpperCase())) {
        foundBrand = b;
        prodNameRaw = textPart.slice(0, -b.length).trim();
        break;
      }
    }

    const cost6ml = rawPrices[0] || null;
    const cost30ml = rawPrices[1] || null;
    const cost50ml = rawPrices[2] || null;
    const cost100ml = rawPrices[3] || null;
    const costKg = rawPrices[4] || null;

    // Is it FARHAN branded? Rows 234-308
    const isFarhanBranded = (sl >= 234 && sl <= 308) || (foundBrand && foundBrand.toUpperCase() === 'FARHAN');

    if (isFarhanBranded) {
      // ATELIER (CUSTOM)
      const name = toTitleCase(prodNameRaw);
      const sellPrices = {
        '6ml': calculateAtelierSellPrice(cost6ml, '6ml'),
        '30ml': calculateAtelierSellPrice(cost30ml, '30ml'),
        '50ml': calculateAtelierSellPrice(cost50ml, '50ml'),
        '100ml': calculateAtelierSellPrice(cost100ml, '100ml')
      };
      const stats = deriveStatsFromMetadata({ name, brand: 'Nerfertum Atelier', range: 'atelier', concentration: 'Pure Perfume Oil / Attar' });
      atelierList.push({
        id: `NAT-${String(sl).padStart(3, '0')}`,
        sl,
        name,
        brand: 'Nerfertum Atelier',
        range: 'atelier',
        rangeLabel: 'Atelier (Custom)',
        gender: getGenderHint(name),
        concentration: 'Pure Perfume Oil / Attar',
        originTier: 'Nerfertum Atelier',
        costs: {
          '6ml': cost6ml,
          '30ml': cost30ml,
          '50ml': cost50ml,
          '100ml': cost100ml,
          '1kg': costKg
        },
        sellPrices,
        startingPrice: sellPrices['6ml'] || sellPrices['30ml'] || sellPrices['50ml'],
        stats,
        description: `Handcrafted in our Gulshan salon in Dhaka. Pure artisanal oil formulation featuring raw ${name} essence cold-macerated for exceptional longevity.`
      });
    } else {
      // EXPRESSIONS (INSPIRED)
      const name = toTitleCase(prodNameRaw);
      const cleanBrand = cleanBrandName(foundBrand || 'Classic Perfumery');
      const sellPrices = {
        '6ml': calculateExpressionSellPrice(cost6ml, '6ml'),
        '30ml': calculateExpressionSellPrice(cost30ml, '30ml'),
        '50ml': calculateExpressionSellPrice(cost50ml, '50ml'),
        '100ml': calculateExpressionSellPrice(cost100ml, '100ml')
      };
      const stats = deriveStatsFromMetadata({ name, brand: cleanBrand, inspiredBy: cleanBrand, range: 'expressions', concentration: 'Extrait de Parfum' });
      expressionsList.push({
        id: `NEX-${String(sl).padStart(3, '0')}`,
        sl,
        name,
        brand: cleanBrand,
        inspiredBy: cleanBrand,
        range: 'expressions',
        rangeLabel: 'Expressions (Inspired)',
        gender: getGenderHint(name),
        concentration: 'Extrait de Parfum (30% Concentration)',
        originTier: 'Inspired Expression',
        costs: {
          '6ml': cost6ml,
          '30ml': cost30ml,
          '50ml': cost50ml,
          '100ml': cost100ml,
          '1kg': costKg
        },
        sellPrices,
        startingPrice: sellPrices['6ml'] || sellPrices['30ml'] || sellPrices['50ml'],
        stats,
        description: `Nefertum Expressions high-fidelity artisanal interpretation inspired by ${cleanBrand}'s classic ${name}. Compounded with 30% pure perfume oil in Dhaka.`
      });
    }
  }

  console.log(`Extracted Atelier SKUs: ${atelierList.length} (Expected: 75)`);
  console.log(`Extracted Expressions SKUs: ${expressionsList.length} (Expected: 564)`);

  // ================= 2. PARSE FRAGRANTICA BD PDF =================
  const bufFragrantica = fs.readFileSync(pFragrantica);
  const parserFragrantica = new PDFParse({ data: bufFragrantica });
  const fragRes = await parserFragrantica.getText();
  let ftFrag = fragRes.pages.map(p => p.text).join('\n');
  ftFrag = ftFrag.replace(/\d+\/\d+\/\d+,\s*\d+:\d+\s*[AP]M\s*FRAGRANTICA BANGLADESH BRAND LIST \d+\s*\d*/gi, '');
  ftFrag = ftFrag.replace(/FRAGRANTICA BANGLADESH BRAND LIST 2026/gi, '');
  ftFrag = ftFrag.replace(/SL\.\s*NO\.\s*PRODUCT NAME.*?STORE\s*PRICE\s*\(BDT\)/gis, '');

  const reFrag = /(\n|^)\s*(\d+)\.\s+/g;
  let matchesFrag = [];
  while ((m = reFrag.exec(ftFrag)) !== null) {
    matchesFrag.push({ sl: parseInt(m[2]), index: m.index, matchLen: m[0].length });
  }
  console.log(`Fragrantica BD PDF: found ${matchesFrag.length} items`);

  let curatedList = [];

  for (let i = 0; i < matchesFrag.length; i++) {
    const sl = matchesFrag[i].sl;
    const start = matchesFrag[i].index + matchesFrag[i].matchLen;
    const end = (i + 1 < matchesFrag.length) ? matchesFrag[i + 1].index : ftFrag.length;
    let block = ftFrag.slice(start, end).replace(/-- \d+ of \d+ --/g, '').trim();
    let line = block.replace(/\n/g, ' ').replace(/\s+/g, ' ');

    let regCost = null, storeCost = null;
    const priceEnd = line.match(/(?:([\d,]+)\s*৳|-)\s+(?:([\d,]+)\s*৳|-)$/);
    if (priceEnd) {
      regCost = priceEnd[1] ? parseInt(priceEnd[1].replace(/,/g, '')) : null;
      storeCost = priceEnd[2] ? parseInt(priceEnd[2].replace(/,/g, '')) : null;
      line = line.slice(0, -priceEnd[0].length).trim();
    } else {
      const singlePrice = line.match(/([\d,]+)\s*৳$/);
      if (singlePrice) {
        storeCost = parseInt(singlePrice[1].replace(/,/g, ''));
        regCost = storeCost;
        line = line.slice(0, -singlePrice[0].length).trim();
      }
    }

    const tabs = block.split('\t').map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
    let name = '', brand = '', originRaw = '', size = '', type = '';
    if (tabs.length >= 5) {
      name = tabs[0];
      brand = tabs[1];
      originRaw = tabs[2];
      size = tabs[3];
      type = tabs[4];
    } else {
      // Fallback extraction
      const sizeMatch = line.match(/\b(\d+(?:\.\d+)?\s*(?:ML|G)|TESTER|SET BOX|MINIATURE)\b/i);
      size = sizeMatch ? sizeMatch[0] : '100ML';
      const typeMatch = line.match(/\b(EXTRAIT DE PARFUM|EXTRAIT|EDP|EDT|PARFUM|EDC|COLOGNE|BODY MIST|SET BOX)\b/i);
      type = typeMatch ? typeMatch[0] : 'EDP';
      name = line;
      brand = 'Authentic Fragrance';
      originRaw = 'Authentic';
    }

    // Clean up size in ML
    let bottleSizeMl = 100;
    const mlNumMatch = size.match(/(\d+)\s*ML/i);
    if (mlNumMatch) bottleSizeMl = parseInt(mlNumMatch[1]);

    const originTier = classifyOriginTier(brand, originRaw);
    const sellPrice = calculateCuratedSellPrice(storeCost);
    const regularSellPrice = (regCost && regCost > storeCost) ? calculateCuratedRegularPrice(regCost) : null;
    
    // Auto-generate decants if bottle is 50ml - 200ml and has sellPrice
    let decants = null;
    if (sellPrice && bottleSizeMl >= 50 && bottleSizeMl <= 200) {
      decants = calculateDecantPrices(sellPrice, bottleSizeMl);
    }

    // Format & edition detection
    const isTester = /TESTER/i.test(name) || /TESTER/i.test(size);
    const isMiniature = /MINIATURE/i.test(name) || /MINIATURE/i.test(size) || bottleSizeMl <= 15;
    const isSetBox = /SET BOX/i.test(name) || /SET BOX/i.test(size) || /GIFT SET/i.test(name);
    let edition = 'Full Presentation';
    if (isTester) edition = 'Tester Bottle';
    else if (isSetBox) edition = 'Gift Set / Box';
    else if (isMiniature) edition = 'Miniature Dab / Travel';

    const cleanTitle = toTitleCase(name.replace(/\b(100ML|50ML|75ML|90ML|125ML|150ML|200ML|EDP|EDT|PARFUM|EXTRAIT)\b/gi, '').replace(/\s+/g, ' ').trim());
    const stats = deriveStatsFromMetadata({
      name: cleanTitle || name,
      brand: cleanBrandName(brand),
      range: 'curated',
      concentration: type
    });

    curatedList.push({
      id: `NCU-${String(sl).padStart(4, '0')}`,
      sl,
      rawName: name,
      name: cleanTitle || toTitleCase(name),
      brand: cleanBrandName(brand),
      categoryOrigin: originRaw,
      originTier,
      size,
      bottleSizeMl,
      concentration: type.toUpperCase() || 'EDP',
      edition,
      hasTester: isTester,
      gender: getGenderHint(name),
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
      description: `100% genuine factory sealed ${cleanTitle || name} by ${cleanBrandName(brand)}. Sourced from authorized Middle Eastern and European distributors with authenticity guarantee.`
    });
  }

  console.log(`Extracted Curated SKUs: ${curatedList.length} (Expected: 1,439)`);

  // Write out internal modular JSON files (contains costPriceBdt for data layer & admin)
  const dataDir = path.join(__dirname, '..', 'src', 'data');
  fs.writeFileSync(path.join(dataDir, 'atelierCatalog.json'), JSON.stringify(atelierList, null, 2), 'utf8');
  fs.writeFileSync(path.join(dataDir, 'expressionsCatalog.json'), JSON.stringify(expressionsList, null, 2), 'utf8');
  fs.writeFileSync(path.join(dataDir, 'curatedCatalog.json'), JSON.stringify(curatedList, null, 2), 'utf8');

  // Also write TypeScript equivalents (.ts)
  fs.writeFileSync(path.join(dataDir, 'atelierCatalog.ts'), `export const atelierCatalog = ${JSON.stringify(atelierList, null, 2)} as const;\n`, 'utf8');
  fs.writeFileSync(path.join(dataDir, 'expressionsCatalog.ts'), `export const expressionsCatalog = ${JSON.stringify(expressionsList, null, 2)} as const;\n`, 'utf8');
  fs.writeFileSync(path.join(dataDir, 'curatedCatalog.ts'), `export const curatedCatalog = ${JSON.stringify(curatedList, null, 2)} as const;\n`, 'utf8');

  // BUILD PUBLIC SANITIZED CATALOG (ZERO COST PRICES, ZERO SUPPLIER NAMES)
  function sanitizeItem(item) {
    const { costs, costPriceBdt, regularCostBdt, sl, ...sanitized } = item;
    return sanitized;
  }

  const publicCatalog = {
    atelier: atelierList.map(sanitizeItem),
    expressions: expressionsList.map(sanitizeItem),
    curated: curatedList.map(sanitizeItem)
  };

  fs.writeFileSync(path.join(dataDir, 'publicCatalog.json'), JSON.stringify(publicCatalog), 'utf8');
  fs.writeFileSync(path.join(__dirname, '..', 'assets', 'publicCatalog.json'), JSON.stringify(publicCatalog), 'utf8');

  console.log('✔ All catalog data files and public sanitized catalog written successfully');
}

buildAllCatalogs().catch(err => {
  console.error('Extraction failed:', err);
  process.exit(1);
});
