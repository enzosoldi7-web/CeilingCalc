import {
  AnchorPreset,
  ArticlesCatalog,
  FixtureMeta,
  FixtureType,
  HangerPreset,
  PanelPreset,
  ProfilePreset,
  RoomConfig,
  WallAnglePreset,
} from '../types/ceiling';

/**
 * Catalogo ufficiale Akifix® / ITP® Ceiling — Controsoffitti Modulari,
 * Strutture a T, Cornici Perimetrali, Sospensioni e Fissaggi a Solaio.
 * Specifiche tecniche conformi alle schede tecniche EN 13964 / EN 13501-1.
 */
export const DEFAULT_AKIFIX_CEILING_CATALOG: ArticlesCatalog = {
  panels: [
    {
      id: 'st-13001-fissured',
      sku: 'ST13001.00',
      name: 'Akifix Star Tone™ Fissured 13 mm',
      catalogLine: 'Akifix Star Tone™',
      material: 'Fibra minerale biosolubile fessurata',
      edgeType: 'Lay-on',
      thicknessMm: 13,
      weightKgM2: 3.0,
      packTiles: 18, // 6,48 m²
      unitPriceM2: 12.8,
      fireClass: 'A2-s1,d0',
      humidityResistance: '85% UHR',
      acousticAlphaW: 0.55,
      cacDb: 35,
      standardRef: 'EN 13964',
      notes: 'Superficie finemente fessurata bianca, riflessione luce ~85%, posa in appoggio Lay-on su SL24.',
    },
    {
      id: 'st-13002-sanded',
      sku: 'ST13002.00',
      name: 'Akifix Star Tone™ Sanded 13 mm',
      catalogLine: 'Akifix Star Tone™',
      material: 'Fibra minerale granulata / sabbiata',
      edgeType: 'Lay-on',
      thicknessMm: 13,
      weightKgM2: 3.0,
      packTiles: 18, // 6,48 m²
      unitPriceM2: 13.2,
      fireClass: 'A2-s1,d0',
      humidityResistance: '85% UHR',
      acousticAlphaW: 0.55,
      cacDb: 34,
      standardRef: 'EN 13964',
      notes: 'Superficie bocciata bianca uniforme, posa in appoggio su orditure T24 / T15.',
    },
    {
      id: 'st-13003-smooth',
      sku: 'ST13003.00',
      name: 'Akifix Star Tone™ Smooth 13 mm',
      catalogLine: 'Akifix Star Tone™',
      material: 'Fibra minerale liscia',
      edgeType: 'Lay-on',
      thicknessMm: 13,
      weightKgM2: 3.4,
      packTiles: 18, // 6,48 m²
      unitPriceM2: 14.9,
      fireClass: 'A2-s1,d0',
      humidityResistance: '85% UHR',
      acousticAlphaW: 0.5,
      cacDb: 35,
      standardRef: 'EN 13964',
      notes: 'Superficie liscia opaca ad alta riflessione luminosa per uffici e sale direzionali.',
    },
    {
      id: 'st-13005-micro',
      sku: 'ST13005.00',
      name: 'Akifix Star Tone™ Sanded Micro 13 mm',
      catalogLine: 'Akifix Star Tone™',
      material: 'Fibra minerale microforata',
      edgeType: 'Lay-on',
      thicknessMm: 13,
      weightKgM2: 3.2,
      packTiles: 18, // 6,48 m²
      unitPriceM2: 15.6,
      fireClass: 'A2-s1,d0',
      humidityResistance: '85% UHR',
      acousticAlphaW: 0.6,
      cacDb: 35,
      standardRef: 'EN 13964',
      notes: 'Finitura sabbiata microforata per maggiore assorbimento acustico.',
    },
    {
      id: 'st-15102-sanded',
      sku: 'ST15102.24',
      name: 'Akifix Star Tone™ Sanded 15 mm (Lay-in)',
      catalogLine: 'Akifix Star Tone™',
      material: 'Fibra minerale acustica ad alta densità',
      edgeType: 'Lay-in 24',
      thicknessMm: 15,
      weightKgM2: 3.7,
      packTiles: 16, // 5,76 m²
      unitPriceM2: 17.4,
      fireClass: 'A2-s1,d0',
      humidityResistance: '90% UHR',
      acousticAlphaW: 0.65,
      cacDb: 36,
      standardRef: 'EN 13964 · REI 120',
      notes: 'Pannello 15 mm con bordo ribassato Lay-in per orditura T24 e prestazioni antincendio.',
    },
    {
      id: 'sg-09001-classic',
      sku: 'SG09001.00',
      name: 'Akifix Star Gyps™ Classic 9 mm',
      catalogLine: 'Akifix Star Gyps™',
      material: 'Gesso rivestito vinilico + retro alluminio',
      edgeType: 'Lay-on',
      thicknessMm: 9,
      weightKgM2: 7.0,
      packTiles: 8, // 2,88 m²
      unitPriceM2: 16.5,
      fireClass: 'B-s1,d0',
      humidityResistance: '90% UHR',
      acousticAlphaW: 0.15,
      cacDb: 38,
      standardRef: 'EN 13964:2007',
      notes: 'Membrana vinilica bianca lavabile/igienizzabile e lamina d’alluminio sul retro.',
    },
    {
      id: 'sm-01w-f0',
      sku: 'SM01W/F0',
      name: 'Akifix Star Metal™ Liscio RAL 9003',
      catalogLine: 'Akifix Star Metal™',
      material: 'Acciaio zincato 0,5 mm preverniciato',
      edgeType: 'Lay-on',
      thicknessMm: 15,
      weightKgM2: 4.0,
      packTiles: 20, // 7,20 m²
      unitPriceM2: 31.5,
      fireClass: 'A1',
      humidityResistance: '95% UHR',
      acousticAlphaW: 0.1,
      standardRef: 'EN 13964',
      notes: 'Pannello metallico liscio Bianco RAL 9003 incombustibile A1, resistente fino al 95% UHR.',
    },
    {
      id: 'sm-01w-f1',
      sku: 'SM01W/F1',
      name: 'Akifix Star Metal™ Microforato F1 + TNT',
      catalogLine: 'Akifix Star Metal™',
      material: 'Acciaio zincato microforato Ø 2 mm + TNT acustico',
      edgeType: 'Lay-on',
      thicknessMm: 15,
      weightKgM2: 4.0,
      packTiles: 20, // 7,20 m²
      unitPriceM2: 35.8,
      fireClass: 'A2-s1,d0',
      humidityResistance: '95% UHR',
      acousticAlphaW: 0.7,
      standardRef: 'EN 13964',
      notes: 'Foratura totale F1 Ø 2 mm con feltro fonoassorbente posteriore in TNT nero.',
    },
  ],
  profiles: [
    {
      id: 'SL24',
      name: 'Akifix Star Line™ T24 (SL24 · 24×38 mm · L 3600 mm)',
      catalogLine: 'Akifix Star Line™',
      seriesLabel: 'Akifix SL24',
      faceWidthMm: 24,
      mainHeightMm: 38,
      mainLengthMm: 3600,
      mainSku: 'SL3600W',
      cross1200Sku: 'SL1200W',
      cross600Sku: 'SL0600W',
      mainPackSize: 25, // 25 pz = 90 ml (30 kg)
      cross1200PackSize: 50, // 50 pz = 60 ml (17 kg)
      cross600PackSize: 75, // 75 pz = 45 ml (13 kg)
      mainUnitPrice: 7.6,
      cross1200UnitPrice: 2.55,
      cross600UnitPrice: 1.4,
      ixMainMm4: 18600,
      ixCross1200Mm4: 13400,
      selfWeightKgM2: 1.0,
      maxLoadKgM2At1200: 15.0,
      maxCrossLoadKg: 16.0,
      fireClass: 'A1',
      loadClass: 'Classe 1 EN 13964',
      notes: 'Orditura a vista base 24 mm · peso proprio 0,30 kg/ml · imballo portanti 90 ml / 30 kg.',
    },
    {
      id: 'SL15',
      name: 'Akifix Star Line™ T15 (SL15 · 15×38 mm · L 3600 mm)',
      catalogLine: 'Akifix Star Line™',
      seriesLabel: 'Akifix SL15',
      faceWidthMm: 15,
      mainHeightMm: 38,
      mainLengthMm: 3600,
      mainSku: 'SLN3600W',
      cross1200Sku: 'SLN1200W',
      cross600Sku: 'SLN0600W',
      mainPackSize: 25, // 90 ml
      cross1200PackSize: 50, // 60 ml
      cross600PackSize: 75, // 45 ml
      mainUnitPrice: 8.2,
      cross1200UnitPrice: 2.75,
      cross600UnitPrice: 1.5,
      ixMainMm4: 15900,
      ixCross1200Mm4: 11200,
      selfWeightKgM2: 1.0,
      maxLoadKgM2At1200: 14.0,
      maxCrossLoadKg: 13.5,
      fireClass: 'A1',
      loadClass: 'Classe 1 EN 13964',
      notes: 'Struttura a vista snella da 15 mm con aggancio rapido a scatto.',
    },
    {
      id: 'UT15',
      name: 'Akifix Extraline™ UT15 (15×42 mm · L 3600 mm)',
      catalogLine: 'Akifix Extraline™',
      seriesLabel: 'Akifix UT15',
      faceWidthMm: 15,
      mainHeightMm: 42,
      mainLengthMm: 3600,
      mainSku: 'UT3600WW',
      cross1200Sku: 'UT1200WW',
      cross600Sku: 'UT0600WW',
      mainPackSize: 25, // 90 ml
      cross1200PackSize: 50, // 60 ml
      cross600PackSize: 75, // 45 ml
      mainUnitPrice: 9.4,
      cross1200UnitPrice: 3.15,
      cross600UnitPrice: 1.75,
      ixMainMm4: 20400,
      ixCross1200Mm4: 13800,
      selfWeightKgM2: 1.05,
      maxLoadKgM2At1200: 17.5,
      maxCrossLoadKg: 15.5,
      fireClass: 'A1',
      loadClass: 'Classe 1 EN 13964',
      notes: 'Profilo architetturale con altezza ribassata/scanalata 15×42 mm ad alta rigidità flessionale.',
    },
  ],
  hangers: [
    {
      id: 'namcsu-14020',
      sku: 'NAMCSU14020',
      name: 'Akifix Doppio Pendino con Molla piega "I" Ø 4 mm',
      catalogLine: 'Akifix Ceiling NAMCSU',
      capacityKg: 40,
      wireDiameterMm: 4,
      adjustmentRangeMm: '200–1500 mm',
      packSize: 100,
      unitPrice: 0.95,
      standardRef: 'CE EN 13964',
      notes: 'Filo acciaio zincato cotto Ø 4 mm preassemblato con molla doppia Deltatone.',
    },
    {
      id: 'namcsu-11005',
      sku: 'NAMCSU11005',
      name: 'Akifix Gancio Doppia Piega Anti-Basculamento per T',
      catalogLine: 'Akifix Ceiling NAMCSU',
      capacityKg: 65,
      wireDiameterMm: 4,
      adjustmentRangeMm: '150–1500 mm',
      packSize: 100,
      unitPrice: 1.35,
      standardRef: 'CE EN 13964 (115 kgf gancio)',
      notes: 'Gancio rinforzato anti-basculamento con molla Deltatone specifico per profili a T.',
    },
    {
      id: 'namcsu-11001ns',
      sku: 'NAMCSU11001NS',
      name: 'Akifix Sistema Rigido Nonius (Sup. + Inf. + Copiglia)',
      catalogLine: 'Akifix Ceiling NAMCSU',
      capacityKg: 40,
      wireDiameterMm: 0,
      adjustmentRangeMm: '200–2000 mm',
      packSize: 50,
      unitPrice: 2.35,
      standardRef: 'CE EN 13964',
      notes: 'Sospensione rigida antioscillazione con regolazione micrometrica a copiglia di sicurezza.',
    },
    {
      id: 'namcsu-13001',
      sku: 'NAMCSU13001',
      name: 'Akifix Pendino Rigido Ø 4 mm con Ancorina a Bascula',
      catalogLine: 'Akifix Ceiling NAMCSU',
      capacityKg: 35,
      wireDiameterMm: 4,
      adjustmentRangeMm: '300–1500 mm',
      packSize: 100,
      unitPrice: 1.45,
      standardRef: 'CE EN 13964',
      notes: 'Corpo unico bascula + filo Ø 4 mm con rondella C70 anti-gioco per laterizio forato.',
    },
  ],
  anchors: [
    {
      id: 'nf-21001',
      sku: 'NF21001',
      name: 'Akifix Tassello Acciaio Espansione Tripla Ø 8×45',
      catalogLine: 'Akifix Fissaggi NF',
      capacityKg: 110,
      substrate: 'Calcestruzzo / Muratura piena',
      dimensionsLabel: 'Ø 8×45 mm',
      packSize: 100,
      unitPrice: 0.65,
      standardRef: 'CE EN 13964',
      notes: 'Tassello metallico ad espansione con vite e rondella certificato per sospensioni a soffitto.',
    },
    {
      id: 'nf-10003',
      sku: 'NF10003',
      name: 'Akifix Tassello a Percussione Devil™ Ø 6×38',
      catalogLine: 'Akifix Fissaggi NF',
      capacityKg: 45,
      substrate: 'Calcestruzzo / Laterizio pieno e forato',
      dimensionsLabel: 'Ø 6×38 mm',
      packSize: 200,
      unitPrice: 0.28,
      standardRef: 'EN 13964',
      notes: 'Tassello in nylon con chiodo zincato a percussione a testa larga bombata.',
    },
    {
      id: 'nf-39007oc',
      sku: 'NF39007OC',
      name: 'Akifix Tassello Spillo™ Acciaio con Occhiolo',
      catalogLine: 'Akifix Fissaggi NF',
      capacityKg: 25,
      substrate: 'Soffitto a percussione diretta',
      dimensionsLabel: 'Occhiolo chiuso',
      packSize: 100,
      unitPrice: 0.48,
      standardRef: 'EN 13964',
      notes: 'Installazione rapida a percussione senza preforo per pendinature leggere a filo.',
    },
  ],
  wallAngles: [
    {
      id: 'as-3000w',
      sku: 'AS3000W',
      name: 'Akifix Cornice Perimetrale "L" Bianco 24×24 mm',
      catalogLine: 'Akifix Star Line™',
      faceWidthMm: 24,
      heightMm: 24,
      thicknessMm: 0.4,
      lengthMm: 3000,
      colorName: 'Bianco',
      packSize: 40, // 120 ml = 20 kg
      unitPrice: 4.85,
      fireClass: 'A1',
      standardRef: 'EN 13964',
      notes: 'Acciaio zincato spessore 0,40 mm, confezione 40 barre = 120 ml (20 kg).',
    },
    {
      id: 'as-3000s',
      sku: 'AS3000S',
      name: 'Akifix Cornice Perimetrale "L" Argento 24×24 mm',
      catalogLine: 'Akifix Star Line™',
      faceWidthMm: 24,
      heightMm: 24,
      thicknessMm: 0.4,
      lengthMm: 3000,
      colorName: 'Argento',
      packSize: 40, // 120 ml = 20 kg
      unitPrice: 5.2,
      fireClass: 'A1',
      standardRef: 'EN 13964',
      notes: 'Acciaio zincato finitura argento, confezione 40 barre = 120 ml (20 kg).',
    },
    {
      id: 'as-3000n',
      sku: 'AS3000N',
      name: 'Akifix Cornice Perimetrale "L" Nero 24×24 mm',
      catalogLine: 'Akifix Star Line™',
      faceWidthMm: 24,
      heightMm: 24,
      thicknessMm: 0.4,
      lengthMm: 3000,
      colorName: 'Nero',
      packSize: 30, // 90 ml = 15 kg
      unitPrice: 5.4,
      fireClass: 'A1',
      standardRef: 'EN 13964',
      notes: 'Acciaio preverniciato nero opaco, confezione 30 barre = 90 ml (15 kg).',
    },
  ],
};

