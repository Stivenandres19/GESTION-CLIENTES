export type UserRole = 'admin' | 'asesor';

export interface User {
  id: number;
  nombre: string;
  email: string;
  telefono: string;
  zona: string;
  role: UserRole;
  activo: boolean;
  plan_tipo?: 'prueba' | 'pago';
  fecha_fin_prueba?: string;
  days_left?: number | null;
  trial_expired?: boolean;
}

export interface Installment {
  id: number;
  credit_id: number;
  numero_cuota: number;
  fecha_vencimiento: string;
  monto_esperado: number;
  monto_pagado: number;
  estado: 'pendiente' | 'parcial' | 'pagada';
}

export interface Payment {
  id: number;
  credit_id: number;
  installment_id: number | null;
  monto: number;
  fecha_pago: string;
  metodo: string;
  notas: string;
  created_at: string;
}

export interface EnrichedCredit {
  id: number;
  client_id: number;
  tipo_venta?: 'credito' | 'contado';
  producto: string;
  valor_credito: number;
  numero_cuotas: number;
  cuota_mensual: number;
  fecha_inicio: string;
  dia_pago: number;
  fecha_fin_estimada: string;
  fecha_proximo_compromiso: string;
  estado: 'activo' | 'finalizado' | 'mora';
  notas: string;
  total_esperado: number;
  total_pagado: number;
  saldo_pendiente: number;
  cuotas_pagadas: number;
  cuotas_restantes: number;
  proxima_cuota: Installment | null;
  overdue_count: number;
  en_mora: boolean;
  paga_hoy: boolean;
  motivo_pago_hoy: string | null;
  acaba_este_mes: boolean;
  acaba_proximo_mes: boolean;
  installments?: Installment[];
  payments?: Payment[];
}

export interface ClientItem {
  id: number;
  nombre: string;
  documento: string;
  telefono: string;
  fecha_nacimiento: string;
  correo: string;
  barrio: string;
  barrio_normalizado: string;
  direccion: string;
  genero: 'Femenino' | 'Masculino' | 'Otro';
  es_mama: boolean;
  es_papa: boolean;
  notas: string;
  origen: string;
  ultimo_contacto: string | null;
  created_at: string;
  birth_month: string;
  cumple_este_mes: boolean;
  cumple_hoy: boolean;
  credits_count: number;
  active_credits_count: number;
  primary_credit: EnrichedCredit | null;
  es_contado?: boolean;
  total_saldo_pendiente: number;
  paga_hoy: boolean;
  motivo_pago_hoy: string | null;
  en_mora: boolean;
  acaba_este_mes: boolean;
  acaba_proximo_mes: boolean;
  acaba_pronto: boolean;
  codeudores_count: number;
  referencias_count: number;
}

export interface ClientSummary {
  total: number;
  mujeres: number;
  hombres: number;
  otros: number;
  mamas: number;
  papas: number;
  pagan_hoy: number;
  acaban_este_mes: number;
  acaban_proximo_mes: number;
  cumplen_este_mes: number;
  saldo_pendiente: number;
}

export interface CodeudorItem {
  id: number;
  client_id: number | null;
  credit_id: number | null;
  nombre: string;
  documento: string;
  telefono: string;
  fecha_nacimiento: string;
  correo: string;
  barrio: string;
  barrio_normalizado: string;
  genero: 'Femenino' | 'Masculino' | 'Otro';
  es_mama: boolean;
  es_papa: boolean;
  estado_prospeccion: 'pendiente' | 'contactado' | 'interesado' | 'convertido';
  converted_client_id: number | null;
  notas: string;
  created_at: string;
  client_nombre?: string | null;
  client_telefono?: string | null;
  client_barrio?: string | null;
  cumple_este_mes: boolean;
  cumple_hoy: boolean;
}

export interface ReferenciaItem {
  id: number;
  client_id: number;
  credit_id: number | null;
  nombre: string;
  telefono: string;
  parentesco: string;
  created_at: string;
  client_nombre: string;
  client_telefono: string;
  client_barrio: string;
}

export interface DashboardData {
  radar: {
    mes_actual_label: string;
    proximo_mes_label: string;
    mes_actual_corto: string;
    proximo_mes_corto: string;
    acaban_este_mes: ClientItem[];
    acaban_proximo_mes: ClientItem[];
    pagan_hoy: ClientItem[];
    cumplen_este_mes: ClientItem[];
    cumplen_hoy: ClientItem[];
  };
  kpis: {
    total_clients: number;
    active_credits: number;
    total_placed: number;
    total_collected: number;
    saldo_pendiente: number;
    codeudores_total: number;
    codeudores_prospects: number;
    referencias_total: number;
  };
  demographics: {
    mujeres: number;
    hombres: number;
    otros: number;
    mamas: number;
    papas: number;
  };
  top_barrios: Array<{ barrio: string; clientes: number; cartera: number }>;
  ending_forecast: Array<{ ym: string; label: string; month_name: string; creditos: number; valor: number }>;
  barrios: Array<{ id: number; nombre: string; nombre_normalizado: string }>;
}

export interface AdvisorTenant {
  id: number;
  nombre: string;
  email: string;
  telefono: string;
  zona: string;
  activo: boolean;
  plan_tipo?: 'prueba' | 'pago';
  fecha_fin_prueba?: string;
  days_left?: number | null;
  trial_expired?: boolean;
  created_at: string;
  metrics: {
    clients: number;
    active_credits: number;
    portfolio_value: number;
    total_collected: number;
    codeudores: number;
    ending_soon: number;
  };
}

export interface AdminOverview {
  totals: {
    advisors: number;
    active_advisors: number;
    trial_advisors?: number;
    paid_advisors?: number;
    clients: number;
    active_credits: number;
    portfolio_value: number;
    total_collected: number;
    codeudores: number;
    ending_soon: number;
  };
  advisors: AdvisorTenant[];
  analytics: {
    gender: Array<{ genero: string; count: number }>;
    mamas: number;
    papas: number;
    top_barrios: Array<{ barrio: string; clientes: number }>;
  };
}

export interface ClientFiltersState {
  search: string;
  barrio: string;
  cumple_mes: string;
  genero: string;
  es_mama: boolean;
  es_papa: boolean;
  paga_hoy: boolean;
  acaba_pronto: string;
  estado_credito: string;
}
