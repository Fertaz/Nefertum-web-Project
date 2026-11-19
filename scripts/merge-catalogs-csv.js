const fs = require('fs');
const path = require('path');

const FARHAN_CSV_PATH = 'c:/Users/Fertaz.LAPTOP-0SRSTV72/.gemini/antigravity/scratch/farhan_perfumes/farhan_perfumes_2026.csv';
const FRAGRANTICA_CSV_PATH = 'c:/Users/Fertaz.LAPTOP-0SRSTV72/.gemini/antigravity/scratch/fragrantica_bangladesh/fragrantica_bangladesh_2026_cleaned.csv';
const OUTPUT_CSV_PATH = path.join(__dirname, '..', 'data', 'nerfertum_catalog_2026_unified.csv');

function parseCSVLine(text) {
  let row = [''];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') {
        row[row.length - 1] += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      row.push('');
    } else {
      row[row.length - 1] += c;
    }
  }
  return row;
}

function parseCSV(content) {
  const lines = content.split(/\r?\n/).filter(l => l.trim().length > 0);
  const headers = parseCSVLine(lines[0]).map(h => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseCSVLine(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] !== undefined ? vals[idx].trim() : '';
    });
    rows.push(obj);
  }
  return rows;
}

function escapeCSV(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).trim();
  if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function toTitleCase(str) {
  if (!str) return '';
  return str.toLowerCase().replace(/(?:^|\s|-|\/|\()\b\w/g, c => c.toUpperCase());
}

function cleanBrandName(rawBrand) {
  if (!rawBrand) return 'Authentic House';
  let b = rawBrand.trim().toUpperCase();
  if (b.startsWith('WOMEN ') || b.startsWith('MAN ')) b = b.replace(/^(WOMEN|MAN)\s+/, '');
  if (b === 'AMOUGE') return 'Amouage';
  if (b === 'INTIO PARFUMS PRIVES' || b === 'INITIO') return 'Initio Parfums Prives';
  if (b === 'ISSEY MEYAKE') return 'Issey Miyake';
  if (b === 'KILLAN' || b === 'BY KILIAN') return 'Kilian';
  if (b === 'MOSHINO') return 'Moschino';
  if (b === 'PACO RABBANE') return 'Paco Rabanne';
  if (b === 'CAROLINA HERRER') return 'Carolina Herrera';
  if (b === 'Al HARAMAIN' || b === 'AL HARAMAIN') return 'Al Haramain';
  if (b === 'AL NAUIM' || b === 'AL NUAIM') return 'Al Nuaim';
  if (b === 'ABDUL SMAD AL QURAISHI' || b === 'ABDUL SAMAD AL QURAISHI') return 'Abdul Samad Al Qurashi';
  if (b === 'IBRAHEEM AL QURAISHI' || b === 'IBRAHIM AL QURASHI' || b === 'IBRAHEEM AL.QURASHI') return 'Ibrahim Al Qurashi';
  if (b === 'ROJA DOVE' || b === 'ROJA PARFUMS' || b === 'ROJA') return 'Roja Parfums';
  if (b === 'YVES SAINT' || b === 'YVES SAINT LAURENT' || b === 'YSL') return 'Yves Saint Laurent';
  if (b === 'WILDSTONE' || b === 'WILD STONE') return 'Wild Stone';
  if (b.startsWith('VICTORIA')) return "Victoria's Secret";
  if (b === 'VICTOR & ROLF' || b === 'VIKTOR & ROLF') return 'Viktor & Rolf';
  if (b === 'S. H. KELKER') return 'S. H. Kelkar';
  if (b === 'SURATTI' || b === 'SURRATI') return 'Surrati';
  if (b === 'PARFUM.AE' || b === 'PARFUME.AE') return 'Parfume.ae';
  if (b === 'PENDORA' || b === 'PENDORA SCENTS') return 'Pendora Scents';
  if (b === 'UNIQUE LUXURY' || b === "UNIQUE'E LUXURY") return "Unique'e Luxury";
  if (b === 'FARHAN') return 'Nerfertum Atelier';
  return toTitleCase(rawBrand);
}

function mergeCatalogs() {
  console.log('--- MERGING 2026 PERFUME CATALOGS INTO SINGLE UNIFIED CSV ---');

  if (!fs.existsSync(FARHAN_CSV_PATH)) {
    throw new Error(`Farhan CSV not found at: ${FARHAN_CSV_PATH}`);
  }
  if (!fs.existsSync(FRAGRANTICA_CSV_PATH)) {
    throw new Error(`Fragrantica CSV not found at: ${FRAGRANTICA_CSV_PATH}`);
  }

  const farhanRaw = fs.readFileSync(FARHAN_CSV_PATH, 'utf8');
  const fragranticaRaw = fs.readFileSync(FRAGRANTICA_CSV_PATH, 'utf8');

  const farhanRows = parseCSV(farhanRaw);
  const fragranticaRows = parseCSV(fragranticaRaw);

  console.log(`Read ${farhanRows.length} rows from Farhan CSV`);
  console.log(`Read ${fragranticaRows.length} rows from Fragrantica BD CSV`);

  const unifiedRows = [];
  const idSet = new Set();

  let counts = {
    bd_inspired: 0,
    atelier: 0,
    imported_clone: 0,
    imported_authentic: 0,
    total_inspired_yes: 0,
    total_inspired_no: 0,
    origin_bd: 0,
    origin_imported: 0
  };

  // 1. Process Farhan Perfumes (BD Origin: 564 Expressions + 75 Atelier)
  for (const r of farhanRows) {
    const sl = parseInt(r.sl_no, 10);
    const isFarhanAtelier = r.inspired_brand && r.inspired_brand.toUpperCase() === 'FARHAN';

    let item = {};
    if (isFarhanAtelier) {
      // Atelier (Custom House Originals from BD)
      item.catalog_id = `NAT-${String(sl).padStart(3, '0')}`;
      item.product_name = toTitleCase(r.product_name);
      item.brand = 'Nerfertum Atelier';
      item.is_inspired = 'no';
      item.inspired_type = 'none';
      item.origin_region = 'Bangladesh';
      item.inspired_by = '';
      item.range = 'atelier';
      item.range_label = 'Atelier (Custom)';
      item.gender = r.gender || 'Unisex';
      item.category_origin = 'Nerfertum Atelier';
      item.concentration = 'Pure Perfume Oil / Attar';
      item.size_ml = '50';
      item.is_tester = 'false';
      item.main_accords = r.main_accords || '';
      item.price_6ml = r.price_6ml || '';
      item.price_30ml = r.price_30ml || '';
      item.price_50ml = r.price_50ml || '';
      item.price_100ml = r.price_100ml || '';
      item.price_kg = r.price_kg || '';
      item.store_price_bdt = '';
      item.regular_price_bdt = '';

      counts.atelier++;
      counts.total_inspired_no++;
      counts.origin_bd++;
    } else {
      // Expressions (Handcrafted BD Artisanal Oil Interpretations)
      const cleanBrand = cleanBrandName(r.inspired_brand || 'Classic Perfumery');
      item.catalog_id = `NEX-${String(sl).padStart(3, '0')}`;
      item.product_name = toTitleCase(r.product_name);
      item.brand = cleanBrand;
      item.is_inspired = 'yes';
      item.inspired_type = 'bd_inspired';
      item.origin_region = 'Bangladesh';
      item.inspired_by = cleanBrand;
      item.range = 'expressions';
      item.range_label = 'Expressions (Inspired)';
      item.gender = r.gender || 'Unisex';
      item.category_origin = 'Inspired Expression';
      item.concentration = 'Extrait de Parfum (30% Concentration)';
      item.size_ml = '50';
      item.is_tester = 'false';
      item.main_accords = r.main_accords || '';
      item.price_6ml = r.price_6ml || '';
      item.price_30ml = r.price_30ml || '';
      item.price_50ml = r.price_50ml || '';
      item.price_100ml = r.price_100ml || '';
      item.price_kg = r.price_kg || '';
      item.store_price_bdt = '';
      item.regular_price_bdt = '';

      counts.bd_inspired++;
      counts.total_inspired_yes++;
      counts.origin_bd++;
    }

    if (idSet.has(item.catalog_id)) {
      throw new Error(`Duplicate catalog_id generated: ${item.catalog_id}`);
    }
    idSet.add(item.catalog_id);
    unifiedRows.push(item);
  }

  // 2. Process Fragrantica BD (Imported Origin: 572 Clones + 867 Authentic)
  for (const r of fragranticaRows) {
    const sl = parseInt(r.sl_no, 10);
    const cleanBrand = cleanBrandName(r.brand);
    const hasInspired = r.inspired_by && r.inspired_by.trim().length > 0;

    const item = {
      catalog_id: `NCU-${String(sl).padStart(4, '0')}`,
      product_name: toTitleCase(r.product_name),
      brand: cleanBrand,
      is_inspired: hasInspired ? 'yes' : 'no',
      inspired_type: hasInspired ? 'imported_clone' : 'none',
      origin_region: 'Imported',
      inspired_by: hasInspired ? r.inspired_by.trim() : '',
      range: 'curated',
      range_label: 'Curated (Authentic)',
      gender: r.gender || 'Unisex',
      category_origin: r.category_origin || 'Authentic Import',
      concentration: r.concentration || 'EDP',
      size_ml: r.size_ml || '100',
      is_tester: (r.is_tester === 'true' || r.is_tester === true) ? 'true' : 'false',
      main_accords: r.main_accords || '',
      price_6ml: '',
      price_30ml: '',
      price_50ml: '',
      price_100ml: '',
      price_kg: '',
      store_price_bdt: r.store_price_bdt || '',
      regular_price_bdt: r.regular_price_bdt || ''
    };

    if (hasInspired) {
      counts.imported_clone++;
      counts.total_inspired_yes++;
    } else {
      counts.imported_authentic++;
      counts.total_inspired_no++;
    }
    counts.origin_imported++;

    if (idSet.has(item.catalog_id)) {
      throw new Error(`Duplicate catalog_id generated: ${item.catalog_id}`);
    }
    idSet.add(item.catalog_id);
    unifiedRows.push(item);
  }

  // Schema header definitions
  const headers = [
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
    'price_6ml',
    'price_30ml',
    'price_50ml',
    'price_100ml',
    'price_kg',
    'store_price_bdt',
    'regular_price_bdt'
  ];

  const csvLines = [headers.join(',')];
  for (const r of unifiedRows) {
    const line = headers.map(h => escapeCSV(r[h])).join(',');
    csvLines.push(line);
  }

  // Ensure data directory exists
  const outDir = path.dirname(OUTPUT_CSV_PATH);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  fs.writeFileSync(OUTPUT_CSV_PATH, csvLines.join('\n'), 'utf8');

  console.log(`\n✔ Master Unified CSV written to: ${OUTPUT_CSV_PATH}`);
  console.log('--- VALIDATION SUMMARY ---');
  console.log(`Total SKUs: ${unifiedRows.length} (Expected: 2,078)`);
  console.log(`- BD Handcrafted Inspired (NEX): ${counts.bd_inspired} (Expected: 564)`);
  console.log(`- BD House Atelier (NAT):        ${counts.atelier} (Expected: 75)`);
  console.log(`- Imported Clones/Dupes (NCU):   ${counts.imported_clone} (Expected: 572)`);
  console.log(`- Imported Authentic (NCU):      ${counts.imported_authentic} (Expected: 867)`);
  console.log(`Total is_inspired = 'yes':       ${counts.total_inspired_yes} (Expected: 1,136)`);
  console.log(`Total is_inspired = 'no':        ${counts.total_inspired_no} (Expected: 942)`);
  console.log(`Total Bangladesh Origin:         ${counts.origin_bd} (Expected: 639)`);
  console.log(`Total Imported Origin:           ${counts.origin_imported} (Expected: 1,439)`);

  // Assertions
  if (unifiedRows.length !== 2078) throw new Error(`Row count mismatch: got ${unifiedRows.length}, expected 2078`);
  if (counts.bd_inspired !== 564) throw new Error(`BD inspired count mismatch: got ${counts.bd_inspired}, expected 564`);
  if (counts.atelier !== 75) throw new Error(`Atelier count mismatch: got ${counts.atelier}, expected 75`);
  if (counts.imported_clone !== 572) throw new Error(`Imported clone count mismatch: got ${counts.imported_clone}, expected 572`);
  if (counts.imported_authentic !== 867) throw new Error(`Imported authentic count mismatch: got ${counts.imported_authentic}, expected 867`);
  if (counts.total_inspired_yes !== 1136) throw new Error(`Inspired yes count mismatch: got ${counts.total_inspired_yes}, expected 1136`);
  if (counts.total_inspired_no !== 942) throw new Error(`Inspired no count mismatch: got ${counts.total_inspired_no}, expected 942`);
  if (idSet.size !== 2078) throw new Error(`Unique ID count mismatch: got ${idSet.size}, expected 2078`);

  console.log('✔ All 8 validation assertions passed 100%!');
}

if (require.main === module) {
  try {
    mergeCatalogs();
  } catch (err) {
    console.error('❌ Merge error:', err);
    process.exit(1);
  }
}

module.exports = { mergeCatalogs, parseCSV, parseCSVLine, escapeCSV };