// Backwards-compatible exports initialized to the official Akifix Ceiling catalog
export const PANEL_PRESETS: PanelPreset[] = DEFAULT_AKIFIX_CEILING_CATALOG.panels;
export const PROFILE_PRESETS: Record<string, ProfilePreset> = Object.fromEntries(
  DEFAULT_AKIFIX_CEILING_CATALOG.profiles.map((p) => [p.id, p])
);
export const HANGER_PRESETS: HangerPreset[] = DEFAULT_AKIFIX_CEILING_CATALOG.hangers;
export const ANCHOR_PRESETS: AnchorPreset[] = DEFAULT_AKIFIX_CEILING_CATALOG.anchors;
export const WALL_ANGLE_PRESETS: WallAnglePreset[] = DEFAULT_AKIFIX_CEILING_CATALOG.wallAngles;

export const FIXTURE_CATALOG: Record<FixtureType, FixtureMeta> = {
  plafoniera: {
    type: 'plafoniera',
    label: 'Plafoniera LED 60×60 (4,2 kg)',
    shortLabel: 'LED',
    weightKg: 4.2,
    color: '#D97706',
  },
  diffusore: {
    type: 'diffusore',
    label: 'Diffusore Aria 60×60 (6,5 kg)',
    shortLabel: 'ARIA',
    weightKg: 6.5,
    color: '#0284C7',
  },
  botola: {
    type: 'botola',
    label: 'Botola Ispezione 60×60 (5,0 kg)',
    shortLabel: 'BOT',
    weightKg: 5.0,
    color: '#475569',
  },
  carico: {
    type: 'carico',
    label: 'Carico Extra Puntuale (8,0 kg)',
    shortLabel: 'EXTRA',
    weightKg: 8.0,
    color: '#DC2626',
  },
};

