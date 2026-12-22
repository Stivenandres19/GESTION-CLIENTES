export function normalizeText(str = '') {
  return String(str)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function formatISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO() {
  return formatISODate(new Date());
}

/**
 * Adds months to a YYYY-MM-DD date clamping the day of month safely (e.g., Jan 31 + 1 month -> Feb 28).
 */
export function addMonthsSafe(isoDate, monthsToAdd, preferredDay = null) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const targetDay = preferredDay ?? d;
  const totalMonths = (m - 1) + monthsToAdd;
  const newYear = y + Math.floor(totalMonths / 12);
  const newMonthIdx = ((totalMonths % 12) + 12) % 12;
  const maxDayInMonth = new Date(newYear, newMonthIdx + 1, 0).getDate();
  const clampedDay = Math.min(targetDay, maxDayInMonth);
  return `${newYear}-${String(newMonthIdx + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Generates monthly installment schedule for a credit.
 * Installment 1 falls on the first month cycle (1 month after fecha_inicio, or on dia_pago).
 */
export function generateInstallments({ valor_credito, numero_cuotas, cuota_mensual, fecha_inicio, dia_pago }) {
  const count = Math.max(1, Number(numero_cuotas) || 1);
  const total = Number(valor_credito) || 0;
  const fixedQuota = Number(cuota_mensual) > 0 ? Number(cuota_mensual) : Math.round(total / count);
  const day = Number(dia_pago) || Number(fecha_inicio.split('-')[2]) || 1;
  const installments = [];

  for (let i = 1; i <= count; i++) {
    const dueDate = addMonthsSafe(fecha_inicio, i, day);
    installments.push({
      numero_cuota: i,
      fecha_vencimiento: dueDate,
      monto_esperado: fixedQuota,
    });
  }
  return installments;
}

export function getCurrentAndNextYearMonth(refDate = new Date()) {
  const y1 = refDate.getFullYear();
  const m1 = refDate.getMonth() + 1;
  const next = new Date(y1, refDate.getMonth() + 1, 1);
  const y2 = next.getFullYear();
  const m2 = next.getMonth() + 1;

  return {
    currentYM: `${y1}-${String(m1).padStart(2, '0')}`,
    nextYM: `${y2}-${String(m2).padStart(2, '0')}`,
    currentMonth: m1,
    nextMonth: m2,
    currentYear: y1,
    nextYear: y2,
  };
}

export function escapeCSV(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCSV(headers, rows) {
  const bom = '\uFEFF';
  const headerLine = headers.map((h) => escapeCSV(h.label)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeCSV(typeof h.value === 'function' ? h.value(row) : row[h.key])).join(',')
  );
  return bom + [headerLine, ...dataLines].join('\r\n');
}
