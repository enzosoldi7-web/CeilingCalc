import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Eraser,
  Eye,
  Fan,
  Layers,
  Lightbulb,
  Maximize2,
  Minimize2,
  MousePointer2,
  Move,
  PackagePlus,
  SquareDot,
  Trash2,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FIXTURE_CATALOG, PROFILE_PRESETS } from '../engine/catalog';
import { getCurvedWallOutline } from '../engine/obstacleGeometry';
import {
  buildRoomGeometryFromParams,
  evaluateWallOpeningPlacement,
  projectOpeningOntoWalls,
  sampleCircularWallArc,
} from '../engine/roomGeometry';
import {
  CurvedWallsMap,
  FixtureType,
  OuterWallSide,
  RoomConfig,
  RoomObserver,
  RoomObstacle,
  StructuralResult,
  WallOpening,
} from '../types/ceiling';

interface CadPlanCanvasProps {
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
  printMode?: boolean;
}

type ToolMode = 'select' | FixtureType | 'erase' | 'delete-obj';
type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
type PerimeterWallEdge = 'north' | 'south' | 'west' | 'east' | 'cut-h' | 'cut-v';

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

interface CurveDragSession {
  kind: 'curve';
  side: OuterWallSide;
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
  | WallDragSession
  | CurveDragSession
  | ObserverDragSession
  | OpeningDragSession;

interface WallDragDraft {
  lengthMm: number;
  widthMm: number;
  cutLengthMm: number;
  cutWidthMm: number;
  curvedWalls?: CurvedWallsMap;
  shiftObsX: number;
  shiftObsY: number;
}

const MIN_OBS_MM = 40;
const MIN_ROOM_MM = 1200;
const MAX_ROOM_MM = 30000;

export const CadPlanCanvas: React.FC<CadPlanCanvasProps> = ({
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
  printMode = false,
}) => {
  const clipUid = useId().replace(/:/g, '');
  const roomClipId = `cad-room-clip-${clipUid}`;

  const [activeTool, setActiveTool] = useState<ToolMode>('plafoniera');
  const [snapMm, setSnapMm] = useState<number>(10);
  const [zoom, setZoom] = useState<number>(1);
  const [showTiles, setShowTiles] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showHangers, setShowHangers] = useState(true);
  const [showBraces, setShowBraces] = useState(true);
  const [showObstacles, setShowObstacles] = useState(true);
  const [showDims, setShowDims] = useState(true);
  const [hoveredCellId, setHoveredCellId] = useState<string | null>(null);
  const [hoveredWall, setHoveredWall] = useState<PerimeterWallEdge | null>(null);
  const [hoveredCurveSide, setHoveredCurveSide] = useState<OuterWallSide | null>(null);
  const [dragDraft, setDragDraft] = useState<RoomObstacle | null>(null);
  const [wallDraft, setWallDraft] = useState<WallDragDraft | null>(null);
  const [observerDraft, setObserverDraft] = useState<RoomObserver | null>(null);
  const [openingDraft, setOpeningDraft] = useState<WallOpening | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const dragDraftRef = useRef<RoomObstacle | null>(null);
  const wallDraftRef = useRef<WallDragDraft | null>(null);
  const observerDraftRef = useRef<RoomObserver | null>(null);
  const openingDraftRef = useRef<WallOpening | null>(null);

  const Lx = Math.max(600, wallDraft ? wallDraft.lengthMm : room.lengthMm);
  const Ly = Math.max(600, wallDraft ? wallDraft.widthMm : room.widthMm);
  const activeCutLx = wallDraft ? wallDraft.cutLengthMm : room.cutLengthMm;
  const activeCutLy = wallDraft ? wallDraft.cutWidthMm : room.cutWidthMm;
  const activeCurvedWalls = wallDraft ? wallDraft.curvedWalls : room.curvedWalls;

  const geom = buildRoomGeometryFromParams(
    room.shape,
    Lx,
    Ly,
    activeCutLx,
    activeCutLy,
    room.cutCorner || 'top-right',
    activeCurvedWalls,
    28
  );
  const geomRef = useRef(geom);
  geomRef.current = geom;

