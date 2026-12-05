import { FIXTURE_CATALOG } from './catalog';
import { getClampedObstacleFrame, getCurvedWallOutline } from './obstacleGeometry';
import { buildRoomGeometry, evaluateWallOpeningPlacement } from './roomGeometry';
import { Point2D, Project, RoomConfig, StructuralResult } from '../types/ceiling';

interface DxfEntityPush {
  lines: string[];
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return (Math.round(n * 100) / 100).toString();
}

function pushLine(
  out: DxfEntityPush,
  layer: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  out.lines.push(
    '0',
    'LINE',
    '8',
    layer,
    '10',
    fmt(x1),
    '20',
    fmt(-y1),
    '30',
    '0',
    '11',
    fmt(x2),
    '21',
    fmt(-y2),
    '31',
    '0'
  );
}

function pushPolyline(out: DxfEntityPush, layer: string, pts: Point2D[], closed = true) {
  if (pts.length < 2) return;
  out.lines.push('0', 'POLYLINE', '8', layer, '66', '1', '70', closed ? '1' : '0');
  for (const p of pts) {
    out.lines.push('0', 'VERTEX', '8', layer, '10', fmt(p.x), '20', fmt(-p.y), '30', '0');
  }
  out.lines.push('0', 'SEQEND', '8', layer);
}

function pushRect(
  out: DxfEntityPush,
  layer: string,
  x: number,
  y: number,
  w: number,
  h: number
) {
  pushPolyline(
    out,
    layer,
    [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ],
    true
  );
}

function pushCircle(out: DxfEntityPush, layer: string, cx: number, cy: number, r: number) {
  out.lines.push(
    '0',
    'CIRCLE',
    '8',
    layer,
    '10',
    fmt(cx),
    '20',
    fmt(-cy),
    '30',
    '0',
    '40',
    fmt(r)
  );
}

function pushArc(
  out: DxfEntityPush,
  layer: string,
  cx: number,
  cy: number,
  r: number,
  startDegDxf: number,
  endDegDxf: number
) {
  const norm = (deg: number) => ((deg % 360) + 360) % 360;
  out.lines.push(
    '0',
    'ARC',
    '8',
    layer,
    '10',
    fmt(cx),
    '20',
    fmt(-cy),
    '30',
    '0',
    '40',
    fmt(r),
    '50',
    fmt(norm(startDegDxf)),
    '51',
    fmt(norm(endDegDxf))
  );
}

function pushText(
  out: DxfEntityPush,
  layer: string,
  x: number,
  y: number,
  height: number,
  text: string,
  rotationDeg = 0
) {
  const safe = text.replace(/[\r\n]/g, ' ').trim();
  if (!safe) return;
  out.lines.push(
    '0',
    'TEXT',
    '8',
    layer,
    '10',
    fmt(x),
    '20',
    fmt(-y),
    '30',
    '0',
    '40',
    fmt(height),
    '1',
    safe,
    '50',
    fmt(rotationDeg)
  );
}

