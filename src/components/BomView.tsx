import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Check, ChevronDown, ChevronUp, Download, RotateCcw, Save, Scissors } from 'lucide-react';
import { calcolaComputoDaDimensioni } from '../engine/computoMetrico';
import { optimizeCeilingCutting } from '../engine/cuttingOptimizer';
import { BomItem, CompanyProfile, PriceOverrides, Project, RoomConfig, StructuralResult } from '../types/ceiling';

interface BomViewProps {
  project: Project;
  activeRoom: RoomConfig;
  activeResult: StructuralResult;
  projectRoomResults: Array<{ room: RoomConfig; result: StructuralResult }>;
  companyProfile: CompanyProfile;
  onUpdateRoom: (patch: Partial<RoomConfig>) => void;
  onSavePricesToGlobalList: (prices: PriceOverrides) => void;
  onApplyGlobalPricesToRoom: () => void;
  onApplyGlobalPricesToAll: () => void;
  onUpdateCompanyProfile: (patch: Partial<CompanyProfile>) => void;
}

type ScopeMode = 'room' | 'project';
type CategoryFilter = 'Tutti' | BomItem['category'];

export const BomView: React.FC<BomViewProps> = ({
  project,
  activeRoom,
  activeResult,
  projectRoomResults,
  companyProfile,
  onUpdateRoom,
  onSavePricesToGlobalList,
  onApplyGlobalPricesToRoom,
  onApplyGlobalPricesToAll,
  onUpdateCompanyProfile,
}) => {
  const [scope, setScope] = useState<ScopeMode>('room');
  const [category, setCategory] = useState<CategoryFilter>('Tutti');
  const [showQuickCalc, setShowQuickCalc] = useState(false);
  const [priceNotice, setPriceNotice] = useState<string | null>(null);

  const [quickL, setQuickL] = useState<number>(() => Number((activeRoom.lengthMm / 1000).toFixed(2)));
  const [quickW, setQuickW] = useState<number>(() => Number((activeRoom.widthMm / 1000).toFixed(2)));
  const [quickRoomH, setQuickRoomH] = useState<number>(() => Number((activeRoom.roomHeightMm / 1000).toFixed(2)));
  const [quickCeilH, setQuickCeilH] = useState<number>(() => Number((activeRoom.ceilingHeightMm / 1000).toFixed(2)));
  const [quickWaste, setQuickWaste] = useState<number>(activeRoom.wastePercent);

  useEffect(() => {
    setQuickL(Number((activeRoom.lengthMm / 1000).toFixed(2)));
    setQuickW(Number((activeRoom.widthMm / 1000).toFixed(2)));
    setQuickRoomH(Number((activeRoom.roomHeightMm / 1000).toFixed(2)));
    setQuickCeilH(Number((activeRoom.ceilingHeightMm / 1000).toFixed(2)));
    setQuickWaste(activeRoom.wastePercent);
  }, [
    activeRoom.id,
    activeRoom.lengthMm,
    activeRoom.widthMm,
    activeRoom.roomHeightMm,
    activeRoom.ceilingHeightMm,
    activeRoom.wastePercent,
  ]);

  const quickComputo = useMemo(
    () => calcolaComputoDaDimensioni(quickL, quickW, quickRoomH, quickCeilH, quickWaste),
    [quickL, quickW, quickRoomH, quickCeilH, quickWaste]
  );

  const summaryComputo = useMemo(() => {
    if (scope === 'room') return activeResult.computoMetrico;
    const acc = {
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
      weightedPlenumSum: 0,
      weightedCutSum: 0,
      totalAreaForWeight: 0,
      weightedWasteSum: 0,
    };

    const mainBarLengths = new Set<number>();
    const wallBarLengths = new Set<number>();
    const hangerSpacings = new Set<number>();

    for (const { room: r, result } of projectRoomResults) {
      const cm = result.computoMetrico;
      const area = Math.max(0, result.areaNetM2);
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

      acc.weightedPlenumSum += result.effectivePlenumMm * area;
      acc.weightedCutSum += result.hangerCutLengthMm * Math.max(1, cm.pendini.pezziNetti);
      acc.weightedWasteSum += cm.scartoPercent * area;
      acc.totalAreaForWeight += area;

      mainBarLengths.add(cm.profiliPrimari.lunghezzaBarraMm);
      wallBarLengths.add(cm.angolariPerimetrali.lunghezzaBarraMm);
      hangerSpacings.add(r.hangerSpacingMm);
    }

    const effectiveWaste =
      acc.totalAreaForWeight > 0
        ? Math.round((acc.weightedWasteSum / acc.totalAreaForWeight) * 10) / 10
        : activeRoom.wastePercent;
    const avgPlenumMm =
      acc.totalAreaForWeight > 0
        ? Math.round(acc.weightedPlenumSum / acc.totalAreaForWeight)
        : activeResult.effectivePlenumMm;
    const avgCutLenMm =
      acc.pendiniNetti > 0
        ? Math.round(acc.weightedCutSum / acc.pendiniNetti)
        : activeResult.hangerCutLengthMm;
    const mainBarLenMm =
      mainBarLengths.size === 1
        ? Array.from(mainBarLengths)[0]
        : activeResult.resolvedProfile?.mainLengthMm || 3600;
    const wallBarLenMm =
      wallBarLengths.size === 1
        ? Array.from(wallBarLengths)[0]
        : activeResult.resolvedWallAngle?.lengthMm || 3000;
    const hangerStepMm =
      hangerSpacings.size === 1
        ? Array.from(hangerSpacings)[0]
        : activeRoom.hangerSpacingMm;

    return {
      dimensioni: {
        lunghezzaM: 0,
        larghezzaM: 0,
        superficieNettaM2: acc.totalAreaForWeight,
        perimetroNettoM: acc.angolariMetriNetti,
        plenumMm: avgPlenumMm,
        taglioPendinoMm: avgCutLenMm,
      },
      scartoPercent: effectiveWaste,
      fattoreScarto: 1 + effectiveWaste / 100,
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
        lunghezzaBarraMm: mainBarLenMm,
        mixedBarLengths: mainBarLengths.size > 1,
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
        lunghezzaBarraMm: wallBarLenMm,
        mixedBarLengths: wallBarLengths.size > 1,
        metriNetti: acc.angolariMetriNetti,
        metriConScarto: acc.angolariMetriScarto,
        barreNetti: acc.angolariBarreNetti,
        barreConScarto: acc.angolariBarreScarto,
      },
      pendini: {
        passoMm: hangerStepMm,
        pezziNetti: acc.pendiniNetti,
        pezziConScarto: acc.pendiniScarto,
        taglioStimatoMm: avgCutLenMm,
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
          map.set(key, { ...item, mixedUnitPrice: false });
        } else {
          const prevUnit = existing.unitPrice;
          existing.mixedUnitPrice =
            Boolean(existing.mixedUnitPrice) || Math.abs(prevUnit - item.unitPrice) > 0.005;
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
          existing.unitPrice =
            existing.grossQty > 0 ? existing.totalPrice / existing.grossQty : prevUnit;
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

  const cuttingSummary = useMemo(() => {
    if (scope === 'room') {
      const mainBarLen = activeResult.resolvedProfile?.mainLengthMm || 3600;
      return { ...optimizeCeilingCutting(activeResult, mainBarLen), mixedBarLengths: false };
    }
    let cutCellsCount = 0;
    let naivePanels = 0;
    let optimizedPanels = 0;
    let segmentCount = 0;
    let netMeters = 0;
    let barsUsed = 0;
    let stockMeters = 0;
    let reusableOffcutsCount = 0;
    const barLengths = new Set<number>();
    for (const { result } of projectRoomResults) {
      const mainBarLen = result.resolvedProfile?.mainLengthMm || 3600;
      barLengths.add(mainBarLen);
      const opt = optimizeCeilingCutting(result, mainBarLen);
      cutCellsCount += opt.tiles.cutCellsCount;
      naivePanels += opt.tiles.naivePanels;
      optimizedPanels += opt.tiles.optimizedPanels;
      segmentCount += opt.mainRunners.segmentCount;
      netMeters += opt.mainRunners.netMeters;
      barsUsed += opt.mainRunners.barsUsed;
      stockMeters += opt.mainRunners.stockMeters;
      reusableOffcutsCount += opt.mainRunners.reusableOffcutsCount;
    }
    const recoveredPanels = Math.max(0, cutCellsCount - optimizedPanels);
    const panelReusePercent = cutCellsCount > 0 ? (recoveredPanels / cutCellsCount) * 100 : 0;
    const realWastePercent =
      stockMeters > 0 ? Math.max(0, ((stockMeters - netMeters) / stockMeters) * 100) : 0;
    const effectiveBarLen =
      barLengths.size === 1
        ? Array.from(barLengths)[0]
        : activeResult.resolvedProfile?.mainLengthMm || 3600;
    return {
      mixedBarLengths: barLengths.size > 1,
      tiles: { cutCellsCount, naivePanels, optimizedPanels, recoveredPanels, panelReusePercent },
      mainRunners: {
        stockBarLengthMm: effectiveBarLen,
        segmentCount,
        netMeters,
        barsUsed,
        stockMeters,
        realWastePercent,
        reusableOffcutsCount,
      },
    };
  }, [scope, activeResult, projectRoomResults]);

  const totalCostAllCategories = useMemo(
    () => aggregatedBom.reduce((s, i) => s + i.totalPrice, 0),
    [aggregatedBom]
  );

  const hasGlobalPrices = Object.keys(companyProfile.globalPriceList || {}).length > 0;
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const triggerNotice = (msg: string) => {
    setPriceNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setPriceNotice(null);
      noticeTimerRef.current = null;
    }, 2400);
  };

  const handleSaveToGlobalList = () => {
    const prices: PriceOverrides = {};
    for (const item of activeResult.bom) {
      prices[item.sku] = item.unitPrice;
    }
    onSavePricesToGlobalList({ ...prices, ...activeRoom.priceOverrides });
    triggerNotice('Listino aziendale salvato');
  };

  const handlePriceChange = (sku: string, valueStr: string) => {
    if (
      !sku ||
      sku.length > 64 ||
      sku === '__proto__' ||
      sku === 'constructor' ||
      sku === 'prototype'
    ) {
      return;
    }
    const val = Number(valueStr);
    if (!Number.isFinite(val) || val < 0 || val > 1000000) return;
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

  const sanitizeCsvCell = (raw: string | number): string => {
    const str = String(raw ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${neutralized.replace(/"/g, '""')}"`;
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
      sanitizeCsvCell(item.sku),
      sanitizeCsvCell(item.category),
      sanitizeCsvCell(item.description),
      sanitizeCsvCell(item.unit),
      item.netQty.toFixed(2),
      String(item.netPieces ?? Math.ceil(item.netQty)),
      item.wastePercent.toFixed(0),
      item.grossQty.toFixed(item.unit === 'm²' ? 2 : 0),
      String(item.grossPieces ?? Math.ceil(item.grossQty)),
      String(item.packsRequired),
      item.unitPrice.toFixed(2),
      item.totalPrice.toFixed(2),
    ]);
    const laborTotal = totalArea * (companyProfile.laborPricePerM2 || 0);
    const grossSubtotal = totalCostAllCategories + laborTotal;
    const discountAmount = grossSubtotal * ((companyProfile.discountPercent || 0) / 100);
    const taxableTotal = Math.max(0, grossSubtotal - discountAmount);
    const vatAmount = taxableTotal * ((companyProfile.vatPercent || 0) / 100);
    const grandTotal = taxableTotal + vatAmount;

    const summaryRows = [
      [],
      ['RIEPILOGO', '', sanitizeCsvCell('Totale Fornitura Materiali (IVA escl.)'), '', '', '', '', '', '', '', '', totalCostAllCategories.toFixed(2)],
      ['RIEPILOGO', '', sanitizeCsvCell(`Manodopera Posa in Opera (${totalArea.toFixed(2)} m2 x ${companyProfile.laborPricePerM2.toFixed(2)} EUR/m2)`), '', '', '', '', '', '', '', '', laborTotal.toFixed(2)],
      ['RIEPILOGO', '', sanitizeCsvCell(`Sconto Applicato (${companyProfile.discountPercent}%)`), '', '', '', '', '', '', '', '', sanitizeCsvCell((-discountAmount).toFixed(2))],
      ['RIEPILOGO', '', sanitizeCsvCell('Imponibile Netto'), '', '', '', '', '', '', '', '', taxableTotal.toFixed(2)],
      ['RIEPILOGO', '', sanitizeCsvCell(`IVA (${companyProfile.vatPercent}%)`), '', '', '', '', '', '', '', '', vatAmount.toFixed(2)],
      ['RIEPILOGO', '', sanitizeCsvCell('TOTALE COMPLESSIVO PREVENTIVO'), '', '', '', '', '', '', '', '', grandTotal.toFixed(2)],
    ];

    const csv = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';')), ...summaryRows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeProjCode = project.code.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeRoomCode = (scope === 'room' ? activeRoom.code : 'commessa').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `computo_${safeProjCode}_${safeRoomCode}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
            <div className="text-xs text-slate-500">
              Profili Primari (
              {'mixedBarLengths' in summaryComputo.profiliPrimari && summaryComputo.profiliPrimari.mixedBarLengths
                ? 'varie lunghezze'
                : `${summaryComputo.profiliPrimari.lunghezzaBarraMm} mm`}
              )
            </div>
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
            <div className="text-xs text-slate-500">
              Angolari Perimetrali (
              {'mixedBarLengths' in summaryComputo.angolariPerimetrali && summaryComputo.angolariPerimetrali.mixedBarLengths
                ? 'varie'
                : `${summaryComputo.angolariPerimetrali.lunghezzaBarraMm} mm`}
              )
            </div>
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

        <div className="flex flex-wrap items-center gap-2">
          {priceNotice && (
            <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
              {priceNotice}
            </span>
          )}
          {scope === 'room' && (
            <button
              type="button"
              onClick={handleSaveToGlobalList}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
              title="Salva i prezzi correnti della stanza nel Listino Aziendale riutilizzabile"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Salva in Listino</span>
            </button>
          )}
          {hasGlobalPrices && (
            <button
              type="button"
              onClick={() => {
                if (scope === 'room') {
                  onApplyGlobalPricesToRoom();
                  triggerNotice('Listino applicato alla stanza');
                } else {
                  onApplyGlobalPricesToAll();
                  triggerNotice('Listino applicato a tutta la commessa');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
              title="Applica i prezzi del Listino Aziendale salvato"
            >
              <span>{scope === 'room' ? 'Applica Listino' : 'Applica a tutte'}</span>
            </button>
          )}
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
                        {item.mixedUnitPrice ? (
                          <span className="ml-1 text-[10px] text-amber-700 font-sans">(media)</span>
                        ) : null}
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

      {/* Cutting & Scrap Optimizer Card */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Ottimizzazione Tagli e Recupero Sfridi ({scope === 'room' ? activeRoom.code : 'Commessa'})
            </h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Accoppiamento ritagli 2D (lama 4 mm) + bin-packing lineare FFD barre{' '}
            {cuttingSummary.mixedBarLengths
              ? '(miste per locale)'
              : `${cuttingSummary.mainRunners.stockBarLengthMm} mm`}{' '}
            (lama 3 mm)
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="p-3.5 space-y-1">
            <div className="text-xs font-medium text-slate-600">Recupero Ritagli Pannelli 60×60</div>
            <div className="font-mono tabular-nums text-sm text-slate-900">
              <strong className="text-base">{cuttingSummary.tiles.optimizedPanels}</strong> pannelli reali su{' '}
              <strong>{cuttingSummary.tiles.cutCellsCount}</strong> moduli tagliati
              {cuttingSummary.tiles.recoveredPanels > 0 && (
                <span className="ml-2 text-emerald-700 font-semibold">
                  (risparmio {cuttingSummary.tiles.recoveredPanels} pz · -{cuttingSummary.tiles.panelReusePercent.toFixed(0)}%)
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500">
              Verifica geometrica di riutilizzo dello stesso pannello per fasce opposte o ritagli perimetrali speculari.
            </div>
          </div>

          <div className="p-3.5 space-y-1">
            <div className="text-xs font-medium text-slate-600">
              Taglio Lineare Barre Portanti (
              {cuttingSummary.mixedBarLengths
                ? 'varie lunghezze'
                : `${cuttingSummary.mainRunners.stockBarLengthMm} mm`}
              )
            </div>
            <div className="font-mono tabular-nums text-sm text-slate-900">
              <strong className="text-base">{cuttingSummary.mainRunners.barsUsed}</strong> barre reali (
              {cuttingSummary.mainRunners.stockMeters.toFixed(1)} ml) su{' '}
              <strong>{cuttingSummary.mainRunners.netMeters.toFixed(1)}</strong> ml netti
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500">
              Scarto reale da taglio: <strong>{cuttingSummary.mainRunners.realWastePercent.toFixed(1)}%</strong> · Spezzoni riutilizzabili ≥ 60 cm:{' '}
              <strong>{cuttingSummary.mainRunners.reusableOffcutsCount}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Complete Quote Summary (Materials + Labor + Discount + VAT) */}
      {(() => {
        const laborTotal = totalArea * (companyProfile.laborPricePerM2 || 0);
        const grossSubtotal = totalCostAllCategories + laborTotal;
        const discountAmount = grossSubtotal * ((companyProfile.discountPercent || 0) / 100);
        const taxableTotal = Math.max(0, grossSubtotal - discountAmount);
        const vatAmount = taxableTotal * ((companyProfile.vatPercent || 0) / 100);
        const grandTotal = taxableTotal + vatAmount;
        return (
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Stima Economica Completa (Materiali + Posa + IVA)
                </h3>
                <p className="text-xs text-slate-500">
                  Questi parametri vengono salvati automaticamente nel profilo ditta e inclusi nella Scheda Stampa.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  <span className="text-slate-600">Posa €/m²:</span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    step={0.5}
                    value={companyProfile.laborPricePerM2}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      onUpdateCompanyProfile({
                        laborPricePerM2: Number.isFinite(n) ? Math.max(0, Math.min(500, n)) : 0,
                      });
                    }}
                    className="w-16 text-right font-mono tabular-nums font-semibold bg-white border border-slate-200 rounded px-1.5 py-0.5"
                  />
                </label>
                <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  <span className="text-slate-600">Sconto %:</span>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    step={1}
                    value={companyProfile.discountPercent}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      onUpdateCompanyProfile({
                        discountPercent: Number.isFinite(n) ? Math.max(0, Math.min(80, n)) : 0,
                      });
                    }}
                    className="w-14 text-right font-mono tabular-nums font-semibold bg-white border border-slate-200 rounded px-1.5 py-0.5"
                  />
                </label>
                <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  <span className="text-slate-600">IVA %:</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={1}
                    value={companyProfile.vatPercent}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      onUpdateCompanyProfile({
                        vatPercent: Number.isFinite(n) ? Math.max(0, Math.min(50, n)) : 0,
                      });
                    }}
                    className="w-14 text-right font-mono tabular-nums font-semibold bg-white border border-slate-200 rounded px-1.5 py-0.5"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 text-xs font-mono tabular-nums">
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                <div className="font-sans text-[11px] text-slate-500">Materiali</div>
                <div className="mt-0.5 font-semibold text-slate-900">€ {totalCostAllCategories.toFixed(2)}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                <div className="font-sans text-[11px] text-slate-500">
                  Posa ({totalArea.toFixed(1)} m²)
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">€ {laborTotal.toFixed(2)}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                <div className="font-sans text-[11px] text-slate-500">
                  Imponibile {companyProfile.discountPercent > 0 ? `(-${companyProfile.discountPercent}%)` : ''}
                </div>
                <div className="mt-0.5 font-semibold text-slate-900">€ {taxableTotal.toFixed(2)}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                <div className="font-sans text-[11px] text-slate-500">IVA ({companyProfile.vatPercent}%)</div>
                <div className="mt-0.5 font-semibold text-slate-900">€ {vatAmount.toFixed(2)}</div>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded p-2.5">
                <div className="font-sans text-[11px] text-blue-800 font-medium">Totale Preventivo</div>
                <div className="mt-0.5 text-sm font-bold text-blue-800">€ {grandTotal.toFixed(2)}</div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
