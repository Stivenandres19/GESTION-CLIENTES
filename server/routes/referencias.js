import express from 'express';
import db from '../db.js';
import { requireAuth, requireAdvisor } from '../auth.js';
import { normalizeText, getTodayISO, toCSV } from '../utils.js';

const router = express.Router();
router.use(requireAuth, requireAdvisor);

async function getReferencias(advisorId, query = {}) {
  const rows = await db.all(
    `SELECT r.*, c.nombre as client_nombre, c.telefono as client_telefono, c.barrio as client_barrio
     FROM referencias r
     JOIN clients c ON c.id = r.client_id AND c.advisor_id = r.advisor_id
     WHERE r.advisor_id = ?
     ORDER BY r.created_at DESC, r.id DESC`,
    [advisorId]
  );

  return rows.filter((r) => {
    if (query.client_id && Number(query.client_id) !== r.client_id) return false;
    if (query.search) {
      const q = normalizeText(query.search);
      const hay = normalizeText(`${r.nombre} ${r.telefono} ${r.parentesco} ${r.client_nombre} ${r.client_barrio}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

router.get('/', async (req, res, next) => {
  try {
    const items = await getReferencias(req.advisorId, req.query);
    res.json({ items, total: items.length });
  } catch (err) {
    next(err);
  }
});

router.get('/export.csv', async (req, res, next) => {
  try {
    const items = await getReferencias(req.advisorId, req.query);
    const csv = toCSV(
      [
        { label: 'Nombre Referencia', key: 'nombre' },
        { label: 'Teléfono', key: 'telefono' },
        { label: 'Parentesco', key: 'parentesco' },
        { label: 'Cliente Asociado', key: 'client_nombre' },
        { label: 'Barrio Cliente', key: 'client_barrio' },
      ],
      items
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="referencias_${getTodayISO()}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { client_id, credit_id, nombre, telefono, parentesco = 'Personal' } = req.body || {};
    if (!client_id || !nombre || !telefono) {
      return res.status(400).json({ error: 'Cliente, nombre y teléfono son obligatorios.' });
    }
    const owned = await db.get('SELECT id FROM clients WHERE id = ? AND advisor_id = ?', [
      Number(client_id),
      req.advisorId,
    ]);
    if (!owned) {
      return res.status(404).json({ error: 'Cliente no encontrado en tu cartera.' });
    }
    const info = await db.run(
      `INSERT INTO referencias (advisor_id, client_id, credit_id, nombre, telefono, parentesco)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.advisorId,
        Number(client_id),
        credit_id ? Number(credit_id) : null,
        String(nombre).trim(),
        String(telefono).trim(),
        String(parentesco || 'Personal').trim(),
      ]
    );
    const created = await db.get('SELECT * FROM referencias WHERE id = ?', [info.lastInsertRowid]);
    res.status(201).json({ referencia: created });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT id FROM referencias WHERE id = ? AND advisor_id = ?', [
      id,
      req.advisorId,
    ]);
    if (!existing) return res.status(404).json({ error: 'Referencia no encontrada.' });
    await db.run('DELETE FROM referencias WHERE id = ? AND advisor_id = ?', [id, req.advisorId]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
