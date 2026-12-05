import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FolderPlus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useProjects } from '../store/projectsStore';
import { StatusLabel } from './StatusLabel';

interface ProjectSidebarProps {
  isOpen: boolean;
  isCollapsedDesktop?: boolean;
  onCloseMobile: () => void;
  onRequestNewProject: () => void;
}

export const ProjectSidebar: React.FC<ProjectSidebarProps> = ({
  isOpen,
  isCollapsedDesktop = false,
  onCloseMobile,
  onRequestNewProject,
}) => {
  const {
    projects,
    activeProject,
    activeRoom,
    projectRoomResults,
    selectProject,
    selectRoom,
    duplicateProject,
    deleteProject,
    createRoom,
    duplicateRoom,
    deleteRoom,
    importProjectsJson,
    exportBackupPayload,
    resetDemoData,
  } = useProjects();

  const [query, setQuery] = useState('');
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (importTimerRef.current !== null) {
        window.clearTimeout(importTimerRef.current);
      }
    };
  }, []);

  const showImportNotice = (msg: string) => {
    setImportMessage(msg);
    if (importTimerRef.current !== null) {
      window.clearTimeout(importTimerRef.current);
    }
    importTimerRef.current = window.setTimeout(() => {
      setImportMessage(null);
      importTimerRef.current = null;
    }, 3500);
  };

  const filteredProjects = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.client.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q)
    );
  });

  const handleExportJson = () => {
    const blob = new Blob([exportBackupPayload()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `archivio_struttura60_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showImportNotice('File JSON troppo grande (massimo 5 MB).');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProjectsJson(String(reader.result || ''));
      showImportNotice(res.ok ? 'Archivio importato' : res.error || 'Errore importazione');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <aside
      className={`no-print ${
        isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      } ${
        isCollapsedDesktop ? 'lg:hidden' : 'lg:flex'
      } fixed lg:static inset-y-0 left-0 z-30 w-72 shrink-0 bg-white border-r border-slate-200 flex flex-col transition-transform duration-150`}
    >
      {/* Search & New Project */}
      <div className="p-3 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-600">Clienti e Commesse</span>
          <button
            type="button"
            onClick={onRequestNewProject}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Nuova Commessa</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca cliente, codice o commessa..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded focus:outline-none focus:bg-white focus:border-blue-600"
          />
        </div>
      </div>

      {/* Scrollable Projects & Rooms Tree */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
        {projects.length === 0 ? (
          <div className="p-5 text-center space-y-2">
            <div className="text-xs text-slate-500">Nessuna commessa in archivio.</div>
            <button
              type="button"
              onClick={onRequestNewProject}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Crea Commessa</span>
            </button>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="p-4 text-xs text-slate-500 text-center">
            Nessuna commessa trovata per &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filteredProjects.map((proj) => {
            const isSelected = activeProject?.id === proj.id;
            const isConfirmProj = confirmDeleteProjectId === proj.id;
            return (
              <div key={proj.id} className={isSelected ? 'bg-slate-50/70' : 'bg-white'}>
                <div className="px-3 py-2.5 flex items-start justify-between gap-2 group">
                  <button
                    type="button"
                    onClick={() => {
                      selectProject(proj.id);
                      setConfirmDeleteProjectId(null);
                      setConfirmDeleteRoomId(null);
                      onCloseMobile();
                    }}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="text-[11px] font-semibold text-slate-700 truncate">
                      {proj.client}
                    </div>
                    <div
                      className={`text-xs font-semibold truncate mt-0.5 ${
                        isSelected ? 'text-blue-700' : 'text-slate-900'
                      }`}
                    >
                      {proj.name}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 truncate mt-0.5">
                      {proj.code} · {proj.rooms.length} {proj.rooms.length === 1 ? 'stanza' : 'stanze'}
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {isConfirmProj ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteProject(proj.id);
                            setConfirmDeleteProjectId(null);
                          }}
                          className="px-2 py-0.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded whitespace-nowrap"
                        >
                          Elimina
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProjectId(null)}
                          className="p-0.5 text-slate-500 hover:text-slate-800 border border-slate-200 bg-white rounded"
                          title="Annulla"
                          aria-label="Annulla eliminazione commessa"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => duplicateProject(proj.id)}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded"
                          title="Duplica commessa"
                          aria-label="Duplica commessa"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProjectId(proj.id)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          title="Elimina commessa"
                          aria-label="Elimina commessa"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Nested Rooms when Active */}
                {isSelected && (
                  <div className="px-3 pb-3 pt-1 space-y-1">
                    <div className="flex items-center justify-between px-1 mb-1">
                      <span className="text-[11px] font-medium text-slate-500">Stanze della Commessa</span>
                      <button
                        type="button"
                        onClick={createRoom}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Nuova Stanza</span>
                      </button>
                    </div>

                    {projectRoomResults.length === 0 ? (
                      <div className="px-2.5 py-2 text-[11px] text-slate-500 bg-white border border-slate-200 rounded">
                        Nessuna stanza presente. Clicca &ldquo;Nuova Stanza&rdquo;.
                      </div>
                    ) : (
                      projectRoomResults.map(({ room, result }) => {
                        const isRoomActive = activeRoom?.id === room.id;
                        const isConfirmRoom = confirmDeleteRoomId === room.id;
                        return (
                          <div
                            key={room.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded border transition-colors ${
                              isRoomActive
                                ? 'bg-white border-blue-600'
                                : 'bg-white/60 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                selectRoom(room.id);
                                setConfirmDeleteRoomId(null);
                                onCloseMobile();
                              }}
                              className="flex-1 text-left min-w-0"
                            >
                              <div className="text-xs font-medium text-slate-900 truncate">
                                <span className="font-mono text-slate-500 mr-1">{room.code}</span>
                                {room.name}
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-mono tabular-nums text-slate-500">
                                  {result.areaNetM2.toFixed(1)} m² · H {(result.effectiveCeilingHeightMm / 1000).toFixed(2)}m
                                </span>
                                <span className="font-mono tabular-nums text-[10px] text-slate-500">
                                  {result.checks.filter((c) => c.status === 'ok').length}/{result.checks.length}
                                </span>
                              </div>
                            </button>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              {isConfirmRoom ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteRoom(room.id);
                                      setConfirmDeleteRoomId(null);
                                    }}
                                    className="px-1.5 py-0.5 text-[10px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded whitespace-nowrap"
                                  >
                                    Elimina
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteRoomId(null)}
                                    className="p-0.5 text-slate-500 hover:text-slate-800 border border-slate-200 bg-white rounded"
                                    title="Annulla"
                                    aria-label="Annulla eliminazione stanza"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => duplicateRoom(room.id)}
                                    className="p-0.5 text-slate-400 hover:text-slate-700"
                                    title="Duplica stanza"
                                    aria-label="Duplica stanza"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteRoomId(room.id)}
                                    className="p-0.5 text-slate-400 hover:text-red-600"
                                    title="Elimina stanza"
                                    aria-label="Elimina stanza"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Backup / Restore */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/70 space-y-2">
        {importMessage && (
          <div className="text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded px-2 py-1">
            {importMessage}
          </div>
        )}
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
          >
            <Download className="w-3 h-3" />
            <span>Backup JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
          >
            <Upload className="w-3 h-3" />
            <span>Importa</span>
          </button>
          <button
            type="button"
            onClick={resetDemoData}
            className="p-1.5 text-slate-500 bg-white border border-slate-200 rounded hover:text-slate-900 hover:bg-slate-100"
            title="Ripristina commesse di esempio"
            aria-label="Ripristina commesse di esempio"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>
    </aside>
  );
};
