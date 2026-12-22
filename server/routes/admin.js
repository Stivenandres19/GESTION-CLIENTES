import express from 'express';
import db, { computeTrialInfo } from '../db.js';
import { hashPassword, requireAuth, requireAdmin } from '../auth.js';
import { formatISODate, getCurrentAndNextYearMonth } from '../utils.js';

const router = express.Router();
router.use(requireAuth, requireAdmin);

router.get('/overview', async (req, res, next) => {
  try {
    const { currentYM, nextYM } = getCurrentAndNextYearMonth();

    const advisors = await db.all(
      `SELECT id, nombre, email, telefono, zona, activo, plan_tipo, fecha_fin_prueba, created_at
       FROM users
       WHERE role = 'asesor'
       ORDER BY created_at DESC`
    );

    const advisorStats = await Promise.all(
      advisors.map(async (adv) => {
        const [clientsRow, activeCredits, collectedRow, codeudoresRow, endingRow] = await Promise.all([
          db.get('SELECT COUNT(*) as c FROM clients WHERE advisor_id = ?', [adv.id]),
          db.get(
            "SELECT COUNT(*) as c, COALESCE(SUM(valor_credito), 0) as total FROM credits WHERE advisor_id = ? AND estado != 'finalizado'",
            [adv.id]
          ),
          db.get('SELECT COALESCE(SUM(monto), 0) as total FROM payments WHERE advisor_id = ?', [adv.id]),
          db.get('SELECT COUNT(*) as c FROM codeudores WHERE advisor_id = ?', [adv.id]),
          db.get(
            `SELECT COUNT(*) as c FROM credits
             WHERE advisor_id = ? AND estado != 'finalizado'
             AND (substr(fecha_fin_estimada, 1, 7) = ? OR substr(fecha_fin_estimada, 1, 7) = ?)`,
            [adv.id, currentYM, nextYM]
          ),
        ]);

        const trial = computeTrialInfo({ ...adv, role: 'asesor' });
        return {
          ...adv,
          activo: Boolean(adv.activo),
          ...trial,
          metrics: {
            clients: clientsRow?.c || 0,
            active_credits: activeCredits?.c || 0,
            portfolio_value: activeCredits?.total || 0,
            total_collected: collectedRow?.total || 0,
            codeudores: codeudoresRow?.c || 0,
            ending_soon: endingRow?.c || 0,
          },
        };
      })
    );

    const totals = advisorStats.reduce(
      (acc, a) => {
        acc.advisors += 1;
        if (a.activo && !a.trial_expired) acc.active_advisors += 1;
        if (a.plan_tipo === 'prueba') acc.trial_advisors += 1;
        else acc.paid_advisors += 1;
        acc.clients += a.metrics.clients;
        acc.active_credits += a.metrics.active_credits;
        acc.portfolio_value += a.metrics.portfolio_value;
        acc.total_collected += a.metrics.total_collected;
        acc.codeudores += a.metrics.codeudores;
        acc.ending_soon += a.metrics.ending_soon;
        return acc;
      },
      {
        advisors: 0,
        active_advisors: 0,
        trial_advisors: 0,
        paid_advisors: 0,
        clients: 0,
        active_credits: 0,
        portfolio_value: 0,
        total_collected: 0,
        codeudores: 0,
        ending_soon: 0,
      }
    );

    const [genderBreakdown, familyStats, topBarrios] = await Promise.all([
      db.all('SELECT genero, COUNT(*) as count FROM clients GROUP BY genero'),
      db.get('SELECT SUM(es_mama) as mamas, SUM(es_papa) as papas FROM clients'),
      db.all(
        `SELECT barrio, COUNT(*) as clientes
         FROM clients
         GROUP BY barrio_normalizado
         ORDER BY clientes DESC
         LIMIT 8`
      ),
    ]);

    res.json({
      totals,
      advisors: advisorStats,
      analytics: {
        gender: genderBreakdown,
        mamas: familyStats?.mamas || 0,
        papas: familyStats?.papas || 0,
        top_barrios: topBarrios,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/advisors', async (req, res, next) => {
  try {
    const {
      nombre,
      email,
      telefono,
      zona,
      password,
      plan_tipo = 'prueba',
      dias_prueba = 15,
      fecha_fin_prueba,
    } = req.body || {};

    if (!nombre || !email || !password) {
      return res.status(400).json({ error: 'Nombre, correo y contraseña inicial son obligatorios.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener mínimo 6 caracteres.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const exists = await db.get('SELECT id FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (exists) {
      return res.status(409).json({ error: 'Ya existe un usuario registrado con ese correo.' });
    }

    const plan = plan_tipo === 'pago' ? 'pago' : 'prueba';
    let endDate = '';
    if (plan === 'prueba') {
      if (fecha_fin_prueba) {
        endDate = String(fecha_fin_prueba).trim();
      } else {
        const d = new Date();
        d.setDate(d.getDate() + Math.max(1, Number(dias_prueba) || 15));
        endDate = formatISODate(d);
      }
    }

    const info = await db.run(
      `INSERT INTO users (nombre, email, telefono, zona, password_hash, role, activo, plan_tipo, fecha_fin_prueba)
       VALUES (?, ?, ?, ?, ?, 'asesor', 1, ?, ?)`,
      [
        String(nombre).trim(),
        cleanEmail,
        String(telefono || '').trim(),
        String(zona || '').trim(),
        hashPassword(password),
        plan,
        endDate,
      ]
    );

    const created = await db.get(
      'SELECT id, nombre, email, telefono, zona, role, activo, plan_tipo, fecha_fin_prueba, created_at FROM users WHERE id = ?',
      [info.lastInsertRowid]
    );

    res.status(201).json({
      advisor: { ...created, activo: Boolean(created.activo), ...computeTrialInfo(created) },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/advisors/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get("SELECT * FROM users WHERE id = ? AND role = 'asesor'", [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Asesor no encontrado.' });
    }
    const { nombre, email, telefono, zona, activo, plan_tipo, fecha_fin_prueba } = req.body || {};
    const nextEmail = email ? String(email).trim().toLowerCase() : existing.email;

    if (nextEmail !== existing.email) {
      const dup = await db.get('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?', [nextEmail, id]);
      if (dup) {
        return res.status(409).json({ error: 'Ese correo ya está en uso por otro usuario.' });
      }
    }

    const nextPlan =
      plan_tipo === 'pago' || plan_tipo === 'prueba' ? plan_tipo : existing.plan_tipo || 'pago';
    const nextFechaFin =
      nextPlan === 'pago'
        ? ''
        : fecha_fin_prueba !== undefined
          ? String(fecha_fin_prueba || '').trim()
          : existing.fecha_fin_prueba || '';

    await db.run(
      `UPDATE users
       SET nombre = ?, email = ?, telefono = ?, zona = ?, activo = ?, plan_tipo = ?, fecha_fin_prueba = ?
       WHERE id = ?`,
      [
        nombre !== undefined ? String(nombre).trim() : existing.nombre,
        nextEmail,
        telefono !== undefined ? String(telefono).trim() : existing.telefono,
        zona !== undefined ? String(zona).trim() : existing.zona,
        activo !== undefined ? (activo ? 1 : 0) : existing.activo,
        nextPlan,
        nextFechaFin,
        id,
      ]
    );

    const updated = await db.get(
      'SELECT id, nombre, email, telefono, zona, role, activo, plan_tipo, fecha_fin_prueba, created_at FROM users WHERE id = ?',
      [id]
    );
    res.json({
      advisor: { ...updated, activo: Boolean(updated.activo), ...computeTrialInfo(updated) },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/advisors/:id/reset-password', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { password } = req.body || {};
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'La nueva contraseña debe tener mínimo 6 caracteres.' });
    }
    const existing = await db.get("SELECT id FROM users WHERE id = ? AND role = 'asesor'", [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Asesor no encontrado.' });
    }
    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(password), id]);
    res.json({ ok: true, message: 'Contraseña del asesor restablecida.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/advisors/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.get("SELECT id FROM users WHERE id = ? AND role = 'asesor'", [id]);
    if (!existing) {
      return res.status(404).json({ error: 'Asesor no encontrado.' });
    }
    await db.run('DELETE FROM users WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
