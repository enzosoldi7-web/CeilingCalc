import React, { useEffect, useState } from 'react';
import { FIXTURE_CATALOG } from '../engine/catalog';
import { getObstacleWorldAabb } from '../engine/obstacleGeometry';
import { buildRoomGeometry, evaluateWallOpeningPlacement } from '../engine/roomGeometry';
import { RoomConfig, StructuralResult } from '../types/ceiling';

interface VerticalSectionSvgProps {
  room: RoomConfig;
  result: StructuralResult;
  printMode?: boolean;
}

export const VerticalSectionSvg: React.FC<VerticalSectionSvgProps> = ({
  room,
  result,
  printMode = false,
}) => {
  const [axis, setAxis] = useState<'x' | 'y'>('x');
  const [sliceCoordOverride, setSliceCoordOverride] = useState<number | null>(null);

  useEffect(() => {
    setSliceCoordOverride(null);
  }, [room.id, axis]);

  const geom = buildRoomGeometry(room, 28);
  const { minX, maxX, minY, maxY } = geom.bounds;
  const Lx = Math.max(600, room.lengthMm);
  const Ly = Math.max(600, room.widthMm);
  const span = axis === 'x' ? Math.max(1200, maxX - minX) : Math.max(1200, maxY - minY);
  const startCoord = axis === 'x' ? minX : minY;
  const perpMin = axis === 'x' ? minY : minX;
  const perpMax = axis === 'x' ? maxY : maxX;
  const defaultSlice = (perpMin + perpMax) / 2;
  const sliceCenter =
    sliceCoordOverride !== null
      ? Math.max(perpMin + 50, Math.min(perpMax - 50, sliceCoordOverride))
      : defaultSlice;

  const roomH = result.effectiveRoomHeightMm;
  const ceilH = result.effectiveCeilingHeightMm;
  const profile = result.resolvedProfile;

  // Filter cells intersecting the active slice plane
  const sliceCells = result.cells.filter((cell) => {
    const cStart = axis === 'x' ? cell.yMm : cell.xMm;
    const cEnd = cStart + 600;
    return sliceCenter >= cStart - 50 && sliceCenter <= cEnd + 50;
  });

  // Deduplicate by horizontal coordinate bucket along the section
  const cellColumns = new Map<number, (typeof sliceCells)[number]>();
  for (const c of sliceCells) {
    const k = Math.round(axis === 'x' ? c.xMm : c.yMm);
    const existing = cellColumns.get(k);
    if (!existing || c.ceilingHeightMm < existing.ceilingHeightMm) {
      cellColumns.set(k, c);
    }
  }
  const sectionCells = Array.from(cellColumns.values()).sort((a, b) =>
    axis === 'x' ? a.xMm - b.xMm : a.yMm - b.yMm
  );

  // Filter hangers on the closest primary runner line matching the cut plane
  const runnerTol = (room.mainRunnerSpacingMm || 1200) * 0.55;
  const hangerWithDist = result.hangers.map((h) => ({
    h,
    d: Math.abs((axis === 'x' ? h.y : h.x) - sliceCenter),
  }));
  const minHangerDist =
    hangerWithDist.length > 0 ? Math.min(...hangerWithDist.map((item) => item.d)) : Infinity;
  const hangerCandidates = hangerWithDist
    .filter((item) => item.d <= runnerTol && item.d <= minHangerDist + 80)
    .map((item) => item.h);
  const uniqueHangerPos = new Map<number, { pos: number; ceilH: number; cutMm: number }>();
  for (const h of hangerCandidates) {
    const pos = Math.round(((axis === 'x' ? h.x : h.y) - startCoord) / 50) * 50;
    const existing = uniqueHangerPos.get(pos);
    if (!existing || h.ceilingHeightMm < existing.ceilH) {
      uniqueHangerPos.set(pos, {
        pos,
        ceilH: h.ceilingHeightMm,
        cutMm: h.cutLengthMm,
      });
    }
  }
  const sectionHangers = Array.from(uniqueHangerPos.values()).sort((a, b) => a.pos - b.pos);

  // Obstacles intersecting the cut plane (using true rotated/curved world AABB)
  const sectionObstacles = (room.obstacles || [])
    .filter((obs) => obs.type !== 'abbasso')
    .map((obs) => ({
      obs,
      aabb: getObstacleWorldAabb(obs, Lx, Ly, geom.bounds),
    }))
    .filter(({ aabb }) => {
      const oStart = axis === 'x' ? aabb.y1 : aabb.x1;
      const oEnd = axis === 'x' ? aabb.y2 : aabb.x2;
      return sliceCenter >= oStart - 60 && sliceCenter <= oEnd + 60;
    });

  // Openings geometrically intersected by the cut plane
  const sectionOpenings = (room.openings || [])
    .map((op) => ({ op, pl: evaluateWallOpeningPlacement(geom, op) }))
    .filter((item): item is { op: NonNullable<RoomConfig['openings']>[number]; pl: NonNullable<ReturnType<typeof evaluateWallOpeningPlacement>> } => {
      if (!item.pl) return false;
      const { start, end } = item.pl;
      if (axis === 'x') {
        if (Math.abs(end.y - start.y) < 120) return false;
        const oMin = Math.min(start.y, end.y);
        const oMax = Math.max(start.y, end.y);
        return sliceCenter >= oMin - 40 && sliceCenter <= oMax + 40;
      } else {
        if (Math.abs(end.x - start.x) < 120) return false;
        const oMin = Math.min(start.x, end.x);
        const oMax = Math.max(start.x, end.x);
        return sliceCenter >= oMin - 40 && sliceCenter <= oMax + 40;
      }
    });

  const padLeft = 780;
  const padRight = 720;
  const padTop = 360;
  const padBottom = 420;
  const slabThick = 240;
  const wallThick = 180;

  const vbMinX = -padLeft;
  const vbMinY = -(roomH + slabThick + padTop);
  const vbWidth = span + padLeft + padRight;
  const vbHeight = roomH + slabThick + padTop + padBottom;

  // Y in SVG is inverted (0 = floor, -roomH = soffit)
  const yFloor = 0;
  const ySoffit = -roomH;
  const yMainCeil = -ceilH;

  return (
    <div
      className={
        printMode
          ? 'bg-white border border-slate-300 rounded overflow-hidden'
          : 'bg-white border border-slate-200 rounded-lg overflow-hidden'
      }
    >
      {!printMode && (
        <div className="border-b border-slate-200 bg-slate-50/70 px-3 py-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Sezione Verticale Architettonica
              </span>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Solaio {(roomH / 1000).toFixed(2)} m · Controsoffitto {(ceilH / 1000).toFixed(2)} m · Plenum{' '}
                {result.effectivePlenumMm} mm
              </span>
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 border border-slate-200 rounded text-xs">
              <button
                type="button"
                onClick={() => setAxis('x')}
                className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                  axis === 'x' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sezione A-A (asse X · {((maxX - minX) / 1000).toFixed(2)} m)
              </button>
              <button
                type="button"
                onClick={() => setAxis('y')}
                className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                  axis === 'y' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sezione B-B (asse Y · {((maxY - minY) / 1000).toFixed(2)} m)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-600">
            <span className="font-medium whitespace-nowrap">
              Piano taglio ({axis === 'x' ? 'Y' : 'X'}):
            </span>
            <input
              type="range"
              min={Math.round(perpMin + 100)}
              max={Math.round(Math.max(perpMin + 200, perpMax - 100))}
              step={50}
              value={Math.round(sliceCenter)}
              onChange={(e) => setSliceCoordOverride(Number(e.target.value))}
              className="w-44 accent-blue-700"
            />
            <span className="font-mono tabular-nums text-slate-800 font-semibold">
              {Math.round(sliceCenter)} mm
            </span>
            {sliceCoordOverride !== null && (
              <button
                type="button"
                onClick={() => setSliceCoordOverride(null)}
                className="px-2 py-0.5 text-[11px] font-medium bg-white border border-slate-200 rounded hover:bg-slate-100"
              >
                Mezzeria
              </button>
            )}
          </div>
        </div>
      )}

      <div
        className={
          printMode
            ? 'p-2 bg-white'
            : 'cad-grid-bg h-[62vh] min-h-[480px] xl:h-[68vh] flex items-center justify-center p-2'
        }
      >
        <svg
          viewBox={`${vbMinX} ${vbMinY} ${vbWidth} ${vbHeight}`}
          className="w-full h-full select-none"
          style={printMode ? { maxHeight: '260px' } : undefined}
        >
          <defs>
            <pattern id="sec-slab-hatch" width="120" height="120" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="120" height="120" fill="#E2E8F0" />
              <line x1="0" y1="0" x2="0" y2="120" stroke="#94A3B8" strokeWidth="18" />
            </pattern>
            <pattern id="sec-wall-hatch" width="110" height="110" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <rect width="110" height="110" fill="#F1F5F9" />
              <line x1="0" y1="0" x2="0" y2="110" stroke="#64748B" strokeWidth="14" />
            </pattern>
          </defs>

          {/* Plenum background highlight */}
          <rect
            x={0}
            y={ySoffit}
            width={span}
            height={roomH - ceilH}
            fill="#EFF6FF"
            fillOpacity={0.55}
          />

          {/* Floor line & slab */}
          <rect x={-wallThick} y={yFloor} width={span + wallThick * 2} height={140} fill="#E2E8F0" stroke="#0F172A" strokeWidth={18} />

          {/* Structural Top Slab */}
          <rect
            x={-wallThick}
            y={ySoffit - slabThick}
            width={span + wallThick * 2}
            height={slabThick}
            fill="url(#sec-slab-hatch)"
            stroke="#0F172A"
            strokeWidth={22}
          />

          {/* Side Perimeter Walls */}
          <rect
            x={-wallThick}
            y={ySoffit}
            width={wallThick}
            height={roomH}
            fill="url(#sec-wall-hatch)"
            stroke="#0F172A"
            strokeWidth={20}
          />
          <rect
            x={span}
            y={ySoffit}
            width={wallThick}
            height={roomH}
            fill="url(#sec-wall-hatch)"
            stroke="#0F172A"
            strokeWidth={20}
          />

          {/* Openings geometrically intersected by the section cut plane */}
          {sectionOpenings.map(({ op, pl }) => {
            const cutAxisCoord = (axis === 'x' ? pl.center.x : pl.center.y) - startCoord;
            const atLeftEdge = cutAxisCoord <= 260;
            const atRightEdge = cutAxisCoord >= span - 260;
            const rectX = atLeftEdge
              ? -wallThick + 12
              : atRightEdge
              ? span + 12
              : Math.max(0, Math.min(span - 120, cutAxisCoord - 60));
            const rectW = atLeftEdge || atRightEdge ? wallThick - 24 : 120;
            const labelX = atLeftEdge
              ? -wallThick - 40
              : atRightEdge
              ? span + wallThick + 40
              : rectX + rectW / 2;
            const anchor = atLeftEdge ? 'end' : atRightEdge ? 'start' : 'middle';
            const labelY =
              atLeftEdge || atRightEdge
                ? -(op.sillHeightMm + op.heightMm / 2)
                : -(op.sillHeightMm + op.heightMm + 60);

            return (
              <g key={`sec-op-${op.id}`}>
                <rect
                  x={rectX}
                  y={-(op.sillHeightMm + op.heightMm)}
                  width={rectW}
                  height={op.heightMm}
                  fill={op.type === 'finestra' ? '#BAE6FD' : '#FEF3C7'}
                  stroke="#0284C7"
                  strokeWidth={14}
                />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  fontSize={85}
                  fontFamily="JetBrains Mono, monospace"
                  fill="#0369A1"
                >
                  {op.label}
                </text>
              </g>
            );
          })}

          {/* Intersecting columns / internal walls (incl. rotated/curved) / mezzanine obstacles */}
          {sectionObstacles.map(({ obs, aabb }) => {
            const ox = (axis === 'x' ? aabb.x1 : aabb.y1) - startCoord;
            const ow = axis === 'x' ? aabb.x2 - aabb.x1 : aabb.y2 - aabb.y1;
            const drawX = Math.max(0, ox);
            const drawW = Math.max(20, Math.min(span - drawX, ox + ow - drawX));
            const hObs = obs.type === 'soppalco' ? obs.elevationMm ?? 2300 : roomH;
            return (
              <g key={obs.id}>
                <rect
                  x={drawX}
                  y={obs.type === 'soppalco' ? -hObs : ySoffit}
                  width={drawW}
                  height={obs.type === 'soppalco' ? 180 : roomH}
                  fill={obs.type === 'soppalco' ? '#FEF3C7' : '#CBD5E1'}
                  stroke="#334155"
                  strokeWidth={16}
                />
                <text
                  x={drawX + drawW / 2}
                  y={obs.type === 'soppalco' ? -hObs + 115 : -roomH / 2}
                  textAnchor="middle"
                  fontSize={90}
                  fontWeight={700}
                  fontFamily="JetBrains Mono, monospace"
                  fill="#0F172A"
                >
                  {obs.label || obs.type.toUpperCase()}
                </text>
              </g>
            );
          })}

          {/* Hangers & Solaio Anchors */}
          {sectionHangers.map((h, i) => {
            const topY = ySoffit;
            const botY = -h.ceilH - profile.mainHeightMm;
            const midY = (topY + botY) / 2;
            return (
              <g key={`sh-${i}`}>
                {/* Anchor plate */}
                <rect x={h.pos - 26} y={topY - 24} width={52} height={24} fill="#0F172A" />
                {/* Rod / Nonius hanger */}
                <line x1={h.pos} y1={topY} x2={h.pos} y2={botY} stroke="#1E293B" strokeWidth={12} />
                <circle cx={h.pos} cy={midY} r={18} fill="#FFFFFF" stroke="#1E293B" strokeWidth={10} />
                {room.stabilityBracingEnabled && i % 2 === 1 && h.pos + 240 < span && (
                  <line
                    x1={h.pos}
                    y1={botY}
                    x2={h.pos + 280}
                    y2={topY}
                    stroke="#DC2626"
                    strokeWidth={10}
                    strokeDasharray="24 14"
                  />
                )}
              </g>
            );
          })}

          {/* Ceiling Cells, T-Profiles, Fixtures, and Independent Suspensions */}
          {sectionCells.map((cell) => {
            let segMin = Infinity;
            let segMax = -Infinity;
            for (const r of cell.clipRects) {
              const rStart = (axis === 'x' ? r.x : r.y) - startCoord;
              const rEnd = rStart + (axis === 'x' ? r.w : r.h);
              if (rStart < segMin) segMin = rStart;
              if (rEnd > segMax) segMax = rEnd;
            }
            const fallbackStart = (axis === 'x' ? cell.xMm : cell.yMm) - startCoord;
            const x0 = Number.isFinite(segMin) ? Math.max(0, segMin) : Math.max(0, fallbackStart);
            const x1 = Number.isFinite(segMax)
              ? Math.min(span, segMax)
              : Math.min(span, x0 + 600);
            const w0 = x1 - x0;
            if (w0 < 20) return null;

            const cy = -cell.ceilingHeightMm;
            const fixture = cell.fixture ? FIXTURE_CATALOG[cell.fixture] : null;
            const isInd = Boolean(cell.independentSuspension);

            return (
              <g key={cell.id}>
                {/* 60x60 Tile body */}
                <rect
                  x={x0}
                  y={cy - 22}
                  width={w0}
                  height={22}
                  fill={fixture ? `${fixture.color}30` : cell.isDroppedZone ? '#DBEAFE' : '#FFFFFF'}
                  stroke="#334155"
                  strokeWidth={10}
                />
                {/* T-grid main runner rib */}
                <line
                  x1={x0}
                  y1={cy - profile.mainHeightMm}
                  x2={x0}
                  y2={cy}
                  stroke="#1D4ED8"
                  strokeWidth={14}
                />
                <line
                  x1={x0 + w0}
                  y1={cy - profile.mainHeightMm}
                  x2={x0 + w0}
                  y2={cy}
                  stroke="#1D4ED8"
                  strokeWidth={14}
                />
                <line
                  x1={x0}
                  y1={cy - profile.mainHeightMm}
                  x2={x0 + w0}
                  y2={cy - profile.mainHeightMm}
                  stroke="#1D4ED8"
                  strokeWidth={12}
                />

                {fixture && (
                  <g>
                    <rect
                      x={x0 + 40}
                      y={cy - 85}
                      width={Math.max(40, w0 - 80)}
                      height={78}
                      fill="#FFFFFF"
                      stroke={fixture.color}
                      strokeWidth={12}
                    />
                    <text
                      x={x0 + w0 / 2}
                      y={cy + 95}
                      textAnchor="middle"
                      fontSize={76}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                      fill={fixture.color}
                    >
                      {fixture.shortLabel}
                      {isInd ? ' (Sosp.Ind.)' : ''}
                    </text>
                    {isInd && (
                      <>
                        <line
                          x1={x0 + 90}
                          y1={cy - 85}
                          x2={x0 + 90}
                          y2={ySoffit}
                          stroke="#DC2626"
                          strokeWidth={10}
                          strokeDasharray="24 16"
                        />
                        <line
                          x1={x0 + w0 - 90}
                          y1={cy - 85}
                          x2={x0 + w0 - 90}
                          y2={ySoffit}
                          stroke="#DC2626"
                          strokeWidth={10}
                          strokeDasharray="24 16"
                        />
                      </>
                    )}
                  </g>
                )}
              </g>
            );
          })}

          {/* Veletta risers at dropZones transitions (all intersecting sub-rects) */}
          {result.dropZones.map((dz) => {
            const intersectingRects = dz.rects.filter((r) =>
              axis === 'x'
                ? sliceCenter >= r.y1 - 40 && sliceCenter <= r.y2 + 40
                : sliceCenter >= r.x1 - 40 && sliceCenter <= r.x2 + 40
            );
            const yDz = -dz.ceilingHeightMm;
            return (
              <g key={dz.obstacleId}>
                {intersectingRects.map((dzBox, rIdx) => {
                  const d1 = (axis === 'x' ? dzBox.x1 : dzBox.y1) - startCoord;
                  const d2 = (axis === 'x' ? dzBox.x2 : dzBox.y2) - startCoord;
                  return (
                    <g key={`${dz.obstacleId}-r-${rIdx}`}>
                      {d1 > 20 && (
                        <line x1={d1} y1={yMainCeil} x2={d1} y2={yDz} stroke="#1D4ED8" strokeWidth={20} />
                      )}
                      {d2 < span - 20 && (
                        <line x1={d2} y1={yMainCeil} x2={d2} y2={yDz} stroke="#1D4ED8" strokeWidth={20} />
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Perimeter Wall Angles */}
          <polyline
            points={`0,${yMainCeil - 35} 0,${yMainCeil} 35,${yMainCeil}`}
            fill="none"
            stroke="#0F172A"
            strokeWidth={18}
          />
          <polyline
            points={`${span},${yMainCeil - 35} ${span},${yMainCeil} ${span - 35},${yMainCeil}`}
            fill="none"
            stroke="#0F172A"
            strokeWidth={18}
          />

          {/* Dimension: Left Total Room Height (floor to slab) */}
          <g fontFamily="JetBrains Mono, monospace" fontSize={100} fill="#0F172A">
            <line x1={-460} y1={yFloor} x2={-460} y2={ySoffit} stroke="#334155" strokeWidth={12} />
            <line x1={-500} y1={yFloor} x2={-420} y2={yFloor} stroke="#334155" strokeWidth={12} />
            <line x1={-500} y1={ySoffit} x2={-420} y2={ySoffit} stroke="#334155" strokeWidth={12} />
            <text
              x={-510}
              y={-roomH / 2}
              textAnchor="middle"
              fontWeight={700}
              transform={`rotate(-90, -510, ${-roomH / 2})`}
            >
              H Locale {(roomH / 1000).toFixed(2)} m
            </text>

            {/* Dimension: Right Finished Ceiling Height + Plenum */}
            <line x1={span + 340} y1={yFloor} x2={span + 340} y2={yMainCeil} stroke="#1D4ED8" strokeWidth={12} />
            <line x1={span + 300} y1={yFloor} x2={span + 380} y2={yFloor} stroke="#1D4ED8" strokeWidth={12} />
            <line x1={span + 300} y1={yMainCeil} x2={span + 380} y2={yMainCeil} stroke="#1D4ED8" strokeWidth={12} />
            <text
              x={span + 440}
              y={-ceilH / 2}
              textAnchor="middle"
              fontWeight={700}
              fill="#1D4ED8"
              transform={`rotate(-90, ${span + 440}, ${-ceilH / 2})`}
            >
              H Finita {(ceilH / 1000).toFixed(2)} m
            </text>

            {/* Plenum callout */}
            <line x1={span + 340} y1={yMainCeil} x2={span + 340} y2={ySoffit} stroke="#0F172A" strokeWidth={12} />
            <line x1={span + 300} y1={ySoffit} x2={span + 380} y2={ySoffit} stroke="#0F172A" strokeWidth={12} />
            <text
              x={span + 440}
              y={-(ceilH + roomH) / 2}
              textAnchor="middle"
              fontWeight={700}
              fontSize={92}
              fill="#0F172A"
              transform={`rotate(-90, ${span + 440}, ${-(ceilH + roomH) / 2})`}
            >
              Plenum {result.effectivePlenumMm} mm
            </text>

            {/* Bottom Span Dimension */}
            <line x1={0} y1={240} x2={span} y2={240} stroke="#64748B" strokeWidth={12} />
            <circle cx={0} cy={240} r={20} fill="#64748B" />
            <circle cx={span} cy={240} r={20} fill="#64748B" />
            <text x={span / 2} y={345} textAnchor="middle" fontWeight={700} fill="#334155">
              Luce Sezione {axis === 'x' ? 'A-A' : 'B-B'}: {(span / 1000).toFixed(2)} m ({Math.round(span)} mm) · Taglio pendini ~{result.hangerCutLengthMm} mm
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
};
