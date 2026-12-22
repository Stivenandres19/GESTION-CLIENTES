import express from 'express';
import db, { ensureBarrio } from '../db.js';
import { requireAuth, requireAdvisor } from '../auth.js';
import {
  normalizeText,
  getTodayISO,
  generateInstallments,
  getCurrentAndNextYearMonth,
  toCSV,
} from '../utils.js';

const router = express.Router();
router.use(requireAuth, requireAdvisor);

export async function getEnrichedClientsForAdvisor(advisorId) {
  const todayISO = getTodayISO();
  const { currentYM, nextYM, currentMonth } = getCurrentAndNextYearMonth();
  const todayMonthDay = todayISO.slice(5);
  const currentMonthStr = String(currentMonth).padStart(2, '0');

  const [clients, credits, installments, codeudoresCounts, refCounts] = await Promise.all([
    db.all('SELECT * FROM clients WHERE advisor_id = ? ORDER BY created_at DESC, id DESC', [advisorId]),
    db.all('SELECT * FROM credits WHERE advisor_id = ? ORDER BY created_at DESC, id DESC', [advisorId]),
    db.all('SELECT * FROM installments WHERE advisor_id = ? ORDER BY numero_cuota ASC', [advisorId]),
    db.all(
      'SELECT client_id, COUNT(*) as c FROM codeudores WHERE advisor_id = ? AND client_id IS NOT NULL GROUP BY client_id',
      [advisorId]
    ),
    db.all('SELECT client_id, COUNT(*) as c FROM referencias WHERE advisor_id = ? GROUP BY client_id', [
      advisorId,
    ]),
  ]);

  const instByCredit = new Map();
  for (const inst of installments) {
    if (!instByCredit.has(inst.credit_id)) instByCredit.set(inst.credit_id, []);
    instByCredit.get(inst.credit_id).push(inst);
  }

  const creditsByClient = new Map();
  for (const cr of credits) {
    const crInsts = instByCredit.get(cr.id) || [];
    const totalEsperado = crInsts.reduce((s, i) => s + Number(i.monto_esperado), 0) || Number(cr.valor_credito);
    const totalPagado = crInsts.reduce((s, i) => s + Number(i.monto_pagado), 0);
    const cuotasPagadas = crInsts.filter((i) => i.estado === 'pagada').length;
    const nextUnpaid = crInsts.find((i) => i.estado !== 'pagada') || null;
    const overdueCount = crInsts.filter((i) => i.estado !== 'pagada' && i.fecha_vencimiento < todayISO).length;

    const pagaHoyPorCuota = Boolean(
      cr.estado !== 'finalizado' &&
        crInsts.some((i) => i.estado !== 'pagada' && i.fecha_vencimiento === todayISO)
    );
    const pagaHoyPorCompromiso = Boolean(
      cr.estado !== 'finalizado' && cr.fecha_proximo_compromiso === todayISO
    );

    const endYM = String(cr.fecha_fin_estimada || '').slice(0, 7);
    const acabaEsteMes = cr.estado !== 'finalizado' && endYM === currentYM;
    const acabaProximoMes = cr.estado !== 'finalizado' && endYM === nextYM;

    const enrichedCredit = {
      ...cr,
      total_esperado: totalEsperado,
      total_pagado: totalPagado,
      saldo_pendiente: Math.max(0, totalEsperado - totalPagado),
      cuotas_pagadas: cuotasPagadas,
      cuotas_restantes: Math.max(0, cr.numero_cuotas - cuotasPagadas),
      proxima_cuota: nextUnpaid,
      overdue_count: overdueCount,
      en_mora: cr.estado !== 'finalizado' && overdueCount > 0,
      paga_hoy: pagaHoyPorCuota || pagaHoyPorCompromiso,
      motivo_pago_hoy: pagaHoyPorCuota
        ? 'Vencimiento de cuota mensual'
        : pagaHoyPorCompromiso
          ? 'Compromiso de abono acordado'
          : null,
      acaba_este_mes: acabaEsteMes,
      acaba_proximo_mes: acabaProximoMes,
    };

    if (!creditsByClient.has(cr.client_id)) creditsByClient.set(cr.client_id, []);
    creditsByClient.get(cr.client_id).push(enrichedCredit);
  }

  const codMap = new Map(codeudoresCounts.map((r) => [r.client_id, r.c]));
  const refMap = new Map(refCounts.map((r) => [r.client_id, r.c]));

  return clients.map((cl) => {
    const clCredits = creditsByClient.get(cl.id) || [];
    const activeCredits = clCredits.filter((c) => c.estado !== 'finalizado');
    const primaryCredit = activeCredits[0] || clCredits[0] || null;

    const dob = String(cl.fecha_nacimiento || '');
    const birthMonth = dob.length >= 7 ? dob.slice(5, 7) : '';
    const birthMonthDay = dob.length >= 10 ? dob.slice(5, 10) : '';

    const pagaHoy = activeCredits.some((c) => c.paga_hoy);
    const enMora = activeCredits.some((c) => c.en_mora);
    const acabaEsteMes = activeCredits.some((c) => c.acaba_este_mes);
    const acabaProximoMes = activeCredits.some((c) => c.acaba_proximo_mes);

    return {
      ...cl,
      es_mama: Boolean(cl.es_mama),
      es_papa: Boolean(cl.es_papa),
      birth_month: birthMonth,
      cumple_este_mes: birthMonth === currentMonthStr,
      cumple_hoy: birthMonthDay === todayMonthDay,
      credits_count: clCredits.length,
      active_credits_count: activeCredits.length,
      primary_credit: primaryCredit,
      es_contado: primaryCredit?.tipo_venta === 'contado',
      total_saldo_pendiente: activeCredits.reduce((s, c) => s + c.saldo_pendiente, 0),
      paga_hoy: pagaHoy,
      motivo_pago_hoy: activeCredits.find((c) => c.paga_hoy)?.motivo_pago_hoy || null,
      en_mora: enMora,
      acaba_este_mes: acabaEsteMes,
      acaba_proximo_mes: acabaProximoMes,
      acaba_pronto: acabaEsteMes || acabaProximoMes,
      codeudores_count: codMap.get(cl.id) || 0,
      referencias_count: refMap.get(cl.id) || 0,
    };
  });
}

