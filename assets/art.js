// Nefertum — Art & Fragrance Catalog Data Engine
// Luxury fragrance data, scent notes architecture, decant ladder, brand directory, and dynamic flacon artwork generator

export const FORMAT_OPTIONS = [
  { id: 'bottle', size: '50ml', label: '50ml Flacon', sub: 'Grand Extrait Masterpiece' },
  { id: 'flacon30', size: '30ml', label: '30ml Flacon', sub: 'House Signature (Popular)' },
  { id: 'flacon15', size: '15ml', label: '15ml Flacon', sub: 'Pocket Artisanal Flacon' },
  { id: 'decant', size: '10ml', label: '10ml Travel Decant', sub: 'Travel Flacon' },
  { id: 'decant8', size: '8ml', label: '8ml Travel Atomizer', sub: 'Pocket Mist Sprayer' },
  { id: 'decant5', size: '5ml', label: '5ml Pocket Decant', sub: 'Weekender Decant' },
  { id: 'sample', size: '2ml', label: '2ml Discovery Sample', sub: 'Discovery Vial' }
];

export const SEASON_PROFILES = [
  { id: 'Summer', label: 'Summer', note: 'Crisp citrus, marine & airy sillage for 34°C+ Dhaka heat' },
  { id: 'Monsoon', label: 'Monsoon', note: 'Petrichor, vetiver & diffusive woods for humid rains' },
  { id: 'Autumn', label: 'Autumn', note: 'Golden honey, iris, cardamom & transitional evening warmth' },
  { id: 'Winter', label: 'Winter', note: 'Sylhet oud, saffron, dark amber & festive banquet depth' }
];

