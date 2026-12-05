import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileUp,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AnchorPreset,
  ArticleCategory,
  ArticlesCatalog,
  HangerPreset,
  PanelPreset,
  ProfilePreset,
  WallAnglePreset,
} from '../types/ceiling';

interface ArticlesCatalogViewProps {
  catalog: ArticlesCatalog;
  onUpsertArticle: (
    category: ArticleCategory,
    item: PanelPreset | ProfilePreset | HangerPreset | AnchorPreset | WallAnglePreset
  ) => void;
  onDeleteArticle: (category: ArticleCategory, id: string) => void;
  onClearArticles: (category?: ArticleCategory) => void;
  onImportAkifixCeiling: () => void;
  onImportJson: (raw: string) => { ok: boolean; count?: number; error?: string };
  onExportJson: () => string;
}

type FilterTab = 'all' | ArticleCategory;

const CATEGORY_LABELS: Record<ArticleCategory, string> = {
  pannello: 'Pannelli 60×60',
  profilo: 'Profili / Orditure a T',
  sospensione: 'Sospensioni e Pendini',
  fissaggio: 'Fissaggi a Solaio',
  perimetrale: 'Cornici Perimetrali',
};

let articleIdSeq = 0;

function slugifyId(prefix: string, raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  articleIdSeq = (articleIdSeq + 1) % 100000;
  return `${prefix}-${clean || 'art'}-${Date.now()}-${articleIdSeq}`;
}

function makeUniqueArticleId(prefix: string, raw: string, existingIds: Set<string>): string {
  let candidate = slugifyId(prefix, raw);
  while (existingIds.has(candidate)) {
    articleIdSeq = (articleIdSeq + 1) % 100000;
    candidate = `${prefix}-${Date.now()}-${articleIdSeq}`;
  }
  return candidate;
}

