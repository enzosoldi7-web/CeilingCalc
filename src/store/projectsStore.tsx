import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  cloneArticlesCatalog,
  DEFAULT_AKIFIX_CEILING_CATALOG,
  migrateLegacyAnchorId,
  migrateLegacyHangerId,
  migrateLegacyPanelId,
  migrateLegacyProfileId,
  normalizeArticlesCatalog,
} from '../engine/catalog';
import { calculateRoomStructural, computeAutoFramingPatch } from '../engine/structuralEngine';
import {
  AnchorPreset,
  ArticleCategory,
  ArticlesCatalog,
  CompanyProfile,
  CurvedWallsMap,
  CutCorner,
  FixturePlacement,
  FixtureType,
  GridAlignment,
  HangerPreset,
  ObstacleType,
  OuterWallSide,
  PanelPreset,
  PriceOverrides,
  ProfilePreset,
  Project,
  RoomConfig,
  RoomObstacle,
  StructuralResult,
  WallAnglePreset,
  WallOpening,
  WallOpeningType,
} from '../types/ceiling';

const STORAGE_KEY = 'struttura60_projects_v3';
const COMPANY_STORAGE_KEY = 'struttura60_company_v1';
const CATALOG_STORAGE_KEY = 'struttura60_akifix_ceiling_catalog_v1';

const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  companyName: '',
  vatNumber: '',
  address: '',
  phone: '',
  email: '',
  laborPricePerM2: 0,
  discountPercent: 0,
  vatPercent: 22,
  quoteNotes:
    'Validità offerta 30 gg. Inclusa ferramenta standard Akifix; escluse assistenze murarie e impianti elettrici/HVAC se non diversamente concordato.',
  globalPriceList: {},
};

const DEFAULT_PROJECTS: Project[] = [
  {
    id: 'comm-01',
    code: 'COM-2026-014',
    name: 'Palazzina Uffici Torre Nord — Piano 2',
    client: 'Immobilgest S.p.A.',
    clientAddress: 'Via Indipendenza 44, Bologna',
    clientContact: 'ufficio.tecnico@immobilgest.it · 051 442910',
    location: 'Bologna (BO)',
    designer: 'Ing. Marco Bellini',
    notes: 'Controsoffitto modulare acustico 60×60 uffici direzionali e sala riunioni.',
    updatedAt: '2026-12-01T16:30:00Z',
    rooms: [
      {
        id: 'room-01',
        code: 'LOC-01',
        name: 'Open Space Direzionale',
        shape: 'rect',
        lengthMm: 7800,
        widthMm: 5400,
        cutLengthMm: 2400,
        cutWidthMm: 1800,
        cutCorner: 'top-right',
        roomHeightMm: 3200,
        ceilingHeightMm: 2700,
        plenumHeightMm: 500,
        autoFraming: true,
        orientation: 0,
        alignment: 'centered',
        panelTypeId: 'st-13001-fissured',
        customPanelWeightKgM2: 3.0,
        profileSystemId: 'SL24',
        hangerTypeId: 'namcsu-11001ns',
        anchorTypeId: 'nf-21001',
        wallAngleId: 'as-3000w',
        hangerSpacingMm: 1200,
        mainRunnerSpacingMm: 1200,
        additionalLoadKgM2: 1.5,
        safetyFactor: 1.5,
        wallAngleWidthMm: 24,
        stabilityBracingEnabled: false,
        wastePercent: 5,
        fixtures: [
          { row: 1, col: 2, type: 'plafoniera' },
          { row: 1, col: 5, type: 'plafoniera' },
          { row: 1, col: 8, type: 'plafoniera' },
          { row: 1, col: 10, type: 'plafoniera' },
          { row: 3, col: 4, type: 'diffusore' },
          { row: 3, col: 8, type: 'diffusore' },
          { row: 5, col: 2, type: 'plafoniera' },
          { row: 5, col: 5, type: 'plafoniera' },
          { row: 5, col: 8, type: 'plafoniera' },
          { row: 5, col: 10, type: 'plafoniera' },
          { row: 7, col: 11, type: 'botola' },
        ],
        obstacles: [
          {
            id: 'obs-demo-col',
            type: 'colonna',
            label: 'Pilastro C1',
            xMm: 3400,
            yMm: 2500,
            widthMm: 400,
            depthMm: 400,
            shape: 'rect',
          },
          {
            id: 'obs-demo-abb',
            type: 'abbasso',
            label: 'Abbasso Canali HVAC',
            xMm: 0,
            yMm: 0,
            widthMm: 7800,
            depthMm: 1200,
            elevationMm: 2400,
            abbassoMode: 'controsoffitto',
          },
        ],
        openings: [
          {
            id: 'op-demo-door',
            type: 'porta',
            side: 'left',
            label: 'Porta Ingresso',
            offsetMm: 2100,
            widthMm: 950,
            heightMm: 2100,
            sillHeightMm: 0,
            swingInward: true,
          },
          {
            id: 'op-demo-win1',
            type: 'finestra',
            side: 'bottom',
            label: 'Finestra 1',
            offsetMm: 1500,
            widthMm: 1600,
            heightMm: 1350,
            sillHeightMm: 900,
          },
          {
            id: 'op-demo-win2',
            type: 'finestra',
            side: 'bottom',
            label: 'Finestra 2',
            offsetMm: 4700,
            widthMm: 1600,
            heightMm: 1350,
            sillHeightMm: 900,
          },
        ],
        priceOverrides: {},
      },
      {
        id: 'room-02',
        code: 'LOC-02',
        name: 'Sala Riunioni e Disimpegno a L',
        shape: 'L',
        lengthMm: 6600,
        widthMm: 4800,
        cutLengthMm: 2400,
        cutWidthMm: 1800,
        cutCorner: 'top-right',
        roomHeightMm: 3100,
        ceilingHeightMm: 2700,
        plenumHeightMm: 400,
        autoFraming: true,
        orientation: 0,
        alignment: 'centered',
        panelTypeId: 'st-15102-sanded',
        customPanelWeightKgM2: 3.7,
        profileSystemId: 'SL15',
        hangerTypeId: 'namcsu-14020',
        anchorTypeId: 'nf-21001',
        wallAngleId: 'as-3000w',
        hangerSpacingMm: 1200,
        mainRunnerSpacingMm: 1200,
        additionalLoadKgM2: 0.5,
        safetyFactor: 1.5,
        wallAngleWidthMm: 24,
        stabilityBracingEnabled: false,
        wastePercent: 5,
        fixtures: [
          { row: 2, col: 2, type: 'plafoniera' },
          { row: 2, col: 4, type: 'plafoniera' },
          { row: 5, col: 2, type: 'plafoniera' },
          { row: 5, col: 5, type: 'diffusore' },
          { row: 5, col: 8, type: 'plafoniera' },
        ],
        obstacles: [],
        priceOverrides: {},
      },
    ],
  },
  {
    id: 'comm-02',
    code: 'COM-2026-019',
    name: 'Polo Scolastico G. Galilei — Ala Est',
    client: 'Comune di Ancona',
    clientAddress: 'Piazza XXIV Maggio 1, Ancona',
    clientContact: 'edilizia.scolastica@comune.ancona.it',
    location: 'Ancona (AN)',
    designer: 'Geom. Sara Conti',
    notes: 'Posa controsoffitti fonoassorbenti aule didattiche con plenum alto 80 cm.',
    updatedAt: '2026-11-28T10:15:00Z',
    rooms: [
      {
        id: 'room-03',
        code: 'AULA-1A',
        name: 'Aula Didattica Tipo 1A',
        shape: 'rect',
        lengthMm: 7200,
        widthMm: 6000,
        cutLengthMm: 1800,
        cutWidthMm: 1800,
        cutCorner: 'top-right',
        roomHeightMm: 3800,
        ceilingHeightMm: 3000,
        plenumHeightMm: 800,
        autoFraming: true,
        orientation: 0,
        alignment: 'centered',
        panelTypeId: 'st-13005-micro',
        customPanelWeightKgM2: 3.2,
        profileSystemId: 'SL24',
        hangerTypeId: 'namcsu-11001ns',
        anchorTypeId: 'nf-21001',
        wallAngleId: 'as-3000w',
        hangerSpacingMm: 1200,
        mainRunnerSpacingMm: 1200,
        additionalLoadKgM2: 1.0,
        safetyFactor: 1.5,
        wallAngleWidthMm: 24,
        stabilityBracingEnabled: true,
        wastePercent: 6,
        fixtures: [
          { row: 2, col: 2, type: 'plafoniera' },
          { row: 2, col: 5, type: 'plafoniera' },
          { row: 2, col: 8, type: 'plafoniera' },
          { row: 6, col: 2, type: 'plafoniera' },
          { row: 6, col: 5, type: 'plafoniera' },
          { row: 6, col: 8, type: 'plafoniera' },
          { row: 4, col: 10, type: 'botola' },
        ],
        obstacles: [],
        priceOverrides: {},
      },
    ],
  },
];

