import React from 'react';
import { PANEL_PRESETS, PROFILE_PRESETS } from '../engine/catalog';
import { Project, RoomConfig, StructuralResult } from '../types/ceiling';
import { StatusLabel } from './StatusLabel';

interface StructuralViewProps {
  project: Project;
  room: RoomConfig;
  result: StructuralResult;
  onUpdateRoom: (patch: Partial<RoomConfig>) => void;
}

export const StructuralView: React.FC<StructuralViewProps> = ({
  room,
  result,
  onUpdateRoom,
}) => {
  const panelPreset = PANEL_PRESETS.find((p) => p.id === room.panelTypeId) || PANEL_PRESETS[0];
  const profile = PROFILE_PRESETS[room.profileSystemId];

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Carico Reale / Di Calcolo</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">
            {result.totalLoadKgM2.toFixed(1)} <span className="text-sm font-normal text-slate-500">kg/m²</span>
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-xs text-slate-500">
            Con margine (×{room.safetyFactor.toFixed(1)}): {result.designLoadKgM2.toFixed(1)} kg/m²
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Peso Totale Sospeso</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">
            {result.totalCeilingWeightKg.toFixed(0)} <span className="text-sm font-normal text-slate-500">kg</span>
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-xs text-slate-500">
            Su {result.areaNetM2.toFixed(2)} m² netti
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Carico Medio per Pendino</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-slate-900">
            {result.avgHangerLoadKg.toFixed(1)}{' '}
            <span className="text-sm font-normal text-slate-500">
              / {result.hangerCapacityKg} kg max
            </span>
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-xs text-slate-500">
            {result.hangers.length} pendini · Passo {room.hangerSpacingMm} mm
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Esito Dimensionamento</div>
          <div className="mt-2">
            <StatusLabel status={result.overallStatus} />
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {result.checks.filter((c) => c.status === 'ok').length}/{result.checks.length} controlli superati
          </div>
        </div>
      </div>

      {/* Main Split: Quick Load & Safety Config + 4 Simple Verification Rows */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="p-4">
            <h3 className="text-sm font-semibold text-slate-900">Composizione dei Pesi e Sicurezza</h3>
            <p className="mt-1 text-xs text-slate-500">
              Regola rapidamente passo pendini e margine di sicurezza per verificare la tenuta.
            </p>
          </div>

          <div className="p-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Coefficiente di Sicurezza</label>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded border border-slate-200">
                {[1.3, 1.5, 2.0].map((sf) => (
                  <button
                    key={sf}
                    type="button"
                    onClick={() => onUpdateRoom({ safetyFactor: sf })}
                    className={`py-1.5 text-xs font-mono font-medium rounded transition-colors ${
                      room.safetyFactor === sf
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    × {sf.toFixed(1)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Passo Pendini (mm)</label>
              <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-100 rounded border border-slate-200">
                {[600, 900, 1200, 1500].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onUpdateRoom({ hangerSpacingMm: sp })}
                    className={`py-1.5 text-xs font-mono font-medium rounded transition-colors ${
                      room.hangerSpacingMm === sp
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Sovraccarico Isolante / Impianti (kg/m²)
              </label>
              <input
                type="number"
                step={0.5}
                min={0}
                max={25}
                value={room.additionalLoadKgM2}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) onUpdateRoom({ additionalLoadKgM2: Math.max(0, Math.min(25, v)) });
                }}
                className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="p-4 bg-slate-50/70 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Pannelli ({panelPreset.material})</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {result.panelWeightKgM2.toFixed(2)} kg/m²
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Orditura ({profile.seriesLabel})</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {result.gridWeightKgM2.toFixed(2)} kg/m²
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Isolante / carichi extra</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {room.additionalLoadKgM2.toFixed(2)} kg/m²
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Plafoniere / botole inserite</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {result.fixturesTotalKg.toFixed(1)} kg tot
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between font-semibold text-slate-900">
              <span>Totale medio al m²</span>
              <span className="font-mono tabular-nums">{result.totalLoadKgM2.toFixed(2)} kg/m²</span>
            </div>
          </div>
        </div>

        {/* Simplified Verification Table */}
        <div className="xl:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Verifiche Pratiche di Tenuta — {room.code} {room.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Confronto diretto tra carico applicato e portata massima di profili, traversini e pendini
                </p>
              </div>
              <StatusLabel status={result.overallStatus} />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-4">Elemento</th>
                    <th className="py-2.5 px-3">Controllo</th>
                    <th className="py-2.5 px-3 text-right">Valore Reale</th>
                    <th className="py-2.5 px-3 text-right">Limite Max</th>
                    <th className="py-2.5 px-3 w-36">Impegno</th>
                    <th className="py-2.5 px-4 text-right">Esito</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {result.checks.map((chk) => {
                    const pct = Math.min(999, Math.round(chk.utilizationRatio * 100));
                    const barColor =
                      chk.status === 'ok'
                        ? 'bg-emerald-600'
                        : chk.status === 'warning'
                        ? 'bg-amber-600'
                        : 'bg-red-600';

                    return (
                      <tr key={chk.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 align-top font-mono text-xs text-slate-500 whitespace-nowrap">
                          {chk.category}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="font-medium text-slate-900 text-xs sm:text-sm">{chk.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">{chk.note}</div>
                        </td>
                        <td className="py-3 px-3 align-top text-right font-mono tabular-nums text-xs sm:text-sm whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {chk.demandValue.toFixed(chk.unit === 'mm' ? 2 : 1)} {chk.unit}
                          </div>
                          <div className="text-[11px] text-slate-400">{chk.demandLabel}</div>
                        </td>
                        <td className="py-3 px-3 align-top text-right font-mono tabular-nums text-xs sm:text-sm whitespace-nowrap">
                          <div className="text-slate-700">
                            {chk.capacityValue.toFixed(chk.unit === 'mm' ? 2 : 1)} {chk.unit}
                          </div>
                          <div className="text-[11px] text-slate-400">{chk.capacityLabel}</div>
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-700 mb-1">
                            <span>{pct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${barColor}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top text-right">
                          <StatusLabel status={chk.status} compact />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {room.plenumHeightMm > 600 && !room.stabilityBracingEnabled && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-900">
              Nota di posa: con un plenum di{' '}
              <strong className="font-mono tabular-nums">{room.plenumHeightMm} mm</strong> (&gt; 600 mm)
              è consigliabile attivare i <strong>Rinforzi laterali anti-oscillazione</strong> nel pannello del
              locale o ridurre il passo dei pendini con pendini rigidi Nonius.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
