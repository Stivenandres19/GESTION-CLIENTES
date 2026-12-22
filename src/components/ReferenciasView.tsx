import { useEffect, useState } from 'react';
import { Search, Download, Phone, Plus, Trash2, X, BookUser } from 'lucide-react';
import type { ClientItem, ReferenciaItem } from '../types';
import { apiFetch, downloadCSV } from '../lib/api';

interface ReferenciasViewProps {
  clients: ClientItem[];
  onOpenClient: (clientId: number) => void;
  onDataChanged: () => void;
  refreshTick: number;
}

export function ReferenciasView({
  clients,
  onOpenClient,
  onDataChanged,
  refreshTick,
}: ReferenciasViewProps) {
  const [items, setItems] = useState<ReferenciaItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    client_id: '',
    nombre: '',
    telefono: '',
    parentesco: 'Familiar',
  });

  const fetchList = () => {
    setLoading(true);
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    apiFetch<{ items: ReferenciaItem[] }>(`/api/referencias${qs}`)
      .then((res) => setItems(res.items))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchList();
  }, [search, refreshTick]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/referencias', {
        method: 'POST',
        body: JSON.stringify({
          client_id: Number(form.client_id),
          nombre: form.nombre,
          telefono: form.telefono,
          parentesco: form.parentesco,
        }),
      });
      setShowModal(false);
      setForm({ client_id: '', nombre: '', telefono: '', parentesco: 'Familiar' });
      fetchList();
      onDataChanged();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo guardar la referencia.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('¿Eliminar esta referencia?')) return;
    await apiFetch(`/api/referencias/${id}`, { method: 'DELETE' });
    fetchList();
    onDataChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="micro-label">Directorio de Verificación</div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
            Referencias de Clientes
          </h2>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() =>
              downloadCSV(
                `/api/referencias/export.csv${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`,
                'referencias.csv'
              )
            }
            className="btn-paper text-xs sm:text-sm"
          >
            <Download className="w-4 h-4" /> Exportar CSV
          </button>
          <button type="button" onClick={() => setShowModal(true)} className="btn-ink text-xs sm:text-sm">
            <Plus className="w-4 h-4" /> Nueva referencia
          </button>
        </div>
      </div>

      <div className="surface-card p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#8C877B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className="field-input pl-9"
            placeholder="Buscar referencia, teléfono o nombre del cliente..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="surface-card p-8 animate-pulse h-32" />
      ) : items.length === 0 ? (
        <div className="surface-card p-10 text-center">
          <BookUser className="w-8 h-8 text-[#8C877B] mx-auto mb-2" />
          <div className="font-display text-lg font-semibold">No se encontraron referencias</div>
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#141413] text-[#F6F4EF] font-mono text-[11px] uppercase tracking-[0.08em]">
                  <th className="py-3 px-4">Nombre Referencia</th>
                  <th className="py-3 px-4">Teléfono</th>
                  <th className="py-3 px-4">Relación</th>
                  <th className="py-3 px-4">Cliente Asociado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] text-sm">
                {items.map((ref) => (
                  <tr key={ref.id} className="hover:bg-[#FAF9F6] transition-colors">
                    <td className="py-3 px-4 font-semibold text-[#141413]">{ref.nombre}</td>
                    <td className="py-3 px-4 font-mono text-xs text-[#141413]">{ref.telefono}</td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-[3px] bg-[#F6F4EF] border border-[#DFDAD0]">
                        {ref.parentesco}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenClient(ref.client_id)}
                        className="text-left hover:underline font-medium text-[#0F5C47]"
                      >
                        {ref.client_nombre}
                        <span className="text-xs text-[#5E5B53] ml-1.5">({ref.client_barrio})</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <a href={`tel:${ref.telefono}`} className="btn-paper p-1.5" title="Llamar">
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDelete(ref.id)}
                          className="btn-ghost p-1.5 text-[#C84B31]"
                          title="Eliminar"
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
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#141413]/50 flex items-center justify-center p-4 animate-fade">
          <div className="surface-card-strong w-full max-w-md p-6 animate-modal">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECE4]">
              <h3 className="font-display text-xl font-semibold">Añadir Referencia</h3>
              <button type="button" onClick={() => setShowModal(false)} className="btn-ghost p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block micro-label mb-1">Cliente *</label>
                <select
                  required
                  className="field-input"
                  value={form.client_id}
                  onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                >
                  <option value="">Selecciona un cliente</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} · {c.barrio}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block micro-label mb-1">Nombre completo *</label>
                <input
                  required
                  className="field-input"
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                />
              </div>
              <div>
                <label className="block micro-label mb-1">Teléfono *</label>
                <input
                  required
                  className="field-input font-mono"
                  value={form.telefono}
                  onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                />
              </div>
              <div>
                <label className="block micro-label mb-1">Parentesco / Relación</label>
                <input
                  className="field-input"
                  value={form.parentesco}
                  onChange={(e) => setForm({ ...form, parentesco: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE4]">
                <button type="button" onClick={() => setShowModal(false)} className="btn-ghost text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="btn-ink text-sm">
                  {saving ? 'Guardando...' : 'Guardar referencia'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