  const pad = showDims ? 600 : 180;
  const vbMinX = geom.bounds.minX - pad;
  const vbMinY = geom.bounds.minY - pad;
  const vbWidth = geom.bounds.maxX - geom.bounds.minX + pad * 2;
  const vbHeight = geom.bounds.maxY - geom.bounds.minY + pad * 2;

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

  useEffect(() => {
    if (!canEditObstacles && !canEditWalls) return;

    const handlePointerMove = (e: PointerEvent) => {
      const session = dragRef.current;
      if (!session) return;
      const pt = getSvgCoords(e.clientX, e.clientY);
      if (!pt) return;

      const step = e.altKey ? 1 : snapMm;
      const dx = pt.x - session.startSvgX;
      const dy = pt.y - session.startSvgY;

      if (session.kind === 'opening') {
        const sourceOp = openings.find((o) => o.id === session.openingId);
        if (!sourceOp) return;
        const opStep = e.altKey ? 10 : Math.max(25, snapMm);
        const currentSide = openingDraftRef.current?.side ?? session.origSide;
        const proj = projectOpeningOntoWalls(geomRef.current, pt, session.widthMm, currentSide);

        if (proj && proj.side !== session.origSide) {
          const nextW = proj.clampedWidthMm;
          const maxOffset = Math.max(0, proj.wallMaxSpanMm - nextW);
          const nextOffset = Math.max(
            0,
            Math.min(maxOffset, snapValue(proj.centerArcMm - nextW / 2, opStep))
          );
          const nextOp: WallOpening = {
            ...sourceOp,
            side: proj.side,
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

      // Obstacle move / resize / rotate
      const { origX, origY, origW, origD, origRotDeg, mode, isRoundLock } = session;
      const sourceObs = obstacles.find((o) => o.id === session.obsId);
      if (!sourceObs) return;
      const isAbbasso = sourceObs.type === 'abbasso';
      const bMinX = isAbbasso ? Math.round(geom.bounds.minX) : 0;
      const bMaxX = isAbbasso ? Math.round(geom.bounds.maxX) : Math.max(600, room.lengthMm);
      const bMinY = isAbbasso ? Math.round(geom.bounds.minY) : 0;
      const bMaxY = isAbbasso ? Math.round(geom.bounds.maxY) : Math.max(600, room.widthMm);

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

    const handlePointerUp = () => {
      const session = dragRef.current;
      const obsDraft = dragDraftRef.current;
      const wDraft = wallDraftRef.current;
      const ominoDraft = observerDraftRef.current;
      const opDraft = openingDraftRef.current;
      dragRef.current = null;
      dragDraftRef.current = null;
      wallDraftRef.current = null;
      observerDraftRef.current = null;
      openingDraftRef.current = null;
      setDragDraft(null);
      setWallDraft(null);
      setObserverDraft(null);
      setOpeningDraft(null);

      if (session?.kind === 'opening' && opDraft && onUpdateOpening) {
        onUpdateOpening(session.openingId, {
          side: opDraft.side,
          offsetMm: opDraft.offsetMm,
          widthMm: opDraft.widthMm,
        });
      } else if (session?.kind === 'observer' && ominoDraft && onUpdateRoom) {
        onUpdateRoom({ observer: ominoDraft });
      } else if (session?.kind === 'obstacle' && obsDraft && onUpdateObstacle) {
        onUpdateObstacle(session.obsId, {
          xMm: obsDraft.xMm,
          yMm: obsDraft.yMm,
          widthMm: obsDraft.widthMm,
          depthMm: obsDraft.depthMm,
          rotationDeg: obsDraft.rotationDeg,
        });
      } else if ((session?.kind === 'wall' || session?.kind === 'curve') && wDraft && onUpdateRoom) {
        const patch: Partial<RoomConfig> = {
          lengthMm: wDraft.lengthMm,
          widthMm: wDraft.widthMm,
          cutLengthMm: wDraft.cutLengthMm,
          cutWidthMm: wDraft.cutWidthMm,
        };
        if (wDraft.curvedWalls !== undefined) {
          patch.curvedWalls = wDraft.curvedWalls;
        }
        if (wDraft.shiftObsX !== 0 || wDraft.shiftObsY !== 0) {
          patch.obstacles = obstacles.map((o) => ({
            ...o,
            xMm: Math.max(0, Math.min(wDraft.lengthMm - Math.min(o.widthMm, wDraft.lengthMm), o.xMm + wDraft.shiftObsX)),
            yMm: Math.max(0, Math.min(wDraft.widthMm - Math.min(o.depthMm, wDraft.widthMm), o.yMm + wDraft.shiftObsY)),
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
  }, [canEditObstacles, canEditWalls, geom.bounds.maxX, geom.bounds.maxY, geom.bounds.minX, geom.bounds.minY, obstacles, openings, onUpdateObstacle, onUpdateOpening, onUpdateRoom, room.curvedWalls, room.cutCorner, room.cutLengthMm, room.cutWidthMm, room.lengthMm, room.observer, room.shape, room.widthMm, snapMm]);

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

    const isAbbasso = obs.type === 'abbasso';
    const bMinX = isAbbasso ? Math.round(geom.bounds.minX) : 0;
    const bMaxX = isAbbasso ? Math.round(geom.bounds.maxX) : Lx;
    const bMinY = isAbbasso ? Math.round(geom.bounds.minY) : 0;
    const bMaxY = isAbbasso ? Math.round(geom.bounds.maxY) : Ly;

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
    if (!onUpdateOpening) return;

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      kind: 'opening',
      openingId: op.id,
      origSide: op.side,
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

  const startCurveDrag = (
    e: React.PointerEvent<SVGElement>,
    side: OuterWallSide,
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

    const pt = getSvgCoords(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      kind: 'curve',
      side,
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
    if (printMode || !onToggleFixture || !isFull || activeTool === 'select') return;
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

    if (e.key === 'Delete' || e.key === 'Backspace') {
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

    const isAbbasso = obs.type === 'abbasso';
    const bMinX = isAbbasso ? Math.round(geom.bounds.minX) : 0;
    const bMaxX = isAbbasso ? Math.round(geom.bounds.maxX) : Lx;
    const bMinY = isAbbasso ? Math.round(geom.bounds.minY) : 0;
    const bMaxY = isAbbasso ? Math.round(geom.bounds.maxY) : Ly;

    e.preventDefault();
    const nextX = Math.max(bMinX, Math.min(bMaxX - obs.widthMm, obs.xMm + dx));
    const nextY = Math.max(bMinY, Math.min(bMaxY - obs.depthMm, obs.yMm + dy));
    onUpdateObstacle(obs.id, { xMm: Math.round(nextX), yMm: Math.round(nextY) });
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

  const getObstacleBounds = (obs: RoomObstacle) => {
    const isAbbasso = obs.type === 'abbasso';
    const bMinX = isAbbasso ? geom.bounds.minX : 0;
    const bMaxX = isAbbasso ? geom.bounds.maxX : Lx;
    const bMinY = isAbbasso ? geom.bounds.minY : 0;
    const bMaxY = isAbbasso ? geom.bounds.maxY : Ly;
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
      const outlinePts = getCurvedWallOutline(obs, Lx, Ly, 32);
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

  // Interactive Perimeter Wall & Curve Handles
  const renderInteractivePerimeterWalls = () => {
    if (!canEditWalls) return null;
    const corner = room.cutCorner || 'top-right';
    const wallSpecs: Array<{
      id: PerimeterWallEdge;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      cursor: string;
    }> = [];

    if (room.shape === 'rect') {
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

    return (
      <g>
        {wallSpecs.map((w) => {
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

        {/* Curve Apex Drag Handles for Outer Walls */}
        {geom.wallSpecs.map((spec) => {
          const isCurved = Math.abs(spec.bulgeMm) >= 10;
          const isHot = hoveredCurveSide === spec.side;
          const midX = (spec.a.x + spec.b.x) / 2;
          const midY = (spec.a.y + spec.b.y) / 2;
          const cursor = spec.side === 'top' || spec.side === 'bottom' ? 'ns-resize' : 'ew-resize';

          return (
            <g key={`curve-${spec.side}`}>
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
                onMouseEnter={() => setHoveredCurveSide(spec.side)}
                onMouseLeave={() => setHoveredCurveSide((curr) => (curr === spec.side ? null : curr))}
                onPointerDown={(e) =>
                  startCurveDrag(
                    e,
                    spec.side,
                    spec.outNx,
                    spec.outNy,
                    spec.bulgeMm,
                    spec.maxOutwardMm,
                    spec.maxInwardMm
                  )
                }
              />
            </g>
          );
        })}
      </g>
    );
  };

  // Architectural Dimension Line Helper (supports all 4 outer sides + curved walls + every L-polygon edge)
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
    const isVert = Math.abs(x2 - x1) < 1;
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

        <g transform={isVert ? `rotate(-90, ${mx}, ${my})` : undefined}>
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

    // 1. Dimension each of the 4 outer walls (and annotate curved walls with arc + bulge + radius)
    for (const spec of geom.wallSpecs) {
      const clearance = spec.bulgeMm > 0 ? spec.bulgeMm : 0;
      const offset = clearance + 270;
      const customLabel =
        Math.abs(spec.bulgeMm) >= 10
          ? `Arco ${(spec.arcLengthMm / 1000).toFixed(2)} m · f ${spec.bulgeMm > 0 ? '+' : ''}${Math.round(spec.bulgeMm)} (R ${(spec.radiusMm / 1000).toFixed(2)} m)`
          : undefined;
      elems.push(
        renderDimensionSegment(
          `outer-${spec.side}`,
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
    if (room.shape === 'L') {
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

  return (
    <div
      tabIndex={printMode ? undefined : 0}
      onKeyDown={handleCadKeyDown}
      className={`flex flex-col outline-none ${
        printMode ? '' : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }`}
    >
      {!printMode && (
        <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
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
            {(canEditObstacles || canEditWalls) && (
              <div className="flex items-center gap-1 text-xs">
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
              </div>
            )}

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
              {onToggleCadExpand && (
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
            </div>
          </div>
        </div>
      )}

      {!printMode && (
        <div className="border-b border-slate-200 bg-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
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
              if (activeTool === 'delete-obj') {
                return (
                  <span className="inline-flex items-center gap-1.5 text-red-700 font-semibold">
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      Modalità Elimina: clicca un vincolo, porta/finestra, corpo o omino POV per rimuoverlo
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
                return (
                  <span className="inline-flex flex-wrap items-center gap-2 text-sky-800 font-medium">
                    <Move className="w-3 h-3" />
                    <span>
                      {opShow.label} ({sideName}): {opShow.widthMm}×{opShow.heightMm} mm · Dist. {opShow.offsetMm} mm
                    </span>
                    {onUpdateOpening && !openingDraft && (
                      <span className="inline-flex items-center gap-0.5 border border-sky-200 rounded bg-sky-50/70 p-0.5">
                        {(
                          [
                            { side: 'top', short: 'N', title: 'Sposta su parete Nord' },
                            { side: 'right', short: 'E', title: 'Sposta su parete Est' },
                            { side: 'bottom', short: 'S', title: 'Sposta su parete Sud' },
                            { side: 'left', short: 'O', title: 'Sposta su parete Ovest' },
                          ] as Array<{ side: OuterWallSide; short: string; title: string }>
                        ).map((wBtn) => (
                          <button
                            key={wBtn.side}
                            type="button"
                            title={wBtn.title}
                            onClick={() => {
                              const nextSpec = geom.wallSpecs.find((w) => w.side === wBtn.side);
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
                                widthMm: nextW,
                                offsetMm: Math.round(nextOff),
                              });
                            }}
                            className={`px-1.5 py-0.5 text-[10px] font-semibold rounded transition-colors ${
                              opShow.side === wBtn.side
                                ? 'bg-sky-700 text-white'
                                : 'text-sky-900 hover:bg-sky-100'
                            }`}
                          >
                            {wBtn.short}
                          </button>
                        ))}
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
                    Trascina parete per spostarla liberamente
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
              return (
                <span>
                  Trascina muri, obblighi, infissi tra pareti o omino POV · Canc per eliminare · Sfrido critico:{' '}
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
            : cadExpanded
            ? 'cad-grid-bg h-[74vh] min-h-[580px]'
            : 'cad-grid-bg h-[540px] xl:h-[640px]'
        } flex items-center justify-center p-1.5`}
      >
        <svg
          ref={svgRef}
          viewBox={`${vbMinX} ${vbMinY} ${vbWidth} ${vbHeight}`}
          onPointerDown={() => {
            if (!printMode) {
              onSelectObstacle?.(null);
              onSelectOpening?.(null);
            }
          }}
          style={
            printMode
              ? { width: '100%', maxHeight: '340px' }
              : {
                  width: `${Math.round(zoom * 100)}%`,
                  height: `${Math.round(zoom * 100)}%`,
                  minWidth: '100%',
                  minHeight: '100%',
                  touchAction: dragDraft || wallDraft || observerDraft || openingDraft ? 'none' : 'auto',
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
          {showTiles &&
            !wallDraft &&
            result.cells.map((cell) => {
              const isFull = cell.status === 'full';
              const isCriticalCut = !isFull && cell.minCutDimMm < 150;
              const isHovered = hoveredCellId === cell.id;
              const fixture = cell.fixture ? FIXTURE_CATALOG[cell.fixture] : null;

              let fill = cell.isDroppedZone ? '#F0F9FF' : '#F8FAFC';
              if (!isFull) {
                fill = isCriticalCut ? '#FEF3C7' : cell.isDroppedZone ? '#E0F2FE' : '#EFF6FF';
              }
              if (fixture) {
                fill = `${fixture.color}18`;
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
                    <rect
                      key={idx}
                      x={cr.x}
                      y={cr.y}
                      width={cr.w}
                      height={cr.h}
                      fill={fill}
                      stroke="#CBD5E1"
                      strokeWidth={6}
                    />
                  ))}

                  {fixture && (
                    <g>
                      <rect
                        x={cell.xMm + 65}
                        y={cell.yMm + 65}
                        width={470}
                        height={470}
                        fill="#FFFFFF"
                        stroke={fixture.color}
                        strokeWidth={18}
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
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* Framing Grid Layer */}
          {showGrid && !wallDraft && (
            <g className="pointer-events-none">
              {result.crossTees600.map((s, idx) => (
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
              {result.crossTees1200.map((s, idx) => (
                <line
                  key={`c12-${idx}`}
                  x1={s.x1}
                  y1={s.y1}
                  x2={s.x2}
                  y2={s.y2}
                  stroke="#475569"
                  strokeWidth={15}
                />
              ))}
              {result.mainRunners.map((s, idx) => (
                <line
                  key={`mr-${idx}`}
                  x1={s.x1}
                  y1={s.y1}
                  x2={s.x2}
                  y2={s.y2}
                  stroke="#1D4ED8"
                  strokeWidth={26}
                />
              ))}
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
                <g key={`curved-ext-${spec.side}`} className="pointer-events-none">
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
                style={{ cursor: printMode ? 'default' : activeTool === 'erase' ? 'pointer' : 'move' }}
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
          {showHangers && !wallDraft && (
            <g className="pointer-events-none">
              {result.hangers.map((pt, idx) => (
                <g key={`h-${idx}`}>
                  <circle cx={pt.x} cy={pt.y} r={55} fill="#FFFFFF" stroke="#0F172A" strokeWidth={16} />
                  <circle cx={pt.x} cy={pt.y} r={20} fill="#0F172A" />
                </g>
              ))}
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

          {/* Architectural Dimensions on ALL Sides */}
          {renderAllSideDimensions()}
        </svg>
      </div>

      {/* Technical Legend Footer */}
      <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-1 bg-blue-700 inline-block" aria-hidden="true" />
            <span>
              Portante {PROFILE_PRESETS[room.profileSystemId]?.seriesLabel || room.profileSystemId} (3600 mm)
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-slate-600 inline-block" aria-hidden="true" />
            <span>Traversini 1200/600</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-slate-900 bg-white inline-block" aria-hidden="true" />
            <span>Pendino ({result.hangers.length})</span>
          </span>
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
