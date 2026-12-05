import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Columns2,
  FolderPlus,
  Layers,
  Maximize,
  Maximize2,
  Menu,
  Minimize,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import { ArticlesCatalogView } from './components/ArticlesCatalogView';
import { BomView } from './components/BomView';
import { BrandLogo3D } from './components/BrandLogo3D';
import { CadPlanCanvas } from './components/CadPlanCanvas';
import { ProjectInfoModal } from './components/ProjectInfoModal';
import { ProjectSidebar } from './components/ProjectSidebar';
import { ReportView } from './components/ReportView';
import { Room3DViewer } from './components/Room3DViewer';
import { RoomConfigPanel } from './components/RoomConfigPanel';
import { StatusLabel } from './components/StatusLabel';
import { StructuralView } from './components/StructuralView';
import { VerticalSectionSvg } from './components/VerticalSectionSvg';
import { ProjectsProvider, useProjects } from './store/projectsStore';
import { FixtureType, RoomObstacle, WallOpening } from './types/ceiling';

type ActiveTab = 'layout' | 'structural' | 'bom' | 'report' | 'articles';
type SpatialMode = '2d' | '3d' | 'section' | 'split';

const WorkspaceContent: React.FC = () => {
  const {
    activeProject,
    activeRoom,
    roomResult,
    projectRoomResults,
    companyProfile,
    articlesCatalog,
    upsertCatalogArticle,
    deleteCatalogArticle,
    clearCatalogArticles,
    importAkifixCeilingCatalog,
    importArticlesCatalogJson,
    exportArticlesCatalogJson,
    updateCompanyProfile,
    saveRoomPricesToGlobalList,
    applyGlobalPricesToActiveRoom,
    applyGlobalPricesToAllRooms,
    canUndo,
    canRedo,
    undo,
    redo,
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [cadExpanded, setCadExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [focusOminoSeq, setFocusOminoSeq] = useState(0);
  const [projectModalMode, setProjectModalMode] = useState<'edit' | 'create' | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<'room' | 'project' | null>(null);
  const [selectedObstacleId, setSelectedObstacleId] = useState<string | null>(null);
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null);
  const hadNativeFullscreenRef = React.useRef(false);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      if (active) {
        hadNativeFullscreenRef.current = true;
      } else if (hadNativeFullscreenRef.current) {
        hadNativeFullscreenRef.current = false;
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && !document.fullscreenElement) {
        setIsFullscreen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditingField) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
        } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
          e.preventDefault();
          redo();
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen, undo, redo]);

  const toggleAppFullscreen = () => {
    if (isFullscreen) {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      setIsFullscreen(false);
      return;
    }
    setIsFullscreen(true);
    try {
      const p = document.documentElement.requestFullscreen?.();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch {
      // Fallback gracefully inside restricted iframes
    }
  };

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
    { id: 'articles', label: 'Articoli' },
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
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <BrandLogo3D />
            <span>CeilingCalc</span>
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

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 pr-1 border-r border-slate-200">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                canUndo
                  ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  : 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
              }`}
              title="Torna indietro (Ctrl+Z)"
              aria-label="Torna indietro"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                canRedo
                  ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  : 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
              }`}
              title="Avanti / Ripristina (Ctrl+Y)"
              aria-label="Ripristina modifica"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={toggleAppFullscreen}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
              isFullscreen
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
            title={isFullscreen ? 'Esci da schermo pieno (Esc)' : 'Attiva schermo pieno'}
            aria-label={isFullscreen ? 'Esci da schermo pieno' : 'Attiva schermo pieno'}
          >
            {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Esci' : 'Schermo Pieno'}</span>
          </button>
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
          isCollapsedDesktop={sidebarCollapsed || isFullscreen}
          onCloseMobile={() => setSidebarOpen(false)}
          onRequestNewProject={() => setProjectModalMode('create')}
        />

        <main className="flex-1 min-w-0 p-2 lg:p-3 space-y-2.5 overflow-x-clip">
          {activeTab === 'articles' ? (
            <ArticlesCatalogView
              catalog={articlesCatalog}
              onUpsertArticle={upsertCatalogArticle}
              onDeleteArticle={deleteCatalogArticle}
              onClearArticles={clearCatalogArticles}
              onImportAkifixCeiling={importAkifixCeilingCatalog}
              onImportJson={importArticlesCatalogJson}
              onExportJson={exportArticlesCatalogJson}
            />
          ) : !activeProject ? (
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
              {!isFullscreen && (
              <div className="no-print bg-white border border-slate-200 rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5">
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
              )}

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
                    <div className="space-y-3">
                      {/* 4-column Flat Engineering KPI Strip */}
                      {!isFullscreen && (
                      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                        <div className="px-3 py-2">
                          <div className="text-[11px] text-slate-500">Superficie e Pannelli 60×60</div>
                          <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-slate-900">
                            {roomResult.areaNetM2.toFixed(2)} m²
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            {roomResult.fullTileCount} interi · {roomResult.cutTileCount} tagliati
                            {roomResult.areaExcludedM2 > 0.01 &&
                              ` · -${roomResult.areaExcludedM2.toFixed(1)} m² vincoli`}
                          </div>
                        </div>

                        <div className="px-3 py-2">
                          <div className="text-[11px] text-slate-500">Altezze e Plenum Calcolato</div>
                          <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-slate-900">
                            {(roomResult.effectiveCeilingHeightMm / 1000).toFixed(2)} m{' '}
                            <span className="text-xs font-normal text-slate-500">
                              / {(roomResult.effectiveRoomHeightMm / 1000).toFixed(2)} m
                            </span>
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            Plenum: {roomResult.effectivePlenumMm} mm · Pendini:{' '}
                            {roomResult.hangers.length} pz
                          </div>
                        </div>

                        <div className="px-3 py-2">
                          <div className="text-[11px] text-slate-500">Carico e Portata Struttura</div>
                          <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-slate-900">
                            {roomResult.designLoadKgM2.toFixed(1)} kg/m²
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            Portata profilo: {roomResult.profileMaxLoadKgM2.toFixed(1)} kg/m²
                          </div>
                        </div>

                        <div className="px-3 py-2">
                          <div className="text-[11px] text-slate-500">Stima Materiali Stanza</div>
                          <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-slate-900">
                            € {roomResult.totalMaterialCost.toFixed(2)}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            € {roomResult.costPerM2.toFixed(2)} / m² (sfrido {activeRoom.wastePercent}%)
                          </div>
                        </div>
                      </div>
                      )}

                      {/* Main Config + 2D/3D Workspace */}
                      <div className="flex flex-col xl:flex-row gap-3 items-start">
                        {!cadExpanded && (
                          <div className="w-full xl:w-[326px] shrink-0 xl:sticky xl:top-[4.25rem] xl:self-start">
                            <RoomConfigPanel
                              room={activeRoom}
                              result={roomResult}
                              catalog={articlesCatalog}
                              onOpenArticles={() => setActiveTab('articles')}
                              onChange={updateActiveRoom}
                              onApplyAutoFraming={applyAutoFramingToActiveRoom}
                              selectedObstacleId={selectedObstacleId}
                              onSelectObstacle={handleSelectObstacle}
                              selectedOpeningId={selectedOpeningId}
                              onSelectOpening={handleSelectOpening}
                            />
                          </div>
                        )}

                        <div className="flex-1 min-w-0 w-full space-y-2.5">
                          {/* 2D / 3D Mode Bar */}
                          <div className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2.5">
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
                                  onClick={() => setSpatialMode('section')}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                                    spatialMode === 'section'
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  <Layers className="w-3.5 h-3.5" />
                                  <span>Sezione 2D</span>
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
                              project={activeProject}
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
                              canUndo={canUndo}
                              canRedo={canRedo}
                              onUndo={undo}
                              onRedo={redo}
                              onFocusOmino={() => {
                                if (spatialMode === '2d') setSpatialMode('split');
                                setFocusOminoSeq((s) => s + 1);
                              }}
                            />
                          )}

                          {spatialMode === 'section' && (
                            <VerticalSectionSvg room={activeRoom} result={roomResult} />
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
                                {alertChecks.map((chk) => {
                                  const badgeMeta =
                                    chk.id === 'load-profile'
                                      ? { color: 'bg-red-600', text: 'Rosso in 2D/3D' }
                                      : chk.id === 'load-cross'
                                      ? { color: 'bg-orange-600', text: 'Arancione in 2D/3D' }
                                      : chk.id === 'deflection'
                                      ? { color: 'bg-violet-600', text: 'Viola in 2D/3D' }
                                      : chk.id === 'hanger-load'
                                      ? { color: 'bg-fuchsia-600', text: 'Fucsia in 2D/3D' }
                                      : { color: 'bg-red-600', text: 'Evidenziato' };
                                  return (
                                    <li key={chk.id} className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-white shrink-0 ${badgeMeta.color}`}
                                      >
                                        {badgeMeta.text}
                                      </span>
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
                                  );
                                })}
                              </ul>
                            )}

                            {roomResult.criticalCutCount > 0 && (
                              <div className="text-xs flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold text-white bg-amber-600 shrink-0">
                                  Ambra in 2D/3D
                                </span>
                                <span>
                                  <strong className="font-semibold">Attenzione posa:</strong> rilevati{' '}
                                  <strong className="font-mono tabular-nums">
                                    {roomResult.criticalCutCount}
                                  </strong>{' '}
                                  pannelli perimetrali con larghezza inferiore a 150 mm (minimo{' '}
                                  <strong className="font-mono tabular-nums">
                                    {Math.round(roomResult.minCutDimMm)} mm
                                  </strong>
                                  ).
                                </span>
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
                      companyProfile={companyProfile}
                      onUpdateRoom={updateActiveRoom}
                      onSavePricesToGlobalList={saveRoomPricesToGlobalList}
                      onApplyGlobalPricesToRoom={applyGlobalPricesToActiveRoom}
                      onApplyGlobalPricesToAll={applyGlobalPricesToAllRooms}
                      onUpdateCompanyProfile={updateCompanyProfile}
                    />
                  )}

                  {activeTab === 'report' && (
                    <ReportView
                      project={activeProject}
                      activeRoom={activeRoom}
                      activeResult={roomResult}
                      projectRoomResults={projectRoomResults}
                      companyProfile={companyProfile}
                      onUpdateCompanyProfile={updateCompanyProfile}
                    />
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>

      <footer className="no-print sticky bottom-0 z-10 bg-white/95 backdrop-blur-xs border-t border-slate-200 px-4 lg:px-6 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-2 text-slate-600">
          <span className="font-medium whitespace-nowrap">© 2026 Tutti i diritti riservati</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 whitespace-nowrap">
            <BrandLogo3D size="sm" continuous />
            <span>CeilingCalc</span>
          </span>
          <span className="text-slate-600 whitespace-nowrap inline-flex items-center gap-1">
            <span>by</span>
            <span className="spin-color-5s font-semibold">Vincenzo Soldi</span>
            <span>· tel.</span>
            <span className="spin-color-5s spin-color-5s-alt font-mono font-semibold tabular-nums">
              000 0000000
            </span>
          </span>
        </div>
        <div className="truncate">
          Proprietà riservata · È vietata qualsiasi riproduzione, diffusione o utilizzo non autorizzato
        </div>
      </footer>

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
