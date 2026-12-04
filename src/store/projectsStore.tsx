import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { calculateRoomStructural, computeAutoFramingPatch } from '../engine/structuralEngine';
import { Project, RoomConfig, StructuralResult } from '../types/ceiling';

const STORAGE_KEY = 'struttura60_projects_v3';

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
        panelTypeId: 'fibra-acustica-20',
        customPanelWeightKgM2: 5.4,
        profileSystemId: 'T24-38',
        hangerTypeId: 'nonius-rigido',
        anchorTypeId: 'tassello-acciaio',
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
        panelTypeId: 'fibra-min-15',
        customPanelWeightKgM2: 3.8,
        profileSystemId: 'T15-38',
        hangerTypeId: 'molla-doppia',
        anchorTypeId: 'tassello-acciaio',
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
        panelTypeId: 'lana-roccia-20',
        customPanelWeightKgM2: 4.2,
        profileSystemId: 'T24-38',
        hangerTypeId: 'nonius-rigido',
        anchorTypeId: 'tassello-acciaio',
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

interface ProjectsContextValue {
  projects: Project[];
  activeProject: Project | null;
  activeRoom: RoomConfig | null;
  roomResult: StructuralResult | null;
  projectRoomResults: Array<{ room: RoomConfig; result: StructuralResult }>;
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
    panelTypeId: r.panelTypeId || 'fibra-min-15',
    customPanelWeightKgM2: r.customPanelWeightKgM2 || 3.8,
    profileSystemId: r.profileSystemId || 'T24-38',
    hangerTypeId: r.hangerTypeId || 'nonius-rigido',
    anchorTypeId: r.anchorTypeId || 'tassello-acciaio',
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

function buildDefaultRoom(id: string, code = 'LOC-01', name = 'Stanza Principale'): RoomConfig {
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
    panelTypeId: 'fibra-min-15',
    customPanelWeightKgM2: 3.8,
    profileSystemId: 'T24-38',
    hangerTypeId: 'nonius-rigido',
    anchorTypeId: 'tassello-acciaio',
    hangerSpacingMm: 1200,
    mainRunnerSpacingMm: 1200,
    additionalLoadKgM2: 1.0,
    safetyFactor: 1.5,
    wallAngleWidthMm: 24,
    stabilityBracingEnabled: false,
    wastePercent: 5,
    fixtures: [],
    obstacles: [],
    openings: [],
    priceOverrides: {},
  };
}

