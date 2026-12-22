const TOKEN_KEY = 'sg_gestion_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const errMsg = (data as { error?: string })?.error || `Error ${res.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function downloadCSV(path: string, filename: string) {
  const token = getStoredToken();
  const res = await fetch(path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('No se pudo exportar el archivo CSV.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatCOP(amount: number | null | undefined): string {
  const n = Number(amount || 0);
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatBirthDayMonth(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
  }).format(d);
}

export type WhatsAppIntent =
  | 'visita_barrio'
  | 'cumpleanos'
  | 'dia_madre'
  | 'dia_padre'
  | 'renovacion'
  | 'cobro_hoy'
  | 'prospeccion_codeudor'
  | 'general';

export function buildWhatsAppLink(params: {
  telefono: string;
  nombre: string;
  asesorNombre: string;
  barrio?: string;
  intent: WhatsAppIntent;
  cuotaPendiente?: number;
  finMes?: string;
}): string {
  const digits = String(params.telefono || '').replace(/\D/g, '');
  const phone = digits.length === 10 ? `57${digits}` : digits;
  const firstName = String(params.nombre || '').trim().split(' ')[0] || params.nombre;

  let msg = '';
  switch (params.intent) {
    case 'visita_barrio':
      msg = `Hola ${firstName}, te saluda ${params.asesorNombre}. Hoy estaré visitando el barrio ${params.barrio || 'tu sector'} y quería avisarte por si deseas que pasemos a saludarte o revisar nuevas opciones disponibles para ti.`;
      break;
    case 'cumpleanos':
      msg = `¡Feliz cumpleaños ${firstName}! Te saluda ${params.asesorNombre}. Queremos desearte un día muy especial y contarte que tenemos un detalle preparado para ti en este mes de tu cumpleaños.`;
      break;
    case 'dia_madre':
      msg = `¡Feliz Día de la Madre, ${firstName}! Te saluda ${params.asesorNombre}. Por ser una cliente especial queremos entregarte un detalle en tu día. ¿En qué horario podemos pasar por ${params.barrio || 'tu casa'}?`;
      break;
    case 'dia_padre':
      msg = `¡Feliz Día del Padre, ${firstName}! Te saluda ${params.asesorNombre}. Queremos celebrarte con un detalle especial de nuestra parte. ¿Cuándo te queda bien que te visitemos?`;
      break;
    case 'renovacion':
      msg = `Hola ${firstName}, te saluda ${params.asesorNombre}. Vi que ya estás muy cerca de terminar tu crédito${params.finMes ? ` (${params.finMes})` : ''}. Por tu excelente cumplimiento ya tienes cupo preaprobado para renovar con beneficios preferenciales. ¿Te cuento las opciones?`;
      break;
    case 'cobro_hoy':
      msg = `Hola ${firstName}, te saluda ${params.asesorNombre}. Te recuerdo cordialmente que para hoy tienes programado el pago de tu cuota${params.cuotaPendiente ? ` (saldo del mes: ${formatCOP(params.cuotaPendiente)})` : ''}. Avísame cómo deseas realizar tu abono hoy.`;
      break;
    case 'prospeccion_codeudor':
      msg = `Hola ${firstName}, te saluda ${params.asesorNombre}. Como ya nos conoces por tu referencia como codeudor${params.barrio ? ` en el barrio ${params.barrio}` : ''}, quiero contarte que tienes acceso preferencial a nuestro catálogo con cuota fija mensual flexible. ¿Te comparto nuestras novedades?`;
      break;
    default:
      msg = `Hola ${firstName}, te saluda ${params.asesorNombre}. ¿Cómo has estado? Quería saludarte y saber si necesitas algo de nuestro catálogo o información de tu crédito.`;
      break;
  }

  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}
