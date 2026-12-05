import type { ComputoMetricoResult } from '../engine/computoMetrico';

export type RoomShape = 'rect' | 'L' | 'custom';
export type CutCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
export type GridOrientation = 0 | 90;
export type GridAlignment = 'centered' | 'centered-offset' | 'corner';
export type ProfileSystemId = string;
export type HangerTypeId = string;
export type AnchorTypeId = string;
export type FixtureType = 'plafoniera' | 'diffusore' | 'botola' | 'carico';
export type ObstacleType = 'colonna' | 'scala' | 'muro' | 'rientranza' | 'soppalco' | 'abbasso';
export type ObstacleShape = 'rect' | 'round';
export type AbbassoMode = 'controsoffitto' | 'chiuso';
export type OuterWallSide = 'top' | 'right' | 'bottom' | 'left';
export type CurvedWallsMap = Partial<Record<OuterWallSide, number>>;
export type WallOpeningType = 'porta' | 'porta-doppia' | 'finestra' | 'saracinesca';

export interface WallOpening {
  id: string;
  type: WallOpeningType;
  side: OuterWallSide;
  edgeIndex?: number;
  label: string;
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  sillHeightMm: number;
  swingInward?: boolean;
}

export interface RoomObstacle {
  id: string;
  type: ObstacleType;
  label: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
  shape?: ObstacleShape;
  wallThicknessMm?: number; // Spessore muro arrotondato / curvo (mm)
  rotationDeg?: number; // Rotazione libera (gradi) per muri lineari/curvi
  elevationMm?: number; // Quota calpestio soppalco o quota intradosso abbasso
  abbassoMode?: AbbassoMode; // 'controsoffitto' (60x60 ribassato) | 'chiuso' (cassonetto/veletta)
}

export interface FixturePlacement {
  row: number;
  col: number;
  type: FixtureType;
  independentSuspension?: boolean;
}

export interface RoomObserver {
  enabled: boolean;
  xMm: number;
  yMm: number;
  angleDeg: number; // 0 = Nord (-Y), 90 = Est (+X), 180 = Sud (+Y), -90 = Ovest (-X)
  eyeHeightMm: number; // Altezza occhi da pavimento (mm), es. 1680
}

export interface PriceOverrides {
  [sku: string]: number;
}

export interface CompanyProfile {
  companyName: string;
  vatNumber: string;
  address: string;
  phone: string;
  email: string;
  laborPricePerM2: number;
  discountPercent: number;
  vatPercent: number;
  quoteNotes: string;
  globalPriceList: PriceOverrides;
}

export interface RoomConfig {
  id: string;
  name: string;
  code: string;
  shape: RoomShape;
  lengthMm: number;
  widthMm: number;
  cutLengthMm: number;
  cutWidthMm: number;
  cutCorner: CutCorner;
  curvedWalls?: CurvedWallsMap; // Freccia curva pareti esterne in mm (+ verso esterno, - verso interno)
  customVertices?: Point2D[]; // Vertici poligono perimetrale libero (mm)
  customWallBulges?: number[]; // Freccia curva per ciascun lato del poligono libero (mm)
  roomHeightMm: number; // Altezza totale stanza da pavimento a solaio
  ceilingHeightMm: number; // Altezza finita controsoffitto da pavimento
  plenumHeightMm: number; // Derivato: roomHeightMm - ceilingHeightMm
  autoFraming: boolean; // Inserimento automatico orditure e pendinatura ottimale
  orientation: GridOrientation;
  alignment: GridAlignment;
  panelTypeId: string;
  customPanelWeightKgM2: number;
  profileSystemId: ProfileSystemId;
  hangerTypeId: HangerTypeId;
  anchorTypeId: AnchorTypeId;
  wallAngleId?: string;
  hangerSpacingMm: number;
  mainRunnerSpacingMm: number;
  additionalLoadKgM2: number;
  safetyFactor: number;
  wallAngleWidthMm: number;
  stabilityBracingEnabled: boolean;
  wastePercent: number;
  fixtures: FixturePlacement[];
  obstacles: RoomObstacle[];
  openings?: WallOpening[];
  observer?: RoomObserver;
  priceOverrides: PriceOverrides;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  client: string;
  clientAddress: string;
  clientContact: string;
  location: string;
  designer: string;
  notes: string;
  updatedAt: string;
  rooms: RoomConfig[];
}

export interface PanelPreset {
  id: string;
  sku: string;
  name: string;
  catalogLine: string;
  material: string;
  edgeType?: string;
  thicknessMm: number;
  weightKgM2: number;
  packTiles: number;
  unitPriceM2: number;
  fireClass?: string;
  humidityResistance?: string;
  acousticAlphaW?: number;
  cacDb?: number;
  standardRef?: string;
  notes?: string;
}

export interface ProfilePreset {
  id: ProfileSystemId;
  name: string;
  catalogLine: string;
  seriesLabel: string;
  faceWidthMm: number;
  mainHeightMm: number;
  mainLengthMm: number;
  mainSku: string;
  cross1200Sku: string;
  cross600Sku: string;
  mainPackSize: number;
  cross1200PackSize: number;
  cross600PackSize: number;
  mainUnitPrice: number;
  cross1200UnitPrice: number;
  cross600UnitPrice: number;
  ixMainMm4: number;
  ixCross1200Mm4: number;
  selfWeightKgM2: number;
  maxLoadKgM2At1200: number;
  maxCrossLoadKg: number;
  fireClass?: string;
  loadClass?: string;
  notes?: string;
}