export interface NewProjectInput {
  code: string;
  name: string;
  client: string;
  clientAddress: string;
  clientContact: string;
  location: string;
  designer: string;
  notes: string;
}

interface HistorySnapshot {
  projects: Project[];
  activeProjectId: string;
  activeRoomId: string;
}

interface HistoryStoreState {
  past: HistorySnapshot[];
  present: HistorySnapshot;
  future: HistorySnapshot[];
  lastCoalesceKey: string | null;
  lastCoalesceAt: number;
}

const MAX_HISTORY_STEPS = 60;
const COALESCE_WINDOW_MS = 450;
const COALESCEABLE_ROOM_KEYS = new Set<string>([
  'code',
  'name',
  'lengthMm',
  'widthMm',
  'cutLengthMm',
  'cutWidthMm',
  'roomHeightMm',
  'ceilingHeightMm',
  'additionalLoadKgM2',
  'customPanelWeightKgM2',
  'wastePercent',
  'priceOverrides',
]);

interface ProjectsContextValue {
  projects: Project[];
  activeProject: Project | null;
  activeRoom: RoomConfig | null;
  roomResult: StructuralResult | null;
  projectRoomResults: Array<{ room: RoomConfig; result: StructuralResult }>;
  companyProfile: CompanyProfile;
  articlesCatalog: ArticlesCatalog;
  upsertCatalogArticle: (
    category: ArticleCategory,
    item: PanelPreset | ProfilePreset | HangerPreset | AnchorPreset | WallAnglePreset
  ) => void;
  deleteCatalogArticle: (category: ArticleCategory, id: string) => void;
  clearCatalogArticles: (category?: ArticleCategory) => void;
  importAkifixCeilingCatalog: () => void;
  importArticlesCatalogJson: (raw: string) => { ok: boolean; count?: number; error?: string };
  exportArticlesCatalogJson: () => string;
  updateCompanyProfile: (patch: Partial<CompanyProfile>) => void;
  saveRoomPricesToGlobalList: (prices: PriceOverrides) => void;
  applyGlobalPricesToActiveRoom: () => void;
  applyGlobalPricesToAllRooms: () => void;
  exportBackupPayload: () => string;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  undo: () => void;
  redo: () => void;
  selectProject: (projectId: string) => void;
  selectRoom: (roomId: string) => void;
  createProject: (input?: Partial<NewProjectInput>) => void;
  duplicateProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;
  updateActiveProject: (patch: Partial<Omit<Project, 'id' | 'rooms'>>) => void;
  createRoom: () => void;
  duplicateRoom: (roomId: string) => void;
  deleteRoom: (roomId: string) => void;
  updateActiveRoom: (patch: Partial<RoomConfig>) => void;
  applyAutoFramingToActiveRoom: () => void;
  importProjectsJson: (raw: string) => { ok: boolean; error?: string };
  resetDemoData: () => void;
}

const ProjectsContext = createContext<ProjectsContextValue | null>(null);

const MAX_JSON_IMPORT_BYTES = 5 * 1024 * 1024;
const VALID_CUT_CORNERS = new Set<CutCorner>(['top-right', 'top-left', 'bottom-right', 'bottom-left']);
const VALID_ALIGNMENTS = new Set<GridAlignment>(['centered', 'centered-offset', 'corner']);
const VALID_OUTER_SIDES = new Set<OuterWallSide>(['top', 'right', 'bottom', 'left']);
const VALID_FIXTURE_TYPES = new Set<FixtureType>(['plafoniera', 'diffusore', 'botola', 'carico']);
const VALID_OBSTACLE_TYPES = new Set<ObstacleType>([
  'colonna',
  'scala',
  'muro',
  'rientranza',
  'soppalco',
  'abbasso',
]);
const VALID_OPENING_TYPES = new Set<WallOpeningType>([
  'porta',
  'porta-doppia',
  'finestra',
  'saracinesca',
]);
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
let storeIdSeq = 0;

function nextStoreId(prefix: string): string {
  storeIdSeq = (storeIdSeq + 1) % 100000;
  return `${prefix}-${Date.now()}-${storeIdSeq}`;
}

function safeIdString(raw: unknown, prefix: string): string {
  if (typeof raw !== 'string') return nextStoreId(prefix);
  const trimmed = raw.trim();
  if (!trimmed || UNSAFE_OBJECT_KEYS.has(trimmed) || trimmed.length > 128) {
    return nextStoreId(prefix);
  }
  return trimmed;
}

function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  if (val === null || val === undefined || (typeof val === 'string' && val.trim() === '')) {
    return fallback;
  }
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizePriceOverrides(raw: unknown): PriceOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: PriceOverrides = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (UNSAFE_OBJECT_KEYS.has(k) || !k || k.length > 64) continue;
    const num = typeof v === 'number' ? v : Number(v);
    if (Number.isFinite(num) && num >= 0 && num <= 1000000) {
      out[k] = num;
    }
  }
  return out;
}

function normalizeCompanyProfile(raw: unknown): CompanyProfile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_COMPANY_PROFILE;
  const obj = raw as Partial<CompanyProfile>;
  return {
    companyName: typeof obj.companyName === 'string' ? obj.companyName : '',
    vatNumber: typeof obj.vatNumber === 'string' ? obj.vatNumber : '',
    address: typeof obj.address === 'string' ? obj.address : '',
    phone: typeof obj.phone === 'string' ? obj.phone : '',
    email: typeof obj.email === 'string' ? obj.email : '',
    laborPricePerM2: clampFinite(obj.laborPricePerM2, 0, 500, 0),
    discountPercent: clampFinite(obj.discountPercent, 0, 80, 0),
    vatPercent: clampFinite(obj.vatPercent, 0, 50, 22),
    quoteNotes: typeof obj.quoteNotes === 'string' ? obj.quoteNotes : DEFAULT_COMPANY_PROFILE.quoteNotes,
    globalPriceList: sanitizePriceOverrides(obj.globalPriceList),
  };
}

