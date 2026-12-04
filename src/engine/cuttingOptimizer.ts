import { GridSegment, GridTileCell, StructuralResult } from '../types/ceiling';

export interface PanelCutOptimizationResult {
  cutCellsCount: number;
  naivePanels: number;
  optimizedPanels: number;
  recoveredPanels: number;
  panelReusePercent: number;
}

export interface LinearPackingResult {
  stockBarLengthMm: number;
  segmentCount: number;
  netMeters: number;
  barsUsed: number;
  stockMeters: number;
  realWastePercent: number;
  reusableOffcutsCount: number;
}

export interface CuttingOptimizationSummary {
  tiles: PanelCutOptimizationResult;
  mainRunners: LinearPackingResult;
}

const TILE_MM = 600;
const SAW_KERF_TILE_MM = 4;
const SAW_KERF_BAR_MM = 3;

interface CutPiece {
  w: number;
  h: number;
  area: number;
}

function getCutPieceDims(cell: GridTileCell): CutPiece | null {
  if (cell.status !== 'cut' || cell.clipRects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of cell.clipRects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  const w = Math.max(10, Math.min(TILE_MM, Math.round(maxX - minX)));
  const h = Math.max(10, Math.min(TILE_MM, Math.round(maxY - minY)));
  return { w, h, area: w * h };
}

function canPairPiecesInOneTile(a: CutPiece, b: CutPiece): boolean {
  const kerf = SAW_KERF_TILE_MM;
  const orientationsA: Array<[number, number]> = [
    [a.w, a.h],
    [a.h, a.w],
  ];
  const orientationsB: Array<[number, number]> = [
    [b.w, b.h],
    [b.h, b.w],
  ];
  for (const [aw, ah] of orientationsA) {
    for (const [bw, bh] of orientationsB) {
      if (aw + bw + kerf <= TILE_MM && Math.max(ah, bh) <= TILE_MM) return true;
      if (ah + bh + kerf <= TILE_MM && Math.max(aw, bw) <= TILE_MM) return true;
    }
  }
  return false;
}

export function optimizePanelCuts(cells: GridTileCell[]): PanelCutOptimizationResult {
  const pieces: CutPiece[] = [];
  for (const cell of cells) {
    const p = getCutPieceDims(cell);
    if (p) pieces.push(p);
  }

  const cutCellsCount = pieces.length;
  if (cutCellsCount === 0) {
    return {
      cutCellsCount: 0,
      naivePanels: 0,
      optimizedPanels: 0,
      recoveredPanels: 0,
      panelReusePercent: 0,
    };
  }

  // Sort ascending by min side so narrow strips pair together cleanly
  const sorted = [...pieces].sort((a, b) => Math.min(a.w, a.h) - Math.min(b.w, b.h));
  const used = new Array<boolean>(sorted.length).fill(false);
  let optimizedPanels = 0;

  for (let i = 0; i < sorted.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    optimizedPanels++;

    // Try finding the largest partner piece that still fits inside one 600x600 tile
    let bestPartner = -1;
    let bestArea = -1;
    for (let j = i + 1; j < sorted.length; j++) {
      if (used[j]) continue;
      if (canPairPiecesInOneTile(sorted[i], sorted[j]) && sorted[j].area > bestArea) {
        bestArea = sorted[j].area;
        bestPartner = j;
      }
    }
    if (bestPartner !== -1) {
      used[bestPartner] = true;
    }
  }

  const recoveredPanels = Math.max(0, cutCellsCount - optimizedPanels);
  const panelReusePercent = cutCellsCount > 0 ? (recoveredPanels / cutCellsCount) * 100 : 0;

  return {
    cutCellsCount,
    naivePanels: cutCellsCount,
    optimizedPanels,
    recoveredPanels,
    panelReusePercent,
  };
}

export function optimizeLinearBars(
  segments: GridSegment[],
  stockBarLengthMm = 3600
): LinearPackingResult {
  if (segments.length === 0) {
    return {
      stockBarLengthMm,
      segmentCount: 0,
      netMeters: 0,
      barsUsed: 0,
      stockMeters: 0,
      realWastePercent: 0,
      reusableOffcutsCount: 0,
    };
  }

  let fullBars = 0;
  let totalNetMm = 0;
  const offcutDemands: number[] = [];

  for (const seg of segments) {
    const len = Math.max(0, Math.round(seg.lengthMm));
    if (len < 10) continue;
    totalNetMm += len;
    if (len >= stockBarLengthMm) {
      const whole = Math.floor(len / stockBarLengthMm);
      fullBars += whole;
      const rem = len - whole * stockBarLengthMm;
      if (rem >= 20) offcutDemands.push(rem);
    } else {
      offcutDemands.push(len);
    }
  }

  // First-Fit Decreasing 1D Bin Packing
  offcutDemands.sort((a, b) => b - a);
  const bins: number[] = [];

  for (const piece of offcutDemands) {
    let placed = false;
    for (let i = 0; i < bins.length; i++) {
      const needed = bins[i] === stockBarLengthMm ? piece : piece + SAW_KERF_BAR_MM;
      if (bins[i] >= needed) {
        bins[i] -= needed;
        placed = true;
        break;
      }
    }
    if (!placed) {
      bins.push(Math.max(0, stockBarLengthMm - piece));
    }
  }

  const barsUsed = fullBars + bins.length;
  const stockMeters = (barsUsed * stockBarLengthMm) / 1000;
  const netMeters = totalNetMm / 1000;
  const realWastePercent =
    stockMeters > 0 ? Math.max(0, ((stockMeters - netMeters) / stockMeters) * 100) : 0;
  const reusableOffcutsCount = bins.filter((rem) => rem >= 600).length;

  return {
    stockBarLengthMm,
    segmentCount: segments.length,
    netMeters,
    barsUsed,
    stockMeters,
    realWastePercent,
    reusableOffcutsCount,
  };
}

export function optimizeCeilingCutting(
  result: StructuralResult,
  mainBarLengthMm = 3600
): CuttingOptimizationSummary {
  return {
    tiles: optimizePanelCuts(result.cells),
    mainRunners: optimizeLinearBars(result.mainRunners, mainBarLengthMm),
  };
}