export const FRAGRANCES = {
  // ---------------------------------------------------------------------------
  // Range 1: Nefertum Expressions — Inspired Perfumes
  // ---------------------------------------------------------------------------
  A1: {
    id: 'A1',
    name: 'Lotus Sacré',
    sub: 'Nefertum Expressions',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'Unisex',
    seasons: ['Summer', 'Monsoon', 'Autumn', 'Winter'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (30%)',
    family: 'Floral',
    top: 'Sacred Blue Water Lily, Calabrian Bergamot, Pink Peppercorn',
    heart: 'Egyptian Jasmine Sambac, Orris Butter, White Frankincense',
    base: 'Rare Ambergris, Mysore Sandalwood, Papyrus Reed, Warm Musks',
    prices: { bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, decant8: 390, decant5: 270, sample: 180 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Aquatic Lotus & Celestial Amber',
    season: 'Year-Round Signature · Perfect for Dhaka Evenings',
    longevity: '14+ Hours',
    sillage: 'Enveloping & Radiant',
    color: '#345e82',
    accent: '#d4af37',
    desc: 'Inspired by the sacred blue water lily from which Nefertum arose. An ethereal opening of sunlit citrus giving way to opulent Egyptian lotus and noble frankincense.'
  },
  A2: {
    id: 'A2',
    name: 'Smoked Agarwood 1984',
    sub: 'Nefertum Expressions',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'For Him',
    seasons: ['Autumn', 'Winter'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (30%)',
    family: 'Woody',
    top: 'Assam Cardamom, Smoked Mandarin, Nutmeg',
    heart: 'Sylhet Wild Oud, Damascena Rose, Labdanum',
    base: 'Smoky Leather, Vetiver Bourbon, Benzoin, Dark Amber',
    prices: { bottle: 2850, flacon50: 2850, flacon30: 1650, flacon15: 850, decant: 540, decant8: 440, decant5: 310, sample: 200 },
    compareAtPrices: { bottle: 3250, flacon50: 3250, decant: 620 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Smoked Wood & Resinous Spice',
    season: 'Autumn / Winter / Festive Evenings',
    longevity: '16+ Hours',
    sillage: 'Commanding',
    color: '#5a3d28',
    accent: '#e5532f',
    desc: 'An homage to Bangladesh’s legendary Sylhet agarwood heritage, blended with aged resins and smoky spice accords.'
  },
  A3: {
    id: 'A3',
    name: 'Nile Iris & Cashmere',
    sub: 'Nefertum Expressions',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'For Her',
    seasons: ['Summer', 'Autumn'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (28%)',
    family: 'Gourmand',
    top: 'Florentine Orris, Violet Leaf, White Peach',
    heart: 'Cashmeran Accord, Heliotrope, Mimosa Flower',
    base: 'Madagascan Bourbon Vanilla, Cedarwood, White Suede',
    prices: { bottle: 2350, flacon50: 2350, flacon30: 1450, flacon15: 750, decant: 450, decant8: 370, decant5: 250, sample: 170 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Powdery Floral & Cashmere Suede',
    season: 'Spring / Festive Daylight',
    longevity: '12+ Hours',
    sillage: 'Subtle & Sophisticated',
    color: '#6c5b7b',
    accent: '#cdbdff',
    desc: 'Soft, velvety Florentine orris married to plush cashmere and comforting bourbon vanilla.'
  },
  A4: {
    id: 'A4',
    name: 'Nefertum Sovereign',
    sub: 'Signature House Flacon',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'Unisex',
    seasons: ['Autumn', 'Winter'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (32%)',
    family: 'Amber',
    top: 'Sicilian Blood Orange, Saffron Strands, Thyme',
    heart: 'Rose de Mai, Royal Frankincense, Golden Honey',
    base: 'Cambodian Oud, Amber Resin, Tonka Bean Absolute',
    prices: { bottle: 3200, flacon50: 3200, flacon30: 1850, flacon15: 950, decant: 620, decant8: 510, decant5: 350, sample: 220 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Regal Saffron & Golden Amber',
    season: 'Royal Occasions & Banquets',
    longevity: '18+ Hours',
    sillage: 'Majestic',
    color: '#8b263e',
    accent: '#d4af37',
    desc: 'The house’s crowning creation. An ancient royal Egyptian accord reborn with rich saffron, honeyed petals, and golden amber resins.'
  },
  B1: {
    id: 'B1',
    name: 'Lotus Sacré First Press',
    sub: 'Range 01 · Transparent Accords',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'Unisex',
    seasons: ['Summer', 'Monsoon'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (30%)',
    family: 'Floral',
    top: 'Calabrian Bergamot, Pink Lotus, Spiced Pear',
    heart: 'Florentine Iris, Damask Rose, Cardamom',
    base: 'White Ambergris, Papyrus, Sandalwood',
    prices: { bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, decant8: 390, decant5: 270, sample: 180 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Artisanal Extrait de Parfum Formulations',
    season: 'Dhaka Year-Round',
    longevity: '14+ Hours',
    sillage: 'Radiant',
    color: '#1d3557',
    accent: '#d4af37',
    desc: 'The inaugural harvest extraction of Egyptian blue lotus, distilled into a vibrant, translucent extrait.'
  },
  B4: {
    id: 'B4',
    name: 'Sylhet Agarwood Noir',
    sub: 'Expressions Rare Blend',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'For Him',
    seasons: ['Autumn', 'Winter'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (30%)',
    family: 'Woody',
    top: 'Smoked Citrus, Pink Pepper, Black Tea',
    heart: 'Wild Sylhet Dehn Al Oud, Incense',
    base: 'Smoked Leather, Labdanum, Dark Cedar',
    prices: { bottle: 2950, flacon50: 2950, flacon30: 1650, flacon15: 850, decant: 580, decant8: 470, decant5: 320, sample: 220 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Heritage Bangladesh Oud',
    season: 'Winter Nights & Eid Festivals',
    longevity: '16+ Hours',
    sillage: 'Commanding',
    color: '#3d2616',
    accent: '#c59b27',
    desc: 'Pure wild agarwood sustainably harvested in Sylhet, aged over 8 years in glass carboys.'
  },
  B5: {
    id: 'B5',
    name: 'Royal Blue Lotus Extrait',
    sub: 'Nefertum Sacred First Press',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'For Her',
    seasons: ['Summer', 'Monsoon'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (30%)',
    family: 'Floral',
    top: 'Sacred Egyptian Blue Nymphaea, Mandarin',
    heart: 'Frankincense Tears, White Lily, Orris',
    base: 'White Ambergris, Cedar of Lebanon',
    prices: { bottle: 2650, flacon50: 2650, flacon30: 1550, flacon15: 800, decant: 520, decant8: 420, decant5: 290, sample: 190 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Awakening & Emotional Renewal',
    season: 'Spring / Summer Dawn',
    longevity: '14+ Hours',
    sillage: 'Luminous',
    color: '#1a3c5a',
    accent: '#d4af37',
    desc: 'Dedicated to the sacred pillar of Emotional Renewal. A serene, meditative blend of morning water lily and incense.'
  },
  F1: {
    id: 'F1',
    name: 'Lotus Sacré No. 1',
    sub: 'Nefertum Expressions',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'Unisex',
    seasons: ['Summer', 'Monsoon', 'Autumn'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (30%)',
    family: 'Floral',
    top: 'Sacred Blue Water Lily, Bergamot, Pink Pepper',
    heart: 'Egyptian Jasmine, Orris, White Frankincense',
    base: 'Ambergris, Mysore Sandalwood, Papyrus',
    prices: { bottle: 2450, flacon50: 2450, flacon30: 1450, flacon15: 750, decant: 480, decant8: 390, decant5: 270, sample: 180 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Aquatic Lotus & Celestial Amber',
    season: 'Year-Round Signature',
    longevity: '14+ Hours',
    sillage: 'Enveloping',
    color: '#1b3b5a',
    accent: '#d4af37',
    desc: 'Our iconic flagship expression flacon, hand-crimped with silver atomizers in Dhaka.'
  },
  F2: {
    id: 'F2',
    name: 'Smoked Agarwood 1984',
    sub: 'Nefertum Expressions',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'For Him',
    seasons: ['Autumn', 'Winter'],
    range: 'inspired',
    rangeLabel: 'Nefertum Expressions — Inspired Perfumes',
    concentration: 'Extrait de Parfum (30%)',
    family: 'Woody',
    top: 'Assam Cardamom, Smoked Mandarin, Nutmeg',
    heart: 'Sylhet Wild Oud, Damascena Rose, Labdanum',
    base: 'Smoky Leather, Vetiver Bourbon, Benzoin',
    prices: { bottle: 2850, flacon50: 2850, flacon30: 1650, flacon15: 850, decant: 540, decant8: 440, decant5: 310, sample: 200 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Smoked Wood & Resinous Spice',
    season: 'Autumn / Winter',
    longevity: '16+ Hours',
    sillage: 'Commanding',
    color: '#42281a',
    accent: '#e5532f',
    desc: 'An authoritative woody oriental compounded from vintage Bangladeshi attar distillation methods.'
  },

  // ---------------------------------------------------------------------------
  // Range 2: Nefertum Atelier — Custom Perfumes (In-House Custom Series)
  // ---------------------------------------------------------------------------
  A5: {
    id: 'A5',
    name: 'Rose of Thebes Custom Extrait',
    sub: 'Nefertum Atelier Custom Series',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'For Her',
    seasons: ['Autumn', 'Winter'],
    range: 'custom',
    rangeLabel: 'Nefertum Atelier — Custom Perfumes',
    concentration: 'Extrait de Parfum (30%)',
    family: 'Floral',
    top: 'Taif Rose Dew, Lychee Essence, Cardamom',
    heart: 'Centifolia Rose Petals, Incense Smoke, Spun Sugar',
    base: 'White Musk, Agarwood Essence, Warm Patchouli',
    prices: { bottle: 4500, flacon50: 4500, flacon30: 2600, flacon15: 1250, decant: 850, decant8: 690, decant5: 480, sample: 320 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Smoked Taif Rose & Incense Dew',
    season: 'Dhaka Atelier Evening Ritual',
    longevity: '14+ Hours',
    sillage: 'Intimate yet Lasting',
    color: '#873e54',
    accent: '#f2a65a',
    desc: 'Proprietary in-house custom formulation compounded in Nefertum\'s Dhaka atelier. Rose petals infused with holy incense and noble woods.'
  },
  B2: {
    id: 'B2',
    name: 'Gulshan Private Formulation',
    sub: 'Range 02 · In-House Custom Series',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'Unisex',
    seasons: ['Summer', 'Autumn', 'Winter'],
    range: 'custom',
    rangeLabel: 'Nefertum Atelier — Custom Perfumes',
    concentration: 'Custom Extrait (30%)',
    family: 'Woody',
    top: 'Personalised Accord Selection (Citrus / Spice / Floral)',
    heart: 'Custom Noble Florals & Heart Resins',
    base: 'Macerated Agarwood, Amber, Noble Musks',
    prices: { bottle: 4800, flacon50: 4800, flacon30: 2800, flacon15: 1350, decant: 950, decant8: 780, decant5: 540, sample: 350 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'In-House Small-Batch Atelier Compounding',
    season: 'Personal Signature for Life',
    longevity: '16+ Hours',
    sillage: 'Tailored',
    color: '#2b5944',
    accent: '#f2a65a',
    desc: 'Exclusive in-house custom series compounded in Nefertum\'s Dhaka atelier. Handcrafted small-batch formulation with custom brass engraving.'
  },
  B6: {
    id: 'B6',
    name: 'Dhaka Monsoon Petrichor',
    sub: 'Atelier In-House Monsoon Series',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'Unisex',
    seasons: ['Monsoon', 'Summer'],
    range: 'custom',
    rangeLabel: 'Nefertum Atelier — Custom Perfumes',
    concentration: 'Extrait de Parfum (28%)',
    family: 'Fresh',
    top: 'Petrichor Accord, Green Bergamot, Cardamom',
    heart: 'Wet Earth, Violet Leaf, Galbanum',
    base: 'Haitian Vetiver, Java Vetiver, Oakmoss',
    prices: { bottle: 3800, flacon50: 3800, flacon30: 2200, flacon15: 1100, decant: 720, decant8: 590, decant5: 410, sample: 280 },
    compareAtPrices: { bottle: 4300, flacon50: 4300, decant: 820 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Monsoon Petrichor & Damp Vetiver Roots',
    season: 'Monsoon Season in Dhaka',
    longevity: '12+ Hours',
    sillage: 'Atmospheric',
    color: '#284e3a',
    accent: '#cdbdff',
    desc: 'Proprietary in-house custom formulation capturing Dhaka’s first monsoon downpour on baked earth, grounded in rooty vetivers.'
  },
  C1: {
    id: 'C1',
    name: 'Atelier Blue Lotus Reserve',
    sub: 'Nefertum Atelier Custom Series',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'Unisex',
    seasons: ['Summer', 'Autumn'],
    range: 'custom',
    rangeLabel: 'Nefertum Atelier — Custom Perfumes',
    concentration: 'Private Extrait (32%)',
    family: 'Oriental',
    top: 'Blue Nymphaea Pure Absolute, Clementine, Neroli',
    heart: 'Sacred Frankincense Resin, White Lotus, Magnolia',
    base: 'White Ambergris, Cedarwood, Warm Benzoin',
    prices: { bottle: 4200, flacon50: 4200, flacon30: 2400, flacon15: 1200, decant: 820, decant8: 670, decant5: 460, sample: 300 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Sacred Blue Nymphaea & White Resins',
    season: 'Evening Ritual & Serenity',
    longevity: '16+ Hours',
    sillage: 'Translucent',
    color: '#204168',
    accent: '#d4af37',
    desc: 'In-house reserve series compounded in Nefertum\'s Dhaka atelier utilizing triple-macerated lotus petals from Upper Egypt.'
  },
  C2: {
    id: 'C2',
    name: 'Vintage 1984 Barrel Oud',
    sub: 'Nefertum Atelier Custom Series',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'For Him',
    seasons: ['Winter', 'Autumn'],
    range: 'custom',
    rangeLabel: 'Nefertum Atelier — Custom Perfumes',
    concentration: 'Reserve Extrait (32%)',
    family: 'Woody',
    top: 'Wild Nutmeg, Smoked Clove, Dried Plum',
    heart: 'Vintage Assam Agarwood Resin, Damask Rose, Leather',
    base: 'Dark Amber, Vetiver Bourbon, Oakwood Cask',
    prices: { bottle: 5600, flacon50: 5600, flacon30: 3200, flacon15: 1600, decant: 1100, decant8: 890, decant5: 620, sample: 420 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Aged Barrel Wood & Rare Resins',
    season: 'Winter Nights & Royal Banquets',
    longevity: '20+ Hours',
    sillage: 'Commanding',
    color: '#442617',
    accent: '#e5532f',
    desc: 'Proprietary small-batch formulation compounded in-house in Dhaka from aged barrel-stored agarwood extract distilled in Sylhet in 1984.'
  },
  C3: {
    id: 'C3',
    name: 'Sovereign Royal Attar',
    sub: 'Nefertum Atelier Custom Series',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'Unisex',
    seasons: ['Winter', 'Autumn'],
    range: 'custom',
    rangeLabel: 'Nefertum Atelier — Custom Perfumes',
    concentration: 'Noble Attar Oil (35%)',
    family: 'Amber',
    top: 'Iranian Saffron, Blood Orange, Taif Rose Dew',
    heart: 'Royal Frankincense Tears, Royal Jasmine, Honey',
    base: 'Cambodian Oud, Ambergris, Mysore Sandalwood',
    prices: { bottle: 5200, flacon50: 5200, flacon30: 3000, flacon15: 1500, decant: 1200, decant8: 980, decant5: 680, sample: 450 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Pure Macerated Concentrate & Holy Oil',
    season: 'High Occasions & Ceremonies',
    longevity: '24+ Hours',
    sillage: 'Sacred Aura',
    color: '#701e33',
    accent: '#d4af37',
    desc: 'Exclusive in-house noble attar oil formulation concentrated at 35% in our Dhaka atelier, applied with a hand-carved crystal dipstick.'
  },
  F3: {
    id: 'F3',
    name: 'Rose of Thebes Custom Extrait',
    sub: 'Nefertum Atelier Custom Series',
    house: 'Nefertum House',
    brandTier: 'atelier',
    gender: 'For Her',
    seasons: ['Autumn', 'Winter'],
    range: 'custom',
    rangeLabel: 'Nefertum Atelier — Custom Perfumes',
    concentration: 'Custom Extrait (30%)',
    family: 'Floral',
    top: 'Taif Rose Dew, Lychee Essence, Cardamom',
    heart: 'Centifolia Rose Petals, Incense Smoke, Spun Sugar',
    base: 'White Musk, Agarwood Essence, Warm Patchouli',
    prices: { bottle: 4500, flacon50: 4500, flacon30: 2600, flacon15: 1250, decant: 850, decant8: 690, decant5: 480, sample: 320 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Smoked Taif Rose & Incense Dew',
    season: 'Dhaka Atelier Evening Ritual',
    longevity: '14+ Hours',
    sillage: 'Intimate yet Lasting',
    color: '#63253b',
    accent: '#cdbdff',
    desc: 'In-house artisanal custom series formulated in Nefertum\'s Dhaka atelier with hand-finished brass nameplate.'
  },

  // ---------------------------------------------------------------------------
  // Range 3: Nefertum Curated — Authentic Niche Perfumes
  // ---------------------------------------------------------------------------
  A6: {
    id: 'A6',
    name: 'Hacivat Sovereign Extrait',
    sub: 'Nefertum Curated (Nishane)',
    house: 'Nishane',
    brandTier: 'niche',
    gender: 'Unisex',
    seasons: ['Summer', 'Monsoon'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Extrait de Parfum',
    family: 'Fresh',
    top: 'Pineapple, Bergamot, Grapefruit',
    heart: 'Jasmine, Patchouli, White Cedar',
    base: 'Oakmoss, Dry Woody Notes, Timber Silk',
    prices: { bottle: 18200, flacon50: 18200, flacon30: 9500, flacon15: 4500, decant: 950, decant8: 780, decant5: 540, sample: 350 },
    compareAtPrices: { bottle: 20500, flacon50: 20500, decant: 1100 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Chypre Fruity & Oakmoss Resonance',
    season: 'Summer / Tropical Dhaka Humid Days',
    longevity: '16+ Hours',
    sillage: 'Potent',
    color: '#285844',
    accent: '#d4af37',
    desc: 'Direct import from Istanbul, Turkey. Factory sealed with original batch code verifier. Pure niche perfection.'
  },
  A7: {
    id: 'A7',
    name: 'Baccarat Rouge 540 Extrait',
    sub: 'Nefertum Curated (MFK Paris)',
    house: 'Maison Francis Kurkdjian',
    brandTier: 'niche',
    gender: 'Unisex',
    seasons: ['Autumn', 'Winter'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Extrait de Parfum',
    family: 'Amber',
    top: 'Bitter Almond from Morocco, Saffron',
    heart: 'Egyptian Jasmine Grandiflorum, Cedarwood',
    base: 'Ambergris Accord, Woody Musks',
    prices: { bottle: 38500, flacon50: 38500, flacon30: 19500, flacon15: 8500, decant: 1450, decant8: 1180, decant5: 820, sample: 450 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Mineral Ambergris & Spun Saffron',
    season: 'Iconic Year-Round Luxury',
    longevity: '24+ Hours',
    sillage: 'Iconic Trailing Cloud',
    color: '#932222',
    accent: '#d4af37',
    desc: 'The Parisian pinnacle of haute perfumery. Authentic flacon retaining full fragrance-house identity, sourced for Bangladesh collectors.'
  },
  A8: {
    id: 'A8',
    name: 'Interlude Black Iris',
    sub: 'Nefertum Curated (Amouage)',
    house: 'Amouage',
    brandTier: 'niche',
    gender: 'For Him',
    seasons: ['Winter', 'Autumn'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum (25%)',
    family: 'Oriental',
    top: 'Bergamot, Rosemary, Violet Leaves',
    heart: 'Iris, Amber, Frankincense, Cistus, Vanilla',
    base: 'Leather, Agarwood Smoke, Patchouli, Sandalwood',
    prices: { bottle: 26500, flacon50: 26500, flacon30: 14000, flacon15: 6500, decant: 1200, decant8: 980, decant5: 680, sample: 400 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Smoked Iris & Royal Omani Frankincense',
    season: 'Formal Evening & Gala',
    longevity: '18+ Hours',
    sillage: 'Enormous',
    color: '#20284e',
    accent: '#9d7ad2',
    desc: 'The gift of Kings from Muscat, Oman. Dark, poetic iris balanced against burning frankincense tears.'
  },
  B3: {
    id: 'B3',
    name: 'Xerjoff Naxos 1861',
    sub: 'Nefertum Curated (Xerjoff)',
    house: 'Xerjoff',
    brandTier: 'niche',
    gender: 'Unisex',
    seasons: ['Autumn', 'Winter'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum (22%)',
    family: 'Gourmand',
    top: 'Bergamot, Lemon, Lavender',
    heart: 'Honey, Cinnamon, Cashmeran, Jasmine Sambac',
    base: 'Tobacco Leaf, Tonka Bean, Vanilla',
    prices: { bottle: 24500, flacon50: 24500, flacon30: 13000, flacon15: 6000, decant: 1100, decant8: 890, decant5: 620, sample: 380 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Golden Honey & Tuscan Tobacco',
    season: 'Autumn / Winter Elegance',
    longevity: '16+ Hours',
    sillage: 'Opulent',
    color: '#492a3e',
    accent: '#d4af37',
    desc: 'A tribute to the grandeur of Italy. Golden Mediterranean citrus enveloped in sweet honey and rich tobacco.'
  },
  D1: {
    id: 'D1',
    name: 'Creed Aventus Sovereign',
    sub: 'Nefertum Curated (Creed)',
    house: 'Creed',
    brandTier: 'niche',
    gender: 'For Him',
    seasons: ['Summer', 'Monsoon', 'Autumn'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum',
    family: 'Woody',
    top: 'Blackcurrant, Italian Bergamot, French Apple, Pineapple',
    heart: 'Birch Smoke, Moroccan Jasmine, Patchouli',
    base: 'Oakmoss, Ambergris, Vanilla',
    prices: { bottle: 34000, flacon50: 34000, flacon30: 18000, flacon15: 8000, decant: 1400, decant8: 1140, decant5: 790, sample: 450 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Smoky Birch & Blackcurrant Distinction',
    season: 'Year-Round Statement',
    longevity: '14+ Hours',
    sillage: 'Magnetic',
    color: '#252932',
    accent: '#cdbdff',
    desc: 'The undisputed royal icon of British perfumery. Verified batch allocation sourced directly from Paris.'
  },
  D2: {
    id: 'D2',
    name: 'Roja Parfums Elysium',
    sub: 'Nefertum Curated (Roja)',
    house: 'Roja Parfums',
    brandTier: 'niche',
    gender: 'For Him',
    seasons: ['Summer', 'Monsoon'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Parfum Cologne',
    family: 'Fresh',
    top: 'Grapefruit, Lemon, Bergamot, Lime, Thyme, Artemisia',
    heart: 'Vetiver, Juniper Berry, Blackcurrant, Apple, Lily of the Valley',
    base: 'Ambergris, Leather, Benzoin, Labdanum, Vanilla',
    prices: { bottle: 36000, flacon50: 36000, flacon30: 19000, flacon15: 8500, decant: 1500, decant8: 1220, decant5: 850, sample: 480 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Heroic Citrus & Crystalline Ambergris',
    season: 'Summer / Tropical Dhaka Days',
    longevity: '14+ Hours',
    sillage: 'Sparkling',
    color: '#153147',
    accent: '#d4af37',
    desc: 'An olfactory legend from London. A heroic blend of rare citruses and precious ambergris.'
  },
  F4: {
    id: 'F4',
    name: 'MFK Baccarat Rouge 540',
    sub: 'Nefertum Curated (MFK Paris)',
    house: 'Maison Francis Kurkdjian',
    brandTier: 'niche',
    gender: 'Unisex',
    seasons: ['Autumn', 'Winter'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Pure Extrait Original',
    family: 'Amber',
    top: 'Bitter Almond from Morocco, Saffron',
    heart: 'Egyptian Jasmine Grandiflorum, Cedarwood',
    base: 'Ambergris Accord, Woody Musks',
    prices: { bottle: 38500, flacon50: 38500, flacon30: 19500, flacon15: 8500, decant: 1450, decant8: 1180, decant5: 820, sample: 450 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Mineral Ambergris & Spun Saffron',
    season: 'Iconic Year-Round Luxury',
    longevity: '24+ Hours',
    sillage: 'Iconic Trailing Cloud',
    color: '#7a1919',
    accent: '#d4af37',
    desc: 'Pure authentic Parisian luxury, retaining original packaging and verifiable batch codes.'
  },
  F5: {
    id: 'F5',
    name: 'Creed Aventus Sovereign',
    sub: 'Nefertum Curated (Creed)',
    house: 'Creed',
    brandTier: 'niche',
    gender: 'For Him',
    seasons: ['Summer', 'Monsoon', 'Autumn'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum',
    family: 'Woody',
    top: 'Blackcurrant, Italian Bergamot, French Apple, Pineapple',
    heart: 'Birch Smoke, Moroccan Jasmine, Patchouli',
    base: 'Oakmoss, Ambergris, Vanilla',
    prices: { bottle: 34000, flacon50: 34000, flacon30: 18000, flacon15: 8000, decant: 1400, decant8: 1140, decant5: 790, sample: 450 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Smoky Birch & Blackcurrant Distinction',
    season: 'Year-Round Statement',
    longevity: '14+ Hours',
    sillage: 'Magnetic',
    color: '#252932',
    accent: '#cdbdff',
    desc: 'Direct European allocation. Factory cellophane intact with authenticated batch documentation.'
  },
  F6: {
    id: 'F6',
    name: 'Nishane Hacivat Extrait',
    sub: 'Nefertum Curated (Nishane)',
    house: 'Nishane',
    brandTier: 'niche',
    gender: 'Unisex',
    seasons: ['Summer', 'Monsoon'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Extrait de Parfum',
    family: 'Fresh',
    top: 'Pineapple, Bergamot, Grapefruit',
    heart: 'Jasmine, Patchouli, White Cedar',
    base: 'Oakmoss, Dry Woody Notes, Timber Silk',
    prices: { bottle: 18200, flacon50: 18200, flacon30: 9500, flacon15: 4500, decant: 950, decant8: 780, decant5: 540, sample: 350 },
    volumes: { bottle: '50ml Flacon', flacon50: '50ml Flacon', flacon30: '30ml Flacon', flacon15: '15ml Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Chypre Fruity & Oakmoss Resonance',
    season: 'Summer / Tropical Dhaka Humid Days',
    longevity: '16+ Hours',
    sillage: 'Potent',
    color: '#1e4835',
    accent: '#d4af37',
    desc: 'Uncompromising Turkish haute parfumerie. 100ml factory-sealed flacon with verified batch integrity.'
  },

  // ---------------------------------------------------------------------------
  // Decant Vault & Houses (Option A: UAE & Arabian, Designer Classics, Miniatures & Accessories)
  // ---------------------------------------------------------------------------
  V1: {
    id: 'V1',
    name: 'Lattafa Khamrah',
    sub: 'Curated Arabian House (Lattafa)',
    house: 'Lattafa',
    brandTier: 'arabian',
    gender: 'Unisex',
    seasons: ['Autumn', 'Winter'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum',
    family: 'Gourmand',
    top: 'Cinnamon Bark, Nutmeg, Spiced Bergamot',
    heart: 'Medjool Dates Accord, Praline, Tuberose',
    base: 'Roasted Tonka, Benzoin Tears, Myrrh, Akigalawood',
    prices: { bottle: 4200, flacon50: 4200, flacon30: 1650, flacon15: 920, decant: 620, decant8: 510, decant5: 350, sample: 190 },
    compareAtPrices: { bottle: 4900, flacon50: 4900, decant: 720 },
    volumes: { bottle: '100ml Intact Flacon', flacon50: '100ml Intact Flacon', flacon30: '30ml Decant Flacon', flacon15: '15ml Decant Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Spiced Medjool Dates & Warm Praline',
    season: 'Autumn / Winter Festive Nights',
    longevity: '14+ Hours',
    sillage: 'Rich & Enveloping',
    color: '#5c2d16',
    accent: '#d4af37',
    desc: 'Authentic UAE import from Lattafa Perfumes Dubai. Opulent spiced dates, praline, and warm myrrh—hand-decanted or sealed intact.'
  },
  V2: {
    id: 'V2',
    name: 'Club de Nuit Intense Limited Edition',
    sub: 'Curated Arabian House (Armaf)',
    house: 'Armaf',
    brandTier: 'arabian',
    gender: 'For Him',
    seasons: ['Summer', 'Monsoon', 'Autumn', 'Winter'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Parfum Limited Edition',
    family: 'Woody',
    top: 'Pineapple, Blackcurrant, Lime, Lemon',
    heart: 'Smoked Birch, Spiced Rose, Freesia',
    base: 'Ambroxan, Patchouli, White Musk',
    prices: { bottle: 6800, flacon50: 6800, flacon30: 2450, flacon15: 1350, decant: 880, decant8: 720, decant5: 490, sample: 240 },
    compareAtPrices: { bottle: 7800, flacon50: 7800, decant: 990 },
    volumes: { bottle: '105ml Coffret Flacon', flacon50: '105ml Coffret Flacon', flacon30: '30ml Decant Flacon', flacon15: '15ml Decant Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Smoky Pineapple & Crisp Birch',
    season: 'Year-Round High-Projection Signature',
    longevity: '14+ Hours',
    sillage: 'Commanding',
    color: '#1f232b',
    accent: '#d4af37',
    desc: 'Authentic Armaf Collector Parfum edition with smooth citrus-birch drydown engineered for tropical Bangladesh humidity.'
  },
  V3: {
    id: 'V3',
    name: 'Rasasi Hawas Ice',
    sub: 'Curated Arabian House (Rasasi)',
    house: 'Rasasi',
    brandTier: 'arabian',
    gender: 'For Him',
    seasons: ['Summer', 'Monsoon'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum',
    family: 'Fresh',
    top: 'Frozen Italian Lemon, Crisp Apple, Star Anise',
    heart: 'Chilled Plum, Orange Blossom, Cardamom',
    base: 'Driftwood, Crystal Moss, White Amber',
    prices: { bottle: 5600, flacon50: 5600, flacon30: 2100, flacon15: 1150, decant: 750, decant8: 610, decant5: 420, sample: 210 },
    compareAtPrices: { bottle: 6500, flacon50: 6500, decant: 860 },
    volumes: { bottle: '100ml Intact Flacon', flacon50: '100ml Intact Flacon', flacon30: '30ml Decant Flacon', flacon15: '15ml Decant Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Frosted Citrus, Plum & Driftwood',
    season: 'Peak Dhaka Summer & Monsoon Heat',
    longevity: '12+ Hours',
    sillage: 'Vibrant & Cooling',
    color: '#1d4e6e',
    accent: '#cdbdff',
    desc: 'Genuine Rasasi Dubai release. Razor-sharp frosted citrus and aquatic plum built to cut effortlessly through 36°C Dhaka afternoons.'
  },
  V4: {
    id: 'V4',
    name: 'Afnan Turathi Blue',
    sub: 'Curated Arabian House (Afnan)',
    house: 'Afnan',
    brandTier: 'arabian',
    gender: 'For Him',
    seasons: ['Summer', 'Monsoon'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum',
    family: 'Fresh',
    top: 'Ruby Grapefruit, Candied Citron, Mandarin',
    heart: 'Warm Amberwood, Fresh Ginger, Patchouli',
    base: 'Clean Musk, Dry Vetiver, Spiced Woods',
    prices: { bottle: 4600, flacon50: 4600, flacon30: 1750, flacon15: 960, decant: 650, decant8: 530, decant5: 360, sample: 190 },
    volumes: { bottle: '90ml Intact Flacon', flacon50: '90ml Intact Flacon', flacon30: '30ml Decant Flacon', flacon15: '15ml Decant Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Sparkling Grapefruit & Amberwood',
    season: 'Summer Office & Monsoon Daylight',
    longevity: '11+ Hours',
    sillage: 'Crisp & Refined',
    color: '#173b63',
    accent: '#d4af37',
    desc: 'Authentic Afnan UAE flacon celebrated for its luminous ruby grapefruit and sophisticated woody-amber drydown.'
  },
  V5: {
    id: 'V5',
    name: 'Dior Sauvage Elixir',
    sub: 'Curated Designer Classic (Dior)',
    house: 'Dior',
    brandTier: 'designer',
    gender: 'For Him',
    seasons: ['Autumn', 'Winter'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Concentrated Elixir',
    family: 'Oriental',
    top: 'Cinnamon, Nutmeg, Cardamom, Grapefruit',
    heart: 'AOC Nyons Lavender Essence',
    base: 'Licorice, Haitian Vetiver, Patchouli, Dark Amber',
    prices: { bottle: 24500, flacon50: 24500, flacon30: 12500, flacon15: 5800, decant: 1350, decant8: 1100, decant5: 760, sample: 390 },
    compareAtPrices: { bottle: 27500, flacon50: 27500, decant: 1550 },
    volumes: { bottle: '60ml Sealed Flacon', flacon50: '60ml Sealed Flacon', flacon30: '30ml Decant Flacon', flacon15: '15ml Decant Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Spiced Lavender & Dark Licorice Woods',
    season: 'Winter Evenings & Black-Tie Receptions',
    longevity: '18+ Hours',
    sillage: 'Nuclear',
    color: '#131d33',
    accent: '#d4af37',
    desc: 'Authentic Christian Dior Paris import. An extraordinarily concentrated elixir of warm spices, custom lavender essence, and rich woods.'
  },
  V6: {
    id: 'V6',
    name: 'Bleu de Chanel Eau de Parfum',
    sub: 'Curated Designer Classic (Chanel)',
    house: 'Chanel',
    brandTier: 'designer',
    gender: 'For Him',
    seasons: ['Summer', 'Monsoon', 'Autumn'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum',
    family: 'Woody',
    top: 'Grapefruit Zest, Crushed Mint, Pink Pepper',
    heart: 'Fresh Ginger, Nutmeg, Iso E Super',
    base: 'New Caledonian Sandalwood, Incense, Labdanum',
    prices: { bottle: 21500, flacon50: 21500, flacon30: 11200, flacon15: 5200, decant: 1250, decant8: 1020, decant5: 710, sample: 360 },
    volumes: { bottle: '100ml Sealed Flacon', flacon50: '100ml Sealed Flacon', flacon30: '30ml Decant Flacon', flacon15: '15ml Decant Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Aromatic Citrus & New Caledonian Sandalwood',
    season: 'Executive Year-Round Signature',
    longevity: '12+ Hours',
    sillage: 'Polished & Aristocratic',
    color: '#101d2c',
    accent: '#cdbdff',
    desc: 'Genuine Chanel Paris batch-verified bottle. Timeless aromatic freshness resting on noble New Caledonian sandalwood.'
  },
  V7: {
    id: 'V7',
    name: 'YSL Libre Intense',
    sub: 'Curated Designer Classic (YSL)',
    house: 'Yves Saint Laurent',
    brandTier: 'designer',
    gender: 'For Her',
    seasons: ['Autumn', 'Winter'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum Intense',
    family: 'Floral',
    top: 'Mandarin Essence, French Bergamot, Diva Lavender',
    heart: 'Moroccan Orange Blossom, Orchid Accord, Sambac',
    base: 'Madagascar Vanilla, Tonka Bean, Vetiver',
    prices: { bottle: 17800, flacon50: 17800, flacon30: 9200, flacon15: 4400, decant: 1080, decant8: 880, decant5: 610, sample: 320 },
    compareAtPrices: { bottle: 19800, flacon50: 19800, decant: 1220 },
    volumes: { bottle: '90ml Sealed Flacon', flacon50: '90ml Sealed Flacon', flacon30: '30ml Decant Flacon', flacon15: '15ml Decant Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Molten Orange Blossom & Golden Vanilla',
    season: 'Festive Evenings & Winter Celebrations',
    longevity: '14+ Hours',
    sillage: 'Radiant & Sensual',
    color: '#6b3216',
    accent: '#d4af37',
    desc: 'Authentic Yves Saint Laurent Beauté import. Smoldering Moroccan orange blossom and French lavender wrapped in golden vanilla.'
  },
  V8: {
    id: 'V8',
    name: 'Acqua di Giò Parfum',
    sub: 'Curated Designer Classic (Armani)',
    house: 'Giorgio Armani',
    brandTier: 'designer',
    gender: 'For Him',
    seasons: ['Summer', 'Monsoon'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Parfum',
    family: 'Fresh',
    top: 'Marine Notes, Calabrian Bergamot',
    heart: 'Rosemary Essence, Clary Sage, Geranium Bourbon',
    base: 'Mineral Incense, Guatemalan Patchouli',
    prices: { bottle: 16900, flacon50: 16900, flacon30: 8800, flacon15: 4200, decant: 1020, decant8: 830, decant5: 580, sample: 300 },
    volumes: { bottle: '100ml Sealed Flacon', flacon50: '100ml Sealed Flacon', flacon30: '30ml Decant Flacon', flacon15: '15ml Decant Flacon', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Mediterranean Marine & Smoked Mineral Incense',
    season: 'Summer & Humid Monsoon Days',
    longevity: '12+ Hours',
    sillage: 'Crisp & Magnetic',
    color: '#1b2836',
    accent: '#d4af37',
    desc: 'Authentic Giorgio Armani Milano Parfum edition uniting iconic marine freshness with smoky mineral incense.'
  },
  V9: {
    id: 'V9',
    name: 'Versace Eros Miniature Dab (5ml)',
    sub: 'Collector Miniature Dab (Versace)',
    house: 'Versace',
    brandTier: 'designer',
    skuType: 'miniature',
    gender: 'For Him',
    seasons: ['Autumn', 'Winter'],
    range: 'authentic',
    rangeLabel: 'Nefertum Curated — Authentic Perfumes',
    concentration: 'Eau de Parfum Miniature',
    family: 'Amber',
    top: 'Mint Oil, Candied Green Apple, Italian Lemon',
    heart: 'Tonka Bean, Ambroxan, Geranium',
    base: 'Madagascar Vanilla, Atlas Cedar, Oakmoss',
    prices: { bottle: 1850, flacon50: 1850, flacon30: 1850, flacon15: 1850, decant: 950, decant8: 790, decant5: 650, sample: 260 },
    compareAtPrices: { bottle: 2200, flacon50: 2200 },
    volumes: { bottle: '5ml Collector Miniature Dab', flacon50: '5ml Collector Miniature Dab', flacon30: '5ml Collector Miniature Dab', flacon15: '5ml Collector Miniature Dab', decant: '10ml Travel Decant', decant8: '8ml Travel Atomizer', decant5: '5ml Pocket Decant', sample: '2ml Discovery Sample' },
    accord: 'Mint, Green Apple & Warm Tonka',
    season: 'Collector Gift & Evening Wear',
    longevity: '12+ Hours',
    sillage: 'Bold',
    color: '#0e4c64',
    accent: '#d4af37',
    desc: 'Authentic boxed 5ml Versace Medusa miniature dab flacon—ideal for fragrance collectors and luxury gifting in Bangladesh.'
  },
  V10: {
    id: 'V10',
    name: 'Atelier Brass Travel Atomizer',
    sub: 'Decant Accessory · Nefertum Hardware',
    house: 'Nefertum House',
    brandTier: 'atelier',
    skuType: 'accessory',
    gender: 'Unisex',
    seasons: ['Summer', 'Monsoon', 'Autumn', 'Winter'],
    range: 'custom',
    rangeLabel: 'Nefertum Atelier — Custom Perfumes',
    concentration: 'Fine-Mist Anodized Vessel',
    family: 'Woody',
    top: 'Leak-Proof Twisting Brass Casing & Magnetic Cap',
    heart: 'Borosilicate Inner Vial Preserving Pure Extrait Oils',
    base: 'Micro-Cloud French Crimp Sprayer (120+ Mists per 8ml)',
    prices: { bottle: 1650, flacon50: 1650, flacon30: 1150, flacon15: 790, decant: 590, decant8: 550, decant5: 450, sample: 290 },
    volumes: { bottle: '3x 8ml Brass Atomizer Trio', flacon50: '3x 8ml Brass Atomizer Trio', flacon30: '2x 8ml Duo Atomizer Set', flacon15: '15ml Heavy Glass Sprayer', decant: '10ml Brushed Gold Atomizer', decant8: 'Single 8ml Brass Atomizer', decant5: '5ml Matte Pocket Atomizer', sample: '2ml Glass Vial Pack (3x)' },
    accord: 'Refillable Travel Hardware & Decant Vessel',
    season: 'Everyday Pocket & Flight Carry-On',
    longevity: 'Lifetime Refillable',
    sillage: 'Ultra-Fine Mist',
    color: '#3b3022',
    accent: '#d4af37',
    desc: 'Precision-machined brushed brass travel atomizer with replaceable borosilicate glass core, crafted in Dhaka for carrying decants without evaporation.'
  }
};

export const BRAND_DIRECTORY = [
  {
    tier: 'atelier',
    title: 'Nefertum House (Dhaka)',
    subtitle: 'In-House Atelier & Signature Expressions',
    houses: [
      { name: 'Nefertum House', origin: 'Dhaka, Bangladesh', note: 'Expressions & Custom Atelier Extraits' }
    ]
  },
  {
    tier: 'niche',
    title: 'Niche Houses (A–Z)',
    subtitle: '100% Authentic Sealed & Hand-Decanted Haute Parfumerie',
    houses: [
      { name: 'Amouage', origin: 'Muscat, Oman', note: 'Royal Frankincense & Iris' },
      { name: 'Creed', origin: 'Paris / London', note: 'Heritage Millésime Allocations' },
      { name: 'Maison Francis Kurkdjian', origin: 'Paris, France', note: 'Extrait & Crystalline Ambergris' },
      { name: 'Nishane', origin: 'Istanbul, Turkey', note: 'High-Concentration Extrait de Parfum' },
      { name: 'Roja Parfums', origin: 'London, UK', note: 'Rare Citrus & Haute Perfumery' },
      { name: 'Xerjoff', origin: 'Turin, Italy', note: '1861 & Casamorati Collections' }
    ]
  },
  {
    tier: 'designer',
    title: 'Designer Classics (A–Z)',
    subtitle: 'Iconic European Maisons & Collector Miniatures',
    houses: [
      { name: 'Chanel', origin: 'Paris, France', note: 'Timeless Woody-Aromatic Icons' },
      { name: 'Dior', origin: 'Paris, France', note: 'Concentrated Elixirs & Signatures' },
      { name: 'Giorgio Armani', origin: 'Milan, Italy', note: 'Mediterranean Marine Parfums' },
      { name: 'Versace', origin: 'Milan, Italy', note: 'Collector Miniatures & Bold Amber' },
      { name: 'Yves Saint Laurent', origin: 'Paris, France', note: 'Couture Florals & Evening Intense' }
    ]
  },
  {
    tier: 'arabian',
    title: 'UAE & Arabian Houses (A–Z)',
    subtitle: 'High-Projection Dubai Perfumery Suited to Bangladesh',
    houses: [
      { name: 'Afnan', origin: 'Ajman, UAE', note: 'Refined Citrus & Amberwoods' },
      { name: 'Armaf', origin: 'Dubai, UAE', note: 'Limited Edition Collector Parfums' },
      { name: 'Lattafa', origin: 'Dubai, UAE', note: 'Spiced Gourmands & Oud Blends' },
      { name: 'Rasasi', origin: 'Dubai, UAE', note: 'High-Heat Fresh & Oriental Legends' }
    ]
  }
];

// SVG Artwork renderer for each image slot to guarantee pure aesthetic luxury
export function generateArtSVG(key, width = 600, height = 600) {
  const item = FRAGRANCES[key] || {
    name: 'Nefertum Accord',
    sub: 'Sacred Fragrance',
    color: '#1b3157',
    accent: '#d4af37'
  };

  const bg = item.color || '#16233b';
  const gold = item.accent || '#d4af37';
  const name = item.name || 'Nefertum Perfume';
  const sub = item.sub || 'Dhaka, Bangladesh';

  // Return a crisp, high-resolution SVG data URI with 100% valid W3C gradient syntax
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
    <defs>
      <linearGradient id="g_${key}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${bg}"/>
        <stop offset="50%" stop-color="${bg}" stop-opacity="0.85"/>
        <stop offset="100%" stop-color="#0e131d"/>
      </linearGradient>
      <radialGradient id="glow_${key}" cx="50%" cy="45%" r="65%">
        <stop offset="0%" stop-color="${gold}" stop-opacity="0.32"/>
        <stop offset="55%" stop-color="${gold}" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="glass_${key}" x1="20%" y1="10%" x2="80%" y2="90%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
        <stop offset="35%" stop-color="#ffffff" stop-opacity="0.06"/>
        <stop offset="70%" stop-color="#000000" stop-opacity="0.15"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0.18"/>
      </linearGradient>
      <linearGradient id="brass_${key}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fdf3cd"/>
        <stop offset="30%" stop-color="#d4af37"/>
        <stop offset="70%" stop-color="#9a7a24"/>
        <stop offset="100%" stop-color="#5a4511"/>
      </linearGradient>
      <linearGradient id="vignette_${key}" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stop-color="#0a0d14" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#0a0d14" stop-opacity="0"/>
      </linearGradient>
      <filter id="shadow_${key}" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="0" dy="16" stdDeviation="18" flood-color="#000000" flood-opacity="0.5"/>
      </filter>
    </defs>
    <!-- Background Canvas -->
    <rect width="${width}" height="${height}" fill="url(#g_${key})"/>
    <circle cx="${width/2}" cy="${height*0.46}" r="${width*0.42}" fill="url(#glow_${key})"/>

    <!-- Subtle Egyptian Hieroglyphic & Sacred Geometry Lines -->
    <g stroke="${gold}" stroke-opacity="0.14" stroke-width="1" fill="none">
      <circle cx="${width/2}" cy="${height*0.48}" r="${width*0.38}" stroke-dasharray="4,6"/>
      <circle cx="${width/2}" cy="${height*0.48}" r="${width*0.28}"/>
      <line x1="${width*0.1}" y1="${height*0.48}" x2="${width*0.9}" y2="${height*0.48}" stroke-dasharray="2,8"/>
      <line x1="${width/2}" y1="${height*0.1}" x2="${width/2}" y2="${height*0.86}" stroke-dasharray="2,8"/>
    </g>

    <!-- Luxury Perfume Flacon Silhouette -->
    <g filter="url(#shadow_${key})">
      <!-- Crystal Stopper -->
      <path d="M${width*0.42} ${height*0.22} L${width*0.58} ${height*0.22} L${width*0.55} ${height*0.30} L${width*0.45} ${height*0.30} Z" fill="url(#brass_${key})"/>
      <circle cx="${width/2}" cy="${height*0.19}" r="${width*0.06}" fill="url(#brass_${key})"/>
      <!-- Brass Collar & Atomizer -->
      <rect x="${width*0.45}" y="${height*0.30}" width="${width*0.1}" height="${height*0.055}" rx="3" fill="url(#brass_${key})"/>
      <line x1="${width*0.45}" y1="${height*0.32}" x2="${width*0.55}" y2="${height*0.32}" stroke="#fff" stroke-opacity="0.4" stroke-width="1.5"/>
      <!-- Flacon Shoulders & Heavy Crystal Body -->
      <rect x="${width*0.27}" y="${height*0.355}" width="${width*0.46}" height="${height*0.42}" rx="14" fill="#111622" stroke="url(#brass_${key})" stroke-width="1.8"/>
      <!-- Liquid Essence Core -->
      <rect x="${width*0.30}" y="${height*0.39}" width="${width*0.40}" height="${height*0.35}" rx="8" fill="${bg}" opacity="0.95"/>
      <!-- Glass Specular Reflection Highlight -->
      <rect x="${width*0.27}" y="${height*0.355}" width="${width*0.46}" height="${height*0.42}" rx="14" fill="url(#glass_${key})"/>
      <path d="M${width*0.30} ${height*0.37} L${width*0.34} ${height*0.37} L${width*0.34} ${height*0.74} L${width*0.30} ${height*0.74} Z" fill="#ffffff" opacity="0.22"/>
      <!-- Brass Inscription Plate -->
      <rect x="${width*0.33}" y="${height*0.46}" width="${width*0.34}" height="${height*0.18}" rx="4" fill="#0c1017" stroke="url(#brass_${key})" stroke-width="1.2"/>
      <!-- Sacred Lotus Wordmark Icon on Flacon -->
      <path d="M${width/2} ${height*0.49} C${width*0.52} ${height*0.51} ${width*0.54} ${height*0.53} ${width*0.54} ${height*0.55} C${width*0.54} ${height*0.57} ${width*0.52} ${height*0.58} ${width/2} ${height*0.59} C${width*0.48} ${height*0.58} ${width*0.46} ${height*0.57} ${width*0.46} ${height*0.55} C${width*0.46} ${height*0.53} ${width*0.48} ${height*0.51} ${width/2} ${height*0.49} Z" fill="none" stroke="${gold}" stroke-width="1.4"/>
      <text x="${width/2}" y="${height*0.57}" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="${width*0.024}" font-weight="600" fill="${gold}" letter-spacing="3.5">NEFERTUM</text>
      <text x="${width/2}" y="${height*0.61}" text-anchor="middle" font-family="'Schibsted Grotesk', sans-serif" font-size="${width*0.019}" fill="#e6d9b8" opacity="0.85" letter-spacing="1">${escapeXml((item.house && item.house !== 'Nefertum House' ? item.house : 'EXTRAIT DE PARFUM').toUpperCase().slice(0, 22))}</text>
    </g>

    <!-- Bottom Vignette & Typographic Metadata -->
    <rect y="${height*0.81}" width="${width}" height="${height*0.19}" fill="url(#vignette_${key})"/>
    <text x="${width*0.08}" y="${height*0.89}" font-family="'Schibsted Grotesk', sans-serif" font-size="${width*0.038}" font-weight="600" fill="#ffffff" letter-spacing="-0.5">${escapeXml(name)}</text>
    <text x="${width*0.08}" y="${height*0.93}" font-family="'IBM Plex Mono', monospace" font-size="${width*0.023}" fill="${gold}" letter-spacing="1.5">${escapeXml(sub.toUpperCase())}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function escapeXml(unsafe) {
  return String(unsafe).replace(/[<>&'"]/g, c => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
    }
  });
}