export const DEFAULT_BASE_PRICES: Record<string, number> = {
  SL3600W: 7.6,
  SL1200W: 2.55,
  SL0600W: 1.4,
  SLN3600W: 8.2,
  SLN1200W: 2.75,
  SLN0600W: 1.5,
  UT3600WW: 9.4,
  UT1200WW: 3.15,
  UT0600WW: 1.75,
  AS3000W: 4.85,
  AS3000S: 5.2,
  AS3000N: 5.4,
  NAMCSU12010: 24.0,
  'AS-VELETTA': 16.5,
  NAMCSU38001XSPK: 5.8,
};

const EMPTY_PANEL_FALLBACK: PanelPreset = {
  id: 'missing-panel',
  sku: 'N/D',
  name: 'Nessun pannello selezionato nel catalogo',
  catalogLine: 'Catalogo vuoto',
  material: 'Non specificato',
  edgeType: 'Lay-on',
  thicknessMm: 13,
  weightKgM2: 3.5,
  packTiles: 16,
  unitPriceM2: 0,
};

const EMPTY_PROFILE_FALLBACK: ProfilePreset = {
  id: 'missing-profile',
  name: 'Nessun profilo selezionato nel catalogo',
  catalogLine: 'Catalogo vuoto',
  seriesLabel: 'N/D',
  faceWidthMm: 24,
  mainHeightMm: 38,
  mainLengthMm: 3600,
  mainSku: 'N/D-3600',
  cross1200Sku: 'N/D-1200',
  cross600Sku: 'N/D-0600',
  mainPackSize: 25,
  cross1200PackSize: 50,
  cross600PackSize: 75,
  mainUnitPrice: 0,
  cross1200UnitPrice: 0,
  cross600UnitPrice: 0,
  ixMainMm4: 18600,
  ixCross1200Mm4: 13400,
  selfWeightKgM2: 1.0,
  maxLoadKgM2At1200: 15.0,
  maxCrossLoadKg: 15.0,
};

