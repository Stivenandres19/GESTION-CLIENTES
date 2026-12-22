import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Cake,
  Download,
  MessageCircle,
  Phone,
  RotateCcw,
  Wallet,
  CalendarClock,
  ChevronRight,
  Plus,
  Users,
} from 'lucide-react';
import type { ClientFiltersState, ClientItem, ClientSummary, User } from '../types';
import {
  apiFetch,
  buildWhatsAppLink,
  downloadCSV,
  formatBirthDayMonth,
  formatCOP,
  formatShortDate,
  type WhatsAppIntent,
} from '../lib/api';
import { AnimatedNumber } from './AnimatedNumber';

interface ClientsViewProps {
  user: User;
  barrios: Array<{ id: number; nombre: string; nombre_normalizado: string }>;
  filters: ClientFiltersState;
  onChangeFilters: (next: ClientFiltersState) => void;
  onResetFilters: () => void;
  onOpenClient: (clientId: number) => void;
  onGoToNewSale: () => void;
  refreshTick: number;
  mesActualCorto: string;
  proximoMesCorto: string;
}

const MONTHS = [
  { value: '01', label: 'Enero' },
  { value: '02', label: 'Febrero' },
  { value: '03', label: 'Marzo' },
  { value: '04', label: 'Abril' },
  { value: '05', label: 'Mayo' },
  { value: '06', label: 'Junio' },
  { value: '07', label: 'Julio' },
  { value: '08', label: 'Agosto' },
  { value: '09', label: 'Septiembre' },
  { value: '10', label: 'Octubre' },
  { value: '11', label: 'Noviembre' },
  { value: '12', label: 'Diciembre' },
];