export const ProjectsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<Project[]>(loadInitialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string>(() => loadInitialProjects()[0]?.id || '');
  const [activeRoomId, setActiveRoomId] = useState<string>(() => loadInitialProjects()[0]?.rooms[0]?.id || '');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Ignore storage errors
    }
  }, [projects]);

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
            result: calculateRoomStructural(room),
          }))
        : [],
    [activeProject]
  );

  const roomResult = useMemo(() => {
    if (!activeRoom) return null;
    return (
      projectRoomResults.find((item) => item.room.id === activeRoom.id)?.result ||
      calculateRoomStructural(activeRoom)
    );
  }, [projectRoomResults, activeRoom]);

  const selectProject = (projectId: string) => {
    const found = projects.find((p) => p.id === projectId);
    if (!found) return;
    setActiveProjectId(found.id);
    setActiveRoomId(found.rooms[0]?.id || '');
  };

  const selectRoom = (roomId: string) => {
    setActiveRoomId(roomId);
  };

  const createProject = (input?: Partial<NewProjectInput>) => {
    const now = new Date();
    const id = `comm-${Date.now()}`;
    const roomId = `room-${Date.now()}`;
    const defaultRoom = buildDefaultRoom(roomId);
    const newProj: Project = {
      id,
      code: input?.code?.trim() || `COM-${now.getFullYear()}-${String(projects.length + 20).padStart(3, '0')}`,
      name: input?.name?.trim() || `Nuova Commessa ${projects.length + 1}`,
      client: input?.client?.trim() || 'Nuovo Cliente',
      clientAddress: input?.clientAddress?.trim() || '',
      clientContact: input?.clientContact?.trim() || '',
      location: input?.location?.trim() || 'Italia',
      designer: input?.designer?.trim() || 'Ufficio Tecnico',
      notes: input?.notes?.trim() || '',
      updatedAt: now.toISOString(),
      rooms: [defaultRoom],
    };
    setProjects((prev) => [newProj, ...prev]);
    setActiveProjectId(id);
    setActiveRoomId(roomId);
  };

  const duplicateProject = (projectId: string) => {
    const src = projects.find((p) => p.id === projectId);
    if (!src) return;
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
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(id);
    setActiveRoomId(clonedRooms[0]?.id || '');
  };

  const deleteProject = (projectId: string) => {
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProjectId === projectId || !remaining.some((p) => p.id === activeProjectId)) {
      setActiveProjectId(remaining[0]?.id || '');
      setActiveRoomId(remaining[0]?.rooms[0]?.id || '');
    }
  };

  const updateActiveProject = (patch: Partial<Omit<Project, 'id' | 'rooms'>>) => {
    if (!activeProject) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, ...patch, updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  const createRoom = () => {
    if (!activeProject) return;
    const newId = `room-${Date.now()}`;
    const nextNum = activeProject.rooms.length + 1;
    const code = `LOC-${String(nextNum).padStart(2, '0')}`;
    const name = `Stanza ${nextNum}`;
    const newRoom: RoomConfig = activeRoom
      ? {
          ...activeRoom,
          id: newId,
          code,
          name,
          shape: activeRoom.shape === 'custom' ? 'rect' : activeRoom.shape,
          curvedWalls: undefined,
          customVertices: undefined,
          customWallBulges: undefined,
          fixtures: [],
          obstacles: [],
          openings: [],
          observer: undefined,
          priceOverrides: { ...activeRoom.priceOverrides },
        }
      : buildDefaultRoom(newId, code, name);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              updatedAt: new Date().toISOString(),
              rooms: [...p.rooms, newRoom],
            }
          : p
      )
    );
    setActiveRoomId(newId);
  };

  const duplicateRoom = (roomId: string) => {
    if (!activeProject) return;
    const src = activeProject.rooms.find((r) => r.id === roomId);
    if (!src) return;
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
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              updatedAt: new Date().toISOString(),
              rooms: [...p.rooms, copy],
            }
          : p
      )
    );
    setActiveRoomId(newId);
  };

  const deleteRoom = (roomId: string) => {
    if (!activeProject) return;
    const remaining = activeProject.rooms.filter((r) => r.id !== roomId);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              updatedAt: new Date().toISOString(),
              rooms: remaining,
            }
          : p
      )
    );
    if (activeRoomId === roomId || activeRoom?.id === roomId) {
      setActiveRoomId(remaining[0]?.id || '');
    }
  };

  const updateActiveRoom = (patch: Partial<RoomConfig>) => {
    if (!activeProject || !activeRoom) return;
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== activeProject.id) return p;
        return {
          ...p,
          updatedAt: new Date().toISOString(),
          rooms: p.rooms.map((r) => {
            if (r.id !== activeRoom.id) return r;
            let merged: RoomConfig = { ...r, ...patch };
            const roomH = Math.max(2000, merged.roomHeightMm);
            const ceilH = Math.min(roomH - 80, Math.max(1800, merged.ceilingHeightMm));
            merged.roomHeightMm = roomH;
            merged.ceilingHeightMm = ceilH;
            merged.plenumHeightMm = Math.max(80, roomH - ceilH);

            const isManualFramingTouch =
              'orientation' in patch ||
              'alignment' in patch ||
              'hangerTypeId' in patch ||
              'hangerSpacingMm' in patch ||
              'stabilityBracingEnabled' in patch ||
              ('observer' in patch && Object.keys(patch).length === 1);

            if (merged.autoFraming && !isManualFramingTouch) {
              merged = { ...merged, ...computeAutoFramingPatch(merged) };
            }
            return merged;
          }),
        };
      })
    );
  };

  const applyAutoFramingToActiveRoom = () => {
    if (!activeProject || !activeRoom) return;
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== activeProject.id) return p;
        return {
          ...p,
          updatedAt: new Date().toISOString(),
          rooms: p.rooms.map((r) => {
            if (r.id !== activeRoom.id) return r;
            return {
              ...r,
              autoFraming: true,
              ...computeAutoFramingPatch(r),
            };
          }),
        };
      })
    );
  };

  const importProjectsJson = (raw: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0 || !parsed[0].rooms) {
        return { ok: false, error: 'Formato archivio JSON non valido.' };
      }
      const normalized = parsed.map((p) => ({
        ...p,
        clientAddress: p.clientAddress || '',
        clientContact: p.clientContact || '',
        rooms: Array.isArray(p.rooms) ? p.rooms.map(normalizeRoom) : DEFAULT_PROJECTS[0].rooms,
      }));
      setProjects(normalized);
      setActiveProjectId(normalized[0].id);
      setActiveRoomId(normalized[0].rooms[0]?.id || '');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Impossibile leggere il file JSON selezionato.' };
    }
  };

  const resetDemoData = () => {
    setProjects(DEFAULT_PROJECTS);
    setActiveProjectId(DEFAULT_PROJECTS[0].id);
    setActiveRoomId(DEFAULT_PROJECTS[0].rooms[0].id);
  };

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        activeProject,
        activeRoom,
        roomResult,
        projectRoomResults,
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
