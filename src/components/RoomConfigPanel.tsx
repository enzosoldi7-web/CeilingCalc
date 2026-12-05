import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Sparkles, Trash2 } from 'lucide-react';
import { FIXTURE_CATALOG } from '../engine/catalog';
import { getPanelProfileCompatibilityWarning } from '../engine/structuralEngine';
import {
  buildRoomGeometry,
  ensureClockwiseVertices,
  getDefaultCustomBulgesForRoom,
  getDefaultCustomVerticesForRoom,
} from '../engine/roomGeometry';
import {
  AbbassoMode,
  ArticlesCatalog,
  CurvedWallsMap,
  CutCorner,
  GridAlignment,
  GridOrientation,
  ObstacleShape,
  ObstacleType,
  OuterWallSide,
  Point2D,
  RoomConfig,
  RoomObstacle,
  RoomShape,
  StructuralResult,
  WallOpening,
  WallOpeningType,
} from '../types/ceiling';

interface RoomConfigPanelProps {
  room: RoomConfig;
  result: StructuralResult;
  catalog: ArticlesCatalog;
  onOpenArticles?: () => void;
  onChange: (patch: Partial<RoomConfig>) => void;
  onApplyAutoFraming: () => void;
  selectedObstacleId?: string | null;
  onSelectObstacle?: (id: string | null) => void;
  selectedOpeningId?: string | null;
  onSelectOpening?: (id: string | null) => void;
}

const OBSTACLE_TYPE_LABELS: Record<ObstacleType, string> = {
  colonna: 'Colonna / Pilastro',
  scala: 'Vano Scala',
  muro: 'Muro / Tramezzo',
  rientranza: 'Rientranza / Cavedio',
  soppalco: 'Soppalco',
  abbasso: 'Abbasso / Veletta',
};

let configIdSeq = 0;
function nextConfigId(prefix: string): string {
  configIdSeq += 1;
  return `${prefix}-${Date.now()}-${configIdSeq}`;
}

interface MmInputProps {
  value: number;
  min: number;
  max: number;
  step: number;
  onChangeValue: (n: number) => void;
}

const MmInput: React.FC<MmInputProps> = ({ value, min, max, step, onChangeValue }) => {
  const [draft, setDraft] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  return (
    <input
      type="number"
      value={focused ? draft : value}
      min={min}
      max={max}
      step={step}
      onFocus={() => {
        setFocused(true);
        setDraft(String(value));
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const parsed = parseFloat(raw);
        if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
          onChangeValue(parsed);
        }
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = parseFloat(draft);
        if (Number.isNaN(parsed)) {
          setDraft(String(value));
          return;
        }
        const clamped = Math.min(max, Math.max(min, parsed));
        onChangeValue(clamped);
        setDraft(String(clamped));
      }}
      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
    />
  );
};

