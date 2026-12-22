import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client/web';
import { normalizeText, formatISODate, addMonthsSafe, generateInstallments } from './utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
const isCloud = Boolean(tursoUrl);

let localDb = null;
let cloudClient = null;

if (isCloud) {
  cloudClient = createClient({
    url: tursoUrl,
    authToken: tursoToken || undefined,
  });
} else {
  const { DatabaseSync } = await import('node:sqlite');
  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = process.env.DB_PATH || path.join(dataDir, 'carteraflow.sqlite');
  localDb = new DatabaseSync(dbPath);
  localDb.exec('PRAGMA foreign_keys = ON;');
  localDb.exec('PRAGMA journal_mode = WAL;');
}

function normalizeRow(row) {
  if (!row) return undefined;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = typeof v === 'bigint' ? Number(v) : v;
  }
  return out;
}

function makeRunner(executor) {
  return {
    async get(sql, args = []) {
      if (isCloud) {
        const res = await executor.execute({ sql, args });
        return res.rows.length > 0 ? normalizeRow(res.rows[0]) : undefined;
      }
      const row = executor.prepare(sql).get(...args);
      return normalizeRow(row);
    },
    async all(sql, args = []) {
      if (isCloud) {
        const res = await executor.execute({ sql, args });
        return res.rows.map(normalizeRow);
      }
      return executor.prepare(sql).all(...args).map(normalizeRow);
    },
    async run(sql, args = []) {
      if (isCloud) {
        const res = await executor.execute({ sql, args });
        return {
          lastInsertRowid: Number(res.lastInsertRowid ?? 0),
          changes: Number(res.rowsAffected ?? 0),
        };
      }
      const res = executor.prepare(sql).run(...args);
      return {
        lastInsertRowid: Number(res.lastInsertRowid ?? 0),
        changes: Number(res.changes ?? 0),
      };
    },
  };
}

const rootRunner = makeRunner(isCloud ? cloudClient : localDb);

const db = {
  isCloud,
  get: rootRunner.get,
  all: rootRunner.all,
  run: rootRunner.run,
  async exec(sql) {
    if (isCloud) {
      await cloudClient.executeMultiple(sql);
    } else {
      localDb.exec(sql);
    }
  },
  async transaction(fn) {
    if (isCloud) {
      const tx = await cloudClient.transaction('write');
      try {
        const result = await fn(makeRunner(tx));
        await tx.commit();
        return result;
      } catch (err) {
        try {
          await tx.rollback();
        } catch {}
        throw err;
      } finally {
        tx.close();
      }
    } else {
      localDb.exec('BEGIN');
      try {
        const result = await fn(rootRunner);
        localDb.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          localDb.exec('ROLLBACK');
        } catch {}
        throw err;
      }
    }
  },
};

export function computeTrialInfo(user) {
  const planTipo = user.plan_tipo === 'prueba' ? 'prueba' : 'pago';
  const fechaFin = String(user.fecha_fin_prueba || '').trim();
  if (user.role === 'admin' || planTipo === 'pago' || !fechaFin) {
    return {
      plan_tipo: planTipo,
      fecha_fin_prueba: fechaFin,
      days_left: null,
      trial_expired: false,
    };
  }
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = fechaFin.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { plan_tipo: planTipo, fecha_fin_prueba: fechaFin, days_left: null, trial_expired: false };
  }
  const endUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const daysLeft = Math.round((endUtc - todayUtc) / (1000 * 60 * 60 * 24));
  return {
    plan_tipo: planTipo,
    fecha_fin_prueba: fechaFin,
    days_left: daysLeft,
    trial_expired: daysLeft < 0,
  };
}

export async function ensureBarrio(advisorId, nombre, runner = db) {
  const clean = String(nombre || '').trim();
  if (!clean) return { nombre: '', normalizado: '' };
  const normalizado = normalizeText(clean);
  const existing = await runner.get(
    'SELECT nombre FROM barrios WHERE advisor_id = ? AND nombre_normalizado = ?',
    [advisorId, normalizado]
  );
  if (existing) {
    return { nombre: existing.nombre, normalizado };
  }
  await runner.run(
    'INSERT OR IGNORE INTO barrios (advisor_id, nombre, nombre_normalizado) VALUES (?, ?, ?)',
    [advisorId, clean, normalizado]
  );
  return { nombre: clean, normalizado };
}

function hashSeedPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

async function seedIfEmpty() {
  const row = await db.get('SELECT COUNT(*) as c FROM users');
  if ((row?.c || 0) > 0) return;

  await db.run(
    `INSERT INTO users (nombre, email, telefono, zona, password_hash, role, activo, plan_tipo, fecha_fin_prueba)
     VALUES (?, ?, ?, ?, ?, ?, 1, 'pago', '')`,
    [
      'Administrador General',
      'admin@sggestion.com',
      '3001000000',
      'Dirección Comercial',
      hashSeedPassword('admin123'),
      'admin',
    ]
  );

  const asesor1 = (
    await db.run(
      `INSERT INTO users (nombre, email, telefono, zona, password_hash, role, activo, plan_tipo, fecha_fin_prueba)
       VALUES (?, ?, ?, ?, ?, ?, 1, 'pago', '')`,
      [
        'Camila Restrepo',
        'camila@sggestion.com',
        '3104567890',
        'Zona Norte y Centro',
        hashSeedPassword('asesor123'),
        'asesor',
      ]
    )
  ).lastInsertRowid;

  const trialEnd = new Date();
  trialEnd.setDate(trialEnd.getDate() + 15);
  const trialEndISO = formatISODate(trialEnd);

  const asesor2 = (
    await db.run(
      `INSERT INTO users (nombre, email, telefono, zona, password_hash, role, activo, plan_tipo, fecha_fin_prueba)
       VALUES (?, ?, ?, ?, ?, ?, 1, 'prueba', ?)`,
      [
        'Andrés Morales',
        'andres@sggestion.com',
        '3159876543',
        'Zona Sur',
        hashSeedPassword('asesor123'),
        'asesor',
        trialEndISO,
      ]
    )
  ).lastInsertRowid;

  const now = new Date();
  const todayISO = formatISODate(now);
  const todayDay = now.getDate();
  const thisMonth = String(now.getMonth() + 1).padStart(2, '0');
  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 15);
  const nextMonth = String(nextMonthDate.getMonth() + 1).padStart(2, '0');
  const monthsAgo = (m, dayOverride = todayDay) => addMonthsSafe(todayISO, -m, dayOverride);

  const createFullDemoSale = async (advisorId, payload) => {
    const b = await ensureBarrio(advisorId, payload.client.barrio);
    const clientId = (
      await db.run(
        `INSERT INTO clients
        (advisor_id, nombre, documento, telefono, fecha_nacimiento, correo, barrio, barrio_normalizado, direccion, genero, es_mama, es_papa, notas)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          advisorId,
          payload.client.nombre,
          payload.client.documento || '',
          payload.client.telefono,
          payload.client.fecha_nacimiento,
          payload.client.correo,
          b.nombre,
          b.normalizado,
          payload.client.direccion || '',
          payload.client.genero,
          payload.client.es_mama ? 1 : 0,
          payload.client.es_papa ? 1 : 0,
          payload.client.notas || '',
        ]
      )
    ).lastInsertRowid;

    if (payload.credit) {
      const c = payload.credit;
      const schedule = generateInstallments({
        valor_credito: c.valor_credito,
        numero_cuotas: c.numero_cuotas,
        cuota_mensual: c.cuota_mensual,
        fecha_inicio: c.fecha_inicio,
        dia_pago: c.dia_pago,
      });
      const fechaFin = schedule[schedule.length - 1].fecha_vencimiento;
      const creditId = (
        await db.run(
          `INSERT INTO credits
          (advisor_id, client_id, tipo_venta, producto, valor_credito, numero_cuotas, cuota_mensual, fecha_inicio, dia_pago, fecha_fin_estimada, fecha_proximo_compromiso, estado, notas)
          VALUES (?, ?, 'credito', ?, ?, ?, ?, ?, ?, ?, ?, 'activo', ?)`,
          [
            advisorId,
            clientId,
            c.producto || 'Crédito Comercial',
            c.valor_credito,
            c.numero_cuotas,
            c.cuota_mensual,
            c.fecha_inicio,
            c.dia_pago,
            fechaFin,
            c.fecha_proximo_compromiso || '',
            c.notas || '',
          ]
        )
      ).lastInsertRowid;

      for (let idx = 0; idx < schedule.length; idx++) {
        const inst = schedule[idx];
        const paidCount = c.paidInstallments || 0;
        const partialNext = c.partialAmountOnNext || 0;
        let paid = 0;
        let status = 'pendiente';
        if (idx < paidCount) {
          paid = inst.monto_esperado;
          status = 'pagada';
        } else if (idx === paidCount && partialNext > 0) {
          paid = Math.min(partialNext, inst.monto_esperado);
          status = paid >= inst.monto_esperado ? 'pagada' : 'parcial';
        }
        const instId = (
          await db.run(
            `INSERT INTO installments (advisor_id, credit_id, numero_cuota, fecha_vencimiento, monto_esperado, monto_pagado, estado)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [advisorId, creditId, inst.numero_cuota, inst.fecha_vencimiento, inst.monto_esperado, paid, status]
          )
        ).lastInsertRowid;

        if (paid > 0) {
          await db.run(
            `INSERT INTO payments (advisor_id, credit_id, installment_id, monto, fecha_pago, metodo, notas)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              advisorId,
              creditId,
              instId,
              paid,
              inst.fecha_vencimiento <= todayISO ? inst.fecha_vencimiento : todayISO,
              idx % 2 === 0 ? 'Transferencia' : 'Efectivo',
              status === 'parcial' ? 'Abono parcial acordado' : 'Pago cuota mensual',
            ]
          );
        }
      }

      if (payload.codeudor) {
        const cb = await ensureBarrio(advisorId, payload.codeudor.barrio);
        await db.run(
          `INSERT INTO codeudores
          (advisor_id, client_id, credit_id, nombre, documento, telefono, fecha_nacimiento, correo, barrio, barrio_normalizado, genero, es_mama, es_papa, estado_prospeccion, notas)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            advisorId,
            clientId,
            creditId,
            payload.codeudor.nombre,
            payload.codeudor.documento || '',
            payload.codeudor.telefono,
            payload.codeudor.fecha_nacimiento,
            payload.codeudor.correo,
            cb.nombre,
            cb.normalizado,
            payload.codeudor.genero,
            payload.codeudor.es_mama ? 1 : 0,
            payload.codeudor.es_papa ? 1 : 0,
            payload.codeudor.estado_prospeccion || 'pendiente',
            payload.codeudor.notas || '',
          ]
        );
      }

      for (const ref of payload.referencias || []) {
        await db.run(
          `INSERT INTO referencias (advisor_id, client_id, credit_id, nombre, telefono, parentesco)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [advisorId, clientId, creditId, ref.nombre, ref.telefono, ref.parentesco || 'Personal']
        );
      }
    }
  };

  // --- ADVISOR 1 (Camila Restrepo) ---
  await createFullDemoSale(asesor1, {
    client: {
      nombre: 'María Fernanda Gómez',
      documento: '1037612340',
      telefono: '3112345678',
      fecha_nacimiento: `1989-${thisMonth}-${String(todayDay).padStart(2, '0')}`,
      correo: 'mafe.gomez@gmail.com',
      barrio: 'Andalucía',
      direccion: 'Cra 49 # 105-22',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      notas: 'Excelente pagadora, le interesan renovaciones para el hogar.',
    },
    credit: {
      producto: 'Combo Hogar Premium',
      valor_credito: 1200000,
      numero_cuotas: 6,
      cuota_mensual: 200000,
      fecha_inicio: monthsAgo(6, todayDay),
      dia_pago: todayDay,
      paidInstallments: 5,
      partialAmountOnNext: 80000,
    },
    codeudor: {
      nombre: 'Claudia Patricia Ríos',
      documento: '43890112',
      telefono: '3128765432',
      fecha_nacimiento: `1984-${thisMonth}-18`,
      correo: 'claudia.rios@hotmail.com',
      barrio: 'Andalucía',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      estado_prospeccion: 'interesado',
      notas: 'Preguntó por catálogo de fin de año.',
    },
    referencias: [
      { nombre: 'Luz Dary Gómez', telefono: '3007788990', parentesco: 'Hermana' },
      { nombre: 'Jorge Eliecer Ruiz', telefono: '3145566778', parentesco: 'Vecino' },
    ],
  });

  await createFullDemoSale(asesor1, {
    client: {
      nombre: 'Carlos Andrés Montoya',
      documento: '71345890',
      telefono: '3143322110',
      fecha_nacimiento: `1982-${nextMonth}-11`,
      correo: 'carlos.montoya@gmail.com',
      barrio: 'Andalucía',
      direccion: 'Calle 107 # 48A-15',
      genero: 'Masculino',
      es_mama: false,
      es_papa: true,
      notas: 'Suele dividir su cuota mensual en dos quincenas.',
    },
    credit: {
      producto: 'Televisor Smart 50"',
      valor_credito: 1800000,
      numero_cuotas: 6,
      cuota_mensual: 300000,
      fecha_inicio: monthsAgo(5, Math.min(28, todayDay + 3 > 28 ? 15 : todayDay + 3)),
      dia_pago: Math.min(28, todayDay + 3 > 28 ? 15 : todayDay + 3),
      fecha_proximo_compromiso: todayISO,
      paidInstallments: 4,
      partialAmountOnNext: 150000,
    },
    codeudor: {
      nombre: 'Héctor Fabio Montoya',
      documento: '71340011',
      telefono: '3154433221',
      fecha_nacimiento: '1979-06-14',
      correo: 'hector.montoya@outlook.com',
      barrio: 'Andalucía',
      genero: 'Masculino',
      es_mama: false,
      es_papa: true,
      estado_prospeccion: 'pendiente',
    },
    referencias: [{ nombre: 'Diana Marcela Vélez', telefono: '3019988776', parentesco: 'Esposa' }],
  });

  await createFullDemoSale(asesor1, {
    client: {
      nombre: 'Sandra Milena Ospina',
      documento: '43912004',
      telefono: '3167891234',
      fecha_nacimiento: `1991-${thisMonth}-09`,
      correo: 'sandra.ospina@gmail.com',
      barrio: 'Andalucía',
      direccion: 'Cra 50 # 104-08',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      notas: 'Prefiere contacto por WhatsApp en la tarde.',
    },
    credit: {
      producto: 'Colchón Ortopédico Doble',
      valor_credito: 1500000,
      numero_cuotas: 10,
      cuota_mensual: 150000,
      fecha_inicio: monthsAgo(3, 10),
      dia_pago: 10,
      paidInstallments: 3,
    },
    codeudor: {
      nombre: 'Yuliana Bedoya',
      documento: '1036677889',
      telefono: '3176543210',
      fecha_nacimiento: '1993-05-03',
      correo: 'yuli.bedoya@gmail.com',
      barrio: 'La Francia',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      estado_prospeccion: 'contactado',
    },
    referencias: [{ nombre: 'Martha Cecilia Ospina', telefono: '3102233445', parentesco: 'Madre' }],
  });

  await createFullDemoSale(asesor1, {
    client: {
      nombre: 'Paula Andrea Echeverri',
      documento: '43778123',
      telefono: '3189012345',
      fecha_nacimiento: '1986-05-20',
      correo: 'paula.echeverri@gmail.com',
      barrio: 'Laureles',
      direccion: 'Circular 4 # 73-19',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      notas: 'Cliente VIP con 2 renovaciones previas.',
    },
    credit: {
      producto: 'Lavadora Digital 18kg',
      valor_credito: 2400000,
      numero_cuotas: 8,
      cuota_mensual: 300000,
      fecha_inicio: monthsAgo(8, Math.min(28, todayDay)),
      dia_pago: Math.min(28, todayDay),
      paidInstallments: 7,
    },
    codeudor: {
      nombre: 'Mauricio Londoño',
      documento: '98554321',
      telefono: '3191122334',
      fecha_nacimiento: `1983-${thisMonth}-25`,
      correo: 'mauro.londono@gmail.com',
      barrio: 'Laureles',
      genero: 'Masculino',
      es_mama: false,
      es_papa: true,
      estado_prospeccion: 'pendiente',
    },
    referencias: [
      { nombre: 'Carolina Echeverri', telefono: '3004455667', parentesco: 'Hermana' },
      { nombre: 'Esteban Cardona', telefono: '3116677889', parentesco: 'Compañero laboral' },
    ],
  });

  await createFullDemoSale(asesor1, {
    client: {
      nombre: 'Jhon Jairo Zapata',
      documento: '71789456',
      telefono: '3203344556',
      fecha_nacimiento: `1978-${thisMonth}-14`,
      correo: 'jhon.zapata@gmail.com',
      barrio: 'Belén',
      direccion: 'Calle 30 # 76-40',
      genero: 'Masculino',
      es_mama: false,
      es_papa: true,
      notas: 'Paga puntualmente por Nequi cada semana hasta cubrir la mensualidad.',
    },
    credit: {
      producto: 'Juego de Sala Moderno',
      valor_credito: 2000000,
      numero_cuotas: 10,
      cuota_mensual: 200000,
      fecha_inicio: monthsAgo(9, 25),
      dia_pago: 25,
      paidInstallments: 8,
    },
    codeudor: {
      nombre: 'Gloria Elena Pérez',
      documento: '43556789',
      telefono: '3219988775',
      fecha_nacimiento: '1980-08-12',
      correo: 'gloria.perez@gmail.com',
      barrio: 'Belén',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      estado_prospeccion: 'pendiente',
    },
    referencias: [{ nombre: 'Oscar Darío Zapata', telefono: '3134455661', parentesco: 'Hermano' }],
  });

  await createFullDemoSale(asesor1, {
    client: {
      nombre: 'Valentina Arango Correa',
      documento: '1000456789',
      telefono: '3015544332',
      fecha_nacimiento: '1997-03-19',
      correo: 'vale.arango@gmail.com',
      barrio: 'San Javier',
      direccion: 'Calle 44 # 99-12',
      genero: 'Femenino',
      es_mama: false,
      es_papa: false,
      notas: 'Primera compra con la empresa.',
    },
    credit: {
      producto: 'Portátil Estudio 15"',
      valor_credito: 1600000,
      numero_cuotas: 8,
      cuota_mensual: 200000,
      fecha_inicio: monthsAgo(2, todayDay),
      dia_pago: todayDay,
      paidInstallments: 1,
    },
    codeudor: {
      nombre: 'Natalia Correa Mejía',
      documento: '43112233',
      telefono: '3046677881',
      fecha_nacimiento: '1975-05-08',
      correo: 'natalia.correa@gmail.com',
      barrio: 'San Javier',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      estado_prospeccion: 'interesado',
    },
    referencias: [{ nombre: 'Sofía Mejía', telefono: '3052233441', parentesco: 'Prima' }],
  });

  // --- ADVISOR 2 (Andrés Morales · en prueba gratis de 15 días) ---
  await createFullDemoSale(asesor2, {
    client: {
      nombre: 'Diego Alejandro Parra',
      documento: '1017223344',
      telefono: '3123456780',
      fecha_nacimiento: `1988-${thisMonth}-21`,
      correo: 'diego.parra@gmail.com',
      barrio: 'Envigado',
      direccion: 'Calle 38 Sur # 43-18',
      genero: 'Masculino',
      es_mama: false,
      es_papa: true,
      notas: 'Cartera exclusiva de Andrés Morales.',
    },
    credit: {
      producto: 'Nevera No Frost 360L',
      valor_credito: 2100000,
      numero_cuotas: 7,
      cuota_mensual: 300000,
      fecha_inicio: monthsAgo(7, todayDay),
      dia_pago: todayDay,
      paidInstallments: 6,
    },
    codeudor: {
      nombre: 'Lina María Giraldo',
      documento: '43667788',
      telefono: '3187766554',
      fecha_nacimiento: '1990-04-14',
      correo: 'lina.giraldo@gmail.com',
      barrio: 'Envigado',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      estado_prospeccion: 'pendiente',
    },
    referencias: [{ nombre: 'Sebastián Parra', telefono: '3112200334', parentesco: 'Hermano' }],
  });

  await createFullDemoSale(asesor2, {
    client: {
      nombre: 'Marcela Quintero Villa',
      documento: '43998877',
      telefono: '3156677882',
      fecha_nacimiento: `1985-${thisMonth}-05`,
      correo: 'marcela.quintero@gmail.com',
      barrio: 'Sabaneta',
      direccion: 'Cra 45 # 72 Sur-10',
      genero: 'Femenino',
      es_mama: true,
      es_papa: false,
      notas: 'Interesada en segundo crédito al terminar.',
    },
    credit: {
      producto: 'Comedor 6 Puestos',
      valor_credito: 1800000,
      numero_cuotas: 6,
      cuota_mensual: 300000,
      fecha_inicio: monthsAgo(5, 15),
      dia_pago: 15,
      paidInstallments: 4,
    },
    codeudor: {
      nombre: 'Estefanía Villa',
      documento: '1035998877',
      telefono: '3008877665',
      fecha_nacimiento: '1994-11-02',
      correo: 'estefa.villa@gmail.com',
      barrio: 'Sabaneta',
      genero: 'Femenino',
      es_mama: false,
      es_papa: false,
      estado_prospeccion: 'contactado',
    },
    referencias: [{ nombre: 'Rubén Darío Quintero', telefono: '3149900112', parentesco: 'Padre' }],
  });
}

export async function initDb() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      telefono TEXT DEFAULT '',
      zona TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'asesor')),
      activo INTEGER NOT NULL DEFAULT 1,
      plan_tipo TEXT NOT NULL DEFAULT 'pago' CHECK(plan_tipo IN ('prueba', 'pago')),
      fecha_fin_prueba TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS barrios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL,
      nombre_normalizado TEXT NOT NULL,
      UNIQUE(advisor_id, nombre_normalizado)
    );

    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL,
      documento TEXT DEFAULT '',
      telefono TEXT NOT NULL,
      fecha_nacimiento TEXT DEFAULT '',
      correo TEXT DEFAULT '',
      barrio TEXT NOT NULL,
      barrio_normalizado TEXT NOT NULL,
      direccion TEXT DEFAULT '',
      genero TEXT NOT NULL DEFAULT 'Femenino' CHECK(genero IN ('Femenino', 'Masculino', 'Otro')),
      es_mama INTEGER NOT NULL DEFAULT 0,
      es_papa INTEGER NOT NULL DEFAULT 0,
      notas TEXT DEFAULT '',
      origen TEXT NOT NULL DEFAULT 'directo',
      ultimo_contacto TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS credits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      tipo_venta TEXT NOT NULL DEFAULT 'credito' CHECK(tipo_venta IN ('credito', 'contado')),
      producto TEXT DEFAULT 'Crédito Comercial',
      valor_credito REAL NOT NULL,
      numero_cuotas INTEGER NOT NULL,
      cuota_mensual REAL NOT NULL,
      fecha_inicio TEXT NOT NULL,
      dia_pago INTEGER NOT NULL,
      fecha_fin_estimada TEXT NOT NULL,
      fecha_proximo_compromiso TEXT DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'activo' CHECK(estado IN ('activo', 'finalizado', 'mora')),
      notas TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS installments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      credit_id INTEGER NOT NULL REFERENCES credits(id) ON DELETE CASCADE,
      numero_cuota INTEGER NOT NULL,
      fecha_vencimiento TEXT NOT NULL,
      monto_esperado REAL NOT NULL,
      monto_pagado REAL NOT NULL DEFAULT 0,
      estado TEXT NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente', 'parcial', 'pagada'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      credit_id INTEGER NOT NULL REFERENCES credits(id) ON DELETE CASCADE,
      installment_id INTEGER REFERENCES installments(id) ON DELETE SET NULL,
      monto REAL NOT NULL,
      fecha_pago TEXT NOT NULL,
      metodo TEXT DEFAULT 'Efectivo',
      notas TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS codeudores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
      credit_id INTEGER REFERENCES credits(id) ON DELETE SET NULL,
      nombre TEXT NOT NULL,
      documento TEXT DEFAULT '',
      telefono TEXT NOT NULL,
      fecha_nacimiento TEXT DEFAULT '',
      correo TEXT DEFAULT '',
      barrio TEXT NOT NULL,
      barrio_normalizado TEXT NOT NULL,
      genero TEXT NOT NULL DEFAULT 'Femenino' CHECK(genero IN ('Femenino', 'Masculino', 'Otro')),
      es_mama INTEGER NOT NULL DEFAULT 0,
      es_papa INTEGER NOT NULL DEFAULT 0,
      estado_prospeccion TEXT NOT NULL DEFAULT 'pendiente' CHECK(estado_prospeccion IN ('pendiente', 'contactado', 'interesado', 'convertido')),
      converted_client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
      notas TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS referencias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
      credit_id INTEGER REFERENCES credits(id) ON DELETE SET NULL,
      nombre TEXT NOT NULL,
      telefono TEXT NOT NULL,
      parentesco TEXT DEFAULT 'Personal',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      advisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL CHECK(entity_type IN ('client', 'codeudor')),
      entity_id INTEGER NOT NULL,
      canal TEXT NOT NULL DEFAULT 'whatsapp',
      motivo TEXT NOT NULL DEFAULT 'seguimiento',
      nota TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_clients_advisor ON clients(advisor_id);
    CREATE INDEX IF NOT EXISTS idx_clients_barrio ON clients(advisor_id, barrio_normalizado);
    CREATE INDEX IF NOT EXISTS idx_credits_advisor ON credits(advisor_id);
    CREATE INDEX IF NOT EXISTS idx_credits_client ON credits(client_id);
    CREATE INDEX IF NOT EXISTS idx_installments_credit ON installments(credit_id);
    CREATE INDEX IF NOT EXISTS idx_installments_due ON installments(advisor_id, fecha_vencimiento);
    CREATE INDEX IF NOT EXISTS idx_codeudores_advisor ON codeudores(advisor_id);
    CREATE INDEX IF NOT EXISTS idx_referencias_advisor ON referencias(advisor_id);
  `);

  // Safe migrations for existing local SQLite DBs
  const creditCols = await db.all('PRAGMA table_info(credits)');
  if (!creditCols.some((c) => c.name === 'tipo_venta')) {
    await db.exec("ALTER TABLE credits ADD COLUMN tipo_venta TEXT NOT NULL DEFAULT 'credito';");
  }

  const userCols = await db.all('PRAGMA table_info(users)');
  if (!userCols.some((c) => c.name === 'plan_tipo')) {
    await db.exec("ALTER TABLE users ADD COLUMN plan_tipo TEXT NOT NULL DEFAULT 'pago';");
  }
  if (!userCols.some((c) => c.name === 'fecha_fin_prueba')) {
    await db.exec("ALTER TABLE users ADD COLUMN fecha_fin_prueba TEXT DEFAULT '';");
  }

  // Ensure demo emails match rebrand & give demo advisor 2 a 15-day trial if unset
  await db.run(
    "UPDATE users SET email = REPLACE(email, '@carteraflow.com', '@sggestion.com') WHERE email LIKE '%@carteraflow.com'"
  );
  const trialEnd = new Date();
  trialEnd.setDate(trialEnd.getDate() + 15);
  await db.run(
    "UPDATE users SET plan_tipo = 'prueba', fecha_fin_prueba = ? WHERE email = 'andres@sggestion.com' AND (fecha_fin_prueba IS NULL OR fecha_fin_prueba = '')",
    [formatISODate(trialEnd)]
  );

  await seedIfEmpty();
}

export default db;
