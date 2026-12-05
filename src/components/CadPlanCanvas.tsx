import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  Eye,
  Fan,
  Layers,
  Lightbulb,
  Magnet,
  Maximize,
  Maximize2,
  Minimize,
  Minimize2,
  MousePointer2,
  Move,
  PackagePlus,
  PenTool,
  Redo2,
  Ruler,
  SquareDot,
  Trash2,
  Undo2,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FIXTURE_CATALOG } from '../engine/catalog';
import { generateRoomDxf } from '../engine/dxfExport';
import { getCurvedWallOutline } from '../engine/obstacleGeometry';
import {
  buildRoomGeometryFromParams,
  ensureClockwiseVertices,
  evaluateWallOpeningPlacement,
  getDefaultCustomBulgesForRoom,
  getDefaultCustomVerticesForRoom,
  projectOpeningOntoWalls,
  sampleCircularWallArc,
} from '../engine/roomGeometry';
import {
  CurvedWallsMap,
  FixtureType,
  OuterWallSide,
  Point2D,
  Project,
  RoomConfig,
  RoomObserver,
  RoomObstacle,
  StructuralResult,
  WallOpening,
} from '../types/ceiling';

interface CadPlanCanvasProps {
  project?: Project;
  room: RoomConfig;
  result: StructuralResult;
  onToggleFixture?: (row: number, col: number, tool: FixtureType | 'erase') => void;
  selectedObstacleId?: string | null;
  onSelectObstacle?: (id: string | null) => void;
  onUpdateObstacle?: (obsId: string, patch: Partial<RoomObstacle>) => void;
  onDeleteObstacle?: (obsId: string) => void;
  selectedOpeningId?: string | null;
  onSelectOpening?: (id: string | null) => void;
  onUpdateOpening?: (opId: string, patch: Partial<WallOpening>) => void;
  onDeleteOpening?: (opId: string) => void;
  onUpdateRoom?: (patch: Partial<RoomConfig>) => void;
  cadExpanded?: boolean;
  onToggleCadExpand?: () => void;
  onFocusOmino?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  printMode?: boolean;
}

type ToolMode = 'select' | 'draw-wall' | 'measure' | FixtureType | 'erase' | 'delete-obj';
type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
type PerimeterWallEdge = 'north' | 'south' | 'west' | 'east' | 'cut-h' | 'cut-v';

interface MeasureLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

let cadSeq = 0;
function nextCadId(prefix: string): string {
  cadSeq += 1;
  return `${prefix}-${Date.now()}-${cadSeq}`;
}

interface MeasureSession {
  kind: 'measure';
  x1: number;
  y1: number;
}

interface ObstacleDragSession {
  kind: 'obstacle';
  obsId: string;
  mode: 'move' | 'rotate' | ResizeHandle;
  startSvgX: number;
  startSvgY: number;
  origX: number;
  origY: number;
  origW: number;
  origD: number;
  origRotDeg: number;
  isRoundLock: boolean;
}

interface WallEndpointDragSession {
  kind: 'wall-endpoint';
  obsId: string;
  end: 'a' | 'b';
  fixedX: number;
  fixedY: number;
  thicknessMm: number;
}

interface DrawWallSession {
  kind: 'draw-wall';
  x1: number;
  y1: number;
  thicknessMm: number;
}

interface DrawWallDraft {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMm: number;
}

interface WallDragSession {
  kind: 'wall';
  edge: PerimeterWallEdge;
  startSvgX: number;
  startSvgY: number;
  origLengthMm: number;
  origWidthMm: number;
  origCutLengthMm: number;
  origCutWidthMm: number;
}

interface VertexDragSession {
  kind: 'vertex';
  vertexIndex: number;
  startSvgX: number;
  startSvgY: number;
  baseVertices: Point2D[];
  baseBulges: number[];
}

interface CustomEdgeDragSession {
  kind: 'custom-edge';
  edgeIndex: number;
  startSvgX: number;
  startSvgY: number;
  baseVertices: Point2D[];
  baseBulges: number[];
}

interface CurveDragSession {
  kind: 'curve';
  side: OuterWallSide;
  edgeIndex: number;
  outNx: number;
  outNy: number;
  startSvgX: number;
  startSvgY: number;
  origBulgeMm: number;
  maxOutwardMm: number;
  maxInwardMm: number;
}

interface ObserverDragSession {
  kind: 'observer';
  mode: 'move' | 'look';
  startSvgX: number;
  startSvgY: number;
  origXMm: number;
  origYMm: number;
  origAngleDeg: number;
}

interface OpeningDragSession {
  kind: 'opening';
  openingId: string;
  origSide: OuterWallSide;
  origEdgeIndex?: number;
  tx: number;
  ty: number;
  startSvgX: number;
  startSvgY: number;
  origOffsetMm: number;
  widthMm: number;
  wallMaxSpanMm: number;
}

type DragSession =
  | ObstacleDragSession
  | WallEndpointDragSession
  | DrawWallSession
  | MeasureSession
  | WallDragSession
  | VertexDragSession
  | CustomEdgeDragSession
  | CurveDragSession
  | ObserverDragSession
  | OpeningDragSession;

interface WallDragDraft {
  shape?: 'rect' | 'L' | 'custom';
  lengthMm: number;
  widthMm: number;
  cutLengthMm: number;
  cutWidthMm: number;
  curvedWalls?: CurvedWallsMap;
  customVertices?: Point2D[];
  customWallBulges?: number[];
  shiftObsX: number;
  shiftObsY: number;
}

const MIN_OBS_MM = 40;
const MIN_ROOM_MM = 1200;
const MAX_ROOM_MM = 30000;