const EMPTY_HANGER_FALLBACK: HangerPreset = {
  id: 'missing-hanger',
  sku: 'N/D',
  name: 'Nessuna sospensione selezionata nel catalogo',
  catalogLine: 'Catalogo vuoto',
  capacityKg: 40,
  packSize: 100,
  unitPrice: 0,
};

const EMPTY_ANCHOR_FALLBACK: AnchorPreset = {
  id: 'missing-anchor',
  sku: 'N/D',
  name: 'Nessun fissaggio selezionato nel catalogo',
  catalogLine: 'Catalogo vuoto',
  capacityKg: 45,
  packSize: 100,
  unitPrice: 0,
};

const EMPTY_WALL_ANGLE_FALLBACK: WallAnglePreset = {
  id: 'missing-wall-angle',
  sku: 'N/D',
  name: 'Nessuna cornice perimetrale selezionata nel catalogo',
  catalogLine: 'Catalogo vuoto',
  faceWidthMm: 24,
  heightMm: 24,
  thicknessMm: 0.4,
  lengthMm: 3000,
  colorName: 'Bianco',
  packSize: 40,
  unitPrice: 0,
};

const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function safeCatalogKey(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || UNSAFE_OBJECT_KEYS.has(trimmed) || trimmed.length > 128) return fallback;
  return trimmed;
}