function applyClientFilters(list, query) {
  const {
    search,
    barrio,
    cumple_mes,
    es_mama,
    es_papa,
    genero,
    paga_hoy,
    acaba_pronto,
    estado_credito,
  } = query || {};

  return list.filter((c) => {
    if (search) {
      const q = normalizeText(search);
      const hay = normalizeText(
        `${c.nombre} ${c.telefono} ${c.documento} ${c.correo} ${c.barrio} ${c.primary_credit?.producto || ''}`
      );
      if (!hay.includes(q)) return false;
    }
    if (barrio && barrio !== 'all') {
      if (c.barrio_normalizado !== normalizeText(barrio)) return false;
    }
    if (cumple_mes && cumple_mes !== 'all') {
      if (cumple_mes === 'current') {
        if (!c.cumple_este_mes) return false;
      } else if (cumple_mes === 'today') {
        if (!c.cumple_hoy) return false;
      } else {
        const m = String(cumple_mes).padStart(2, '0');
        if (c.birth_month !== m) return false;
      }
    }
    if (es_mama === 'true' && !c.es_mama) return false;
    if (es_papa === 'true' && !c.es_papa) return false;
    if (genero && genero !== 'all' && c.genero !== genero) return false;
    if (paga_hoy === 'true' && !c.paga_hoy) return false;
    if (acaba_pronto && acaba_pronto !== 'all') {
      if (acaba_pronto === 'soon' && !c.acaba_pronto) return false;
      if (acaba_pronto === 'current_month' && !c.acaba_este_mes) return false;
      if (acaba_pronto === 'next_month' && !c.acaba_proximo_mes) return false;
    }
    if (estado_credito && estado_credito !== 'all') {
      if (estado_credito === 'activo' && c.active_credits_count === 0) return false;
      if (estado_credito === 'mora' && !c.en_mora) return false;
      if (estado_credito === 'contado' && !c.es_contado) return false;
      if (estado_credito === 'finalizado' && (c.credits_count === 0 || c.active_credits_count > 0)) return false;
    }
    return true;
  });
}

