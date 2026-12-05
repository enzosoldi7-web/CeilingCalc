import React, { useMemo, useState } from 'react';
import { Building2, ChevronDown, ChevronUp, Printer } from 'lucide-react';
import { BomItem, CompanyProfile, Project, RoomConfig, StructuralResult } from '../types/ceiling';
import { CadPlanCanvas } from './CadPlanCanvas';
import { StatusLabel } from './StatusLabel';
import { VerticalSectionSvg } from './VerticalSectionSvg';

interface ReportViewProps {
  project: Project;
  activeRoom: RoomConfig;
  activeResult: StructuralResult;
  projectRoomResults: Array<{ room: RoomConfig; result: StructuralResult }>;
  companyProfile: CompanyProfile;
  onUpdateCompanyProfile: (patch: Partial<CompanyProfile>) => void;
}

export const ReportView: React.FC<ReportViewProps> = ({
  project,
  activeRoom,
  activeResult,
  projectRoomResults,
  companyProfile,
  onUpdateCompanyProfile,
}) => {
  const [showCompanyEditor, setShowCompanyEditor] = useState(false);
  const activePanel = activeResult.resolvedPanel;
  const activeProfile = activeResult.resolvedProfile;

  const totalProjectArea = projectRoomResults.reduce((s, r) => s + r.result.areaNetM2, 0);
  const totalProjectCost = projectRoomResults.reduce((s, r) => s + r.result.totalMaterialCost, 0);

  const projectAggregatedBom = useMemo(() => {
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
          existing.unitPrice =
            existing.grossQty > 0 ? existing.totalPrice / existing.grossQty : existing.unitPrice;
        }
      }
    }
    return Array.from(map.values());
  }, [projectRoomResults]);

  const laborTotal = totalProjectArea * (companyProfile.laborPricePerM2 || 0);
  const grossSubtotal = totalProjectCost + laborTotal;
  const discountAmount = grossSubtotal * ((companyProfile.discountPercent || 0) / 100);
  const taxableTotal = Math.max(0, grossSubtotal - discountAmount);
  const vatAmount = taxableTotal * ((companyProfile.vatPercent || 0) / 100);
  const grandTotal = taxableTotal + vatAmount;

  return (
    <div className="space-y-4">
      <div className="no-print bg-white border border-slate-200 rounded-lg px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Anteprima Scheda Tecnica e Preventivo</h2>
            <p className="text-xs text-slate-500">
              Documento pronto per stampa su carta o esportazione in PDF comprensivo di pianta, sezione e preventivo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCompanyEditor((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                showCompanyEditor
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Dati Ditta &amp; Preventivo</span>
              {showCompanyEditor ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Stampa / Salva PDF</span>
            </button>
          </div>
        </div>

        {showCompanyEditor && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Ragione Sociale Ditta</label>
                <input
                  type="text"
                  value={companyProfile.companyName}
                  onChange={(e) => onUpdateCompanyProfile({ companyName: e.target.value })}
                  placeholder="Es. EdilControsoffitti S.r.l."
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">P.IVA / Codice Fiscale</label>
                <input
                  type="text"
                  value={companyProfile.vatNumber}
                  onChange={(e) => onUpdateCompanyProfile({ vatNumber: e.target.value })}
                  placeholder="IT01234567890"
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Indirizzo Sede</label>
                <input
                  type="text"
                  value={companyProfile.address}
                  onChange={(e) => onUpdateCompanyProfile({ address: e.target.value })}
                  placeholder="Via Roma 12, Milano"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Telefono</label>
                <input
                  type="text"
                  value={companyProfile.phone}
                  onChange={(e) => onUpdateCompanyProfile({ phone: e.target.value })}
                  placeholder="02 1234567"
                  className="w-full px-2.5 py-1.5 font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Email / PEC</label>
                <input
                  type="text"
                  value={companyProfile.email}
                  onChange={(e) => onUpdateCompanyProfile({ email: e.target.value })}
                  placeholder="info@ditta.it"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Posa €/m²</label>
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
                    className="w-full px-2 py-1.5 font-mono tabular-nums bg-white border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Sconto %</label>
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
                    className="w-full px-2 py-1.5 font-mono tabular-nums bg-white border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">IVA %</label>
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
                    className="w-full px-2 py-1.5 font-mono tabular-nums bg-white border border-slate-200 rounded"
                  />
                </div>
              </div>
            </div>
            <div className="text-xs">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Note e Condizioni di Offerta</label>
              <textarea
                rows={2}
                value={companyProfile.quoteNotes}
                onChange={(e) => onUpdateCompanyProfile({ quoteNotes: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        )}
      </div>

      {/* Printable A4 Sheet */}
      <div className="bg-white border border-slate-200 rounded-lg p-8 print-only-full space-y-8 max-w-5xl mx-auto">
        {(companyProfile.companyName || companyProfile.vatNumber) && (
          <div className="border-b border-slate-200 pb-3 flex flex-wrap items-start justify-between gap-4 text-xs text-slate-600">
            <div>
              <div className="text-sm font-bold text-slate-900">
                {companyProfile.companyName || 'Ditta Posatrice'}
              </div>
              {companyProfile.address && <div>{companyProfile.address}</div>}
            </div>
            <div className="text-right font-mono">
              {companyProfile.vatNumber && <div>P.IVA / CF: {companyProfile.vatNumber}</div>}
              {(companyProfile.phone || companyProfile.email) && (
                <div className="font-sans">
                  {[companyProfile.phone, companyProfile.email].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
          </div>
        )}

        <header className="border-b-2 border-slate-900 pb-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-slate-500 uppercase tracking-wider">
              Scheda Tecnica di Posa e Dimensionamento Controsoffitto 60×60
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{project.name}</h1>
            <div className="mt-1 text-xs text-slate-600">
              Commessa <span className="font-mono font-semibold">{project.code}</span> · Cliente:{' '}
              <strong>{project.client}</strong>
              {project.clientAddress ? ` (${project.clientAddress})` : ''} · Cantiere: {project.location}
            </div>
            {project.clientContact && (
              <div className="mt-0.5 text-xs text-slate-500">Contatti cliente: {project.clientContact}</div>
            )}
          </div>
          <div className="text-right text-xs text-slate-600 font-mono">
            <div>Tecnico: {project.designer}</div>
            <div>Data: {new Date().toLocaleDateString('it-IT')}</div>
          </div>
        </header>

        {/* Section 1: Project Overview */}
        <section className="print-break-inside-avoid space-y-3">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-1">
            01. Riepilogo Stanze della Commessa ({project.rooms.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Superficie Totale Netta</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900">
                {totalProjectArea.toFixed(2)} m²
              </div>
            </div>
            <div>
              <div className="text-slate-500">Stima Totale Materiali</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900">
                € {totalProjectCost.toFixed(2)} (IVA escl.)
              </div>
            </div>
            <div>
              <div className="text-slate-500">Note di Cantiere</div>
              <div className="text-slate-800">{project.notes || '—'}</div>
            </div>
          </div>

          <table className="w-full text-left border-collapse text-xs mt-2">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-slate-700">
                <th className="py-2 px-2">Stanza</th>
                <th className="py-2 px-2 text-right">Area (m²)</th>
                <th className="py-2 px-2 text-right">H Stanza / Off.</th>
                <th className="py-2 px-2">Orditura</th>
                <th className="py-2 px-2 text-right">Carico (kg/m²)</th>
                <th className="py-2 px-2 text-right">Pendini (pz)</th>
                <th className="py-2 px-2 text-right">Esito</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {projectRoomResults.map(({ room: r, result: res }) => (
                <tr key={r.id}>
                  <td className="py-2 px-2 font-medium text-slate-900">
                    {r.code} — {r.name}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{res.areaNetM2.toFixed(2)}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {(res.effectiveRoomHeightMm / 1000).toFixed(2)} / {(res.effectiveCeilingHeightMm / 1000).toFixed(2)} m
                  </td>
                  <td className="py-2 px-2 font-mono">
                    {res.resolvedProfile?.seriesLabel || r.profileSystemId}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{res.totalLoadKgM2.toFixed(1)}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{res.hangers.length}</td>
                  <td className="py-2 px-2 text-right">
                    <StatusLabel status={res.overallStatus} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Section 2: Active Room CAD Plan */}
        <section className="print-break-inside-avoid space-y-3">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-1">
            02. Schema di Posa 60×60 — {activeRoom.code} {activeRoom.name}
          </h2>
          <div className="text-xs text-slate-600">
            Pannello: <strong>{activePanel.name}</strong> · Struttura: <strong>{activeProfile.name}</strong> · Passo
            pendini: <span className="font-mono">{activeRoom.hangerSpacingMm} mm</span> · H Stanza:{' '}
            <span className="font-mono">{activeResult.effectiveRoomHeightMm} mm</span> · H Controsoffitto:{' '}
            <span className="font-mono">{activeResult.effectiveCeilingHeightMm} mm</span> (Plenum{' '}
            <span className="font-mono">{activeResult.effectivePlenumMm} mm</span>)
            {(activeRoom.obstacles || []).length > 0 && (
              <div className="mt-1 text-slate-600">
                Obblighi e abbassi ({activeRoom.obstacles.length}):{' '}
                {activeRoom.obstacles
                  .map((o) =>
                    `${o.label || o.type} (${o.widthMm}×${o.depthMm} mm${
                      o.elevationMm ? ` · H ${(o.elevationMm / 1000).toFixed(2)} m` : ''
                    })`
                  )
                  .join(' · ')}
              </div>
            )}
          </div>
          <CadPlanCanvas project={project} room={activeRoom} result={activeResult} printMode />
          <VerticalSectionSvg room={activeRoom} result={activeResult} printMode />
        </section>

        {/* Section 3: Practical Load Checks */}
        <section className="print-break-inside-avoid space-y-3">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-1">
            03. Verifiche di Carico e Tenuta — {activeRoom.code}
          </h2>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-slate-700">
                <th className="py-2 px-2">Elemento</th>
                <th className="py-2 px-2">Controllo</th>
                <th className="py-2 px-2 text-right">Valore Reale</th>
                <th className="py-2 px-2 text-right">Limite Max</th>
                <th className="py-2 px-2 text-right">Impegno</th>
                <th className="py-2 px-2 text-right">Esito</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeResult.checks.map((chk) => (
                <tr key={chk.id}>
                  <td className="py-2 px-2 font-mono text-slate-600">{chk.category}</td>
                  <td className="py-2 px-2 font-medium text-slate-900">{chk.title}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {chk.demandValue.toFixed(chk.unit === 'mm' ? 2 : 1)} {chk.unit}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {chk.capacityValue.toFixed(chk.unit === 'mm' ? 2 : 1)} {chk.unit}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {Math.round(chk.utilizationRatio * 100)}%
                  </td>
                  <td className="py-2 px-2 text-right">
                    <StatusLabel status={chk.status} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Section 4: BOM */}
        <section className="print-break-inside-avoid space-y-3">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-1">
            04. Distinta Materiali di Cantiere — {activeRoom.code}
          </h2>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-slate-700">
                <th className="py-2 px-2">Codice</th>
                <th className="py-2 px-2">Descrizione</th>
                <th className="py-2 px-2 text-right">Netto</th>
                <th className="py-2 px-2 text-right">Ordine (con sfrido)</th>
                <th className="py-2 px-2 text-right">Imballi</th>
                <th className="py-2 px-2 text-right">Importo (€)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {activeResult.bom.map((item) => (
                <tr key={`${item.sku}::${item.description}`}>
                  <td className="py-2 px-2 font-mono text-slate-600">{item.sku}</td>
                  <td className="py-2 px-2 text-slate-900">{item.description}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {item.netPieces !== undefined
                      ? `${item.netPieces} pz (${item.netQty.toFixed(2)} m²)`
                      : `${item.unit === 'm²' ? item.netQty.toFixed(2) : Math.ceil(item.netQty)} ${item.unit}`}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold">
                    {item.grossPieces !== undefined
                      ? `${item.grossPieces} pz (${item.grossQty.toFixed(2)} m²)`
                      : `${item.unit === 'm²' ? item.grossQty.toFixed(2) : Math.ceil(item.grossQty)} ${item.unit}`}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{item.packsRequired}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">€ {item.totalPrice.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-300 font-semibold">
                <td colSpan={5} className="py-2 px-2 text-right">
                  Totale Materiali Locale {activeRoom.code}
                </td>
                <td className="py-2 px-2 text-right font-mono tabular-nums">
                  € {activeResult.totalMaterialCost.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>

        {/* Section 5: Cumulative BOM & Economic Summary */}
        {projectRoomResults.length > 1 && (
          <section className="print-break-inside-avoid space-y-3">
            <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-1">
              05. Distinta Cumulativa Intera Commessa ({projectRoomResults.length} locali)
            </h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-50 text-slate-700">
                  <th className="py-2 px-2">Codice</th>
                  <th className="py-2 px-2">Descrizione</th>
                  <th className="py-2 px-2 text-right">Netto</th>
                  <th className="py-2 px-2 text-right">Ordine (con sfrido)</th>
                  <th className="py-2 px-2 text-right">Imballi</th>
                  <th className="py-2 px-2 text-right">Importo (€)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {projectAggregatedBom.map((item) => (
                  <tr key={`proj-${item.sku}::${item.description}`}>
                    <td className="py-2 px-2 font-mono text-slate-600">{item.sku}</td>
                    <td className="py-2 px-2 text-slate-900">{item.description}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {item.netPieces !== undefined
                        ? `${item.netPieces} pz (${item.netQty.toFixed(2)} m²)`
                        : `${item.unit === 'm²' ? item.netQty.toFixed(2) : Math.ceil(item.netQty)} ${item.unit}`}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold">
                      {item.grossPieces !== undefined
                        ? `${item.grossPieces} pz (${item.grossQty.toFixed(2)} m²)`
                        : `${item.unit === 'm²' ? item.grossQty.toFixed(2) : Math.ceil(item.grossQty)} ${item.unit}`}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{item.packsRequired}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">€ {item.totalPrice.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Economic Quote Summary */}
        <section className="print-break-inside-avoid space-y-3">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-1">
            {projectRoomResults.length > 1 ? '06.' : '05.'} Riepilogo Economico Preventivo
          </h2>
          <div className="border border-slate-200 rounded p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Fornitura materiali e orditura ({project.rooms.length} locali)</span>
              <span className="font-mono tabular-nums font-semibold">€ {totalProjectCost.toFixed(2)}</span>
            </div>
            {companyProfile.laborPricePerM2 > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Manodopera posa in opera ({totalProjectArea.toFixed(2)} m² × € {companyProfile.laborPricePerM2.toFixed(2)}/m²)
                </span>
                <span className="font-mono tabular-nums font-semibold">€ {laborTotal.toFixed(2)}</span>
              </div>
            )}
            {companyProfile.discountPercent > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Sconto applicato ({companyProfile.discountPercent}%)</span>
                <span className="font-mono tabular-nums">- € {discountAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-200 font-semibold">
              <span>Imponibile Netto</span>
              <span className="font-mono tabular-nums">€ {taxableTotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>IVA ({companyProfile.vatPercent}%)</span>
              <span className="font-mono tabular-nums">€ {vatAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t-2 border-slate-900 text-sm font-bold text-slate-900">
              <span>Totale Complessivo Preventivo</span>
              <span className="font-mono tabular-nums">€ {grandTotal.toFixed(2)}</span>
            </div>
          </div>

          {companyProfile.quoteNotes && (
            <div className="text-[11px] text-slate-600 leading-relaxed">
              <strong>Note e condizioni:</strong> {companyProfile.quoteNotes}
            </div>
          )}

          <div className="pt-6 grid grid-cols-2 gap-12 text-xs text-slate-600">
            <div className="border-t border-slate-300 pt-2">
              Timbro e firma Ditta Posatrice
            </div>
            <div className="border-t border-slate-300 pt-2">
              Firma per accettazione Committente
            </div>
          </div>
        </section>

        <footer className="border-t border-slate-200 pt-3 flex items-center justify-between text-[11px] text-slate-500">
          <span>Stima tecnica di posa e fabbisogno materiali — Verificare il supporto del solaio in cantiere.</span>
          <span className="font-mono">CeilingCalc · {project.code}</span>
        </footer>
      </div>
    </div>
  );
};