export const CadPlanCanvas: React.FC<CadPlanCanvasProps> = ({
  project,
  room,
  result,
  onToggleFixture,
  selectedObstacleId = null,
  onSelectObstacle,
  onUpdateObstacle,
  onDeleteObstacle,
  selectedOpeningId = null,
  onSelectOpening,
  onUpdateOpening,
  onDeleteOpening,
  onUpdateRoom,
  cadExpanded = false,
  onToggleCadExpand,
  onFocusOmino,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  printMode = false,
}) => {
  const clipUid = useId().replace(/:/g, '');
  const roomClipId = `cad-room-clip-${clipUid}`;

  const [activeTool, setActiveTool] = useState<ToolMode>('plafoniera');
  const [snapMm, setSnapMm] = useState<number>(10);
  const [magnetSnap, setMagnetSnap] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [showTiles, setShowTiles] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showHangers, setShowHangers] = useState(true);
  const [showBraces, setShowBraces] = useState(true);
  const [showObstacles, setShowObstacles] = useState(true);
  const [showDims, setShowDims] = useState(true);
  const [hoveredCellId, setHoveredCellId] = useState<string | null>(null);
  const [hoveredWall, setHoveredWall] = useState<PerimeterWallEdge | null>(null);
  const [hoveredCustomEdgeIdx, setHoveredCustomEdgeIdx] = useState<number | null>(null);
  const [hoveredVertexIdx, setHoveredVertexIdx] = useState<number | null>(null);
  const [selectedVertexIdx, setSelectedVertexIdx] = useState<number | null>(null);
  const [hoveredCurveSide, setHoveredCurveSide] = useState<string | null>(null);
  const [dragDraft, setDragDraft] = useState<RoomObstacle | null>(null);
  const [wallDraft, setWallDraft] = useState<WallDragDraft | null>(null);
  const [drawWallDraft, setDrawWallDraft] = useState<DrawWallDraft | null>(null);
  const [measureDraft, setMeasureDraft] = useState<MeasureLine | null>(null);
  const [measurements, setMeasurements] = useState<MeasureLine[]>([]);
  const [magnetPoint, setMagnetPoint] = useState<Point2D | null>(null);
  const [observerDraft, setObserverDraft] = useState<RoomObserver | null>(null);
  const [openingDraft, setOpeningDraft] = useState<WallOpening | null>(null);
  const [isCadFullscreen, setIsCadFullscreen] = useState<boolean>(false);

  const cadContainerRef = useRef<HTMLDivElement | null>(null);
  const hadCadNativeFsRef = useRef<boolean>(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const dragDraftRef = useRef<RoomObstacle | null>(null);
  const wallDraftRef = useRef<WallDragDraft | null>(null);
  const drawWallDraftRef = useRef<DrawWallDraft | null>(null);
  const measureDraftRef = useRef<MeasureLine | null>(null);
  const observerDraftRef = useRef<RoomObserver | null>(null);
  const openingDraftRef = useRef<WallOpening | null>(null);

  useEffect(() => {
    const onFsChange = () => {
      const isThisFs = document.fullscreenElement === cadContainerRef.current;
      if (isThisFs) {
        hadCadNativeFsRef.current = true;
      } else if (hadCadNativeFsRef.current) {
        hadCadNativeFsRef.current = false;
        setIsCadFullscreen(false);
      }
    };
    const onWinKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isCadFullscreen && !document.fullscreenElement) {
        setIsCadFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onWinKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onWinKeyDown);
    };
  }, [isCadFullscreen]);

  const toggleCadFullscreen = () => {
    if (isCadFullscreen) {
      if (document.fullscreenElement === cadContainerRef.current) {
        document.exitFullscreen?.().catch(() => {});
      }
      setIsCadFullscreen(false);
      return;
    }
    setIsCadFullscreen(true);
    try {
      const p = cadContainerRef.current?.requestFullscreen?.();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Fallback gracefully inside restricted iframes
    }
  };

  const activeShape = wallDraft?.shape ?? room.shape;
  const Lx = Math.max(600, wallDraft ? wallDraft.lengthMm : room.lengthMm);
  const Ly = Math.max(600, wallDraft ? wallDraft.widthMm : room.widthMm);
  const activeCutLx = wallDraft ? wallDraft.cutLengthMm : room.cutLengthMm;
  const activeCutLy = wallDraft ? wallDraft.cutWidthMm : room.cutWidthMm;
  const activeCurvedWalls = wallDraft ? wallDraft.curvedWalls : room.curvedWalls;
  const activeCustomVertices = wallDraft ? wallDraft.customVertices : room.customVertices;
  const activeCustomBulges = wallDraft ? wallDraft.customWallBulges : room.customWallBulges;

  const geom = buildRoomGeometryFromParams(
    activeShape,
    Lx,
    Ly,
    activeCutLx,
    activeCutLy,
    room.cutCorner || 'top-right',
    activeCurvedWalls,
    28,
    activeCustomVertices,
    activeCustomBulges
  );
  const geomRef = useRef(geom);
  geomRef.current = geom;

  const pad = showDims ? (activeShape === 'L' ? 660 : 380) : 110;
  const vbMinX = Math.min(0, geom.bounds.minX) - pad;
  const vbMinY = Math.min(0, geom.bounds.minY) - pad;
  const vbWidth = Math.max(Lx, geom.bounds.maxX) - Math.min(0, geom.bounds.minX) + pad * 2;
  const vbHeight = Math.max(Ly, geom.bounds.maxY) - Math.min(0, geom.bounds.minY) + pad * 2;

  const displayPolygon = wallDraft ? geom.polygon : result.polygon;
  const polygonPoints = displayPolygon.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const hoveredCell = result.cells.find((c) => c.id === hoveredCellId) || null;
  const obstacles = room.obstacles || [];
  const openings = room.openings || [];
  const activeObserver =
    observerDraft || (room.observer?.enabled ? room.observer : null);
  const canEditObstacles = !printMode && Boolean(onUpdateObstacle);
  const canEditWalls = !printMode && Boolean(onUpdateRoom);

  const getSvgCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  };

  const snapValue = (val: number, step: number) => {
    if (step <= 1) return Math.round(val);
    return Math.round(val / step) * step;
  };

  const snapWithMagnet = (
    rawX: number,
    rawY: number,
    step: number,
    disableMagnet = false
  ): { x: number; y: number; snapped: Point2D | null } => {
    if (magnetSnap && !disableMagnet) {
      const candidates: Point2D[] = [];
      for (const spec of geomRef.current.wallSpecs) {
        candidates.push(spec.a, {
          x: (spec.a.x + spec.b.x) / 2,
          y: (spec.a.y + spec.b.y) / 2,
        });
      }
      for (const obs of obstacles) {
        candidates.push(
          { x: obs.xMm, y: obs.yMm },
          { x: obs.xMm + obs.widthMm, y: obs.yMm },
          { x: obs.xMm, y: obs.yMm + obs.depthMm },
          { x: obs.xMm + obs.widthMm, y: obs.yMm + obs.depthMm }
        );
      }
      let best: Point2D | null = null;
      let bestDist = 140;
      for (const c of candidates) {
        const d = Math.hypot(rawX - c.x, rawY - c.y);
        if (d < bestDist) {
          bestDist = d;
          best = { x: Math.round(c.x), y: Math.round(c.y) };
        }
      }
      if (best) return { x: best.x, y: best.y, snapped: best };
    }
    return { x: snapValue(rawX, step), y: snapValue(rawY, step), snapped: null };
  };

  useEffect(() => {
    setMeasurements([]);
  }, [room.id]);

  useEffect(() => {
    if (!canEditObstacles && !canEditWalls) return;

    const handlePointerMove = (e: PointerEvent) => {
      const session = dragRef.current;
      if (!session) return;
      const pt = getSvgCoords(e.clientX, e.clientY);
      if (!pt) return;

      const step = e.altKey ? 1 : snapMm;

      if (session.kind === 'measure') {
        const mag = snapWithMagnet(pt.x, pt.y, step, e.altKey);
        let mx2 = mag.x;
        let my2 = mag.y;
        if (e.shiftKey) {
          if (Math.abs(pt.x - session.x1) >= Math.abs(pt.y - session.y1)) my2 = session.y1;
          else mx2 = session.x1;
        }
        setMagnetPoint(mag.snapped);
        const nextM: MeasureLine = {
          id: 'draft',
          x1: session.x1,
          y1: session.y1,
          x2: mx2,
          y2: my2,
        };
        measureDraftRef.current = nextM;
        setMeasureDraft(nextM);
        return;
      }

      if (session.kind === 'draw-wall') {
        const mag = snapWithMagnet(pt.x, pt.y, step, e.altKey);
        let tx = mag.x;
        let ty = mag.y;
        setMagnetPoint(mag.snapped);
        if (e.shiftKey) {
          const rdx = pt.x - session.x1;
          const rdy = pt.y - session.y1;
          const len = Math.hypot(rdx, rdy);
          if (len > 20) {
            const ang = Math.atan2(rdy, rdx);
            const snapAng = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);
            tx = snapValue(session.x1 + Math.cos(snapAng) * len, step);
            ty = snapValue(session.y1 + Math.sin(snapAng) * len, step);
          }
        }
        const nextDraw: DrawWallDraft = {
          x1: session.x1,
          y1: session.y1,
          x2: tx,
          y2: ty,
          thicknessMm: session.thicknessMm,
        };
        drawWallDraftRef.current = nextDraw;
        setDrawWallDraft(nextDraw);
        return;
      }

      if (session.kind === 'wall-endpoint') {
        const sourceObs = obstacles.find((o) => o.id === session.obsId);
        if (!sourceObs) return;
        const mag = snapWithMagnet(pt.x, pt.y, step, e.altKey);
        let px = mag.x;
        let py = mag.y;
        setMagnetPoint(mag.snapped);
        if (e.shiftKey) {
          const rdx = px - session.fixedX;
          const rdy = py - session.fixedY;
          const len = Math.hypot(rdx, rdy);
          if (len > 20) {
            const ang = Math.atan2(rdy, rdx);
            const snapAng = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);
            px = snapValue(session.fixedX + Math.cos(snapAng) * len, step);
            py = snapValue(session.fixedY + Math.sin(snapAng) * len, step);
          }
        }
        const ax = session.end === 'a' ? px : session.fixedX;
        const ay = session.end === 'a' ? py : session.fixedY;
        const bx = session.end === 'a' ? session.fixedX : px;
        const by = session.end === 'a' ? session.fixedY : py;
        const vdx = bx - ax;
        const vdy = by - ay;
        const nextW = Math.max(150, Math.round(Math.hypot(vdx, vdy)));
        const nextRotDeg = Math.round((Math.atan2(vdy, vdx) * 180) / Math.PI);
        const cx = (ax + bx) / 2;
        const cy = (ay + by) / 2;
        const thick = Math.max(50, Math.min(500, session.thicknessMm));
        const updated: RoomObstacle = {
          ...sourceObs,
          xMm: Math.round(cx - nextW / 2),
          yMm: Math.round(cy - thick / 2),
          widthMm: nextW,
          depthMm: thick,
          wallThicknessMm: thick,
          rotationDeg: nextRotDeg,
        };
        dragDraftRef.current = updated;
        setDragDraft(updated);
        return;
      }

      const dx = pt.x - session.startSvgX;
      const dy = pt.y - session.startSvgY;

      if (session.kind === 'vertex') {
        const vStep = e.altKey ? 5 : Math.max(10, snapMm);
        let nx = snapValue(pt.x, vStep);
        let ny = snapValue(pt.y, vStep);
        if (e.shiftKey && session.baseVertices.length >= 3) {
          const prev = session.baseVertices[(session.vertexIndex - 1 + session.baseVertices.length) % session.baseVertices.length];
          const next = session.baseVertices[(session.vertexIndex + 1) % session.baseVertices.length];
          if (Math.abs(nx - prev.x) < 120) nx = prev.x;
          else if (Math.abs(nx - next.x) < 120) nx = next.x;
          if (Math.abs(ny - prev.y) < 120) ny = prev.y;
          else if (Math.abs(ny - next.y) < 120) ny = next.y;
        }
        const nextVerts = session.baseVertices.map((v, idx) =>
          idx === session.vertexIndex ? { x: Math.round(nx), y: Math.round(ny) } : { ...v }
        );
        const minX = Math.min(...nextVerts.map((v) => v.x));
        const maxX = Math.max(...nextVerts.map((v) => v.x));
        const minY = Math.min(...nextVerts.map((v) => v.y));
        const maxY = Math.max(...nextVerts.map((v) => v.y));
        const draft: WallDragDraft = {
          shape: 'custom',
          lengthMm: Math.max(MIN_ROOM_MM, Math.round(maxX - minX)),
          widthMm: Math.max(MIN_ROOM_MM, Math.round(maxY - minY)),
          cutLengthMm: room.cutLengthMm,
          cutWidthMm: room.cutWidthMm,
          curvedWalls: room.curvedWalls,
          customVertices: nextVerts,
          customWallBulges: session.baseBulges,
          shiftObsX: 0,
          shiftObsY: 0,
        };
        wallDraftRef.current = draft;
        setWallDraft(draft);
        return;
      }

      if (session.kind === 'custom-edge') {
        const vStep = e.altKey ? 10 : Math.max(10, snapMm);
        const sdx = snapValue(dx, vStep);
        const sdy = snapValue(dy, vStep);
        const n = session.baseVertices.length;
        const i1 = session.edgeIndex;
        const i2 = (session.edgeIndex + 1) % n;
        const nextVerts = session.baseVertices.map((v, idx) =>
          idx === i1 || idx === i2 ? { x: Math.round(v.x + sdx), y: Math.round(v.y + sdy) } : { ...v }
        );
        const minX = Math.min(...nextVerts.map((v) => v.x));
        const maxX = Math.max(...nextVerts.map((v) => v.x));
        const minY = Math.min(...nextVerts.map((v) => v.y));
        const maxY = Math.max(...nextVerts.map((v) => v.y));
        const draft: WallDragDraft = {
          shape: 'custom',
          lengthMm: Math.max(MIN_ROOM_MM, Math.round(maxX - minX)),
          widthMm: Math.max(MIN_ROOM_MM, Math.round(maxY - minY)),
          cutLengthMm: room.cutLengthMm,
          cutWidthMm: room.cutWidthMm,
          curvedWalls: room.curvedWalls,
          customVertices: nextVerts,
          customWallBulges: session.baseBulges,
          shiftObsX: 0,
          shiftObsY: 0,
        };
        wallDraftRef.current = draft;
        setWallDraft(draft);
        return;
      }

      if (session.kind === 'opening') {
        const sourceOp = openings.find((o) => o.id === session.openingId);
        if (!sourceOp) return;
        const opStep = e.altKey ? 10 : Math.max(25, snapMm);
        const currentSide = openingDraftRef.current?.side ?? session.origSide;
        const currentEdgeIndex = openingDraftRef.current?.edgeIndex ?? session.origEdgeIndex;
        const proj = projectOpeningOntoWalls(
          geomRef.current,
          pt,
          session.widthMm,
          currentSide,
          currentEdgeIndex
        );

        if (
          proj &&
          (proj.edgeIndex !== session.origEdgeIndex || proj.side !== session.origSide)
        ) {
          const nextW = proj.clampedWidthMm;
          const maxOffset = Math.max(0, proj.wallMaxSpanMm - nextW);
          const nextOffset = Math.max(
            0,
            Math.min(maxOffset, snapValue(proj.centerArcMm - nextW / 2, opStep))
          );
          const nextOp: WallOpening = {
            ...sourceOp,
            side: proj.side,
            edgeIndex: proj.edgeIndex,
            widthMm: Math.round(nextW),
            offsetMm: Math.round(nextOffset),
          };
          openingDraftRef.current = nextOp;
          setOpeningDraft(nextOp);
          return;
        }

        const projDelta = dx * session.tx + dy * session.ty;
        const maxOffset = Math.max(0, session.wallMaxSpanMm - session.widthMm);
        const nextOffset = Math.max(0, Math.min(maxOffset, snapValue(session.origOffsetMm + projDelta, opStep)));
        const nextOp: WallOpening = {
          ...sourceOp,
          side: session.origSide,
          edgeIndex: session.origEdgeIndex,
          widthMm: session.widthMm,
          offsetMm: Math.round(nextOffset),
        };
        openingDraftRef.current = nextOp;
        setOpeningDraft(nextOp);
        return;
      }

      if (session.kind === 'observer') {
        const baseObs = room.observer || {
          enabled: true,
          xMm: Math.round(room.lengthMm / 2),
          yMm: Math.round(room.widthMm / 2),
          angleDeg: 0,
          eyeHeightMm: 1680,
        };
        if (session.mode === 'move') {
          const minX = Math.round(geom.bounds.minX + 180);
          const maxX = Math.round(geom.bounds.maxX - 180);
          const minY = Math.round(geom.bounds.minY + 180);
          const maxY = Math.round(geom.bounds.maxY - 180);
          const nextX = Math.max(minX, Math.min(maxX, snapValue(session.origXMm + dx, step)));
          const nextY = Math.max(minY, Math.min(maxY, snapValue(session.origYMm + dy, step)));
          const nextObs: RoomObserver = {
            ...baseObs,
            enabled: true,
            xMm: Math.round(nextX),
            yMm: Math.round(nextY),
          };
          observerDraftRef.current = nextObs;
          setObserverDraft(nextObs);
        } else {
          const angleRad = Math.atan2(pt.x - session.origXMm, -(pt.y - session.origYMm));
          let deg = (angleRad * 180) / Math.PI;
          const rotSnap = e.altKey ? 1 : 5;
          deg = Math.round(deg / rotSnap) * rotSnap;
          if (deg < -180) deg += 360;
          if (deg > 180) deg -= 360;
          const nextObs: RoomObserver = {
            ...baseObs,
            enabled: true,
            angleDeg: deg,
          };
          observerDraftRef.current = nextObs;
          setObserverDraft(nextObs);
        }
        return;
      }

      if (session.kind === 'curve') {
        const curveStep = e.altKey ? 10 : Math.max(25, snapMm);
        const deltaNormal = dx * session.outNx + dy * session.outNy;
        let nextBulge = snapValue(session.origBulgeMm + deltaNormal, curveStep);
        if (Math.abs(nextBulge) < 40) nextBulge = 0;
        nextBulge = Math.max(-session.maxInwardMm, Math.min(session.maxOutwardMm, nextBulge));

        if (room.shape === 'custom') {
          const baseVerts = getDefaultCustomVerticesForRoom(room);
          const baseBulges = [...getDefaultCustomBulgesForRoom(room)];
          while (baseBulges.length < baseVerts.length) baseBulges.push(0);
          baseBulges[session.edgeIndex] = Math.round(nextBulge);
          const draft: WallDragDraft = {
            shape: 'custom',
            lengthMm: room.lengthMm,
            widthMm: room.widthMm,
            cutLengthMm: room.cutLengthMm,
            cutWidthMm: room.cutWidthMm,
            customVertices: baseVerts,
            customWallBulges: baseBulges,
            shiftObsX: 0,
            shiftObsY: 0,
          };
          wallDraftRef.current = draft;
          setWallDraft(draft);
          return;
        }

        const nextCurvedWalls: CurvedWallsMap = {
          ...(room.curvedWalls || {}),
          [session.side]: Math.round(nextBulge),
        };
        if (nextBulge === 0) delete nextCurvedWalls[session.side];

        const draft: WallDragDraft = {
          lengthMm: room.lengthMm,
          widthMm: room.widthMm,
          cutLengthMm: room.cutLengthMm,
          cutWidthMm: room.cutWidthMm,
          curvedWalls: nextCurvedWalls,
          shiftObsX: 0,
          shiftObsY: 0,
        };
        wallDraftRef.current = draft;
        setWallDraft(draft);
        return;
      }

      if (session.kind === 'wall') {
        const wallStep = e.altKey ? 10 : Math.max(10, snapMm);
        let nextLx = session.origLengthMm;
        let nextLy = session.origWidthMm;
        let nextCutLx = session.origCutLengthMm;
        let nextCutLy = session.origCutWidthMm;
        let shiftObsX = 0;
        let shiftObsY = 0;

        const minLx = room.shape === 'L' ? Math.max(MIN_ROOM_MM, nextCutLx + 600) : MIN_ROOM_MM;
        const minLy = room.shape === 'L' ? Math.max(MIN_ROOM_MM, nextCutLy + 600) : MIN_ROOM_MM;

        if (session.edge === 'east') {
          nextLx = Math.min(MAX_ROOM_MM, Math.max(minLx, snapValue(session.origLengthMm + dx, wallStep)));
        } else if (session.edge === 'south') {
          nextLy = Math.min(MAX_ROOM_MM, Math.max(minLy, snapValue(session.origWidthMm + dy, wallStep)));
        } else if (session.edge === 'west') {
          const proposedShift = snapValue(dx, wallStep);
          const clampedLx = Math.min(MAX_ROOM_MM, Math.max(minLx, session.origLengthMm - proposedShift));
          const actualDelta = session.origLengthMm - clampedLx;
          nextLx = clampedLx;
          shiftObsX = -actualDelta;
        } else if (session.edge === 'north') {
          const proposedShift = snapValue(dy, wallStep);
          const clampedLy = Math.min(MAX_ROOM_MM, Math.max(minLy, session.origWidthMm - proposedShift));
          const actualDelta = session.origWidthMm - clampedLy;
          nextLy = clampedLy;
          shiftObsY = -actualDelta;
        } else if (session.edge === 'cut-v') {
          const corner = room.cutCorner || 'top-right';
          const delta = corner.includes('right') ? -dx : dx;
          nextCutLx = Math.min(nextLx - 600, Math.max(600, snapValue(session.origCutLengthMm + delta, wallStep)));
        } else if (session.edge === 'cut-h') {
          const corner = room.cutCorner || 'top-right';
          const delta = corner.includes('bottom') ? -dy : dy;
          nextCutLy = Math.min(nextLy - 600, Math.max(600, snapValue(session.origCutWidthMm + delta, wallStep)));
        }

        const draft: WallDragDraft = {
          lengthMm: Math.round(nextLx),
          widthMm: Math.round(nextLy),
          cutLengthMm: Math.round(nextCutLx),
          cutWidthMm: Math.round(nextCutLy),
          curvedWalls: room.curvedWalls,
          shiftObsX: Math.round(shiftObsX),
          shiftObsY: Math.round(shiftObsY),
        };
        wallDraftRef.current = draft;
        setWallDraft(draft);
        return;
      }

      // Obstacle move / resize / rotate (respecting full polygon bounds for custom shapes)
      const { origX, origY, origW, origD, origRotDeg, mode, isRoundLock } = session;
      const sourceObs = obstacles.find((o) => o.id === session.obsId);
      if (!sourceObs) return;
      const bMinX = Math.round(Math.min(0, geomRef.current.bounds.minX));
      const bMaxX = Math.round(Math.max(Lx, geomRef.current.bounds.maxX));
      const bMinY = Math.round(Math.min(0, geomRef.current.bounds.minY));
      const bMaxY = Math.round(Math.max(Ly, geomRef.current.bounds.maxY));

      if (mode === 'rotate') {
        const cx = origX + origW / 2;
        const cy = origY + origD / 2;
        const angleRad = Math.atan2(pt.x - cx, -(pt.y - cy));
        let deg = (angleRad * 180) / Math.PI;
        const rotSnap = e.altKey ? 1 : 5;
        deg = Math.round(deg / rotSnap) * rotSnap;
        if (deg < -180) deg += 360;
        if (deg > 180) deg -= 360;
        const updated: RoomObstacle = {
          ...sourceObs,
          rotationDeg: deg,
        };
        dragDraftRef.current = updated;
        setDragDraft(updated);
        return;
      }

      let nextX = origX;
      let nextY = origY;
      let nextW = origW;
      let nextD = origD;

      if (mode === 'move') {
        nextX = Math.max(bMinX, Math.min(bMaxX - origW, snapValue(origX + dx, step)));
        nextY = Math.max(bMinY, Math.min(bMaxY - origD, snapValue(origY + dy, step)));
      } else {
        const origR = origX + origW;
        const origB = origY + origD;

        let newL = origX;
        let newR = origR;
        let newT = origY;
        let newB = origB;

        if (mode.includes('w')) {
          newL = Math.max(bMinX, Math.min(origR - MIN_OBS_MM, snapValue(origX + dx, step)));
        }
        if (mode.includes('e')) {
          newR = Math.min(bMaxX, Math.max(origX + MIN_OBS_MM, snapValue(origR + dx, step)));
        }
        if (mode.includes('n')) {
          newT = Math.max(bMinY, Math.min(origB - MIN_OBS_MM, snapValue(origY + dy, step)));
        }
        if (mode.includes('s')) {
          newB = Math.min(bMaxY, Math.max(origY + MIN_OBS_MM, snapValue(origB + dy, step)));
        }

        if (isRoundLock) {
          const candW = newR - newL;
          const candD = newB - newT;
          let side = mode === 'n' || mode === 's' ? candD : candW;
          if (mode.length === 2) {
            side = Math.max(candW, candD);
          }
          side = Math.max(MIN_OBS_MM, side);

          if (mode.includes('w')) {
            side = Math.min(side, origR - bMinX);
          } else {
            side = Math.min(side, bMaxX - origX);
          }

          if (mode.includes('n')) {
            side = Math.min(side, origB - bMinY);
          } else {
            side = Math.min(side, bMaxY - origY);
          }

          nextX = mode.includes('w') ? origR - side : origX;
          nextY = mode.includes('n') ? origB - side : origY;
          nextW = side;
          nextD = side;
        } else {
          nextX = newL;
          nextY = newT;
          nextW = newR - newL;
          nextD = newB - newT;
        }
      }

      const updated: RoomObstacle = {
        ...sourceObs,
        xMm: Math.round(nextX),
        yMm: Math.round(nextY),
        widthMm: Math.round(nextW),
        depthMm: Math.round(nextD),
        rotationDeg: origRotDeg,
      };
      dragDraftRef.current = updated;
      setDragDraft(updated);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const session = dragRef.current;
      const obsDraft = dragDraftRef.current;
      const wDraft = wallDraftRef.current;
      const dwDraft = drawWallDraftRef.current;
      const mDraft = measureDraftRef.current;
      const ominoDraft = observerDraftRef.current;
      const opDraft = openingDraftRef.current;
      dragRef.current = null;
      dragDraftRef.current = null;
      wallDraftRef.current = null;
      drawWallDraftRef.current = null;
      measureDraftRef.current = null;
      observerDraftRef.current = null;
      openingDraftRef.current = null;
      setDragDraft(null);
      setWallDraft(null);
      setDrawWallDraft(null);
      setMeasureDraft(null);
      setMagnetPoint(null);
      setObserverDraft(null);
      setOpeningDraft(null);

      if (e.type === 'pointercancel') {
        return;
      }

      if (session?.kind === 'measure' && mDraft) {
        const mLen = Math.hypot(mDraft.x2 - mDraft.x1, mDraft.y2 - mDraft.y1);
        if (mLen >= 60) {
          setMeasurements((prev) => [
            ...prev.slice(-7),
            { ...mDraft, id: nextCadId('m') },
          ]);
        }
        return;
      }

      if (session?.kind === 'draw-wall' && dwDraft && onUpdateRoom) {
        const dxW = dwDraft.x2 - dwDraft.x1;
        const dyW = dwDraft.y2 - dwDraft.y1;
        const len = Math.round(Math.hypot(dxW, dyW));
        if (len >= 150) {
          const rotDeg = Math.round((Math.atan2(dyW, dxW) * 180) / Math.PI);
          const cx = (dwDraft.x1 + dwDraft.x2) / 2;
          const cy = (dwDraft.y1 + dwDraft.y2) / 2;
          const thick = dwDraft.thicknessMm || 150;
          const count = obstacles.filter((o) => o.type === 'muro').length + 1;
          const newWall: RoomObstacle = {
            id: nextCadId('obs'),
            type: 'muro',
            shape: 'rect',
            label: `Muro ${count}`,
            xMm: Math.round(cx - len / 2),
            yMm: Math.round(cy - thick / 2),
            widthMm: len,
            depthMm: thick,
            wallThicknessMm: thick,
            rotationDeg: rotDeg,
          };
          onUpdateRoom({ obstacles: [...obstacles, newWall] });
          onSelectObstacle?.(newWall.id);
          onSelectOpening?.(null);
        }
        return;
      }

      if (session?.kind === 'opening' && opDraft && onUpdateOpening) {
        onUpdateOpening(session.openingId, {
          side: opDraft.side,
          edgeIndex: opDraft.edgeIndex,
          offsetMm: opDraft.offsetMm,
          widthMm: opDraft.widthMm,
        });
      } else if (session?.kind === 'observer' && ominoDraft && onUpdateRoom) {
        onUpdateRoom({ observer: ominoDraft });
      } else if (
        (session?.kind === 'obstacle' || session?.kind === 'wall-endpoint') &&
        obsDraft &&
        onUpdateObstacle
      ) {
        onUpdateObstacle(session.obsId, {
          xMm: obsDraft.xMm,
          yMm: obsDraft.yMm,
          widthMm: obsDraft.widthMm,
          depthMm: obsDraft.depthMm,
          wallThicknessMm: obsDraft.wallThicknessMm,
          rotationDeg: obsDraft.rotationDeg,
        });
      } else if (
        (session?.kind === 'vertex' || session?.kind === 'custom-edge') &&
        wDraft &&
        wDraft.customVertices &&
        onUpdateRoom
      ) {
        const minX = Math.min(...wDraft.customVertices.map((v) => v.x));
        const minY = Math.min(...wDraft.customVertices.map((v) => v.y));
        const shiftX = minX < 0 ? Math.round(-minX) : 0;
        const shiftY = minY < 0 ? Math.round(-minY) : 0;
        const shiftedVerts = wDraft.customVertices.map((v) => ({
          x: Math.round(v.x + shiftX),
          y: Math.round(v.y + shiftY),
        }));
        const maxX = Math.max(...shiftedVerts.map((v) => v.x));
        const maxY = Math.max(...shiftedVerts.map((v) => v.y));
        const patch: Partial<RoomConfig> = {
          shape: 'custom',
          lengthMm: Math.max(MIN_ROOM_MM, Math.round(maxX)),
          widthMm: Math.max(MIN_ROOM_MM, Math.round(maxY)),
          customVertices: shiftedVerts,
          customWallBulges: wDraft.customWallBulges,
        };
        if (shiftX !== 0 || shiftY !== 0) {
          patch.obstacles = obstacles.map((o) => ({
            ...o,
            xMm: Math.round(o.xMm + shiftX),
            yMm: Math.round(o.yMm + shiftY),
          }));
          if (room.observer) {
            patch.observer = {
              ...room.observer,
              xMm: Math.round(room.observer.xMm + shiftX),
              yMm: Math.round(room.observer.yMm + shiftY),
            };
          }
        }
        onUpdateRoom(patch);
      } else if ((session?.kind === 'wall' || session?.kind === 'curve') && wDraft && onUpdateRoom) {
        const patch: Partial<RoomConfig> = {
          lengthMm: wDraft.lengthMm,
          widthMm: wDraft.widthMm,
          cutLengthMm: wDraft.cutLengthMm,
          cutWidthMm: wDraft.cutWidthMm,
        };
        if (wDraft.customVertices !== undefined) {
          patch.customVertices = wDraft.customVertices;
        }
        if (wDraft.customWallBulges !== undefined) {
          patch.customWallBulges = wDraft.customWallBulges;
        }
        if (wDraft.curvedWalls !== undefined) {
          patch.curvedWalls = wDraft.curvedWalls;
        }
        if (wDraft.shiftObsX !== 0 || wDraft.shiftObsY !== 0) {
          const nextGeom = buildRoomGeometryFromParams(
            wDraft.shape ?? room.shape,
            wDraft.lengthMm,
            wDraft.widthMm,
            wDraft.cutLengthMm,
            wDraft.cutWidthMm,
            room.cutCorner || 'top-right',
            wDraft.curvedWalls ?? room.curvedWalls,
            16,
            wDraft.customVertices ?? room.customVertices,
            wDraft.customWallBulges ?? room.customWallBulges
          );
          const bMinX = Math.round(Math.min(0, nextGeom.bounds.minX));
          const bMaxX = Math.round(Math.max(wDraft.lengthMm, nextGeom.bounds.maxX));
          const bMinY = Math.round(Math.min(0, nextGeom.bounds.minY));
          const bMaxY = Math.round(Math.max(wDraft.widthMm, nextGeom.bounds.maxY));
          const spanX = Math.max(100, bMaxX - bMinX);
          const spanY = Math.max(100, bMaxY - bMinY);
          patch.obstacles = obstacles.map((o) => ({
            ...o,
            xMm: Math.max(bMinX, Math.min(bMaxX - Math.min(o.widthMm, spanX), o.xMm + wDraft.shiftObsX)),
            yMm: Math.max(bMinY, Math.min(bMaxY - Math.min(o.depthMm, spanY), o.yMm + wDraft.shiftObsY)),
          }));
        }
        onUpdateRoom(patch);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [canEditObstacles, canEditWalls, geom.bounds.maxX, geom.bounds.maxY, geom.bounds.minX, geom.bounds.minY, obstacles, onSelectObstacle, onSelectOpening, openings, onUpdateObstacle, onUpdateOpening, onUpdateRoom, room, snapMm]);

  const startObstacleDrag = (
    e: React.PointerEvent<SVGElement>,
    obs: RoomObstacle,
    mode: 'move' | 'rotate' | ResizeHandle
  ) => {
    if (printMode) return;
    e.stopPropagation();
    e.preventDefault();

    if (activeTool === 'delete-obj' && onDeleteObstacle) {
      onDeleteObstacle(obs.id);
      return;
    }

    onSelectObstacle?.(obs.id);
    onSelectOpening?.(null);
    if (!canEditObstacles) return;

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    const bMinX = Math.round(Math.min(0, geom.bounds.minX));
    const bMaxX = Math.round(Math.max(Lx, geom.bounds.maxX));
    const bMinY = Math.round(Math.min(0, geom.bounds.minY));
    const bMaxY = Math.round(Math.max(Ly, geom.bounds.maxY));

    const clampedX = Math.max(bMinX, Math.min(bMaxX - MIN_OBS_MM, obs.xMm));
    const clampedY = Math.max(bMinY, Math.min(bMaxY - MIN_OBS_MM, obs.yMm));
    const clampedW = Math.min(bMaxX - clampedX, Math.max(MIN_OBS_MM, obs.widthMm));
    const clampedD = Math.min(bMaxY - clampedY, Math.max(MIN_OBS_MM, obs.depthMm));

    dragRef.current = {
      kind: 'obstacle',
      obsId: obs.id,
      mode,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origX: clampedX,
      origY: clampedY,
      origW: clampedW,
      origD: clampedD,
      origRotDeg: obs.rotationDeg || 0,
      isRoundLock: (obs.type === 'colonna' || obs.type === 'scala') && obs.shape === 'round',
    };
  };

  const startOpeningDrag = (
    e: React.PointerEvent<SVGElement>,
    op: WallOpening,
    tx: number,
    ty: number,
    wallMaxSpanMm: number
  ) => {
    if (printMode) return;
    e.stopPropagation();
    e.preventDefault();

    if (activeTool === 'delete-obj' && onDeleteOpening) {
      onDeleteOpening(op.id);
      return;
    }

    onSelectOpening?.(op.id);
    onSelectObstacle?.(null);
    setSelectedVertexIdx(null);
    if (!onUpdateOpening) return;

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      kind: 'opening',
      openingId: op.id,
      origSide: op.side,
      origEdgeIndex: op.edgeIndex,
      tx,
      ty,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origOffsetMm: op.offsetMm,
      widthMm: op.widthMm,
      wallMaxSpanMm,
    };
  };

  const startWallDrag = (e: React.PointerEvent<SVGElement>, edge: PerimeterWallEdge) => {
    if (!canEditWalls) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectObstacle?.(null);
    onSelectOpening?.(null);
    setSelectedVertexIdx(null);

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      kind: 'wall',
      edge,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origLengthMm: room.lengthMm,
      origWidthMm: room.widthMm,
      origCutLengthMm: room.cutLengthMm,
      origCutWidthMm: room.cutWidthMm,
    };
  };

  const handleDeletePolygonVertex = (vertexIdx: number) => {
    if (!canEditWalls || !onUpdateRoom || room.shape !== 'custom') return;
    const verts = ensureClockwiseVertices(getDefaultCustomVerticesForRoom(room));
    if (verts.length <= 3) return;
    const bulges = [...getDefaultCustomBulgesForRoom(room)];
    while (bulges.length < verts.length) bulges.push(0);
    const nextVerts = verts.filter((_, i) => i !== vertexIdx);
    const nextBulges = bulges.filter((_, i) => i !== vertexIdx);
    const minX = Math.min(...nextVerts.map((v) => v.x));
    const maxX = Math.max(...nextVerts.map((v) => v.x));
    const minY = Math.min(...nextVerts.map((v) => v.y));
    const maxY = Math.max(...nextVerts.map((v) => v.y));
    onUpdateRoom({
      shape: 'custom',
      lengthMm: Math.max(MIN_ROOM_MM, Math.round(maxX - minX)),
      widthMm: Math.max(MIN_ROOM_MM, Math.round(maxY - minY)),
      customVertices: nextVerts,
      customWallBulges: nextBulges,
    });
    setSelectedVertexIdx(null);
  };

  const handleSplitCustomEdge = (edgeIndex: number) => {
    if (!canEditWalls || !onUpdateRoom) return;
    const baseVerts =
      room.shape === 'custom'
        ? ensureClockwiseVertices(getDefaultCustomVerticesForRoom(room))
        : getDefaultCustomVerticesForRoom(room);
    const baseBulges = [...getDefaultCustomBulgesForRoom(room)];
    while (baseBulges.length < baseVerts.length) baseBulges.push(0);
    const a = baseVerts[edgeIndex];
    const b = baseVerts[(edgeIndex + 1) % baseVerts.length];
    if (!a || !b) return;
    const mid: Point2D = {
      x: Math.round((a.x + b.x) / 2),
      y: Math.round((a.y + b.y) / 2),
    };
    const nextVerts = [
      ...baseVerts.slice(0, edgeIndex + 1),
      mid,
      ...baseVerts.slice(edgeIndex + 1),
    ];
    const nextBulges = [
      ...baseBulges.slice(0, edgeIndex + 1),
      0,
      ...baseBulges.slice(edgeIndex + 1),
    ];
    nextBulges[edgeIndex] = 0;
    onUpdateRoom({
      shape: 'custom',
      customVertices: nextVerts,
      customWallBulges: nextBulges,
    });
    setSelectedVertexIdx(edgeIndex + 1);
  };

  const startVertexDrag = (
    e: React.PointerEvent<SVGElement>,
    vertexIndex: number,
    baseVertices: Point2D[],
    baseBulges: number[]
  ) => {
    if (!canEditWalls) return;
    e.stopPropagation();
    e.preventDefault();
    if (activeTool === 'delete-obj' && room.shape === 'custom') {
      handleDeletePolygonVertex(vertexIndex);
      return;
    }
    onSelectObstacle?.(null);
    onSelectOpening?.(null);
    setSelectedVertexIdx(vertexIndex);

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      kind: 'vertex',
      vertexIndex,
      startSvgX: pt.x,
      startSvgY: pt.y,
      baseVertices: baseVertices.map((v) => ({ ...v })),
      baseBulges: [...baseBulges],
    };
  };

  const startCustomEdgeDrag = (
    e: React.PointerEvent<SVGElement>,
    edgeIndex: number,
    baseVertices: Point2D[],
    baseBulges: number[]
  ) => {
    if (!canEditWalls) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectObstacle?.(null);
    onSelectOpening?.(null);
    setSelectedVertexIdx(null);

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      kind: 'custom-edge',
      edgeIndex,
      startSvgX: pt.x,
      startSvgY: pt.y,
      baseVertices: baseVertices.map((v) => ({ ...v })),
      baseBulges: [...baseBulges],
    };
  };

  const startWallEndpointDrag = (
    e: React.PointerEvent<SVGElement>,
    obs: RoomObstacle,
    end: 'a' | 'b',
    fixedX: number,
    fixedY: number,
    thicknessMm: number
  ) => {
    if (!canEditObstacles) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectObstacle?.(obs.id);
    onSelectOpening?.(null);
    setSelectedVertexIdx(null);

    dragRef.current = {
      kind: 'wall-endpoint',
      obsId: obs.id,
      end,
      fixedX,
      fixedY,
      thicknessMm,
    };
  };

  const startCurveDrag = (
    e: React.PointerEvent<SVGElement>,
    side: OuterWallSide,
    edgeIndex: number,
    outNx: number,
    outNy: number,
    origBulgeMm: number,
    maxOutwardMm: number,
    maxInwardMm: number
  ) => {
    if (!canEditWalls) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectObstacle?.(null);
    onSelectOpening?.(null);
    setSelectedVertexIdx(null);

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      kind: 'curve',
      side,
      edgeIndex,
      outNx,
      outNy,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origBulgeMm,
      maxOutwardMm,
      maxInwardMm,
    };
  };

  const startObserverDrag = (
    e: React.PointerEvent<SVGElement>,
    mode: 'move' | 'look'
  ) => {
    if (printMode || !activeObserver) return;
    e.stopPropagation();
    e.preventDefault();
    if (activeTool === 'delete-obj' && onUpdateRoom) {
      onUpdateRoom({ observer: { ...activeObserver, enabled: false } });
      return;
    }
    if (!canEditWalls) return;
    onSelectObstacle?.(null);
    onSelectOpening?.(null);

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      kind: 'observer',
      mode,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origXMm: activeObserver.xMm,
      origYMm: activeObserver.yMm,
      origAngleDeg: activeObserver.angleDeg,
    };
  };

  const handleToggleOmino = () => {
    if (!onUpdateRoom) return;
    if (room.observer?.enabled) {
      onUpdateRoom({ observer: { ...room.observer, enabled: false } });
      return;
    }
    const existing = room.observer;
    const defaultX = Math.max(
      Math.round(geom.bounds.minX + 350),
      Math.min(Math.round(geom.bounds.maxX - 350), existing?.xMm ?? Math.round(Lx / 2))
    );
    const defaultY = Math.max(
      Math.round(geom.bounds.minY + 350),
      Math.min(Math.round(geom.bounds.maxY - 350), existing?.yMm ?? Math.round(Ly * 0.65))
    );
    onUpdateRoom({
      observer: {
        enabled: true,
        xMm: defaultX,
        yMm: defaultY,
        angleDeg: existing?.angleDeg ?? 0,
        eyeHeightMm: existing?.eyeHeightMm ?? 1680,
      },
    });
  };

  const handleCellClick = (row: number, col: number, isFull: boolean, hasFixture: boolean) => {
    if (
      printMode ||
      !onToggleFixture ||
      !isFull ||
      activeTool === 'select' ||
      activeTool === 'draw-wall' ||
      activeTool === 'measure'
    )
      return;
    if (activeTool === 'delete-obj') {
      if (hasFixture) onToggleFixture(row, col, 'erase');
      return;
    }
    onToggleFixture(row, col, activeTool);
  };

  const handleCadKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (printMode) return;
    const targetTag = (e.target as HTMLElement | null)?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'SELECT' || targetTag === 'TEXTAREA') return;

    if (e.key === 'Escape' && (activeTool === 'draw-wall' || activeTool === 'measure')) {
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      setActiveTool('select');
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selectedVertexIdx !== null && room.shape === 'custom') {
        e.preventDefault();
        handleDeletePolygonVertex(selectedVertexIdx);
        return;
      }
      if (selectedObstacleId && onDeleteObstacle) {
        e.preventDefault();
        onDeleteObstacle(selectedObstacleId);
        return;
      }
      if (selectedOpeningId && onDeleteOpening) {
        e.preventDefault();
        onDeleteOpening(selectedOpeningId);
        return;
      }
    }

    if (selectedOpeningId && onUpdateOpening) {
      const op = openings.find((o) => o.id === selectedOpeningId);
      if (!op) return;
      const step = e.shiftKey ? 100 : Math.max(25, snapMm);
      let delta = 0;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') delta = -step;
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') delta = step;
      else return;
      e.preventDefault();
      const pl = evaluateWallOpeningPlacement(geom, op);
      const maxOff = pl ? Math.max(0, pl.wallMaxSpanMm - op.widthMm) : Math.max(0, Lx - op.widthMm);
      onUpdateOpening(op.id, {
        offsetMm: Math.max(0, Math.min(maxOff, Math.round(op.offsetMm + delta))),
      });
      return;
    }

    if (!canEditObstacles || !selectedObstacleId || !onUpdateObstacle) return;
    const obs = obstacles.find((o) => o.id === selectedObstacleId);
    if (!obs) return;

    const step = e.shiftKey ? 100 : snapMm > 1 ? snapMm : 10;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    const bMinX = Math.round(Math.min(0, geom.bounds.minX));
    const bMaxX = Math.round(Math.max(Lx, geom.bounds.maxX));
    const bMinY = Math.round(Math.min(0, geom.bounds.minY));
    const bMaxY = Math.round(Math.max(Ly, geom.bounds.maxY));

    e.preventDefault();
    const nextX = Math.max(bMinX, Math.min(bMaxX - obs.widthMm, obs.xMm + dx));
    const nextY = Math.max(bMinY, Math.min(bMaxY - obs.depthMm, obs.yMm + dy));
    onUpdateObstacle(obs.id, { xMm: Math.round(nextX), yMm: Math.round(nextY) });
  };

  const handleExportDxf = () => {
    const safeProject: Project = project || {
      id: 'export',
      code: 'COM',
      name: 'Commessa',
      client: '',
      clientAddress: '',
      clientContact: '',
      location: '',
      designer: '',
      notes: '',
      updatedAt: new Date().toISOString(),
      rooms: [room],
    };
    const dxfContent = generateRoomDxf(safeProject, room, result);
    const blob = new Blob([dxfContent], { type: 'application/dxf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CeilingCalc_${room.code.replace(/[^a-zA-Z0-9_-]/g, '_')}.dxf`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const tools: Array<{ id: ToolMode; label: string; icon: React.ReactNode }> = [
    ...(canEditObstacles || canEditWalls
      ? [
          {
            id: 'select' as ToolMode,
            label: 'Sposta / Ridim.',
            icon: <MousePointer2 className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    ...(canEditObstacles && canEditWalls
      ? [
          {
            id: 'draw-wall' as ToolMode,
            label: 'Disegna Muro',
            icon: <PenTool className="w-3.5 h-3.5" />,
          },
        ]
      : []),
    { id: 'measure', label: 'Righello', icon: <Ruler className="w-3.5 h-3.5" /> },
    { id: 'plafoniera', label: 'Plafoniera LED', icon: <Lightbulb className="w-3.5 h-3.5" /> },
    { id: 'diffusore', label: 'Diffusore HVAC', icon: <Fan className="w-3.5 h-3.5" /> },
    { id: 'botola', label: 'Botola', icon: <SquareDot className="w-3.5 h-3.5" /> },
    { id: 'carico', label: 'Carico 8 kg', icon: <PackagePlus className="w-3.5 h-3.5" /> },
    { id: 'erase', label: 'Pannello Std', icon: <Eraser className="w-3.5 h-3.5" /> },
    ...(onDeleteObstacle || onDeleteOpening || onToggleFixture
      ? [
          {
            id: 'delete-obj' as ToolMode,
            label: 'Elimina Oggetto',
            icon: <Trash2 className="w-3.5 h-3.5" />,
          },
        ]
      : []),
  ];

  const getWallEndpoints = (obs: RoomObstacle, x: number, y: number, w: number, d: number) => {
    const cx = x + w / 2;
    const cy = y + d / 2;
    const rad = ((obs.rotationDeg || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    if (w >= d) {
      const hx = w / 2;
      return {
        ax: cx - hx * cos,
        ay: cy - hx * sin,
        bx: cx + hx * cos,
        by: cy + hx * sin,
        thickness: Math.max(50, Math.min(500, d)),
      };
    }
    const hy = d / 2;
    return {
      ax: cx + hy * sin,
      ay: cy - hy * cos,
      bx: cx - hy * sin,
      by: cy + hy * cos,
      thickness: Math.max(50, Math.min(500, w)),
    };
  };

  const getObstacleBounds = (obs: RoomObstacle) => {
    const bMinX = Math.min(0, geom.bounds.minX);
    const bMaxX = Math.max(Lx, geom.bounds.maxX);
    const bMinY = Math.min(0, geom.bounds.minY);
    const bMaxY = Math.max(Ly, geom.bounds.maxY);
    const rawX = wallDraft ? obs.xMm + wallDraft.shiftObsX : obs.xMm;
    const rawY = wallDraft ? obs.yMm + wallDraft.shiftObsY : obs.yMm;
    const x = Math.max(bMinX, Math.min(bMaxX, rawX));
    const y = Math.max(bMinY, Math.min(bMaxY, rawY));
    const w = Math.min(bMaxX - x, Math.max(MIN_OBS_MM, obs.widthMm));
    const d = Math.min(bMaxY - y, Math.max(MIN_OBS_MM, obs.depthMm));
    return { x, y, w, d };
  };

  const renderObstacle = (rawObs: RoomObstacle) => {
    const obs = dragDraft && dragDraft.id === rawObs.id ? dragDraft : rawObs;
    const { x, y, w, d } = getObstacleBounds(obs);
    if (w < 10 || d < 10) return null;

    const isSelected = !printMode && selectedObstacleId === obs.id;
    const moveProps = canEditObstacles
      ? {
          onPointerDown: (e: React.PointerEvent<SVGElement>) => startObstacleDrag(e, obs, 'move'),
          style: { cursor: 'move' } as React.CSSProperties,
        }
      : {};

    if (obs.type === 'colonna') {
      if (obs.shape === 'round') {
        const r = Math.min(w, d) / 2;
        const cx = x + w / 2;
        const cy = y + d / 2;
        return (
          <g key={obs.id} {...moveProps}>
            <circle cx={cx} cy={cy} r={r} fill="#334155" stroke={isSelected ? '#2563EB' : '#0F172A'} strokeWidth={24} />
            <line x1={cx - r * 0.65} y1={cy - r * 0.65} x2={cx + r * 0.65} y2={cy + r * 0.65} stroke="#94A3B8" strokeWidth={10} />
            <line x1={cx + r * 0.65} y1={cy - r * 0.65} x2={cx - r * 0.65} y2={cy + r * 0.65} stroke="#94A3B8" strokeWidth={10} />
            <text
              x={cx}
              y={cy + r + 150}
              textAnchor="middle"
              fontSize={120}
              fontWeight={600}
              fontFamily="JetBrains Mono, monospace"
              fill="#0F172A"
            >
              {obs.label || 'COL'}
            </text>
          </g>
        );
      }
      return (
        <g key={obs.id} {...moveProps}>
          <rect x={x} y={y} width={w} height={d} fill="#334155" stroke={isSelected ? '#2563EB' : '#0F172A'} strokeWidth={24} />
          <line x1={x} y1={y} x2={x + w} y2={y + d} stroke="#94A3B8" strokeWidth={10} />
          <line x1={x + w} y1={y} x2={x} y2={y + d} stroke="#94A3B8" strokeWidth={10} />
          <text
            x={x + w / 2}
            y={y + d + 145}
            textAnchor="middle"
            fontSize={120}
            fontWeight={600}
            fontFamily="JetBrains Mono, monospace"
            fill="#0F172A"
          >
            {obs.label || 'COL'}
          </text>
        </g>
      );
    }

    if (obs.type === 'scala') {
      if (obs.shape === 'round') {
        const cx = x + w / 2;
        const cy = y + d / 2;
        const r = Math.min(w, d) / 2;
        const poleR = Math.max(45, Math.min(110, r * 0.14));
        const treadCount = 12;
        const spokes: React.ReactNode[] = [];
        for (let i = 0; i < treadCount; i++) {
          const ang = (i * 2 * Math.PI) / treadCount;
          spokes.push(
            <line
              key={i}
              x1={cx + Math.cos(ang) * poleR}
              y1={cy + Math.sin(ang) * poleR}
              x2={cx + Math.cos(ang) * r}
              y2={cy + Math.sin(ang) * r}
              stroke="#64748B"
              strokeWidth={10}
            />
          );
        }
        const arcR = r * 0.62;
        return (
          <g key={obs.id} {...moveProps}>
            <circle cx={cx} cy={cy} r={r} fill="#F1F5F9" stroke={isSelected ? '#2563EB' : '#0F172A'} strokeWidth={24} />
            {spokes}
            <circle
              cx={cx}
              cy={cy}
              r={arcR}
              fill="none"
              stroke="#0F172A"
              strokeWidth={12}
              strokeDasharray="60 35"
            />
            <circle cx={cx} cy={cy} r={poleR} fill="#334155" stroke="#0F172A" strokeWidth={14} />
            <rect x={cx - 320} y={cy + r + 40} width={640} height={175} fill="#FFFFFF" fillOpacity={0.92} rx={12} />
            <text
              x={cx}
              y={cy + r + 165}
              textAnchor="middle"
              fontSize={120}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
              fill="#0F172A"
            >
              {obs.label || 'CHIOCCIOLA'}
            </text>
          </g>
        );
      }

      const horizTreads = d >= w;
      const span = horizTreads ? d : w;
      const stepCount = Math.max(4, Math.min(18, Math.round(span / 280)));
      const lines: React.ReactNode[] = [];
      for (let i = 1; i < stepCount; i++) {
        if (horizTreads) {
          const ty = y + (d * i) / stepCount;
          lines.push(<line key={i} x1={x} y1={ty} x2={x + w} y2={ty} stroke="#64748B" strokeWidth={10} />);
        } else {
          const tx = x + (w * i) / stepCount;
          lines.push(<line key={i} x1={tx} y1={y} x2={tx} y2={y + d} stroke="#64748B" strokeWidth={10} />);
        }
      }
      return (
        <g key={obs.id} {...moveProps}>
          <rect x={x} y={y} width={w} height={d} fill="#F1F5F9" stroke={isSelected ? '#2563EB' : '#0F172A'} strokeWidth={24} />
          {lines}
          {horizTreads ? (
            <line x1={x + w / 2} y1={y + d - 120} x2={x + w / 2} y2={y + 120} stroke="#0F172A" strokeWidth={16} />
          ) : (
            <line x1={x + 120} y1={y + d / 2} x2={x + w - 120} y2={y + d / 2} stroke="#0F172A" strokeWidth={16} />
          )}
          <rect x={x + w / 2 - 280} y={y + d / 2 - 90} width={560} height={180} fill="#FFFFFF" fillOpacity={0.9} rx={12} />
          <text
            x={x + w / 2}
            y={y + d / 2 + 40}
            textAnchor="middle"
            fontSize={125}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
            fill="#0F172A"
          >
            {obs.label || 'SCALA'}
          </text>
        </g>
      );
    }

    if (obs.type === 'muro') {
      const outlinePts = getCurvedWallOutline(obs, Lx, Ly, 32, geom.bounds);
      const ptsAttr = outlinePts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const cx = x + w / 2;
      const cy = obs.shape === 'round' ? y + d * 0.35 : y + d / 2;
      const isCurvedInternal = obs.shape === 'round';
      return (
        <g key={obs.id} {...moveProps}>
          <polygon
            points={ptsAttr}
            fill={isCurvedInternal ? 'url(#cad-hatch-wall-curved)' : 'url(#cad-hatch-wall)'}
            stroke={isSelected ? '#2563EB' : isCurvedInternal ? '#0F172A' : '#1E293B'}
            strokeWidth={isCurvedInternal ? 32 : 24}
            strokeLinejoin="round"
          />
          <rect
            x={cx - 340}
            y={cy - 88}
            width={680}
            height={176}
            fill={isCurvedInternal ? '#F1F5F9' : '#FFFFFF'}
            fillOpacity={0.92}
            stroke={isCurvedInternal ? '#475569' : 'none'}
            strokeWidth={8}
            rx={12}
          />
          <text
            x={cx}
            y={cy + 40}
            textAnchor="middle"
            fontSize={115}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
            fill="#0F172A"
          >
            {obs.label || (isCurvedInternal ? 'MURO CURVO' : 'MURO')}
          </text>
        </g>
      );
    }

    if (obs.type === 'rientranza') {
      return (
        <g key={obs.id} {...moveProps}>
          <rect
            x={x}
            y={y}
            width={w}
            height={d}
            fill="#E2E8F0"
            stroke={isSelected ? '#2563EB' : '#0F172A'}
            strokeWidth={24}
          />
          <text
            x={x + w / 2}
            y={y + d / 2 + 40}
            textAnchor="middle"
            fontSize={115}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
            fill="#0F172A"
          >
            {obs.label || 'RIENTRANZA'}
          </text>
        </g>
      );
    }

    if (obs.type === 'soppalco') {
      const elev = obs.elevationMm ?? 2300;
      return (
        <g key={obs.id} {...moveProps}>
          <rect
            x={x}
            y={y}
            width={w}
            height={d}
            fill="#FEF3C7"
            fillOpacity={0.72}
            stroke={isSelected ? '#2563EB' : '#B45309'}
            strokeWidth={24}
            strokeDasharray="60 30"
          />
          <line x1={x} y1={y} x2={x + w} y2={y + d} stroke="#D97706" strokeWidth={8} strokeOpacity={0.45} />
          <line x1={x + w} y1={y} x2={x} y2={y + d} stroke="#D97706" strokeWidth={8} strokeOpacity={0.45} />
          <text
            x={x + w / 2}
            y={y + d / 2 - 20}
            textAnchor="middle"
            fontSize={130}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
            fill="#92400E"
          >
            {obs.label || 'SOPPALCO'}
          </text>
          <text
            x={x + w / 2}
            y={y + d / 2 + 135}
            textAnchor="middle"
            fontSize={110}
            fontWeight={600}
            fontFamily="JetBrains Mono, monospace"
            fill="#B45309"
          >
            Quota +{(elev / 1000).toFixed(2)} m
          </text>
        </g>
      );
    }

    // abbasso
    const dropH = obs.elevationMm ?? Math.max(1800, result.effectiveCeilingHeightMm - 300);
    if (obs.abbassoMode === 'chiuso') {
      return (
        <g key={obs.id} {...moveProps}>
          <rect
            x={x}
            y={y}
            width={w}
            height={d}
            fill="url(#cad-hatch-drop)"
            stroke={isSelected ? '#2563EB' : '#1D4ED8'}
            strokeWidth={24}
          />
          <text
            x={x + w / 2}
            y={y + d / 2 + 40}
            textAnchor="middle"
            fontSize={120}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
            fill="#1E3A8A"
          >
            {obs.label || 'VELETTA'} · H {(dropH / 1000).toFixed(2)} m
          </text>
        </g>
      );
    }

    const pillW = Math.min(Math.max(320, w - 120), 1780);
    const pillX = x + Math.max(40, (w - pillW) / 2);
    const pillY = y + Math.max(40, Math.min(90, d * 0.14));

    return (
      <g key={obs.id}>
        {(activeTool === 'select' || isSelected) && canEditObstacles && (
          <rect
            x={x}
            y={y}
            width={w}
            height={d}
            fill="#2563EB"
            fillOpacity={isSelected ? 0.12 : 0.06}
            {...moveProps}
          />
        )}
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          fill="none"
          stroke="transparent"
          strokeWidth={180}
          {...moveProps}
        />
        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          fill="none"
          stroke={isSelected ? '#1D4ED8' : '#2563EB'}
          strokeWidth={isSelected ? 36 : 26}
          strokeDasharray="65 30"
          className="pointer-events-none"
        />
        <g {...moveProps}>
          <rect
            x={pillX}
            y={pillY}
            width={pillW}
            height={220}
            fill={isSelected ? '#1D4ED8' : '#EFF6FF'}
            stroke="#1D4ED8"
            strokeWidth={16}
            rx={16}
          />
          <text
            x={pillX + pillW / 2}
            y={pillY + 148}
            textAnchor="middle"
            fontSize={110}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
            fill={isSelected ? '#FFFFFF' : '#1D4ED8'}
          >
            ✥ {obs.label || 'RIBASSO'} · H {(dropH / 1000).toFixed(2)} m
          </text>
        </g>
      </g>
    );
  };

  const selectedRawObs =
    !printMode && selectedObstacleId
      ? obstacles.find((o) => o.id === selectedObstacleId) || null
      : null;
  const activeSelectedObs =
    selectedRawObs && dragDraft && dragDraft.id === selectedRawObs.id
      ? dragDraft
      : selectedRawObs;

  const renderSelectionHandles = (obs: RoomObstacle) => {
    if (!canEditObstacles || !showObstacles) return null;
    const { x, y, w, d } = getObstacleBounds(obs);
    const handleSize = 110;
    const half = handleSize / 2;

    const handles: Array<{
      id: ResizeHandle;
      hx: number;
      hy: number;
      cursor: string;
    }> = [
      { id: 'nw', hx: x, hy: y, cursor: 'nwse-resize' },
      { id: 'n', hx: x + w / 2, hy: y, cursor: 'ns-resize' },
      { id: 'ne', hx: x + w, hy: y, cursor: 'nesw-resize' },
      { id: 'e', hx: x + w, hy: y + d / 2, cursor: 'ew-resize' },
      { id: 'se', hx: x + w, hy: y + d, cursor: 'nwse-resize' },
      { id: 's', hx: x + w / 2, hy: y + d, cursor: 'ns-resize' },
      { id: 'sw', hx: x, hy: y + d, cursor: 'nesw-resize' },
      { id: 'w', hx: x, hy: y + d / 2, cursor: 'ew-resize' },
    ];

    const rotDeg = obs.type === 'muro' ? obs.rotationDeg || 0 : 0;
    const badgeText =
      obs.type === 'muro' && rotDeg !== 0
        ? `X ${Math.round(x)} · Y ${Math.round(y)} · ${Math.round(w)}×${Math.round(d)} mm · ${rotDeg}°`
        : `X ${Math.round(x)} · Y ${Math.round(y)} · ${Math.round(w)}×${Math.round(d)} mm`;
    const badgeW = Math.max(1250, badgeText.length * 64 + 100);
    const badgeX = Math.max(0, Math.min(Lx - badgeW, x + w / 2 - badgeW / 2));
    const badgeY = y > 460 ? y - 410 : y + d + 90;

    const isLinearMuro = obs.type === 'muro' && obs.shape !== 'round';
    const wallEndpoints = isLinearMuro ? getWallEndpoints(obs, x, y, w, d) : null;

    return (
      <g>
        {dragDraft && (
          <g className="pointer-events-none" stroke="#2563EB" strokeWidth={8} strokeDasharray="35 25" strokeOpacity={0.55}>
            <line x1={0} y1={y + d / 2} x2={x} y2={y + d / 2} />
            <line x1={x + w / 2} y1={0} x2={x + w / 2} y2={y} />
          </g>
        )}

        <rect
          x={x}
          y={y}
          width={w}
          height={d}
          fill="none"
          stroke="#2563EB"
          strokeWidth={18}
          strokeDasharray="45 25"
          className="pointer-events-none"
        />

        {/* Endpoint Stretch & Angle Handles for Linear Internal Walls */}
        {wallEndpoints && (
          <g>
            <line
              x1={wallEndpoints.ax}
              y1={wallEndpoints.ay}
              x2={wallEndpoints.bx}
              y2={wallEndpoints.by}
              stroke="#0284C7"
              strokeWidth={14}
              strokeDasharray="36 22"
              className="pointer-events-none"
            />
            <circle
              cx={wallEndpoints.ax}
              cy={wallEndpoints.ay}
              r={72}
              fill="#0EA5E9"
              stroke="#FFFFFF"
              strokeWidth={22}
              style={{ cursor: 'crosshair' }}
              onPointerDown={(e) =>
                startWallEndpointDrag(
                  e,
                  obs,
                  'a',
                  wallEndpoints.bx,
                  wallEndpoints.by,
                  wallEndpoints.thickness
                )
              }
            />
            <circle
              cx={wallEndpoints.bx}
              cy={wallEndpoints.by}
              r={72}
              fill="#0EA5E9"
              stroke="#FFFFFF"
              strokeWidth={22}
              style={{ cursor: 'crosshair' }}
              onPointerDown={(e) =>
                startWallEndpointDrag(
                  e,
                  obs,
                  'b',
                  wallEndpoints.ax,
                  wallEndpoints.ay,
                  wallEndpoints.thickness
                )
              }
            />
          </g>
        )}

        {/* Free Rotation Handle for Internal Walls (linear or curved) */}
        {obs.type === 'muro' && (
          <g>
            <line
              x1={x + w / 2}
              y1={y}
              x2={x + w / 2}
              y2={y - 220}
              stroke="#2563EB"
              strokeWidth={16}
              className="pointer-events-none"
            />
            <circle
              cx={x + w / 2}
              cy={y - 220}
              r={68}
              fill="#FFFFFF"
              stroke="#2563EB"
              strokeWidth={22}
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => startObstacleDrag(e, obs, 'rotate')}
            />
          </g>
        )}

        <g className="pointer-events-none">
          <rect
            x={badgeX}
            y={badgeY}
            width={badgeW}
            height={200}
            rx={16}
            fill="#0F172A"
            fillOpacity={0.92}
          />
          <text
            x={badgeX + badgeW / 2}
            y={badgeY + 138}
            textAnchor="middle"
            fontSize={105}
            fontWeight={600}
            fontFamily="JetBrains Mono, monospace"
            fill="#FFFFFF"
          >
            {badgeText}
          </text>
        </g>

        {w >= 320 && d >= 320 && (
          <g
            style={{ cursor: 'move' }}
            onPointerDown={(e) => startObstacleDrag(e, obs, 'move')}
          >
            <circle
              cx={x + w / 2}
              cy={y + d / 2}
              r={82}
              fill="#FFFFFF"
              fillOpacity={0.94}
              stroke="#2563EB"
              strokeWidth={20}
            />
            <line x1={x + w / 2 - 36} y1={y + d / 2} x2={x + w / 2 + 36} y2={y + d / 2} stroke="#2563EB" strokeWidth={14} />
            <line x1={x + w / 2} y1={y + d / 2 - 36} x2={x + w / 2} y2={y + d / 2 + 36} stroke="#2563EB" strokeWidth={14} />
          </g>
        )}

        {handles.map((h) => (
          <rect
            key={h.id}
            x={h.hx - half}
            y={h.hy - half}
            width={handleSize}
            height={handleSize}
            rx={14}
            fill="#FFFFFF"
            stroke="#2563EB"
            strokeWidth={22}
            style={{ cursor: h.cursor }}
            onPointerDown={(e) => startObstacleDrag(e, obs, h.id)}
          />
        ))}

        {/* Manual 2D Delete Handle */}
        {onDeleteObstacle && (
          <g
            style={{ cursor: 'pointer' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onDeleteObstacle(obs.id);
            }}
          >
            <circle cx={x + w + 150} cy={y - 150} r={96} fill="#DC2626" stroke="#FFFFFF" strokeWidth={24} />
            <line x1={x + w + 114} y1={y - 186} x2={x + w + 186} y2={y - 114} stroke="#FFFFFF" strokeWidth={24} strokeLinecap="round" />
            <line x1={x + w + 186} y1={y - 186} x2={x + w + 114} y2={y - 114} stroke="#FFFFFF" strokeWidth={24} strokeLinecap="round" />
          </g>
        )}
      </g>
    );
  };

  // Interactive Perimeter Wall, Vertex & Curve Handles
  const renderInteractivePerimeterWalls = () => {
    if (!canEditWalls) return null;
    const corner = room.cutCorner || 'top-right';
    const isCustom = activeShape === 'custom';
    const curVertices =
      activeCustomVertices && activeCustomVertices.length >= 3
        ? isCustom
          ? activeCustomVertices
          : ensureClockwiseVertices(activeCustomVertices)
        : getDefaultCustomVerticesForRoom({
            ...room,
            shape: activeShape,
            lengthMm: Lx,
            widthMm: Ly,
            cutLengthMm: activeCutLx,
            cutWidthMm: activeCutLy,
          });
    const curBulges =
      activeCustomBulges && activeCustomBulges.length >= curVertices.length
        ? activeCustomBulges.slice(0, curVertices.length)
        : getDefaultCustomBulgesForRoom({
            ...room,
            shape: activeShape,
            lengthMm: Lx,
            widthMm: Ly,
            cutLengthMm: activeCutLx,
            cutWidthMm: activeCutLy,
            curvedWalls: activeCurvedWalls,
          });

    const wallSpecs: Array<{
      id: PerimeterWallEdge;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      cursor: string;
    }> = [];

    if (!isCustom) {
      if (activeShape === 'rect') {
        wallSpecs.push(
          { id: 'north', x1: 0, y1: 0, x2: Lx, y2: 0, cursor: 'ns-resize' },
          { id: 'east', x1: Lx, y1: 0, x2: Lx, y2: Ly, cursor: 'ew-resize' },
          { id: 'south', x1: Lx, y1: Ly, x2: 0, y2: Ly, cursor: 'ns-resize' },
          { id: 'west', x1: 0, y1: Ly, x2: 0, y2: 0, cursor: 'ew-resize' }
        );
      } else {
        const cx = Math.min(Math.max(300, activeCutLx), Lx - 600);
        const cy = Math.min(Math.max(300, activeCutLy), Ly - 600);
        if (corner === 'top-right') {
          wallSpecs.push(
            { id: 'north', x1: 0, y1: 0, x2: Lx - cx, y2: 0, cursor: 'ns-resize' },
            { id: 'cut-v', x1: Lx - cx, y1: 0, x2: Lx - cx, y2: cy, cursor: 'ew-resize' },
            { id: 'cut-h', x1: Lx - cx, y1: cy, x2: Lx, y2: cy, cursor: 'ns-resize' },
            { id: 'east', x1: Lx, y1: cy, x2: Lx, y2: Ly, cursor: 'ew-resize' },
            { id: 'south', x1: Lx, y1: Ly, x2: 0, y2: Ly, cursor: 'ns-resize' },
            { id: 'west', x1: 0, y1: Ly, x2: 0, y2: 0, cursor: 'ew-resize' }
          );
        } else if (corner === 'top-left') {
          wallSpecs.push(
            { id: 'north', x1: cx, y1: 0, x2: Lx, y2: 0, cursor: 'ns-resize' },
            { id: 'east', x1: Lx, y1: 0, x2: Lx, y2: Ly, cursor: 'ew-resize' },
            { id: 'south', x1: Lx, y1: Ly, x2: 0, y2: Ly, cursor: 'ns-resize' },
            { id: 'west', x1: 0, y1: Ly, x2: 0, y2: cy, cursor: 'ew-resize' },
            { id: 'cut-h', x1: 0, y1: cy, x2: cx, y2: cy, cursor: 'ns-resize' },
            { id: 'cut-v', x1: cx, y1: cy, x2: cx, y2: 0, cursor: 'ew-resize' }
          );
        } else if (corner === 'bottom-right') {
          wallSpecs.push(
            { id: 'north', x1: 0, y1: 0, x2: Lx, y2: 0, cursor: 'ns-resize' },
            { id: 'east', x1: Lx, y1: 0, x2: Lx, y2: Ly - cy, cursor: 'ew-resize' },
            { id: 'cut-h', x1: Lx, y1: Ly - cy, x2: Lx - cx, y2: Ly - cy, cursor: 'ns-resize' },
            { id: 'cut-v', x1: Lx - cx, y1: Ly - cy, x2: Lx - cx, y2: Ly, cursor: 'ew-resize' },
            { id: 'south', x1: Lx - cx, y1: Ly, x2: 0, y2: Ly, cursor: 'ns-resize' },
            { id: 'west', x1: 0, y1: Ly, x2: 0, y2: 0, cursor: 'ew-resize' }
          );
        } else {
          wallSpecs.push(
            { id: 'north', x1: 0, y1: 0, x2: Lx, y2: 0, cursor: 'ns-resize' },
            { id: 'east', x1: Lx, y1: 0, x2: Lx, y2: Ly, cursor: 'ew-resize' },
            { id: 'south', x1: Lx, y1: Ly, x2: cx, y2: Ly, cursor: 'ns-resize' },
            { id: 'cut-v', x1: cx, y1: Ly, x2: cx, y2: Ly - cy, cursor: 'ew-resize' },
            { id: 'cut-h', x1: cx, y1: Ly - cy, x2: 0, y2: Ly - cy, cursor: 'ns-resize' },
            { id: 'west', x1: 0, y1: Ly - cy, x2: 0, y2: 0, cursor: 'ew-resize' }
          );
        }
      }
    }

    return (
      <g>
        {!isCustom &&
          wallSpecs.map((w) => {
            const isHot = hoveredWall === w.id;
            return (
              <g key={w.id}>
                {isHot && (
                  <line
                    x1={w.x1}
                    y1={w.y1}
                    x2={w.x2}
                    y2={w.y2}
                    stroke="#2563EB"
                    strokeWidth={56}
                    strokeLinecap="round"
                    className="pointer-events-none"
                  />
                )}
                <line
                  x1={w.x1}
                  y1={w.y1}
                  x2={w.x2}
                  y2={w.y2}
                  stroke="transparent"
                  strokeWidth={130}
                  style={{ cursor: w.cursor }}
                  onMouseEnter={() => setHoveredWall(w.id)}
                  onMouseLeave={() => setHoveredWall((curr) => (curr === w.id ? null : curr))}
                  onPointerDown={(e) => startWallDrag(e, w.id)}
                />
              </g>
            );
          })}

        {isCustom &&
          geom.wallSpecs.map((spec) => {
            const isHot = hoveredCustomEdgeIdx === spec.edgeIndex;
            return (
              <g key={`custom-edge-${spec.edgeIndex}`}>
                {isHot && (
                  <line
                    x1={spec.a.x}
                    y1={spec.a.y}
                    x2={spec.b.x}
                    y2={spec.b.y}
                    stroke="#2563EB"
                    strokeWidth={56}
                    strokeLinecap="round"
                    className="pointer-events-none"
                  />
                )}
                <line
                  x1={spec.a.x}
                  y1={spec.a.y}
                  x2={spec.b.x}
                  y2={spec.b.y}
                  stroke="transparent"
                  strokeWidth={130}
                  style={{ cursor: 'move' }}
                  onMouseEnter={() => setHoveredCustomEdgeIdx(spec.edgeIndex)}
                  onMouseLeave={() =>
                    setHoveredCustomEdgeIdx((curr) => (curr === spec.edgeIndex ? null : curr))
                  }
                  onPointerDown={(e) =>
                    startCustomEdgeDrag(e, spec.edgeIndex, curVertices, curBulges)
                  }
                />
              </g>
            );
          })}

        {/* Curve Apex Drag Handles & Midpoint Vertex Split (+) Handles */}
        {geom.wallSpecs.map((spec) => {
          const isCurved = Math.abs(spec.bulgeMm) >= 10;
          const curveKey = `${spec.edgeIndex}-${spec.side}`;
          const isHot = hoveredCurveSide === curveKey;
          const midX = (spec.a.x + spec.b.x) / 2;
          const midY = (spec.a.y + spec.b.y) / 2;
          const cursor =
            Math.abs(spec.outNy) >= Math.abs(spec.outNx) ? 'ns-resize' : 'ew-resize';
          const canSplit = isCustom && !isCurved && spec.chordMm >= 650 && !wallDraft;
          const splitX = midX - spec.outNx * 130;
          const splitY = midY - spec.outNy * 130;

          return (
            <g key={`curve-${curveKey}`}>
              {isCurved && (
                <>
                  <line
                    x1={spec.a.x}
                    y1={spec.a.y}
                    x2={spec.b.x}
                    y2={spec.b.y}
                    stroke="#94A3B8"
                    strokeWidth={10}
                    strokeDasharray="45 30"
                    className="pointer-events-none"
                  />
                  <line
                    x1={midX}
                    y1={midY}
                    x2={spec.apex.x}
                    y2={spec.apex.y}
                    stroke="#2563EB"
                    strokeWidth={14}
                    strokeDasharray="35 20"
                    className="pointer-events-none"
                  />
                </>
              )}
              <circle
                cx={spec.apex.x}
                cy={spec.apex.y}
                r={isCurved || isHot ? 64 : 48}
                fill={isCurved ? '#2563EB' : '#FFFFFF'}
                stroke={isCurved ? '#FFFFFF' : '#2563EB'}
                strokeWidth={20}
                style={{ cursor }}
                onMouseEnter={() => setHoveredCurveSide(curveKey)}
                onMouseLeave={() =>
                  setHoveredCurveSide((curr) => (curr === curveKey ? null : curr))
                }
                onPointerDown={(e) =>
                  startCurveDrag(
                    e,
                    spec.side,
                    spec.edgeIndex,
                    spec.outNx,
                    spec.outNy,
                    spec.bulgeMm,
                    spec.maxOutwardMm,
                    spec.maxInwardMm
                  )
                }
              />
              {canSplit && (
                <g
                  style={{ cursor: 'pointer' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleSplitCustomEdge(spec.edgeIndex);
                  }}
                >
                  <title>Aggiungi vertice su questo lato</title>
                  <circle
                    cx={splitX}
                    cy={splitY}
                    r={44}
                    fill="#F8FAFC"
                    stroke="#0284C7"
                    strokeWidth={16}
                  />
                  <line x1={splitX - 20} y1={splitY} x2={splitX + 20} y2={splitY} stroke="#0284C7" strokeWidth={14} strokeLinecap="round" />
                  <line x1={splitX} y1={splitY - 20} x2={splitX} y2={splitY + 20} stroke="#0284C7" strokeWidth={14} strokeLinecap="round" />
                </g>
              )}
            </g>
          );
        })}

        {/* Perimeter Corner Vertex Handles (drag any corner to slant/reshape freely) */}
        {curVertices.map((pt, idx) => {
          const isHot = hoveredVertexIdx === idx;
          const isSel = selectedVertexIdx === idx;
          const showDelete = isCustom && isSel && curVertices.length > 3 && !wallDraft;
          return (
            <g key={`vertex-${idx}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isSel || isHot ? 68 : isCustom ? 56 : 44}
                fill={isSel ? '#0284C7' : isCustom ? '#FFFFFF' : '#F8FAFC'}
                stroke={isSel ? '#FFFFFF' : '#0F172A'}
                strokeWidth={20}
                style={{ cursor: activeTool === 'delete-obj' && isCustom ? 'pointer' : 'grab' }}
                onMouseEnter={() => setHoveredVertexIdx(idx)}
                onMouseLeave={() => setHoveredVertexIdx((curr) => (curr === idx ? null : curr))}
                onPointerDown={(e) => startVertexDrag(e, idx, curVertices, curBulges)}
              />
              {isCustom && (
                <text
                  x={pt.x - 105}
                  y={pt.y - 90}
                  textAnchor="middle"
                  fontSize={100}
                  fontWeight={700}
                  fontFamily="JetBrains Mono, monospace"
                  fill={isSel ? '#0284C7' : '#334155'}
                  className="pointer-events-none"
                >
                  V{idx + 1}
                </text>
              )}
              {showDelete && (
                <g
                  style={{ cursor: 'pointer' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleDeletePolygonVertex(idx);
                  }}
                >
                  <circle cx={pt.x + 125} cy={pt.y - 125} r={74} fill="#DC2626" stroke="#FFFFFF" strokeWidth={18} />
                  <line x1={pt.x + 99} y1={pt.y - 151} x2={pt.x + 151} y2={pt.y - 99} stroke="#FFFFFF" strokeWidth={20} strokeLinecap="round" />
                  <line x1={pt.x + 151} y1={pt.y - 151} x2={pt.x + 99} y2={pt.y - 99} stroke="#FFFFFF" strokeWidth={20} strokeLinecap="round" />
                </g>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  // Architectural Dimension Line Helper (supports straight, vertical, diagonal, and curved walls)
  const renderDimensionSegment = (
    key: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    nx: number,
    ny: number,
    offset: number,
    isSecondary = false,
    customLabel?: string
  ) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 10) return null;
    const lx1 = x1 + nx * offset;
    const ly1 = y1 + ny * offset;
    const lx2 = x2 + nx * offset;
    const ly2 = y2 + ny * offset;
    const mx = (lx1 + lx2) / 2;
    const my = (ly1 + ly2) / 2;
    let angDeg = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    if (angDeg > 90) angDeg -= 180;
    if (angDeg <= -90) angDeg += 180;
    const needsRotate = Math.abs(angDeg) > 1;
    const label = customLabel || `${(len / 1000).toFixed(2)} m (${Math.round(len)})`;
    const boxW = Math.max(760, label.length * 80);

    return (
      <g
        key={key}
        fontFamily="JetBrains Mono, monospace"
        fontSize={isSecondary ? 140 : 155}
        fill={isSecondary ? '#1E40AF' : '#334155'}
        className="pointer-events-none"
      >
        <line
          x1={x1 + nx * 60}
          y1={y1 + ny * 60}
          x2={lx1 + nx * 70}
          y2={ly1 + ny * 70}
          stroke={isSecondary ? '#93C5FD' : '#94A3B8'}
          strokeWidth={10}
        />
        <line
          x1={x2 + nx * 60}
          y1={y2 + ny * 60}
          x2={lx2 + nx * 70}
          y2={ly2 + ny * 70}
          stroke={isSecondary ? '#93C5FD' : '#94A3B8'}
          strokeWidth={10}
        />
        <line
          x1={lx1}
          y1={ly1}
          x2={lx2}
          y2={ly2}
          stroke={isSecondary ? '#3B82F6' : '#64748B'}
          strokeWidth={12}
        />
        <circle cx={lx1} cy={ly1} r={22} fill={isSecondary ? '#3B82F6' : '#64748B'} />
        <circle cx={lx2} cy={ly2} r={22} fill={isSecondary ? '#3B82F6' : '#64748B'} />

        <g transform={needsRotate ? `rotate(${angDeg.toFixed(1)}, ${mx}, ${my})` : undefined}>
          <rect
            x={mx - boxW / 2}
            y={my - 95}
            width={boxW}
            height={190}
            rx={16}
            fill="#FFFFFF"
            fillOpacity={0.95}
          />
          <text x={mx} y={my + 52} textAnchor="middle" fontWeight={600}>
            {label}
          </text>
        </g>
      </g>
    );
  };

  const renderAllSideDimensions = () => {
    if (!showDims) return null;
    const elems: React.ReactNode[] = [];

    // 1. Dimension each outer wall segment (including curved walls & custom polygon edges)
    for (const spec of geom.wallSpecs) {
      const clearance = spec.bulgeMm > 0 ? spec.bulgeMm : 0;
      const offset = clearance + 270;
      const customLabel =
        Math.abs(spec.bulgeMm) >= 10
          ? `Arco ${(spec.arcLengthMm / 1000).toFixed(2)} m · f ${spec.bulgeMm > 0 ? '+' : ''}${Math.round(spec.bulgeMm)} (R ${(spec.radiusMm / 1000).toFixed(2)} m)`
          : undefined;
      elems.push(
        renderDimensionSegment(
          `outer-${spec.edgeIndex}-${spec.side}`,
          spec.a.x,
          spec.a.y,
          spec.b.x,
          spec.b.y,
          spec.outNx,
          spec.outNy,
          offset,
          false,
          customLabel
        )
      );
    }

    // 2. For L-shaped rooms, dimension inner L-step edges AND total outer bounding spans
    if (activeShape === 'L') {
      const corner = room.cutCorner || 'top-right';
      const cx = Math.min(Math.max(300, activeCutLx), Lx - 600);
      const cy = Math.min(Math.max(300, activeCutLy), Ly - 600);

      if (corner === 'top-right') {
        elems.push(renderDimensionSegment('cut-v', Lx - cx, 0, Lx - cx, cy, 1, 0, 210, true));
        elems.push(renderDimensionSegment('cut-h', Lx - cx, cy, Lx, cy, 0, -1, 210, true));
      } else if (corner === 'top-left') {
        elems.push(renderDimensionSegment('cut-h', 0, cy, cx, cy, 0, -1, 210, true));
        elems.push(renderDimensionSegment('cut-v', cx, cy, cx, 0, -1, 0, 210, true));
      } else if (corner === 'bottom-right') {
        elems.push(renderDimensionSegment('cut-h', Lx, Ly - cy, Lx - cx, Ly - cy, 0, 1, 210, true));
        elems.push(renderDimensionSegment('cut-v', Lx - cx, Ly - cy, Lx - cx, Ly, 1, 0, 210, true));
      } else {
        elems.push(renderDimensionSegment('cut-v', cx, Ly, cx, Ly - cy, -1, 0, 210, true));
        elems.push(renderDimensionSegment('cut-h', cx, Ly - cy, 0, Ly - cy, 0, 1, 210, true));
      }

      const topBulge = Math.max(0, activeCurvedWalls?.top || 0);
      const botBulge = Math.max(0, activeCurvedWalls?.bottom || 0);
      const leftBulge = Math.max(0, activeCurvedWalls?.left || 0);
      const rightBulge = Math.max(0, activeCurvedWalls?.right || 0);

      if (corner.startsWith('top')) {
        elems.push(renderDimensionSegment('tot-top', 0, 0, Lx, 0, 0, -1, topBulge + 560, false));
      } else {
        elems.push(renderDimensionSegment('tot-bot', 0, Ly, Lx, Ly, 0, 1, botBulge + 560, false));
      }
      if (corner.endsWith('left')) {
        elems.push(renderDimensionSegment('tot-left', 0, 0, 0, Ly, -1, 0, leftBulge + 560, false));
      } else {
        elems.push(renderDimensionSegment('tot-right', Lx, 0, Lx, Ly, 1, 0, rightBulge + 560, false));
      }
    }

    return <g>{elems}</g>;
  };

  const loadProfileCheck = result.checks.find((c) => c.id === 'load-profile');
  const loadCrossCheck = result.checks.find((c) => c.id === 'load-cross');
  const deflectionCheck = result.checks.find((c) => c.id === 'deflection');
  const hangerLoadCheck = result.checks.find((c) => c.id === 'hanger-load');

  const isMainRunnerOverloaded = Boolean(loadProfileCheck && loadProfileCheck.status !== 'ok');
  const isCrossTeeOverloaded = Boolean(loadCrossCheck && loadCrossCheck.status !== 'ok');
  const isDeflectionOverloaded = Boolean(deflectionCheck && deflectionCheck.status !== 'ok');
  const isHangerOverloaded = Boolean(hangerLoadCheck && hangerLoadCheck.status !== 'ok');
  const hasCriticalCuts = result.criticalCutCount > 0;
  const hasAnyAlert2D =
    isMainRunnerOverloaded ||
    isCrossTeeOverloaded ||
    isDeflectionOverloaded ||
    isHangerOverloaded ||
    hasCriticalCuts;

  return (
    <div
      ref={cadContainerRef}
      tabIndex={printMode ? undefined : 0}
      onKeyDown={handleCadKeyDown}
      className={`flex flex-col outline-none ${
        printMode
          ? ''
          : isCadFullscreen
          ? 'fixed inset-0 z-50 bg-white overflow-hidden'
          : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }`}
    >
      {!printMode && (
        <div className="border-b border-slate-200 bg-slate-50/70 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 mr-1">Strumento:</span>
            {tools.map((t) => {
              const active = activeTool === t.id;
              const isDel = t.id === 'delete-obj';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTool(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? isDel
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-blue-700 text-white border-blue-700'
                      : isDel
                      ? 'bg-white text-red-700 border-red-200 hover:bg-red-50'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(onUndo || onRedo) && (
              <div className="flex items-center gap-1 pr-1 border-r border-slate-200">
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={!canUndo}
                  className={`p-1.5 rounded border transition-colors whitespace-nowrap shrink-0 ${
                    canUndo
                      ? 'border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                      : 'border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed'
                  }`}
                  title="Torna indietro (Ctrl+Z)"
                  aria-label="Torna indietro"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onRedo}
                  disabled={!canRedo}
                  className={`p-1.5 rounded border transition-colors whitespace-nowrap shrink-0 ${
                    canRedo
                      ? 'border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                      : 'border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed'
                  }`}
                  title="Ripristina modifica (Ctrl+Y)"
                  aria-label="Ripristina modifica"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {(canEditObstacles || canEditWalls) && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Passo:</span>
                <select
                  value={snapMm}
                  onChange={(e) => setSnapMm(Number(e.target.value))}
                  aria-label="Passo griglia spostamento vincoli"
                  className="px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                >
                  <option value={1}>Libero (1 mm)</option>
                  <option value={10}>10 mm (1 cm)</option>
                  <option value={50}>50 mm (5 cm)</option>
                  <option value={100}>100 mm</option>
                  <option value={600}>Modulo 600 mm</option>
                </select>
                <button
                  type="button"
                  onClick={() => setMagnetSnap((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                    magnetSnap
                      ? 'bg-cyan-700 text-white border-cyan-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="Aggancio magnetico a vertici muri e spigoli"
                >
                  <Magnet className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Magnetico</span>
                </button>
              </div>
            )}

            {measurements.length > 0 && (
              <button
                type="button"
                onClick={() => setMeasurements([])}
                className="px-2 py-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded hover:bg-amber-100 whitespace-nowrap"
                title="Cancella tutte le misure del righello"
              >
                Pulisci Quote ({measurements.length})
              </button>
            )}

            <button
              type="button"
              onClick={handleExportDxf}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium whitespace-nowrap"
              title="Scarica pianta 2D in formato AutoCAD DXF (layer separati)"
            >
              <Download className="w-3.5 h-3.5 text-blue-700" />
              <span>DXF</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                title="Riduci zoom"
                aria-label="Riduci zoom"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums text-xs text-slate-600 w-12 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                title="Aumenta zoom"
                aria-label="Aumenta zoom"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                title="Adatta alla vista"
                aria-label="Adatta alla vista"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              {onToggleCadExpand && !isCadFullscreen && (
                <button
                  type="button"
                  onClick={onToggleCadExpand}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                    cadExpanded
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                  title={cadExpanded ? 'Ripristina larghezza normale CAD' : 'Espandi spazio CAD'}
                >
                  {cadExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{cadExpanded ? 'Riduci' : 'Espandi'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleCadFullscreen}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                  isCadFullscreen
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
                title={isCadFullscreen ? 'Esci da schermo pieno (Esc)' : 'CAD 2D a schermo pieno'}
              >
                {isCadFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isCadFullscreen ? 'Esci' : 'Schermo Pieno'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {!printMode && (
        <div className="border-b border-slate-200 bg-white px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-slate-400 mr-1" />
            {[
              { key: 'tiles', label: 'Pannelli 60×60', state: showTiles, toggle: () => setShowTiles((v) => !v) },
              { key: 'grid', label: 'Orditura T', state: showGrid, toggle: () => setShowGrid((v) => !v) },
              { key: 'hangers', label: 'Pendini', state: showHangers, toggle: () => setShowHangers((v) => !v) },
              { key: 'obstacles', label: 'Obblighi', state: showObstacles, toggle: () => setShowObstacles((v) => !v) },
              { key: 'braces', label: 'Rinforzi 45°', state: showBraces, toggle: () => setShowBraces((v) => !v) },
              { key: 'dims', label: 'Quote CAD', state: showDims, toggle: () => setShowDims((v) => !v) },
            ].map((layer) => (
              <button
                key={layer.key}
                type="button"
                onClick={layer.toggle}
                className={`px-2 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  layer.state
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {layer.label}
              </button>
            ))}

            {canEditWalls && (
              <>
                <span className="h-4 w-px bg-slate-200 mx-0.5" />
                <button
                  type="button"
                  onClick={handleToggleOmino}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    activeObserver?.enabled
                      ? 'bg-sky-700 text-white border-sky-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                  title="Inserisci e orienta l'omino in pianta per vedere dai suoi occhi in 3D"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Omino POV</span>
                </button>
                {activeObserver?.enabled && onFocusOmino && (
                  <button
                    type="button"
                    onClick={onFocusOmino}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold border border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
                    title="Attiva subito la visuale 3D attraverso gli occhi dell'omino"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Guarda dagli Occhi</span>
                  </button>
                )}
              </>
            )}
          </div>

          <div className="font-mono tabular-nums text-slate-600 text-xs">
            {(() => {
              const activeSelectedOp =
                !printMode && selectedOpeningId
                  ? openings.find((o) => o.id === selectedOpeningId) || null
                  : null;
              if (activeTool === 'measure') {
                if (measureDraft) {
                  const mdx = measureDraft.x2 - measureDraft.x1;
                  const mdy = measureDraft.y2 - measureDraft.y1;
                  const mLen = Math.hypot(mdx, mdy);
                  const mAng = Math.round((Math.atan2(mdy, mdx) * 180) / Math.PI);
                  return (
                    <span className="inline-flex items-center gap-1.5 text-amber-700 font-semibold">
                      <Ruler className="w-3.5 h-3.5" />
                      <span>
                        Misura: {Math.round(mLen)} mm ({(mLen / 1000).toFixed(2)} m) · ΔX{' '}
                        {Math.round(Math.abs(mdx))} · ΔY {Math.round(Math.abs(mdy))} · {mAng}°
                      </span>
                    </span>
                  );
                }
                return (
                  <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                    <Ruler className="w-3.5 h-3.5" />
                    <span>
                      Trascina da punto a punto per quotare liberamente · Shift ortogonale · Esc per selezione
                    </span>
                  </span>
                );
              }
              if (activeTool === 'draw-wall') {
                if (drawWallDraft) {
                  const dwLen = Math.round(
                    Math.hypot(drawWallDraft.x2 - drawWallDraft.x1, drawWallDraft.y2 - drawWallDraft.y1)
                  );
                  const dwAng = Math.round(
                    (Math.atan2(drawWallDraft.y2 - drawWallDraft.y1, drawWallDraft.x2 - drawWallDraft.x1) * 180) /
                      Math.PI
                  );
                  return (
                    <span className="inline-flex items-center gap-1.5 text-blue-700 font-semibold">
                      <PenTool className="w-3.5 h-3.5" />
                      <span>
                        Nuovo Muro Interno: L {dwLen} mm · Spessore {drawWallDraft.thicknessMm} mm · Angolo {dwAng}°
                      </span>
                    </span>
                  );
                }
                return (
                  <span className="inline-flex items-center gap-1.5 text-blue-700 font-medium">
                    <PenTool className="w-3.5 h-3.5" />
                    <span>
                      Trascina in pianta per tracciare un muro interno · Shift angolo 15° · Esc per selezione
                    </span>
                  </span>
                );
              }
              if (activeTool === 'delete-obj') {
                return (
                  <span className="inline-flex items-center gap-1.5 text-red-700 font-semibold">
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      Modalità Elimina: clicca un vincolo, vertice muro, porta/finestra, corpo o omino POV per rimuoverlo
                    </span>
                  </span>
                );
              }
              if (openingDraft || activeSelectedOp) {
                const opShow = openingDraft || activeSelectedOp!;
                const sideName =
                  opShow.side === 'top'
                    ? 'Nord'
                    : opShow.side === 'right'
                    ? 'Est'
                    : opShow.side === 'bottom'
                    ? 'Sud'
                    : 'Ovest';
                const customLabel =
                  room.shape === 'custom' && opShow.edgeIndex !== undefined
                    ? `Lato ${opShow.edgeIndex + 1} (${sideName})`
                    : sideName;
                return (
                  <span className="inline-flex flex-wrap items-center gap-2 text-sky-800 font-medium">
                    <Move className="w-3 h-3" />
                    <span>
                      {opShow.label} ({customLabel}): {opShow.widthMm}×{opShow.heightMm} mm · Dist. {opShow.offsetMm} mm
                    </span>
                    {onUpdateOpening && !openingDraft && (
                      <span className="inline-flex items-center gap-0.5 border border-sky-200 rounded bg-sky-50/70 p-0.5">
                        {(room.shape === 'custom'
                          ? geom.wallSpecs.map((w) => ({
                              side: w.side,
                              edgeIndex: w.edgeIndex,
                              short: `L${w.edgeIndex + 1}`,
                              title: `Sposta su Lato ${w.edgeIndex + 1}`,
                            }))
                          : [
                              { side: 'top' as OuterWallSide, edgeIndex: undefined, short: 'N', title: 'Sposta su parete Nord' },
                              { side: 'right' as OuterWallSide, edgeIndex: undefined, short: 'E', title: 'Sposta su parete Est' },
                              { side: 'bottom' as OuterWallSide, edgeIndex: undefined, short: 'S', title: 'Sposta su parete Sud' },
                              { side: 'left' as OuterWallSide, edgeIndex: undefined, short: 'O', title: 'Sposta su parete Ovest' },
                            ]
                        ).map((wBtn, bIdx) => {
                          const isCurrent =
                            room.shape === 'custom' && opShow.edgeIndex !== undefined
                              ? opShow.edgeIndex === wBtn.edgeIndex
                              : opShow.side === wBtn.side;
                          return (
                            <button
                              key={`${wBtn.side}-${bIdx}`}
                              type="button"
                              title={wBtn.title}
                              onClick={() => {
                                const nextSpec =
                                  wBtn.edgeIndex !== undefined
                                    ? geom.wallSpecs.find((w) => w.edgeIndex === wBtn.edgeIndex)
                                    : geom.wallSpecs.find((w) => w.side === wBtn.side);
                                const nextSpan = nextSpec
                                  ? Math.max(
                                      500,
                                      Math.round(
                                        Math.abs(nextSpec.bulgeMm) >= 10
                                          ? nextSpec.arcLengthMm
                                          : nextSpec.chordMm
                                      )
                                    )
                                  : room.lengthMm;
                                const nextW = Math.max(400, Math.min(opShow.widthMm, nextSpan - 100));
                                const nextOff = Math.min(
                                  opShow.offsetMm,
                                  Math.max(0, nextSpan - nextW)
                                );
                                onUpdateOpening(opShow.id, {
                                  side: wBtn.side,
                                  edgeIndex: wBtn.edgeIndex,
                                  widthMm: nextW,
                                  offsetMm: Math.round(nextOff),
                                });
                              }}
                              className={`px-1.5 py-0.5 text-[10px] font-semibold rounded transition-colors ${
                                isCurrent
                                  ? 'bg-sky-700 text-white'
                                  : 'text-sky-900 hover:bg-sky-100'
                              }`}
                            >
                              {wBtn.short}
                            </button>
                          );
                        })}
                      </span>
                    )}
                    {onDeleteOpening && (
                      <button
                        type="button"
                        onClick={() => onDeleteOpening(opShow.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-red-600 text-white rounded hover:bg-red-700"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Elimina</span>
                      </button>
                    )}
                  </span>
                );
              }
              if (observerDraft) {
                return (
                  <span className="inline-flex items-center gap-1.5 text-sky-800 font-medium">
                    <User className="w-3 h-3" />
                    <span>
                      Omino POV: X {observerDraft.xMm} · Y {observerDraft.yMm} mm · Sguardo{' '}
                      {Math.round(observerDraft.angleDeg)}°
                    </span>
                  </span>
                );
              }
              if (wallDraft) {
                return (
                  <span className="inline-flex items-center gap-1.5 text-blue-700 font-medium">
                    <Move className="w-3 h-3" />
                    <span>
                      Pareti stanza: {wallDraft.lengthMm}×{wallDraft.widthMm} mm
                      {geom.curvedWallSummaries.length > 0 &&
                        ` · Curva ${geom.curvedWallSummaries.map((c) => `${c.bulgeMm > 0 ? '+' : ''}${c.bulgeMm} mm`).join(', ')}`}
                    </span>
                  </span>
                );
              }
              if (hoveredVertexIdx !== null || selectedVertexIdx !== null) {
                const vIdx = hoveredVertexIdx ?? selectedVertexIdx!;
                const vList =
                  activeCustomVertices && activeCustomVertices.length >= 3
                    ? activeShape === 'custom'
                      ? activeCustomVertices
                      : ensureClockwiseVertices(activeCustomVertices)
                    : getDefaultCustomVerticesForRoom({
                        ...room,
                        shape: activeShape,
                        lengthMm: Lx,
                        widthMm: Ly,
                        cutLengthMm: activeCutLx,
                        cutWidthMm: activeCutLy,
                      });
                const vPt = vList[vIdx];
                return (
                  <span className="inline-flex items-center gap-2 text-sky-800 font-medium">
                    <span>
                      Vertice V{vIdx + 1}
                      {vPt ? ` (${Math.round(vPt.x)}, ${Math.round(vPt.y)} mm)` : ''} · Trascina per inclinare o sagomare liberamente
                    </span>
                    {room.shape === 'custom' && selectedVertexIdx !== null && vList.length > 3 && (
                      <button
                        type="button"
                        onClick={() => handleDeletePolygonVertex(selectedVertexIdx)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-red-600 text-white rounded hover:bg-red-700"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Rimuovi Vertice</span>
                      </button>
                    )}
                  </span>
                );
              }
              if (hoveredCustomEdgeIdx !== null) {
                return (
                  <span className="text-blue-700 font-medium">
                    Trascina parete per spostarla o clicca + al centro per aggiungere un vertice
                  </span>
                );
              }
              if (hoveredCurveSide) {
                return (
                  <span className="text-blue-700 font-medium">
                    Trascina nodo centrale per curvare la parete esterna
                  </span>
                );
              }
              if (hoveredWall) {
                return (
                  <span className="text-blue-700 font-medium">
                    Trascina parete per spostarla o gli angoli per sagomare liberamente
                  </span>
                );
              }
              if (activeSelectedObs) {
                return (
                  <span className="inline-flex items-center gap-2 text-blue-700 font-medium">
                    <Move className="w-3 h-3" />
                    <span>
                      {activeSelectedObs.label}: X {activeSelectedObs.xMm} · Y {activeSelectedObs.yMm} ·{' '}
                      {activeSelectedObs.widthMm}×{activeSelectedObs.depthMm} mm
                      {activeSelectedObs.type === 'muro' && activeSelectedObs.rotationDeg
                        ? ` · ${activeSelectedObs.rotationDeg}°`
                        : ''}
                    </span>
                    {onDeleteObstacle && (
                      <button
                        type="button"
                        onClick={() => onDeleteObstacle(activeSelectedObs.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold bg-red-600 text-white rounded hover:bg-red-700"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Elimina</span>
                      </button>
                    )}
                  </span>
                );
              }
              if (hoveredCell) {
                return (
                  <span>
                    Modulo [{hoveredCell.row + 1},{hoveredCell.col + 1}] · H{' '}
                    {(hoveredCell.ceilingHeightMm / 1000).toFixed(2)} m ·{' '}
                    {hoveredCell.status === 'full'
                      ? '600×600 mm intero'
                      : `Taglio min ${Math.round(hoveredCell.minCutDimMm)} mm`}
                    {hoveredCell.fixture ? ` · ${FIXTURE_CATALOG[hoveredCell.fixture].label}` : ''}
                  </span>
                );
              }
              if (hasAnyAlert2D) {
                const activeTags: Array<{ label: string; dot: string; text: string }> = [];
                if (isMainRunnerOverloaded && loadProfileCheck) {
                  activeTags.push({
                    label: `Portanti in rosso (${loadProfileCheck.demandValue.toFixed(1)}/${loadProfileCheck.capacityValue.toFixed(1)} kg/m²)`,
                    dot: 'bg-red-600',
                    text: 'text-red-700',
                  });
                }
                if (isCrossTeeOverloaded && loadCrossCheck) {
                  activeTags.push({
                    label: `Traversini 1200 in arancione (${loadCrossCheck.demandValue.toFixed(1)}/${loadCrossCheck.capacityValue.toFixed(1)} kg)`,
                    dot: 'bg-orange-600',
                    text: 'text-orange-700',
                  });
                }
                if (isDeflectionOverloaded && deflectionCheck) {
                  activeTags.push({
                    label: `Freccia tra pendini in viola (${deflectionCheck.demandValue.toFixed(2)}/${deflectionCheck.capacityValue.toFixed(2)} mm)`,
                    dot: 'bg-violet-600',
                    text: 'text-violet-700',
                  });
                }
                if (isHangerOverloaded && hangerLoadCheck) {
                  activeTags.push({
                    label: `Pendini/Tasselli in fucsia (${hangerLoadCheck.demandValue.toFixed(1)}/${hangerLoadCheck.capacityValue.toFixed(1)} kg)`,
                    dot: 'bg-fuchsia-600',
                    text: 'text-fuchsia-700',
                  });
                }
                if (hasCriticalCuts) {
                  activeTags.push({
                    label: `Tagli <150 mm in ambra (${result.criticalCutCount} pz)`,
                    dot: 'bg-amber-600',
                    text: 'text-amber-800',
                  });
                }
                return (
                  <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
                    {activeTags.map((t, i) => (
                      <span key={i} className={`inline-flex items-center gap-1 ${t.text}`}>
                        <span className={`w-2.5 h-2.5 rounded-full ${t.dot} inline-block shrink-0`} aria-hidden="true" />
                        <span>{t.label}</span>
                      </span>
                    ))}
                  </span>
                );
              }
              return (
                <span>
                  Trascina vertici/muri per sagomare · Disegna Muro per tramezzi · Canc per eliminare · Sfrido:{' '}
                  <strong className={result.criticalCutCount > 0 ? 'text-amber-700' : 'text-slate-900'}>
                    {result.criticalCutCount} pz
                  </strong>
                </span>
              );
            })()}
          </div>
        </div>
      )}

      {/* CAD Viewport */}
      <div
        className={`relative overflow-auto ${
          printMode
            ? 'bg-white border border-slate-300'
            : isCadFullscreen
            ? 'cad-grid-bg flex-1 min-h-0'
            : cadExpanded
            ? 'cad-grid-bg h-[80vh] min-h-[640px]'
            : 'cad-grid-bg h-[64vh] min-h-[560px] xl:h-[70vh]'
        } flex items-center justify-center p-1`}
      >
        <svg
          ref={svgRef}
          viewBox={`${vbMinX} ${vbMinY} ${vbWidth} ${vbHeight}`}
          onPointerDown={(e) => {
            if (printMode) return;
            if (activeTool === 'measure') {
              const pt = getSvgCoords(e.clientX, e.clientY);
              if (!pt) return;
              const step = e.altKey ? 1 : snapMm;
              const mag = snapWithMagnet(pt.x, pt.y, step, e.altKey);
              setMagnetPoint(mag.snapped);
              dragRef.current = { kind: 'measure', x1: mag.x, y1: mag.y };
              const draft: MeasureLine = { id: 'draft', x1: mag.x, y1: mag.y, x2: mag.x, y2: mag.y };
              measureDraftRef.current = draft;
              setMeasureDraft(draft);
              return;
            }
            if (activeTool === 'draw-wall' && canEditWalls) {
              const pt = getSvgCoords(e.clientX, e.clientY);
              if (!pt) return;
              const step = e.altKey ? 1 : snapMm;
              const mag = snapWithMagnet(pt.x, pt.y, step, e.altKey);
              const sx = mag.x;
              const sy = mag.y;
              setMagnetPoint(mag.snapped);
              onSelectObstacle?.(null);
              onSelectOpening?.(null);
              setSelectedVertexIdx(null);
              dragRef.current = { kind: 'draw-wall', x1: sx, y1: sy, thicknessMm: 150 };
              const draft = { x1: sx, y1: sy, x2: sx, y2: sy, thicknessMm: 150 };
              drawWallDraftRef.current = draft;
              setDrawWallDraft(draft);
              return;
            }
            onSelectObstacle?.(null);
            onSelectOpening?.(null);
            setSelectedVertexIdx(null);
          }}
          style={
            printMode
              ? { width: '100%', maxHeight: '340px' }
              : {
                  width: `${Math.round(zoom * 100)}%`,
                  height: `${Math.round(zoom * 100)}%`,
                  minWidth: '100%',
                  minHeight: '100%',
                  cursor:
                    activeTool === 'draw-wall' || activeTool === 'measure'
                      ? 'crosshair'
                      : undefined,
                  touchAction:
                    dragDraft ||
                    wallDraft ||
                    drawWallDraft ||
                    measureDraft ||
                    observerDraft ||
                    openingDraft
                      ? 'none'
                      : 'auto',
                }
          }
          className="select-none"
        >
          <defs>
            <pattern id="cad-hatch-wall" width="120" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="120" height="120" fill="#CBD5E1" />
              <line x1="0" y1="0" x2="0" y2="120" stroke="#475569" strokeWidth="18" />
            </pattern>
            <pattern id="cad-hatch-wall-curved" width="110" height="110" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="110" height="110" fill="#94A3B8" />
              <line x1="0" y1="0" x2="0" y2="110" stroke="#334155" strokeWidth="22" />
            </pattern>
            <pattern id="cad-hatch-drop" width="140" height="140" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <rect width="140" height="140" fill="#DBEAFE" />
              <line x1="0" y1="0" x2="0" y2="140" stroke="#60A5FA" strokeWidth="16" />
            </pattern>
            <clipPath id={roomClipId}>
              <polygon points={polygonPoints} />
            </clipPath>
          </defs>

          {/* Room Floor / Ceiling Footprint */}
          <polygon points={polygonPoints} fill="#FFFFFF" stroke="#0F172A" strokeWidth={28} strokeLinejoin="round" />

          {/* Tiles Layer clipped cleanly to exact room polygon (including curved external walls) */}
          <g clipPath={`url(#${roomClipId})`}>
          {(showTiles || hasCriticalCuts) &&
            !wallDraft &&
            result.cells.map((cell) => {
              const isFull = cell.status === 'full';
              const isCriticalCut = !isFull && cell.minCutDimMm < 150;
              if (!showTiles && !isCriticalCut) return null;
              const isHovered = hoveredCellId === cell.id;
              const fixture = cell.fixture ? FIXTURE_CATALOG[cell.fixture] : null;
              const isFixtureLoadingCross = Boolean(
                isCrossTeeOverloaded && fixture && !cell.independentSuspension
              );

              let fill = cell.isDroppedZone ? '#F0F9FF' : '#F8FAFC';
              if (!isFull) {
                fill = isCriticalCut ? '#FDE68A' : cell.isDroppedZone ? '#E0F2FE' : '#EFF6FF';
              }
              if (fixture) {
                fill = isFixtureLoadingCross ? '#FFEDD5' : `${fixture.color}18`;
              }
              if (isHovered && isFull && !printMode && activeTool !== 'select') {
                fill = activeTool === 'delete-obj' && fixture ? '#FEE2E2' : '#DBEAFE';
              }

              return (
                <g
                  key={cell.id}
                  onMouseEnter={() => !printMode && setHoveredCellId(cell.id)}
                  onMouseLeave={() => !printMode && setHoveredCellId(null)}
                  onClick={() => handleCellClick(cell.row, cell.col, isFull, Boolean(fixture))}
                  className={
                    isFull && !printMode && activeTool !== 'select' && (activeTool !== 'delete-obj' || Boolean(fixture))
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  }
                >
                  {cell.clipRects.map((cr, idx) => (
                    <g key={idx}>
                      <rect
                        x={cr.x}
                        y={cr.y}
                        width={cr.w}
                        height={cr.h}
                        fill={fill}
                        stroke={isCriticalCut ? '#D97706' : '#CBD5E1'}
                        strokeWidth={isCriticalCut ? 18 : 6}
                      />
                      {isCriticalCut && idx === 0 && cr.w >= 90 && cr.h >= 90 && (
                        <text
                          x={cr.x + cr.w / 2}
                          y={cr.y + cr.h / 2 + 24}
                          textAnchor="middle"
                          fontSize={Math.min(72, Math.max(42, Math.min(cr.w, cr.h) * 0.45))}
                          fontWeight={700}
                          fontFamily="JetBrains Mono, monospace"
                          fill="#92400E"
                          className="pointer-events-none"
                        >
                          {Math.round(cell.minCutDimMm)}
                        </text>
                      )}
                    </g>
                  ))}

                  {fixture && (
                    <g>
                      {isFixtureLoadingCross && (
                        <rect
                          x={cell.xMm + 32}
                          y={cell.yMm + 32}
                          width={536}
                          height={536}
                          fill="none"
                          stroke="#EA580C"
                          strokeWidth={24}
                          strokeDasharray="44 24"
                          rx={18}
                        />
                      )}
                      <rect
                        x={cell.xMm + 65}
                        y={cell.yMm + 65}
                        width={470}
                        height={470}
                        fill="#FFFFFF"
                        stroke={isFixtureLoadingCross ? '#EA580C' : fixture.color}
                        strokeWidth={isFixtureLoadingCross ? 24 : 18}
                        rx={12}
                      />
                      <line
                        x1={cell.xMm + 65}
                        y1={cell.yMm + 65}
                        x2={cell.xMm + 535}
                        y2={cell.yMm + 535}
                        stroke={fixture.color}
                        strokeWidth={8}
                        strokeOpacity={0.35}
                      />
                      <line
                        x1={cell.xMm + 535}
                        y1={cell.yMm + 65}
                        x2={cell.xMm + 65}
                        y2={cell.yMm + 535}
                        stroke={fixture.color}
                        strokeWidth={8}
                        strokeOpacity={0.35}
                      />
                      <text
                        x={cell.xMm + 300}
                        y={cell.yMm + 335}
                        textAnchor="middle"
                        fontSize={125}
                        fontWeight={700}
                        fontFamily="JetBrains Mono, monospace"
                        fill={fixture.color}
                      >
                        {fixture.shortLabel}
                      </text>
                      {cell.independentSuspension && (
                        <g>
                          <rect
                            x={cell.xMm + 345}
                            y={cell.yMm + 78}
                            width={175}
                            height={84}
                            rx={10}
                            fill="#DC2626"
                          />
                          <text
                            x={cell.xMm + 432}
                            y={cell.yMm + 138}
                            textAnchor="middle"
                            fontSize={58}
                            fontWeight={700}
                            fontFamily="JetBrains Mono, monospace"
                            fill="#FFFFFF"
                          >
                            IND
                          </text>
                        </g>
                      )}
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* Framing Grid Layer */}
          {(showGrid || isMainRunnerOverloaded || isCrossTeeOverloaded || isDeflectionOverloaded) &&
            !wallDraft && (
              <g className="pointer-events-none">
                {showGrid &&
                  result.crossTees600.map((s, idx) => (
                    <line
                      key={`c6-${idx}`}
                      x1={s.x1}
                      y1={s.y1}
                      x2={s.x2}
                      y2={s.y2}
                      stroke="#94A3B8"
                      strokeWidth={10}
                    />
                  ))}
                {(showGrid || isCrossTeeOverloaded) &&
                  (() => {
                    const longCrossIdx = result.crossTees1200
                      .map((s, idx) => ({ s, idx }))
                      .filter(({ s }) => s.lengthMm >= 900);
                    const badgeStep = Math.max(1, Math.ceil(longCrossIdx.length / 3));
                    const badgeSet = new Set(
                      longCrossIdx
                        .filter((_, i) => i % badgeStep === 0)
                        .slice(0, 3)
                        .map((x) => x.idx)
                    );
                    return result.crossTees1200.map((s, idx) => {
                      const mx = (s.x1 + s.x2) / 2;
                      const my = (s.y1 + s.y2) / 2;
                      const isVertical = Math.abs(s.x1 - s.x2) < 1;
                      const showCrossCallout = isCrossTeeOverloaded && badgeSet.has(idx);
                      return (
                        <g key={`c12-${idx}`}>
                          {isCrossTeeOverloaded && (
                            <line
                              x1={s.x1}
                              y1={s.y1}
                              x2={s.x2}
                              y2={s.y2}
                              stroke="#F97316"
                              strokeOpacity={0.28}
                              strokeWidth={58}
                              strokeLinecap="round"
                            />
                          )}
                          <line
                            x1={s.x1}
                            y1={s.y1}
                            x2={s.x2}
                            y2={s.y2}
                            stroke={isCrossTeeOverloaded ? '#EA580C' : '#475569'}
                            strokeWidth={isCrossTeeOverloaded ? 24 : 15}
                            strokeLinecap={isCrossTeeOverloaded ? 'round' : 'butt'}
                          />
                          {showCrossCallout && (
                            <g transform={isVertical ? `rotate(-90 ${mx} ${my})` : undefined}>
                              <rect
                                x={mx - 170}
                                y={my - 36}
                                width={340}
                                height={72}
                                rx={14}
                                fill="#EA580C"
                                stroke="#FFFFFF"
                                strokeWidth={8}
                              />
                              <text
                                x={mx}
                                y={my + 16}
                                textAnchor="middle"
                                fontSize={46}
                                fontWeight={700}
                                fontFamily="JetBrains Mono, monospace"
                                fill="#FFFFFF"
                              >
                                TRAV. !
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    });
                  })()}
                {(showGrid || isMainRunnerOverloaded || isDeflectionOverloaded) &&
                  result.mainRunners.map((s, idx) => {
                    const mx = (s.x1 + s.x2) / 2;
                    const my = (s.y1 + s.y2) / 2;
                    const isVertical = Math.abs(s.x1 - s.x2) < 1;
                    const showPortanteCallout = isMainRunnerOverloaded && s.lengthMm >= 1000;
                    const showDeflectCallout =
                      isDeflectionOverloaded && s.lengthMm >= 1200 && idx % 2 === 0;
                    const deflShift = isMainRunnerOverloaded ? 480 : 0;
                    const dmx = isVertical ? mx : Math.min(s.x2 - 220, mx + deflShift);
                    const dmy = isVertical ? Math.min(s.y2 - 220, my + deflShift) : my;

                    return (
                      <g key={`mr-${idx}`}>
                        {isMainRunnerOverloaded && (
                          <line
                            x1={s.x1}
                            y1={s.y1}
                            x2={s.x2}
                            y2={s.y2}
                            stroke="#EF4444"
                            strokeOpacity={0.28}
                            strokeWidth={84}
                            strokeLinecap="round"
                          />
                        )}
                        {isDeflectionOverloaded && !isMainRunnerOverloaded && (
                          <line
                            x1={s.x1}
                            y1={s.y1}
                            x2={s.x2}
                            y2={s.y2}
                            stroke="#8B5CF6"
                            strokeOpacity={0.28}
                            strokeWidth={76}
                            strokeLinecap="round"
                          />
                        )}
                        <line
                          x1={s.x1}
                          y1={s.y1}
                          x2={s.x2}
                          y2={s.y2}
                          stroke={
                            isMainRunnerOverloaded
                              ? '#DC2626'
                              : isDeflectionOverloaded
                              ? '#7C3AED'
                              : '#1D4ED8'
                          }
                          strokeWidth={
                            isMainRunnerOverloaded ? 36 : isDeflectionOverloaded ? 32 : 26
                          }
                          strokeLinecap={
                            isMainRunnerOverloaded || isDeflectionOverloaded ? 'round' : 'butt'
                          }
                        />
                        {isDeflectionOverloaded && isMainRunnerOverloaded && (
                          <line
                            x1={s.x1}
                            y1={s.y1}
                            x2={s.x2}
                            y2={s.y2}
                            stroke="#7C3AED"
                            strokeWidth={22}
                            strokeDasharray="115 70"
                            strokeLinecap="round"
                          />
                        )}
                        {showPortanteCallout && (
                          <g transform={isVertical ? `rotate(-90 ${mx} ${my})` : undefined}>
                            <rect
                              x={mx - 205}
                              y={my - 43}
                              width={410}
                              height={86}
                              rx={18}
                              fill="#DC2626"
                              stroke="#FFFFFF"
                              strokeWidth={10}
                            />
                            <text
                              x={mx}
                              y={my + 19}
                              textAnchor="middle"
                              fontSize={54}
                              fontWeight={700}
                              fontFamily="JetBrains Mono, monospace"
                              fill="#FFFFFF"
                            >
                              PORTANTE !
                            </text>
                          </g>
                        )}
                        {showDeflectCallout && (
                          <g transform={isVertical ? `rotate(-90 ${dmx} ${dmy})` : undefined}>
                            <rect
                              x={dmx - 190}
                              y={dmy - 38}
                              width={380}
                              height={76}
                              rx={16}
                              fill="#7C3AED"
                              stroke="#FFFFFF"
                              strokeWidth={9}
                            />
                            <text
                              x={dmx}
                              y={dmy + 17}
                              textAnchor="middle"
                              fontSize={50}
                              fontWeight={700}
                              fontFamily="JetBrains Mono, monospace"
                              fill="#FFFFFF"
                            >
                              FRECCIA !
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
              </g>
            )}

          {/* Obstacles & Drops Layer */}
          {showObstacles && obstacles.map((obs) => renderObstacle(obs))}

          {/* Perimeter Wall Outline Crisp */}
          <polygon
            points={polygonPoints}
            fill="none"
            stroke="#0F172A"
            strokeWidth={34}
            className="pointer-events-none"
          />

          {/* Darker Architectural Emphasis Band on Curved External Walls */}
          {geom.wallSpecs
            .filter((spec) => Math.abs(spec.bulgeMm) >= 10)
            .map((spec) => {
              const arc = sampleCircularWallArc(
                spec.a,
                spec.b,
                spec.outNx,
                spec.outNy,
                spec.bulgeMm,
                spec.maxOutwardMm,
                spec.maxInwardMm,
                28
              );
              const arcPts = [spec.a, ...arc.interiorPoints, spec.b]
                .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                .join(' ');
              return (
                <g key={`curved-ext-${spec.edgeIndex}-${spec.side}`} className="pointer-events-none">
                  <polyline
                    points={arcPts}
                    fill="none"
                    stroke="#334155"
                    strokeOpacity={0.34}
                    strokeWidth={92}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <polyline
                    points={arcPts}
                    fill="none"
                    stroke="#0F172A"
                    strokeWidth={48}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              );
            })}

          {/* Interactive Draggable Perimeter Walls */}
          {renderInteractivePerimeterWalls()}

          {/* Perimeter Doors & Windows (Porte e Finestre) */}
          {openings.map((rawOp) => {
            const op = openingDraft && openingDraft.id === rawOp.id ? openingDraft : rawOp;
            const pl = evaluateWallOpeningPlacement(geom, op);
            if (!pl) return null;
            const isSelOp = !printMode && selectedOpeningId === op.id;
            const deg = (pl.angleRad * 180) / Math.PI;
            const span = pl.spanDistMm;
            const swingDir = op.swingInward === false ? 1 : -1; // -1 = into room (-outNormal)

            return (
              <g
                key={op.id}
                transform={`translate(${pl.start.x.toFixed(1)}, ${pl.start.y.toFixed(1)}) rotate(${deg.toFixed(2)})`}
                style={{
                  cursor: printMode
                    ? 'default'
                    : activeTool === 'erase' || activeTool === 'delete-obj'
                    ? 'pointer'
                    : 'move',
                }}
                onPointerDown={(e) => startOpeningDrag(e, op, pl.tx, pl.ty, pl.wallMaxSpanMm)}
              >
                {/* Invisible generous hit area */}
                <rect x={-40} y={-120} width={span + 80} height={240} fill="transparent" />

                {op.type === 'finestra' ? (
                  <g>
                    <rect
                      x={0}
                      y={-54}
                      width={span}
                      height={108}
                      fill="#E0F2FE"
                      stroke={isSelOp ? '#2563EB' : '#0284C7'}
                      strokeWidth={isSelOp ? 24 : 18}
                    />
                    <line x1={0} y1={-16} x2={span} y2={-16} stroke="#0369A1" strokeWidth={12} />
                    <line x1={0} y1={16} x2={span} y2={16} stroke="#0369A1" strokeWidth={12} />
                    <line x1={0} y1={-54} x2={0} y2={54} stroke="#0F172A" strokeWidth={24} />
                    <line x1={span} y1={-54} x2={span} y2={54} stroke="#0F172A" strokeWidth={24} />
                  </g>
                ) : op.type === 'saracinesca' ? (
                  (() => {
                    const guideDepth = Math.min(1800, Math.max(850, op.heightMm * 0.6)) * swingDir;
                    const boxY = swingDir < 0 ? -160 : 40;
                    const labelFlip = Math.abs(deg) > 90;
                    return (
                      <g>
                        {/* Overhead track rails / garage door guide clearance */}
                        <rect
                          x={20}
                          y={Math.min(0, guideDepth)}
                          width={Math.max(80, span - 40)}
                          height={Math.abs(guideDepth)}
                          fill="#94A3B8"
                          fillOpacity={0.14}
                        />
                        <line
                          x1={42}
                          y1={0}
                          x2={42}
                          y2={guideDepth}
                          stroke={isSelOp ? '#2563EB' : '#475569'}
                          strokeWidth={14}
                          strokeDasharray="48 28"
                        />
                        <line
                          x1={span - 42}
                          y1={0}
                          x2={span - 42}
                          y2={guideDepth}
                          stroke={isSelOp ? '#2563EB' : '#475569'}
                          strokeWidth={14}
                          strokeDasharray="48 28"
                        />
                        <line
                          x1={42}
                          y1={guideDepth}
                          x2={span - 42}
                          y2={guideDepth}
                          stroke={isSelOp ? '#2563EB' : '#64748B'}
                          strokeWidth={12}
                          strokeDasharray="42 28"
                        />
                        {/* Roller shutter cassette box */}
                        <rect
                          x={-20}
                          y={boxY}
                          width={span + 40}
                          height={120}
                          fill="#E2E8F0"
                          stroke={isSelOp ? '#2563EB' : '#334155'}
                          strokeWidth={isSelOp ? 20 : 14}
                        />
                        {/* Corrugated steel shutter leaf on wall */}
                        <rect
                          x={0}
                          y={-46}
                          width={span}
                          height={92}
                          fill="#CBD5E1"
                          stroke={isSelOp ? '#2563EB' : '#0F172A'}
                          strokeWidth={isSelOp ? 24 : 18}
                        />
                        <line x1={0} y1={-16} x2={span} y2={-16} stroke="#475569" strokeWidth={10} />
                        <line x1={0} y1={16} x2={span} y2={16} stroke="#475569" strokeWidth={10} />
                        {/* Side jambs */}
                        <line x1={0} y1={-66} x2={0} y2={66} stroke="#0F172A" strokeWidth={32} />
                        <line x1={span} y1={-66} x2={span} y2={66} stroke="#0F172A" strokeWidth={32} />
                        {span >= 700 && (
                          <text
                            x={span / 2}
                            y={swingDir * 300}
                            textAnchor="middle"
                            dominantBaseline="central"
                            transform={
                              labelFlip
                                ? `rotate(180 ${(span / 2).toFixed(1)} ${(swingDir * 300).toFixed(1)})`
                                : undefined
                            }
                            fill="#334155"
                            fontSize={105}
                            fontFamily="JetBrains Mono, monospace"
                            fontWeight={700}
                          >
                            {op.label || 'SARACINESCA'}
                          </text>
                        )}
                      </g>
                    );
                  })()
                ) : op.type === 'porta-doppia' ? (
                  <g>
                    <rect x={0} y={-40} width={span} height={80} fill="#FFFFFF" />
                    <line x1={0} y1={-55} x2={0} y2={55} stroke="#0F172A" strokeWidth={26} />
                    <line x1={span} y1={-55} x2={span} y2={55} stroke="#0F172A" strokeWidth={26} />
                    {/* Left leaf */}
                    <line
                      x1={0}
                      y1={0}
                      x2={0}
                      y2={swingDir * (span / 2)}
                      stroke={isSelOp ? '#2563EB' : '#B45309'}
                      strokeWidth={26}
                    />
                    <path
                      d={`M 0 ${(swingDir * span) / 2} A ${span / 2} ${span / 2} 0 0 ${swingDir < 0 ? 1 : 0} ${span / 2} 0`}
                      fill="none"
                      stroke="#64748B"
                      strokeWidth={10}
                      strokeDasharray="36 24"
                    />
                    {/* Right leaf */}
                    <line
                      x1={span}
                      y1={0}
                      x2={span}
                      y2={swingDir * (span / 2)}
                      stroke={isSelOp ? '#2563EB' : '#B45309'}
                      strokeWidth={26}
                    />
                    <path
                      d={`M ${span} ${(swingDir * span) / 2} A ${span / 2} ${span / 2} 0 0 ${swingDir < 0 ? 0 : 1} ${span / 2} 0`}
                      fill="none"
                      stroke="#64748B"
                      strokeWidth={10}
                      strokeDasharray="36 24"
                    />
                  </g>
                ) : (
                  <g>
                    <rect x={0} y={-40} width={span} height={80} fill="#FFFFFF" />
                    <line x1={0} y1={-55} x2={0} y2={55} stroke="#0F172A" strokeWidth={26} />
                    <line x1={span} y1={-55} x2={span} y2={55} stroke="#0F172A" strokeWidth={26} />
                    <line
                      x1={0}
                      y1={0}
                      x2={0}
                      y2={swingDir * span}
                      stroke={isSelOp ? '#2563EB' : '#B45309'}
                      strokeWidth={28}
                    />
                    <path
                      d={`M 0 ${swingDir * span} A ${span} ${span} 0 0 ${swingDir < 0 ? 1 : 0} ${span} 0`}
                      fill="none"
                      stroke="#64748B"
                      strokeWidth={10}
                      strokeDasharray="36 24"
                    />
                  </g>
                )}

                {isSelOp && onDeleteOpening && (
                  <g
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      onDeleteOpening(op.id);
                    }}
                  >
                    <circle cx={span / 2} cy={-swingDir * 170} r={88} fill="#DC2626" stroke="#FFFFFF" strokeWidth={20} />
                    <line x1={span / 2 - 32} y1={-swingDir * 170 - 32} x2={span / 2 + 32} y2={-swingDir * 170 + 32} stroke="#FFFFFF" strokeWidth={22} strokeLinecap="round" />
                    <line x1={span / 2 + 32} y1={-swingDir * 170 - 32} x2={span / 2 - 32} y2={-swingDir * 170 + 32} stroke="#FFFFFF" strokeWidth={22} strokeLinecap="round" />
                  </g>
                )}
              </g>
            );
          })}

          {/* Hangers Layer */}
          {(showHangers || isHangerOverloaded) && !wallDraft && (
            <g className="pointer-events-none">
              {result.hangers.map((pt, idx) => {
                const showBadge =
                  isHangerOverloaded &&
                  (idx === 0 || idx === Math.floor(result.hangers.length / 2));
                return (
                  <g key={`h-${idx}`}>
                    {isHangerOverloaded && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={105}
                        fill="#E879F9"
                        fillOpacity={0.34}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHangerOverloaded ? 68 : 55}
                      fill={isHangerOverloaded ? '#FAE8FF' : '#FFFFFF'}
                      stroke={isHangerOverloaded ? '#C026D3' : '#0F172A'}
                      strokeWidth={isHangerOverloaded ? 22 : 16}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHangerOverloaded ? 28 : 20}
                      fill={isHangerOverloaded ? '#A21CAF' : '#0F172A'}
                    />
                    {showBadge && (
                      <g>
                        <rect
                          x={pt.x + 74}
                          y={pt.y - 34}
                          width={340}
                          height={68}
                          rx={14}
                          fill="#C026D3"
                          stroke="#FFFFFF"
                          strokeWidth={8}
                        />
                        <text
                          x={pt.x + 244}
                          y={pt.y + 15}
                          textAnchor="middle"
                          fontSize={44}
                          fontWeight={700}
                          fontFamily="JetBrains Mono, monospace"
                          fill="#FFFFFF"
                        >
                          PENDINO !
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* Stability Bracing 45° Layer */}
          {showBraces && room.stabilityBracingEnabled && !wallDraft && (
            <g className="pointer-events-none">
              {result.stabilityBraces.map((pt, idx) => (
                <g key={`sb-${idx}`}>
                  <line x1={pt.x - 160} y1={pt.y - 160} x2={pt.x + 160} y2={pt.y + 160} stroke="#DC2626" strokeWidth={20} />
                  <line x1={pt.x + 160} y1={pt.y - 160} x2={pt.x - 160} y2={pt.y + 160} stroke="#DC2626" strokeWidth={20} />
                  <rect
                    x={pt.x - 60}
                    y={pt.y - 60}
                    width={120}
                    height={120}
                    fill="#FEF2F2"
                    stroke="#DC2626"
                    strokeWidth={18}
                  />
                </g>
              ))}
            </g>
          )}

          {/* Selected Obstacle Interactive Move/Resize/Rotate Handles */}
          {activeSelectedObs && renderSelectionHandles(activeSelectedObs)}

          {/* Live Draw-Wall Preview */}
          {!printMode &&
            drawWallDraft &&
            (() => {
              const ddx = drawWallDraft.x2 - drawWallDraft.x1;
              const ddy = drawWallDraft.y2 - drawWallDraft.y1;
              const dwLen = Math.hypot(ddx, ddy);
              const mx = (drawWallDraft.x1 + drawWallDraft.x2) / 2;
              const my = (drawWallDraft.y1 + drawWallDraft.y2) / 2;
              return (
                <g className="pointer-events-none">
                  <line
                    x1={drawWallDraft.x1}
                    y1={drawWallDraft.y1}
                    x2={drawWallDraft.x2}
                    y2={drawWallDraft.y2}
                    stroke="#2563EB"
                    strokeOpacity={0.35}
                    strokeWidth={drawWallDraft.thicknessMm}
                    strokeLinecap="butt"
                  />
                  <line
                    x1={drawWallDraft.x1}
                    y1={drawWallDraft.y1}
                    x2={drawWallDraft.x2}
                    y2={drawWallDraft.y2}
                    stroke="#1D4ED8"
                    strokeWidth={24}
                    strokeDasharray="45 25"
                  />
                  <circle cx={drawWallDraft.x1} cy={drawWallDraft.y1} r={52} fill="#1D4ED8" stroke="#FFFFFF" strokeWidth={16} />
                  <circle cx={drawWallDraft.x2} cy={drawWallDraft.y2} r={52} fill="#1D4ED8" stroke="#FFFFFF" strokeWidth={16} />
                  {dwLen >= 100 && (
                    <g>
                      <rect x={mx - 360} y={my - 230} width={720} height={150} rx={14} fill="#0F172A" fillOpacity={0.92} />
                      <text
                        x={mx}
                        y={my - 125}
                        textAnchor="middle"
                        fontSize={105}
                        fontWeight={700}
                        fontFamily="JetBrains Mono, monospace"
                        fill="#FFFFFF"
                      >
                        {Math.round(dwLen)} mm
                      </text>
                    </g>
                  )}
                </g>
              );
            })()}

          {/* 2D Omino POV Observer + Gaze Cone */}
          {!printMode &&
            activeObserver &&
            activeObserver.enabled &&
            (() => {
              const ox = activeObserver.xMm;
              const oy = activeObserver.yMm;
              const deg = activeObserver.angleDeg;
              const rad = (deg * Math.PI) / 180;
              const dirX = Math.sin(rad);
              const dirY = -Math.cos(rad);
              const fovLen = 2000;
              const halfFov = (32.5 * Math.PI) / 180;
              const leftX = ox + Math.sin(rad - halfFov) * fovLen;
              const leftY = oy - Math.cos(rad - halfFov) * fovLen;
              const rightX = ox + Math.sin(rad + halfFov) * fovLen;
              const rightY = oy - Math.cos(rad + halfFov) * fovLen;
              const lookHandleX = ox + dirX * 920;
              const lookHandleY = oy + dirY * 920;

              return (
                <g key="omino-pov">
                  {/* Field of view cone */}
                  <polygon
                    points={`${ox},${oy} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`}
                    fill="#0284C7"
                    fillOpacity={0.14}
                    stroke="#0284C7"
                    strokeWidth={10}
                    strokeOpacity={0.4}
                    strokeDasharray="45 28"
                    className="pointer-events-none"
                  />
                  {/* Gaze center ray */}
                  <line
                    x1={ox}
                    y1={oy}
                    x2={lookHandleX}
                    y2={lookHandleY}
                    stroke="#0284C7"
                    strokeWidth={22}
                    strokeDasharray="40 20"
                    className="pointer-events-none"
                  />
                  {/* Human figure (shoulders + head + eyes visor) */}
                  <g
                    transform={`translate(${ox}, ${oy}) rotate(${deg})`}
                    style={{ cursor: canEditWalls ? 'move' : 'default' }}
                    onPointerDown={(e) => startObserverDrag(e, 'move')}
                  >
                    <circle cx={0} cy={0} r={240} fill="transparent" />
                    <ellipse
                      cx={0}
                      cy={15}
                      rx={195}
                      ry={92}
                      fill="#0284C7"
                      stroke="#0F172A"
                      strokeWidth={18}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={98}
                      fill="#F8FAFC"
                      stroke="#0F172A"
                      strokeWidth={18}
                    />
                    {/* Visor / eyes indicator */}
                    <rect
                      x={-54}
                      y={-108}
                      width={108}
                      height={36}
                      rx={14}
                      fill="#0EA5E9"
                      stroke="#0F172A"
                      strokeWidth={10}
                    />
                  </g>
                  {/* Rotatable Look-Direction Handle */}
                  {canEditWalls && (
                    <g
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => startObserverDrag(e, 'look')}
                    >
                      <circle cx={lookHandleX} cy={lookHandleY} r={140} fill="transparent" />
                      <circle
                        cx={lookHandleX}
                        cy={lookHandleY}
                        r={66}
                        fill="#FFFFFF"
                        stroke="#0284C7"
                        strokeWidth={24}
                      />
                      <circle cx={lookHandleX} cy={lookHandleY} r={22} fill="#0284C7" />
                    </g>
                  )}
                </g>
              );
            })()}

          {/* Free Ruler Measurements Overlay */}
          {!printMode &&
            [...measurements, ...(measureDraft ? [measureDraft] : [])].map((m) => {
              const dist = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
              if (dist < 10) return null;
              const mx = (m.x1 + m.x2) / 2;
              const my = (m.y1 + m.y2) / 2;
              return (
                <g key={m.id} className="pointer-events-none">
                  <line
                    x1={m.x1}
                    y1={m.y1}
                    x2={m.x2}
                    y2={m.y2}
                    stroke="#D97706"
                    strokeWidth={24}
                    strokeDasharray="48 24"
                  />
                  <circle cx={m.x1} cy={m.y1} r={44} fill="#D97706" stroke="#FFFFFF" strokeWidth={14} />
                  <circle cx={m.x2} cy={m.y2} r={44} fill="#D97706" stroke="#FFFFFF" strokeWidth={14} />
                  <rect
                    x={mx - 390}
                    y={my - 95}
                    width={780}
                    height={165}
                    rx={14}
                    fill="#FFFBEB"
                    stroke="#D97706"
                    strokeWidth={14}
                  />
                  <text
                    x={mx}
                    y={my + 16}
                    textAnchor="middle"
                    fontSize={100}
                    fontWeight={700}
                    fontFamily="JetBrains Mono, monospace"
                    fill="#92400E"
                  >
                    {Math.round(dist)} mm ({(dist / 1000).toFixed(2)} m)
                  </text>
                </g>
              );
            })}

          {/* Magnetic Snap Target Ring */}
          {!printMode && magnetPoint && (
            <g className="pointer-events-none">
              <circle
                cx={magnetPoint.x}
                cy={magnetPoint.y}
                r={92}
                fill="none"
                stroke="#0891B2"
                strokeWidth={22}
              />
              <circle cx={magnetPoint.x} cy={magnetPoint.y} r={28} fill="#0891B2" />
            </g>
          )}

          {/* Architectural Dimensions on ALL Sides */}
          {renderAllSideDimensions()}
        </svg>
      </div>

      {/* Technical Legend Footer */}
      <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          {isMainRunnerOverloaded && loadProfileCheck ? (
            <span className="inline-flex items-center gap-1.5 text-red-700 font-semibold">
              <span className="w-4 h-1.5 bg-red-600 ring-2 ring-red-200 inline-block rounded-xs" aria-hidden="true" />
              <span>
                Portante sovraccarica ({result.mainRunners.length}):{' '}
                {result.resolvedProfile?.seriesLabel || room.profileSystemId} (
                {loadProfileCheck.demandValue.toFixed(1)} / max {loadProfileCheck.capacityValue.toFixed(1)} kg/m²)
              </span>
            </span>
          ) : isDeflectionOverloaded && deflectionCheck ? (
            <span className="inline-flex items-center gap-1.5 text-violet-700 font-semibold">
              <span className="w-4 h-1.5 bg-violet-600 ring-2 ring-violet-200 inline-block rounded-xs" aria-hidden="true" />
              <span>
                Freccia portanti ({deflectionCheck.demandValue.toFixed(2)} / max{' '}
                {deflectionCheck.capacityValue.toFixed(2)} mm)
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-1 bg-blue-700 inline-block" aria-hidden="true" />
              <span>
                Portante {result.resolvedProfile?.seriesLabel || room.profileSystemId} ({result.resolvedProfile?.mainLengthMm || 3600} mm)
              </span>
            </span>
          )}
          {isDeflectionOverloaded && isMainRunnerOverloaded && deflectionCheck && (
            <span className="inline-flex items-center gap-1.5 text-violet-700 font-semibold">
              <span className="w-4 h-1 bg-violet-600 inline-block" aria-hidden="true" />
              <span>
                Freccia ({deflectionCheck.demandValue.toFixed(2)} / {deflectionCheck.capacityValue.toFixed(2)} mm)
              </span>
            </span>
          )}
          {isCrossTeeOverloaded && loadCrossCheck ? (
            <span className="inline-flex items-center gap-1.5 text-orange-700 font-semibold">
              <span className="w-4 h-1.5 bg-orange-600 ring-2 ring-orange-200 inline-block rounded-xs" aria-hidden="true" />
              <span>
                Traversini 1200 ({loadCrossCheck.demandValue.toFixed(1)} / max{' '}
                {loadCrossCheck.capacityValue.toFixed(1)} kg)
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-slate-600 inline-block" aria-hidden="true" />
              <span>Traversini 1200/600</span>
            </span>
          )}
          {isHangerOverloaded && hangerLoadCheck ? (
            <span className="inline-flex items-center gap-1.5 text-fuchsia-700 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-fuchsia-700 bg-fuchsia-100 inline-block" aria-hidden="true" />
              <span>
                Pendino ({result.hangers.length} · {hangerLoadCheck.demandValue.toFixed(1)} / max{' '}
                {hangerLoadCheck.capacityValue.toFixed(1)} kg)
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-slate-900 bg-white inline-block" aria-hidden="true" />
              <span>Pendino ({result.hangers.length})</span>
            </span>
          )}
          {hasCriticalCuts && (
            <span className="inline-flex items-center gap-1.5 text-amber-800 font-semibold">
              <span className="w-2.5 h-2.5 bg-amber-300 border border-amber-600 inline-block" aria-hidden="true" />
              <span>Tagli &lt;150 mm ({result.criticalCutCount})</span>
            </span>
          )}
          {obstacles.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-700 inline-block" aria-hidden="true" />
              <span>Vincoli ({obstacles.length})</span>
            </span>
          )}
          {room.stabilityBracingEnabled && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 border border-red-600 bg-red-50 inline-block" aria-hidden="true" />
              <span>Rinforzi 45° ({result.stabilityBraces.length})</span>
            </span>
          )}
        </div>
        <div className="font-mono tabular-nums text-slate-700">
          Interi: <strong>{result.fullTileCount}</strong> · Tagliati: <strong>{result.cutTileCount}</strong> · Taglio min:{' '}
          <strong>{Math.round(result.minCutDimMm)} mm</strong>
        </div>
      </div>
    </div>
  );
};