function summarizeClients(list) {
  return list.reduce(
    (acc, c) => {
      acc.total += 1;
      if (c.genero === 'Femenino') acc.mujeres += 1;
      else if (c.genero === 'Masculino') acc.hombres += 1;
      else acc.otros += 1;
      if (c.es_mama) acc.mamas += 1;
      if (c.es_papa) acc.papas += 1;
      if (c.paga_hoy) acc.pagan_hoy += 1;
      if (c.acaba_este_mes) acc.acaban_este_mes += 1;
      if (c.acaba_proximo_mes) acc.acaban_proximo_mes += 1;
      if (c.cumple_este_mes) acc.cumplen_este_mes += 1;
      acc.saldo_pendiente += c.total_saldo_pendiente;
      return acc;
    },
    {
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
    }
  );
}

router.get('/', async (req, res, next) => {
  try {
    const all = await getEnrichedClientsForAdvisor(req.advisorId);
    const filtered = applyClientFilters(all, req.query);
    res.json({
      items: filtered,
      summary: summarizeClients(filtered),
      total_unfiltered: all.length,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export.csv', async (req, res, next) => {
  try {
    const all = await getEnrichedClientsForAdvisor(req.advisorId);
    const filtered = applyClientFilters(all, req.query);
    const csv = toCSV(
      [
        { label: 'Nombre', key: 'nombre' },
        { label: 'Documento', key: 'documento' },
        { label: 'Teléfono', key: 'telefono' },
        { label: 'Correo', key: 'correo' },
        { label: 'Barrio', key: 'barrio' },
        { label: 'Fecha Nacimiento', key: 'fecha_nacimiento' },
        { label: 'Género', key: 'genero' },
        { label: 'Es Mamá', value: (r) => (r.es_mama ? 'Sí' : 'No') },
        { label: 'Es Papá', value: (r) => (r.es_papa ? 'Sí' : 'No') },
        { label: 'Tipo Venta', value: (r) => (r.primary_credit?.tipo_venta === 'contado' ? 'Contado' : 'Crédito') },
        { label: 'Producto', value: (r) => r.primary_credit?.producto || '' },
        { label: 'Valor Venta / Crédito', value: (r) => r.primary_credit?.valor_credito || 0 },
        {
          label: 'Cuota Mensual',
          value: (r) => (r.primary_credit?.tipo_venta === 'contado' ? 0 : r.primary_credit?.cuota_mensual || 0),
        },
        {
          label: 'Cuotas Pagadas/Total',
          value: (r) =>
            !r.primary_credit
              ? 'Sin venta'
              : r.primary_credit.tipo_venta === 'contado'
                ? 'Contado'
                : `${r.primary_credit.cuotas_pagadas}/${r.primary_credit.numero_cuotas}`,
        },
        { label: 'Saldo Pendiente', key: 'total_saldo_pendiente' },
        { label: 'Fin Estimado Crédito', value: (r) => r.primary_credit?.fecha_fin_estimada || '' },
        { label: 'Paga Hoy', value: (r) => (r.paga_hoy ? 'Sí' : 'No') },
      ],
      filtered
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="clientes_filtrados_${getTodayISO()}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const client = await db.get('SELECT * FROM clients WHERE id = ? AND advisor_id = ?', [id, req.advisorId]);
    if (!client) {
      return res.status(404).json({ error: 'Cliente no encontrado en tu cartera.' });
    }

    const rawCredits = await db.all(
      'SELECT * FROM credits WHERE client_id = ? AND advisor_id = ? ORDER BY created_at DESC',
      [id, req.advisorId]
    );

    const credits = await Promise.all(
      rawCredits.map(async (cr) => {
        const [installments, payments] = await Promise.all([
          db.all(
            'SELECT * FROM installments WHERE credit_id = ? AND advisor_id = ? ORDER BY numero_cuota ASC',
            [cr.id, req.advisorId]
          ),
          db.all(
            'SELECT * FROM payments WHERE credit_id = ? AND advisor_id = ? ORDER BY fecha_pago DESC, id DESC',
            [cr.id, req.advisorId]
          ),
        ]);
        const totalEsperado = installments.reduce((s, i) => s + Number(i.monto_esperado), 0) || cr.valor_credito;
        const totalPagado = installments.reduce((s, i) => s + Number(i.monto_pagado), 0);
        return {
          ...cr,
          total_esperado: totalEsperado,
          total_pagado: totalPagado,
          saldo_pendiente: Math.max(0, totalEsperado - totalPagado),
          cuotas_pagadas: installments.filter((i) => i.estado === 'pagada').length,
          installments,
          payments,
        };
      })
    );

    const [rawCodeudores, referencias, contacts] = await Promise.all([
      db.all('SELECT * FROM codeudores WHERE client_id = ? AND advisor_id = ? ORDER BY created_at DESC', [
        id,
        req.advisorId,
      ]),
      db.all('SELECT * FROM referencias WHERE client_id = ? AND advisor_id = ? ORDER BY created_at DESC', [
        id,
        req.advisorId,
      ]),
      db.all(
        `SELECT * FROM contact_logs
         WHERE advisor_id = ? AND entity_type = 'client' AND entity_id = ?
         ORDER BY created_at DESC LIMIT 20`,
        [req.advisorId, id]
      ),
    ]);

    const codeudores = rawCodeudores.map((cd) => ({
      ...cd,
      es_mama: Boolean(cd.es_mama),
      es_papa: Boolean(cd.es_papa),
    }));

    res.json({
      client: {
        ...client,
        es_mama: Boolean(client.es_mama),
        es_papa: Boolean(client.es_papa),
      },
      credits,
      codeudores,
      referencias,
      contacts,
    });
  } catch (err) {
    next(err);
  }
});

async function applyPaymentToCredit(runner, advisorId, creditId, amount, fechaPago, metodo, notas) {
  let remaining = Number(amount);
  const installments = await runner.all(
    "SELECT * FROM installments WHERE credit_id = ? AND advisor_id = ? AND estado != 'pagada' ORDER BY numero_cuota ASC",
    [creditId, advisorId]
  );

  let firstAppliedInstId = null;
  for (const inst of installments) {
    if (remaining <= 0) break;
    const owed = Math.max(0, Number(inst.monto_esperado) - Number(inst.monto_pagado));
    if (owed <= 0) continue;
    const applied = Math.min(remaining, owed);
    const newPaid = Number(inst.monto_pagado) + applied;
    const newStatus = newPaid >= Number(inst.monto_esperado) - 0.01 ? 'pagada' : 'parcial';

    await runner.run('UPDATE installments SET monto_pagado = ?, estado = ? WHERE id = ?', [
      newPaid,
      newStatus,
      inst.id,
    ]);
    if (!firstAppliedInstId) firstAppliedInstId = inst.id;
    remaining -= applied;
  }

  await runner.run(
    `INSERT INTO payments (advisor_id, credit_id, installment_id, monto, fecha_pago, metodo, notas)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [advisorId, creditId, firstAppliedInstId, Number(amount), fechaPago, metodo, notas]
  );

  const unpaidRow = await runner.get(
    "SELECT COUNT(*) as c FROM installments WHERE credit_id = ? AND advisor_id = ? AND estado != 'pagada'",
    [creditId, advisorId]
  );

  if ((unpaidRow?.c || 0) === 0) {
    await runner.run(
      "UPDATE credits SET estado = 'finalizado', fecha_proximo_compromiso = '' WHERE id = ? AND advisor_id = ?",
      [creditId, advisorId]
    );
  }
}

router.post('/sale', async (req, res, next) => {
  const {
    tipo_venta = 'credito',
    existing_client_id,
    client,
    credit,
    codeudores = [],
    referencias = [],
  } = req.body || {};

  const isContado = tipo_venta === 'contado';

  if (!existing_client_id) {
    if (!client?.nombre || !client?.telefono || !client?.barrio) {
      return res.status(400).json({ error: 'Nombre, teléfono y barrio del cliente son obligatorios.' });
    }
  }
  if (!isContado && (!credit || Number(credit.valor_credito) <= 0 || Number(credit.numero_cuotas) <= 0)) {
    return res.status(400).json({ error: 'Debes ingresar el valor del crédito y el número de cuotas.' });
  }

  try {
    const result = await db.transaction(async (tx) => {
      let clientId = existing_client_id ? Number(existing_client_id) : null;
      if (clientId) {
        const owned = await tx.get('SELECT id FROM clients WHERE id = ? AND advisor_id = ?', [
          clientId,
          req.advisorId,
        ]);
        if (!owned) {
          const err = new Error('El cliente seleccionado no pertenece a tu espacio.');
          err.status = 404;
          throw err;
        }
      } else {
        const b = await ensureBarrio(req.advisorId, client.barrio, tx);
        clientId = (
          await tx.run(
            `INSERT INTO clients
            (advisor_id, nombre, documento, telefono, fecha_nacimiento, correo, barrio, barrio_normalizado, direccion, genero, es_mama, es_papa, notas)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              req.advisorId,
              String(client.nombre).trim(),
              String(client.documento || '').trim(),
              String(client.telefono).trim(),
              String(client.fecha_nacimiento || '').trim(),
              String(client.correo || '').trim(),
              b.nombre,
              b.normalizado,
              String(client.direccion || '').trim(),
              ['Femenino', 'Masculino', 'Otro'].includes(client.genero) ? client.genero : 'Femenino',
              client.es_mama ? 1 : 0,
              client.es_papa ? 1 : 0,
              String(client.notas || '').trim(),
            ]
          )
        ).lastInsertRowid;
      }

      const fechaInicio = credit?.fecha_inicio || getTodayISO();

      if (isContado) {
        const valorContado = Math.max(0, Number(credit?.valor_credito) || 0);
        const creditId = (
          await tx.run(
            `INSERT INTO credits
            (advisor_id, client_id, tipo_venta, producto, valor_credito, numero_cuotas, cuota_mensual, fecha_inicio, dia_pago, fecha_fin_estimada, fecha_proximo_compromiso, estado, notas)
            VALUES (?, ?, 'contado', ?, ?, 1, ?, ?, ?, ?, '', 'finalizado', ?)`,
            [
              req.advisorId,
              clientId,
              String(credit?.producto || 'Venta de Contado').trim(),
              valorContado,
              valorContado,
              fechaInicio,
              Number(fechaInicio.split('-')[2]) || 1,
              fechaInicio,
              String(credit?.notas || '').trim(),
            ]
          )
        ).lastInsertRowid;

        if (valorContado > 0) {
          await tx.run(
            `INSERT INTO payments (advisor_id, credit_id, installment_id, monto, fecha_pago, metodo, notas)
             VALUES (?, ?, NULL, ?, ?, ?, 'Pago de contado')`,
            [req.advisorId, creditId, valorContado, fechaInicio, String(credit?.metodo || 'Efectivo')]
          );
        }

        return { ok: true, client_id: clientId, credit_id: creditId, tipo_venta: 'contado' };
      }

      const diaPago = Math.min(31, Math.max(1, Number(credit.dia_pago) || Number(fechaInicio.split('-')[2]) || 1));
      const numCuotas = Math.max(1, Math.min(120, Number(credit.numero_cuotas)));
      const valorCredito = Number(credit.valor_credito);
      const cuotaMensual =
        Number(credit.cuota_mensual) > 0 ? Number(credit.cuota_mensual) : Math.round(valorCredito / numCuotas);

      const schedule = generateInstallments({
        valor_credito: valorCredito,
        numero_cuotas: numCuotas,
        cuota_mensual: cuotaMensual,
        fecha_inicio: fechaInicio,
        dia_pago: diaPago,
      });
      const fechaFin = schedule[schedule.length - 1].fecha_vencimiento;

      const creditId = (
        await tx.run(
          `INSERT INTO credits
          (advisor_id, client_id, tipo_venta, producto, valor_credito, numero_cuotas, cuota_mensual, fecha_inicio, dia_pago, fecha_fin_estimada, fecha_proximo_compromiso, estado, notas)
          VALUES (?, ?, 'credito', ?, ?, ?, ?, ?, ?, ?, ?, 'activo', ?)`,
          [
            req.advisorId,
            clientId,
            String(credit.producto || 'Crédito Comercial').trim(),
            valorCredito,
            numCuotas,
            cuotaMensual,
            fechaInicio,
            diaPago,
            fechaFin,
            String(credit.fecha_proximo_compromiso || '').trim(),
            String(credit.notas || '').trim(),
          ]
        )
      ).lastInsertRowid;

      for (const inst of schedule) {
        await tx.run(
          `INSERT INTO installments (advisor_id, credit_id, numero_cuota, fecha_vencimiento, monto_esperado, monto_pagado, estado)
           VALUES (?, ?, ?, ?, ?, 0, 'pendiente')`,
          [req.advisorId, creditId, inst.numero_cuota, inst.fecha_vencimiento, inst.monto_esperado]
        );
      }

      if (Number(credit.abono_inicial) > 0) {
        await applyPaymentToCredit(
          tx,
          req.advisorId,
          creditId,
          Number(credit.abono_inicial),
          fechaInicio,
          'Efectivo',
          'Abono inicial'
        );
      }

      for (const cd of codeudores) {
        if (!cd?.nombre || !cd?.telefono) continue;
        const cb = await ensureBarrio(req.advisorId, cd.barrio || 'Sin especificar', tx);
        await tx.run(
          `INSERT INTO codeudores
          (advisor_id, client_id, credit_id, nombre, documento, telefono, fecha_nacimiento, correo, barrio, barrio_normalizado, genero, es_mama, es_papa, notas)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.advisorId,
            clientId,
            creditId,
            String(cd.nombre).trim(),
            String(cd.documento || '').trim(),
            String(cd.telefono).trim(),
            String(cd.fecha_nacimiento || '').trim(),
            String(cd.correo || '').trim(),
            cb.nombre,
            cb.normalizado,
            ['Femenino', 'Masculino', 'Otro'].includes(cd.genero) ? cd.genero : 'Femenino',
            cd.es_mama ? 1 : 0,
            cd.es_papa ? 1 : 0,
            String(cd.notas || '').trim(),
          ]
        );
      }

      for (const ref of referencias) {
        if (!ref?.nombre || !ref?.telefono) continue;
        await tx.run(
          `INSERT INTO referencias (advisor_id, client_id, credit_id, nombre, telefono, parentesco)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            req.advisorId,
            clientId,
            creditId,
            String(ref.nombre).trim(),
            String(ref.telefono).trim(),
            String(ref.parentesco || 'Personal').trim(),
          ]
        );
      }

      return { ok: true, client_id: clientId, credit_id: creditId, tipo_venta: 'credito' };
    });

    res.status(201).json(result);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM clients WHERE id = ? AND advisor_id = ?', [id, req.advisorId]);
    if (!existing) {
      return res.status(404).json({ error: 'Cliente no encontrado.' });
    }
    const body = req.body || {};
    const b = body.barrio
      ? await ensureBarrio(req.advisorId, body.barrio)
      : { nombre: existing.barrio, normalizado: existing.barrio_normalizado };

    await db.run(
      `UPDATE clients
       SET nombre = ?, documento = ?, telefono = ?, fecha_nacimiento = ?, correo = ?,
           barrio = ?, barrio_normalizado = ?, direccion = ?, genero = ?, es_mama = ?, es_papa = ?, notas = ?
       WHERE id = ? AND advisor_id = ?`,
      [
        body.nombre !== undefined ? String(body.nombre).trim() : existing.nombre,
        body.documento !== undefined ? String(body.documento).trim() : existing.documento,
        body.telefono !== undefined ? String(body.telefono).trim() : existing.telefono,
        body.fecha_nacimiento !== undefined ? String(body.fecha_nacimiento).trim() : existing.fecha_nacimiento,
        body.correo !== undefined ? String(body.correo).trim() : existing.correo,
        b.nombre,
        b.normalizado,
        body.direccion !== undefined ? String(body.direccion).trim() : existing.direccion,
        ['Femenino', 'Masculino', 'Otro'].includes(body.genero) ? body.genero : existing.genero,
        body.es_mama !== undefined ? (body.es_mama ? 1 : 0) : existing.es_mama,
        body.es_papa !== undefined ? (body.es_papa ? 1 : 0) : existing.es_papa,
        body.notas !== undefined ? String(body.notas).trim() : existing.notas,
        id,
        req.advisorId,
      ]
    );

    const updated = await db.get('SELECT * FROM clients WHERE id = ?', [id]);
    res.json({
      client: { ...updated, es_mama: Boolean(updated.es_mama), es_papa: Boolean(updated.es_papa) },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT id FROM clients WHERE id = ? AND advisor_id = ?', [id, req.advisorId]);
    if (!existing) {
      return res.status(404).json({ error: 'Cliente no encontrado.' });
    }
    await db.run('DELETE FROM clients WHERE id = ? AND advisor_id = ?', [id, req.advisorId]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/credits/:creditId/payments', async (req, res, next) => {
  try {
    const clientId = Number(req.params.id);
    const creditId = Number(req.params.creditId);
    const { monto, fecha_pago, metodo = 'Efectivo', notas = '', fecha_proximo_compromiso } = req.body || {};

    const credit = await db.get(
      'SELECT * FROM credits WHERE id = ? AND client_id = ? AND advisor_id = ?',
      [creditId, clientId, req.advisorId]
    );
    if (!credit) {
      return res.status(404).json({ error: 'Crédito no encontrado.' });
    }
    if (!monto || Number(monto) <= 0) {
      return res.status(400).json({ error: 'El monto del abono debe ser mayor a 0.' });
    }

    await db.transaction(async (tx) => {
      await applyPaymentToCredit(
        tx,
        req.advisorId,
        creditId,
        Number(monto),
        fecha_pago || getTodayISO(),
        String(metodo),
        String(notas)
      );
      if (fecha_proximo_compromiso !== undefined) {
        await tx.run('UPDATE credits SET fecha_proximo_compromiso = ? WHERE id = ? AND advisor_id = ?', [
          String(fecha_proximo_compromiso || '').trim(),
          creditId,
          req.advisorId,
        ]);
      }
    });

    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/credits/:creditId/commitment', async (req, res, next) => {
  try {
    const clientId = Number(req.params.id);
    const creditId = Number(req.params.creditId);
    const { fecha_proximo_compromiso } = req.body || {};

    const credit = await db.get(
      'SELECT id FROM credits WHERE id = ? AND client_id = ? AND advisor_id = ?',
      [creditId, clientId, req.advisorId]
    );
    if (!credit) {
      return res.status(404).json({ error: 'Crédito no encontrado.' });
    }
    await db.run('UPDATE credits SET fecha_proximo_compromiso = ? WHERE id = ? AND advisor_id = ?', [
      String(fecha_proximo_compromiso || '').trim(),
      creditId,
      req.advisorId,
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/contact', async (req, res, next) => {
  try {
    const clientId = Number(req.params.id);
    const client = await db.get('SELECT id FROM clients WHERE id = ? AND advisor_id = ?', [
      clientId,
      req.advisorId,
    ]);
    if (!client) {
      return res.status(404).json({ error: 'Cliente no encontrado.' });
    }
    const { canal = 'whatsapp', motivo = 'seguimiento', nota = '' } = req.body || {};
    await db.run(
      `INSERT INTO contact_logs (advisor_id, entity_type, entity_id, canal, motivo, nota)
       VALUES (?, 'client', ?, ?, ?, ?)`,
      [req.advisorId, clientId, canal, motivo, nota]
    );
    await db.run("UPDATE clients SET ultimo_contacto = datetime('now') WHERE id = ? AND advisor_id = ?", [
      clientId,
      req.advisorId,
    ]);
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