function finiteBounded(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function parseInputNum(raw: string, fallback: number): number {
  if (raw.trim() === '') return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export const ArticlesCatalogView: React.FC<ArticlesCatalogViewProps> = ({
  catalog,
  onUpsertArticle,
  onDeleteArticle,
  onClearArticles,
  onImportAkifixCeiling,
  onImportJson,
  onExportJson,
}) => {
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState<FilterTab | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingIsNew, setEditingIsNew] = useState(true);
  const [formCat, setFormCat] = useState<ArticleCategory>('pannello');

  // Shared & per-category draft state
  const [draftId, setDraftId] = useState('');
  const [draftSku, setDraftSku] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftLine, setDraftLine] = useState('Akifix Star Tone™');
  const [draftStandard, setDraftStandard] = useState('EN 13964');
  const [draftFire, setDraftFire] = useState('A2-s1,d0');
  const [draftNotes, setDraftNotes] = useState('');

  // Panel fields
  const [pMaterial, setPMaterial] = useState('Fibra minerale');
  const [pEdge, setPEdge] = useState('Lay-on');
  const [pThick, setPThick] = useState(13);
  const [pWeight, setPWeight] = useState(3.2);
  const [pPack, setPPack] = useState(18);
  const [pPrice, setPPrice] = useState(14.0);
  const [pUhr, setPUhr] = useState('85% UHR');
  const [pAlpha, setPAlpha] = useState<string>('0.55');
  const [pCac, setPCac] = useState<string>('35');

  // Profile fields
  const [prSeries, setPrSeries] = useState('Akifix SL24');
  const [prFace, setPrFace] = useState(24);
  const [prHeight, setPrHeight] = useState(38);
  const [prLength, setPrLength] = useState(3600);
  const [prMainSku, setPrMainSku] = useState('SL3600W');
  const [pr1200Sku, setPr1200Sku] = useState('SL1200W');
  const [pr600Sku, setPr600Sku] = useState('SL0600W');
  const [prMainPack, setPrMainPack] = useState(25);
  const [pr1200Pack, setPr1200Pack] = useState(50);
  const [pr600Pack, setPr600Pack] = useState(75);
  const [prMainPrice, setPrMainPrice] = useState(7.6);
  const [pr1200Price, setPr1200Price] = useState(2.55);
  const [pr600Price, setPr600Price] = useState(1.4);
  const [prIxMain, setPrIxMain] = useState(18600);
  const [prIxCross, setPrIxCross] = useState(13400);
  const [prSelfWeight, setPrSelfWeight] = useState(1.0);
  const [prMaxLoad, setPrMaxLoad] = useState(15.0);
  const [prMaxCross, setPrMaxCross] = useState(16.0);
  const [prLoadClass, setPrLoadClass] = useState('Classe 1 EN 13964');

  // Hanger / Anchor shared + specific
  const [haCap, setHaCap] = useState(40);
  const [haPack, setHaPack] = useState(100);
  const [haPrice, setHaPrice] = useState(1.0);
  const [hWire, setHWire] = useState(4);
  const [hRange, setHRange] = useState('200–1500 mm');
  const [aSubstrate, setASubstrate] = useState('Calcestruzzo / Muratura piena');
  const [aDim, setADim] = useState('Ø 8×45 mm');

  // WallAngle fields
  const [waFace, setWaFace] = useState(24);
  const [waHeight, setWaHeight] = useState(24);
  const [waThick, setWaThick] = useState(0.4);
  const [waLength, setWaLength] = useState(3000);
  const [waColor, setWaColor] = useState('Bianco');
  const [waPack, setWaPack] = useState(40);
  const [waPrice, setWaPrice] = useState(4.85);

  const totalArticles =
    catalog.panels.length +
    catalog.profiles.length +
    catalog.hangers.length +
    catalog.anchors.length +
    catalog.wallAngles.length;

  const openNewArticle = (cat?: ArticleCategory) => {
    const targetCat: ArticleCategory = cat || (filterTab === 'all' ? 'pannello' : filterTab);
    setEditingIsNew(true);
    setFormCat(targetCat);
    setDraftId('');
    setDraftSku('');
    setDraftName('');
    setDraftNotes('');
    if (targetCat === 'pannello') {
      setDraftLine('Akifix Star Tone™');
      setDraftFire('A2-s1,d0');
      setDraftStandard('EN 13964');
      setPMaterial('Fibra minerale');
      setPEdge('Lay-on');
      setPThick(13);
      setPWeight(3.2);
      setPPack(18);
      setPPrice(14.0);
      setPUhr('85% UHR');
      setPAlpha('0.55');
      setPCac('35');
    } else if (targetCat === 'profilo') {
      setDraftLine('Akifix Star Line™');
      setDraftFire('A1');
      setPrSeries('Akifix SL24');
      setPrFace(24);
      setPrHeight(38);
      setPrLength(3600);
      setPrMainSku('SL3600');
      setPr1200Sku('SL1200');
      setPr600Sku('SL0600');
      setPrMainPack(25);
      setPr1200Pack(50);
      setPr600Pack(75);
      setPrMainPrice(7.6);
      setPr1200Price(2.55);
      setPr600Price(1.4);
      setPrIxMain(18600);
      setPrIxCross(13400);
      setPrSelfWeight(1.0);
      setPrMaxLoad(15.0);
      setPrMaxCross(16.0);
      setPrLoadClass('Classe 1 EN 13964');
    } else if (targetCat === 'sospensione') {
      setDraftLine('Akifix Ceiling NAMCSU');
      setDraftStandard('CE EN 13964');
      setHaCap(40);
      setHaPack(100);
      setHaPrice(1.1);
      setHWire(4);
      setHRange('200–1500 mm');
    } else if (targetCat === 'fissaggio') {
      setDraftLine('Akifix Fissaggi NF');
      setDraftStandard('CE EN 13964');
      setHaCap(80);
      setHaPack(100);
      setHaPrice(0.6);
      setASubstrate('Calcestruzzo / Muratura piena');
      setADim('Ø 8×45 mm');
    } else {
      setDraftLine('Akifix Star Line™');
      setDraftFire('A1');
      setDraftStandard('EN 13964');
      setWaFace(24);
      setWaHeight(24);
      setWaThick(0.4);
      setWaLength(3000);
      setWaColor('Bianco');
      setWaPack(40);
      setWaPrice(4.85);
    }
    setEditorOpen(true);
  };

  const openEditPanel = (p: PanelPreset) => {
    setEditingIsNew(false);
    setFormCat('pannello');
    setDraftId(p.id);
    setDraftSku(p.sku);
    setDraftName(p.name);
    setDraftLine(p.catalogLine);
    setDraftStandard(p.standardRef || 'EN 13964');
    setDraftFire(p.fireClass || 'A2-s1,d0');
    setDraftNotes(p.notes || '');
    setPMaterial(p.material);
    setPEdge(p.edgeType || 'Lay-on');
    setPThick(p.thicknessMm);
    setPWeight(p.weightKgM2);
    setPPack(p.packTiles);
    setPPrice(p.unitPriceM2);
    setPUhr(p.humidityResistance || '85% UHR');
    setPAlpha(p.acousticAlphaW !== undefined ? String(p.acousticAlphaW) : '');
    setPCac(p.cacDb !== undefined ? String(p.cacDb) : '');
    setEditorOpen(true);
  };

  const openEditProfile = (pr: ProfilePreset) => {
    setEditingIsNew(false);
    setFormCat('profilo');
    setDraftId(pr.id);
    setDraftSku(pr.mainSku);
    setDraftName(pr.name);
    setDraftLine(pr.catalogLine);
    setDraftFire(pr.fireClass || 'A1');
    setDraftNotes(pr.notes || '');
    setPrSeries(pr.seriesLabel);
    setPrFace(pr.faceWidthMm);
    setPrHeight(pr.mainHeightMm);
    setPrLength(pr.mainLengthMm);
    setPrMainSku(pr.mainSku);
    setPr1200Sku(pr.cross1200Sku);
    setPr600Sku(pr.cross600Sku);
    setPrMainPack(pr.mainPackSize);
    setPr1200Pack(pr.cross1200PackSize);
    setPr600Pack(pr.cross600PackSize);
    setPrMainPrice(pr.mainUnitPrice);
    setPr1200Price(pr.cross1200UnitPrice);
    setPr600Price(pr.cross600UnitPrice);
    setPrIxMain(pr.ixMainMm4);
    setPrIxCross(pr.ixCross1200Mm4);
    setPrSelfWeight(pr.selfWeightKgM2);
    setPrMaxLoad(pr.maxLoadKgM2At1200);
    setPrMaxCross(pr.maxCrossLoadKg);
    setPrLoadClass(pr.loadClass || 'Classe 1 EN 13964');
    setEditorOpen(true);
  };

  const openEditHanger = (h: HangerPreset) => {
    setEditingIsNew(false);
    setFormCat('sospensione');
    setDraftId(h.id);
    setDraftSku(h.sku);
    setDraftName(h.name);
    setDraftLine(h.catalogLine);
    setDraftStandard(h.standardRef || 'CE EN 13964');
    setDraftNotes(h.notes || '');
    setHaCap(h.capacityKg);
    setHaPack(h.packSize);
    setHaPrice(h.unitPrice);
    setHWire(h.wireDiameterMm ?? 4);
    setHRange(h.adjustmentRangeMm || '200–1500 mm');
    setEditorOpen(true);
  };

  const openEditAnchor = (a: AnchorPreset) => {
    setEditingIsNew(false);
    setFormCat('fissaggio');
    setDraftId(a.id);
    setDraftSku(a.sku);
    setDraftName(a.name);
    setDraftLine(a.catalogLine);
    setDraftStandard(a.standardRef || 'CE EN 13964');
    setDraftNotes(a.notes || '');
    setHaCap(a.capacityKg);
    setHaPack(a.packSize);
    setHaPrice(a.unitPrice);
    setASubstrate(a.substrate || 'Calcestruzzo / Muratura piena');
    setADim(a.dimensionsLabel || 'Ø 8×45 mm');
    setEditorOpen(true);
  };

  const openEditWallAngle = (w: WallAnglePreset) => {
    setEditingIsNew(false);
    setFormCat('perimetrale');
    setDraftId(w.id);
    setDraftSku(w.sku);
    setDraftName(w.name);
    setDraftLine(w.catalogLine);
    setDraftFire(w.fireClass || 'A1');
    setDraftStandard(w.standardRef || 'EN 13964');
    setDraftNotes(w.notes || '');
    setWaFace(w.faceWidthMm);
    setWaHeight(w.heightMm);
    setWaThick(w.thicknessMm);
    setWaLength(w.lengthMm);
    setWaColor(w.colorName);
    setWaPack(w.packSize);
    setWaPrice(w.unitPrice);
    setEditorOpen(true);
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = draftName.trim();
    if (!trimmedName) {
      setNotice({ type: 'err', text: 'Inserisci almeno il nome tecnico dell’articolo.' });
      return;
    }

    const existingIds = new Set<string>([
      ...catalog.panels.map((x) => x.id),
      ...catalog.profiles.map((x) => x.id),
      ...catalog.hangers.map((x) => x.id),
      ...catalog.anchors.map((x) => x.id),
      ...catalog.wallAngles.map((x) => x.id),
    ]);
    articleIdSeq = (articleIdSeq + 1) % 100000;

    if (formCat === 'pannello') {
      const sku = draftSku.trim() || `AK-PAN-${Date.now()}-${articleIdSeq}`;
      const id = editingIsNew ? makeUniqueArticleId('pan', sku, existingIds) : draftId;
      const parsedAlpha = pAlpha.trim() === '' ? undefined : Number(pAlpha);
      const parsedCac = pCac.trim() === '' ? undefined : Number(pCac);
      const item: PanelPreset = {
        id,
        sku,
        name: trimmedName,
        catalogLine: draftLine.trim() || 'Akifix Ceiling',
        material: pMaterial.trim() || 'Fibra minerale',
        edgeType: pEdge.trim() || 'Lay-on',
        thicknessMm: finiteBounded(pThick, 0.4, 200, 13),
        weightKgM2: finiteBounded(pWeight, 0.5, 100, 3.2),
        packTiles: Math.round(finiteBounded(pPack, 1, 1000, 16)),
        unitPriceM2: finiteBounded(pPrice, 0, 100000, 0),
        fireClass: draftFire.trim() || undefined,
        humidityResistance: pUhr.trim() || undefined,
        acousticAlphaW:
          parsedAlpha !== undefined && Number.isFinite(parsedAlpha)
            ? Math.max(0, Math.min(1, parsedAlpha))
            : undefined,
        cacDb:
          parsedCac !== undefined && Number.isFinite(parsedCac)
            ? Math.max(0, Math.min(120, Math.round(parsedCac)))
            : undefined,
        standardRef: draftStandard.trim() || undefined,
        notes: draftNotes.trim() || undefined,
      };
      onUpsertArticle('pannello', item);
    } else if (formCat === 'profilo') {
      const mainSku = prMainSku.trim() || draftSku.trim() || `SL-${Date.now()}-${articleIdSeq}`;
      const seriesSlug = prSeries.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '') || 'PROF';
      const id = editingIsNew ? makeUniqueArticleId(seriesSlug.toLowerCase(), mainSku, existingIds) : draftId;
      const item: ProfilePreset = {
        id,
        name: trimmedName,
        catalogLine: draftLine.trim() || 'Akifix Star Line™',
        seriesLabel: prSeries.trim() || mainSku,
        faceWidthMm: finiteBounded(prFace, 10, 100, 24),
        mainHeightMm: finiteBounded(prHeight, 20, 150, 38),
        mainLengthMm: finiteBounded(prLength, 1200, 10000, 3600),
        mainSku,
        cross1200Sku: pr1200Sku.trim() || `${mainSku}-1200`,
        cross600Sku: pr600Sku.trim() || `${mainSku}-0600`,
        mainPackSize: Math.round(finiteBounded(prMainPack, 1, 1000, 25)),
        cross1200PackSize: Math.round(finiteBounded(pr1200Pack, 1, 1000, 50)),
        cross600PackSize: Math.round(finiteBounded(pr600Pack, 1, 1000, 75)),
        mainUnitPrice: finiteBounded(prMainPrice, 0, 100000, 0),
        cross1200UnitPrice: finiteBounded(pr1200Price, 0, 100000, 0),
        cross600UnitPrice: finiteBounded(pr600Price, 0, 100000, 0),
        ixMainMm4: finiteBounded(prIxMain, 1000, 1000000, 18600),
        ixCross1200Mm4: finiteBounded(prIxCross, 1000, 1000000, 13400),
        selfWeightKgM2: finiteBounded(prSelfWeight, 0.2, 20, 1.0),
        maxLoadKgM2At1200: finiteBounded(prMaxLoad, 2, 200, 15.0),
        maxCrossLoadKg: finiteBounded(prMaxCross, 2, 200, 16.0),
        fireClass: draftFire.trim() || 'A1',
        loadClass: prLoadClass.trim() || 'Classe 1 EN 13964',
        notes: draftNotes.trim() || undefined,
      };
      onUpsertArticle('profilo', item);
    } else if (formCat === 'sospensione') {
      const sku = draftSku.trim() || `NAMCSU-${Date.now()}-${articleIdSeq}`;
      const id = editingIsNew ? makeUniqueArticleId('sosp', sku, existingIds) : draftId;
      const item: HangerPreset = {
        id,
        sku,
        name: trimmedName,
        catalogLine: draftLine.trim() || 'Akifix Ceiling NAMCSU',
        capacityKg: finiteBounded(haCap, 5, 1000, 40),
        wireDiameterMm: finiteBounded(hWire, 0, 50, 0),
        adjustmentRangeMm: hRange.trim() || undefined,
        packSize: Math.round(finiteBounded(haPack, 1, 5000, 100)),
        unitPrice: finiteBounded(haPrice, 0, 100000, 0),
        standardRef: draftStandard.trim() || 'CE EN 13964',
        notes: draftNotes.trim() || undefined,
      };
      onUpsertArticle('sospensione', item);
    } else if (formCat === 'fissaggio') {
      const sku = draftSku.trim() || `NF-${Date.now()}-${articleIdSeq}`;
      const id = editingIsNew ? makeUniqueArticleId('anc', sku, existingIds) : draftId;
      const item: AnchorPreset = {
        id,
        sku,
        name: trimmedName,
        catalogLine: draftLine.trim() || 'Akifix Fissaggi NF',
        capacityKg: finiteBounded(haCap, 5, 1000, 45),
        substrate: aSubstrate.trim() || undefined,
        dimensionsLabel: aDim.trim() || undefined,
        packSize: Math.round(finiteBounded(haPack, 1, 5000, 100)),
        unitPrice: finiteBounded(haPrice, 0, 100000, 0),
        standardRef: draftStandard.trim() || 'CE EN 13964',
        notes: draftNotes.trim() || undefined,
      };
      onUpsertArticle('fissaggio', item);
    } else {
      const sku = draftSku.trim() || `AS-${Date.now()}-${articleIdSeq}`;
      const id = editingIsNew ? makeUniqueArticleId('ang', sku, existingIds) : draftId;
      const item: WallAnglePreset = {
        id,
        sku,
        name: trimmedName,
        catalogLine: draftLine.trim() || 'Akifix Star Line™',
        faceWidthMm: finiteBounded(waFace, 12, 100, 24),
        heightMm: finiteBounded(waHeight, 12, 100, 24),
        thicknessMm: finiteBounded(waThick, 0.2, 5, 0.4),
        lengthMm: finiteBounded(waLength, 1000, 10000, 3000),
        colorName: waColor.trim() || 'Bianco',
        packSize: Math.round(finiteBounded(waPack, 1, 1000, 40)),
        unitPrice: finiteBounded(waPrice, 0, 100000, 0),
        fireClass: draftFire.trim() || 'A1',
        standardRef: draftStandard.trim() || 'EN 13964',
        notes: draftNotes.trim() || undefined,
      };
      onUpsertArticle('perimetrale', item);
    }

    setEditorOpen(false);
    setNotice({
      type: 'ok',
      text: editingIsNew
        ? `Articolo "${trimmedName}" inserito nel catalogo e disponibile per le commesse.`
        : `Specifiche di "${trimmedName}" aggiornate e ricalcolate.`,
    });
  };

  const q = search.trim().toLowerCase();
  const matchesQuery = (parts: Array<string | number | undefined>) => {
    if (!q) return true;
    return parts.some((p) => p !== undefined && String(p).toLowerCase().includes(q));
  };

  const filteredPanels = useMemo(
    () =>
      catalog.panels.filter((p) =>
        matchesQuery([p.sku, p.name, p.catalogLine, p.material, p.edgeType, p.fireClass, p.notes])
      ),
    [catalog.panels, q]
  );
  const filteredProfiles = useMemo(
    () =>
      catalog.profiles.filter((pr) =>
        matchesQuery([
          pr.name,
          pr.seriesLabel,
          pr.catalogLine,
          pr.mainSku,
          pr.cross1200Sku,
          pr.cross600Sku,
          pr.notes,
        ])
      ),
    [catalog.profiles, q]
  );
  const filteredHangers = useMemo(
    () =>
      catalog.hangers.filter((h) =>
        matchesQuery([h.sku, h.name, h.catalogLine, h.standardRef, h.notes])
      ),
    [catalog.hangers, q]
  );
  const filteredAnchors = useMemo(
    () =>
      catalog.anchors.filter((a) =>
        matchesQuery([a.sku, a.name, a.catalogLine, a.substrate, a.dimensionsLabel, a.notes])
      ),
    [catalog.anchors, q]
  );
  const filteredWallAngles = useMemo(
    () =>
      catalog.wallAngles.filter((w) =>
        matchesQuery([w.sku, w.name, w.catalogLine, w.colorName, w.notes])
      ),
    [catalog.wallAngles, q]
  );

  const handleExportJsonFile = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Akifix-Ceiling-Articoli-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setNotice({ type: 'err', text: 'File JSON troppo grande (massimo 5 MB).' });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportJson(String(reader.result || ''));
      if (res.ok) {
        setNotice({
          type: 'ok',
          text: `Importati ${res.count ?? 0} articoli con relative specifiche tecniche.`,
        });
      } else {
        setNotice({ type: 'err', text: res.error || 'Errore importazione JSON.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const showCategory = (cat: ArticleCategory) => filterTab === 'all' || filterTab === cat;

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Catalogo Articoli — Akifix® Ceiling
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 max-w-3xl">
              Gestione centralizzata degli articoli ufficiali del catalogo <strong>Akifix Ceiling</strong>{' '}
              (Star Tone™, Star Gyps™, Star Metal™, Star Line™, Extraline™, NAMCSU, NF, AS3000). Tutte le
              specifiche tecniche (peso, portata, inerzia, imballo e prezzo) alimentano in tempo reale
              il pannello di configurazione stanza e i calcoli strutturali ed economici della commessa.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openNewArticle()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuovo Articolo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onImportAkifixCeiling();
                setConfirmClear(null);
                setNotice({
                  type: 'ok',
                  text: 'Catalogo ufficiale Akifix® Ceiling reimportato completo di schede tecniche EN 13964.',
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
              title="Ripristina e importa tutti gli articoli e le specifiche dal catalogo Akifix Ceiling"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Importa Akifix Ceiling</span>
            </button>

            <button
              type="button"
              onClick={handleExportJsonFile}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
              title="Esporta catalogo articoli in JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Esporta</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
              title="Importa catalogo articoli da JSON"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Importa JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJsonFile}
              className="hidden"
            />

            {totalArticles > 0 &&
              (confirmClear === filterTab ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-red-50 border border-red-200 rounded text-xs">
                  <span className="font-medium text-red-800 whitespace-nowrap">
                    {filterTab === 'all'
                      ? `Eliminare tutti i ${totalArticles} articoli?`
                      : `Svuotare ${CATEGORY_LABELS[filterTab]}?`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearArticles(filterTab === 'all' ? undefined : filterTab);
                      setConfirmClear(null);
                      setNotice({
                        type: 'ok',
                        text:
                          filterTab === 'all'
                            ? 'Tutti gli articoli del catalogo sono stati eliminati.'
                            : `Categoria ${CATEGORY_LABELS[filterTab]} svuotata.`,
                      });
                    }}
                    className="px-2 py-0.5 font-semibold text-white bg-red-600 rounded hover:bg-red-700 whitespace-nowrap"
                  >
                    Conferma
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(null)}
                    className="px-2 py-0.5 font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
                  >
                    Annulla
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(filterTab)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{filterTab === 'all' ? 'Elimina Tutti' : 'Svuota Categoria'}</span>
                </button>
              ))}
          </div>
        </div>

        {notice && (
          <div
            className={`px-3 py-2 rounded border text-xs flex items-center justify-between gap-2 ${
              notice.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="p-0.5 rounded hover:bg-black/5"
              aria-label="Chiudi avviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Filter Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-100 border border-slate-200 rounded">
            {(
              [
                { id: 'all', label: `Tutti (${totalArticles})` },
                { id: 'pannello', label: `Pannelli (${catalog.panels.length})` },
                { id: 'profilo', label: `Profili a T (${catalog.profiles.length})` },
                { id: 'sospensione', label: `Sospensioni (${catalog.hangers.length})` },
                { id: 'fissaggio', label: `Fissaggi (${catalog.anchors.length})` },
                { id: 'perimetrale', label: `Perimetrali (${catalog.wallAngles.length})` },
              ] as Array<{ id: FilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterTab(tab.id);
                  setConfirmClear(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  filterTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca SKU, nome o specifica..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Article Editor Form */}
      {editorOpen && (
        <form
          onSubmit={handleSaveEditor}
          className="bg-white border border-blue-300 rounded-lg p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              {editingIsNew ? 'Inserisci Nuovo Articolo nel Catalogo' : `Modifica Articolo: ${draftName}`}
            </h2>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded"
              aria-label="Chiudi editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Categoria</label>
              <select
                value={formCat}
                disabled={!editingIsNew}
                onChange={(e) => openNewArticle(e.target.value as ArticleCategory)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600 disabled:bg-slate-50"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            {formCat !== 'profilo' && (
              <div>
                <label className="block font-medium text-slate-700 mb-1">Codice SKU Akifix</label>
                <input
                  type="text"
                  value={draftSku}
                  onChange={(e) => setDraftSku(e.target.value)}
                  placeholder="Es. ST13001.00 / NAMCSU..."
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
            )}
            <div className={formCat === 'profilo' ? 'sm:col-span-2' : 'sm:col-span-1'}>
              <label className="block font-medium text-slate-700 mb-1">Nome Articolo</label>
              <input
                type="text"
                required
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Nome commerciale articolo..."
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Linea Catalogo</label>
              <input
                type="text"
                value={draftLine}
                onChange={(e) => setDraftLine(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {formCat === 'pannello' && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs pt-2 border-t border-slate-100">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Materiale</label>
                <input
                  type="text"
                  value={pMaterial}
                  onChange={(e) => setPMaterial(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Bordo</label>
                <select
                  value={pEdge}
                  onChange={(e) => setPEdge(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
                >
                  <option value="Lay-on">Lay-on</option>
                  <option value="Lay-in 24">Lay-in 24</option>
                  <option value="Lay-in 15">Lay-in 15</option>
                  <option value="Clip-in">Clip-in</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Spessore (mm)</label>
                <input
                  type="number"
                  step="0.1"
                  value={pThick}
                  onChange={(e) => setPThick(parseInputNum(e.target.value, pThick))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Peso (kg/m²)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  value={pWeight}
                  onChange={(e) => setPWeight(parseInputNum(e.target.value, pWeight))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Pezzi / Scatola</label>
                <input
                  type="number"
                  min="1"
                  value={pPack}
                  onChange={(e) => setPPack(parseInputNum(e.target.value, pPack))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Prezzo (€/m²)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pPrice}
                  onChange={(e) => setPPrice(parseInputNum(e.target.value, pPrice))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Euroclasse Fuoco</label>
                <input
                  type="text"
                  value={draftFire}
                  onChange={(e) => setDraftFire(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Umidità (UHR)</label>
                <input
                  type="text"
                  value={pUhr}
                  onChange={(e) => setPUhr(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Assorb. αw / CAC dB</label>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={pAlpha}
                    onChange={(e) => setPAlpha(e.target.value)}
                    title="Coefficiente αw"
                    className="w-full px-2 py-1.5 font-mono bg-white border border-slate-200 rounded"
                  />
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={pCac}
                    onChange={(e) => setPCac(e.target.value)}
                    title="CAC dB"
                    className="w-full px-2 py-1.5 font-mono bg-white border border-slate-200 rounded"
                  />
                </div>
              </div>
            </div>
          )}

          {formCat === 'profilo' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Etichetta Serie</label>
                <input
                  type="text"
                  value={prSeries}
                  onChange={(e) => setPrSeries(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Base Vista (mm)</label>
                <input
                  type="number"
                  min="10"
                  value={prFace}
                  onChange={(e) => setPrFace(parseInputNum(e.target.value, prFace))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Altezza Profilo (mm)</label>
                <input
                  type="number"
                  min="20"
                  value={prHeight}
                  onChange={(e) => setPrHeight(parseInputNum(e.target.value, prHeight))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Lunghezza Barra (mm)</label>
                <input
                  type="number"
                  step="100"
                  min="1200"
                  value={prLength}
                  onChange={(e) => setPrLength(parseInputNum(e.target.value, prLength))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">SKU Portante</label>
                <input
                  type="text"
                  value={prMainSku}
                  onChange={(e) => setPrMainSku(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Imballo Port. (pz)</label>
                <input
                  type="number"
                  min="1"
                  value={prMainPack}
                  onChange={(e) => setPrMainPack(parseInputNum(e.target.value, prMainPack))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Prezzo Port. (€/pz)</label>
                <input
                  type="number"
                  step="0.01"
                  value={prMainPrice}
                  onChange={(e) => setPrMainPrice(parseInputNum(e.target.value, prMainPrice))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Peso Strutt. (kg/m²)</label>
                <input
                  type="number"
                  step="0.05"
                  value={prSelfWeight}
                  onChange={(e) => setPrSelfWeight(parseInputNum(e.target.value, prSelfWeight))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">SKU Trav. 1200</label>
                <input
                  type="text"
                  value={pr1200Sku}
                  onChange={(e) => setPr1200Sku(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Imballo 1200 (pz)</label>
                <input
                  type="number"
                  min="1"
                  value={pr1200Pack}
                  onChange={(e) => setPr1200Pack(parseInputNum(e.target.value, pr1200Pack))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Prezzo 1200 (€/pz)</label>
                <input
                  type="number"
                  step="0.01"
                  value={pr1200Price}
                  onChange={(e) => setPr1200Price(parseInputNum(e.target.value, pr1200Price))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Portata 1200 (kg/m²)</label>
                <input
                  type="number"
                  step="0.5"
                  value={prMaxLoad}
                  onChange={(e) => setPrMaxLoad(parseInputNum(e.target.value, prMaxLoad))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">SKU Trav. 600</label>
                <input
                  type="text"
                  value={pr600Sku}
                  onChange={(e) => setPr600Sku(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Imballo 600 (pz)</label>
                <input
                  type="number"
                  min="1"
                  value={pr600Pack}
                  onChange={(e) => setPr600Pack(parseInputNum(e.target.value, pr600Pack))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Prezzo 600 (€/pz)</label>
                <input
                  type="number"
                  step="0.01"
                  value={pr600Price}
                  onChange={(e) => setPr600Price(parseInputNum(e.target.value, pr600Price))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Portata Trav. (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  value={prMaxCross}
                  onChange={(e) => setPrMaxCross(parseInputNum(e.target.value, prMaxCross))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Inerzia Ix Port. (mm⁴)</label>
                <input
                  type="number"
                  step="100"
                  value={prIxMain}
                  onChange={(e) => setPrIxMain(parseInputNum(e.target.value, prIxMain))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Inerzia Ix Trav. (mm⁴)</label>
                <input
                  type="number"
                  step="100"
                  value={prIxCross}
                  onChange={(e) => setPrIxCross(parseInputNum(e.target.value, prIxCross))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Classe Portata EN</label>
                <input
                  type="text"
                  value={prLoadClass}
                  onChange={(e) => setPrLoadClass(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Euroclasse Fuoco</label>
                <input
                  type="text"
                  value={draftFire}
                  onChange={(e) => setDraftFire(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
            </div>
          )}

          {(formCat === 'sospensione' || formCat === 'fissaggio') && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs pt-2 border-t border-slate-100">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Portata Max (kg)</label>
                <input
                  type="number"
                  step="1"
                  min="5"
                  value={haCap}
                  onChange={(e) => setHaCap(parseInputNum(e.target.value, haCap))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Confezione (pz)</label>
                <input
                  type="number"
                  min="1"
                  value={haPack}
                  onChange={(e) => setHaPack(parseInputNum(e.target.value, haPack))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Prezzo (€/pz)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={haPrice}
                  onChange={(e) => setHaPrice(parseInputNum(e.target.value, haPrice))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              {formCat === 'sospensione' ? (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Filo Ø (mm)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={hWire}
                      onChange={(e) => setHWire(parseInputNum(e.target.value, hWire))}
                      className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Regolazione Plenum</label>
                    <input
                      type="text"
                      value={hRange}
                      onChange={(e) => setHRange(e.target.value)}
                      className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Supporto</label>
                    <input
                      type="text"
                      value={aSubstrate}
                      onChange={(e) => setASubstrate(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Misura Tassello</label>
                    <input
                      type="text"
                      value={aDim}
                      onChange={(e) => setADim(e.target.value)}
                      className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {formCat === 'perimetrale' && (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs pt-2 border-t border-slate-100">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ala Vista (mm)</label>
                <input
                  type="number"
                  value={waFace}
                  onChange={(e) => setWaFace(parseInputNum(e.target.value, waFace))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Altezza (mm)</label>
                <input
                  type="number"
                  value={waHeight}
                  onChange={(e) => setWaHeight(parseInputNum(e.target.value, waHeight))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Lunghezza (mm)</label>
                <input
                  type="number"
                  step="100"
                  value={waLength}
                  onChange={(e) => setWaLength(parseInputNum(e.target.value, waLength))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Colore</label>
                <input
                  type="text"
                  value={waColor}
                  onChange={(e) => setWaColor(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Imballo (barre)</label>
                <input
                  type="number"
                  min="1"
                  value={waPack}
                  onChange={(e) => setWaPack(parseInputNum(e.target.value, waPack))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Prezzo (€/barra)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={waPrice}
                  onChange={(e) => setWaPrice(parseInputNum(e.target.value, waPrice))}
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Normativa di Riferimento</label>
              <input
                type="text"
                value={draftStandard}
                onChange={(e) => setDraftStandard(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Note Tecniche di Scheda</label>
              <input
                type="text"
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Dettagli posa, finitura o certificazioni..."
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800"
            >
              {editingIsNew ? 'Salva Nuovo Articolo' : 'Salva Modifiche'}
            </button>
          </div>
        </form>
      )}

      {/* Global Empty State */}
      {totalArticles === 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3">
          <div className="text-sm font-semibold text-slate-900">
            Nessun articolo presente nel catalogo
          </div>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Tutti gli articoli sono stati eliminati. Inserisci manualmente un nuovo articolo con le sue
            specifiche tecniche oppure importa il catalogo ufficiale Akifix® Ceiling.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => openNewArticle('pannello')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuovo Articolo</span>
            </button>
            <button
              type="button"
              onClick={onImportAkifixCeiling}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Importa Catalogo Akifix Ceiling</span>
            </button>
          </div>
        </div>
      )}

      {/* 1. Pannelli 60x60 */}
      {showCategory('pannello') && (catalog.panels.length > 0 || filterTab === 'pannello') && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Pannelli Modulari 60×60 ({filteredPanels.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Linee Akifix Star Tone™, Star Gyps™ e Star Metal™ — peso, reazione al fuoco, umidità e acustica
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewArticle('pannello')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aggiungi Pannello</span>
            </button>
          </div>

          {filteredPanels.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">Nessun pannello trovato nel catalogo.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                    <th className="py-2 px-3">Codice SKU</th>
                    <th className="py-2 px-3">Articolo &amp; Specifiche</th>
                    <th className="py-2 px-3">Bordo</th>
                    <th className="py-2 px-3 text-right">Spess.</th>
                    <th className="py-2 px-3 text-right">Peso</th>
                    <th className="py-2 px-3">Prestazioni EN</th>
                    <th className="py-2 px-3 text-right">Scatola</th>
                    <th className="py-2 px-3 text-right">Prezzo/m²</th>
                    <th className="py-2 px-3 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredPanels.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono font-medium text-slate-800 whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="py-2 px-3 min-w-[230px]">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.catalogLine} · {p.material}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">{p.edgeType || 'Lay-on'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {p.thicknessMm} mm
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {p.weightKgM2.toFixed(1)} kg/m²
                      </td>
                      <td className="py-2 px-3 text-[11px] font-mono text-slate-600 whitespace-nowrap">
                        {[
                          p.fireClass,
                          p.humidityResistance,
                          p.acousticAlphaW !== undefined ? `αw ${p.acousticAlphaW.toFixed(2)}` : undefined,
                          p.cacDb !== undefined ? `CAC ${p.cacDb}dB` : undefined,
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {p.packTiles} pz ({(p.packTiles * 0.36).toFixed(2)} m²)
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        € {p.unitPriceM2.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditPanel(p)}
                            className="p-1 text-slate-500 hover:text-blue-700 rounded"
                            title="Modifica specifiche articolo"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteArticle('pannello', p.id)}
                            className="p-1 text-slate-500 hover:text-red-600 rounded"
                            title="Elimina articolo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 2. Profili / Orditure a T */}
      {showCategory('profilo') && (catalog.profiles.length > 0 || filterTab === 'profilo') && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Orditure Metalliche a T ({filteredProfiles.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Sistemi Akifix Star Line™ e Extraline™ — sezione, momento d’inerzia Ix, portata EN 13964 e set barre
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewArticle('profilo')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aggiungi Orditura</span>
            </button>
          </div>

          {filteredProfiles.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">Nessun sistema di orditura trovato nel catalogo.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                    <th className="py-2 px-3">Codici SKU (3600/1200/600)</th>
                    <th className="py-2 px-3">Sistema Orditura</th>
                    <th className="py-2 px-3 text-right">Sezione</th>
                    <th className="py-2 px-3 text-right">Ix Port.</th>
                    <th className="py-2 px-3 text-right">Portata 1200</th>
                    <th className="py-2 px-3 text-right">Trav. Max</th>
                    <th className="py-2 px-3 text-right">Prezzi (€/pz)</th>
                    <th className="py-2 px-3 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredProfiles.map((pr) => (
                    <tr key={pr.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{pr.mainSku}</div>
                        <div>
                          {pr.cross1200Sku} · {pr.cross600Sku}
                        </div>
                      </td>
                      <td className="py-2 px-3 min-w-[220px]">
                        <div className="font-medium text-slate-900">{pr.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {pr.catalogLine} · {pr.loadClass || 'Classe 1 EN 13964'} · {pr.fireClass || 'A1'}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {pr.faceWidthMm}×{pr.mainHeightMm} mm · L {pr.mainLengthMm}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {pr.ixMainMm4.toLocaleString('it-IT')} mm⁴
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {pr.maxLoadKgM2At1200.toFixed(1)} kg/m²
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {pr.maxCrossLoadKg.toFixed(1)} kg
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                        <div>€ {pr.mainUnitPrice.toFixed(2)}</div>
                        <div className="text-slate-500">
                          € {pr.cross1200UnitPrice.toFixed(2)} / € {pr.cross600UnitPrice.toFixed(2)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditProfile(pr)}
                            className="p-1 text-slate-500 hover:text-blue-700 rounded"
                            title="Modifica specifiche orditura"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteArticle('profilo', pr.id)}
                            className="p-1 text-slate-500 hover:text-red-600 rounded"
                            title="Elimina orditura"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 3. Sospensioni e Pendini */}
      {showCategory('sospensione') && (catalog.hangers.length > 0 || filterTab === 'sospensione') && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Sospensioni e Pendini ({filteredHangers.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Serie Akifix NAMCSU — pendini doppi con molla, ganci T e sistemi rigidi Nonius
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewArticle('sospensione')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aggiungi Sospensione</span>
            </button>
          </div>

          {filteredHangers.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">Nessuna sospensione trovata nel catalogo.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                    <th className="py-2 px-3">Codice SKU</th>
                    <th className="py-2 px-3">Articolo &amp; Specifiche</th>
                    <th className="py-2 px-3">Regolazione / Filo</th>
                    <th className="py-2 px-3 text-right">Portata Max</th>
                    <th className="py-2 px-3 text-right">Imballo</th>
                    <th className="py-2 px-3 text-right">Prezzo/pz</th>
                    <th className="py-2 px-3 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredHangers.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono font-medium text-slate-800 whitespace-nowrap">
                        {h.sku}
                      </td>
                      <td className="py-2 px-3 min-w-[230px]">
                        <div className="font-medium text-slate-900">{h.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {h.catalogLine} · {h.standardRef || 'CE EN 13964'}
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {h.wireDiameterMm ? `Ø ${h.wireDiameterMm} mm · ` : 'Rigido · '}
                        {h.adjustmentRangeMm || '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {h.capacityKg} kg
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {h.packSize} pz
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        € {h.unitPrice.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditHanger(h)}
                            className="p-1 text-slate-500 hover:text-blue-700 rounded"
                            title="Modifica sospensione"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteArticle('sospensione', h.id)}
                            className="p-1 text-slate-500 hover:text-red-600 rounded"
                            title="Elimina sospensione"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 4. Fissaggi a Solaio */}
      {showCategory('fissaggio') && (catalog.anchors.length > 0 || filterTab === 'fissaggio') && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Fissaggi e Tasselli a Solaio ({filteredAnchors.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Serie Akifix NF — tasselli metallici a espansione, percussione Devil™ e Spillo™ certificati per soffitto
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewArticle('fissaggio')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aggiungi Fissaggio</span>
            </button>
          </div>

          {filteredAnchors.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">Nessun fissaggio trovato nel catalogo.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                    <th className="py-2 px-3">Codice SKU</th>
                    <th className="py-2 px-3">Articolo &amp; Specifiche</th>
                    <th className="py-2 px-3">Supporto / Misura</th>
                    <th className="py-2 px-3 text-right">Portata Max</th>
                    <th className="py-2 px-3 text-right">Imballo</th>
                    <th className="py-2 px-3 text-right">Prezzo/pz</th>
                    <th className="py-2 px-3 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredAnchors.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono font-medium text-slate-800 whitespace-nowrap">
                        {a.sku}
                      </td>
                      <td className="py-2 px-3 min-w-[230px]">
                        <div className="font-medium text-slate-900">{a.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {a.catalogLine} · {a.standardRef || 'CE EN 13964'}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                        {[a.dimensionsLabel, a.substrate].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {a.capacityKg} kg
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {a.packSize} pz
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        € {a.unitPrice.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditAnchor(a)}
                            className="p-1 text-slate-500 hover:text-blue-700 rounded"
                            title="Modifica fissaggio"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteArticle('fissaggio', a.id)}
                            className="p-1 text-slate-500 hover:text-red-600 rounded"
                            title="Elimina fissaggio"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 5. Cornici Perimetrali */}
      {showCategory('perimetrale') && (catalog.wallAngles.length > 0 || filterTab === 'perimetrale') && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Cornici Perimetrali a Parete ({filteredWallAngles.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Serie Akifix AS3000W / S / N — profili perimetrali ad “L” in acciaio zincato L 3000 mm
              </p>
            </div>
            <button
              type="button"
              onClick={() => openNewArticle('perimetrale')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Aggiungi Perimetrale</span>
            </button>
          </div>

          {filteredWallAngles.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">Nessuna cornice perimetrale trovata nel catalogo.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                    <th className="py-2 px-3">Codice SKU</th>
                    <th className="py-2 px-3">Articolo &amp; Colore</th>
                    <th className="py-2 px-3 text-right">Sezione</th>
                    <th className="py-2 px-3 text-right">Lunghezza</th>
                    <th className="py-2 px-3 text-right">Imballo</th>
                    <th className="py-2 px-3 text-right">Prezzo/barra</th>
                    <th className="py-2 px-3 text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredWallAngles.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono font-medium text-slate-800 whitespace-nowrap">
                        {w.sku}
                      </td>
                      <td className="py-2 px-3 min-w-[230px]">
                        <div className="font-medium text-slate-900">{w.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {w.catalogLine} · Finitura {w.colorName} · {w.fireClass || 'A1'}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {w.faceWidthMm}×{w.heightMm}×{w.thicknessMm} mm
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {w.lengthMm} mm
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {w.packSize} pz ({((w.packSize * w.lengthMm) / 1000).toFixed(0)} ml)
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        € {w.unitPrice.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditWallAngle(w)}
                            className="p-1 text-slate-500 hover:text-blue-700 rounded"
                            title="Modifica perimetrale"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteArticle('perimetrale', w.id)}
                            className="p-1 text-slate-500 hover:text-red-600 rounded"
                            title="Elimina perimetrale"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