export const RoomConfigPanel: React.FC<RoomConfigPanelProps> = ({
  room,
  result,
  catalog,
  onOpenArticles,
  onChange,
  onApplyAutoFraming,
  selectedObstacleId,
  onSelectObstacle,
  selectedOpeningId,
  onSelectOpening,
}) => {
  const [localExpandedObsId, setLocalExpandedObsId] = useState<string | null>(
    room.obstacles[0]?.id || null
  );
  const [localExpandedOpId, setLocalExpandedOpId] = useState<string | null>(null);
  const [selectedOuterSide, setSelectedOuterSide] = useState<OuterWallSide>('top');
  const [selectedCustomEdgeIdx, setSelectedCustomEdgeIdx] = useState<number>(0);

  const geomInfo = buildRoomGeometry(room, 16);
  const safeCustomEdgeIdx = Math.min(
    selectedCustomEdgeIdx,
    Math.max(0, geomInfo.wallSpecs.length - 1)
  );
  const activeOuterSpec =
    room.shape === 'custom'
      ? geomInfo.wallSpecs[safeCustomEdgeIdx] || geomInfo.wallSpecs[0]
      : geomInfo.wallSpecs.find((w) => w.side === selectedOuterSide) || geomInfo.wallSpecs[0];

  const handleSetOuterWallBulge = (side: OuterWallSide, rawVal: number) => {
    const spec = geomInfo.wallSpecs.find((w) => w.side === side);
    const maxOut = spec ? spec.maxOutwardMm : 3000;
    const maxIn = spec ? spec.maxInwardMm : 1200;
    const val = Math.round(Math.max(-maxIn, Math.min(maxOut, rawVal)));
    const next: CurvedWallsMap = { ...(room.curvedWalls || {}) };
    if (Math.abs(val) < 10) {
      delete next[side];
    } else {
      next[side] = val;
    }
    onChange({ curvedWalls: Object.keys(next).length > 0 ? next : undefined });
  };

  const handleSetCustomWallBulge = (edgeIdx: number, rawVal: number) => {
    const spec = geomInfo.wallSpecs.find((w) => w.edgeIndex === edgeIdx);
    const maxOut = spec ? spec.maxOutwardMm : 3000;
    const maxIn = spec ? spec.maxInwardMm : 1200;
    const val = Math.round(Math.max(-maxIn, Math.min(maxOut, rawVal)));
    const verts = ensureClockwiseVertices(getDefaultCustomVerticesForRoom(room));
    const bulges = [...getDefaultCustomBulgesForRoom(room)];
    while (bulges.length < verts.length) bulges.push(0);
    bulges[edgeIdx] = Math.abs(val) < 10 ? 0 : val;
    onChange({ customVertices: verts, customWallBulges: bulges });
  };

  const expandedObsId =
    selectedObstacleId !== undefined ? selectedObstacleId : localExpandedObsId;

  const setExpanded = (id: string | null) => {
    setLocalExpandedObsId(id);
    onSelectObstacle?.(id);
  };

  const numInput = (
    value: number,
    min: number,
    max: number,
    step: number,
    onVal: (n: number) => void
  ) => <MmInput value={value} min={min} max={max} step={step} onChangeValue={onVal} />;

  const handleAddObstacle = (
    type: ObstacleType,
    presetShape: ObstacleShape = 'rect'
  ) => {
    const id = nextConfigId('obs');
    const count = (room.obstacles || []).filter((o) => o.type === type).length + 1;
    const bMinX = Math.round(Math.min(0, geomInfo.bounds.minX));
    const bMaxX = Math.round(Math.max(room.lengthMm, geomInfo.bounds.maxX));
    const bMinY = Math.round(Math.min(0, geomInfo.bounds.minY));
    const bMaxY = Math.round(Math.max(room.widthMm, geomInfo.bounds.maxY));
    const Lx = Math.max(1200, bMaxX - bMinX);
    const Ly = Math.max(1200, bMaxY - bMinY);
    const ceilH = result.effectiveCeilingHeightMm;

    let newObs: RoomObstacle;
    switch (type) {
      case 'colonna':
        newObs = {
          id,
          type,
          label: `Pilastro ${count}`,
          xMm: Math.round(Lx * 0.4),
          yMm: Math.round(Ly * 0.4),
          widthMm: 400,
          depthMm: 400,
          shape: presetShape,
        };
        break;
      case 'scala':
        if (presetShape === 'round') {
          const diam = Math.min(1600, Math.min(Lx, Ly) - 200);
          newObs = {
            id,
            type,
            label: `Chiocciola ${count}`,
            xMm: Math.max(0, Lx - diam - 200),
            yMm: 200,
            widthMm: Math.max(800, diam),
            depthMm: Math.max(800, diam),
            shape: 'round',
          };
        } else {
          newObs = {
            id,
            type,
            label: `Scala ${count}`,
            xMm: Math.max(0, Lx - 1400),
            yMm: 0,
            widthMm: 1400,
            depthMm: Math.min(Ly, 2800),
            shape: 'rect',
          };
        }
        break;
      case 'muro':
        if (presetShape === 'round') {
          newObs = {
            id,
            type,
            label: `Muro Curvo ${count}`,
            xMm: Math.round(Math.max(0, Lx * 0.25)),
            yMm: Math.round(Math.max(0, Ly * 0.2)),
            widthMm: Math.min(Lx, 2400),
            depthMm: Math.min(Ly, 1000),
            shape: 'round',
            wallThicknessMm: 150,
            rotationDeg: 0,
          };
        } else {
          newObs = {
            id,
            type,
            label: `Muro Interno ${count}`,
            xMm: Math.round(Lx * 0.5),
            yMm: 0,
            widthMm: 150,
            depthMm: Math.min(Ly, 2400),
            shape: 'rect',
            rotationDeg: 0,
          };
        }
        break;
      case 'rientranza':
        newObs = {
          id,
          type,
          label: `Rientranza ${count}`,
          xMm: Math.round(Lx * 0.35),
          yMm: 0,
          widthMm: 1200,
          depthMm: 800,
        };
        break;
      case 'soppalco':
        newObs = {
          id,
          type,
          label: `Soppalco ${count}`,
          xMm: 0,
          yMm: 0,
          widthMm: Math.min(Lx, 2400),
          depthMm: Math.min(Ly, 2400),
          elevationMm: Math.max(1900, Math.min(ceilH - 100, 2300)),
        };
        break;
      case 'abbasso':
      default: {
        const defW = Math.min(Lx, Math.max(1200, Math.round((Lx * 0.55) / 100) * 100));
        const defD = Math.min(Ly, Math.max(900, Math.round((Ly * 0.32) / 100) * 100));
        newObs = {
          id,
          type: 'abbasso',
          label: `Ribasso ${count}`,
          xMm: Math.round((bMinX + (Lx - defW) / 2) / 50) * 50,
          yMm: bMinY + (Ly > defD + 400 ? 200 : 0),
          widthMm: defW,
          depthMm: defD,
          elevationMm: Math.max(1850, ceilH - 300),
          abbassoMode: 'controsoffitto',
        };
        break;
      }
    }

    newObs = {
      ...newObs,
      xMm: Math.max(bMinX, Math.min(Math.max(bMinX, bMaxX - newObs.widthMm), newObs.xMm)),
      yMm: Math.max(bMinY, Math.min(Math.max(bMinY, bMaxY - newObs.depthMm), newObs.yMm)),
    };

    onChange({ obstacles: [...(room.obstacles || []), newObs] });
    setExpanded(id);
  };

  const handleUpdateObstacle = (obsId: string, patch: Partial<RoomObstacle>) => {
    onChange({
      obstacles: (room.obstacles || []).map((o) =>
        o.id === obsId ? { ...o, ...patch } : o
      ),
    });
  };

  const handleDeleteObstacle = (obsId: string) => {
    onChange({
      obstacles: (room.obstacles || []).filter((o) => o.id !== obsId),
    });
    if (expandedObsId === obsId) setExpanded(null);
  };

  const expandedOpId =
    selectedOpeningId !== undefined ? selectedOpeningId : localExpandedOpId;

  const setExpandedOp = (id: string | null) => {
    setLocalExpandedOpId(id);
    onSelectOpening?.(id);
    if (id) onSelectObstacle?.(null);
  };

  const handleAddOpening = (type: WallOpeningType) => {
    const id = nextConfigId('op');
    const existing = room.openings || [];
    const count = existing.filter((o) => o.type === type).length + 1;
    const defaultSide: OuterWallSide =
      type === 'finestra' ? 'bottom' : type === 'saracinesca' ? 'top' : 'left';
    const spec = geomInfo.wallSpecs.find((w) => w.side === defaultSide) || geomInfo.wallSpecs[0];
    const maxSpan = spec ? Math.round(Math.abs(spec.bulgeMm) >= 10 ? spec.arcLengthMm : spec.chordMm) : room.lengthMm;
    const widthMm =
      type === 'saracinesca'
        ? Math.max(400, Math.min(2800, Math.max(1800, maxSpan - 300)))
        : type === 'porta-doppia'
        ? Math.min(1600, Math.max(1000, maxSpan - 400))
        : type === 'porta'
        ? Math.min(900, Math.max(700, maxSpan - 400))
        : Math.min(1400, Math.max(800, maxSpan - 400));
    const clampedW = Math.max(400, Math.min(maxSpan - 100, widthMm));
    const offsetMm = Math.max(50, Math.round((maxSpan - clampedW) / 2 / 50) * 50);

    const newOp: WallOpening = {
      id,
      type,
      side: spec ? spec.side : defaultSide,
      edgeIndex: room.shape === 'custom' && spec ? spec.edgeIndex : undefined,
      label:
        type === 'porta'
          ? `Porta ${count}`
          : type === 'porta-doppia'
          ? `Porta Doppia ${count}`
          : type === 'saracinesca'
          ? `Saracinesca ${count}`
          : `Finestra ${count}`,
      offsetMm,
      widthMm: clampedW,
      heightMm:
        type === 'finestra'
          ? 1300
          : type === 'saracinesca'
          ? Math.min(2400, Math.max(1900, result.effectiveRoomHeightMm - 150))
          : 2100,
      sillHeightMm: type === 'finestra' ? 900 : 0,
      swingInward: true,
    };

    onChange({ openings: [...existing, newOp] });
    setExpandedOp(id);
  };

  const handleUpdateOpening = (opId: string, patch: Partial<WallOpening>) => {
    onChange({
      openings: (room.openings || []).map((op) =>
        op.id === opId ? { ...op, ...patch } : op
      ),
    });
  };

  const handleDeleteOpening = (opId: string) => {
    onChange({
      openings: (room.openings || []).filter((op) => op.id !== opId),
    });
    if (expandedOpId === opId) setExpandedOp(null);
  };

  const obstacles = room.obstacles || [];
  const openings = room.openings || [];

  return (
    <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto overscroll-y-contain panel-scrollbar">
      {/* Room Identity & Geometry + Heights */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Dimensioni e Altezze Stanza</h3>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {result.areaNetM2.toFixed(2)} m² · Perim. {result.perimeterM.toFixed(2)} m
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Codice</label>
            <input
              type="text"
              value={room.code}
              onChange={(e) => onChange({ code: e.target.value })}
              className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Nome Stanza</label>
            <input
              type="text"
              value={room.name}
              onChange={(e) => onChange({ name: e.target.value })}
              className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Forma Stanza</label>
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded border border-slate-200">
            {(['rect', 'L', 'custom'] as RoomShape[]).map((sh) => (
              <button
                key={sh}
                type="button"
                onClick={() => {
                  if (sh === 'custom' && room.shape !== 'custom') {
                    onChange({
                      shape: 'custom',
                      customVertices: getDefaultCustomVerticesForRoom(room),
                      customWallBulges: getDefaultCustomBulgesForRoom(room),
                    });
                  } else {
                    onChange({ shape: sh });
                  }
                }}
                className={`py-1 text-xs font-medium rounded transition-colors ${
                  room.shape === sh
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {sh === 'rect' ? 'Rettangolare' : sh === 'L' ? 'Pianta a L' : 'Poligono'}
              </button>
            ))}
          </div>
        </div>

        {room.shape !== 'custom' ? (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Lunghezza Lx (mm)</label>
              {numInput(room.lengthMm, 1200, 30000, 100, (v) => onChange({ lengthMm: v }))}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Larghezza Ly (mm)</label>
              {numInput(room.widthMm, 1200, 30000, 100, (v) => onChange({ widthMm: v }))}
            </div>
          </div>
        ) : (
          (() => {
            const verts = ensureClockwiseVertices(getDefaultCustomVerticesForRoom(room));
            const bulges = [...getDefaultCustomBulgesForRoom(room)];
            while (bulges.length < verts.length) bulges.push(0);

            const updateVerts = (nextVerts: Point2D[], nextBulges: number[]) => {
              const minX = Math.min(...nextVerts.map((p) => p.x));
              const maxX = Math.max(...nextVerts.map((p) => p.x));
              const minY = Math.min(...nextVerts.map((p) => p.y));
              const maxY = Math.max(...nextVerts.map((p) => p.y));
              onChange({
                shape: 'custom',
                lengthMm: Math.max(1200, Math.round(maxX - minX)),
                widthMm: Math.max(1200, Math.round(maxY - minY)),
                customVertices: nextVerts,
                customWallBulges: nextBulges,
              });
            };

            const handleAddPolygonVertex = () => {
              let bestIdx = 0;
              let bestLen = -1;
              for (let i = 0; i < verts.length; i++) {
                const a = verts[i];
                const b = verts[(i + 1) % verts.length];
                const len = Math.hypot(b.x - a.x, b.y - a.y);
                if (len > bestLen) {
                  bestLen = len;
                  bestIdx = i;
                }
              }
              const a = verts[bestIdx];
              const b = verts[(bestIdx + 1) % verts.length];
              const mid: Point2D = {
                x: Math.round((a.x + b.x) / 2),
                y: Math.round((a.y + b.y) / 2),
              };
              const nextV = [
                ...verts.slice(0, bestIdx + 1),
                mid,
                ...verts.slice(bestIdx + 1),
              ];
              const nextB = [
                ...bulges.slice(0, bestIdx + 1),
                0,
                ...bulges.slice(bestIdx + 1),
              ];
              nextB[bestIdx] = 0;
              updateVerts(nextV, nextB);
            };

            return (
              <div className="pt-1 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Vertici Perimetro ({verts.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleAddPolygonVertex}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-slate-50 text-blue-700 border border-slate-200 rounded hover:bg-slate-100"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Vertice</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          shape: 'rect',
                          customVertices: undefined,
                          customWallBulges: undefined,
                        })
                      }
                      className="px-2 py-0.5 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100"
                    >
                      Rettangolo
                    </button>
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded divide-y divide-slate-100 bg-slate-50/50">
                  {verts.map((v, idx) => (
                    <div key={`pv-${idx}`} className="px-2 py-1.5 flex items-center gap-1.5">
                      <span className="w-6 text-[11px] font-mono font-semibold text-slate-600 shrink-0">
                        V{idx + 1}
                      </span>
                      <div className="flex-1">
                        {numInput(Math.round(v.x), 0, 30000, 50, (val) => {
                          const nextV = verts.map((pt, i) =>
                            i === idx ? { ...pt, x: Math.round(val) } : pt
                          );
                          updateVerts(nextV, bulges);
                        })}
                      </div>
                      <div className="flex-1">
                        {numInput(Math.round(v.y), 0, 30000, 50, (val) => {
                          const nextV = verts.map((pt, i) =>
                            i === idx ? { ...pt, y: Math.round(val) } : pt
                          );
                          updateVerts(nextV, bulges);
                        })}
                      </div>
                      {verts.length > 3 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextV = verts.filter((_, i) => i !== idx);
                            const nextB = bulges.filter((_, i) => i !== idx);
                            updateVerts(nextV, nextB);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          title={`Rimuovi V${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()
        )}

        {room.shape === 'L' && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ritaglio Lx (mm)</label>
                {numInput(room.cutLengthMm, 600, Math.max(600, room.lengthMm - 600), 100, (v) =>
                  onChange({ cutLengthMm: v })
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ritaglio Ly (mm)</label>
                {numInput(room.cutWidthMm, 600, Math.max(600, room.widthMm - 600), 100, (v) =>
                  onChange({ cutWidthMm: v })
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Posizione Rientranza</label>
              <select
                value={room.cutCorner}
                onChange={(e) => onChange({ cutCorner: e.target.value as CutCorner })}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              >
                <option value="top-right">Alto Destra</option>
                <option value="top-left">Alto Sinistra</option>
                <option value="bottom-right">Basso Destra</option>
                <option value="bottom-left">Basso Sinistra</option>
              </select>
            </div>
          </div>
        )}

        {/* Muri Esterni Curvi */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-slate-700">Muri Esterni Curvi</label>
            <span className="text-[11px] text-slate-500">
              {result.curvedWallSummaries.length > 0
                ? `${result.curvedWallSummaries.length} ${result.curvedWallSummaries.length === 1 ? 'parete curva' : 'pareti curve'}`
                : 'Seleziona parete o trascina nodo in 2D'}
            </span>
          </div>

          {room.shape === 'custom' ? (
            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded border border-slate-200">
              {geomInfo.wallSpecs.map((spec) => {
                const bulge = Math.round(spec.bulgeMm);
                const isActive = safeCustomEdgeIdx === spec.edgeIndex;
                return (
                  <button
                    key={spec.edgeIndex}
                    type="button"
                    onClick={() => setSelectedCustomEdgeIdx(spec.edgeIndex)}
                    className={`py-1 px-2 text-xs font-medium rounded transition-colors ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>L{spec.edgeIndex + 1}</span>
                    {bulge !== 0 && (
                      <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-blue-600 align-middle" />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-100 rounded border border-slate-200">
              {(
                [
                  { side: 'top', label: 'Nord' },
                  { side: 'right', label: 'Est' },
                  { side: 'bottom', label: 'Sud' },
                  { side: 'left', label: 'Ovest' },
                ] as Array<{ side: OuterWallSide; label: string }>
              ).map(({ side, label }) => {
                const bulge = Math.round(room.curvedWalls?.[side] || 0);
                const isActive = selectedOuterSide === side;
                return (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setSelectedOuterSide(side)}
                    className={`py-1 px-1 text-xs font-medium rounded transition-colors ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{label}</span>
                    {bulge !== 0 && (
                      <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-blue-600 align-middle" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {activeOuterSpec && (
            <div className="bg-slate-50/70 border border-slate-200 rounded p-2.5 space-y-2">
              <div className="grid grid-cols-2 gap-2 items-end">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Freccia Curva (mm)
                  </label>
                  {numInput(
                    Math.round(activeOuterSpec.bulgeMm),
                    -activeOuterSpec.maxInwardMm,
                    activeOuterSpec.maxOutwardMm,
                    50,
                    (v) =>
                      room.shape === 'custom'
                        ? handleSetCustomWallBulge(activeOuterSpec.edgeIndex, v)
                        : handleSetOuterWallBulge(selectedOuterSide, v)
                  )}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-600 leading-snug pb-1">
                  {Math.abs(activeOuterSpec.bulgeMm) >= 10 ? (
                    <>
                      <div>Arco {(activeOuterSpec.arcLengthMm / 1000).toFixed(2)} m</div>
                      <div>Raggio {(activeOuterSpec.radiusMm / 1000).toFixed(2)} m</div>
                    </>
                  ) : (
                    <div>Parete dritta ({(activeOuterSpec.chordMm / 1000).toFixed(2)} m)</div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {[0, 600, 1000, 1500, -500].map((val) => {
                  const clamped = Math.max(
                    -activeOuterSpec.maxInwardMm,
                    Math.min(activeOuterSpec.maxOutwardMm, val)
                  );
                  const currentVal = Math.round(activeOuterSpec.bulgeMm);
                  const isCurrent = (val === 0 && currentVal === 0) || (val !== 0 && currentVal === clamped);
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        room.shape === 'custom'
                          ? handleSetCustomWallBulge(activeOuterSpec.edgeIndex, clamped)
                          : handleSetOuterWallBulge(selectedOuterSide, clamped)
                      }
                      className={`px-2 py-0.5 text-[11px] font-mono rounded border ${
                        isCurrent
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {val === 0 ? 'Dritto' : val > 0 ? `+${clamped}` : `${clamped}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Heights: Altezza Stanza & Altezza Controsoffitto -> Plenum */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Altezza Stanza (mm)
              </label>
              {numInput(room.roomHeightMm, 2000, 9000, 50, (v) => {
                const clampedCeil = Math.min(room.ceilingHeightMm, v - 80);
                onChange({ roomHeightMm: v, ceilingHeightMm: clampedCeil });
              })}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alt. Controsoffitto (mm)
              </label>
              {numInput(room.ceilingHeightMm, 1800, Math.max(1800, room.roomHeightMm - 80), 50, (v) =>
                onChange({ ceilingHeightMm: v })
              )}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2 flex items-center justify-between text-xs">
            <span className="text-slate-600">Plenum calcolato (intercapedine):</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {result.effectivePlenumMm} mm · pendini ~{result.hangerCutLengthMm} mm
            </span>
          </div>
        </div>
      </div>

      {/* Obblighi e Vincoli della Stanza */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Obblighi, Vincoli e Abbassi</h3>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {obstacles.length} {obstacles.length === 1 ? 'elemento' : 'elementi'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {(
            [
              { type: 'colonna', shape: 'rect', label: 'Colonna' },
              { type: 'scala', shape: 'rect', label: 'Scala' },
              { type: 'scala', shape: 'round', label: 'Chiocciola' },
              { type: 'muro', shape: 'rect', label: 'Muro' },
              { type: 'muro', shape: 'round', label: 'Muro Curvo' },
              { type: 'rientranza', shape: 'rect', label: 'Rientranza' },
              { type: 'soppalco', shape: 'rect', label: 'Soppalco' },
              { type: 'abbasso', shape: 'rect', label: 'Abbasso' },
            ] as Array<{ type: ObstacleType; shape: ObstacleShape; label: string }>
          ).map((btn) => (
            <button
              key={`${btn.type}-${btn.shape}`}
              type="button"
              onClick={() => handleAddObstacle(btn.type, btn.shape)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3 shrink-0 text-blue-700" />
              <span>{btn.label}</span>
            </button>
          ))}
        </div>

        {obstacles.length === 0 ? (
          <div className="text-xs text-slate-500 py-1">
            Nessun vincolo inserito. Aggiungi colonne, scale (dritte o a chiocciola), muri (lineari o arrotondati), rientranze, soppalchi o abbassi.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-[11px] text-slate-500">
              Trascina muri, obblighi, maniglie e rotazione direttamente sulla pianta 2D oppure modifica qui.
            </div>
            <div className="border border-slate-200 rounded divide-y divide-slate-200">
              {obstacles.map((obs) => {
                const isOpen = expandedObsId === obs.id;
                const isRound =
                  (obs.type === 'colonna' || obs.type === 'scala') && obs.shape === 'round';
                const bMinXObs = Math.round(Math.min(0, geomInfo.bounds.minX));
                const bMaxXObs = Math.round(Math.max(room.lengthMm, geomInfo.bounds.maxX));
                const bMinYObs = Math.round(Math.min(0, geomInfo.bounds.minY));
                const bMaxYObs = Math.round(Math.max(room.widthMm, geomInfo.bounds.maxY));
                const maxSideRound = Math.max(100, Math.min(bMaxXObs - bMinXObs, bMaxYObs - bMinYObs));
                return (
                  <div key={obs.id} className="bg-white">
                    <div
                      className={`px-3 py-2 flex items-center justify-between gap-2 ${
                        isOpen ? 'bg-blue-50/50' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpanded(isOpen ? null : obs.id)}
                        className="flex-1 min-w-0 text-left flex items-center gap-2"
                      >
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 truncate">
                            {obs.label || OBSTACLE_TYPE_LABELS[obs.type]}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            {OBSTACLE_TYPE_LABELS[obs.type]} · {obs.widthMm}×{obs.depthMm} mm
                            {(obs.type === 'abbasso' || obs.type === 'soppalco') && obs.elevationMm
                              ? ` · H ${(obs.elevationMm / 1000).toFixed(2)} m`
                              : ''}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteObstacle(obs.id)}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                        title="Elimina vincolo"
                        aria-label="Elimina vincolo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {isOpen && (
                      <div className="px-3 pb-3 pt-2 border-t border-slate-100 bg-slate-50/60 space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                              Tipologia
                            </label>
                            <select
                              value={obs.type}
                              onChange={(e) => {
                                const nextType = e.target.value as ObstacleType;
                                handleUpdateObstacle(obs.id, {
                                  type: nextType,
                                  elevationMm:
                                    nextType === 'abbasso'
                                      ? Math.max(1850, result.effectiveCeilingHeightMm - 300)
                                      : nextType === 'soppalco'
                                      ? Math.max(1900, Math.min(result.effectiveCeilingHeightMm - 100, 2300))
                                      : obs.elevationMm,
                                });
                              }}
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                            >
                              {Object.entries(OBSTACLE_TYPE_LABELS).map(([val, lbl]) => (
                                <option key={val} value={val}>
                                  {lbl}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                              Etichetta
                            </label>
                            <input
                              type="text"
                              value={obs.label}
                              onChange={(e) => handleUpdateObstacle(obs.id, { label: e.target.value })}
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                            />
                          </div>
                        </div>

                        {(() => {
                          const bMinX = Math.round(Math.min(0, geomInfo.bounds.minX));
                          const bMaxX = Math.round(Math.max(room.lengthMm, geomInfo.bounds.maxX));
                          const bMinY = Math.round(Math.min(0, geomInfo.bounds.minY));
                          const bMaxY = Math.round(Math.max(room.widthMm, geomInfo.bounds.maxY));
                          const spanX = Math.max(100, bMaxX - bMinX);
                          const spanY = Math.max(100, bMaxY - bMinY);
                          return (
                            <>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                                    Pos. X (mm)
                                  </label>
                                  {numInput(obs.xMm, bMinX, Math.max(bMinX, bMaxX - obs.widthMm), 10, (v) =>
                                    handleUpdateObstacle(obs.id, { xMm: Math.round(v) })
                                  )}
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                                    Pos. Y (mm)
                                  </label>
                                  {numInput(obs.yMm, bMinY, Math.max(bMinY, bMaxY - obs.depthMm), 10, (v) =>
                                    handleUpdateObstacle(obs.id, { yMm: Math.round(v) })
                                  )}
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                                    {isRound ? 'Diametro (mm)' : 'Larghezza X (mm)'}
                                  </label>
                                  {numInput(
                                    obs.widthMm,
                                    40,
                                    isRound ? maxSideRound : spanX,
                                    10,
                                    (v) => {
                                      const nextW = Math.round(v);
                                      if (isRound) {
                                        handleUpdateObstacle(obs.id, {
                                          widthMm: nextW,
                                          depthMm: nextW,
                                          xMm: Math.max(bMinX, Math.min(obs.xMm, Math.max(bMinX, bMaxX - nextW))),
                                          yMm: Math.max(bMinY, Math.min(obs.yMm, Math.max(bMinY, bMaxY - nextW))),
                                        });
                                      } else {
                                        handleUpdateObstacle(obs.id, {
                                          widthMm: nextW,
                                          xMm: Math.max(bMinX, Math.min(obs.xMm, Math.max(bMinX, bMaxX - nextW))),
                                        });
                                      }
                                    }
                                  )}
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                                    Profondità Y (mm)
                                  </label>
                                  {numInput(
                                    obs.depthMm,
                                    40,
                                    isRound ? maxSideRound : spanY,
                                    10,
                                    (v) => {
                                      const nextD = Math.round(v);
                                      if (isRound) {
                                        handleUpdateObstacle(obs.id, {
                                          widthMm: nextD,
                                          depthMm: nextD,
                                          xMm: Math.max(bMinX, Math.min(obs.xMm, Math.max(bMinX, bMaxX - nextD))),
                                          yMm: Math.max(bMinY, Math.min(obs.yMm, Math.max(bMinY, bMaxY - nextD))),
                                        });
                                      } else {
                                        handleUpdateObstacle(obs.id, {
                                          depthMm: nextD,
                                          yMm: Math.max(bMinY, Math.min(obs.yMm, Math.max(bMinY, bMaxY - nextD))),
                                        });
                                      }
                                    }
                                  )}
                                </div>
                              </div>
                            </>
                          );
                        })()}

                      {(obs.type === 'colonna' || obs.type === 'scala' || obs.type === 'muro') && (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                            {obs.type === 'colonna'
                              ? 'Sezione Colonna'
                              : obs.type === 'scala'
                              ? 'Tipologia Scala'
                              : 'Geometria Muro'}
                          </label>
                          <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded border border-slate-200">
                            {(['rect', 'round'] as ObstacleShape[]).map((sh) => (
                              <button
                                key={sh}
                                type="button"
                                onClick={() => {
                                  if (obs.type === 'muro') {
                                    const bMinX = Math.round(Math.min(0, geomInfo.bounds.minX));
                                    const bMaxX = Math.round(Math.max(room.lengthMm, geomInfo.bounds.maxX));
                                    const bMinY = Math.round(Math.min(0, geomInfo.bounds.minY));
                                    const bMaxY = Math.round(Math.max(room.widthMm, geomInfo.bounds.maxY));
                                    const spanX = Math.max(100, bMaxX - bMinX);
                                    const spanY = Math.max(100, bMaxY - bMinY);
                                    const nextW = sh === 'round' ? Math.min(spanX, Math.max(obs.widthMm, 1600)) : obs.widthMm;
                                    const nextD = sh === 'round' ? Math.min(spanY, Math.max(obs.depthMm, 700)) : obs.depthMm;
                                    handleUpdateObstacle(obs.id, {
                                      shape: sh,
                                      widthMm: nextW,
                                      depthMm: nextD,
                                      xMm: Math.max(bMinX, Math.min(obs.xMm, Math.max(bMinX, bMaxX - nextW))),
                                      yMm: Math.max(bMinY, Math.min(obs.yMm, Math.max(bMinY, bMaxY - nextD))),
                                      wallThicknessMm: obs.wallThicknessMm ?? 150,
                                    });
                                  } else {
                                    handleUpdateObstacle(obs.id, {
                                      shape: sh,
                                      depthMm: sh === 'round' ? obs.widthMm : obs.depthMm,
                                    });
                                  }
                                }}
                                className={`py-1 text-xs font-medium rounded transition-colors ${
                                  (obs.shape || 'rect') === sh
                                    ? 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {obs.type === 'colonna'
                                  ? sh === 'rect'
                                    ? 'Rettangolare'
                                    : 'Circolare'
                                  : obs.type === 'scala'
                                  ? sh === 'rect'
                                    ? 'Rettilinea'
                                    : 'A Chiocciola'
                                  : sh === 'rect'
                                  ? 'Lineare'
                                  : 'Arrotondato'}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {obs.type === 'muro' && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                                Rotazione (°)
                              </label>
                              {numInput(obs.rotationDeg || 0, -180, 180, 5, (v) =>
                                handleUpdateObstacle(obs.id, { rotationDeg: Math.round(v) })
                              )}
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                                Spessore Muro (mm)
                              </label>
                              {obs.shape === 'round'
                                ? numInput(obs.wallThicknessMm ?? 150, 50, 500, 10, (v) =>
                                    handleUpdateObstacle(obs.id, { wallThicknessMm: Math.round(v) })
                                  )
                                : numInput(
                                    obs.widthMm >= obs.depthMm ? obs.depthMm : obs.widthMm,
                                    50,
                                    500,
                                    10,
                                    (v) => {
                                      const t = Math.round(v);
                                      if (obs.widthMm >= obs.depthMm) {
                                        handleUpdateObstacle(obs.id, {
                                          depthMm: t,
                                          wallThicknessMm: t,
                                        });
                                      } else {
                                        handleUpdateObstacle(obs.id, {
                                          widthMm: t,
                                          wallThicknessMm: t,
                                        });
                                      }
                                    }
                                  )}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {[0, 45, 90, 180, -90].map((deg) => (
                              <button
                                key={deg}
                                type="button"
                                onClick={() => handleUpdateObstacle(obs.id, { rotationDeg: deg })}
                                className={`px-2 py-0.5 text-[11px] font-mono rounded border ${
                                  (obs.rotationDeg || 0) === deg
                                    ? 'bg-blue-700 text-white border-blue-700'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {deg}°
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {obs.type === 'soppalco' && (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                            Quota Calpestio Soppalco H (mm)
                          </label>
                          {numInput(
                            obs.elevationMm ?? 2300,
                            1800,
                            Math.max(1900, result.effectiveRoomHeightMm - 600),
                            50,
                            (v) => handleUpdateObstacle(obs.id, { elevationMm: v })
                          )}
                        </div>
                      )}

                      {obs.type === 'abbasso' && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                                Altezza Finita Ribasso (mm)
                              </label>
                              {numInput(
                                obs.elevationMm ?? Math.max(1850, result.effectiveCeilingHeightMm - 300),
                                1800,
                                Math.max(1800, result.effectiveCeilingHeightMm - 60),
                                50,
                                (v) => handleUpdateObstacle(obs.id, { elevationMm: v })
                              )}
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                                Tipologia Ribasso
                              </label>
                              <select
                                value={obs.abbassoMode || 'controsoffitto'}
                                onChange={(e) =>
                                  handleUpdateObstacle(obs.id, {
                                    abbassoMode: e.target.value as AbbassoMode,
                                  })
                                }
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                              >
                                <option value="controsoffitto">Controsoffitto 60×60</option>
                                <option value="chiuso">Veletta / Cassonetto chiuso</option>
                              </select>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateObstacle(obs.id, {
                                  xMm: Math.max(0, Math.round((room.lengthMm - obs.widthMm) / 2)),
                                  yMm: Math.max(0, Math.round((room.widthMm - obs.depthMm) / 2)),
                                })
                              }
                              className="px-2 py-0.5 text-[11px] font-medium bg-white text-slate-700 border border-slate-200 rounded hover:bg-slate-100"
                            >
                              Centra
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateObstacle(obs.id, { xMm: 0, yMm: 0 })}
                              className="px-2 py-0.5 text-[11px] font-medium bg-white text-slate-700 border border-slate-200 rounded hover:bg-slate-100"
                            >
                              Nord-Ovest
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateObstacle(obs.id, {
                                  xMm: 0,
                                  yMm: Math.max(0, room.widthMm - obs.depthMm),
                                })
                              }
                              className="px-2 py-0.5 text-[11px] font-medium bg-white text-slate-700 border border-slate-200 rounded hover:bg-slate-100"
                            >
                              Parete Sud
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateObstacle(obs.id, {
                                  xMm: 0,
                                  widthMm: room.lengthMm,
                                })
                              }
                              className="px-2 py-0.5 text-[11px] font-medium bg-white text-slate-700 border border-slate-200 rounded hover:bg-slate-100"
                            >
                              Tutta Larghezza
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            </div>
          </div>
        )}

        {(result.areaExcludedM2 > 0.01 || result.droppedAreaM2 > 0.01) && (
          <div className="text-[11px] font-mono tabular-nums text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
            {result.areaExcludedM2 > 0.01 && (
              <span>Esclusi da posa: -{result.areaExcludedM2.toFixed(2)} m²</span>
            )}
            {result.droppedAreaM2 > 0.01 && (
              <span>Abbassi 60×60: {result.droppedAreaM2.toFixed(2)} m²</span>
            )}
          </div>
        )}
      </div>

      {/* Infissi perimetrali (porte, finestre, saracinesche garage) */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Porte, Finestre e Saracinesche</h3>
          <span className="font-mono tabular-nums text-xs text-slate-500">
            {openings.length} {openings.length === 1 ? 'infisso' : 'infissi'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { type: 'porta', label: 'Porta' },
              { type: 'porta-doppia', label: 'Porta 2 Ante' },
              { type: 'finestra', label: 'Finestra' },
              { type: 'saracinesca', label: 'Saracinesca Garage' },
            ] as Array<{ type: WallOpeningType; label: string }>
          ).map((btn) => (
            <button
              key={btn.type}
              type="button"
              onClick={() => handleAddOpening(btn.type)}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3 shrink-0 text-sky-700" />
              <span>{btn.label}</span>
            </button>
          ))}
        </div>

        {openings.length === 0 ? (
          <div className="text-xs text-slate-500 py-0.5">
            Nessun infisso inserito. Aggiungi porte, finestre o saracinesche garage e trascinali su qualsiasi parete in 2D.
          </div>
        ) : (
          <div className="border border-slate-200 rounded divide-y divide-slate-200">
            {openings.map((op) => {
              const isOpen = expandedOpId === op.id;
              const wallSpec =
                (op.edgeIndex !== undefined
                  ? geomInfo.wallSpecs.find((w) => w.edgeIndex === op.edgeIndex)
                  : undefined) ||
                geomInfo.wallSpecs.find((w) => w.side === op.side) ||
                geomInfo.wallSpecs[0];
              const wallMaxSpan = wallSpec
                ? Math.max(600, Math.round(Math.abs(wallSpec.bulgeMm) >= 10 ? wallSpec.arcLengthMm : wallSpec.chordMm))
                : room.lengthMm;
              const sideLabel =
                op.side === 'top' ? 'Nord' : op.side === 'right' ? 'Est' : op.side === 'bottom' ? 'Sud' : 'Ovest';
              const displayWallName =
                room.shape === 'custom' && wallSpec
                  ? `Lato ${wallSpec.edgeIndex + 1} (${sideLabel})`
                  : `Parete ${sideLabel}`;

              return (
                <div key={op.id} className="bg-white">
                  <div className={`px-3 py-2 flex items-center justify-between gap-2 ${isOpen ? 'bg-sky-50/60' : ''}`}>
                    <button
                      type="button"
                      onClick={() => setExpandedOp(isOpen ? null : op.id)}
                      className="flex-1 min-w-0 text-left flex items-center gap-2"
                    >
                      {isOpen ? (
                        <ChevronUp className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 truncate">{op.label}</div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">
                          {displayWallName} · {op.widthMm}×{op.heightMm} mm
                          {op.type === 'finestra' ? ` · dav. ${op.sillHeightMm} mm` : ''}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteOpening(op.id)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded"
                      title="Elimina apertura"
                      aria-label="Elimina apertura"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-2 border-t border-slate-100 bg-slate-50/60 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Parete</label>
                          {room.shape === 'custom' ? (
                            <select
                              value={String(wallSpec?.edgeIndex ?? 0)}
                              onChange={(e) => {
                                const nextEdgeIdx = Number(e.target.value);
                                const nextSpec = geomInfo.wallSpecs.find((w) => w.edgeIndex === nextEdgeIdx);
                                if (!nextSpec) return;
                                const nextSpan = Math.max(
                                  600,
                                  Math.round(
                                    Math.abs(nextSpec.bulgeMm) >= 10
                                      ? nextSpec.arcLengthMm
                                      : nextSpec.chordMm
                                  )
                                );
                                const nextW = Math.min(op.widthMm, nextSpan - 100);
                                handleUpdateOpening(op.id, {
                                  side: nextSpec.side,
                                  edgeIndex: nextSpec.edgeIndex,
                                  widthMm: Math.max(400, nextW),
                                  offsetMm: Math.min(op.offsetMm, Math.max(0, nextSpan - nextW)),
                                });
                              }}
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                            >
                              {geomInfo.wallSpecs.map((w) => {
                                const sLbl =
                                  w.side === 'top' ? 'Nord' : w.side === 'right' ? 'Est' : w.side === 'bottom' ? 'Sud' : 'Ovest';
                                const spanM = (Math.abs(w.bulgeMm) >= 10 ? w.arcLengthMm : w.chordMm) / 1000;
                                return (
                                  <option key={w.edgeIndex} value={String(w.edgeIndex)}>
                                    Lato {w.edgeIndex + 1} ({sLbl} · {spanM.toFixed(2)} m)
                                  </option>
                                );
                              })}
                            </select>
                          ) : (
                            <select
                              value={op.side}
                              onChange={(e) => {
                                const nextSide = e.target.value as OuterWallSide;
                                const nextSpec = geomInfo.wallSpecs.find((w) => w.side === nextSide);
                                const nextSpan = nextSpec
                                  ? Math.max(600, Math.round(Math.abs(nextSpec.bulgeMm) >= 10 ? nextSpec.arcLengthMm : nextSpec.chordMm))
                                  : room.lengthMm;
                                const nextW = Math.min(op.widthMm, nextSpan - 100);
                                handleUpdateOpening(op.id, {
                                  side: nextSide,
                                  edgeIndex: undefined,
                                  widthMm: Math.max(400, nextW),
                                  offsetMm: Math.min(op.offsetMm, Math.max(0, nextSpan - nextW)),
                                });
                              }}
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                            >
                              <option value="top">Nord (alto)</option>
                              <option value="right">Est (destra)</option>
                              <option value="bottom">Sud (basso)</option>
                              <option value="left">Ovest (sinistra)</option>
                            </select>
                          )}
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">Etichetta</label>
                          <input
                            type="text"
                            value={op.label}
                            onChange={(e) => handleUpdateOpening(op.id, { label: e.target.value })}
                            className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                            Distanza da spigolo (mm)
                          </label>
                          {numInput(op.offsetMm, 0, Math.max(0, wallMaxSpan - op.widthMm), 50, (v) =>
                            handleUpdateOpening(op.id, { offsetMm: Math.round(v) })
                          )}
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                            Larghezza L (mm)
                          </label>
                          {numInput(op.widthMm, 400, Math.max(500, wallMaxSpan - 100), 50, (v) => {
                            const nextW = Math.round(v);
                            handleUpdateOpening(op.id, {
                              widthMm: nextW,
                              offsetMm: Math.min(op.offsetMm, Math.max(0, wallMaxSpan - nextW)),
                            });
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                            Altezza H (mm)
                          </label>
                          {numInput(
                            op.heightMm,
                            500,
                            op.type === 'saracinesca'
                              ? Math.max(1200, result.effectiveRoomHeightMm - 50)
                              : Math.max(600, result.effectiveRoomHeightMm - 100),
                            50,
                            (v) => handleUpdateOpening(op.id, { heightMm: Math.round(v) })
                          )}
                        </div>
                        {op.type === 'finestra' ? (
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                              Davanzale (mm)
                            </label>
                            {numInput(op.sillHeightMm, 0, 1800, 50, (v) =>
                              handleUpdateOpening(op.id, { sillHeightMm: Math.round(v) })
                            )}
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                              {op.type === 'saracinesca' ? 'Cassonetto / Guide' : 'Apertura anta'}
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateOpening(op.id, { swingInward: op.swingInward === false })
                              }
                              className="w-full px-2 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded hover:bg-slate-100 text-slate-700"
                            >
                              {op.type === 'saracinesca'
                                ? op.swingInward === false
                                  ? 'Esterno parete'
                                  : 'Interno garage'
                                : op.swingInward === false
                                ? 'Verso esterno'
                                : 'Verso interno'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Automatic Framing & Orientation */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Orditura Automatica</h3>
          <button
            type="button"
            onClick={onApplyAutoFraming}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3" />
            <span>Calcola Orditura</span>
          </button>
        </div>

        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="text-xs text-slate-700">
            Inserimento automatico orditure e pendini da altezze
          </span>
          <input
            type="checkbox"
            checked={room.autoFraming}
            onChange={(e) => {
              if (e.target.checked) {
                onApplyAutoFraming();
              } else {
                onChange({ autoFraming: false });
              }
            }}
            className="w-4 h-4 accent-blue-700 rounded border-slate-300"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Orditura Primaria</label>
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded border border-slate-200">
              {([0, 90] as GridOrientation[]).map((ori) => (
                <button
                  key={ori}
                  type="button"
                  onClick={() => onChange({ orientation: ori, autoFraming: false })}
                  className={`py-1 text-xs font-medium rounded transition-colors ${
                    room.orientation === ori
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ori === 0 ? 'Orizz. (0°)' : 'Vert. (90°)'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Centratura Griglia</label>
            <select
              value={room.alignment}
              onChange={(e) =>
                onChange({ alignment: e.target.value as GridAlignment, autoFraming: false })
              }
              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
            >
              <option value="centered">Centrata simmetrica</option>
              <option value="centered-offset">Centrata +300 mm</option>
              <option value="corner">Partenza da spigolo</option>
            </select>
          </div>
        </div>
      </div>

      {/* Corpi Incassati Posizionati & Sospensioni Indipendenti */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Corpi Incassati ({room.fixtures.length})
          </h3>
          {result.independentFixtureCount > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
              {result.independentFixtureCount} a solaio
            </span>
          )}
        </div>
        {room.fixtures.length === 0 ? (
          <div className="text-xs text-slate-500">
            Usa gli strumenti nella barra CAD 2D (Plafoniera, Diffusore, Botola, Carico) per inserire corpi nei moduli 60×60.
          </div>
        ) : (
          <div className="border border-slate-200 rounded divide-y divide-slate-200 max-h-52 overflow-y-auto">
            {room.fixtures.map((fix) => {
              const meta = FIXTURE_CATALOG[fix.type];
              return (
                <div
                  key={`${fix.row}-${fix.col}`}
                  className="px-2.5 py-1.5 bg-white flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      {meta.label}{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        ({meta.weightKg} kg)
                      </span>
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-slate-500">
                      Modulo R{fix.row + 1}·C{fix.col + 1}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label
                      className="inline-flex items-center gap-1 cursor-pointer text-[11px] text-slate-700"
                      title="Sospendi il corpo direttamente a solaio con catene/tiranti dedicati escludendo il peso dal profilo a T"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(fix.independentSuspension)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          onChange({
                            fixtures: room.fixtures.map((f) =>
                              f.row === fix.row && f.col === fix.col
                                ? { ...f, independentSuspension: checked }
                                : f
                            ),
                          });
                        }}
                        className="w-3.5 h-3.5 accent-emerald-700 rounded border-slate-300"
                      />
                      <span>Sosp. ind.</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          fixtures: room.fixtures.filter(
                            (f) => !(f.row === fix.row && f.col === fix.col)
                          ),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-red-600 rounded"
                      title="Rimuovi corpo"
                      aria-label="Rimuovi corpo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pannelli, Profili & Sospensioni */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Pannelli, Profili e Sospensioni</h3>
          {onOpenArticles && (
            <button
              type="button"
              onClick={onOpenArticles}
              className="text-[11px] font-medium text-blue-700 hover:text-blue-900 underline whitespace-nowrap"
            >
              Gestisci Articoli
            </button>
          )}
        </div>

        <div
          className={`px-2.5 py-1.5 rounded border text-[11px] flex items-center justify-between gap-2 ${
            room.autoFraming
              ? 'bg-blue-50/70 border-blue-200 text-blue-800'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          <span>
            {room.autoFraming
              ? 'Orditura compatibile automatica attiva (modificabile sotto)'
              : 'Orditura impostata manualmente'}
          </span>
          {!room.autoFraming && (
            <button
              type="button"
              onClick={onApplyAutoFraming}
              className="font-semibold text-blue-700 hover:text-blue-900 underline whitespace-nowrap"
            >
              Ripristina compatibile
            </button>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Tipologia Pannello 60×60 ({catalog.panels.length})
          </label>
          {catalog.panels.length === 0 ? (
            <div className="px-2.5 py-2 text-xs bg-amber-50 border border-amber-200 rounded text-amber-800">
              Nessun pannello presente in catalogo. Inserisci un pannello dal menu Articoli.
            </div>
          ) : (
            <>
              <select
                value={catalog.panels.some((p) => p.id === room.panelTypeId) ? room.panelTypeId : result.resolvedPanel.id}
                onChange={(e) => {
                  const chosen = catalog.panels.find((p) => p.id === e.target.value);
                  onChange({
                    panelTypeId: e.target.value,
                    customPanelWeightKgM2: chosen ? chosen.weightKgM2 : room.customPanelWeightKgM2,
                  });
                }}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              >
                {catalog.panels.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.sku}] {p.name} ({p.weightKgM2.toFixed(1)} kg/m²)
                  </option>
                ))}
              </select>
              <div className="mt-1 text-[11px] text-slate-500 font-mono">
                {result.resolvedPanel.sku} · {result.resolvedPanel.edgeType || 'Lay-on'} · {result.resolvedPanel.thicknessMm} mm ·{' '}
                {result.resolvedPanel.fireClass || '—'} · {result.resolvedPanel.humidityResistance || '—'}
                {typeof result.resolvedPanel.acousticAlphaW === 'number'
                  ? ` · αw ${result.resolvedPanel.acousticAlphaW.toFixed(2)}`
                  : ''}{' '}
                · {result.resolvedPanel.packTiles} pz/conf
              </div>
            </>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Sistema Orditura Akifix Ceiling ({catalog.profiles.length})
          </label>
          {catalog.profiles.length === 0 ? (
            <div className="px-2.5 py-2 text-xs bg-amber-50 border border-amber-200 rounded text-amber-800">
              Nessun profilo a T in catalogo. Inserisci una serie dal menu Articoli.
            </div>
          ) : (
            <>
              <select
                value={
                  catalog.profiles.some((pr) => pr.id === room.profileSystemId)
                    ? room.profileSystemId
                    : result.resolvedProfile.id
                }
                onChange={(e) => onChange({ profileSystemId: e.target.value, autoFraming: false })}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              >
                {catalog.profiles.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name} (max {pr.maxLoadKgM2At1200} kg/m²)
                  </option>
                ))}
              </select>
              <div className="mt-1 text-[11px] text-slate-500 font-mono">
                {result.resolvedProfile.mainSku} / {result.resolvedProfile.cross1200Sku} /{' '}
                {result.resolvedProfile.cross600Sku} · Ala {result.resolvedProfile.faceWidthMm}×
                {result.resolvedProfile.mainHeightMm} mm
              </div>
              {(() => {
                const compatWarn = getPanelProfileCompatibilityWarning(
                  result.resolvedPanel,
                  result.resolvedProfile
                );
                if (!compatWarn) return null;
                return (
                  <div className="mt-1.5 px-2 py-1 text-[11px] bg-amber-50 border border-amber-200 rounded text-amber-900">
                    {compatWarn}
                  </div>
                );
              })()}
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Passo Pendini (mm)</label>
            <select
              value={room.hangerSpacingMm}
              onChange={(e) =>
                onChange({ hangerSpacingMm: Number(e.target.value), autoFraming: false })
              }
              className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
            >
              <option value={600}>600 mm</option>
              <option value={900}>900 mm</option>
              <option value={1000}>1000 mm</option>
              <option value={1200}>1200 mm</option>
              <option value={1500}>1500 mm</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Margine Sicurezza</label>
            <select
              value={room.safetyFactor}
              onChange={(e) => onChange({ safetyFactor: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
            >
              <option value={1.3}>Standard (×1,3)</option>
              <option value={1.5}>Consigliato (×1,5)</option>
              <option value={2.0}>Prudenziale (×2,0)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Tipo Pendino ({catalog.hangers.length})
            </label>
            {catalog.hangers.length === 0 ? (
              <div className="px-2 py-1.5 text-[11px] bg-amber-50 border border-amber-200 rounded text-amber-800">
                Nessun pendino in catalogo
              </div>
            ) : (
              <select
                value={
                  catalog.hangers.some((h) => h.id === room.hangerTypeId)
                    ? room.hangerTypeId
                    : result.resolvedHanger.id
                }
                onChange={(e) =>
                  onChange({ hangerTypeId: e.target.value, autoFraming: false })
                }
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              >
                {catalog.hangers.map((h) => (
                  <option key={h.id} value={h.id}>
                    [{h.sku}] {h.name} ({h.capacityKg} kg)
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Fissaggio a Solaio ({catalog.anchors.length})
            </label>
            {catalog.anchors.length === 0 ? (
              <div className="px-2 py-1.5 text-[11px] bg-amber-50 border border-amber-200 rounded text-amber-800">
                Nessun tassello in catalogo
              </div>
            ) : (
              <select
                value={
                  catalog.anchors.some((a) => a.id === room.anchorTypeId)
                    ? room.anchorTypeId
                    : result.resolvedAnchor.id
                }
                onChange={(e) => onChange({ anchorTypeId: e.target.value, autoFraming: false })}
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              >
                {catalog.anchors.map((a) => (
                  <option key={a.id} value={a.id}>
                    [{a.sku}] {a.name} ({a.capacityKg} kg)
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Cornice Perimetrale ({catalog.wallAngles.length})
          </label>
          {catalog.wallAngles.length === 0 ? (
            <div className="px-2.5 py-1.5 text-xs bg-amber-50 border border-amber-200 rounded text-amber-800">
              Nessun profilo perimetrale in catalogo.
            </div>
          ) : (
            <select
              value={
                room.wallAngleId && catalog.wallAngles.some((w) => w.id === room.wallAngleId)
                  ? room.wallAngleId
                  : result.resolvedWallAngle.id
              }
              onChange={(e) => {
                const chosen = catalog.wallAngles.find((w) => w.id === e.target.value);
                onChange({
                  wallAngleId: e.target.value,
                  wallAngleWidthMm: chosen ? chosen.faceWidthMm : room.wallAngleWidthMm,
                  autoFraming: false,
                });
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
            >
              {catalog.wallAngles.map((w) => (
                <option key={w.id} value={w.id}>
                  [{w.sku}] {w.name} ({w.faceWidthMm}×{w.heightMm} mm · L {w.lengthMm})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Carichi Extra e Sfrido */}
      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Isolante (kg/m²)</label>
            {numInput(room.additionalLoadKgM2, 0, 25, 0.5, (v) =>
              onChange({ additionalLoadKgM2: v })
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Sfrido (%)</label>
            {numInput(room.wastePercent, 0, 25, 1, (v) => onChange({ wastePercent: v }))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
          <span className="text-xs font-medium text-slate-700">
            Rinforzi laterali anti-oscillazione (45°)
          </span>
          <input
            type="checkbox"
            checked={room.stabilityBracingEnabled}
            onChange={(e) =>
              onChange({ stabilityBracingEnabled: e.target.checked, autoFraming: false })
            }
            className="w-4 h-4 accent-blue-700 rounded border-slate-300"
          />
        </label>
      </div>
    </div>
  );
};