function loadInitialCompanyProfile(): CompanyProfile {
  try {
    const raw = localStorage.getItem(COMPANY_STORAGE_KEY);
    if (raw) {
      return normalizeCompanyProfile(JSON.parse(raw));
    }
  } catch {
    // Fallback
  }
  return DEFAULT_COMPANY_PROFILE;
}

function loadInitialArticlesCatalog(): ArticlesCatalog {
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (raw) {
      return normalizeArticlesCatalog(JSON.parse(raw));
    }
  } catch {
    // Fallback
  }
  return cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG);
}

function normalizeRoom(raw: unknown): RoomConfig {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Partial<RoomConfig>) : {};
  const roomHeightMm = Math.round(clampFinite(r.roomHeightMm, 2000, 9000, 3200));
  const ceilingHeightMm = Math.round(
    clampFinite(r.ceilingHeightMm, 1800, roomHeightMm - 80, Math.min(roomHeightMm - 80, 2700))
  );
  const plenumHeightMm = Math.max(80, roomHeightMm - ceilingHeightMm);

  const lengthMm = Math.round(clampFinite(r.lengthMm, 1200, 30000, 6000));
  const widthMm = Math.round(clampFinite(r.widthMm, 1200, 30000, 4800));
  const cutLengthMm = Math.round(clampFinite(r.cutLengthMm, 600, Math.max(600, lengthMm - 600), 1800));
  const cutWidthMm = Math.round(clampFinite(r.cutWidthMm, 600, Math.max(600, widthMm - 600), 1800));

  let curvedWalls: CurvedWallsMap | undefined;
  if (r.curvedWalls && typeof r.curvedWalls === 'object' && !Array.isArray(r.curvedWalls)) {
    const cleaned: CurvedWallsMap = {};
    for (const side of VALID_OUTER_SIDES) {
      const val = (r.curvedWalls as Record<string, unknown>)[side];
      if (val !== undefined) {
        const num = clampFinite(val, -4000, 4000, 0);
        if (num !== 0) cleaned[side] = Math.round(num);
      }
    }
    if (Object.keys(cleaned).length > 0) curvedWalls = cleaned;
  }

  const customVertices = Array.isArray(r.customVertices)
    ? r.customVertices
        .filter((v): v is { x: number; y: number } => Boolean(v && typeof v === 'object'))
        .map((v) => ({
          x: Math.round(clampFinite(v.x, 0, 30000, 0)),
          y: Math.round(clampFinite(v.y, 0, 30000, 0)),
        }))
    : undefined;

  const customWallBulges = Array.isArray(r.customWallBulges)
    ? r.customWallBulges.map((b) => Math.round(clampFinite(b, -4000, 4000, 0)))
    : undefined;

  const hangerSpacingCandidate = Number(r.hangerSpacingMm);
  const hangerSpacingMm = [600, 900, 1000, 1200, 1500].includes(hangerSpacingCandidate)
    ? hangerSpacingCandidate
    : 1200;

  const fixtures: FixturePlacement[] = Array.isArray(r.fixtures)
    ? r.fixtures
        .filter((f): f is FixturePlacement => {
          if (!f || typeof f !== 'object') return false;
          const row = Number((f as FixturePlacement).row);
          const col = Number((f as FixturePlacement).col);
          return (
            Number.isInteger(row) &&
            row >= 0 &&
            row < 200 &&
            Number.isInteger(col) &&
            col >= 0 &&
            col < 200 &&
            VALID_FIXTURE_TYPES.has((f as FixturePlacement).type)
          );
        })
        .map((f) => ({
          row: f.row,
          col: f.col,
          type: f.type,
          independentSuspension: Boolean(f.independentSuspension),
        }))
    : [];

  const obstacles: RoomObstacle[] = Array.isArray(r.obstacles)
    ? r.obstacles
        .filter(
          (o): o is RoomObstacle =>
            Boolean(o && typeof o === 'object' && VALID_OBSTACLE_TYPES.has((o as RoomObstacle).type))
        )
        .map((o) => ({
          id: safeIdString(o.id, 'obs'),
          type: o.type,
          label: typeof o.label === 'string' ? o.label : o.type,
          xMm: Math.round(clampFinite(o.xMm, -5000, 35000, 0)),
          yMm: Math.round(clampFinite(o.yMm, -5000, 35000, 0)),
          widthMm: Math.round(clampFinite(o.widthMm, 40, 30000, 400)),
          depthMm: Math.round(clampFinite(o.depthMm, 40, 30000, 400)),
          shape: o.shape === 'round' ? 'round' : o.shape === 'rect' ? 'rect' : undefined,
          wallThicknessMm:
            o.wallThicknessMm !== undefined
              ? Math.round(clampFinite(o.wallThicknessMm, 50, 1000, 150))
              : undefined,
          rotationDeg:
            o.rotationDeg !== undefined
              ? Math.round(clampFinite(o.rotationDeg, -180, 180, 0))
              : undefined,
          elevationMm:
            o.elevationMm !== undefined
              ? Math.round(clampFinite(o.elevationMm, 500, 8500, 2300))
              : undefined,
          abbassoMode:
            o.abbassoMode === 'chiuso'
              ? 'chiuso'
              : o.abbassoMode === 'controsoffitto'
              ? 'controsoffitto'
              : undefined,
        }))
    : [];

  const openings: WallOpening[] = Array.isArray(r.openings)
    ? r.openings
        .filter(
          (op): op is WallOpening =>
            Boolean(
              op &&
                typeof op === 'object' &&
                VALID_OPENING_TYPES.has((op as WallOpening).type) &&
                VALID_OUTER_SIDES.has((op as WallOpening).side)
            )
        )
        .map((op) => ({
          id: safeIdString(op.id, 'op'),
          type: op.type,
          side: op.side,
          edgeIndex:
            typeof op.edgeIndex === 'number' && Number.isInteger(op.edgeIndex) && op.edgeIndex >= 0
              ? op.edgeIndex
              : undefined,
          label: typeof op.label === 'string' ? op.label : op.type,
          offsetMm: Math.round(clampFinite(op.offsetMm, 0, 30000, 0)),
          widthMm: Math.round(clampFinite(op.widthMm, 300, 10000, 900)),
          heightMm: Math.round(clampFinite(op.heightMm, 400, 8500, 2100)),
          sillHeightMm: Math.round(clampFinite(op.sillHeightMm, 0, 3000, 0)),
          swingInward: op.swingInward !== false,
        }))
    : [];

  const observer =
    r.observer && typeof r.observer === 'object' && !Array.isArray(r.observer)
      ? {
          enabled: Boolean(r.observer.enabled),
          xMm: Math.round(clampFinite(r.observer.xMm, -2000, 32000, Math.round(lengthMm / 2))),
          yMm: Math.round(clampFinite(r.observer.yMm, -2000, 32000, Math.round(widthMm / 2))),
          angleDeg: Math.round(clampFinite(r.observer.angleDeg, -180, 180, 0)),
          eyeHeightMm: Math.round(clampFinite(r.observer.eyeHeightMm, 1200, 2200, 1680)),
        }
      : undefined;

  return {
    id: safeIdString(r.id, 'room'),
    code: typeof r.code === 'string' && r.code ? r.code : 'LOC-01',
    name: typeof r.name === 'string' && r.name ? r.name : 'Locale',
    shape: r.shape === 'L' ? 'L' : r.shape === 'custom' ? 'custom' : 'rect',
    lengthMm,
    widthMm,
    cutLengthMm,
    cutWidthMm,
    cutCorner: r.cutCorner && VALID_CUT_CORNERS.has(r.cutCorner) ? r.cutCorner : 'top-right',
    curvedWalls,
    customVertices: customVertices && customVertices.length >= 3 ? customVertices : undefined,
    customWallBulges,
    roomHeightMm,
    ceilingHeightMm,
    plenumHeightMm,
    autoFraming: typeof r.autoFraming === 'boolean' ? r.autoFraming : true,
    orientation: r.orientation === 90 ? 90 : 0,
    alignment: r.alignment && VALID_ALIGNMENTS.has(r.alignment) ? r.alignment : 'centered',
    panelTypeId: migrateLegacyPanelId(typeof r.panelTypeId === 'string' ? r.panelTypeId : undefined),
    customPanelWeightKgM2: clampFinite(r.customPanelWeightKgM2, 0.5, 50, 3.2),
    profileSystemId: migrateLegacyProfileId(
      typeof r.profileSystemId === 'string' ? r.profileSystemId : undefined
    ),
    hangerTypeId: migrateLegacyHangerId(
      typeof r.hangerTypeId === 'string' ? r.hangerTypeId : undefined
    ),
    anchorTypeId: migrateLegacyAnchorId(
      typeof r.anchorTypeId === 'string' ? r.anchorTypeId : undefined
    ),
    wallAngleId: typeof r.wallAngleId === 'string' && r.wallAngleId ? r.wallAngleId : 'as-3000w',
    hangerSpacingMm,
    mainRunnerSpacingMm: Math.round(clampFinite(r.mainRunnerSpacingMm, 600, 1500, 1200)),
    additionalLoadKgM2: clampFinite(r.additionalLoadKgM2, 0, 50, 1.0),
    safetyFactor: clampFinite(r.safetyFactor, 1.0, 3.0, 1.5),
    wallAngleWidthMm: Math.round(clampFinite(r.wallAngleWidthMm, 10, 60, 24)),
    stabilityBracingEnabled:
      typeof r.stabilityBracingEnabled === 'boolean'
        ? r.stabilityBracingEnabled
        : plenumHeightMm >= 700,
    wastePercent: clampFinite(r.wastePercent, 0, 30, 5),
    fixtures,
    obstacles,
    openings,
    observer,
    priceOverrides: sanitizePriceOverrides(r.priceOverrides),
  };
}