export interface HangerPreset {
  id: HangerTypeId;
  sku: string;
  name: string;
  catalogLine: string;
  capacityKg: number;
  wireDiameterMm?: number;
  adjustmentRangeMm?: string;
  packSize: number;
  unitPrice: number;
  standardRef?: string;
  notes?: string;
}

export interface AnchorPreset {
  id: AnchorTypeId;
  sku: string;
  name: string;
  catalogLine: string;
  capacityKg: number;
  substrate?: string;
  dimensionsLabel?: string;
  packSize: number;
  unitPrice: number;
  standardRef?: string;
  notes?: string;
}

export interface WallAnglePreset {
  id: string;
  sku: string;
  name: string;
  catalogLine: string;
  faceWidthMm: number;
  heightMm: number;
  thicknessMm: number;
  lengthMm: number;
  colorName: string;
  packSize: number;
  unitPrice: number;
  fireClass?: string;
  standardRef?: string;
  notes?: string;
}

export interface ArticlesCatalog {
  panels: PanelPreset[];
  profiles: ProfilePreset[];
  hangers: HangerPreset[];
  anchors: AnchorPreset[];
  wallAngles: WallAnglePreset[];
}

export type ArticleCategory = 'pannello' | 'profilo' | 'sospensione' | 'fissaggio' | 'perimetrale';

export interface FixtureMeta {
  type: FixtureType;
  label: string;
  shortLabel: string;
  weightKg: number;
  color: string;
}

export interface GridTileCell {
  id: string;
  row: number;
  col: number;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  ceilingHeightMm: number;
  isDroppedZone?: boolean;
  status: 'full' | 'cut' | 'outside';
  visibleAreaRatio: number;
  minCutDimMm: number;
  clipRects: Array<{ x: number; y: number; w: number; h: number }>;
  fixture?: FixtureType;
  independentSuspension?: boolean;
}

export interface GridSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lengthMm: number;
  ceilingHeightMm: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface HangerPoint extends Point2D {
  ceilingHeightMm: number;
  cutLengthMm: number;
}

export interface DropCeilingZone {
  obstacleId: string;
  label: string;
  ceilingHeightMm: number;
  plenumMm: number;
  dropFromMainMm: number;
  rects: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  riserEdges: Array<{ x1: number; y1: number; x2: number; y2: number; lengthMm: number }>;
}

export type CheckStatus = 'ok' | 'warning' | 'fail';

export interface VerificationCheck {
  id: string;
  category: string;
  title: string;
  demandLabel: string;
  demandValue: number;
  capacityLabel: string;
  capacityValue: number;
  unit: string;
  utilizationRatio: number;
  status: CheckStatus;
  note: string;
}

export interface BomItem {
  sku: string;
  category: 'Pannelli' | 'Orditura' | 'Sospensioni' | 'Accessori';
  description: string;
  unit: string;
  netQty: number;
  wastePercent: number;
  grossQty: number;
  netPieces?: number;
  grossPieces?: number;
  packSize: number;
  packsRequired: number;
  unitPrice: number;
  totalPrice: number;
  mixedUnitPrice?: boolean;
}

export interface StructuralResult {
  polygon: Point2D[];
  curvedWallSummaries: Array<{
    side: OuterWallSide;
    bulgeMm: number;
    chordMm: number;
    arcLengthMm: number;
    radiusMm: number;
  }>;
  areaGrossM2: number;
  areaExcludedM2: number;
  areaNetM2: number;
  droppedAreaM2: number;
  perimeterM: number;
  extraDropPerimeterM: number;
  effectiveRoomHeightMm: number;
  effectiveCeilingHeightMm: number;
  effectivePlenumMm: number;
  hangerCutLengthMm: number;
  dropZones: DropCeilingZone[];
  cells: GridTileCell[];
  fullTileCount: number;
  cutTileCount: number;
  criticalCutCount: number;
  minCutDimMm: number;
  mainRunners: GridSegment[];
  crossTees1200: GridSegment[];
  crossTees600: GridSegment[];
  hangers: HangerPoint[];
  stabilityBraces: Point2D[];
  panelWeightKgM2: number;
  gridWeightKgM2: number;
  fixturesTotalKg: number;
  independentFixtureCount: number;
  independentLoadKg: number;
  totalLoadKgM2: number;
  totalCeilingWeightKg: number;
  designLoadKgM2: number;
  profileMaxLoadKgM2: number;
  estimatedDeflectionMm: number;
  deflectionLimitMm: number;
  avgHangerLoadKg: number;
  maxHangerLoadKg: number;
  hangerCapacityKg: number;
  resolvedPanel: PanelPreset;
  resolvedProfile: ProfilePreset;
  resolvedHanger: HangerPreset;
  resolvedAnchor: AnchorPreset;
  resolvedWallAngle: WallAnglePreset;
  checks: VerificationCheck[];
  overallStatus: CheckStatus;
  bom: BomItem[];
  computoMetrico: ComputoMetricoResult;
  totalMaterialCost: number;
  costPerM2: number;
}
