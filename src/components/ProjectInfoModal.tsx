import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { NewProjectInput } from '../store/projectsStore';
import { Project } from '../types/ceiling';

interface ProjectInfoModalProps {
  mode: 'edit' | 'create';
  project: Project | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (patch: Partial<Omit<Project, 'id' | 'rooms'>>) => void;
  onCreate: (input: NewProjectInput) => void;
  onDelete?: (projectId: string) => void;
}

export const ProjectInfoModal: React.FC<ProjectInfoModalProps> = ({
  mode,
  project,
  isOpen,
  onClose,
  onUpdate,
  onCreate,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [form, setForm] = useState<NewProjectInput>({
    code: '',
    name: '',
    client: '',
    clientAddress: '',
    clientContact: '',
    location: '',
    designer: '',
    notes: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    if (mode === 'edit' && project) {
      setForm({
        code: project.code,
        name: project.name,
        client: project.client,
        clientAddress: project.clientAddress || '',
        clientContact: project.clientContact || '',
        location: project.location,
        designer: project.designer,
        notes: project.notes,
      });
    } else {
      setForm({
        code: `COM-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 80) + 20)}`,
        name: '',
        client: '',
        clientAddress: '',
        clientContact: '',
        location: '',
        designer: project?.designer || 'Ufficio Tecnico',
        notes: '',
      });
    }
  }, [isOpen, mode, project]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'create') {
      onCreate({
        ...form,
        name: form.name.trim() || 'Nuova Commessa Controsoffitto',
        client: form.client.trim() || 'Cliente Privato',
      });
    } else if (project) {
      onUpdate(form);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg w-full max-w-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            {mode === 'create' ? 'Nuova Commessa e Dati Cliente' : 'Anagrafica Cliente e Commessa'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
            aria-label="Chiudi finestra"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Cliente Section */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-slate-500 border-b border-slate-100 pb-1">
              Dati Cliente
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome / Ragione Sociale Cliente *
              </label>
              <input
                type="text"
                required
                placeholder="es. Studio Rossi S.r.l. o Mario Bianchi"
                value={form.client}
                onChange={(e) => setForm((f) => ({ ...f, client: e.target.value }))}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Indirizzo Cliente</label>
                <input
                  type="text"
                  placeholder="Via, Civico, Città"
                  value={form.clientAddress}
                  onChange={(e) => setForm((f) => ({ ...f, clientAddress: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Telefono / Email</label>
                <input
                  type="text"
                  placeholder="es. 333 1234567 · email@dominio.it"
                  value={form.clientContact}
                  onChange={(e) => setForm((f) => ({ ...f, clientContact: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          {/* Commessa Section */}
          <div className="space-y-3 pt-1">
            <div className="text-xs font-semibold text-slate-500 border-b border-slate-100 pb-1">
              Dati Commessa e Cantiere
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Codice Commessa</label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Oggetto Commessa *</label>
                <input
                  type="text"
                  required
                  placeholder="es. Ristrutturazione Uffici Piano 1"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Località Cantiere</label>
                <input
                  type="text"
                  placeholder="es. Milano (MI)"
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tecnico / Posatore</label>
                <input
                  type="text"
                  value={form.designer}
                  onChange={(e) => setForm((f) => ({ ...f, designer: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Note di Cantiere</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            {mode === 'edit' && project && onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(project.id);
                      onClose();
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 whitespace-nowrap"
                  >
                    Conferma Elimina Commessa
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
                  >
                    Annulla
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Elimina Commessa</span>
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 whitespace-nowrap"
            >
              {mode === 'create' ? 'Crea Commessa' : 'Salva Modifiche'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
