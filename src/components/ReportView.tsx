import React from 'react';
import { Printer } from 'lucide-react';
import { PANEL_PRESETS, PROFILE_PRESETS } from '../engine/catalog';
import { Project, RoomConfig, StructuralResult } from '../types/ceiling';
import { CadPlanCanvas } from './CadPlanCanvas';
import { StatusLabel } from './StatusLabel';

interface ReportViewProps {
  project: Project;
  activeRoom: RoomConfig;
  activeResult: StructuralResult;
  projectRoomResults: Array<{ room: RoomConfig; result: StructuralResult }>;
}

export const ReportView: React.FC<ReportViewProps> = ({
  project,
  activeRoom,
  activeResult,
  projectRoomResults,
}) => {
  const activePanel = PANEL_PRESETS.find((p) => p.id === activeRoom.panelTypeId) || PANEL_PRESETS[0];
  const activeProfile = PROFILE_PRESETS[activeRoom.profileSystemId];

  const totalProjectArea = projectRoomResults.reduce((s, r) => s + r.result.areaNetM2, 0);
  const totalProjectCost = projectRoomResults.reduce((s, r) => s + r.result.totalMaterialCost, 0);

  return (
    <div className="space-y-4">
      <div className="no-print bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Anteprima Scheda Tecnica e Computo</h2>
          <p className="text-xs text-slate-500">
            Documento pronto per stampa su carta o esportazione in PDF tramite finestra di stampa.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          <span>Stampa / Salva PDF</span>
        </button>
      </div>

      {/* Printable A4 Sheet */}
      <div className="bg-white border border-slate-200 rounded-lg p-8 print-only-full space-y-8 max-w-5xl mx-auto">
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
                    {PROFILE_PRESETS[r.profileSystemId]?.seriesLabel || r.profileSystemId}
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
          <CadPlanCanvas room={activeRoom} result={activeResult} printMode />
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
                <tr key={item.sku}>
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

        <footer className="border-t border-slate-200 pt-3 flex items-center justify-between text-[11px] text-slate-500">
          <span>Stima tecnica di posa e fabbisogno materiali — Verificare il supporto del solaio in cantiere.</span>
          <span className="font-mono">Struttura60 · {project.code}</span>
        </footer>
      </div>
    </div>
  );
};
