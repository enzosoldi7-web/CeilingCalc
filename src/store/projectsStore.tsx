import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
  HangerPreset,
  PanelPreset,
  PriceOverrides,
  ProfilePreset,
  Project,
  RoomConfig,
  StructuralResult,
  WallAnglePreset,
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

function normalizeCompanyProfile(raw: unknown): CompanyProfile {
  if (!raw || typeof raw !== 'object') return DEFAULT_COMPANY_PROFILE;
  const obj = raw as Partial<CompanyProfile>;
  return {
    companyName: typeof obj.companyName === 'string' ? obj.companyName : '',
    vatNumber: typeof obj.vatNumber === 'string' ? obj.vatNumber : '',
    address: typeof obj.address === 'string' ? obj.address : '',
    phone: typeof obj.phone === 'string' ? obj.phone : '',
    email: typeof obj.email === 'string' ? obj.email : '',
    laborPricePerM2: Math.max(0, Number(obj.laborPricePerM2) || 0),
    discountPercent: Math.max(0, Math.min(80, Number(obj.discountPercent) || 0)),
    vatPercent: Math.max(0, Math.min(50, obj.vatPercent !== undefined ? Number(obj.vatPercent) : 22)),
    quoteNotes: typeof obj.quoteNotes === 'string' ? obj.quoteNotes : DEFAULT_COMPANY_PROFILE.quoteNotes,
    globalPriceList:
      obj.globalPriceList && typeof obj.globalPriceList === 'object'
        ? { ...obj.globalPriceList }
        : {},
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

function normalizeRoom(r: Partial<RoomConfig>): RoomConfig {
  const roomHeightMm = r.roomHeightMm || 3200;
  const ceilingHeightMm = Math.min(roomHeightMm - 80, r.ceilingHeightMm || 2700);
  const plenumHeightMm = Math.max(80, roomHeightMm - ceilingHeightMm);

  return {
    id: r.id || `room-${Date.now()}`,
    code: r.code || 'LOC-01',
    name: r.name || 'Locale',
    shape: r.shape === 'L' ? 'L' : r.shape === 'custom' ? 'custom' : 'rect',
    lengthMm: r.lengthMm || 6000,
    widthMm: r.widthMm || 4800,
    cutLengthMm: r.cutLengthMm || 1800,
    cutWidthMm: r.cutWidthMm || 1800,
    cutCorner: r.cutCorner || 'top-right',
    curvedWalls: r.curvedWalls ? { ...r.curvedWalls } : undefined,
    customVertices: Array.isArray(r.customVertices)
      ? r.customVertices.map((v) => ({ x: Number(v.x) || 0, y: Number(v.y) || 0 }))
      : undefined,
    customWallBulges: Array.isArray(r.customWallBulges)
      ? r.customWallBulges.map((b) => Number(b) || 0)
      : undefined,
    roomHeightMm,
    ceilingHeightMm,
    plenumHeightMm,
    autoFraming: r.autoFraming ?? true,
    orientation: r.orientation === 90 ? 90 : 0,
    alignment: r.alignment || 'centered',
    panelTypeId: migrateLegacyPanelId(r.panelTypeId),
    customPanelWeightKgM2: r.customPanelWeightKgM2 || 3.2,
    profileSystemId: migrateLegacyProfileId(r.profileSystemId),
    hangerTypeId: migrateLegacyHangerId(r.hangerTypeId),
    anchorTypeId: migrateLegacyAnchorId(r.anchorTypeId),
    wallAngleId: r.wallAngleId || 'as-3000w',
    hangerSpacingMm: r.hangerSpacingMm || 1200,
    mainRunnerSpacingMm: r.mainRunnerSpacingMm || 1200,
    additionalLoadKgM2: r.additionalLoadKgM2 ?? 1.0,
    safetyFactor: r.safetyFactor ?? 1.5,
    wallAngleWidthMm: r.wallAngleWidthMm || 24,
    stabilityBracingEnabled: r.stabilityBracingEnabled ?? plenumHeightMm >= 700,
    wastePercent: r.wastePercent ?? 5,
    fixtures: Array.isArray(r.fixtures) ? r.fixtures : [],
    obstacles: Array.isArray(r.obstacles) ? r.obstacles : [],
    openings: Array.isArray(r.openings) ? r.openings : [],
    observer: r.observer ? { ...r.observer } : undefined,
    priceOverrides: r.priceOverrides || {},
  };
}

function loadInitialProjects(): Project[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((p) => ({
          ...p,
          clientAddress: p.clientAddress || '',
          clientContact: p.clientContact || '',
          rooms: Array.isArray(p.rooms) ? p.rooms.map(normalizeRoom) : [],
        }));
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
    setCompanyProfile((prev) => ({
      ...prev,
      globalPriceList: {
        ...prev.globalPriceList,
        ...prices,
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
        switch (category) {
          case 'pannello':
            return { ...prev, panels: upsertList(prev.panels, item as PanelPreset) };
          case 'profilo':
            return { ...prev, profiles: upsertList(prev.profiles, item as ProfilePreset) };
          case 'sospensione':
            return { ...prev, hangers: upsertList(prev.hangers, item as HangerPreset) };
          case 'fissaggio':
            return { ...prev, anchors: upsertList(prev.anchors, item as AnchorPreset) };
          case 'perimetrale':
          default:
            return { ...prev, wallAngles: upsertList(prev.wallAngles, item as WallAnglePreset) };
        }
      });
    },
    []
  );

  const deleteCatalogArticle = useCallback((category: ArticleCategory, id: string) => {
    let nextFallbackId = '';
    let nextWallAngleWidth: number | undefined;
    setArticlesCatalog((prev) => {
      let nextCat: ArticlesCatalog;
      switch (category) {
        case 'pannello': {
          const list = prev.panels.filter((x) => x.id !== id);
          nextFallbackId = list[0]?.id || '';
          nextCat = { ...prev, panels: list };
          break;
        }
        case 'profilo': {
          const list = prev.profiles.filter((x) => x.id !== id);
          nextFallbackId = list[0]?.id || '';
          nextCat = { ...prev, profiles: list };
          break;
        }
        case 'sospensione': {
          const list = prev.hangers.filter((x) => x.id !== id);
          nextFallbackId = list[0]?.id || '';
          nextCat = { ...prev, hangers: list };
          break;
        }
        case 'fissaggio': {
          const list = prev.anchors.filter((x) => x.id !== id);
          nextFallbackId = list[0]?.id || '';
          nextCat = { ...prev, anchors: list };
          break;
        }
        case 'perimetrale':
        default: {
          const list = prev.wallAngles.filter((x) => x.id !== id);
          nextFallbackId = list[0]?.id || '';
          nextWallAngleWidth = list[0]?.faceWidthMm;
          nextCat = { ...prev, wallAngles: list };
          break;
        }
      }
      return nextCat;
    });

    setHistory((prev) => ({
      ...prev,
      present: {
        ...prev.present,
        projects: prev.present.projects.map((p) => ({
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
      },
    }));
  }, []);

  const clearCatalogArticles = useCallback((category?: ArticleCategory) => {
    setArticlesCatalog((prev) => {
      if (!category) {
        return { panels: [], profiles: [], hangers: [], anchors: [], wallAngles: [] };
      }
      switch (category) {
        case 'pannello':
          return { ...prev, panels: [] };
        case 'profilo':
          return { ...prev, profiles: [] };
        case 'sospensione':
          return { ...prev, hangers: [] };
        case 'fissaggio':
          return { ...prev, anchors: [] };
        case 'perimetrale':
        default:
          return { ...prev, wallAngles: [] };
      }
    });
    setHistory((prev) => ({
      ...prev,
      present: {
        ...prev.present,
        projects: prev.present.projects.map((p) => ({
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
      },
    }));
  }, []);

  const importAkifixCeilingCatalog = useCallback(() => {
    const fresh = cloneArticlesCatalog(DEFAULT_AKIFIX_CEILING_CATALOG);
    setArticlesCatalog(fresh);
    setHistory((prev) => ({
      ...prev,
      present: {
        ...prev.present,
        projects: prev.present.projects.map((p) => ({
          ...p,
          rooms: p.rooms.map((r) => ({
            ...r,
            panelTypeId: fresh.panels.some((x) => x.id === r.panelTypeId)
              ? r.panelTypeId
              : fresh.panels[0]?.id || '',
            profileSystemId: fresh.profiles.some((x) => x.id === r.profileSystemId)
              ? r.profileSystemId
              : fresh.profiles[0]?.id || '',
            hangerTypeId: fresh.hangers.some((x) => x.id === r.hangerTypeId)
              ? r.hangerTypeId
              : fresh.hangers[0]?.id || '',
            anchorTypeId: fresh.anchors.some((x) => x.id === r.anchorTypeId)
              ? r.anchorTypeId
              : fresh.anchors[0]?.id || '',
            wallAngleId: fresh.wallAngles.some((x) => x.id === r.wallAngleId)
              ? r.wallAngleId
              : fresh.wallAngles[0]?.id || '',
          })),
        })),
      },
    }));
  }, []);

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
      try {
        const parsed = JSON.parse(raw);
        const candidate =
          parsed && typeof parsed === 'object' && (parsed as { articlesCatalog?: unknown }).articlesCatalog
            ? (parsed as { articlesCatalog: unknown }).articlesCatalog
            : parsed;
        if (!candidate || typeof candidate !== 'object') {
          return { ok: false, error: 'Formato JSON catalogo articoli non valido.' };
        }
        const normalized = normalizeArticlesCatalog(candidate);
        const count =
          normalized.panels.length +
          normalized.profiles.length +
          normalized.hangers.length +
          normalized.anchors.length +
          normalized.wallAngles.length;
        setArticlesCatalog(normalized);
        return { ok: true, count };
      } catch {
        return { ok: false, error: 'Impossibile leggere il file JSON del catalogo articoli.' };
      }
    },
    []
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
    const id = `comm-${Date.now()}`;
    const roomId = `room-${Date.now()}`;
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
      const id = `comm-${Date.now()}`;
      const clonedRooms = src.rooms.map((r, idx) => ({
        ...r,
        id: `room-${Date.now()}-${idx}`,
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
      const newId = `room-${Date.now()}`;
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
      const newId = `room-${Date.now()}`;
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

      if (!Array.isArray(rawProjects) || rawProjects.length === 0 || !(rawProjects[0] as Project).rooms) {
        return { ok: false, error: 'Formato archivio JSON non valido.' };
      }

      const normalized = (rawProjects as Project[]).map((p) => ({
        ...p,
        clientAddress: p.clientAddress || '',
        clientContact: p.clientContact || '',
        rooms: Array.isArray(p.rooms) ? p.rooms.map(normalizeRoom) : DEFAULT_PROJECTS[0].rooms,
      }));

      if (importedCompany) {
        setCompanyProfile(importedCompany);
      }
      if (importedCatalog) {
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
