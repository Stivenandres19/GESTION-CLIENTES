import { useEffect, useState } from 'react';
import {
  X,
  MessageCircle,
  Phone,
  MapPin,
  Cake,
  Mail,
  CreditCard,
  PlusCircle,
  Calendar,
  UserCheck,
  BookUser,
  CheckCircle2,
  Clock,
  Pencil,
  Save,
} from 'lucide-react';
import type { ClientItem, CodeudorItem, EnrichedCredit, ReferenciaItem, User } from '../types';
import { apiFetch, buildWhatsAppLink, formatCOP, formatShortDate } from '../lib/api';

interface ClientDetailDrawerProps {
  clientId: number | null;
  user: User;
  barrios: Array<{ id: number; nombre: string }>;
  onClose: () => void;
  onUpdated: () => void;
}

interface ClientDetailPayload {
  client: ClientItem;
  credits: EnrichedCredit[];
  codeudores: CodeudorItem[];
  referencias: ReferenciaItem[];
  contacts: Array<{ id: number; canal: string; motivo: string; nota: string; created_at: string }>;
}

export function ClientDetailDrawer({
  clientId,
  user,
  barrios,
  onClose,
  onUpdated,
}: ClientDetailDrawerProps) {
  const [data, setData] = useState<ClientDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeCreditId, setActiveCreditId] = useState<number | null>(null);

  // Payment (abono) form
  const [montoAbono, setMontoAbono] = useState('');
  const [metodo, setMetodo] = useState('Efectivo');
  const [notaAbono, setNotaAbono] = useState('');
  const [proximoCompromiso, setProximoCompromiso] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  // Edit profile toggle
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    nombre: '',
    telefono: '',
    correo: '',
    barrio: '',
    fecha_nacimiento: '',
    genero: 'Femenino' as 'Femenino' | 'Masculino' | 'Otro',
    es_mama: false,
    es_papa: false,
    notas: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const loadDetail = async (id: number) => {
    setLoading(true);
    try {
      const res = await apiFetch<ClientDetailPayload>(`/api/clients/${id}`);
      setData(res);
      setActiveCreditId(res.credits[0]?.id ?? null);
      setProximoCompromiso(res.credits[0]?.fecha_proximo_compromiso || '');
      setEditForm({
        nombre: res.client.nombre,
        telefono: res.client.telefono,
        correo: res.client.correo || '',
        barrio: res.client.barrio,
        fecha_nacimiento: res.client.fecha_nacimiento || '',
        genero: res.client.genero,
        es_mama: res.client.es_mama,
        es_papa: res.client.es_papa,
        notas: res.client.notas || '',
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (clientId) {
      setEditing(false);
      loadDetail(clientId);
    } else {
      setData(null);
    }
  }, [clientId]);

  if (!clientId) return null;

  const activeCredit = data?.credits.find((c) => c.id === activeCreditId) || data?.credits[0] || null;

  const handleRegisterPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !activeCredit || !montoAbono) return;
    setSavingPayment(true);
    try {
      await apiFetch(`/api/clients/${data.client.id}/credits/${activeCredit.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          monto: Number(montoAbono),
          metodo,
          notas: notaAbono,
          fecha_proximo_compromiso: proximoCompromiso,
        }),
      });
      setMontoAbono('');
      setNotaAbono('');
      await loadDetail(data.client.id);
      onUpdated();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al registrar abono');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleUpdateCommitment = async () => {
    if (!data || !activeCredit) return;
    try {
      await apiFetch(`/api/clients/${data.client.id}/credits/${activeCredit.id}/commitment`, {
        method: 'PATCH',
        body: JSON.stringify({ fecha_proximo_compromiso: proximoCompromiso }),
      });
      await loadDetail(data.client.id);
      onUpdated();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo actualizar el compromiso');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/api/clients/${data.client.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      setEditing(false);
      await loadDetail(data.client.id);
      onUpdated();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo actualizar el cliente');
    } finally {
      setSavingEdit(false);
    }
  };

  const openWhatsApp = (intent: 'general' | 'renovacion' | 'cobro_hoy' | 'visita_barrio') => {
    if (!data) return;
    const url = buildWhatsAppLink({
      telefono: data.client.telefono,
      nombre: data.client.nombre,
      asesorNombre: user.nombre,
      barrio: data.client.barrio,
      intent,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
    apiFetch(`/api/clients/${data.client.id}/contact`, {
      method: 'POST',
      body: JSON.stringify({ canal: 'whatsapp', motivo: intent, nota: 'Enviado desde ficha de cliente' }),
    })
      .then(() => loadDetail(data.client.id))
      .catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#141413]/45 animate-fade" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-[#F6F4EF] h-full overflow-y-auto border-l border-[#141413] animate-drawer flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Drawer Header */}
        <div className="sticky top-0 z-10 bg-[#141413] text-[#F6F4EF] px-6 py-4 flex items-center justify-between border-b border-[#2B2A27]">
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9A9589]">
              Expediente de Cliente
            </div>
            <h3 className="font-display text-xl font-semibold truncate">
              {data ? data.client.nombre : 'Cargando expediente...'}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {data && (
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="p-2 rounded-[4px] bg-[#252421] hover:bg-[#34322D] text-[#F6F4EF] transition-colors"
                title="Editar datos del cliente"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-[4px] bg-[#252421] hover:bg-[#C84B31] text-[#F6F4EF] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {loading || !data ? (
          <div className="p-8 space-y-4">
            <div className="surface-card p-6 h-32 animate-pulse" />
            <div className="surface-card p-6 h-56 animate-pulse" />
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-5 flex-1">
            {/* Profile Info / Edit Form */}
            {editing ? (
              <form onSubmit={handleSaveEdit} className="surface-card p-4 space-y-3">
                <div className="micro-label">Editar datos del cliente</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nombre</label>
                    <input
                      className="field-input"
                      required
                      value={editForm.nombre}
                      onChange={(e) => setEditForm({ ...editForm, nombre: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Teléfono</label>
                    <input
                      className="field-input"
                      required
                      value={editForm.telefono}
                      onChange={(e) => setEditForm({ ...editForm, telefono: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Barrio</label>
                    <input
                      list="drawer-barrios-list"
                      className="field-input"
                      required
                      value={editForm.barrio}
                      onChange={(e) => setEditForm({ ...editForm, barrio: e.target.value })}
                    />
                    <datalist id="drawer-barrios-list">
                      {barrios.map((b) => (
                        <option key={b.id} value={b.nombre} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Fecha de nacimiento</label>
                    <input
                      type="date"
                      className="field-input"
                      value={editForm.fecha_nacimiento}
                      onChange={(e) => setEditForm({ ...editForm, fecha_nacimiento: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Correo</label>
                    <input
                      type="email"
                      className="field-input"
                      value={editForm.correo}
                      onChange={(e) => setEditForm({ ...editForm, correo: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Género</label>
                    <select
                      className="field-input"
                      value={editForm.genero}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          genero: e.target.value as 'Femenino' | 'Masculino' | 'Otro',
                        })
                      }
                    >
                      <option value="Femenino">Femenino</option>
                      <option value="Masculino">Masculino</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.es_mama}
                      onChange={(e) => setEditForm({ ...editForm, es_mama: e.target.checked })}
                      className="accent-[#C84B31] w-4 h-4"
                    />
                    Es Mamá
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.es_papa}
                      onChange={(e) => setEditForm({ ...editForm, es_papa: e.target.checked })}
                      className="accent-[#141413] w-4 h-4"
                    />
                    Es Papá
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Notas</label>
                  <textarea
                    rows={2}
                    className="field-input"
                    value={editForm.notas}
                    onChange={(e) => setEditForm({ ...editForm, notas: e.target.value })}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditing(false)} className="btn-ghost text-xs">
                    Cancelar
                  </button>
                  <button type="submit" disabled={savingEdit} className="btn-ink text-xs">
                    <Save className="w-3.5 h-3.5" />
                    {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="surface-card p-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openWhatsApp('visita_barrio')}
                    className="btn-emerald text-xs py-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Avisar visita a {data.client.barrio}
                  </button>
                  <button
                    type="button"
                    onClick={() => openWhatsApp('renovacion')}
                    className="btn-terracotta text-xs py-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Ofrecer renovación
                  </button>
                  <a href={`tel:${data.client.telefono}`} className="btn-paper text-xs py-1.5">
                    <Phone className="w-3.5 h-3.5" /> Llamar
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#EFECE4] text-sm">
                  <div className="flex items-center gap-2 text-[#141413]">
                    <MapPin className="w-4 h-4 text-[#0F5C47] shrink-0" />
                    <span>
                      <strong>{data.client.barrio}</strong>
                      {data.client.direccion ? ` · ${data.client.direccion}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-xs text-[#141413]">
                    <Phone className="w-4 h-4 text-[#5E5B53] shrink-0" />
                    <span>{data.client.telefono}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#5E5B53] text-xs">
                    <Mail className="w-4 h-4 shrink-0" />
                    <span className="truncate">{data.client.correo || 'Sin correo'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[#5E5B53] text-xs">
                    <Cake className="w-4 h-4 text-[#C84B31] shrink-0" />
                    <span>
                      Nac: {formatShortDate(data.client.fecha_nacimiento)} · {data.client.genero}
                      {data.client.es_mama ? ' · Mamá' : ''}
                      {data.client.es_papa ? ' · Papá' : ''}
                    </span>
                  </div>
                </div>
                {data.client.notas && (
                  <p className="text-xs text-[#5E5B53] bg-[#F6F4EF] p-2.5 rounded-[4px] border border-[#EFECE4]">
                    {data.client.notas}
                  </p>
                )}
              </div>
            )}

            {/* Credit & Flexible Monthly Installments */}
            <div className="surface-card p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#141413]" />
                  <h4 className="font-display text-lg font-semibold text-[#141413]">
                    Crédito y Cuota Fija Mensual Flexible
                  </h4>
                </div>
                {data.credits.length > 1 && (
                  <select
                    className="field-input w-auto text-xs py-1"
                    value={activeCredit?.id || ''}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      setActiveCreditId(id);
                      const found = data.credits.find((c) => c.id === id);
                      setProximoCompromiso(found?.fecha_proximo_compromiso || '');
                    }}
                  >
                    {data.credits.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.producto} ({c.estado})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {!activeCredit ? (
                <p className="text-sm text-[#5E5B53]">Este cliente aún no tiene ventas registradas.</p>
              ) : activeCredit.tipo_venta === 'contado' ? (
                <div className="p-4 bg-[#E5F1ED] border border-[#0F5C47] rounded-[5px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#0F5C47] font-semibold">
                      Venta de Contado · Pagada
                    </div>
                    <div className="font-display text-lg font-semibold text-[#141413] mt-0.5">
                      {activeCredit.producto || 'Venta de Contado'}
                    </div>
                    <div className="text-xs text-[#194C3D] mt-0.5">
                      Registrada el {formatShortDate(activeCredit.fecha_inicio)} · Sin cuotas ni saldo pendiente.
                    </div>
                  </div>
                  {activeCredit.valor_credito > 0 && (
                    <div className="font-mono text-lg font-bold text-[#0F5C47]">
                      {formatCOP(activeCredit.valor_credito)}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-2.5 bg-[#F6F4EF] rounded-[4px] border border-[#DFDAD0]">
                      <div className="micro-label">Valor Crédito</div>
                      <div className="font-mono text-sm font-semibold mt-0.5">
                        {formatCOP(activeCredit.valor_credito)}
                      </div>
                    </div>
                    <div className="p-2.5 bg-[#F6F4EF] rounded-[4px] border border-[#DFDAD0]">
                      <div className="micro-label">Cuota Mensual</div>
                      <div className="font-mono text-sm font-semibold mt-0.5 text-[#0F5C47]">
                        {formatCOP(activeCredit.cuota_mensual)}
                      </div>
                    </div>
                    <div className="p-2.5 bg-[#F6F4EF] rounded-[4px] border border-[#DFDAD0]">
                      <div className="micro-label">Saldo Pendiente</div>
                      <div className="font-mono text-sm font-semibold mt-0.5 text-[#C84B31]">
                        {formatCOP(activeCredit.saldo_pendiente)}
                      </div>
                    </div>
                    <div className="p-2.5 bg-[#F6F4EF] rounded-[4px] border border-[#DFDAD0]">
                      <div className="micro-label">Fin Estimado</div>
                      <div className="font-mono text-xs font-semibold mt-1">
                        {formatShortDate(activeCredit.fecha_fin_estimada)}
                      </div>
                    </div>
                  </div>

                  {/* Flexible Abono Registration Form */}
                  {activeCredit.estado !== 'finalizado' && (
                    <form
                      onSubmit={handleRegisterPayment}
                      className="p-3.5 bg-[#E5F1ED] border border-[#0F5C47] rounded-[5px] space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#0F5C47] font-semibold">
                          Registrar Abono (Cuota completa o pago parcial)
                        </span>
                        <span className="text-[11px] text-[#194C3D]">
                          Se distribuye automáticamente al mes
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="number"
                          min="1000"
                          step="1000"
                          required
                          placeholder={`Ej. ${activeCredit.cuota_mensual}`}
                          value={montoAbono}
                          onChange={(e) => setMontoAbono(e.target.value)}
                          className="field-input font-mono"
                        />
                        <select
                          value={metodo}
                          onChange={(e) => setMetodo(e.target.value)}
                          className="field-input"
                        >
                          <option value="Efectivo">Efectivo</option>
                          <option value="Nequi / Daviplata">Nequi / Daviplata</option>
                          <option value="Transferencia">Transferencia</option>
                          <option value="Tarjeta">Tarjeta</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Nota (ej. quincena 1)"
                          value={notaAbono}
                          onChange={(e) => setNotaAbono(e.target.value)}
                          className="field-input"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-[#0F5C47] shrink-0" />
                          <span className="text-xs font-medium text-[#141413]">Próximo compromiso:</span>
                          <input
                            type="date"
                            value={proximoCompromiso}
                            onChange={(e) => setProximoCompromiso(e.target.value)}
                            className="field-input py-1 px-2 text-xs w-auto"
                          />
                          <button
                            type="button"
                            onClick={handleUpdateCommitment}
                            className="text-xs font-semibold text-[#0F5C47] hover:underline whitespace-nowrap"
                          >
                            Solo guardar fecha
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={savingPayment}
                          className="btn-emerald text-xs py-2 shrink-0"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          {savingPayment ? 'Aplicando...' : 'Aplicar abono'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Monthly Installments Schedule */}
                  <div>
                    <div className="micro-label mb-2">
                      Plan Mensual ({activeCredit.cuotas_pagadas}/{activeCredit.numero_cuotas} cuotas cubiertas)
                    </div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {(activeCredit.installments || []).map((inst) => {
                        const pct = Math.min(
                          100,
                          Math.round((inst.monto_pagado / Math.max(1, inst.monto_esperado)) * 100)
                        );
                        return (
                          <div
                            key={inst.id}
                            className="p-2.5 rounded-[4px] border border-[#EFECE4] bg-[#FAF9F6] flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {inst.estado === 'pagada' ? (
                                <CheckCircle2 className="w-4 h-4 text-[#0F5C47] shrink-0" />
                              ) : (
                                <Clock className="w-4 h-4 text-[#A96B0A] shrink-0" />
                              )}
                              <div>
                                <div className="text-xs font-semibold text-[#141413]">
                                  Cuota #{inst.numero_cuota} · Vence {formatShortDate(inst.fecha_vencimiento)}
                                </div>
                                <div className="w-36 h-1.5 bg-[#DFDAD0] rounded-[2px] overflow-hidden mt-1">
                                  <div
                                    className={`h-full transition-all duration-300 ${
                                      inst.estado === 'pagada' ? 'bg-[#0F5C47]' : 'bg-[#A96B0A]'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                            <div className="text-right font-mono text-xs shrink-0">
                              <div className="font-semibold text-[#141413]">
                                {formatCOP(inst.monto_pagado)} / {formatCOP(inst.monto_esperado)}
                              </div>
                              <div className="text-[10px] uppercase text-[#5E5B53]">{inst.estado}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Linked Codeudores & Referencias */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="surface-card p-4">
                <div className="flex items-center gap-2 mb-3">
                  <UserCheck className="w-4 h-4 text-[#1E467A]" />
                  <h4 className="font-display text-base font-semibold">
                    Codeudores ({data.codeudores.length})
                  </h4>
                </div>
                {data.codeudores.length === 0 ? (
                  <p className="text-xs text-[#5E5B53]">Sin codeudores registrados.</p>
                ) : (
                  <div className="space-y-2">
                    {data.codeudores.map((cd) => (
                      <div key={cd.id} className="p-2.5 bg-[#F6F4EF] rounded-[4px] border border-[#DFDAD0] text-xs">
                        <div className="font-semibold text-[#141413]">{cd.nombre}</div>
                        <div className="font-mono text-[#5E5B53] mt-0.5">{cd.telefono} · {cd.barrio}</div>
                        <div className="text-[#8C877B] mt-0.5 truncate">{cd.correo || 'Sin correo'}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="surface-card p-4">
                <div className="flex items-center gap-2 mb-3">
                  <BookUser className="w-4 h-4 text-[#C84B31]" />
                  <h4 className="font-display text-base font-semibold">
                    Referencias ({data.referencias.length})
                  </h4>
                </div>
                {data.referencias.length === 0 ? (
                  <p className="text-xs text-[#5E5B53]">Sin referencias registradas.</p>
                ) : (
                  <div className="space-y-2">
                    {data.referencias.map((ref) => (
                      <div key={ref.id} className="p-2.5 bg-[#F6F4EF] rounded-[4px] border border-[#DFDAD0] text-xs flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-[#141413]">{ref.nombre}</div>
                          <div className="font-mono text-[#5E5B53] mt-0.5">{ref.telefono}</div>
                        </div>
                        <span className="font-mono text-[10px] px-2 py-0.5 bg-white border border-[#DFDAD0] rounded-[3px]">
                          {ref.parentesco}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
