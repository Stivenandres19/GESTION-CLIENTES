import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import db, { computeTrialInfo } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'sg-gestion-clientes-multitenant-secret-2026';
const JWT_EXPIRES_IN = '7d';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash).split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      nombre: user.nombre,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : req.query.token;
  if (!token) {
    return res.status(401).json({ error: 'Sesión no iniciada. Inicia sesión para continuar.' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await db.get(
      'SELECT id, nombre, email, telefono, zona, role, activo, plan_tipo, fecha_fin_prueba FROM users WHERE id = ?',
      [payload.id]
    );

    if (!user) {
      return res.status(401).json({ error: 'Usuario no encontrado.' });
    }
    if (!user.activo) {
      return res.status(403).json({ error: 'Tu cuenta ha sido desactivada por el administrador.' });
    }
    const trial = computeTrialInfo(user);
    if (user.role === 'asesor' && trial.trial_expired) {
      return res.status(403).json({
        error:
          'Tu período de prueba gratuita finalizó. Tus datos siguen intactos: contacta al administrador para activar tu plan.',
      });
    }
    req.user = {
      ...user,
      activo: Boolean(user.activo),
      ...trial,
    };
    next();
  } catch {
    return res.status(401).json({ error: 'Token inválido o expirado. Inicia sesión nuevamente.' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Acceso restringido solo al Administrador del Sistema.' });
  }
  next();
}

export function requireAdvisor(req, res, next) {
  if (!req.user || req.user.role !== 'asesor') {
    return res.status(403).json({ error: 'Esta sección pertenece al espacio de trabajo del Asesor.' });
  }
  req.advisorId = req.user.id;
  next();
}
