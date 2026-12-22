import { BellRing, CalendarClock, Cake, ArrowUpRight, Wallet } from 'lucide-react';
import type { ClientFiltersState, DashboardData } from '../types';
import { AnimatedNumber } from './AnimatedNumber';

interface CommercialRadarBannerProps {
  radar: DashboardData['radar'];
  onApplyPreset: (partial: Partial<ClientFiltersState>) => void;
  onOpenClient: (clientId: number) => void;
}

export function CommercialRadarBanner({
  radar,
  onApplyPreset,
  onOpenClient,
}: CommercialRadarBannerProps) {
  const endingSoonCombined = [...radar.acaban_este_mes, ...radar.acaban_proximo_mes];

  return (
    <section className="surface-card-strong p-4 sm:p-5 mb-6 animate-reveal">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#EFECE4]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[5px] bg-[#141413] text-[#F6F4EF] flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="live-dot bg-[#C84B31]" />
              <span className="micro-label text-[#C84B31]">Radar Comercial en Vivo</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#141413] leading-tight">
              Oportunidades de renovación y cobro prioritario
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onApplyPreset({ acaba_pronto: 'soon' })}
          className="btn-terracotta text-xs sm:text-sm shrink-0 group"
        >
          <span>Telemercadeo de renovaciones ({endingSoonCombined.length})</span>
          <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </button>
      </div>

      {/* 4 Crisp Architectural Alert Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-4">
        {/* Finishing THIS month */}
        <button
          type="button"
          onClick={() => onApplyPreset({ acaba_pronto: 'current_month' })}
          className="text-left p-3.5 rounded-[5px] border border-[#E6C792] bg-[#FBF2DE] hover:border-[#141413] transition-all duration-200 hover:-translate-y-0.5 group"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#8A5404] font-semibold">
              Acaban en {radar.mes_actual_corto}
            </span>
            <CalendarClock className="w-4 h-4 text-[#A96B0A]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <AnimatedNumber
              value={radar.acaban_este_mes.length}
              className="font-display text-3xl font-bold text-[#141413]"
            />
            <span className="text-xs font-semibold text-[#8A5404] inline-flex items-center gap-0.5 group-hover:underline">
              Filtrar <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-xs text-[#6B5125] mt-1 truncate">
            {radar.acaban_este_mes.length > 0
              ? radar.acaban_este_mes.map((c) => c.nombre.split(' ')[0]).join(', ')
              : 'Sin vencimientos finales este mes'}
          </p>
        </button>

        {/* Finishing NEXT month */}
        <button
          type="button"
          onClick={() => onApplyPreset({ acaba_pronto: 'next_month' })}
          className="text-left p-3.5 rounded-[5px] border border-[#DFDAD0] bg-[#F6F4EF] hover:border-[#141413] transition-all duration-200 hover:-translate-y-0.5 group"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5E5B53] font-semibold">
              Acaban en {radar.proximo_mes_corto}
            </span>
            <CalendarClock className="w-4 h-4 text-[#141413]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <AnimatedNumber
              value={radar.acaban_proximo_mes.length}
              className="font-display text-3xl font-bold text-[#141413]"
            />
            <span className="text-xs font-semibold text-[#141413] inline-flex items-center gap-0.5 group-hover:underline">
              Anticipar <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-xs text-[#5E5B53] mt-1 truncate">
            {radar.acaban_proximo_mes.length > 0
              ? radar.acaban_proximo_mes.map((c) => c.nombre.split(' ')[0]).join(', ')
              : 'Sin vencimientos el próximo mes'}
          </p>
        </button>

        {/* Paying TODAY */}
        <button
          type="button"
          onClick={() => onApplyPreset({ paga_hoy: true })}
          className="text-left p-3.5 rounded-[5px] border border-[#B2D8CB] bg-[#E5F1ED] hover:border-[#141413] transition-all duration-200 hover:-translate-y-0.5 group"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#0F5C47] font-semibold">
              Pagan hoy
            </span>
            <Wallet className="w-4 h-4 text-[#0F5C47]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <AnimatedNumber
              value={radar.pagan_hoy.length}
              className="font-display text-3xl font-bold text-[#141413]"
            />
            <span className="text-xs font-semibold text-[#0F5C47] inline-flex items-center gap-0.5 group-hover:underline">
              Cobrar <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-xs text-[#194C3D] mt-1 truncate">
            {radar.pagan_hoy.length > 0
              ? radar.pagan_hoy.map((c) => c.nombre.split(' ')[0]).join(', ')
              : 'Sin cuotas programadas para hoy'}
          </p>
        </button>

        {/* Birthdays this month */}
        <button
          type="button"
          onClick={() => onApplyPreset({ cumple_mes: 'current' })}
          className="text-left p-3.5 rounded-[5px] border border-[#ECC1B6] bg-[#FAEBE7] hover:border-[#141413] transition-all duration-200 hover:-translate-y-0.5 group"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9E341F] font-semibold">
              Cumpleaños {radar.mes_actual_corto}
            </span>
            <Cake className="w-4 h-4 text-[#C84B31]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <AnimatedNumber
              value={radar.cumplen_este_mes.length}
              className="font-display text-3xl font-bold text-[#141413]"
            />
            <span className="text-xs font-semibold text-[#9E341F] inline-flex items-center gap-0.5 group-hover:underline">
              {radar.cumplen_hoy.length > 0 ? `${radar.cumplen_hoy.length} hoy` : 'Ver lista'}{' '}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-xs text-[#7D2A19] mt-1 truncate">
            {radar.cumplen_este_mes.length > 0
              ? radar.cumplen_este_mes.map((c) => c.nombre.split(' ')[0]).join(', ')
              : 'Sin cumpleaños este mes'}
          </p>
        </button>
      </div>

      {/* Quick clickable renewal ribbon */}
      {endingSoonCombined.length > 0 && (
        <div className="mt-3.5 pt-3 border-t border-[#EFECE4] flex flex-wrap items-center gap-2">
          <span className="micro-label mr-1">Por terminar crédito:</span>
          {endingSoonCombined.slice(0, 6).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onOpenClient(c.id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-[4px] bg-[#FFFFFF] border border-[#DFDAD0] hover:border-[#141413] hover:bg-[#F6F4EF] transition-colors"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${c.acaba_este_mes ? 'bg-[#C84B31]' : 'bg-[#A96B0A]'}`}
              />
              <span className="font-semibold text-[#141413]">{c.nombre}</span>
              <span className="text-[#5E5B53]">· {c.barrio}</span>
              <span className="font-mono text-[10px] text-[#8C877B]">
                ({c.acaba_este_mes ? radar.mes_actual_corto : radar.proximo_mes_corto})
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
