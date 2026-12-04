import React, { useMemo, useState } from 'react';
import { Calculator, Check, ChevronDown, ChevronUp, Download, RotateCcw } from 'lucide-react';
import { calcolaComputoDaDimensioni } from '../engine/computoMetrico';
import { BomItem, Project, RoomConfig, StructuralResult } from '../types/ceiling';

interface BomViewProps {
  project: Project;
  activeRoom: RoomConfig;
  activeResult: StructuralResult;
  projectRoomResults: Array<{ room: RoomConfig; result: StructuralResult }>;
  onUpdateRoom: (patch: Partial<RoomConfig>) => void;
}

type ScopeMode = 'room' | 'project';
type CategoryFilter = 'Tutti' | BomItem['category'];

export const BomView: React.FC<BomViewProps> = ({
  project,
  activeRoom,
  activeResult,
  projectRoomResults,
  onUpdateRoom,
}) => {
  const [scope, setScope] = useState<ScopeMode>('room');
  const [category, setCategory] = useState<CategoryFilter>('Tutti');
  const [showQuickCalc, setShowQuickCalc] = useState(false);

  const [quickL, setQuickL] = useState<number>(() => Number((activeRoom.lengthMm / 1000).toFixed(2)));
  const [quickW, setQuickW] = useState<number>(() => Number((activeRoom.widthMm / 1000).toFixed(2)));
  const [quickRoomH, setQuickRoomH] = useState<number>(() => Number((activeRoom.roomHeightMm / 1000).toFixed(2)));
  const [quickCeilH, setQuickCeilH] = useState<number>(() => Number((activeRoom.ceilingHeightMm / 1000).toFixed(2)));
  const [quickWaste, setQuickWaste] = useState<number>(5);

  const quickComputo = useMemo(
    () => calcolaComputoDaDimensioni(quickL, quickW, quickRoomH, quickCeilH, quickWaste),
    [quickL, quickW, quickRoomH, quickCeilH, quickWaste]
  );

  const summaryComputo = useMemo(() => {
    if (scope === 'room') return activeResult.computoMetrico;
    const acc = {
      scartoPercent: activeRoom.wastePercent,
      pannelliNetti: 0,
      pannelliScarto: 0,
      pannelliM2Netti: 0,
      pannelliM2Scarto: 0,
      primariMetriNetti: 0,
      primariMetriScarto: 0,
      primariBarreNetti: 0,
      primariBarreScarto: 0,
      t1200Netti: 0,
      t1200Scarto: 0,
      t600Netti: 0,
      t600Scarto: 0,
      secondariMetriNetti: 0,
      secondariMetriScarto: 0,
      angolariMetriNetti: 0,
      angolariMetriScarto: 0,
      angolariBarreNetti: 0,
      angolariBarreScarto: 0,
      pendiniNetti: 0,
      pendiniScarto: 0,
      plenumMm: activeResult.effectivePlenumMm,
      taglioPendinoMm: activeResult.hangerCutLengthMm,
    };

    for (const { result } of projectRoomResults) {
      const cm = result.computoMetrico;
      acc.pannelliNetti += cm.pannelli60x60.pezziNetti;
      acc.pannelliScarto += cm.pannelli60x60.pezziConScarto;
      acc.pannelliM2Netti += cm.pannelli60x60.m2Netti;
      acc.pannelliM2Scarto += cm.pannelli60x60.m2ConScarto;
      acc.primariMetriNetti += cm.profiliPrimari.metriNetti;
      acc.primariMetriScarto += cm.profiliPrimari.metriConScarto;
      acc.primariBarreNetti += cm.profiliPrimari.barreNetti;
      acc.primariBarreScarto += cm.profiliPrimari.barreConScarto;
      acc.t1200Netti += cm.profiliSecondari.traversini1200Netti;
      acc.t1200Scarto += cm.profiliSecondari.traversini1200ConScarto;
      acc.t600Netti += cm.profiliSecondari.traversini600Netti;
      acc.t600Scarto += cm.profiliSecondari.traversini600ConScarto;
      acc.secondariMetriNetti += cm.profiliSecondari.metriNetti;
      acc.secondariMetriScarto += cm.profiliSecondari.metriConScarto;
      acc.angolariMetriNetti += cm.angolariPerimetrali.metriNetti;
      acc.angolariMetriScarto += cm.angolariPerimetrali.metriConScarto;
      acc.angolariBarreNetti += cm.angolariPerimetrali.barreNetti;
      acc.angolariBarreScarto += cm.angolariPerimetrali.barreConScarto;
      acc.pendiniNetti += cm.pendini.pezziNetti;
      acc.pendiniScarto += cm.pendini.pezziConScarto;
    }

    return {
      dimensioni: {
        lunghezzaM: 0,
        larghezzaM: 0,
        superficieNettaM2: projectRoomResults.reduce((s, r) => s + r.result.areaNetM2, 0),
        perimetroNettoM: acc.angolariMetriNetti,
        plenumMm: acc.plenumMm,
        taglioPendinoMm: acc.taglioPendinoMm,
      },
      scartoPercent: acc.scartoPercent,
      fattoreScarto: 1 + acc.scartoPercent / 100,
      pannelli60x60: {
        interi: projectRoomResults.reduce((s, r) => s + r.result.fullTileCount, 0),
        tagliati: projectRoomResults.reduce((s, r) => s + r.result.cutTileCount, 0),
        corpiIncassoSottratti: projectRoomResults.reduce(
          (s, r) => s + r.result.computoMetrico.pannelli60x60.corpiIncassoSottratti,
          0
        ),
        pezziNetti: acc.pannelliNetti,
        pezziConScarto: acc.pannelliScarto,
        m2Netti: acc.pannelliM2Netti,
        m2ConScarto: acc.pannelliM2Scarto,
      },
      profiliPrimari: {
        lunghezzaBarraMm: 3600,
        numeroLinee: projectRoomResults.reduce((s, r) => s + r.result.mainRunners.length, 0),
        metriNetti: acc.primariMetriNetti,
        metriConScarto: acc.primariMetriScarto,
        barreNetti: acc.primariBarreNetti,
        barreConScarto: acc.primariBarreScarto,
      },
      profiliSecondari: {
        traversini1200Netti: acc.t1200Netti,
        traversini1200ConScarto: acc.t1200Scarto,
        traversini600Netti: acc.t600Netti,
        traversini600ConScarto: acc.t600Scarto,
        totalePezziNetti: acc.t1200Netti + acc.t600Netti,
        totalePezziConScarto: acc.t1200Scarto + acc.t600Scarto,
        metriNetti: acc.secondariMetriNetti,
        metriConScarto: acc.secondariMetriScarto,
      },
      angolariPerimetrali: {
        lunghezzaBarraMm: 3000,
        metriNetti: acc.angolariMetriNetti,
        metriConScarto: acc.angolariMetriScarto,
        barreNetti: acc.angolariBarreNetti,
        barreConScarto: acc.angolariBarreScarto,
      },
      pendini: {
        passoMm: activeRoom.hangerSpacingMm,
        pezziNetti: acc.pendiniNetti,
        pezziConScarto: acc.pendiniScarto,
        taglioStimatoMm: acc.taglioPendinoMm,
      },
    };
  }, [scope, activeResult, activeRoom.wastePercent, activeRoom.hangerSpacingMm, projectRoomResults]);

  const aggregatedBom = useMemo(() => {
    if (scope === 'room') return activeResult.bom;
    const map = new Map<string, BomItem>();
    for (const { result } of projectRoomResults) {
      for (const item of result.bom) {
        const key = `${item.sku}::${item.description}`;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, { ...item });
        } else {
          existing.netQty += item.netQty;
          existing.grossQty += item.grossQty;
          if (item.netPieces !== undefined) {
            existing.netPieces = (existing.netPieces || 0) + item.netPieces;
          }
          if (item.grossPieces !== undefined) {
            existing.grossPieces = (existing.grossPieces || 0) + item.grossPieces;
          }
          existing.packsRequired = Math.ceil(
            (existing.grossPieces ?? existing.grossQty) / Math.max(1, existing.packSize)
          );
          existing.totalPrice += item.totalPrice;
        }
      }
    }
    return Array.from(map.values());
  }, [scope, activeResult.bom, projectRoomResults]);

  const filteredBom = useMemo(
    () => (category === 'Tutti' ? aggregatedBom : aggregatedBom.filter((i) => i.category === category)),
    [aggregatedBom, category]
  );

  const totalCost = useMemo(() => filteredBom.reduce((s, i) => s + i.totalPrice, 0), [filteredBom]);
  const totalArea = useMemo(
    () =>
      scope === 'room'
        ? activeResult.areaNetM2
        : projectRoomResults.reduce((s, r) => s + r.result.areaNetM2, 0),
    [scope, activeResult.areaNetM2, projectRoomResults]
  );

  const handlePriceChange = (sku: string, valueStr: string) => {
    const val = parseFloat(valueStr);
    if (Number.isNaN(val) || val < 0) return;
    onUpdateRoom({
      priceOverrides: {
        ...activeRoom.priceOverrides,
        [sku]: val,
      },
    });
  };

  const handleResetPrices = () => {
    onUpdateRoom({ priceOverrides: {} });
  };

  const handleExportCsv = () => {
    const headers = [
      'Codice',
      'Categoria',
      'Descrizione',
      'UM',
      'Qta Netta',
      'Pezzi Netti',
      'Sfrido %',
      'Qta Ordine',
      'Pezzi Ordine',
      'Imballi',
      'Prezzo Unitario EUR',
      'Totale EUR',
    ];
    const rows = filteredBom.map((item) => [
      item.sku,
      item.category,
      `"${item.description.replace(/"/g, '""')}"`,
      item.unit,
      item.netQty.toFixed(2),
      String(item.netPieces ?? Math.ceil(item.netQty)),
      item.wastePercent.toFixed(0),
      item.grossQty.toFixed(item.unit === 'm²' ? 2 : 0),
      String(item.grossPieces ?? Math.ceil(item.grossQty)),
      String(item.packsRequired),
      item.unitPrice.toFixed(2),
      item.totalPrice.toFixed(2),
    ]);
    const csv = [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `computo_${project.code}_${scope === 'room' ? activeRoom.code : 'commessa'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* 5-Material Engineering Computo Metrico Summary (with Waste %) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Computo Metrico Controsoffitto 60×60 ({scope === 'room' ? activeRoom.code : 'Commessa'})
            </h2>
            <p className="text-xs text-slate-500">
              Quantità nette da pianta e fabbisogno d&apos;ordine comprensivo di scarto ({summaryComputo.scartoPercent}%).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {scope === 'room' && (
              <div className="flex items-center gap-1.5 text-xs bg-white border border-slate-200 rounded px-2.5 py-1">
                <span className="text-slate-600 font-medium">Scarto:</span>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step={1}
                  value={activeRoom.wastePercent}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v >= 0 && v <= 25) {
                      onUpdateRoom({ wastePercent: v });
                    }
                  }}
                  className="w-12 text-right font-mono tabular-nums font-semibold text-slate-900 focus:outline-none"
                />
                <span className="text-slate-500 font-mono">%</span>
                {activeRoom.wastePercent !== 5 && (
                  <button
                    type="button"
                    onClick={() => onUpdateRoom({ wastePercent: 5 })}
                    className="ml-1 px-1.5 py-0.5 text-[11px] font-mono bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100"
                    title="Imposta scarto standard al 5%"
                  >
                    5%
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowQuickCalc((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                showQuickCalc
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Calcolo da Dimensioni</span>
              {showQuickCalc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-3.5">
            <div className="text-xs text-slate-500">Pannelli 60×60</div>
            <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900">
              {summaryComputo.pannelli60x60.pezziConScarto} pz
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              Netti: {summaryComputo.pannelli60x60.pezziNetti} pz ({summaryComputo.pannelli60x60.m2ConScarto.toFixed(2)} m²)
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-xs text-slate-500">Profili Primari (3600 mm)</div>
            <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900">
              {summaryComputo.profiliPrimari.barreConScarto} barre
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              Netto: {summaryComputo.profiliPrimari.metriNetti.toFixed(1)} ml → {summaryComputo.profiliPrimari.metriConScarto.toFixed(1)} ml
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-xs text-slate-500">Profili Secondari (T)</div>
            <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900">
              {summaryComputo.profiliSecondari.totalePezziConScarto} pz
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              1200 mm: {summaryComputo.profiliSecondari.traversini1200ConScarto} · 600 mm: {summaryComputo.profiliSecondari.traversini600ConScarto}
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-xs text-slate-500">Angolari Perimetrali (3 m)</div>
            <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900">
              {summaryComputo.angolariPerimetrali.barreConScarto} barre
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              Perimetro: {summaryComputo.angolariPerimetrali.metriNetti.toFixed(1)} ml → {summaryComputo.angolariPerimetrali.metriConScarto.toFixed(1)} ml
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-xs text-slate-500">Pendini di Sospensione</div>
            <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900">
              {summaryComputo.pendini.pezziConScarto} pz
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              Netti: {summaryComputo.pendini.pezziNetti} pz · taglio ~{summaryComputo.pendini.taglioStimatoMm} mm
            </div>
          </div>
        </div>

        {/* Interactive Quick Calculator from Room Dimensions */}
        {showQuickCalc && (
          <div className="border-t border-slate-200 bg-blue-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Calcolatore Diretto Computo Metrico da Dimensioni Ambiente
                </div>
                <div className="text-[11px] text-slate-600">
                  Inserisci dimensioni in metri e scarto % (predefinito 5%) per ottenere il fabbisogno immediato o applicarlo alla stanza.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const lenMm = Math.max(1200, Math.min(30000, Math.round(quickL * 1000)));
                  const widMm = Math.max(1200, Math.min(30000, Math.round(quickW * 1000)));
                  const rH = Math.max(2000, Math.min(9000, Math.round(quickRoomH * 1000)));
                  const cH = Math.min(rH - 80, Math.max(1800, Math.round(quickCeilH * 1000)));
                  onUpdateRoom({
                    lengthMm: lenMm,
                    widthMm: widMm,
                    roomHeightMm: rH,
                    ceilingHeightMm: cH,
                    wastePercent: quickWaste,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Applica a {activeRoom.code}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Lunghezza (m)</label>
                <input
                  type="number"
                  min={1.2}
                  max={30}
                  step={0.1}
                  value={quickL}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v >= 0.6) setQuickL(v);
                  }}
                  className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Larghezza (m)</label>
                <input
                  type="number"
                  min={1.2}
                  max={30}
                  step={0.1}
                  value={quickW}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v >= 0.6) setQuickW(v);
                  }}
                  className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Alt. Stanza (m)</label>
                <input
                  type="number"
                  min={2.0}
                  max={9.0}
                  step={0.05}
                  value={quickRoomH}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v >= 2.0) setQuickRoomH(v);
                  }}
                  className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Alt. Controsoffitto (m)</label>
                <input
                  type="number"
                  min={1.8}
                  max={8.9}
                  step={0.05}
                  value={quickCeilH}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v >= 1.8) setQuickCeilH(v);
                  }}
                  className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Scarto (%)</label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step={1}
                  value={quickWaste}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v >= 0 && v <= 25) setQuickWaste(v);
                  }}
                  className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded px-3 py-2 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono tabular-nums">
              <div>
                <span className="text-slate-500 block text-[10px]">Pannelli 60×60 (+{quickComputo.scartoPercent}%)</span>
                <strong className="text-slate-900">
                  {quickComputo.pannelli60x60.pezziConScarto} pz
                </strong>{' '}
                <span className="text-slate-500">({quickComputo.pannelli60x60.pezziNetti} netti)</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Primari 3600 mm</span>
                <strong className="text-slate-900">
                  {quickComputo.profiliPrimari.barreConScarto} barre
                </strong>{' '}
                <span className="text-slate-500">({quickComputo.profiliPrimari.metriConScarto.toFixed(1)} ml)</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Secondari 1200 + 600</span>
                <strong className="text-slate-900">
                  {quickComputo.profiliSecondari.traversini1200ConScarto} +{' '}
                  {quickComputo.profiliSecondari.traversini600ConScarto} pz
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Angolari 3000 mm</span>
                <strong className="text-slate-900">
                  {quickComputo.angolariPerimetrali.barreConScarto} barre
                </strong>{' '}
                <span className="text-slate-500">({quickComputo.angolariPerimetrali.metriConScarto.toFixed(1)} ml)</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Pendini (plenum {quickComputo.dimensioni.plenumMm} mm)</span>
                <strong className="text-slate-900">
                  {quickComputo.pendini.pezziConScarto} pz
                </strong>{' '}
                <span className="text-slate-500">({quickComputo.pendini.pezziNetti} netti)</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top Controls & Totals Strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md">
            <button
              type="button"
              onClick={() => setScope('room')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                scope === 'room' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Locale: {activeRoom.code}
            </button>
            <button
              type="button"
              onClick={() => setScope('project')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                scope === 'project' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Intera Commessa ({project.rooms.length} locali)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(['Tutti', 'Pannelli', 'Orditura', 'Sospensioni', 'Accessori'] as CategoryFilter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                  category === cat
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {scope === 'room' && Object.keys(activeRoom.priceOverrides).length > 0 && (
            <button
              type="button"
              onClick={handleResetPrices}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ripristina Prezzi</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 border border-blue-700 rounded hover:bg-blue-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Esporta CSV</span>
          </button>
        </div>
      </div>

      {/* Material Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4">Codice</th>
                <th className="py-2.5 px-3">Categoria</th>
                <th className="py-2.5 px-3">Descrizione Materiale</th>
                <th className="py-2.5 px-3 text-right">Q.tà Netta</th>
                <th className="py-2.5 px-3 text-right">Scarto</th>
                <th className="py-2.5 px-3 text-right">Q.tà Ordine</th>
                <th className="py-2.5 px-3 text-right">Imballi</th>
                <th className="py-2.5 px-3 text-right">Prezzo Unit. (€)</th>
                <th className="py-2.5 px-4 text-right">Importo (€)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredBom.map((item) => (
                <tr key={`${item.sku}-${item.description}`} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">{item.sku}</td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">{item.category}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{item.description}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {item.netPieces !== undefined
                      ? `${item.netPieces} pz (${item.netQty.toFixed(2)} m²)`
                      : `${item.unit === 'm²' ? item.netQty.toFixed(2) : Math.ceil(item.netQty)} ${item.unit}`}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    +{item.wastePercent}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    {item.grossPieces !== undefined
                      ? `${item.grossPieces} pz (${item.grossQty.toFixed(2)} m²)`
                      : `${item.unit === 'm²' ? item.grossQty.toFixed(2) : Math.ceil(item.grossQty)} ${item.unit}`}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {item.packsRequired} conf.
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {scope === 'room' ? (
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        value={item.unitPrice}
                        onChange={(e) => handlePriceChange(item.sku, e.target.value)}
                        className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                      />
                    ) : (
                      <span className="font-mono tabular-nums text-xs text-slate-700">
                        {item.unitPrice.toFixed(2)}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    € {item.totalPrice.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-300 bg-slate-50">
                <td colSpan={6} className="py-3 px-4 text-xs text-slate-600">
                  Superficie netta considerata:{' '}
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {totalArea.toFixed(2)} m²
                  </span>
                  {' · '}
                  Incidenza materiali:{' '}
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    € {(totalArea > 0 ? totalCost / totalArea : 0).toFixed(2)} / m²
                  </span>
                </td>
                <td colSpan={2} className="py-3 px-3 text-right text-sm font-semibold text-slate-900">
                  Totale Fornitura (IVA escl.)
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums text-base font-bold text-blue-700 whitespace-nowrap">
                  € {totalCost.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
