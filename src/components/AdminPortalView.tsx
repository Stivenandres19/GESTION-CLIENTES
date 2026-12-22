import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  ShieldCheck,
  UserPlus,
  LogOut,
  Users,
  Wallet,
  KeyRound,
  Power,
  Pencil,
  X,
  Building2,
  CalendarClock,
  Trash2,
  Crown,
} from 'lucide-react';
import type { AdminOverview, AdvisorTenant, User } from '../types';
import { apiFetch, formatCOP } from '../lib/api';
import { AnimatedNumber } from './AnimatedNumber';

interface AdminPortalViewProps {
  user: User;
  onLogout: () => void;
}

export function AdminPortalView({ user, onLogout }: AdminPortalViewProps) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Create / Edit Modal
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingAdvisor, setEditingAdvisor] = useState<AdvisorTenant | null>(null);
  const [form, setForm] = useState({
    nombre: '',
    email: '',
    telefono: '',
    zona: '',
    password: '',
    plan_tipo: 'prueba' as 'prueba' | 'pago',
    dias_prueba: '15',
    fecha_fin_prueba: '',
  });
  const [saving, setSaving] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<AdvisorTenant | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Own Admin Password Change Modal
  const [showOwnPassModal, setShowOwnPassModal] = useState(false);
  const [ownPassForm, setOwnPassForm] = useState({ currentPassword: '', newPassword: '' });
  const [savingOwnPass, setSavingOwnPass] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadOverview = () => {
    setLoading(true);
    apiFetch<AdminOverview>('/api/admin/overview')
      .then(setOverview)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const openCreate = () => {
    setEditingAdvisor(null);
    setForm({
      nombre: '',
      email: '',
      telefono: '',
      zona: '',
      password: '',
      plan_tipo: 'prueba',
      dias_prueba: '15',
      fecha_fin_prueba: '',
    });
    setModalMode('create');
  };

  const openEdit = (adv: AdvisorTenant) => {
    setEditingAdvisor(adv);
    setForm({
      nombre: adv.nombre,
      email: adv.email,
      telefono: adv.telefono,
      zona: adv.zona,
      password: '',
      plan_tipo: adv.plan_tipo === 'prueba' ? 'prueba' : 'pago',
      dias_prueba: '15',
      fecha_fin_prueba: adv.fecha_fin_prueba || '',
    });
    setModalMode('edit');
  };

  const handleSaveAdvisor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (modalMode === 'create') {
        await apiFetch('/api/admin/advisors', {
          method: 'POST',
          body: JSON.stringify({
            nombre: form.nombre,
            email: form.email,
            telefono: form.telefono,
            zona: form.zona,
            password: form.password,
            plan_tipo: form.plan_tipo,
            dias_prueba: Number(form.dias_prueba) || 15,
            fecha_fin_prueba: form.fecha_fin_prueba || undefined,
          }),
        });
        showToast(
          form.plan_tipo === 'prueba'
            ? `Asesor ${form.nombre} creado en prueba gratuita (${form.dias_prueba} días).`
            : `Asesor ${form.nombre} creado en Plan Pago.`
        );
      } else if (modalMode === 'edit' && editingAdvisor) {
        await apiFetch(`/api/admin/advisors/${editingAdvisor.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            nombre: form.nombre,
            email: form.email,
            telefono: form.telefono,
            zona: form.zona,
            plan_tipo: form.plan_tipo,
            fecha_fin_prueba: form.plan_tipo === 'prueba' ? form.fecha_fin_prueba : '',
          }),
        });
        showToast(`Datos de ${form.nombre} actualizados.`);
      }
      setModalMode(null);
      loadOverview();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error guardando asesor');
    } finally {
      setSaving(false);
    }
  };

  const handleUpgradeToPaid = async (adv: AdvisorTenant) => {
    await apiFetch(`/api/admin/advisors/${adv.id}`, {
      method: 'PUT',
      body: JSON.stringify({ plan_tipo: 'pago', activo: true }),
    });
    showToast(`${adv.nombre} actualizado a Plan Pago sin vencimiento.`);
    loadOverview();
  };

  const handleToggleActive = async (adv: AdvisorTenant) => {
    await apiFetch(`/api/admin/advisors/${adv.id}`, {
      method: 'PUT',
      body: JSON.stringify({ activo: !adv.activo }),
    });
    showToast(adv.activo ? `Acceso de ${adv.nombre} suspendido.` : `Acceso de ${adv.nombre} reactivado.`);
    loadOverview();
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await apiFetch(`/api/admin/advisors/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password: newPassword }),
      });
      showToast(`Contraseña de ${resetTarget.nombre} actualizada.`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error cambiando contraseña');
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOwnPass(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(ownPassForm),
      });
      setShowOwnPassModal(false);
      setOwnPassForm({ currentPassword: '', newPassword: '' });
      showToast('Tu contraseña de Administrador fue actualizada.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña');
    } finally {
      setSavingOwnPass(false);
    }
  };

  const handleDeleteAdvisor = async (adv: AdvisorTenant) => {
    if (
      !confirm(
        `¿Eliminar el espacio del asesor ${adv.nombre}? Esta acción borrará su cartera (${adv.metrics.clients} clientes).`
      )
    ) {
      return;
    }
    await apiFetch(`/api/admin/advisors/${adv.id}`, { method: 'DELETE' });
    showToast(`Espacio del asesor ${adv.nombre} eliminado.`);
    loadOverview();
  };

  const chartData =
    overview?.advisors.map((a) => ({
      name: a.nombre.split(' ')[0],
      clientes: a.metrics.clients,
      cartera: a.metrics.portfolio_value,
    })) || [];

  return (
    <div className="min-h-screen bg-[#F6F4EF]">
      {/* Top Architectural Admin Bar */}
      <header className="bg-[#141413] text-[#F6F4EF] border-b border-[#2B2A27] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[5px] bg-[#C84B31] text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9A9589]">
                Consola Administrador Multitenant
              </div>
              <div className="font-display text-lg font-semibold leading-tight">SG Gestión de Clientes</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:block text-right mr-1">
              <div className="text-xs font-semibold text-[#F6F4EF]">{user.nombre}</div>
              <div className="font-mono text-[10px] text-[#9A9589]">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => setShowOwnPassModal(true)}
              className="px-3 py-1.5 rounded-[4px] bg-[#252421] hover:bg-[#0F5C47] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Cambiar mi contraseña de administrador"
            >
              <KeyRound className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Mi clave</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-[4px] bg-[#252421] hover:bg-[#C84B31] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Salir
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-[#141413] text-[#F6F4EF] border border-[#0F5C47] px-4 py-3 rounded-[5px] shadow-[3px_3px_0_0_#0F5C47] text-sm font-medium animate-reveal">
            {toast}
          </div>
        )}

        {/* Title & Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-reveal">
          <div>
            <div className="micro-label text-[#C84B31]">Gobernanza de Espacios Privados</div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
              Gestión de Asesores y Cartera Global
            </h1>
            <p className="text-sm text-[#5E5B53] mt-1 max-w-2xl">
              Crea cuentas para tus asesores comerciales. Cada asesor recibe un entorno aislado donde sus
              clientes, créditos, codeudores y referencias nunca se mezclan con los demás.
            </p>
          </div>
          <button type="button" onClick={openCreate} className="btn-emerald shrink-0">
            <UserPlus className="w-4 h-4" />
            <span>Crear nuevo asesor</span>
          </button>
        </div>

        {loading || !overview ? (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="surface-card p-6 h-28 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* Executive Global KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="surface-card p-5 animate-reveal stagger-1">
                <div className="flex items-center justify-between">
                  <span className="micro-label">Espacios (Asesores)</span>
                  <Building2 className="w-4 h-4 text-[#141413]" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <AnimatedNumber
                    value={overview.totals.advisors}
                    className="font-display text-4xl font-semibold"
                  />
                  <span className="font-mono text-xs text-[#0F5C47]">
                    {overview.totals.active_advisors} activos
                  </span>
                </div>
              </div>

              <div className="surface-card p-5 animate-reveal stagger-2">
                <div className="flex items-center justify-between">
                  <span className="micro-label">Clientes Totales</span>
                  <Users className="w-4 h-4 text-[#0F5C47]" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <AnimatedNumber
                    value={overview.totals.clients}
                    className="font-display text-4xl font-semibold"
                  />
                  <span className="font-mono text-xs text-[#5E5B53]">
                    +{overview.totals.codeudores} codeudores
                  </span>
                </div>
              </div>

              <div className="surface-card p-5 animate-reveal stagger-3">
                <div className="flex items-center justify-between">
                  <span className="micro-label">Cartera Activa Global</span>
                  <Wallet className="w-4 h-4 text-[#A96B0A]" />
                </div>
                <div className="mt-2">
                  <AnimatedNumber
                    value={overview.totals.portfolio_value}
                    formatter={(v) => formatCOP(Math.round(v))}
                    className="font-display text-3xl font-semibold"
                  />
                </div>
                <div className="mt-1 font-mono text-xs text-[#0F5C47]">
                  Recaudado: {formatCOP(overview.totals.total_collected)}
                </div>
              </div>

              <div className="surface-card p-5 animate-reveal stagger-4">
                <div className="flex items-center justify-between">
                  <span className="micro-label">Por Renovar Pronto</span>
                  <CalendarClock className="w-4 h-4 text-[#C84B31]" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <AnimatedNumber
                    value={overview.totals.ending_soon}
                    className="font-display text-4xl font-semibold text-[#C84B31]"
                  />
                  <span className="font-mono text-xs text-[#5E5B53]">créditos este/próximo mes</span>
                </div>
              </div>
            </div>

            {/* Advisors Tenant Table */}
            <div className="surface-card-strong overflow-hidden animate-reveal stagger-2">
              <div className="px-5 py-4 border-b border-[#EFECE4] flex items-center justify-between">
                <div>
                  <div className="micro-label">Tenants Registrados</div>
                  <h2 className="font-display text-xl font-semibold">Directorio de Asesores</h2>
                </div>
                <span className="font-mono text-xs text-[#5E5B53]">
                  Aislamiento estricto por ID de asesor
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#141413] text-[#F6F4EF] font-mono text-[11px] uppercase tracking-[0.08em]">
                      <th className="py-3 px-4">Asesor / Espacio</th>
                      <th className="py-3 px-4">Zona</th>
                      <th className="py-3 px-4">Estado</th>
                      <th className="py-3 px-4 text-right">Clientes</th>
                      <th className="py-3 px-4 text-right">Cartera Activa</th>
                      <th className="py-3 px-4 text-right">Por Renovar</th>
                      <th className="py-3 px-4 text-right">Gestión</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4] text-sm">
                    {overview.advisors.map((adv) => (
                      <tr key={adv.id} className="hover:bg-[#FAF9F6] transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#141413]">{adv.nombre}</div>
                          <div className="font-mono text-xs text-[#5E5B53]">
                            {adv.email} {adv.telefono ? `· ${adv.telefono}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#5E5B53]">{adv.zona || 'Sin zona'}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-mono text-[10px] uppercase tracking-[0.08em] font-semibold px-2 py-0.5 rounded-[3px] border ${
                                !adv.activo || adv.trial_expired
                                  ? 'bg-[#FAEBE7] text-[#C84B31] border-[#C84B31]'
                                  : adv.plan_tipo === 'prueba'
                                    ? 'bg-[#FBF2DE] text-[#8A5404] border-[#A96B0A]'
                                    : 'bg-[#E5F1ED] text-[#0F5C47] border-[#0F5C47]'
                              }`}
                            >
                              {!adv.activo
                                ? 'Suspendido'
                                : adv.trial_expired
                                  ? 'Prueba vencida'
                                  : adv.plan_tipo === 'prueba'
                                    ? `Prueba · ${adv.days_left ?? 0}d`
                                    : 'Plan Pago'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold">
                          {adv.metrics.clients}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#0F5C47]">
                          {formatCOP(adv.metrics.portfolio_value)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#C84B31]">
                          {adv.metrics.ending_soon}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {adv.plan_tipo === 'prueba' && (
                              <button
                                type="button"
                                onClick={() => handleUpgradeToPaid(adv)}
                                className="btn-emerald text-[11px] py-1 px-2"
                                title="Convertir a Plan Pago"
                              >
                                <Crown className="w-3.5 h-3.5" />
                                <span className="hidden xl:inline">Activar Pago</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(adv)}
                              className="btn-paper p-1.5"
                              title="Editar asesor"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(adv);
                                setNewPassword('');
                              }}
                              className="btn-paper p-1.5"
                              title="Cambiar contraseña"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(adv)}
                              className={`p-1.5 rounded-[4px] border transition-colors cursor-pointer ${
                                adv.activo
                                  ? 'border-[#C84B31] text-[#C84B31] hover:bg-[#FAEBE7]'
                                  : 'border-[#0F5C47] text-[#0F5C47] hover:bg-[#E5F1ED]'
                              }`}
                              title={adv.activo ? 'Suspender acceso' : 'Reactivar acceso'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAdvisor(adv)}
                              className="btn-ghost p-1.5 text-[#C84B31]"
                              title="Eliminar asesor"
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

            {/* Comparative Analytics */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 surface-card p-5">
                <div className="micro-label">Comparativa Comercial</div>
                <h3 className="font-display text-xl font-semibold mb-4">
                  Clientes Activos por Asesor
                </h3>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#5E5B53', fontSize: 12, fontFamily: 'IBM Plex Mono' }}
                        axisLine={{ stroke: '#141413' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#5E5B53', fontSize: 12, fontFamily: 'IBM Plex Mono' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: '#EFECE4' }}
                        contentStyle={{
                          backgroundColor: '#141413',
                          border: 'none',
                          borderRadius: '4px',
                          color: '#F6F4EF',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="clientes" fill="#0F5C47" radius={[3, 3, 0, 0]} maxBarSize={48} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 surface-card p-5 space-y-4">
                <div>
                  <div className="micro-label">Consolidado Empresa</div>
                  <h3 className="font-display text-xl font-semibold">Barrios Líderes y Demografía</h3>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-center">
                  <div className="p-3 bg-[#FAEBE7] border border-[#ECC1B6] rounded-[5px]">
                    <div className="font-mono text-[10px] uppercase text-[#9E341F]">Mamás</div>
                    <div className="font-display text-2xl font-bold text-[#141413]">
                      {overview.analytics.mamas}
                    </div>
                  </div>
                  <div className="p-3 bg-[#E8EFF8] border border-[#C1D4EB] rounded-[5px]">
                    <div className="font-mono text-[10px] uppercase text-[#1E467A]">Papás</div>
                    <div className="font-display text-2xl font-bold text-[#141413]">
                      {overview.analytics.papas}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {overview.analytics.top_barrios.slice(0, 5).map((b) => (
                    <div
                      key={b.barrio}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-[#EFECE4] last:border-0"
                    >
                      <span className="font-semibold text-[#141413]">{b.barrio}</span>
                      <span className="font-mono text-[#0F5C47] font-semibold">
                        {b.clientes} {b.clientes === 1 ? 'cliente' : 'clientes'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Create / Edit Advisor Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-[#141413]/50 flex items-center justify-center p-4 animate-fade">
          <div className="surface-card-strong w-full max-w-md p-6 animate-modal">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECE4]">
              <h3 className="font-display text-xl font-semibold">
                {modalMode === 'create' ? 'Crear Nuevo Asesor' : 'Editar Asesor'}
              </h3>
              <button type="button" onClick={() => setModalMode(null)} className="btn-ghost p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAdvisor} className="mt-4 space-y-3.5">
              <div>
                <label className="block micro-label mb-1">Nombre completo *</label>
                <input
                  required
                  className="field-input"
                  placeholder="Ej. Juliana Restrepo"
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                />
              </div>
              <div>
                <label className="block micro-label mb-1">Correo de acceso *</label>
                <input
                  required
                  type="email"
                  className="field-input"
                  placeholder="juliana@empresa.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block micro-label mb-1">Teléfono</label>
                  <input
                    className="field-input font-mono"
                    placeholder="310..."
                    value={form.telefono}
                    onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block micro-label mb-1">Zona / Sector</label>
                  <input
                    className="field-input"
                    placeholder="Zona Norte"
                    value={form.zona}
                    onChange={(e) => setForm({ ...form, zona: e.target.value })}
                  />
                </div>
              </div>
              {modalMode === 'create' && (
                <div>
                  <label className="block micro-label mb-1">Contraseña inicial *</label>
                  <input
                    required
                    minLength={6}
                    type="password"
                    className="field-input"
                    placeholder="Mínimo 6 caracteres"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
              )}

              {/* Plan / Free Trial controls */}
              <div className="p-3.5 bg-[#FAF9F6] border border-[#DFDAD0] rounded-[5px] space-y-3">
                <div className="micro-label">Suscripción / Prueba Gratis</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, plan_tipo: 'prueba' })}
                    className={`py-2 px-3 rounded-[4px] border text-xs font-semibold transition-colors cursor-pointer ${
                      form.plan_tipo === 'prueba'
                        ? 'bg-[#FBF2DE] border-[#A96B0A] text-[#8A5404]'
                        : 'bg-white border-[#DFDAD0] text-[#5E5B53]'
                    }`}
                  >
                    Prueba Gratis
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, plan_tipo: 'pago' })}
                    className={`py-2 px-3 rounded-[4px] border text-xs font-semibold transition-colors cursor-pointer ${
                      form.plan_tipo === 'pago'
                        ? 'bg-[#E5F1ED] border-[#0F5C47] text-[#0F5C47]'
                        : 'bg-white border-[#DFDAD0] text-[#5E5B53]'
                    }`}
                  >
                    Plan Pago
                  </button>
                </div>

                {form.plan_tipo === 'prueba' &&
                  (modalMode === 'create' ? (
                    <div>
                      <label className="block text-xs font-semibold mb-1">Duración de la prueba (días)</label>
                      <select
                        className="field-input"
                        value={form.dias_prueba}
                        onChange={(e) => setForm({ ...form, dias_prueba: e.target.value })}
                      >
                        <option value="7">7 días gratis</option>
                        <option value="15">15 días gratis (recomendado)</option>
                        <option value="30">30 días gratis</option>
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold mb-1">Fecha fin de prueba</label>
                      <input
                        type="date"
                        className="field-input"
                        value={form.fecha_fin_prueba}
                        onChange={(e) => setForm({ ...form, fecha_fin_prueba: e.target.value })}
                      />
                    </div>
                  ))}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE4]">
                <button type="button" onClick={() => setModalMode(null)} className="btn-ghost text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="btn-emerald text-sm">
                  {saving ? 'Guardando...' : modalMode === 'create' ? 'Crear espacio' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-[#141413]/50 flex items-center justify-center p-4 animate-fade">
          <div className="surface-card-strong w-full max-w-sm p-6 animate-modal">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECE4]">
              <h3 className="font-display text-lg font-semibold">Cambiar Contraseña</h3>
              <button type="button" onClick={() => setResetTarget(null)} className="btn-ghost p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-3.5">
              <p className="text-xs text-[#5E5B53]">
                Asesor: <strong className="text-[#141413]">{resetTarget.nombre}</strong>
              </p>
              <div>
                <label className="block micro-label mb-1">Nueva contraseña *</label>
                <input
                  required
                  minLength={6}
                  type="password"
                  className="field-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setResetTarget(null)} className="btn-ghost text-sm">
                  Cancelar
                </button>
                <button type="submit" className="btn-ink text-sm">
                  Actualizar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Change Own Admin Password Modal */}
      {showOwnPassModal && (
        <div className="fixed inset-0 z-50 bg-[#141413]/50 flex items-center justify-center p-4 animate-fade">
          <div className="surface-card-strong w-full max-w-sm p-6 animate-modal">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFECE4]">
              <h3 className="font-display text-lg font-semibold">Cambiar Mi Contraseña</h3>
              <button type="button" onClick={() => setShowOwnPassModal(false)} className="btn-ghost p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangeOwnPassword} className="mt-4 space-y-3.5">
              <div>
                <label className="block micro-label mb-1">Contraseña actual *</label>
                <input
                  required
                  type="password"
                  className="field-input"
                  value={ownPassForm.currentPassword}
                  onChange={(e) => setOwnPassForm({ ...ownPassForm, currentPassword: e.target.value })}
                />
              </div>
              <div>
                <label className="block micro-label mb-1">Nueva contraseña segura *</label>
                <input
                  required
                  minLength={6}
                  type="password"
                  className="field-input"
                  placeholder="Mínimo 6 caracteres"
                  value={ownPassForm.newPassword}
                  onChange={(e) => setOwnPassForm({ ...ownPassForm, newPassword: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowOwnPassModal(false)} className="btn-ghost text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={savingOwnPass} className="btn-emerald text-sm">
                  {savingOwnPass ? 'Guardando...' : 'Guardar clave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
