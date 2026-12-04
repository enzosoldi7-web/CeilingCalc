import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Columns2,
  FolderPlus,
  Maximize2,
  Menu,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { BomView } from './components/BomView';
import { CadPlanCanvas } from './components/CadPlanCanvas';
import { ProjectInfoModal } from './components/ProjectInfoModal';
import { ProjectSidebar } from './components/ProjectSidebar';
import { ReportView } from './components/ReportView';
import { Room3DViewer } from './components/Room3DViewer';
import { RoomConfigPanel } from './components/RoomConfigPanel';
import { StatusLabel } from './components/StatusLabel';
import { StructuralView } from './components/StructuralView';
import { ProjectsProvider, useProjects } from './store/projectsStore';
import { FixtureType, RoomObstacle, WallOpening } from './types/ceiling';

type ActiveTab = 'layout' | 'structural' | 'bom' | 'report';
type SpatialMode = '2d' | '3d' | 'split';

const WorkspaceContent: React.FC = () => {
  const {
    activeProject,
    activeRoom,
    roomResult,
    projectRoomResults,
    createProject,
    deleteProject,
    updateActiveProject,
    createRoom,
    deleteRoom,
    updateActiveRoom,
    applyAutoFramingToActiveRoom,
    resetDemoData,
  } = useProjects();

  const [activeTab, setActiveTab] = useState<ActiveTab>('layout');
  const [spatialMode, setSpatialMode] = useState<SpatialMode>('split');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [cadExpanded, setCadExpanded] = useState(false);
  const [focusOminoSeq, setFocusOminoSeq] = useState(0);
  const [projectModalMode, setProjectModalMode] = useState<'edit' | 'create' | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<'room' | 'project' | null>(null);
  const [selectedObstacleId, setSelectedObstacleId] = useState<string | null>(null);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);

  useEffect(() => {
    setConfirmDeleteTarget(null);
  }, [activeProject?.id, activeRoom?.id]);

  useEffect(() => {
    setSelectedObstacleId(null);
    setSelectedOpeningId(null);
  }, [activeRoom?.id]);

  const handleSelectObstacle = (id: string | null) => {
    setSelectedObstacleId(id);
    if (id !== null) setSelectedOpeningId(null);
  };

  const handleSelectOpening = (id: string | null) => {
    setSelectedOpeningId(id);
    if (id !== null) setSelectedObstacleId(null);
  };

  const handleUpdateObstacle = (obsId: string, patch: Partial<RoomObstacle>) => {
    if (!activeRoom) return;
    updateActiveRoom({
      obstacles: (activeRoom.obstacles || []).map((o) =>
        o.id === obsId ? { ...o, ...patch } : o
      ),
    });
  };

  const handleDeleteObstacle = (obsId: string) => {
    if (!activeRoom) return;
    updateActiveRoom({
      obstacles: (activeRoom.obstacles || []).filter((o) => o.id !== obsId),
    });
    setSelectedObstacleId((curr) => (curr === obsId ? null : curr));
  };

  const handleUpdateOpening = (opId: string, patch: Partial<WallOpening>) => {
    if (!activeRoom) return;
    updateActiveRoom({
      openings: (activeRoom.openings || []).map((op) =>
        op.id === opId ? { ...op, ...patch } : op
      ),
    });
  };

  const handleDeleteOpening = (opId: string) => {
    if (!activeRoom) return;
    updateActiveRoom({
      openings: (activeRoom.openings || []).filter((op) => op.id !== opId),
    });
    setSelectedOpeningId((curr) => (curr === opId ? null : curr));
  };

  const handleToggleFixture = (row: number, col: number, tool: FixtureType | 'erase') => {
    if (!activeRoom) return;
    const existing = activeRoom.fixtures.find((f) => f.row === row && f.col === col);
    if (tool === 'erase') {
      if (!existing) return;
      updateActiveRoom({
        fixtures: activeRoom.fixtures.filter((f) => !(f.row === row && f.col === col)),
      });
      return;
    }

    if (existing && existing.type === tool) {
      updateActiveRoom({
        fixtures: activeRoom.fixtures.filter((f) => !(f.row === row && f.col === col)),
      });
      return;
    }

    const next = activeRoom.fixtures.filter((f) => !(f.row === row && f.col === col));
    next.push({ row, col, type: tool });
    updateActiveRoom({ fixtures: next });
  };

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'layout', label: 'Stanze 2D / 3D' },
    { id: 'structural', label: 'Carichi e Tenuta' },
    { id: 'bom', label: 'Computo e Costi' },
    { id: 'report', label: 'Scheda Stampa' },
  ];

  const canPrint = Boolean(activeProject && activeRoom && roomResult);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 exact zones separated by gap-8 */}
      <header className="no-print h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-8 sticky top-0 z-20">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded"
            aria-label="Apri archivio commesse"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="hidden lg:inline-flex p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded"
            title={sidebarCollapsed ? 'Mostra archivio commesse' : 'Nascondi archivio per più spazio CAD'}
            aria-label={sidebarCollapsed ? 'Mostra archivio commesse' : 'Nascondi archivio per più spazio CAD'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('layout');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Struttura60
          </a>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            disabled={!canPrint}
            onClick={() => setActiveTab('report')}
            className={`px-4 py-2 text-xs font-semibold text-white rounded transition-colors whitespace-nowrap shrink-0 ${
              canPrint ? 'bg-blue-700 hover:bg-blue-800' : 'bg-slate-300 cursor-not-allowed'
            }`}
          >
            Stampa Scheda
          </button>
        </div>
      </header>

      {/* Mobile Nav Strip */}
      <div className="no-print md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1 overflow-x-auto">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
              activeTab === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Workspace Split */}
      <div className="flex-1 flex min-h-0 relative">
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-20 bg-slate-900/30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <ProjectSidebar
          isOpen={sidebarOpen}
          isCollapsedDesktop={sidebarCollapsed}
          onCloseMobile={() => setSidebarOpen(false)}
          onRequestNewProject={() => setProjectModalMode('create')}
        />

        <main className="flex-1 min-w-0 p-3 lg:p-5 space-y-4 overflow-y-auto">
          {!activeProject ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center max-w-xl mx-auto mt-10">
              <h1 className="text-base font-semibold text-slate-900">Nessuna commessa attiva</h1>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Tutte le commesse sono state eliminate. Crea una nuova commessa con i dati cliente e
                cantiere per progettare il controsoffitto 60×60, oppure ripristina gli esempi iniziali.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setProjectModalMode('create')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Nuova Commessa</span>
                </button>
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ripristina esempi</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Client & Project Contextual Strip */}
              <div className="no-print bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">{activeProject.client}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-600">{activeProject.code}</span>
                    {activeProject.location && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activeProject.location}</span>
                      </>
                    )}
                    {activeProject.clientContact && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{activeProject.clientContact}</span>
                      </>
                    )}
                  </div>
                  <h1 className="mt-0.5 text-base font-semibold text-slate-900 truncate">
                    {activeProject.name}
                    {activeRoom ? ` / ${activeRoom.code} — ${activeRoom.name}` : ' / Nessuna stanza'}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setProjectModalMode('edit')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Cliente e Commessa</span>
                  </button>

                  {confirmDeleteTarget === 'room' && activeRoom ? (
                    <div className="flex items-center gap-1.5 px-2 py-1 bg-red-50 border border-red-200 rounded">
                      <span className="text-xs font-medium text-red-800 whitespace-nowrap">
                        Eliminare stanza {activeRoom.code}?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          deleteRoom(activeRoom.id);
                          setConfirmDeleteTarget(null);
                        }}
                        className="px-2 py-0.5 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 whitespace-nowrap"
                      >
                        Elimina
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTarget(null)}
                        className="px-2 py-0.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
                      >
                        Annulla
                      </button>
                    </div>
                  ) : confirmDeleteTarget === 'project' ? (
                    <div className="flex items-center gap-1.5 px-2 py-1 bg-red-50 border border-red-200 rounded">
                      <span className="text-xs font-medium text-red-800 whitespace-nowrap">
                        Eliminare commessa {activeProject.code}?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          deleteProject(activeProject.id);
                          setConfirmDeleteTarget(null);
                        }}
                        className="px-2 py-0.5 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 whitespace-nowrap"
                      >
                        Elimina
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTarget(null)}
                        className="px-2 py-0.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
                      >
                        Annulla
                      </button>
                    </div>
                  ) : (
                    <>
                      {activeRoom && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTarget('room')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Elimina Stanza</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTarget('project')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Elimina Commessa</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {!activeRoom || !roomResult ? (
                <div className="bg-white border border-slate-200 rounded-lg p-8 text-center max-w-xl mx-auto mt-6">
                  <h2 className="text-base font-semibold text-slate-900">
                    Nessuna stanza in questa commessa
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    Aggiungi una nuova stanza per impostare dimensioni, altezze, ostacoli, orditura
                    automatica Akifix e computo dei materiali.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => createRoom()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Aggiungi Stanza</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {activeTab === 'layout' && (
                    <div className="space-y-5">
                      {/* 4-column Flat Engineering KPI Strip */}
                      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                        <div className="p-3.5">
                          <div className="text-xs text-slate-500">Superficie e Pannelli 60×60</div>
                          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                            {roomResult.areaNetM2.toFixed(2)} m²
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-500">
                            {roomResult.fullTileCount} interi · {roomResult.cutTileCount} tagliati
                            {roomResult.areaExcludedM2 > 0.01 &&
                              ` · -${roomResult.areaExcludedM2.toFixed(1)} m² vincoli`}
                          </div>
                        </div>

                        <div className="p-3.5">
                          <div className="text-xs text-slate-500">Altezze e Plenum Calcolato</div>
                          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                            {(roomResult.effectiveCeilingHeightMm / 1000).toFixed(2)} m{' '}
                            <span className="text-xs font-normal text-slate-500">
                              / {(roomResult.effectiveRoomHeightMm / 1000).toFixed(2)} m
                            </span>
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-500">
                            Plenum: {roomResult.effectivePlenumMm} mm · Pendini:{' '}
                            {roomResult.hangers.length} pz
                          </div>
                        </div>

                        <div className="p-3.5">
                          <div className="text-xs text-slate-500">Carico e Portata Struttura</div>
                          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                            {roomResult.designLoadKgM2.toFixed(1)} kg/m²
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-500">
                            Portata profilo: {roomResult.profileMaxLoadKgM2.toFixed(1)} kg/m²
                          </div>
                        </div>

                        <div className="p-3.5">
                          <div className="text-xs text-slate-500">Stima Materiali Stanza</div>
                          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900">
                            € {roomResult.totalMaterialCost.toFixed(2)}
                          </div>
                          <div className="text-xs font-mono tabular-nums text-slate-500">
                            € {roomResult.costPerM2.toFixed(2)} / m² (sfrido {activeRoom.wastePercent}%)
                          </div>
                        </div>
                      </div>

                      {/* Main Config + 2D/3D Workspace */}
                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
                        {!cadExpanded && (
                          <div className="xl:col-span-3">
                            <RoomConfigPanel
                              room={activeRoom}
                              result={roomResult}
                              onChange={updateActiveRoom}
                              onApplyAutoFraming={applyAutoFramingToActiveRoom}
                              selectedObstacleId={selectedObstacleId}
                              onSelectObstacle={handleSelectObstacle}
                              selectedOpeningId={selectedOpeningId}
                              onSelectOpening={handleSelectOpening}
                            />
                          </div>
                        )}

                        <div className={`${cadExpanded ? 'xl:col-span-12' : 'xl:col-span-9'} space-y-3`}>
                          {/* 2D / 3D Mode Bar */}
                          <div className="bg-white border border-slate-200 rounded-lg px-4 py-2 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="flex items-center gap-1 p-0.5 bg-slate-100 border border-slate-200 rounded">
                                <button
                                  type="button"
                                  onClick={() => setSpatialMode('2d')}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                                    spatialMode === '2d'
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  <Square className="w-3.5 h-3.5" />
                                  <span>Pianta 2D</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSpatialMode('3d')}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                                    spatialMode === '3d'
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  <Box className="w-3.5 h-3.5" />
                                  <span>Modello 3D</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSpatialMode('split')}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                                    spatialMode === 'split'
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  <Columns2 className="w-3.5 h-3.5" />
                                  <span>2D + 3D</span>
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => setCadExpanded((v) => !v)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                                  cadExpanded
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                }`}
                                title={cadExpanded ? 'Mostra pannello configurazione' : 'Espandi CAD a tutta larghezza'}
                              >
                                {cadExpanded ? (
                                  <Minimize2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Maximize2 className="w-3.5 h-3.5" />
                                )}
                                <span>{cadExpanded ? 'Mostra Parametri' : 'Espandi CAD'}</span>
                              </button>
                            </div>

                            <div className="text-xs font-mono tabular-nums text-slate-600">
                              Orditura:{' '}
                              <strong className="text-slate-900">
                                {activeRoom.autoFraming ? 'Automatica' : 'Manuale'}
                              </strong>{' '}
                              · Portanti:{' '}
                              <strong className="text-slate-900">
                                {roomResult.mainRunners.length}
                              </strong>{' '}
                              · Traversini:{' '}
                              <strong className="text-slate-900">
                                {roomResult.crossTees1200.length + roomResult.crossTees600.length}
                              </strong>
                            </div>
                          </div>

                          {(spatialMode === '2d' || spatialMode === 'split') && (
                            <CadPlanCanvas
                              room={activeRoom}
                              result={roomResult}
                              onToggleFixture={handleToggleFixture}
                              selectedObstacleId={selectedObstacleId}
                              onSelectObstacle={handleSelectObstacle}
                              onUpdateObstacle={handleUpdateObstacle}
                              onDeleteObstacle={handleDeleteObstacle}
                              selectedOpeningId={selectedOpeningId}
                              onSelectOpening={handleSelectOpening}
                              onUpdateOpening={handleUpdateOpening}
                              onDeleteOpening={handleDeleteOpening}
                              onUpdateRoom={updateActiveRoom}
                              cadExpanded={cadExpanded}
                              onToggleCadExpand={() => setCadExpanded((v) => !v)}
                              onFocusOmino={() => {
                                if (spatialMode === '2d') setSpatialMode('split');
                                setFocusOminoSeq((s) => s + 1);
                              }}
                            />
                          )}

                          {(spatialMode === '3d' || spatialMode === 'split') && (
                            <Room3DViewer
                              room={activeRoom}
                              result={roomResult}
                              compactHeight={spatialMode === 'split'}
                              selectedObstacleId={selectedObstacleId}
                              onSelectObstacle={handleSelectObstacle}
                              onUpdateObstacle={handleUpdateObstacle}
                              onDeleteObstacle={handleDeleteObstacle}
                              selectedOpeningId={selectedOpeningId}
                              onSelectOpening={handleSelectOpening}
                              onDeleteOpening={handleDeleteOpening}
                              onRemoveFixture={(row, col) => handleToggleFixture(row, col, 'erase')}
                              onUpdateRoom={updateActiveRoom}
                              focusOminoSeq={focusOminoSeq}
                            />
                          )}
                        </div>
                      </div>

                      {/* Bottom End Status & Attention Warnings Section */}
                      {(() => {
                        const alertChecks = roomResult.checks.filter((c) => c.status !== 'ok');
                        const hasRedFail = roomResult.overallStatus === 'fail';
                        const hasWarning = roomResult.overallStatus === 'warning' || roomResult.criticalCutCount > 0;
                        const boxClass = hasRedFail
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : hasWarning
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-700';

                        return (
                          <div className={`border rounded-lg px-4 py-3 space-y-2 ${boxClass}`}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-semibold">
                                {(hasRedFail || hasWarning) && (
                                  <AlertTriangle
                                    className={`w-4 h-4 shrink-0 ${
                                      hasRedFail ? 'text-red-600' : 'text-amber-600'
                                    }`}
                                  />
                                )}
                                <span>Stato Verifiche e Avvisi di Posa</span>
                              </div>
                              <StatusLabel status={roomResult.overallStatus} />
                            </div>

                            {alertChecks.length > 0 && (
                              <ul className="space-y-1 text-xs">
                                {alertChecks.map((chk) => (
                                  <li key={chk.id} className="flex flex-wrap items-baseline gap-1.5">
                                    <span
                                      className={`font-semibold ${
                                        chk.status === 'fail' ? 'text-red-700' : 'text-amber-800'
                                      }`}
                                    >
                                      Attenzione — {chk.title}:
                                    </span>
                                    <span>
                                      {chk.demandLabel} ({chk.demandValue.toFixed(1)} {chk.unit}) / limite{' '}
                                      {chk.capacityValue.toFixed(1)} {chk.unit}.
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {roomResult.criticalCutCount > 0 && (
                              <div className="text-xs">
                                <strong className="font-semibold">Attenzione posa:</strong> rilevati{' '}
                                <strong className="font-mono tabular-nums">
                                  {roomResult.criticalCutCount}
                                </strong>{' '}
                                pannelli perimetrali con larghezza inferiore a 150 mm (minimo{' '}
                                <strong className="font-mono tabular-nums">
                                  {Math.round(roomResult.minCutDimMm)} mm
                                </strong>
                                ).
                              </div>
                            )}

                            {alertChecks.length === 0 && roomResult.criticalCutCount === 0 && (
                              <div className="text-xs text-slate-600">
                                Tutti i parametri strutturali e le quote di posa perimetrale rientrano nei margini previsti.
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {activeTab === 'structural' && (
                    <StructuralView
                      project={activeProject}
                      room={activeRoom}
                      result={roomResult}
                      onUpdateRoom={updateActiveRoom}
                    />
                  )}

                  {activeTab === 'bom' && (
                    <BomView
                      project={activeProject}
                      activeRoom={activeRoom}
                      activeResult={roomResult}
                      projectRoomResults={projectRoomResults}
                      onUpdateRoom={updateActiveRoom}
                    />
                  )}

                  {activeTab === 'report' && (
                    <ReportView
                      project={activeProject}
                      activeRoom={activeRoom}
                      activeResult={roomResult}
                      projectRoomResults={projectRoomResults}
                    />
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>

      <ProjectInfoModal
        mode={projectModalMode === 'create' ? 'create' : 'edit'}
        project={activeProject}
        isOpen={projectModalMode !== null}
        onClose={() => setProjectModalMode(null)}
        onUpdate={updateActiveProject}
        onCreate={(input) => createProject(input)}
        onDelete={(projectId) => deleteProject(projectId)}
      />
    </div>
  );
};

export default function App() {
  return (
    <ProjectsProvider>
      <WorkspaceContent />
    </ProjectsProvider>
  );
}
