import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import db, { initDb } from './db.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import clientRoutes from './routes/clients.js';
import codeudorRoutes from './routes/codeudores.js';
import referenciaRoutes from './routes/referencias.js';
import dashboardRoutes from './routes/dashboard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'SG Gestión de Clientes Multitenant API',
    database: db.isCloud ? 'turso-cloud' : 'sqlite-local',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/codeudores', codeudorRoutes);
app.use('/api/referencias', referenciaRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Serve built frontend in production
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(
        `SG Gestión de Clientes API escuchando en http://localhost:${PORT} (${db.isCloud ? 'Turso Cloud' : 'SQLite local'})`
      );
    });
  })
  .catch((err) => {
    console.error('Error inicializando la base de datos:', err);
    process.exit(1);
  });
