import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  Users,
  Wallet,
  TrendingUp,
  UserCheck,
  MapPin,
  Heart,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import type { ClientFiltersState, DashboardData } from '../types';
import { formatCOP } from '../lib/api';
import { AnimatedNumber } from './AnimatedNumber';

interface DashboardViewProps {
  data: DashboardData;
  onApplyPreset: (partial: Partial<ClientFiltersState>) => void;
  onGoToNewSale: () => void;
  onGoToCodeudores: () => void;
}

export function DashboardView({
  data,
  onApplyPreset,
  onGoToNewSale,
  onGoToCodeudores,
}: DashboardViewProps) {
  const { kpis, demographics, top_barrios, ending_forecast } = data;
  const totalGender = Math.max(1, demographics.mujeres + demographics.hombres + demographics.otros);
  const pctMujeres = Math.round((demographics.mujeres / totalGender) * 100);
  const pctHombres = Math.round((demographics.hombres / totalGender) * 100);

  return (
    <div className="space-y-6">
      {/* KPI Architectural Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="surface-card p-5 animate-reveal stagger-1">
          <div className="flex items-center justify-between">
            <span className="micro-label">Clientes en cartera</span>
            <Users className="w-4 h-4 text-[#5E5B53]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <AnimatedNumber
              value={kpis.total_clients}
              className="font-display text-4xl font-semibold text-[#141413]"
            />
            <span className="font-mono text-xs text-[#0F5C47]">
              {kpis.active_credits} créditos activos
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-[#EFECE4] text-xs text-[#5E5B53]">
            Espacio aislado privado · {kpis.referencias_total} referencias
          </div>
        </div>

        <div className="surface-card p-5 animate-reveal stagger-2">
          <div className="flex items-center justify-between">
            <span className="micro-label">Cartera colocada</span>
            <TrendingUp className="w-4 h-4 text-[#0F5C47]" />
          </div>
          <div className="mt-3">
            <AnimatedNumber
              value={kpis.total_placed}
              formatter={(v) => formatCOP(Math.round(v))}
              className="font-display text-3xl font-semibold text-[#141413]"
            />
          </div>
          <div className="mt-3 pt-3 border-t border-[#EFECE4] flex justify-between text-xs">
            <span className="text-[#5E5B53]">Recaudado:</span>
            <span className="font-mono font-semibold text-[#0F5C47]">
              {formatCOP(kpis.total_collected)}
            </span>
          </div>
        </div>

        <div className="surface-card p-5 animate-reveal stagger-3">
          <div className="flex items-center justify-between">
            <span className="micro-label">Saldo por recaudar</span>
            <Wallet className="w-4 h-4 text-[#A96B0A]" />
          </div>
          <div className="mt-3">
            <AnimatedNumber
              value={kpis.saldo_pendiente}
              formatter={(v) => formatCOP(Math.round(v))}
              className="font-display text-3xl font-semibold text-[#141413]"
            />
          </div>
          <div className="mt-3 pt-3 border-t border-[#EFECE4] flex justify-between text-xs">
            <span className="text-[#5E5B53]">Cobros para hoy:</span>
            <button
              type="button"
              onClick={() => onApplyPreset({ paga_hoy: true })}
              className="font-mono font-semibold text-[#C84B31] hover:underline"
            >
              {data.radar.pagan_hoy.length} clientes →
            </button>
          </div>
        </div>

        <div className="surface-card p-5 animate-reveal stagger-4">
          <div className="flex items-center justify-between">
            <span className="micro-label">Codeudores prospectables</span>
            <UserCheck className="w-4 h-4 text-[#1E467A]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <AnimatedNumber
              value={kpis.codeudores_prospects}
              className="font-display text-4xl font-semibold text-[#141413]"
            />
            <span className="font-mono text-xs text-[#5E5B53]">de {kpis.codeudores_total} total</span>
          </div>
          <div className="mt-3 pt-3 border-t border-[#EFECE4]">
            <button
              type="button"
              onClick={onGoToCodeudores}
              className="text-xs font-semibold text-[#0F5C47] hover:underline inline-flex items-center gap-1"
            >
              Abrir prospección de codeudores <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Demographic Segment Cards (Mujeres, Hombres, Mamás, Papás) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 surface-card p-5 animate-reveal stagger-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="micro-label">Perfil Demográfico</div>
              <h3 className="font-display text-xl font-semibold text-[#141413]">
                Distribución y Fechas Especiales
              </h3>
            </div>
            <Heart className="w-5 h-5 text-[#C84B31]" />
          </div>

          {/* Crisp flat stacked proportion bar */}
          <div className="mb-5">
            <div className="flex justify-between text-xs font-mono mb-1.5">
              <span className="text-[#141413] font-semibold">
                Mujeres: {demographics.mujeres} ({pctMujeres}%)
              </span>
              <span className="text-[#5E5B53] font-semibold">
                Hombres: {demographics.hombres} ({pctHombres}%)
              </span>
            </div>
            <div className="h-3.5 w-full bg-[#EFECE4] rounded-[3px] overflow-hidden flex border border-[#141413]">
              <div
                className="bg-[#C84B31] h-full transition-all duration-500"
                style={{ width: `${pctMujeres}%` }}
              />
              <div
                className="bg-[#1E467A] h-full transition-all duration-500"
                style={{ width: `${pctHombres}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onApplyPreset({ genero: 'Femenino' })}
              className="p-3 rounded-[5px] border border-[#DFDAD0] bg-[#FAF9F6] hover:border-[#141413] text-left transition-colors"
            >
              <div className="micro-label">Mujeres</div>
              <div className="font-display text-2xl font-bold text-[#141413] mt-1">
                {demographics.mujeres}
              </div>
              <div className="text-[11px] text-[#5E5B53] mt-0.5">Filtrar segmento →</div>
            </button>

            <button
              type="button"
              onClick={() => onApplyPreset({ genero: 'Masculino' })}
              className="p-3 rounded-[5px] border border-[#DFDAD0] bg-[#FAF9F6] hover:border-[#141413] text-left transition-colors"
            >
              <div className="micro-label">Hombres</div>
              <div className="font-display text-2xl font-bold text-[#141413] mt-1">
                {demographics.hombres}
              </div>
              <div className="text-[11px] text-[#5E5B53] mt-0.5">Filtrar segmento →</div>
            </button>

            <button
              type="button"
              onClick={() => onApplyPreset({ es_mama: true })}
              className="p-3 rounded-[5px] border border-[#ECC1B6] bg-[#FAEBE7] hover:border-[#141413] text-left transition-colors"
            >
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9E341F] font-semibold">
                Día de la Madre
              </div>
              <div className="font-display text-2xl font-bold text-[#141413] mt-1">
                {demographics.mamas} <span className="text-sm font-sans font-medium text-[#7D2A19]">mamás</span>
              </div>
              <div className="text-[11px] text-[#9E341F] mt-0.5">Preparar detalle →</div>
            </button>

            <button
              type="button"
              onClick={() => onApplyPreset({ es_papa: true })}
              className="p-3 rounded-[5px] border border-[#C1D4EB] bg-[#E8EFF8] hover:border-[#141413] text-left transition-colors"
            >
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#1E467A] font-semibold">
                Día del Padre
              </div>
              <div className="font-display text-2xl font-bold text-[#141413] mt-1">
                {demographics.papas} <span className="text-sm font-sans font-medium text-[#1E467A]">papás</span>
              </div>
              <div className="text-[11px] text-[#1E467A] mt-0.5">Preparar detalle →</div>
            </button>
          </div>
        </div>

        {/* 6-Month Renewal Ending Forecast */}
        <div className="lg:col-span-7 surface-card p-5 animate-reveal stagger-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <div className="micro-label">Proyección de Renovaciones</div>
              <h3 className="font-display text-xl font-semibold text-[#141413]">
                Créditos por finalizar (próximos 6 meses)
              </h3>
            </div>
            <span className="font-mono text-xs px-2.5 py-1 bg-[#F6F4EF] border border-[#DFDAD0] rounded-[4px] text-[#5E5B53]">
              Agenda de telemercadeo
            </span>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ending_forecast} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" vertical={false} />
                <XAxis
                  dataKey="label"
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
                    border: '1px solid #141413',
                    borderRadius: '4px',
                    color: '#F6F4EF',
                    fontFamily: 'IBM Plex Sans',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: string) => [
                    name === 'creditos' ? `${value} créditos` : formatCOP(Number(value)),
                    name === 'creditos' ? 'Terminan' : 'Valor',
                  ]}
                />
                <Bar dataKey="creditos" radius={[3, 3, 0, 0]} maxBarSize={44}>
                  {ending_forecast.map((entry, idx) => (
                    <Cell
                      key={entry.ym}
                      fill={idx === 0 ? '#C84B31' : idx === 1 ? '#A96B0A' : '#0F5C47'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Barrios Territorial Ranking */}
      <div className="surface-card p-5 animate-reveal stagger-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <div className="micro-label">Inteligencia Territorial</div>
            <h3 className="font-display text-xl font-semibold text-[#141413]">
              Barrios con mayor presencia de clientes
            </h3>
          </div>
          <button type="button" onClick={onGoToNewSale} className="btn-ink text-xs sm:text-sm">
            <Sparkles className="w-4 h-4" />
            <span>Registrar nueva venta</span>
          </button>
        </div>

        {top_barrios.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#5E5B53]">
            Aún no tienes ventas registradas. Registra tu primera venta para ver analítica por barrio.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {top_barrios.map((b, idx) => (
              <button
                key={b.barrio}
                type="button"
                onClick={() => onApplyPreset({ barrio: b.barrio })}
                className="surface-card-interactive p-3.5 text-left group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[#8C877B]">#{idx + 1}</span>
                  <MapPin className="w-3.5 h-3.5 text-[#0F5C47]" />
                </div>
                <div className="font-display text-lg font-semibold text-[#141413] mt-1 group-hover:text-[#0F5C47] transition-colors">
                  {b.barrio}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#141413]">
                    {b.clientes} {b.clientes === 1 ? 'cliente' : 'clientes'}
                  </span>
                  <span className="font-mono text-[#5E5B53]">{formatCOP(b.cartera)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