function isValidCatalogId(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  return trimmed.length > 0 && trimmed.length <= 128 && !UNSAFE_OBJECT_KEYS.has(trimmed);
}

function finiteRange(raw: unknown, min: number, max: number, fallback: number): number {
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
    return fallback;
  }
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function optionalFiniteRange(raw: unknown, min: number, max: number): number | undefined {
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) {
    return undefined;
  }
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return undefined;
  return Math.max(min, Math.min(max, num));
}

export function cloneArticlesCatalog(cat: ArticlesCatalog): ArticlesCatalog {
  return {
    panels: cat.panels.map((p) => ({ ...p })),
    profiles: cat.profiles.map((p) => ({ ...p })),
    hangers: cat.hangers.map((h) => ({ ...h })),
    anchors: cat.anchors.map((a) => ({ ...a })),
    wallAngles: cat.wallAngles.map((w) => ({ ...w })),
  };
}

export function normalizeArticlesCatalog(raw: unknown): ArticlesCatalog {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG);
  }
  const obj = raw as Partial<ArticlesCatalog>;
  const safePanels: PanelPreset[] = Array.isArray(obj.panels)
    ? obj.panels
        .filter((p): p is PanelPreset => Boolean(p && typeof p === 'object' && !Array.isArray(p) && isValidCatalogId(p.id)))
        .map((p) => {
          const id = p.id.trim();
          const cacVal = optionalFiniteRange(p.cacDb, 0, 120);
          return {
            id,
            sku: safeCatalogKey(p.sku, id),
            name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Pannello Akifix',
            catalogLine:
              typeof p.catalogLine === 'string' && p.catalogLine.trim()
                ? p.catalogLine.trim()
                : 'Akifix Ceiling',
            material:
              typeof p.material === 'string' && p.material.trim()
                ? p.material.trim()
                : 'Fibra minerale',
            edgeType: typeof p.edgeType === 'string' && p.edgeType.trim() ? p.edgeType.trim() : 'Lay-on',
            thicknessMm: finiteRange(p.thicknessMm, 0.4, 200, 13),
            weightKgM2: finiteRange(p.weightKgM2, 0.5, 100, 3.5),
            packTiles: Math.round(finiteRange(p.packTiles, 1, 1000, 16)),
            unitPriceM2: finiteRange(p.unitPriceM2, 0, 100000, 0),
            fireClass: typeof p.fireClass === 'string' && p.fireClass.trim() ? p.fireClass.trim() : undefined,
            humidityResistance:
              typeof p.humidityResistance === 'string' && p.humidityResistance.trim()
                ? p.humidityResistance.trim()
                : undefined,
            acousticAlphaW: optionalFiniteRange(p.acousticAlphaW, 0, 1),
            cacDb: cacVal !== undefined ? Math.round(cacVal) : undefined,
            standardRef:
              typeof p.standardRef === 'string' && p.standardRef.trim() ? p.standardRef.trim() : undefined,
            notes: typeof p.notes === 'string' && p.notes.trim() ? p.notes.trim() : undefined,
          };
        })
    : cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG).panels;

  const safeProfiles: ProfilePreset[] = Array.isArray(obj.profiles)
    ? obj.profiles
        .filter((p): p is ProfilePreset => Boolean(p && typeof p === 'object' && !Array.isArray(p) && isValidCatalogId(p.id)))
        .map((p) => {
          const id = p.id.trim();
          return {
            id,
            name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Profilo Akifix',
            catalogLine:
              typeof p.catalogLine === 'string' && p.catalogLine.trim()
                ? p.catalogLine.trim()
                : 'Akifix Star Line™',
            seriesLabel: safeCatalogKey(p.seriesLabel, id),
            faceWidthMm: finiteRange(p.faceWidthMm, 10, 100, 24),
            mainHeightMm: finiteRange(p.mainHeightMm, 20, 150, 38),
            mainLengthMm: finiteRange(p.mainLengthMm, 1200, 10000, 3600),
            mainSku: safeCatalogKey(p.mainSku, `${id}-3600`),
            cross1200Sku: safeCatalogKey(p.cross1200Sku, `${id}-1200`),
            cross600Sku: safeCatalogKey(p.cross600Sku, `${id}-0600`),
            mainPackSize: Math.round(finiteRange(p.mainPackSize, 1, 1000, 25)),
            cross1200PackSize: Math.round(finiteRange(p.cross1200PackSize, 1, 1000, 50)),
            cross600PackSize: Math.round(finiteRange(p.cross600PackSize, 1, 1000, 75)),
            mainUnitPrice: finiteRange(p.mainUnitPrice, 0, 100000, 0),
            cross1200UnitPrice: finiteRange(p.cross1200UnitPrice, 0, 100000, 0),
            cross600UnitPrice: finiteRange(p.cross600UnitPrice, 0, 100000, 0),
            ixMainMm4: finiteRange(p.ixMainMm4, 1000, 1000000, 18600),
            ixCross1200Mm4: finiteRange(p.ixCross1200Mm4, 1000, 1000000, 13400),
            selfWeightKgM2: finiteRange(p.selfWeightKgM2, 0.2, 20, 1.0),
            maxLoadKgM2At1200: finiteRange(p.maxLoadKgM2At1200, 2, 200, 15.0),
            maxCrossLoadKg: finiteRange(p.maxCrossLoadKg, 2, 200, 16.0),
            fireClass: typeof p.fireClass === 'string' && p.fireClass.trim() ? p.fireClass.trim() : undefined,
            loadClass: typeof p.loadClass === 'string' && p.loadClass.trim() ? p.loadClass.trim() : undefined,
            notes: typeof p.notes === 'string' && p.notes.trim() ? p.notes.trim() : undefined,
          };
        })
    : cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG).profiles;

  const safeHangers: HangerPreset[] = Array.isArray(obj.hangers)
    ? obj.hangers
        .filter((h): h is HangerPreset => Boolean(h && typeof h === 'object' && !Array.isArray(h) && isValidCatalogId(h.id)))
        .map((h) => {
          const id = h.id.trim();
          return {
            id,
            sku: safeCatalogKey(h.sku, id),
            name: typeof h.name === 'string' && h.name.trim() ? h.name.trim() : 'Sospensione Akifix',
            catalogLine:
              typeof h.catalogLine === 'string' && h.catalogLine.trim()
                ? h.catalogLine.trim()
                : 'Akifix Ceiling NAMCSU',
            capacityKg: finiteRange(h.capacityKg, 5, 1000, 40),
            wireDiameterMm: optionalFiniteRange(h.wireDiameterMm, 0, 50),
            adjustmentRangeMm:
              typeof h.adjustmentRangeMm === 'string' && h.adjustmentRangeMm.trim()
                ? h.adjustmentRangeMm.trim()
                : undefined,
            packSize: Math.round(finiteRange(h.packSize, 1, 5000, 100)),
            unitPrice: finiteRange(h.unitPrice, 0, 100000, 0),
            standardRef:
              typeof h.standardRef === 'string' && h.standardRef.trim() ? h.standardRef.trim() : undefined,
            notes: typeof h.notes === 'string' && h.notes.trim() ? h.notes.trim() : undefined,
          };
        })
    : cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG).hangers;

  const safeAnchors: AnchorPreset[] = Array.isArray(obj.anchors)
    ? obj.anchors
        .filter((a): a is AnchorPreset => Boolean(a && typeof a === 'object' && !Array.isArray(a) && isValidCatalogId(a.id)))
        .map((a) => {
          const id = a.id.trim();
          return {
            id,
            sku: safeCatalogKey(a.sku, id),
            name: typeof a.name === 'string' && a.name.trim() ? a.name.trim() : 'Fissaggio Akifix',
            catalogLine:
              typeof a.catalogLine === 'string' && a.catalogLine.trim()
                ? a.catalogLine.trim()
                : 'Akifix Fissaggi NF',
            capacityKg: finiteRange(a.capacityKg, 5, 1000, 45),
            substrate: typeof a.substrate === 'string' && a.substrate.trim() ? a.substrate.trim() : undefined,
            dimensionsLabel:
              typeof a.dimensionsLabel === 'string' && a.dimensionsLabel.trim()
                ? a.dimensionsLabel.trim()
                : undefined,
            packSize: Math.round(finiteRange(a.packSize, 1, 5000, 100)),
            unitPrice: finiteRange(a.unitPrice, 0, 100000, 0),
            standardRef:
              typeof a.standardRef === 'string' && a.standardRef.trim() ? a.standardRef.trim() : undefined,
            notes: typeof a.notes === 'string' && a.notes.trim() ? a.notes.trim() : undefined,
          };
        })
    : cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG).anchors;

  const safeWallAngles: WallAnglePreset[] = Array.isArray(obj.wallAngles)
    ? obj.wallAngles
        .filter((w): w is WallAnglePreset => Boolean(w && typeof w === 'object' && !Array.isArray(w) && isValidCatalogId(w.id)))
        .map((w) => {
          const id = w.id.trim();
          return {
            id,
            sku: safeCatalogKey(w.sku, id),
            name:
              typeof w.name === 'string' && w.name.trim()
                ? w.name.trim()
                : 'Cornice Perimetrale Akifix',
            catalogLine:
              typeof w.catalogLine === 'string' && w.catalogLine.trim()
                ? w.catalogLine.trim()
                : 'Akifix Star Line™',
            faceWidthMm: finiteRange(w.faceWidthMm, 12, 100, 24),
            heightMm: finiteRange(w.heightMm, 12, 100, 24),
            thicknessMm: finiteRange(w.thicknessMm, 0.2, 5, 0.4),
            lengthMm: finiteRange(w.lengthMm, 1000, 10000, 3000),
            colorName: typeof w.colorName === 'string' && w.colorName.trim() ? w.colorName.trim() : 'Bianco',
            packSize: Math.round(finiteRange(w.packSize, 1, 1000, 40)),
            unitPrice: finiteRange(w.unitPrice, 0, 100000, 0),
            fireClass: typeof w.fireClass === 'string' && w.fireClass.trim() ? w.fireClass.trim() : undefined,
            standardRef:
              typeof w.standardRef === 'string' && w.standardRef.trim() ? w.standardRef.trim() : undefined,
            notes: typeof w.notes === 'string' && w.notes.trim() ? w.notes.trim() : undefined,
          };
        })
    : cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG).wallAngles;

  return {
    panels: safePanels,
    profiles: safeProfiles,
    hangers: safeHangers,
    anchors: safeAnchors,
    wallAngles: safeWallAngles,
  };
}

