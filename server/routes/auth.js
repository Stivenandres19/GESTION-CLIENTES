import express from 'express';
import db, { computeTrialInfo } from '../db.js';
import { verifyPassword, hashPassword, signToken, requireAuth } from '../auth.js';

const router = express.Router();

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await db.get('SELECT * FROM users WHERE LOWER(email) = ?', [normalizedEmail]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }
    if (!user.activo) {
      return res.status(403).json({ error: 'Tu acceso está desactivado. Contacta al administrador.' });
    }
    const trial = computeTrialInfo(user);
    if (user.role === 'asesor' && trial.trial_expired) {
      return res.status(403).json({
        error:
          'Tu período de prueba gratuita finalizó. Tus datos siguen intactos: contacta al administrador para activar tu plan.',
      });
    }
    const token = signToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
        telefono: user.telefono,
        zona: user.zona,
        role: user.role,
        activo: Boolean(user.activo),
        ...trial,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
    }
    const user = await db.get('SELECT id, password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!verifyPassword(currentPassword, user.password_hash)) {
      return res.status(400).json({ error: 'La contraseña actual no coincide.' });
    }
    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(newPassword), req.user.id]);
    res.json({ ok: true, message: 'Contraseña actualizada correctamente.' });
  } catch (err) {
    next(err);
  }
});

export default router;
