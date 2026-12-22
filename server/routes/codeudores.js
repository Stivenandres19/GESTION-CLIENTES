import express from 'express';
import db, { ensureBarrio } from '../db.js';
import { requireAuth, requireAdvisor } from '../auth.js';
import { normalizeText, getTodayISO, getCurrentAndNextYearMonth, toCSV } from '../utils.js';

const router = express.Router();
router.use(requireAuth, requireAdvisor);

async function getEnrichedCodeudores(advisorId) {
  const todayISO = getTodayISO();
  const { currentMonth } = getCurrentAndNextYearMonth();
  const currentMonthStr = String(currentMonth).padStart(2, '0');
  const todayMonthDay = todayISO.slice(5);

  const rows = await db.all(
    `SELECT cd.*, c.nombre as client_nombre, c.telefono as client_telefono, c.barrio as client_barrio
     FROM codeudores cd
     LEFT JOIN clients c ON c.id = cd.client_id AND c.advisor_id = cd.advisor_id
     WHERE cd.advisor_id = ?
     ORDER BY cd.created_at DESC, cd.id DESC`,
    [advisorId]
  );

  return rows.map((r) => {
    const dob = String(r.fecha_nacimiento || '');
    const birthMonth = dob.length >= 7 ? dob.slice(5, 7) : '';
    const birthMonthDay = dob.length >= 10 ? dob.slice(5, 10) : '';
    return {
      ...r,
      es_mama: Boolean(r.es_mama),
      es_papa: Boolean(r.es_papa),
      birth_month: birthMonth,
      cumple_este_mes: birthMonth === currentMonthStr,
      cumple_hoy: birthMonthDay === todayMonthDay,
    };
  });
}

function applyFilters(list, query) {
  const { search, barrio, cumple_mes, es_mama, es_papa, genero, estado_prospeccion } = query || {};
  return list.filter((r) => {
    if (search) {
      const q = normalizeText(search);
      const hay = normalizeText(`${r.nombre} ${r.telefono} ${r.correo} ${r.barrio} ${r.client_nombre || ''}`);
      if (!hay.includes(q)) return false;
    }
    if (barrio && barrio !== 'all' && r.barrio_normalizado !== normalizeText(barrio)) return false;
    if (cumple_mes && cumple_mes !== 'all') {
      if (cumple_mes === 'current' && !r.cumple_este_mes) return false;
      else if (cumple_mes === 'today' && !r.cumple_hoy) return false;
      else if (cumple_mes !== 'current' && cumple_mes !== 'today') {
        if (r.birth_month !== String(cumple_mes).padStart(2, '0')) return false;
      }
    }
    if (es_mama === 'true' && !r.es_mama) return false;
    if (es_papa === 'true' && !r.es_papa) return false;
    if (genero && genero !== 'all' && r.genero !== genero) return false;
    if (estado_prospeccion && estado_prospeccion !== 'all' && r.estado_prospeccion !== estado_prospeccion) {
      return false;
    }
    return true;
  });
}

router.get('/', async (req, res, next) => {
  try {
    const all = await getEnrichedCodeudores(req.advisorId);
    const items = applyFilters(all, req.query);
    const summary = items.reduce(
      (acc, r) => {
        acc.total += 1;
        if (r.genero === 'Femenino') acc.mujeres += 1;
        else if (r.genero === 'Masculino') acc.hombres += 1;
        else acc.otros += 1;
        if (r.es_mama) acc.mamas += 1;
        if (r.es_papa) acc.papas += 1;
        if (r.cumple_este_mes) acc.cumplen_este_mes += 1;
        if (r.estado_prospeccion === 'convertido') acc.convertidos += 1;
        else acc.prospectos += 1;
        return acc;
      },
      { total: 0, mujeres: 0, hombres: 0, otros: 0, mamas: 0, papas: 0, cumplen_este_mes: 0, convertidos: 0, prospectos: 0 }
    );
    res.json({ items, summary });
  } catch (err) {
    next(err);
  }
});