export function resolveCatalogSelection(
  room: RoomConfig,
  catalog: ArticlesCatalog = DEFAULT_AKIFIX_CEILING_CATALOG
): {
  panel: PanelPreset;
  profile: ProfilePreset;
  hanger: HangerPreset;
  anchor: AnchorPreset;
  wallAngle: WallAnglePreset;
} {
  const panel =
    catalog.panels.find((p) => p.id === room.panelTypeId) ||
    catalog.panels[0] ||
    EMPTY_PANEL_FALLBACK;
  const profile =
    catalog.profiles.find((p) => p.id === room.profileSystemId) ||
    catalog.profiles[0] ||
    EMPTY_PROFILE_FALLBACK;
  const hanger =
    catalog.hangers.find((h) => h.id === room.hangerTypeId) ||
    catalog.hangers[0] ||
    EMPTY_HANGER_FALLBACK;
  const anchor =
    catalog.anchors.find((a) => a.id === room.anchorTypeId) ||
    catalog.anchors[0] ||
    EMPTY_ANCHOR_FALLBACK;
  const wallAngle =
    (room.wallAngleId ? catalog.wallAngles.find((w) => w.id === room.wallAngleId) : undefined) ||
    catalog.wallAngles.find((w) => w.faceWidthMm === room.wallAngleWidthMm) ||
    catalog.wallAngles[0] ||
    EMPTY_WALL_ANGLE_FALLBACK;

  return { panel, profile, hanger, anchor, wallAngle };
}