function normalizeStoredProject(raw: unknown, idx: number): Project {
  const p = raw as Partial<Project>;
  return {
    id: safeIdString(p.id, 'comm'),
    code: typeof p.code === 'string' && p.code ? p.code : `COM-${String(idx + 1).padStart(2, '0')}`,
    name: typeof p.name === 'string' && p.name ? p.name : `Commessa ${idx + 1}`,
    client: typeof p.client === 'string' ? p.client : '',
    clientAddress: typeof p.clientAddress === 'string' ? p.clientAddress : '',
    clientContact: typeof p.clientContact === 'string' ? p.clientContact : '',
    location: typeof p.location === 'string' ? p.location : '',
    designer: typeof p.designer === 'string' ? p.designer : '',
    notes: typeof p.notes === 'string' ? p.notes : '',
    updatedAt:
      typeof p.updatedAt === 'string' && p.updatedAt ? p.updatedAt : new Date().toISOString(),
    rooms: Array.isArray(p.rooms) ? p.rooms.map(normalizeRoom) : [],
  };
}

function loadInitialProjects(): Project[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        if (parsed.length === 0) return [];
        const valid = parsed.filter(
          (p): p is Record<string, unknown> =>
            Boolean(p && typeof p === 'object' && !Array.isArray(p))
        );
        if (valid.length > 0) {
          return valid.map((p, idx) => normalizeStoredProject(p, idx));
        }
      }
    }
  } catch {
    // Fallback
  }
  return DEFAULT_PROJECTS;
}

function buildDefaultRoom(
  id: string,
  code = 'LOC-01',
  name = 'Stanza Principale',
  catalog: ArticlesCatalog = DEFAULT_AKIFIX_CEILING_CATALOG
): RoomConfig {
  const firstWallAngle = catalog.wallAngles[0];
  return {
    id,
    code,
    name,
    shape: 'rect',
    lengthMm: 6000,
    widthMm: 4800,
    cutLengthMm: 1800,
    cutWidthMm: 1800,
    cutCorner: 'top-right',
    roomHeightMm: 3200,
    ceilingHeightMm: 2700,
    plenumHeightMm: 500,
    autoFraming: true,
    orientation: 0,
    alignment: 'centered',
    panelTypeId: catalog.panels[0]?.id || '',
    customPanelWeightKgM2: catalog.panels[0]?.weightKgM2 || 3.0,
    profileSystemId: catalog.profiles[0]?.id || '',
    hangerTypeId: catalog.hangers[0]?.id || '',
    anchorTypeId: catalog.anchors[0]?.id || '',
    wallAngleId: firstWallAngle?.id || '',
    hangerSpacingMm: 1200,
    mainRunnerSpacingMm: 1200,
    additionalLoadKgM2: 1.0,
    safetyFactor: 1.5,
    wallAngleWidthMm: firstWallAngle?.faceWidthMm || 24,
    stabilityBracingEnabled: false,
    wastePercent: 5,
    fixtures: [],
    obstacles: [],
    openings: [],
    priceOverrides: {},
  };
}

function resolveSelection(snapshot: HistorySnapshot): {
  activeProject: Project | null;
  activeRoom: RoomConfig | null;
} {
  const activeProject =
    snapshot.projects.find((p) => p.id === snapshot.activeProjectId) ||
    snapshot.projects[0] ||
    null;
  const activeRoom = activeProject
    ? activeProject.rooms.find((r) => r.id === snapshot.activeRoomId) ||
      activeProject.rooms[0] ||
      null
    : null;
  return { activeProject, activeRoom };
}