export function ClientsView({
  user,
  barrios,
  filters,
  onChangeFilters,
  onResetFilters,
  onOpenClient,
  onGoToNewSale,
  refreshTick,
  mesActualCorto,
  proximoMesCorto,
}: ClientsViewProps) {
  const [items, setItems] = useState<ClientItem[]>([]);
  const [summary, setSummary] = useState<ClientSummary>({
    total: 0,
    mujeres: 0,
    hombres: 0,
    otros: 0,
    mamas: 0,
    papas: 0,
    pagan_hoy: 0,
    acaban_este_mes: 0,
    acaban_proximo_mes: 0,
    cumplen_este_mes: 0,
    saldo_pendiente: 0,
  });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (filters.search.trim()) p.set('search', filters.search.trim());
    if (filters.barrio !== 'all') p.set('barrio', filters.barrio);
    if (filters.cumple_mes !== 'all') p.set('cumple_mes', filters.cumple_mes);
    if (filters.genero !== 'all') p.set('genero', filters.genero);
    if (filters.es_mama) p.set('es_mama', 'true');
    if (filters.es_papa) p.set('es_papa', 'true');
    if (filters.paga_hoy) p.set('paga_hoy', 'true');
    if (filters.acaba_pronto !== 'all') p.set('acaba_pronto', filters.acaba_pronto);
    if (filters.estado_credito !== 'all') p.set('estado_credito', filters.estado_credito);
    return p.toString();
  }, [filters]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<{ items: ClientItem[]; summary: ClientSummary }>(
      `/api/clients${queryString ? `?${queryString}` : ''}`
    )
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setSummary(res.summary);
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [queryString, refreshTick]);

  // Automatically pick the smartest WhatsApp campaign message based on active filter!
  const activeIntent: { intent: WhatsAppIntent; label: string } = useMemo(() => {
    if (filters.paga_hoy) return { intent: 'cobro_hoy', label: 'Recordar pago' };
    if (filters.acaba_pronto !== 'all') return { intent: 'renovacion', label: 'Ofrecer renovación' };
    if (filters.cumple_mes !== 'all') return { intent: 'cumpleanos', label: 'Felicitar cumple' };
    if (filters.es_mama) return { intent: 'dia_madre', label: 'Detalle Mamá' };
    if (filters.es_papa) return { intent: 'dia_padre', label: 'Detalle Papá' };
    if (filters.barrio !== 'all') return { intent: 'visita_barrio', label: `Avisar visita ${filters.barrio}` };
    return { intent: 'general', label: 'WhatsApp' };
  }, [filters]);

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    filters.barrio !== 'all' ||
    filters.cumple_mes !== 'all' ||
    filters.genero !== 'all' ||
    filters.es_mama ||
    filters.es_papa ||
    filters.paga_hoy ||
    filters.acaba_pronto !== 'all' ||
    filters.estado_credito !== 'all';

  const handleWhatsApp = (e: React.MouseEvent, client: ClientItem) => {
    e.stopPropagation();
    const cuotaPend = client.primary_credit?.proxima_cuota
      ? Math.max(
          0,
          client.primary_credit.proxima_cuota.monto_esperado -
            client.primary_credit.proxima_cuota.monto_pagado
        )
      : undefined;

    const url = buildWhatsAppLink({
      telefono: client.telefono,
      nombre: client.nombre,
      asesorNombre: user.nombre,
      barrio: client.barrio,
      intent: activeIntent.intent,
      cuotaPendiente: cuotaPend,
      finMes: client.primary_credit?.fecha_fin_estimada
        ? formatShortDate(client.primary_credit.fecha_fin_estimada)
        : undefined,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
    apiFetch(`/api/clients/${client.id}/contact`, {
      method: 'POST',
      body: JSON.stringify({
        canal: 'whatsapp',
        motivo: activeIntent.intent,
        nota: `Mensaje automático (${activeIntent.label})`,
      }),
    }).catch(() => {});
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadCSV(
        `/api/clients/export.csv${queryString ? `?${queryString}` : ''}`,
        `clientes_telemercadeo.csv`
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Export Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="micro-label">Motor de Segmentación y Telemercadeo</div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
            Directorio de Clientes
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || items.length === 0}
            className="btn-paper text-xs sm:text-sm"
          >
            <Download className="w-4 h-4" />
            <span>{exporting ? 'Exportando...' : 'Exportar Excel / CSV'}</span>
          </button>
          <button type="button" onClick={onGoToNewSale} className="btn-ink text-xs sm:text-sm">
            <Plus className="w-4 h-4" />
            <span>Nueva venta</span>
          </button>
        </div>
      </div>

      {/* Combinable Filter Bar */}
      <div className="surface-card p-4 space-y-3.5 animate-reveal">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Search */}
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-[#8C877B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
              placeholder="Buscar nombre, teléfono, barrio, producto..."
              className="field-input pl-9"
            />
          </div>

          {/* Normalized Barrio Filter */}
          <div className="lg:col-span-3 relative">
            <MapPin className="w-4 h-4 text-[#0F5C47] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={filters.barrio}
              onChange={(e) => onChangeFilters({ ...filters, barrio: e.target.value })}
              className="field-input pl-9"
            >
              <option value="all">Todos los barrios ({barrios.length})</option>
              {barrios.map((b) => (
                <option key={b.id} value={b.nombre}>
                  Barrio: {b.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Birthday Month Filter */}
          <div className="lg:col-span-3 relative">
            <Cake className="w-4 h-4 text-[#C84B31] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={filters.cumple_mes}
              onChange={(e) => onChangeFilters({ ...filters, cumple_mes: e.target.value })}
              className="field-input pl-9"
            >
              <option value="all">Cumpleaños: Todos</option>
              <option value="current">Cumplen este mes ({mesActualCorto})</option>
              <option value="today">Cumplen HOY</option>
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  Cumplen en {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Gender Filter */}
          <div className="lg:col-span-2">
            <select
              value={filters.genero}
              onChange={(e) => onChangeFilters({ ...filters, genero: e.target.value })}
              className="field-input"
            >
              <option value="all">Género: Todos</option>
              <option value="Femenino">Mujeres</option>
              <option value="Masculino">Hombres</option>
              <option value="Otro">Otro</option>
            </select>
          </div>
        </div>

        {/* High-craft Quick Filter Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onChangeFilters({ ...filters, paga_hoy: !filters.paga_hoy })}
            className={`filter-chip ${filters.paga_hoy ? 'filter-chip-active-emerald' : ''}`}
          >
            <Wallet className="w-3.5 h-3.5" />
            Pagan hoy
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                acaba_pronto: filters.acaba_pronto === 'soon' ? 'all' : 'soon',
              })
            }
            className={`filter-chip ${filters.acaba_pronto === 'soon' ? 'filter-chip-active-ochre' : ''}`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            Acaban en {mesActualCorto} / {proximoMesCorto}
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                acaba_pronto: filters.acaba_pronto === 'current_month' ? 'all' : 'current_month',
              })
            }
            className={`filter-chip ${filters.acaba_pronto === 'current_month' ? 'filter-chip-active-terracotta' : ''}`}
          >
            Acaban en {mesActualCorto}
          </button>

          <button
            type="button"
            onClick={() => onChangeFilters({ ...filters, es_mama: !filters.es_mama })}
            className={`filter-chip ${filters.es_mama ? 'filter-chip-active-terracotta' : ''}`}
          >
            Son Mamás
          </button>

          <button
            type="button"
            onClick={() => onChangeFilters({ ...filters, es_papa: !filters.es_papa })}
            className={`filter-chip ${filters.es_papa ? 'filter-chip-active' : ''}`}
          >
            Son Papás
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                estado_credito: filters.estado_credito === 'contado' ? 'all' : 'contado',
              })
            }
            className={`filter-chip ${filters.estado_credito === 'contado' ? 'filter-chip-active-emerald' : ''}`}
          >
            Solo Contado
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                estado_credito: filters.estado_credito === 'mora' ? 'all' : 'mora',
              })
            }
            className={`filter-chip ${filters.estado_credito === 'mora' ? 'filter-chip-active-terracotta' : ''}`}
          >
            En mora
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="btn-ghost text-xs py-1.5 px-2.5 ml-auto text-[#C84B31]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Live Telemetry Bar for Active Filter */}
      <div className="bg-[#141413] text-[#F6F4EF] rounded-[6px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-mono">
          <span>
            RESULTADOS:{' '}
            <strong className="text-white text-sm">
              <AnimatedNumber value={summary.total} />
            </strong>
          </span>
          <span className="text-[#9A9589]">|</span>
          <span>
            MUJERES: <strong className="text-[#F4A08E]"><AnimatedNumber value={summary.mujeres} /></strong>
          </span>
          <span>
            HOMBRES: <strong className="text-[#94B8E8]"><AnimatedNumber value={summary.hombres} /></strong>
          </span>
          <span>
            MAMÁS: <strong className="text-[#F4A08E]"><AnimatedNumber value={summary.mamas} /></strong>
          </span>
          <span>
            PAPÁS: <strong className="text-[#94B8E8]"><AnimatedNumber value={summary.papas} /></strong>
          </span>
          <span>
            PAGAN HOY: <strong className="text-[#5CD6B0]"><AnimatedNumber value={summary.pagan_hoy} /></strong>
          </span>
        </div>

        <div className="font-mono text-[11px] text-[#D8D3C8] bg-[#252421] px-2.5 py-1 rounded-[4px] border border-[#383631]">
          Plantilla WhatsApp activa: <strong className="text-[#5CD6B0]">{activeIntent.label}</strong>
        </div>
      </div>

      {/* Client Architectural Cards / Rows */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card p-5 animate-pulse h-24 bg-[#FFFFFF]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="surface-card p-10 text-center">
          <Users className="w-9 h-9 text-[#8C877B] mx-auto mb-3" />
          <h3 className="font-display text-xl font-semibold text-[#141413]">
            No hay clientes con estos filtros
          </h3>
          <p className="text-sm text-[#5E5B53] mt-1">
            Prueba quitando alguno de los criterios o registra una nueva venta.
          </p>
          {hasActiveFilters && (
            <button type="button" onClick={onResetFilters} className="btn-paper mt-4 text-xs">
              Ver toda mi cartera
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((client, idx) => {
            const cr = client.primary_credit;
            const progressPct = cr
              ? Math.min(100, Math.round((cr.total_pagado / Math.max(1, cr.total_esperado)) * 100))
              : 0;

            return (
              <div
                key={client.id}
                onClick={() => onOpenClient(client.id)}
                style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
                className="surface-card-interactive p-4 cursor-pointer animate-reveal relative overflow-hidden group"
              >
                {/* Left status indicator bar */}
                <div
                  className={`absolute left-0 top-0 bottom-0 w-1 transition-all duration-200 ${
                    client.paga_hoy
                      ? 'bg-[#0F5C47]'
                      : client.acaba_este_mes
                        ? 'bg-[#C84B31]'
                        : client.acaba_proximo_mes
                          ? 'bg-[#A96B0A]'
                          : 'bg-[#DFDAD0] group-hover:bg-[#141413]'
                  }`}
                />

                <div className="pl-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Identity & Badges */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-semibold text-[#141413] group-hover:text-[#0F5C47] transition-colors">
                        {client.nombre}
                      </h3>

                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium px-2 py-0.5 rounded-[3px] bg-[#F6F4EF] border border-[#DFDAD0] text-[#141413]">
                        <MapPin className="w-3 h-3 text-[#0F5C47]" />
                        {client.barrio}
                      </span>

                      {client.es_contado && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold px-2 py-0.5 rounded-[3px] bg-[#E8EFF8] text-[#1E467A] border border-[#1E467A]">
                          Contado
                        </span>
                      )}

                      {client.paga_hoy && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold px-2 py-0.5 rounded-[3px] bg-[#E5F1ED] text-[#0F5C47] border border-[#0F5C47]">
                          Paga hoy
                        </span>
                      )}

                      {client.acaba_este_mes && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold px-2 py-0.5 rounded-[3px] bg-[#FAEBE7] text-[#C84B31] border border-[#C84B31]">
                          Acaba en {mesActualCorto}
                        </span>
                      )}

                      {!client.acaba_este_mes && client.acaba_proximo_mes && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold px-2 py-0.5 rounded-[3px] bg-[#FBF2DE] text-[#8A5404] border border-[#A96B0A]">
                          Acaba en {proximoMesCorto}
                        </span>
                      )}

                      {client.cumple_este_mes && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] font-semibold px-2 py-0.5 rounded-[3px] bg-[#FAEBE7] text-[#9E341F]">
                          <Cake className="w-3 h-3" />
                          {client.cumple_hoy ? 'Cumple HOY' : `Cumple ${formatBirthDayMonth(client.fecha_nacimiento)}`}
                        </span>
                      )}

                      {client.es_mama && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#EFECE4] text-[#5E5B53]">
                          Mamá
                        </span>
                      )}
                      {client.es_papa && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#EFECE4] text-[#5E5B53]">
                          Papá
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5E5B53]">
                      <span className="font-mono text-[#141413] font-medium">{client.telefono}</span>
                      {client.correo && <span>{client.correo}</span>}
                      <span>{client.genero}</span>
                      {client.fecha_nacimiento && (
                        <span>Nac: {formatBirthDayMonth(client.fecha_nacimiento)}</span>
                      )}
                      <span>
                        {client.codeudores_count} codeudor{client.codeudores_count === 1 ? '' : 'es'} ·{' '}
                        {client.referencias_count} ref.
                      </span>
                    </div>
                  </div>

                  {/* Middle: Credit Progress OR Cash Sale Summary */}
                  {cr && (
                    <div className="lg:w-64 shrink-0 border-t lg:border-t-0 lg:border-l border-[#EFECE4] pt-3 lg:pt-0 lg:pl-4">
                      {cr.tipo_venta === 'contado' ? (
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#141413] truncate max-w-[155px]">
                              {cr.producto || 'Venta de Contado'}
                            </span>
                            <span className="font-mono text-[10px] uppercase text-[#0F5C47] font-semibold">
                              Pagado
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#5E5B53]">
                            <span>{cr.valor_credito > 0 ? formatCOP(cr.valor_credito) : 'Compra de contado'}</span>
                            <span>{formatShortDate(cr.fecha_inicio)}</span>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#141413] truncate max-w-[140px]">
                              {cr.producto}
                            </span>
                            <span className="font-mono text-[#5E5B53]">
                              {cr.cuotas_pagadas}/{cr.numero_cuotas} cuotas
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full bg-[#EFECE4] rounded-[2px] overflow-hidden">
                            <div
                              className={`h-full transition-all duration-500 ${
                                cr.estado === 'finalizado'
                                  ? 'bg-[#0F5C47]'
                                  : cr.acaba_este_mes
                                    ? 'bg-[#C84B31]'
                                    : 'bg-[#141413]'
                              }`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#5E5B53]">
                            <span>Cuota: {formatCOP(cr.cuota_mensual)}/mes</span>
                            <span>Fin: {formatShortDate(cr.fecha_fin_estimada)}</span>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Right: Tactile Action Buttons */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleWhatsApp(e, client)}
                      className="btn-emerald text-xs py-2 px-3"
                      title={`Enviar WhatsApp: ${activeIntent.label}`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{activeIntent.label}</span>
                    </button>
                    <a
                      href={`tel:${client.telefono}`}
                      onClick={(e) => e.stopPropagation()}
                      className="btn-paper p-2"
                      title="Llamar cliente"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </a>
                    <div className="p-1.5 text-[#8C877B] group-hover:text-[#141413] group-hover:translate-x-0.5 transition-all">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
