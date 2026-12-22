import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Cake,
  Download,
  MessageCircle,
  UserPlus,
  Plus,
  X,
  CheckCircle2,
  UserCheck,
} from 'lucide-react';
import type { ClientItem, CodeudorItem, User } from '../types';
import { apiFetch, buildWhatsAppLink, downloadCSV, formatBirthDayMonth } from '../lib/api';
import { AnimatedNumber } from './AnimatedNumber';

interface CodeudoresViewProps {
  user: User;
  barrios: Array<{ id: number; nombre: string }>;
  clients: ClientItem[];
  onConvertedToClient: (clientId: number) => void;
  onDataChanged: () => void;
  refreshTick: number;
}

export function CodeudoresView({
  user,
  barrios,
  clients,
  onConvertedToClient,
  onDataChanged,
  refreshTick,
}: CodeudoresViewProps) {
  const [items, setItems] = useState<CodeudorItem[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    mujeres: 0,
    hombres: 0,
    mamas: 0,
    papas: 0,
    cumplen_este_mes: 0,
    convertidos: 0,
    prospectos: 0,
  });
  const [loading, setLoading] = useState(true);

  // Filters (exact same power as Clients!)
  const [search, setSearch] = useState('');
  const [barrio, setBarrio] = useState('all');
  const [cumpleMes, setCumpleMes] = useState('all');
  const [genero, setGenero] = useState('all');
  const [esMama, setEsMama] = useState(false);
  const [esPapa, setEsPapa] = useState(false);
  const [estado, setEstado] = useState('all');

  // New Codeudor Modal
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    client_id: '',
    nombre: '',
    telefono: '',
    fecha_nacimiento: '',
    correo: '',
    barrio: '',
    genero: 'Femenino' as 'Femenino' | 'Masculino' | 'Otro',
    es_mama: false,
    es_papa: false,
    notas: '',
  });

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (search.trim()) p.set('search', search.trim());
    if (barrio !== 'all') p.set('barrio', barrio);
    if (cumpleMes !== 'all') p.set('cumple_mes', cumpleMes);
    if (genero !== 'all') p.set('genero', genero);
    if (esMama) p.set('es_mama', 'true');
    if (esPapa) p.set('es_papa', 'true');
    if (estado !== 'all') p.set('estado_prospeccion', estado);
    return p.toString();
  }, [search, barrio, cumpleMes, genero, esMama, esPapa, estado]);

  const fetchList = () => {
    setLoading(true);
    apiFetch<{ items: CodeudorItem[]; summary: typeof summary }>(
      `/api/codeudores${queryString ? `?${queryString}` : ''}`
    )
      .then((res) => {
        setItems(res.items);
        setSummary(res.summary);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchList();
  }, [queryString, refreshTick]);

  const handleStatusChange = async (cd: CodeudorItem, nextStatus: CodeudorItem['estado_prospeccion']) => {
    await apiFetch(`/api/codeudores/${cd.id}`, {
      method: 'PUT',
      body: JSON.stringify({ estado_prospeccion: nextStatus }),
    });
    fetchList();
    onDataChanged();
  };

  const handleConvert = async (cd: CodeudorItem) => {
    const res = await apiFetch<{ client_id: number }>(`/api/codeudores/${cd.id}/convert`, {
      method: 'POST',
    });
    fetchList();
    onDataChanged();
    onConvertedToClient(res.client_id);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/codeudores', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          client_id: form.client_id ? Number(form.client_id) : null,
        }),
      });
      setShowModal(false);
      setForm({
        client_id: '',
        nombre: '',
        telefono: '',
        fecha_nacimiento: '',
        correo: '',
        barrio: '',
        genero: 'Femenino',
        es_mama: false,
        es_papa: false,
        notas: '',
      });
      fetchList();
      onDataChanged();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo guardar el codeudor.');
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsApp = (cd: CodeudorItem) => {
    const intent =
      cumpleMes !== 'all'
        ? 'cumpleanos'
        : esMama
          ? 'dia_madre'
          : esPapa
            ? 'dia_padre'
            : barrio !== 'all'
              ? 'visita_barrio'
              : 'prospeccion_codeudor';

    const url = buildWhatsAppLink({
      telefono: cd.telefono,
      nombre: cd.nombre,
      asesorNombre: user.nombre,
      barrio: cd.barrio,
      intent,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
    if (cd.estado_prospeccion === 'pendiente') {
      handleStatusChange(cd, 'contactado');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="micro-label">Módulo Independiente de Prospección</div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
            Base de Codeudores
          </h2>
          <p className="text-xs text-[#5E5B53] mt-0.5">
            Con los mismos campos de tus clientes para filtrarlos por barrio o cumpleaños y convertirlos en nuevos compradores.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCSV(`/api/codeudores/export.csv${queryString ? `?${queryString}` : ''}`, 'codeudores.csv')
            }
            disabled={items.length === 0}
            className="btn-paper text-xs sm:text-sm"
          >
            <Download className="w-4 h-4" /> Exportar CSV
          </button>
          <button type="button" onClick={() => setShowModal(true)} className="btn-ink text-xs sm:text-sm">
            <Plus className="w-4 h-4" /> Registrar codeudor
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card p-4 space-y-3 animate-reveal">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-[#8C877B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className="field-input pl-9"
              placeholder="Buscar codeudor, teléfono, cliente asociado..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="lg:col-span-3 relative">
            <MapPin className="w-4 h-4 text-[#0F5C47] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select className="field-input pl-9" value={barrio} onChange={(e) => setBarrio(e.target.value)}>
              <option value="all">Todos los barrios</option>
              {barrios.map((b) => (
                <option key={b.id} value={b.nombre}>
                  Barrio: {b.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-3 relative">
            <Cake className="w-4 h-4 text-[#C84B31] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              className="field-input pl-9"
              value={cumpleMes}
              onChange={(e) => setCumpleMes(e.target.value)}
            >
              <option value="all">Cumpleaños: Todos</option>
              <option value="current">Cumplen este mes</option>
              <option value="today">Cumplen hoy</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <select className="field-input" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="all">Estado: Todos</option>
              <option value="pendiente">Pendiente</option>
              <option value="contactado">Contactado</option>
              <option value="interesado">Interesado</option>
              <option value="convertido">Convertido</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setGenero(genero === 'Femenino' ? 'all' : 'Femenino')}
            className={`filter-chip ${genero === 'Femenino' ? 'filter-chip-active-terracotta' : ''}`}
          >
            Mujeres ({summary.mujeres})
          </button>
          <button
            type="button"
            onClick={() => setGenero(genero === 'Masculino' ? 'all' : 'Masculino')}
            className={`filter-chip ${genero === 'Masculino' ? 'filter-chip-active' : ''}`}
          >
            Hombres ({summary.hombres})
          </button>
          <button
            type="button"
            onClick={() => setEsMama(!esMama)}
            className={`filter-chip ${esMama ? 'filter-chip-active-terracotta' : ''}`}
          >
            Mamás ({summary.mamas})
          </button>
          <button
            type="button"
            onClick={() => setEsPapa(!esPapa)}
            className={`filter-chip ${esPapa ? 'filter-chip-active' : ''}`}
          >
            Papás ({summary.papas})
          </button>
        </div>
      </div>

      {/* Telemetry */}
      <div className="bg-[#141413] text-[#F6F4EF] rounded-[6px] px-4 py-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs font-mono">
        <span>
          TOTAL CODEUDORES: <strong className="text-white"><AnimatedNumber value={summary.total} /></strong>
        </span>
        <span>
          PROSPECTOS ACTIVOS: <strong className="text-[#E59B2C]"><AnimatedNumber value={summary.prospectos} /></strong>
        </span>
        <span>
          CONVERTIDOS A CLIENTE: <strong className="text-[#5CD6B0]"><AnimatedNumber value={summary.convertidos} /></strong>
        </span>
      </div>

      {/* Cards */}
      {loading ? (
        <div className="surface-card p-8 animate-pulse h-32" />
      ) : items.length === 0 ? (
        <div className="surface-card p-10 text-center">
          <UserCheck className="w-8 h-8 text-[#8C877B] mx-auto mb-2" />
          <div className="font-display text-lg font-semibold">No hay codeudores con estos filtros</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {items.map((cd, idx) => (
            <div
              key={cd.id}
              style={{ animationDelay: `${Math.min(idx * 35, 240)}ms` }}
              className="surface-card-interactive p-4 flex flex-col justify-between gap-3 animate-reveal"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#141413]">{cd.nombre}</h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                      <span className="inline-flex items-center gap-1 font-mono bg-[#F6F4EF] border border-[#DFDAD0] px-2 py-0.5 rounded-[3px]">
                        <MapPin className="w-3 h-3 text-[#0F5C47]" /> {cd.barrio}
                      </span>
                      <span className="font-mono text-[#141413] font-medium">{cd.telefono}</span>
                      {cd.cumple_este_mes && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 bg-[#FAEBE7] text-[#C84B31] rounded-[3px]">
                          Cumple {formatBirthDayMonth(cd.fecha_nacimiento)}
                        </span>
                      )}
                    </div>
                  </div>

                  <select
                    value={cd.estado_prospeccion}
                    disabled={cd.estado_prospeccion === 'convertido'}
                    onChange={(e) =>
                      handleStatusChange(cd, e.target.value as CodeudorItem['estado_prospeccion'])
                    }
                    className={`font-mono text-[11px] uppercase px-2 py-1 rounded-[4px] border font-semibold ${
                      cd.estado_prospeccion === 'convertido'
                        ? 'bg-[#E5F1ED] text-[#0F5C47] border-[#0F5C47]'
                        : cd.estado_prospeccion === 'interesado'
                          ? 'bg-[#FBF2DE] text-[#8A5404] border-[#A96B0A]'
                          : 'bg-[#F6F4EF] text-[#5E5B53] border-[#DFDAD0]'
                    }`}
                  >
                    <option value="pendiente">Pendiente</option>
                    <option value="contactado">Contactado</option>
                    <option value="interesado">Interesado</option>
                    <option value="convertido">Convertido</option>
                  </select>
                </div>

                <div className="mt-2.5 text-xs text-[#5E5B53] space-y-1">
                  <div>
                    {cd.correo || 'Sin correo'} · {cd.genero}
                    {cd.es_mama ? ' · Mamá' : ''}
                    {cd.es_papa ? ' · Papá' : ''}
                  </div>
                  {cd.client_nombre && (
                    <div className="text-[#141413]">
                      Codeudor de: <strong>{cd.client_nombre}</strong> ({cd.client_barrio})
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#EFECE4] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleWhatsApp(cd)}
                  className="btn-emerald text-xs py-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Prospectar WhatsApp
                </button>

                {cd.estado_prospeccion === 'convertido' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F5C47]">
                    <CheckCircle2 className="w-4 h-4" /> Ya es cliente
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConvert(cd)}
                    className="btn-paper text-xs py-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Convertir en cliente
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Register Standalone Codeudor */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#141413]/50 flex items-center justify-center p-4 animate-fade">
          <div className="surface-card-strong w-full max-w-xl p-6 animate-modal max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECE4]">
              <h3 className="font-display text-xl font-semibold">Registrar Codeudor</h3>
              <button type="button" onClick={() => setShowModal(false)} className="btn-ghost p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block micro-label mb-1">Asociar a cliente (opcional)</label>
                <select
                  className="field-input"
                  value={form.client_id}
                  onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                >
                  <option value="">Sin cliente específico</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} · {c.barrio}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <label className="block micro-label mb-1">Barrio *</label>
                  <input
                    required
                    list="cod-barrios"
                    className="field-input"
                    value={form.barrio}
                    onChange={(e) => setForm({ ...form, barrio: e.target.value })}
                  />
                  <datalist id="cod-barrios">
                    {barrios.map((b) => (
                      <option key={b.id} value={b.nombre} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block micro-label mb-1">Fecha de nacimiento</label>
                  <input
                    type="date"
                    className="field-input"
                    value={form.fecha_nacimiento}
                    onChange={(e) => setForm({ ...form, fecha_nacimiento: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block micro-label mb-1">Correo</label>
                  <input
                    type="email"
                    className="field-input"
                    value={form.correo}
                    onChange={(e) => setForm({ ...form, correo: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block micro-label mb-1">Género</label>
                  <select
                    className="field-input"
                    value={form.genero}
                    onChange={(e) =>
                      setForm({ ...form, genero: e.target.value as 'Femenino' | 'Masculino' | 'Otro' })
                    }
                  >
                    <option value="Femenino">Femenino</option>
                    <option value="Masculino">Masculino</option>
                    <option value="Otro">Otro</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-5">
                <label className="inline-flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={form.es_mama}
                    onChange={(e) => setForm({ ...form, es_mama: e.target.checked })}
                    className="accent-[#C84B31]"
                  />
                  Es Mamá
                </label>
                <label className="inline-flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={form.es_papa}
                    onChange={(e) => setForm({ ...form, es_papa: e.target.checked })}
                    className="accent-[#141413]"
                  />
                  Es Papá
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE4]">
                <button type="button" onClick={() => setShowModal(false)} className="btn-ghost text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="btn-ink text-sm">
                  {saving ? 'Guardando...' : 'Guardar codeudor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
