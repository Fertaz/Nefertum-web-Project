import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  SHEET_HEADERS,
  extractSpreadsheetId,
  quoteSheetTab,
  parsePriceValue,
  normalizeRangeValue,
  parseSheetRowsToCatalog,
  serializeCatalogToSheetRows,
  buildSinglePerfumeRow
} from '../src/sheets/parser.ts';

describe('Google Sheets Perfume List Parser & Serializer', () => {
  it('extracts spreadsheet IDs from full Google Sheets URLs and raw IDs', () => {
    assert.equal(
      extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'),
      '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
    );
    assert.equal(
      extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
      '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
    );
    assert.equal(extractSpreadsheetId(''), null);
    assert.equal(extractSpreadsheetId('https://example.com/not-a-sheet'), null);
  });

  it('safely quotes and escapes worksheet tab names for A1 ranges', () => {
    assert.equal(quoteSheetTab('Perfume List'), "'Perfume List'");
    assert.equal(quoteSheetTab("Dhaka's 2026 Catalog"), "'Dhaka''s 2026 Catalog'");
    assert.equal(quoteSheetTab(''), "'Sheet'");
  });

  it('parses flexible BDT currency values into integers', () => {
    assert.equal(parsePriceValue('৳ 1,250'), 1250);
    assert.equal(parsePriceValue('BDT 950'), 950);
    assert.equal(parsePriceValue('300 tk'), 300);
    assert.equal(parsePriceValue(2400.4), 2400);
    assert.equal(parsePriceValue('Price on Request'), null);
    assert.equal(parsePriceValue(''), null);
  });

  it('normalizes NEFERTUM catalog ranges accurately', () => {
    assert.equal(normalizeRangeValue('Atelier (Custom)'), 'atelier');
    assert.equal(normalizeRangeValue('Pure Attar Oil'), 'atelier');
    assert.equal(normalizeRangeValue('Expressions (Inspired)'), 'expressions');
    assert.equal(normalizeRangeValue('Authentic Niche'), 'curated');
    assert.equal(normalizeRangeValue('', 'Creed Aventus'), 'expressions');
  });

  it('parses flexible header spreadsheets into complete NEFERTUM catalog objects', () => {
    const rows = [
      ['SKU', 'Perfume Name', 'House', 'Inspired By', 'Collection', 'Gender', '6ml', '50ml', '100ml', 'Main Accords', 'Description'],
      ['NAT-01', 'Royal Blue Lotus', 'Nefertum Atelier', '', 'Atelier', 'Unisex', '৳ 250', '৳ 950', '৳ 1,700', 'Floral, Aquatic, Amber', 'Sacred lotus extrait'],
      ['NEX-02', 'Sultan of Oud', 'Nefertum Expressions', 'Dior Oud Ispahan', 'Expressions', 'Men', '300 tk', '1200', '2200', 'Oud, Rose, Smoky', 'Handcrafted Dhaka inspiration'],
      ['', '', '', '', '', '', '', '', '', '', ''],
      ['NCU-03', 'Baccarat Rouge 540', 'MFK', '', 'Curated', 'Unisex', '', '', 'BDT 32,000', 'Amber, Sweet, Woody', 'Authentic sealed flacon']
    ];

    const result = parseSheetRowsToCatalog(rows, { sheetTitle: 'NEFERTUM Master List' });
    assert.equal(result.items.length, 3);
    assert.equal(result.skippedRows, 1);
    assert.equal(result.detectedColumns.name, 'Perfume Name');
    assert.equal(result.detectedColumns.brand, 'House');

    const [lotus, oud, br540] = result.items;
    assert.equal(lotus.id, 'NAT-01');
    assert.equal(lotus.range, 'atelier');
    assert.equal(lotus.startingPrice, 250);
    assert.equal(lotus.sellPrices['50ml'], 950);
    assert.equal(lotus.family, 'Floral');
    assert.equal(lotus.source, 'google_sheets');

    assert.equal(oud.range, 'expressions');
    assert.equal(oud.isInspired, true);
    assert.equal(oud.inspiredType, 'bd_inspired');
    assert.equal(oud.gender, 'Men');

    assert.equal(br540.range, 'curated');
    assert.equal(br540.sellPriceBdt, 32000);
    assert.ok(br540.decantPrices && br540.decantPrices['10ml'] > 0);
  });

  it('round-trips catalog items through serializeCatalogToSheetRows and buildSinglePerfumeRow', () => {
    const newRow = buildSinglePerfumeRow({
      id: 'NAT-99',
      name: 'Dhaka Monsoon Vetiver',
      brand: 'Nefertum Atelier',
      range: 'atelier',
      gender: 'Unisex',
      concentration: 'Extrait de Parfum (30%)',
      price6ml: 220,
      price30ml: 600,
      price50ml: 900,
      price100ml: 1600,
      accords: 'Fresh, Woody, Earthy',
      topNotes: 'Bergamot, Rain Petrichor',
      heartNotes: 'Vetiver, Cardamom',
      baseNotes: 'Cedarwood, White Musk',
      description: 'Inspired by Gulshan rain.'
    });

    assert.equal(newRow.length, SHEET_HEADERS.length);
    const parsed = parseSheetRowsToCatalog([[...SHEET_HEADERS], newRow]);
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].id, 'NAT-99');
    assert.equal(parsed.items[0].name, 'Dhaka Monsoon Vetiver');
    assert.equal(parsed.items[0].sellPrices['50ml'], 900);
    assert.equal(parsed.items[0].stats.pyramid.top, 'Bergamot, Rain Petrichor');

    const serialized = serializeCatalogToSheetRows(parsed.items);
    assert.equal(serialized.length, 2);
    assert.deepEqual(serialized[0], [...SHEET_HEADERS]);
    assert.equal(serialized[1][0], 'NAT-99');
    assert.equal(serialized[1][1], 'Dhaka Monsoon Vetiver');
    assert.equal(serialized[1][9], '900');
  });
});