export const ProjectsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [history, setHistory] = useState<HistoryStoreState>(() => {
    const initialProjects = loadInitialProjects();
    return {
      past: [],
      present: {
        projects: initialProjects,
        activeProjectId: initialProjects[0]?.id || '',
        activeRoomId: initialProjects[0]?.rooms[0]?.id || '',
      },
      future: [],
      lastCoalesceKey: null,
      lastCoalesceAt: 0,
    };
  });

  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(() =>
    loadInitialCompanyProfile()
  );

  const [articlesCatalog, setArticlesCatalog] = useState<ArticlesCatalog>(() =>
    loadInitialArticlesCatalog()
  );
  const articlesCatalogRef = useRef<ArticlesCatalog>(articlesCatalog);
  articlesCatalogRef.current = articlesCatalog;

  const { projects, activeProjectId, activeRoomId } = history.present;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Ignore storage errors
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(COMPANY_STORAGE_KEY, JSON.stringify(companyProfile));
    } catch {
      // Ignore storage errors
    }
  }, [companyProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(articlesCatalog));
    } catch {
      // Ignore storage errors
    }
  }, [articlesCatalog]);

  const updateCompanyProfile = useCallback((patch: Partial<CompanyProfile>) => {
    setCompanyProfile((prev) => normalizeCompanyProfile({ ...prev, ...patch }));
  }, []);

  const saveRoomPricesToGlobalList = useCallback((prices: PriceOverrides) => {
    const cleanPrices = sanitizePriceOverrides(prices);
    setCompanyProfile((prev) => ({
      ...prev,
      globalPriceList: {
        ...prev.globalPriceList,
        ...cleanPrices,
      },
    }));
  }, []);

  const upsertCatalogArticle = useCallback(
    (
      category: ArticleCategory,
      item: PanelPreset | ProfilePreset | HangerPreset | AnchorPreset | WallAnglePreset
    ) => {
      setArticlesCatalog((prev) => {
        const upsertList = <T extends { id: string }>(list: T[], entry: T): T[] => {
          const exists = list.some((x) => x.id === entry.id);
          return exists ? list.map((x) => (x.id === entry.id ? entry : x)) : [entry, ...list];
        };
        let next: ArticlesCatalog;
        switch (category) {
          case 'pannello':
            next = { ...prev, panels: upsertList(prev.panels, item as PanelPreset) };
            break;
          case 'profilo':
            next = { ...prev, profiles: upsertList(prev.profiles, item as ProfilePreset) };
            break;
          case 'sospensione':
            next = { ...prev, hangers: upsertList(prev.hangers, item as HangerPreset) };
            break;
          case 'fissaggio':
            next = { ...prev, anchors: upsertList(prev.anchors, item as AnchorPreset) };
            break;
          case 'perimetrale':
          default:
            next = { ...prev, wallAngles: upsertList(prev.wallAngles, item as WallAnglePreset) };
            break;
        }
        const normalized = normalizeArticlesCatalog(next);
        articlesCatalogRef.current = normalized;
        return normalized;
      });
    },
    []
  );

  const deleteCatalogArticle = useCallback((category: ArticleCategory, id: string) => {
    const curCat = articlesCatalogRef.current;
    let nextCat: ArticlesCatalog;
    let nextFallbackId = '';
    let nextWallAngleWidth: number | undefined;

    switch (category) {
      case 'pannello': {
        const list = curCat.panels.filter((x) => x.id !== id);
        nextFallbackId = list[0]?.id || '';
        nextCat = { ...curCat, panels: list };
        break;
      }
      case 'profilo': {
        const list = curCat.profiles.filter((x) => x.id !== id);
        nextFallbackId = list[0]?.id || '';
        nextCat = { ...curCat, profiles: list };
        break;
      }
      case 'sospensione': {
        const list = curCat.hangers.filter((x) => x.id !== id);
        nextFallbackId = list[0]?.id || '';
        nextCat = { ...curCat, hangers: list };
        break;
      }
      case 'fissaggio': {
        const list = curCat.anchors.filter((x) => x.id !== id);
        nextFallbackId = list[0]?.id || '';
        nextCat = { ...curCat, anchors: list };
        break;
      }
      case 'perimetrale':
      default: {
        const list = curCat.wallAngles.filter((x) => x.id !== id);
        nextFallbackId = list[0]?.id || '';
        nextWallAngleWidth = list[0]?.faceWidthMm;
        nextCat = { ...curCat, wallAngles: list };
        break;
      }
    }

    articlesCatalogRef.current = nextCat;
    setArticlesCatalog(nextCat);

    const remapRooms = (snap: HistorySnapshot): HistorySnapshot => ({
      ...snap,
      projects: snap.projects.map((p) => ({
        ...p,
        rooms: p.rooms.map((r) => {
          if (category === 'pannello' && r.panelTypeId === id) {
            return { ...r, panelTypeId: nextFallbackId };
          }
          if (category === 'profilo' && r.profileSystemId === id) {
            return { ...r, profileSystemId: nextFallbackId };
          }
          if (category === 'sospensione' && r.hangerTypeId === id) {
            return { ...r, hangerTypeId: nextFallbackId };
          }
          if (category === 'fissaggio' && r.anchorTypeId === id) {
            return { ...r, anchorTypeId: nextFallbackId };
          }
          if (category === 'perimetrale' && r.wallAngleId === id) {
            return {
              ...r,
              wallAngleId: nextFallbackId,
              wallAngleWidthMm: nextWallAngleWidth ?? r.wallAngleWidthMm,
            };
          }
          return r;
        }),
      })),
    });

    setHistory((prev) => ({
      ...prev,
      past: prev.past.map(remapRooms),
      present: remapRooms(prev.present),
      future: prev.future.map(remapRooms),
    }));
  }, []);

  const clearCatalogArticles = useCallback((category?: ArticleCategory) => {
    const curCat = articlesCatalogRef.current;
    const nextCat: ArticlesCatalog = !category
      ? { panels: [], profiles: [], hangers: [], anchors: [], wallAngles: [] }
      : category === 'pannello'
      ? { ...curCat, panels: [] }
      : category === 'profilo'
      ? { ...curCat, profiles: [] }
      : category === 'sospensione'
      ? { ...curCat, hangers: [] }
      : category === 'fissaggio'
      ? { ...curCat, anchors: [] }
      : { ...curCat, wallAngles: [] };

    articlesCatalogRef.current = nextCat;
    setArticlesCatalog(nextCat);

    const remapRooms = (snap: HistorySnapshot): HistorySnapshot => ({
      ...snap,
      projects: snap.projects.map((p) => ({
        ...p,
        rooms: p.rooms.map((r) => ({
          ...r,
          panelTypeId: !category || category === 'pannello' ? '' : r.panelTypeId,
          profileSystemId: !category || category === 'profilo' ? '' : r.profileSystemId,
          hangerTypeId: !category || category === 'sospensione' ? '' : r.hangerTypeId,
          anchorTypeId: !category || category === 'fissaggio' ? '' : r.anchorTypeId,
          wallAngleId: !category || category === 'perimetrale' ? '' : r.wallAngleId,
        })),
      })),
    });

    setHistory((prev) => ({
      ...prev,
      past: prev.past.map(remapRooms),
      present: remapRooms(prev.present),
      future: prev.future.map(remapRooms),
    }));
  }, []);

  const remapHistoryToCatalog = useCallback((catalog: ArticlesCatalog) => {
    const remapSnap = (snap: HistorySnapshot): HistorySnapshot => ({
      ...snap,
      projects: snap.projects.map((p) => ({
        ...p,
        rooms: p.rooms.map((r) => {
          const matchedWallAngle = catalog.wallAngles.find((x) => x.id === r.wallAngleId);
          const nextWallAngle = matchedWallAngle || catalog.wallAngles[0];
          return {
            ...r,
            panelTypeId: catalog.panels.some((x) => x.id === r.panelTypeId)
              ? r.panelTypeId
              : catalog.panels[0]?.id || '',
            profileSystemId: catalog.profiles.some((x) => x.id === r.profileSystemId)
              ? r.profileSystemId
              : catalog.profiles[0]?.id || '',
            hangerTypeId: catalog.hangers.some((x) => x.id === r.hangerTypeId)
              ? r.hangerTypeId
              : catalog.hangers[0]?.id || '',
            anchorTypeId: catalog.anchors.some((x) => x.id === r.anchorTypeId)
              ? r.anchorTypeId
              : catalog.anchors[0]?.id || '',
            wallAngleId: nextWallAngle?.id || '',
            wallAngleWidthMm: matchedWallAngle
              ? matchedWallAngle.faceWidthMm
              : nextWallAngle?.faceWidthMm ?? r.wallAngleWidthMm,
          };
        }),
      })),
    });

    setHistory((prev) => ({
      ...prev,
      past: prev.past.map(remapSnap),
      present: remapSnap(prev.present),
      future: prev.future.map(remapSnap),
    }));
  }, []);

  const importAkifixCeilingCatalog = useCallback(() => {
    const fresh = cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG);
    articlesCatalogRef.current = fresh;
    setArticlesCatalog(fresh);
    remapHistoryToCatalog(fresh);
  }, [remapHistoryToCatalog]);

  const exportArticlesCatalogJson = useCallback(() => {
    return JSON.stringify(
      {
        source: 'Akifix Ceiling Catalog',
        exportedAt: new Date().toISOString(),
        articlesCatalog,
      },
      null,
      2
    );
  }, [articlesCatalog]);

  const importArticlesCatalogJson = useCallback(
    (raw: string): { ok: boolean; count?: number; error?: string } => {
      if (raw.length > MAX_JSON_IMPORT_BYTES) {
        return { ok: false, error: 'File JSON troppo grande (massimo 5 MB).' };
      }
      try {
        const parsed = JSON.parse(raw);
        const candidate =
          parsed && typeof parsed === 'object' && (parsed as { articlesCatalog?: unknown }).articlesCatalog
            ? (parsed as { articlesCatalog: unknown }).articlesCatalog
            : parsed;
        if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
          return { ok: false, error: 'Formato JSON catalogo articoli non valido.' };
        }
        const normalized = normalizeArticlesCatalog(candidate);
        const count =
          normalized.panels.length +
          normalized.profiles.length +
          normalized.hangers.length +
          normalized.anchors.length +
          normalized.wallAngles.length;
        articlesCatalogRef.current = normalized;
        setArticlesCatalog(normalized);
        remapHistoryToCatalog(normalized);
        return { ok: true, count };
      } catch {
        return { ok: false, error: 'Impossibile leggere il file JSON del catalogo articoli.' };
      }
    },
    [remapHistoryToCatalog]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0] || null,
    [projects, activeProjectId]
  );

  const activeRoom = useMemo(
    () =>
      activeProject
        ? activeProject.rooms.find((r) => r.id === activeRoomId) || activeProject.rooms[0] || null
        : null,
    [activeProject, activeRoomId]
  );

  const projectRoomResults = useMemo(
    () =>
      activeProject
        ? activeProject.rooms.map((room) => ({
            room,
            result: calculateRoomStructural(room, articlesCatalog),
          }))
        : [],
    [activeProject, articlesCatalog]
  );

  const roomResult = useMemo(() => {
    if (!activeRoom) return null;
    return (
      projectRoomResults.find((item) => item.room.id === activeRoom.id)?.result ||
      calculateRoomStructural(activeRoom, articlesCatalog)
    );
  }, [projectRoomResults, activeRoom, articlesCatalog]);

  const commitMutation = (
    updater: (present: HistorySnapshot) => HistorySnapshot | null,
    coalesceKey: string | null = null
  ) => {
    const now = Date.now();
    setHistory((prev) => {
      const nextPresent = updater(prev.present);
      if (!nextPresent || nextPresent === prev.present) return prev;

      const canCoalesce =
        coalesceKey !== null &&
        prev.lastCoalesceKey === coalesceKey &&
        now - prev.lastCoalesceAt < COALESCE_WINDOW_MS &&
        prev.past.length > 0;

      if (canCoalesce) {
        return {
          ...prev,
          present: nextPresent,
          future: [],
          lastCoalesceKey: coalesceKey,
          lastCoalesceAt: now,
        };
      }

      const nextPast = [...prev.past, prev.present];
      if (nextPast.length > MAX_HISTORY_STEPS) {
        nextPast.shift();
      }
      return {
        past: nextPast,
        present: nextPresent,
        future: [],
        lastCoalesceKey: coalesceKey,
        lastCoalesceAt: now,
      };
    });
  };

  const undo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future].slice(0, MAX_HISTORY_STEPS),
        lastCoalesceKey: null,
        lastCoalesceAt: 0,
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past, prev.present].slice(-MAX_HISTORY_STEPS),
        present: next,
        future: prev.future.slice(1),
        lastCoalesceKey: null,
        lastCoalesceAt: 0,
      };
    });
  }, []);

  const selectProject = (projectId: string) => {
    setHistory((prev) => {
      const found = prev.present.projects.find((p) => p.id === projectId);
      if (!found) return prev;
      return {
        ...prev,
        present: {
          ...prev.present,
          activeProjectId: found.id,
          activeRoomId: found.rooms[0]?.id || '',
        },
        lastCoalesceKey: null,
      };
    });
  };

  const selectRoom = (roomId: string) => {
    setHistory((prev) => ({
      ...prev,
      present: {
        ...prev.present,
        activeRoomId: roomId,
      },
      lastCoalesceKey: null,
    }));
  };

  const createProject = (input?: Partial<NewProjectInput>) => {
    const now = new Date();
    const id = nextStoreId('comm');
    const roomId = nextStoreId('room');
    const defaultRoom = buildDefaultRoom(roomId, 'LOC-01', 'Stanza Principale', articlesCatalog);
    commitMutation((present) => {
      const newProj: Project = {
        id,
        code:
          input?.code?.trim() ||
          `COM-${now.getFullYear()}-${String(present.projects.length + 20).padStart(3, '0')}`,
        name: input?.name?.trim() || `Nuova Commessa ${present.projects.length + 1}`,
        client: input?.client?.trim() || 'Nuovo Cliente',
        clientAddress: input?.clientAddress?.trim() || '',
        clientContact: input?.clientContact?.trim() || '',
        location: input?.location?.trim() || 'Italia',
        designer: input?.designer?.trim() || 'Ufficio Tecnico',
        notes: input?.notes?.trim() || '',
        updatedAt: now.toISOString(),
        rooms: [defaultRoom],
      };
      return {
        projects: [newProj, ...present.projects],
        activeProjectId: id,
        activeRoomId: roomId,
      };
    });
  };

  const duplicateProject = (projectId: string) => {
    commitMutation((present) => {
      const src = present.projects.find((p) => p.id === projectId);
      if (!src) return null;
      const id = nextStoreId('comm');
      const clonedRooms = src.rooms.map((r) => ({
        ...r,
        id: nextStoreId('room'),
        curvedWalls: r.curvedWalls ? { ...r.curvedWalls } : undefined,
        customVertices: r.customVertices ? r.customVertices.map((v) => ({ ...v })) : undefined,
        customWallBulges: r.customWallBulges ? [...r.customWallBulges] : undefined,
        fixtures: r.fixtures.map((f) => ({ ...f })),
        obstacles: r.obstacles.map((o) => ({ ...o })),
        openings: (r.openings || []).map((op) => ({ ...op })),
        observer: r.observer ? { ...r.observer } : undefined,
        priceOverrides: { ...r.priceOverrides },
      }));
      const copy: Project = {
        ...src,
        id,
        code: `${src.code}-COP`,
        name: `${src.name} (Copia)`,
        updatedAt: new Date().toISOString(),
        rooms: clonedRooms,
      };
      return {
        projects: [copy, ...present.projects],
        activeProjectId: id,
        activeRoomId: clonedRooms[0]?.id || '',
      };
    });
  };

  const deleteProject = (projectId: string) => {
    commitMutation((present) => {
      if (!present.projects.some((p) => p.id === projectId)) return null;
      const remaining = present.projects.filter((p) => p.id !== projectId);
      const keepActive =
        present.activeProjectId !== projectId &&
        remaining.some((p) => p.id === present.activeProjectId);
      return {
        projects: remaining,
        activeProjectId: keepActive ? present.activeProjectId : remaining[0]?.id || '',
        activeRoomId: keepActive ? present.activeRoomId : remaining[0]?.rooms[0]?.id || '',
      };
    });
  };

  const updateActiveProject = (patch: Partial<Omit<Project, 'id' | 'rooms'>>) => {
    const sig = Object.keys(patch).sort().join(',');
    commitMutation((present) => {
      const { activeProject: curProj } = resolveSelection(present);
      if (!curProj) return null;
      return {
        ...present,
        projects: present.projects.map((p) =>
          p.id === curProj.id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
        ),
      };
    }, `proj-edit:${sig}`);
  };

  const createRoom = () => {
    commitMutation((present) => {
      const { activeProject: curProj, activeRoom: curRoom } = resolveSelection(present);
      if (!curProj) return null;
      const newId = nextStoreId('room');
      const nextNum = curProj.rooms.length + 1;
      const code = `LOC-${String(nextNum).padStart(2, '0')}`;
      const name = `Stanza ${nextNum}`;
      const newRoom: RoomConfig = curRoom
        ? {
            ...curRoom,
            id: newId,
            code,
            name,
            shape: curRoom.shape === 'custom' ? 'rect' : curRoom.shape,
            curvedWalls: undefined,
            customVertices: undefined,
            customWallBulges: undefined,
            fixtures: [],
            obstacles: [],
            openings: [],
            observer: undefined,
            priceOverrides: { ...curRoom.priceOverrides },
          }
        : buildDefaultRoom(newId, code, name, articlesCatalog);
      return {
        ...present,
        projects: present.projects.map((p) =>
          p.id === curProj.id
            ? {
                ...p,
                updatedAt: new Date().toISOString(),
                rooms: [...p.rooms, newRoom],
              }
            : p
        ),
        activeRoomId: newId,
      };
    });
  };

  const duplicateRoom = (roomId: string) => {
    commitMutation((present) => {
      const { activeProject: curProj } = resolveSelection(present);
      if (!curProj) return null;
      const src = curProj.rooms.find((r) => r.id === roomId);
      if (!src) return null;
      const newId = nextStoreId('room');
      const copy: RoomConfig = {
        ...src,
        id: newId,
        code: `${src.code}-B`,
        name: `${src.name} (Copia)`,
        curvedWalls: src.curvedWalls ? { ...src.curvedWalls } : undefined,
        customVertices: src.customVertices ? src.customVertices.map((v) => ({ ...v })) : undefined,
        customWallBulges: src.customWallBulges ? [...src.customWallBulges] : undefined,
        fixtures: src.fixtures.map((f) => ({ ...f })),
        obstacles: src.obstacles.map((o) => ({ ...o })),
        openings: (src.openings || []).map((op) => ({ ...op })),
        observer: src.observer ? { ...src.observer } : undefined,
        priceOverrides: { ...src.priceOverrides },
      };
      return {
        ...present,
        projects: present.projects.map((p) =>
          p.id === curProj.id
            ? {
                ...p,
                updatedAt: new Date().toISOString(),
                rooms: [...p.rooms, copy],
              }
            : p
        ),
        activeRoomId: newId,
      };
    });
  };

  const deleteRoom = (roomId: string) => {
    commitMutation((present) => {
      const { activeProject: curProj, activeRoom: curRoom } = resolveSelection(present);
      if (!curProj) return null;
      const remaining = curProj.rooms.filter((r) => r.id !== roomId);
      const needsNewRoom = present.activeRoomId === roomId || curRoom?.id === roomId;
      return {
        ...present,
        projects: present.projects.map((p) =>
          p.id === curProj.id
            ? {
                ...p,
                updatedAt: new Date().toISOString(),
                rooms: remaining,
              }
            : p
        ),
        activeRoomId: needsNewRoom ? remaining[0]?.id || '' : present.activeRoomId,
      };
    });
  };

  const updateActiveRoom = (patch: Partial<RoomConfig>) => {
    const patchKeys = Object.keys(patch);
    const shouldCoalesce =
      patchKeys.length > 0 && patchKeys.every((k) => COALESCEABLE_ROOM_KEYS.has(k));
    const coalesceKey = shouldCoalesce ? `room-edit:${patchKeys.sort().join(',')}` : null;

    commitMutation((present) => {
      const { activeProject: curProj, activeRoom: curRoom } = resolveSelection(present);
      if (!curProj || !curRoom) return null;
      return {
        ...present,
        projects: present.projects.map((p) => {
          if (p.id !== curProj.id) return p;
          return {
            ...p,
            updatedAt: new Date().toISOString(),
            rooms: p.rooms.map((r) => {
              if (r.id !== curRoom.id) return r;
              let merged: RoomConfig = { ...r, ...patch };
              const roomH = Math.max(2000, merged.roomHeightMm);
              const ceilH = Math.min(roomH - 80, Math.max(1800, merged.ceilingHeightMm));
              merged.roomHeightMm = roomH;
              merged.ceilingHeightMm = ceilH;
              merged.plenumHeightMm = Math.max(80, roomH - ceilH);

              const isManualFramingTouch =
                'orientation' in patch ||
                'alignment' in patch ||
                'profileSystemId' in patch ||
                'hangerTypeId' in patch ||
                'hangerSpacingMm' in patch ||
                'anchorTypeId' in patch ||
                'wallAngleId' in patch ||
                'wallAngleWidthMm' in patch ||
                'stabilityBracingEnabled' in patch ||
                ('observer' in patch && Object.keys(patch).length === 1);

              const isPanelChanged =
                'panelTypeId' in patch && patch.panelTypeId !== r.panelTypeId;

              if (isPanelChanged) {
                merged.autoFraming = true;
                merged = { ...merged, ...computeAutoFramingPatch(merged, articlesCatalog) };
              } else if (merged.autoFraming && !isManualFramingTouch) {
                merged = { ...merged, ...computeAutoFramingPatch(merged, articlesCatalog) };
              }
              return merged;
            }),
          };
        }),
      };
    }, coalesceKey);
  };

  const applyAutoFramingToActiveRoom = () => {
    commitMutation((present) => {
      const { activeProject: curProj, activeRoom: curRoom } = resolveSelection(present);
      if (!curProj || !curRoom) return null;
      return {
        ...present,
        projects: present.projects.map((p) => {
          if (p.id !== curProj.id) return p;
          return {
            ...p,
            updatedAt: new Date().toISOString(),
            rooms: p.rooms.map((r) => {
              if (r.id !== curRoom.id) return r;
              return {
                ...r,
                autoFraming: true,
                ...computeAutoFramingPatch(r, articlesCatalog),
              };
            }),
          };
        }),
      };
    });
  };

  const applyGlobalPricesToActiveRoom = useCallback(() => {
    const gPrices = companyProfile.globalPriceList;
    if (!gPrices || Object.keys(gPrices).length === 0) return;
    commitMutation((present) => {
      const { activeProject: curProj, activeRoom: curRoom } = resolveSelection(present);
      if (!curProj || !curRoom) return null;
      return {
        ...present,
        projects: present.projects.map((p) =>
          p.id !== curProj.id
            ? p
            : {
                ...p,
                updatedAt: new Date().toISOString(),
                rooms: p.rooms.map((r) =>
                  r.id !== curRoom.id
                    ? r
                    : { ...r, priceOverrides: { ...r.priceOverrides, ...gPrices } }
                ),
              }
        ),
      };
    });
  }, [companyProfile.globalPriceList]);

  const applyGlobalPricesToAllRooms = useCallback(() => {
    const gPrices = companyProfile.globalPriceList;
    if (!gPrices || Object.keys(gPrices).length === 0) return;
    commitMutation((present) => {
      const { activeProject: curProj } = resolveSelection(present);
      if (!curProj) return null;
      return {
        ...present,
        projects: present.projects.map((p) =>
          p.id !== curProj.id
            ? p
            : {
                ...p,
                updatedAt: new Date().toISOString(),
                rooms: p.rooms.map((r) => ({
                  ...r,
                  priceOverrides: { ...r.priceOverrides, ...gPrices },
                })),
              }
        ),
      };
    });
  }, [companyProfile.globalPriceList]);

  const exportBackupPayload = useCallback(() => {
    return JSON.stringify(
      {
        version: 3,
        exportedAt: new Date().toISOString(),
        companyProfile,
        articlesCatalog,
        projects,
      },
      null,
      2
    );
  }, [companyProfile, articlesCatalog, projects]);

  const importProjectsJson = (raw: string): { ok: boolean; error?: string } => {
    if (raw.length > MAX_JSON_IMPORT_BYTES) {
      return { ok: false, error: 'Archivio JSON troppo grande (massimo 5 MB).' };
    }
    try {
      const parsed = JSON.parse(raw);
      let rawProjects: unknown = null;
      let importedCompany: CompanyProfile | null = null;
      let importedCatalog: ArticlesCatalog | null = null;

      if (Array.isArray(parsed)) {
        rawProjects = parsed;
      } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { projects?: unknown }).projects)) {
        rawProjects = (parsed as { projects: unknown[] }).projects;
        if ((parsed as { companyProfile?: unknown }).companyProfile) {
          importedCompany = normalizeCompanyProfile(
            (parsed as { companyProfile: unknown }).companyProfile
          );
        }
        if ((parsed as { articlesCatalog?: unknown }).articlesCatalog) {
          importedCatalog = normalizeArticlesCatalog(
            (parsed as { articlesCatalog: unknown }).articlesCatalog
          );
        }
      }

      if (!Array.isArray(rawProjects) || rawProjects.length === 0) {
        return { ok: false, error: 'Formato archivio JSON non valido.' };
      }

      const validProjectsRaw = rawProjects.filter(
        (p): p is Partial<Project> => Boolean(p && typeof p === 'object' && !Array.isArray(p) && Array.isArray((p as Project).rooms))
      );

      if (validProjectsRaw.length === 0) {
        return { ok: false, error: 'Nessuna commessa valida trovata nel file JSON.' };
      }

      const normalized: Project[] = validProjectsRaw.map((p, idx) => {
        const roomsList =
          Array.isArray(p.rooms) && p.rooms.length > 0
            ? p.rooms.map((rm) => normalizeRoom(rm))
            : [buildDefaultRoom(nextStoreId('room'), 'LOC-01', 'Stanza Principale', importedCatalog || articlesCatalogRef.current)];
        return {
          id: safeIdString(p.id, 'proj'),
          code: typeof p.code === 'string' && p.code ? p.code : `COM-${String(idx + 1).padStart(2, '0')}`,
          name: typeof p.name === 'string' && p.name ? p.name : `Commessa ${idx + 1}`,
          client: typeof p.client === 'string' ? p.client : '',
          clientAddress: typeof p.clientAddress === 'string' ? p.clientAddress : '',
          clientContact: typeof p.clientContact === 'string' ? p.clientContact : '',
          location: typeof p.location === 'string' ? p.location : '',
          designer: typeof p.designer === 'string' ? p.designer : '',
          notes: typeof p.notes === 'string' ? p.notes : '',
          updatedAt: typeof p.updatedAt === 'string' && p.updatedAt ? p.updatedAt : new Date().toISOString(),
          rooms: roomsList,
        };
      });

      if (importedCompany) {
        setCompanyProfile(importedCompany);
      }
      if (importedCatalog) {
        articlesCatalogRef.current = importedCatalog;
        setArticlesCatalog(importedCatalog);
      }

      commitMutation(() => ({
        projects: normalized,
        activeProjectId: normalized[0].id,
        activeRoomId: normalized[0].rooms[0]?.id || '',
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Impossibile leggere il file JSON selezionato.' };
    }
  };

  const resetDemoData = () => {
    commitMutation(() => ({
      projects: DEFAULT_PROJECTS,
      activeProjectId: DEFAULT_PROJECTS[0].id,
      activeRoomId: DEFAULT_PROJECTS[0].rooms[0].id,
    }));
  };

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        activeProject,
        activeRoom,
        roomResult,
        projectRoomResults,
        companyProfile,
        articlesCatalog,
        upsertCatalogArticle,
        deleteCatalogArticle,
        clearCatalogArticles,
        importAkifixCeilingCatalog,
        importArticlesCatalogJson,
        exportArticlesCatalogJson,
        updateCompanyProfile,
        saveRoomPricesToGlobalList,
        applyGlobalPricesToActiveRoom,
        applyGlobalPricesToAllRooms,
        exportBackupPayload,
        canUndo: history.past.length > 0,
        canRedo: history.future.length > 0,
        undoCount: history.past.length,
        redoCount: history.future.length,
        undo,
        redo,
        selectProject,
        selectRoom,
        createProject,
        duplicateProject,
        deleteProject,
        updateActiveProject,
        createRoom,
        duplicateRoom,
        deleteRoom,
        updateActiveRoom,
        applyAutoFramingToActiveRoom,
        importProjectsJson,
        resetDemoData,
      }}
    >
      {children}
    </ProjectsContext.Provider>
  );
};

export function useProjects(): ProjectsContextValue {
  const ctx = useContext(ProjectsContext);
  if (!ctx) throw new Error('useProjects must be used inside ProjectsProvider');
  return ctx;
}