export function generateRoomDxf(
  project: Project,
  room: RoomConfig,
  result: StructuralResult
): string {
  const Lx = Math.max(600, room.lengthMm);
  const Ly = Math.max(600, room.widthMm);
  const geom = buildRoomGeometry(room, 28);
  const profile = result.resolvedProfile;

  const layers: Array<{ name: string; color: number }> = [
    { name: 'MURI_PERIMETRALI', color: 7 },
    { name: 'INFISSI', color: 4 },
    { name: 'OSTACOLI', color: 1 },
    { name: 'ABBASSI', color: 5 },
    { name: 'PORTANTI', color: 5 },
    { name: 'TRAVERSINI_1200', color: 8 },
    { name: 'TRAVERSINI_600', color: 9 },
    { name: 'PENDINI', color: 3 },
    { name: 'PANNELLI', color: 252 },
    { name: 'CORPI_INCASSO', color: 30 },
    { name: 'QUOTE_TESTI', color: 7 },
  ];

  const dxf: DxfEntityPush = { lines: [] };

  // Header
  dxf.lines.push(
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1009',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '0',
    'ENDSEC'
  );

  // Layer table
  dxf.lines.push(
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    String(layers.length)
  );
  for (const lay of layers) {
    dxf.lines.push(
      '0',
      'LAYER',
      '2',
      lay.name,
      '70',
      '0',
      '62',
      String(lay.color),
      '6',
      'CONTINUOUS'
    );
  }
  dxf.lines.push('0', 'ENDTAB', '0', 'ENDSEC');

  // Entities
  dxf.lines.push('0', 'SECTION', '2', 'ENTITIES');

  // 1. Perimeter polygon
  pushPolyline(dxf, 'MURI_PERIMETRALI', result.polygon, true);

  // 2. Tile grid outlines & fixtures
  for (const cell of result.cells) {
    for (const cr of cell.clipRects) {
      pushRect(dxf, 'PANNELLI', cr.x, cr.y, cr.w, cr.h);
    }
    if (cell.fixture) {
      const f = FIXTURE_CATALOG[cell.fixture];
      pushRect(dxf, 'CORPI_INCASSO', cell.xMm + 50, cell.yMm + 50, 500, 500);
      pushLine(
        dxf,
        'CORPI_INCASSO',
        cell.xMm + 50,
        cell.yMm + 50,
        cell.xMm + 550,
        cell.yMm + 550
      );
      pushLine(
        dxf,
        'CORPI_INCASSO',
        cell.xMm + 550,
        cell.yMm + 50,
        cell.xMm + 50,
        cell.yMm + 550
      );
      pushText(
        dxf,
        'CORPI_INCASSO',
        cell.xMm + 120,
        cell.yMm + 320,
        90,
        cell.independentSuspension ? `${f.shortLabel}*` : f.shortLabel
      );
    }
  }

  // 3. Framing members
  for (const s of result.mainRunners) {
    pushLine(dxf, 'PORTANTI', s.x1, s.y1, s.x2, s.y2);
  }
  for (const s of result.crossTees1200) {
    pushLine(dxf, 'TRAVERSINI_1200', s.x1, s.y1, s.x2, s.y2);
  }
  for (const s of result.crossTees600) {
    pushLine(dxf, 'TRAVERSINI_600', s.x1, s.y1, s.x2, s.y2);
  }

  // 4. Hangers
  for (const h of result.hangers) {
    pushCircle(dxf, 'PENDINI', h.x, h.y, 45);
  }

  // 5. Obstacles & Clipped Drop Zones
  for (const dz of result.dropZones) {
    for (const r of dz.rects) {
      pushRect(dxf, 'ABBASSI', r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
    }
    for (const edge of dz.riserEdges) {
      pushLine(dxf, 'ABBASSI', edge.x1, edge.y1, edge.x2, edge.y2);
    }
    if (dz.rects[0]) {
      const r0 = dz.rects[0];
      pushText(
        dxf,
        'QUOTE_TESTI',
        r0.x1 + 60,
        r0.y1 + 160,
        95,
        `${dz.label || 'RIBASSO'} H=${(dz.ceilingHeightMm / 1000).toFixed(2)}m`
      );
    }
  }

  for (const obs of room.obstacles || []) {
    if (obs.type === 'abbasso' && obs.abbassoMode !== 'chiuso') {
      continue;
    }

    const { x, y, w, d, cx, cy } = getClampedObstacleFrame(obs, Lx, Ly, geom.bounds);

    if ((obs.type === 'colonna' || obs.type === 'scala') && obs.shape === 'round') {
      if (Math.abs(w - d) <= 1) {
        pushCircle(dxf, 'OSTACOLI', cx, cy, w / 2);
      } else {
        const rx = w / 2;
        const ry = d / 2;
        const pts: Point2D[] = [];
        const segs = 32;
        for (let i = 0; i < segs; i++) {
          const theta = (2 * Math.PI * i) / segs;
          pts.push({
            x: cx + rx * Math.cos(theta),
            y: cy + ry * Math.sin(theta),
          });
        }
        pushPolyline(dxf, 'OSTACOLI', pts, true);
      }
    } else if (obs.type === 'muro') {
      const pts = getCurvedWallOutline(obs, Lx, Ly, 28, geom.bounds);
      pushPolyline(dxf, 'OSTACOLI', pts, true);
    } else {
      pushRect(dxf, 'OSTACOLI', x, y, w, d);
    }
    pushText(
      dxf,
      'QUOTE_TESTI',
      x + 30,
      y + d / 2,
      85,
      obs.label || obs.type.toUpperCase()
    );
  }

  // 6. Openings (Doors with leaf & swing arc, Windows with double frame, Shutters with rails)
  for (const op of room.openings || []) {
    const pl = evaluateWallOpeningPlacement(geom, op);
    if (!pl) continue;
    const { start, end, center, tx, ty, outNx, outNy, spanDistMm } = pl;
    const inNx = -outNx;
    const inNy = -outNy;

    // Jamb ticks
    pushLine(
      dxf,
      'INFISSI',
      start.x - outNx * 65,
      start.y - outNy * 65,
      start.x + outNx * 65,
      start.y + outNy * 65
    );
    pushLine(
      dxf,
      'INFISSI',
      end.x - outNx * 65,
      end.y - outNy * 65,
      end.x + outNx * 65,
      end.y + outNy * 65
    );

    if (op.type === 'finestra') {
      pushLine(
        dxf,
        'INFISSI',
        start.x + outNx * 45,
        start.y + outNy * 45,
        end.x + outNx * 45,
        end.y + outNy * 45
      );
      pushLine(
        dxf,
        'INFISSI',
        start.x - outNx * 45,
        start.y - outNy * 45,
        end.x - outNx * 45,
        end.y - outNy * 45
      );
      pushLine(dxf, 'INFISSI', start.x, start.y, end.x, end.y);
    } else if (op.type === 'saracinesca') {
      const sign = op.swingInward === false ? -1 : 1;
      const trackLen = Math.min(1400, Math.max(700, spanDistMm * 0.45));
      pushLine(dxf, 'INFISSI', start.x, start.y, end.x, end.y);
      pushLine(
        dxf,
        'INFISSI',
        start.x,
        start.y,
        start.x + inNx * sign * trackLen,
        start.y + inNy * sign * trackLen
      );
      pushLine(
        dxf,
        'INFISSI',
        end.x,
        end.y,
        end.x + inNx * sign * trackLen,
        end.y + inNy * sign * trackLen
      );
    } else if (op.type === 'porta-doppia') {
      const sign = op.swingInward === false ? -1 : 1;
      const leafLen = spanDistMm / 2;
      const nx = inNx * sign;
      const ny = inNy * sign;
      // Left leaf from start
      const lTipX = start.x + nx * leafLen;
      const lTipY = start.y + ny * leafLen;
      pushLine(dxf, 'INFISSI', start.x, start.y, lTipX, lTipY);
      const aWallR = (Math.atan2(-ty, tx) * 180) / Math.PI;
      const aLeafL = (Math.atan2(-ny, nx) * 180) / Math.PI;
      const crossL = tx * (-ny) - (-ty) * nx;
      pushArc(dxf, 'INFISSI', start.x, start.y, leafLen, crossL >= 0 ? aWallR : aLeafL, crossL >= 0 ? aLeafL : aWallR);
      // Right leaf from end
      const rTipX = end.x + nx * leafLen;
      const rTipY = end.y + ny * leafLen;
      pushLine(dxf, 'INFISSI', end.x, end.y, rTipX, rTipY);
      const aWallL = (Math.atan2(ty, -tx) * 180) / Math.PI;
      const crossR = -tx * (-ny) - ty * nx;
      pushArc(dxf, 'INFISSI', end.x, end.y, leafLen, crossR >= 0 ? aWallL : aLeafL, crossR >= 0 ? aLeafL : aWallL);
    } else {
      const sign = op.swingInward === false ? -1 : 1;
      const nx = inNx * sign;
      const ny = inNy * sign;
      const tipX = start.x + nx * spanDistMm;
      const tipY = start.y + ny * spanDistMm;
      pushLine(dxf, 'INFISSI', start.x, start.y, tipX, tipY);
      const aWall = (Math.atan2(-ty, tx) * 180) / Math.PI;
      const aLeaf = (Math.atan2(-ny, nx) * 180) / Math.PI;
      const cross = tx * (-ny) - (-ty) * nx;
      pushArc(dxf, 'INFISSI', start.x, start.y, spanDistMm, cross >= 0 ? aWall : aLeaf, cross >= 0 ? aLeaf : aWall);
    }

    pushText(
      dxf,
      'INFISSI',
      center.x + outNx * 140,
      center.y + outNy * 140,
      75,
      `${op.label} ${op.widthMm}x${op.heightMm}`
    );
  }

  // 7. Title & Technical Spec Note
  const titleY = geom.bounds.minY - 260;
  pushText(
    dxf,
    'QUOTE_TESTI',
    geom.bounds.minX,
    titleY,
    130,
    `${project.code} | ${room.code} ${room.name} | Net ${result.areaNetM2.toFixed(2)} m2 | ${profile.seriesLabel} | Plenum ${result.effectivePlenumMm} mm`
  );

  for (const spec of geom.wallSpecs) {
    const mx = (spec.a.x + spec.b.x) / 2 + spec.outNx * 220;
    const my = (spec.a.y + spec.b.y) / 2 + spec.outNy * 220;
    const dimMm = Math.round(Math.abs(spec.bulgeMm) >= 10 ? spec.arcLengthMm : spec.chordMm);
    pushText(dxf, 'QUOTE_TESTI', mx - 180, my, 95, `${dimMm} mm`);
  }

  dxf.lines.push('0', 'ENDSEC', '0', 'EOF');
  return dxf.lines.join('\n');
}
