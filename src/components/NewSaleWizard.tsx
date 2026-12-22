import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Trash2,
  UserPlus,
  CreditCard,
  UserCheck,
  BookUser,
  Banknote,
  ChevronDown,
} from 'lucide-react';
import type { ClientItem } from '../types';
import { apiFetch, formatCOP, formatShortDate } from '../lib/api';

interface NewSaleWizardProps {
  barrios: Array<{ id: number; nombre: string }>;
  existingClients: ClientItem[];
  onComplete: (clientId: number) => void;
  onCancel: () => void;
}

const STEPS = [
  { id: 1, title: 'Cliente', icon: UserPlus },
  { id: 2, title: 'Crédito y Cuotas', icon: CreditCard },
  { id: 3, title: 'Codeudores', icon: UserCheck },
  { id: 4, title: 'Referencias', icon: BookUser },
];

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function estimateEndDate(fechaInicio: string, numCuotas: number, diaPago: number): string {
  const parts = fechaInicio.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const [y, m] = parts;
  const totalMonths = m - 1 + Math.max(1, numCuotas);
  const newY = y + Math.floor(totalMonths / 12);
  const newM = ((totalMonths % 12) + 12) % 12;
  const maxD = new Date(newY, newM + 1, 0).getDate();
  const d = Math.min(Math.max(1, diaPago), maxD);
  return `${newY}-${String(newM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function NewSaleWizard({
  barrios,
  existingClients,
  onComplete,
  onCancel,
}: NewSaleWizardProps) {
  const [saleType, setSaleType] = useState<'credito' | 'contado'>('credito');
  const [showOptionalContado, setShowOptionalContado] = useState(false);
  const [step, setStep] = useState(1);
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [selectedExistingId, setSelectedExistingId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Quick Cash Sale ("Contado") form — only 4 core fields required/highlighted + optional extras
  const [contado, setContado] = useState({
    nombre: '',
    telefono: '',
    correo: '',
    barrio: '',
    producto: '',
    valor_venta: '',
    fecha_nacimiento: '',
    genero: 'Femenino' as 'Femenino' | 'Masculino' | 'Otro',
    es_mama: false,
    es_papa: false,
  });

  // Step 1: Client
  const [client, setClient] = useState({
    nombre: '',
    documento: '',
    telefono: '',
    fecha_nacimiento: '',
    correo: '',
    barrio: '',
    direccion: '',
    genero: 'Femenino' as 'Femenino' | 'Masculino' | 'Otro',
    es_mama: false,
    es_papa: false,
    notas: '',
  });

  // Step 2: Credit
  const initDate = todayISO();
  const [credit, setCredit] = useState({
    producto: '',
    valor_credito: '1200000',
    numero_cuotas: '6',
    cuota_mensual: '200000',
    custom_cuota: false,
    fecha_inicio: initDate,
    dia_pago: String(new Date().getDate()),
    abono_inicial: '0',
    fecha_proximo_compromiso: '',
    notas: '',
  });

  // Step 3: Codeudores (exact same personal fields as client)
  const [codeudores, setCodeudores] = useState([
    {
      nombre: '',
      documento: '',
      telefono: '',
      fecha_nacimiento: '',
      correo: '',
      barrio: '',
      genero: 'Femenino' as 'Femenino' | 'Masculino' | 'Otro',
      es_mama: false,
      es_papa: false,
      notas: '',
    },
  ]);

  // Step 4: Referencias (nombre y teléfono + parentesco)
  const [referencias, setReferencias] = useState([
    { nombre: '', telefono: '', parentesco: 'Familiar' },
    { nombre: '', telefono: '', parentesco: 'Personal' },
  ]);

  const computedCuota = useMemo(() => {
    if (credit.custom_cuota) return Number(credit.cuota_mensual) || 0;
    const val = Number(credit.valor_credito) || 0;
    const n = Math.max(1, Number(credit.numero_cuotas) || 1);
    return Math.round(val / n);
  }, [credit.valor_credito, credit.numero_cuotas, credit.cuota_mensual, credit.custom_cuota]);

  const estimatedEnd = useMemo(
    () =>
      estimateEndDate(
        credit.fecha_inicio,
        Number(credit.numero_cuotas) || 1,
        Number(credit.dia_pago) || 1
      ),
    [credit.fecha_inicio, credit.numero_cuotas, credit.dia_pago]
  );

  const validateStep = (s: number): boolean => {
    setError('');
    if (s === 1) {
      if (mode === 'existing') {
        if (!selectedExistingId) {
          setError('Selecciona el cliente existente para renovar su crédito.');
          return false;
        }
      } else {
        if (!client.nombre.trim() || !client.telefono.trim() || !client.barrio.trim()) {
          setError('Completa al menos nombre, teléfono y barrio del cliente.');
          return false;
        }
      }
    }
    if (s === 2) {
      if (Number(credit.valor_credito) <= 0 || Number(credit.numero_cuotas) <= 0) {
        setError('Ingresa un valor del crédito y número de cuotas válidos.');
        return false;
      }
    }
    return true;
  };

  const goNext = () => {
    if (validateStep(step)) setStep((s) => Math.min(4, s + 1));
  };

  const handleSubmitContado = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!contado.nombre.trim() || !contado.telefono.trim() || !contado.barrio.trim()) {
      setError('Nombre, teléfono y barrio son obligatorios para registrar la venta de contado.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ client_id: number }>('/api/clients/sale', {
        method: 'POST',
        body: JSON.stringify({
          tipo_venta: 'contado',
          client: {
            nombre: contado.nombre,
            telefono: contado.telefono,
            correo: contado.correo,
            barrio: contado.barrio,
            fecha_nacimiento: contado.fecha_nacimiento,
            genero: contado.genero,
            es_mama: contado.es_mama,
            es_papa: contado.es_papa,
          },
          credit: {
            producto: contado.producto.trim() || 'Venta de Contado',
            valor_credito: Number(contado.valor_venta) || 0,
            fecha_inicio: todayISO(),
          },
        }),
      });
      onComplete(res.client_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la venta de contado.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (!validateStep(1) || !validateStep(2)) return;
    setSubmitting(true);
    setError('');
    try {
      const cleanCodeudores = codeudores.filter((cd) => cd.nombre.trim() && cd.telefono.trim());
      const cleanReferencias = referencias.filter((r) => r.nombre.trim() && r.telefono.trim());

      const res = await apiFetch<{ client_id: number }>('/api/clients/sale', {
        method: 'POST',
        body: JSON.stringify({
          tipo_venta: 'credito',
          existing_client_id: mode === 'existing' ? Number(selectedExistingId) : undefined,
          client: mode === 'new' ? client : undefined,
          credit: {
            producto: credit.producto.trim() || 'Crédito Comercial',
            valor_credito: Number(credit.valor_credito),
            numero_cuotas: Number(credit.numero_cuotas),
            cuota_mensual: computedCuota,
            fecha_inicio: credit.fecha_inicio,
            dia_pago: Number(credit.dia_pago),
            abono_inicial: Number(credit.abono_inicial) || 0,
            fecha_proximo_compromiso: credit.fecha_proximo_compromiso,
            notas: credit.notas,
          },
          codeudores: cleanCodeudores,
          referencias: cleanReferencias,
        }),
      });
      onComplete(res.client_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la venta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="micro-label">Registro Integral de Venta</div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
            {saleType === 'contado' ? 'Nueva Venta de Contado' : 'Nueva Venta a Crédito'}
          </h2>
        </div>
        <button type="button" onClick={onCancel} className="btn-ghost text-xs self-start sm:self-auto">
          Cancelar y volver
        </button>
      </div>

      {/* Mode Switcher: Crédito vs Contado */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setSaleType('credito');
            setError('');
          }}
          className={`p-4 rounded-[6px] border text-left transition-all duration-200 flex items-start gap-3 cursor-pointer ${
            saleType === 'credito'
              ? 'bg-[#141413] text-[#F6F4EF] border-[#141413] shadow-[3px_3px_0_0_#0F5C47]'
              : 'bg-white text-[#141413] border-[#DFDAD0] hover:border-[#141413]'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-[5px] flex items-center justify-center shrink-0 ${
              saleType === 'credito' ? 'bg-[#0F5C47] text-white' : 'bg-[#F6F4EF] text-[#141413]'
            }`}
          >
            <CreditCard className="w-4 h-4" />
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] opacity-75">
              4 Pasos Completos
            </div>
            <div className="font-display text-lg font-semibold leading-tight mt-0.5">
              Venta a Crédito
            </div>
            <div className="text-xs opacity-80 mt-0.5">
              Cliente, cuotas mensuales, codeudores y referencias.
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSaleType('contado');
            setError('');
          }}
          className={`p-4 rounded-[6px] border text-left transition-all duration-200 flex items-start gap-3 cursor-pointer ${
            saleType === 'contado'
              ? 'bg-[#0F5C47] text-white border-[#141413] shadow-[3px_3px_0_0_#141413]'
              : 'bg-white text-[#141413] border-[#DFDAD0] hover:border-[#141413]'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-[5px] flex items-center justify-center shrink-0 ${
              saleType === 'contado' ? 'bg-[#141413] text-[#5CD6B0]' : 'bg-[#E5F1ED] text-[#0F5C47]'
            }`}
          >
            <Banknote className="w-4 h-4" />
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] opacity-80">
              Registro Express · 1 Paso
            </div>
            <div className="font-display text-lg font-semibold leading-tight mt-0.5">
              Venta de Contado
            </div>
            <div className="text-xs opacity-85 mt-0.5">
              Solo nombre, teléfono, correo y barrio. Sin cuotas ni codeudores.
            </div>
          </div>
        </button>
      </div>

      <datalist id="wizard-barrios">
        {barrios.map((b) => (
          <option key={b.id} value={b.nombre} />
        ))}
      </datalist>

      {error && (
        <div className="p-3.5 bg-[#FAEBE7] border border-[#C84B31] rounded-[5px] text-sm text-[#9B2F1A] font-medium">
          {error}
        </div>
      )}

      {/* EXPRESS FORM: VENTA DE CONTADO */}
      {saleType === 'contado' ? (
        <form onSubmit={handleSubmitContado} className="surface-card-strong p-5 sm:p-6 space-y-5 animate-reveal">
          <div className="pb-3.5 border-b border-[#EFECE4]">
            <h3 className="font-display text-xl font-semibold text-[#141413]">
              Datos del Cliente (Contado)
            </h3>
            <p className="text-xs text-[#5E5B53] mt-0.5">
              Ingresa los 4 datos esenciales para agregar al cliente a tu base de telemercadeo por barrio.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block micro-label mb-1">Nombre del cliente *</label>
              <input
                required
                className="field-input"
                placeholder="Ej. Carolina Restrepo"
                value={contado.nombre}
                onChange={(e) => setContado({ ...contado, nombre: e.target.value })}
              />
            </div>

            <div>
              <label className="block micro-label mb-1">Teléfono / WhatsApp *</label>
              <input
                required
                className="field-input font-mono"
                placeholder="Ej. 3104567890"
                value={contado.telefono}
                onChange={(e) => setContado({ ...contado, telefono: e.target.value })}
              />
            </div>

            <div>
              <label className="block micro-label mb-1">Correo electrónico</label>
              <input
                type="email"
                className="field-input"
                placeholder="cliente@correo.com"
                value={contado.correo}
                onChange={(e) => setContado({ ...contado, correo: e.target.value })}
              />
            </div>

            <div>
              <label className="block micro-label mb-1">Barrio *</label>
              <input
                required
                list="wizard-barrios"
                className="field-input"
                placeholder="Ej. Andalucía"
                value={contado.barrio}
                onChange={(e) => setContado({ ...contado, barrio: e.target.value })}
              />
            </div>
          </div>

          {/* Optional collapsible enrichment for birthdays/moms/dads/amount */}
          <div className="border-t border-[#EFECE4] pt-3">
            <button
              type="button"
              onClick={() => setShowOptionalContado(!showOptionalContado)}
              className="text-xs font-semibold text-[#5E5B53] hover:text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${showOptionalContado ? 'rotate-180' : ''}`}
              />
              <span>
                {showOptionalContado
                  ? 'Ocultar datos opcionales'
                  : 'Añadir datos opcionales (valor venta, cumpleaños, mamá/papá)'}
              </span>
            </button>

            {showOptionalContado && (
              <div className="mt-3 p-4 bg-[#FAF9F6] border border-[#DFDAD0] rounded-[5px] space-y-3.5 animate-reveal">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Producto (opcional)</label>
                    <input
                      className="field-input"
                      placeholder="Ej. Electrodoméstico / Accesorios"
                      value={contado.producto}
                      onChange={(e) => setContado({ ...contado, producto: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Valor pagado COP (opcional)</label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      className="field-input font-mono"
                      placeholder="Ej. 350000"
                      value={contado.valor_venta}
                      onChange={(e) => setContado({ ...contado, valor_venta: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Fecha de nacimiento</label>
                    <input
                      type="date"
                      className="field-input"
                      value={contado.fecha_nacimiento}
                      onChange={(e) => setContado({ ...contado, fecha_nacimiento: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Género</label>
                    <select
                      className="field-input"
                      value={contado.genero}
                      onChange={(e) =>
                        setContado({
                          ...contado,
                          genero: e.target.value as 'Femenino' | 'Masculino' | 'Otro',
                        })
                      }
                    >
                      <option value="Femenino">Femenino (Mujer)</option>
                      <option value="Masculino">Masculino (Hombre)</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-5">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={contado.es_mama}
                      onChange={(e) => setContado({ ...contado, es_mama: e.target.checked })}
                      className="w-4 h-4 accent-[#C84B31]"
                    />
                    Es Mamá
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={contado.es_papa}
                      onChange={(e) => setContado({ ...contado, es_papa: e.target.checked })}
                      className="w-4 h-4 accent-[#141413]"
                    />
                    Es Papá
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#EFECE4] flex items-center justify-end gap-2">
            <button type="button" onClick={onCancel} className="btn-ghost text-sm">
              Cancelar
            </button>
            <button type="submit" disabled={submitting} className="btn-emerald text-sm">
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Guardando...' : 'Guardar venta de contado'}</span>
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* Architectural Stepper Rail */}
          <div className="surface-card p-3 sm:p-4">
            <div className="grid grid-cols-4 gap-2">
              {STEPS.map((s) => {
                const Icon = s.icon;
                const isCurrent = step === s.id;
                const isDone = step > s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (s.id < step || validateStep(step)) setStep(s.id);
                    }}
                    className={`p-2.5 rounded-[5px] border text-left transition-all duration-200 flex items-center gap-2.5 ${
                      isCurrent
                        ? 'bg-[#141413] text-[#F6F4EF] border-[#141413] shadow-[2px_2px_0_0_#0F5C47]'
                        : isDone
                          ? 'bg-[#E5F1ED] text-[#0F5C47] border-[#0F5C47]'
                          : 'bg-[#FAF9F6] text-[#5E5B53] border-[#DFDAD0]'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-[4px] flex items-center justify-center shrink-0 ${
                        isCurrent ? 'bg-[#0F5C47] text-white' : isDone ? 'bg-[#0F5C47] text-white' : 'bg-[#EFECE4]'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                    </div>
                    <div className="min-w-0 hidden sm:block">
                      <div className="font-mono text-[10px] opacity-75">PASO 0{s.id}</div>
                      <div className="text-xs font-semibold truncate">{s.title}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step Content */}
          <div className="surface-card-strong p-5 sm:p-6">

        {/* STEP 1: CLIENTE */}
        {step === 1 && (
          <div className="space-y-5 animate-reveal">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE4]">
              <div>
                <h3 className="font-display text-xl font-semibold">1. Datos del Cliente</h3>
                <p className="text-xs text-[#5E5B53] mt-0.5">
                  Registra un cliente nuevo o selecciona uno existente para renovación.
                </p>
              </div>
              <div className="inline-flex rounded-[5px] border border-[#141413] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMode('new')}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mode === 'new' ? 'bg-[#141413] text-[#F6F4EF]' : 'bg-white text-[#141413]'
                  }`}
                >
                  Cliente nuevo
                </button>
                <button
                  type="button"
                  onClick={() => setMode('existing')}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mode === 'existing' ? 'bg-[#141413] text-[#F6F4EF]' : 'bg-white text-[#141413]'
                  }`}
                >
                  Renovación existente
                </button>
              </div>
            </div>

            {mode === 'existing' ? (
              <div>
                <label className="block micro-label mb-1.5">Selecciona el cliente de tu cartera</label>
                <select
                  className="field-input"
                  value={selectedExistingId}
                  onChange={(e) => setSelectedExistingId(e.target.value)}
                >
                  <option value="">— Elegir cliente —</option>
                  {existingClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} · {c.barrio} · {c.telefono}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block micro-label mb-1">Nombre completo *</label>
                    <input
                      className="field-input"
                      placeholder="Ej. Laura Sofía Martínez"
                      value={client.nombre}
                      onChange={(e) => setClient({ ...client, nombre: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block micro-label mb-1">Teléfono / WhatsApp *</label>
                    <input
                      className="field-input font-mono"
                      placeholder="Ej. 3104567890"
                      value={client.telefono}
                      onChange={(e) => setClient({ ...client, telefono: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block micro-label mb-1">Barrio *</label>
                    <input
                      list="wizard-barrios"
                      className="field-input"
                      placeholder="Ej. Andalucía (autocompleta existentes)"
                      value={client.barrio}
                      onChange={(e) => setClient({ ...client, barrio: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block micro-label mb-1">Fecha de nacimiento</label>
                    <input
                      type="date"
                      className="field-input"
                      value={client.fecha_nacimiento}
                      onChange={(e) => setClient({ ...client, fecha_nacimiento: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block micro-label mb-1">Correo electrónico</label>
                    <input
                      type="email"
                      className="field-input"
                      placeholder="cliente@correo.com"
                      value={client.correo}
                      onChange={(e) => setClient({ ...client, correo: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block micro-label mb-1">Cédula / Documento (opcional)</label>
                    <input
                      className="field-input font-mono"
                      placeholder="Ej. 1037654321"
                      value={client.documento}
                      onChange={(e) => setClient({ ...client, documento: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block micro-label mb-1">Género</label>
                    <select
                      className="field-input"
                      value={client.genero}
                      onChange={(e) =>
                        setClient({
                          ...client,
                          genero: e.target.value as 'Femenino' | 'Masculino' | 'Otro',
                        })
                      }
                    >
                      <option value="Femenino">Femenino (Mujer)</option>
                      <option value="Masculino">Masculino (Hombre)</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                  <div>
                    <label className="block micro-label mb-1">Dirección (opcional)</label>
                    <input
                      className="field-input"
                      placeholder="Ej. Cra 49 # 105-22"
                      value={client.direccion}
                      onChange={(e) => setClient({ ...client, direccion: e.target.value })}
                    />
                  </div>
                </div>

                {/* Mother / Father toggles */}
                <div className="p-3.5 bg-[#F6F4EF] border border-[#DFDAD0] rounded-[5px] flex flex-wrap items-center gap-6">
                  <span className="micro-label">Segmentación fechas especiales:</span>
                  <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={client.es_mama}
                      onChange={(e) => setClient({ ...client, es_mama: e.target.checked })}
                      className="w-4 h-4 accent-[#C84B31]"
                    />
                    Es Mamá (Día de la Madre)
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={client.es_papa}
                      onChange={(e) => setClient({ ...client, es_papa: e.target.checked })}
                      className="w-4 h-4 accent-[#141413]"
                    />
                    Es Papá (Día del Padre)
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: CRÉDITO Y CUOTAS */}
        {step === 2 && (
          <div className="space-y-5 animate-reveal">
            <div className="pb-4 border-b border-[#EFECE4]">
              <h3 className="font-display text-xl font-semibold">2. Condiciones del Crédito</h3>
              <p className="text-xs text-[#5E5B53] mt-0.5">
                Se define una cuota fija mensual que el cliente puede ir abonando en uno o varios pagos durante el mes.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block micro-label mb-1">Producto o concepto de la venta</label>
                <input
                  className="field-input"
                  placeholder="Ej. Juego de alcoba / Electrodoméstico / Crédito consumo"
                  value={credit.producto}
                  onChange={(e) => setCredit({ ...credit, producto: e.target.value })}
                />
              </div>

              <div>
                <label className="block micro-label mb-1">Valor total del crédito (COP) *</label>
                <input
                  type="number"
                  min="10000"
                  step="10000"
                  className="field-input font-mono"
                  value={credit.valor_credito}
                  onChange={(e) => setCredit({ ...credit, valor_credito: e.target.value })}
                />
              </div>

              <div>
                <label className="block micro-label mb-1">Número de cuotas mensuales *</label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  className="field-input font-mono"
                  value={credit.numero_cuotas}
                  onChange={(e) => setCredit({ ...credit, numero_cuotas: e.target.value })}
                />
              </div>

              <div>
                <label className="block micro-label mb-1">Cuota fija mensual</label>
                <input
                  type="number"
                  className="field-input font-mono"
                  value={credit.custom_cuota ? credit.cuota_mensual : computedCuota}
                  onChange={(e) =>
                    setCredit({ ...credit, cuota_mensual: e.target.value, custom_cuota: true })
                  }
                />
                <span className="text-[11px] text-[#5E5B53]">
                  Auto-calculada; puedes ajustarla si incluye financiación.
                </span>
              </div>

              <div>
                <label className="block micro-label mb-1">Día de pago de cada mes (1-31)</label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  className="field-input font-mono"
                  value={credit.dia_pago}
                  onChange={(e) => setCredit({ ...credit, dia_pago: e.target.value })}
                />
              </div>

              <div>
                <label className="block micro-label mb-1">Fecha de la venta / inicio</label>
                <input
                  type="date"
                  className="field-input"
                  value={credit.fecha_inicio}
                  onChange={(e) => setCredit({ ...credit, fecha_inicio: e.target.value })}
                />
              </div>

              <div>
                <label className="block micro-label mb-1">Abono inicial hoy (opcional)</label>
                <input
                  type="number"
                  min="0"
                  step="10000"
                  className="field-input font-mono"
                  value={credit.abono_inicial}
                  onChange={(e) => setCredit({ ...credit, abono_inicial: e.target.value })}
                />
              </div>
            </div>

            {/* Live End-of-Credit Preview */}
            <div className="p-4 bg-[#141413] text-[#F6F4EF] rounded-[5px] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9A9589]">
                  Cuota mensual fija
                </div>
                <div className="font-display text-2xl font-semibold text-[#5CD6B0] mt-0.5">
                  {formatCOP(computedCuota)}
                </div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9A9589]">
                  Plazo pactado
                </div>
                <div className="font-display text-2xl font-semibold mt-0.5">
                  {credit.numero_cuotas} meses
                </div>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9A9589]">
                  Finalización estimada (Alerta Radar)
                </div>
                <div className="font-display text-xl font-semibold text-[#F4A08E] mt-1">
                  {formatShortDate(estimatedEnd)}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: CODEUDORES */}
        {step === 3 && (
          <div className="space-y-4 animate-reveal">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EFECE4]">
              <div>
                <h3 className="font-display text-xl font-semibold">3. Codeudores (Sección Independiente)</h3>
                <p className="text-xs text-[#5E5B53] mt-0.5">
                  Llena los mismos datos del cliente para guardar al codeudor en su propio módulo de prospección.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setCodeudores([
                    ...codeudores,
                    {
                      nombre: '',
                      documento: '',
                      telefono: '',
                      fecha_nacimiento: '',
                      correo: '',
                      barrio: '',
                      genero: 'Femenino',
                      es_mama: false,
                      es_papa: false,
                      notas: '',
                    },
                  ])
                }
                className="btn-paper text-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Añadir otro codeudor
              </button>
            </div>

            {codeudores.map((cd, idx) => (
              <div key={idx} className="p-4 bg-[#FAF9F6] border border-[#DFDAD0] rounded-[5px] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="micro-label">Codeudor #{idx + 1}</span>
                  {codeudores.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setCodeudores(codeudores.filter((_, i) => i !== idx))}
                      className="text-xs text-[#C84B31] hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Quitar
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Nombre completo</label>
                    <input
                      className="field-input"
                      placeholder="Nombre del codeudor"
                      value={cd.nombre}
                      onChange={(e) => {
                        const copy = [...codeudores];
                        copy[idx].nombre = e.target.value;
                        setCodeudores(copy);
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Teléfono</label>
                    <input
                      className="field-input font-mono"
                      placeholder="3001234567"
                      value={cd.telefono}
                      onChange={(e) => {
                        const copy = [...codeudores];
                        copy[idx].telefono = e.target.value;
                        setCodeudores(copy);
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Fecha de nacimiento</label>
                    <input
                      type="date"
                      className="field-input"
                      value={cd.fecha_nacimiento}
                      onChange={(e) => {
                        const copy = [...codeudores];
                        copy[idx].fecha_nacimiento = e.target.value;
                        setCodeudores(copy);
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Correo electrónico</label>
                    <input
                      type="email"
                      className="field-input"
                      placeholder="codeudor@correo.com"
                      value={cd.correo}
                      onChange={(e) => {
                        const copy = [...codeudores];
                        copy[idx].correo = e.target.value;
                        setCodeudores(copy);
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Barrio</label>
                    <input
                      list="wizard-barrios"
                      className="field-input"
                      placeholder="Ej. Andalucía"
                      value={cd.barrio}
                      onChange={(e) => {
                        const copy = [...codeudores];
                        copy[idx].barrio = e.target.value;
                        setCodeudores(copy);
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Género</label>
                    <select
                      className="field-input"
                      value={cd.genero}
                      onChange={(e) => {
                        const copy = [...codeudores];
                        copy[idx].genero = e.target.value as 'Femenino' | 'Masculino' | 'Otro';
                        setCodeudores(copy);
                      }}
                    >
                      <option value="Femenino">Femenino</option>
                      <option value="Masculino">Masculino</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cd.es_mama}
                      onChange={(e) => {
                        const copy = [...codeudores];
                        copy[idx].es_mama = e.target.checked;
                        setCodeudores(copy);
                      }}
                      className="w-4 h-4 accent-[#C84B31]"
                    />
                    Es Mamá
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cd.es_papa}
                      onChange={(e) => {
                        const copy = [...codeudores];
                        copy[idx].es_papa = e.target.checked;
                        setCodeudores(copy);
                      }}
                      className="w-4 h-4 accent-[#141413]"
                    />
                    Es Papá
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* STEP 4: REFERENCIAS */}
        {step === 4 && (
          <div className="space-y-4 animate-reveal">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EFECE4]">
              <div>
                <h3 className="font-display text-xl font-semibold">4. Referencias (Nombre y Teléfono)</h3>
                <p className="text-xs text-[#5E5B53] mt-0.5">
                  Registra las referencias personales o familiares asociadas a esta venta.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setReferencias([...referencias, { nombre: '', telefono: '', parentesco: 'Personal' }])
                }
                className="btn-paper text-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Añadir referencia
              </button>
            </div>

            <div className="space-y-3">
              {referencias.map((ref, idx) => (
                <div
                  key={idx}
                  className="p-3.5 bg-[#FAF9F6] border border-[#DFDAD0] rounded-[5px] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-semibold mb-1">Nombre completo</label>
                    <input
                      className="field-input"
                      placeholder="Nombre de la referencia"
                      value={ref.nombre}
                      onChange={(e) => {
                        const copy = [...referencias];
                        copy[idx].nombre = e.target.value;
                        setReferencias(copy);
                      }}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-semibold mb-1">Teléfono</label>
                    <input
                      className="field-input font-mono"
                      placeholder="3009876543"
                      value={ref.telefono}
                      onChange={(e) => {
                        const copy = [...referencias];
                        copy[idx].telefono = e.target.value;
                        setReferencias(copy);
                      }}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Relación</label>
                    <input
                      className="field-input"
                      placeholder="Familiar"
                      value={ref.parentesco}
                      onChange={(e) => {
                        const copy = [...referencias];
                        copy[idx].parentesco = e.target.value;
                        setReferencias(copy);
                      }}
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    {referencias.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setReferencias(referencias.filter((_, i) => i !== idx))}
                        className="p-2 text-[#C84B31] hover:bg-[#FAEBE7] rounded-[4px]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer Wizard Controls */}
        <div className="mt-7 pt-5 border-t border-[#EFECE4] flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="btn-paper text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> Anterior
          </button>

          {step < 4 ? (
            <button type="button" onClick={goNext} className="btn-ink text-sm group">
              <span>Continuar</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="btn-emerald text-sm"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Guardando venta...' : 'Finalizar y guardar venta'}</span>
            </button>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