const LEGACY_PANEL_MAP: Record<string, string> = {
  'fibra-min-15': 'st-15102-sanded',
  'fibra-acustica-20': 'st-13001-fissured',
  'lana-roccia-20': 'st-13005-micro',
  'cartongesso-12': 'sg-09001-classic',
  'acciaio-micro': 'sm-01w-f1',
  'alluminio-micro': 'sm-01w-f0',
  custom: 'st-13003-smooth',
};

const LEGACY_PROFILE_MAP: Record<string, string> = {
  'T24-38': 'SL24',
  'T24-32': 'SL24',
  'T15-38': 'SL15',
};

const LEGACY_HANGER_MAP: Record<string, string> = {
  'molla-doppia': 'namcsu-14020',
  'nonius-rigido': 'namcsu-11001ns',
  'barra-m6': 'namcsu-11005',
};

const LEGACY_ANCHOR_MAP: Record<string, string> = {
  'tassello-acciaio': 'nf-21001',
  'tassello-nylon-cls': 'nf-10003',
  'morsetto-trave': 'nf-39007oc',
};

export function migrateLegacyPanelId(id?: string): string {
  if (!id) return 'st-13002-sanded';
  return LEGACY_PANEL_MAP[id] || id;
}

export function migrateLegacyProfileId(id?: string): string {
  if (!id) return 'SL24';
  return LEGACY_PROFILE_MAP[id] || id;
}

export function migrateLegacyHangerId(id?: string): string {
  if (!id) return 'namcsu-14020';
  return LEGACY_HANGER_MAP[id] || id;
}

export function migrateLegacyAnchorId(id?: string): string {
  if (!id) return 'nf-21001';
  return LEGACY_ANCHOR_MAP[id] || id;
}