router.get('/export.csv', async (req, res, next) => {
  try {
    const all = await getEnrichedCodeudores(req.advisorId);
    const items = applyFilters(all, req.query);
    const csv = toCSV(
      [
        { label: 'Nombre Codeudor', key: 'nombre' },
        { label: 'Teléfono', key: 'telefono' },
        { label: 'Fecha Nacimiento', key: 'fecha_nacimiento' },
        { label: 'Correo', key: 'correo' },
        { label: 'Barrio', key: 'barrio' },
        { label: 'Género', key: 'genero' },
        { label: 'Es Mamá', value: (r) => (r.es_mama ? 'Sí' : 'No') },
        { label: 'Es Papá', value: (r) => (r.es_papa ? 'Sí' : 'No') },
        { label: 'Cliente Asociado', key: 'client_nombre' },
        { label: 'Estado Prospección', key: 'estado_prospeccion' },
      ],
      items
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="codeudores_${getTodayISO()}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!body.nombre || !body.telefono || !body.barrio) {
      return res.status(400).json({ error: 'Nombre, teléfono y barrio son obligatorios para el codeudor.' });
    }
    let clientId = body.client_id ? Number(body.client_id) : null;
    if (clientId) {
      const owned = await db.get('SELECT id FROM clients WHERE id = ? AND advisor_id = ?', [
        clientId,
        req.advisorId,
      ]);
      if (!owned) return res.status(404).json({ error: 'Cliente asociado no encontrado en tu cartera.' });
    }
    const b = await ensureBarrio(req.advisorId, body.barrio);
    const info = await db.run(
      `INSERT INTO codeudores
      (advisor_id, client_id, credit_id, nombre, documento, telefono, fecha_nacimiento, correo, barrio, barrio_normalizado, genero, es_mama, es_papa, estado_prospeccion, notas)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.advisorId,
        clientId,
        body.credit_id ? Number(body.credit_id) : null,
        String(body.nombre).trim(),
        String(body.documento || '').trim(),
        String(body.telefono).trim(),
        String(body.fecha_nacimiento || '').trim(),
        String(body.correo || '').trim(),
        b.nombre,
        b.normalizado,
        ['Femenino', 'Masculino', 'Otro'].includes(body.genero) ? body.genero : 'Femenino',
        body.es_mama ? 1 : 0,
        body.es_papa ? 1 : 0,
        ['pendiente', 'contactado', 'interesado', 'convertido'].includes(body.estado_prospeccion)
          ? body.estado_prospeccion
          : 'pendiente',
        String(body.notas || '').trim(),
      ]
    );
    const created = await db.get('SELECT * FROM codeudores WHERE id = ?', [info.lastInsertRowid]);
    res.status(201).json({
      codeudor: { ...created, es_mama: Boolean(created.es_mama), es_papa: Boolean(created.es_papa) },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM codeudores WHERE id = ? AND advisor_id = ?', [
      id,
      req.advisorId,
    ]);
    if (!existing) return res.status(404).json({ error: 'Codeudor no encontrado.' });

    const body = req.body || {};
    const b = body.barrio
      ? await ensureBarrio(req.advisorId, body.barrio)
      : { nombre: existing.barrio, normalizado: existing.barrio_normalizado };

    await db.run(
      `UPDATE codeudores
       SET nombre = ?, documento = ?, telefono = ?, fecha_nacimiento = ?, correo = ?,
           barrio = ?, barrio_normalizado = ?, genero = ?, es_mama = ?, es_papa = ?,
           estado_prospeccion = ?, notas = ?
       WHERE id = ? AND advisor_id = ?`,
      [
        body.nombre !== undefined ? String(body.nombre).trim() : existing.nombre,
        body.documento !== undefined ? String(body.documento).trim() : existing.documento,
        body.telefono !== undefined ? String(body.telefono).trim() : existing.telefono,
        body.fecha_nacimiento !== undefined ? String(body.fecha_nacimiento).trim() : existing.fecha_nacimiento,
        body.correo !== undefined ? String(body.correo).trim() : existing.correo,
        b.nombre,
        b.normalizado,
        ['Femenino', 'Masculino', 'Otro'].includes(body.genero) ? body.genero : existing.genero,
        body.es_mama !== undefined ? (body.es_mama ? 1 : 0) : existing.es_mama,
        body.es_papa !== undefined ? (body.es_papa ? 1 : 0) : existing.es_papa,
        ['pendiente', 'contactado', 'interesado', 'convertido'].includes(body.estado_prospeccion)
          ? body.estado_prospeccion
          : existing.estado_prospeccion,
        body.notas !== undefined ? String(body.notas).trim() : existing.notas,
        id,
        req.advisorId,
      ]
    );

    const updated = await db.get('SELECT * FROM codeudores WHERE id = ?', [id]);
    res.json({
      codeudor: { ...updated, es_mama: Boolean(updated.es_mama), es_papa: Boolean(updated.es_papa) },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/convert', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const cd = await db.get('SELECT * FROM codeudores WHERE id = ? AND advisor_id = ?', [id, req.advisorId]);
    if (!cd) return res.status(404).json({ error: 'Codeudor no encontrado.' });

    if (cd.converted_client_id) {
      return res.json({ ok: true, client_id: cd.converted_client_id, already_converted: true });
    }

    const clientId = await db.transaction(async (tx) => {
      const b = await ensureBarrio(req.advisorId, cd.barrio, tx);
      const insertedId = (
        await tx.run(
          `INSERT INTO clients
          (advisor_id, nombre, documento, telefono, fecha_nacimiento, correo, barrio, barrio_normalizado, genero, es_mama, es_papa, notas, origen)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'codeudor_convertido')`,
          [
            req.advisorId,
            cd.nombre,
            cd.documento || '',
            cd.telefono,
            cd.fecha_nacimiento || '',
            cd.correo || '',
            b.nombre,
            b.normalizado,
            cd.genero,
            cd.es_mama,
            cd.es_papa,
            `Convertido desde Codeudor. ${cd.notas || ''}`.trim(),
          ]
        )
      ).lastInsertRowid;

      await tx.run(
        `UPDATE codeudores SET estado_prospeccion = 'convertido', converted_client_id = ? WHERE id = ? AND advisor_id = ?`,
        [insertedId, id, req.advisorId]
      );
      return insertedId;
    });

    res.status(201).json({ ok: true, client_id: clientId });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT id FROM codeudores WHERE id = ? AND advisor_id = ?', [
      id,
      req.advisorId,
    ]);
    if (!existing) return res.status(404).json({ error: 'Codeudor no encontrado.' });
    await db.run('DELETE FROM codeudores WHERE id = ? AND advisor_id = ?', [id, req.advisorId]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
