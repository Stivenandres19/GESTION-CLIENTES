import express from 'express';
import db from '../db.js';
import { requireAuth, requireAdvisor } from '../auth.js';
import { getEnrichedClientsForAdvisor } from './clients.js';
import { getCurrentAndNextYearMonth } from '../utils.js';

const router = express.Router();
router.use(requireAuth, requireAdvisor);

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

router.get('/', async (req, res, next) => {
  try {
    const [
      clients,
      creditsTotals,
      collectedRow,
      codeudoresStats,
      referenciasRow,
      activeCreditsRows,
      barrios,
    ] = await Promise.all([
      getEnrichedClientsForAdvisor(req.advisorId),
      db.get(
        `SELECT
          COUNT(*) as total_credits,
          SUM(CASE WHEN estado != 'finalizado' THEN 1 ELSE 0 END) as active_credits,
          COALESCE(SUM(valor_credito), 0) as total_placed
         FROM credits WHERE advisor_id = ?`,
        [req.advisorId]
      ),
      db.get('SELECT COALESCE(SUM(monto), 0) as total FROM payments WHERE advisor_id = ?', [req.advisorId]),
      db.get(
        `SELECT COUNT(*) as total,
          SUM(CASE WHEN estado_prospeccion != 'convertido' THEN 1 ELSE 0 END) as prospects
         FROM codeudores WHERE advisor_id = ?`,
        [req.advisorId]
      ),
      db.get('SELECT COUNT(*) as c FROM referencias WHERE advisor_id = ?', [req.advisorId]),
      db.all(
        "SELECT fecha_fin_estimada, valor_credito FROM credits WHERE advisor_id = ? AND estado != 'finalizado'",
        [req.advisorId]
      ),
      db.all('SELECT id, nombre, nombre_normalizado FROM barrios WHERE advisor_id = ? ORDER BY nombre ASC', [
        req.advisorId,
      ]),
    ]);

    const { currentMonth, nextMonth, currentYear, nextYear } = getCurrentAndNextYearMonth();

    const acabanEsteMes = clients.filter((c) => c.acaba_este_mes);
    const acabanProximoMes = clients.filter((c) => c.acaba_proximo_mes);
    const paganHoy = clients.filter((c) => c.paga_hoy);
    const cumplenEsteMes = clients.filter((c) => c.cumple_este_mes);
    const cumplenHoy = clients.filter((c) => c.cumple_hoy);

    let mujeres = 0;
    let hombres = 0;
    let otros = 0;
    let mamas = 0;
    let papas = 0;
    const barrioMap = new Map();

    for (const c of clients) {
      if (c.genero === 'Femenino') mujeres++;
      else if (c.genero === 'Masculino') hombres++;
      else otros++;
      if (c.es_mama) mamas++;
      if (c.es_papa) papas++;

      const key = c.barrio_normalizado;
      if (!barrioMap.has(key)) {
        barrioMap.set(key, { barrio: c.barrio, clientes: 0, cartera: 0 });
      }
      const entry = barrioMap.get(key);
      entry.clientes += 1;
      entry.cartera += c.primary_credit?.valor_credito || 0;
    }

    const topBarrios = Array.from(barrioMap.values())
      .sort((a, b) => b.clientes - a.clientes || b.cartera - a.cartera)
      .slice(0, 8);

    const now = new Date();
    const endingForecast = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const matching = activeCreditsRows.filter((cr) => String(cr.fecha_fin_estimada).startsWith(ym));
      endingForecast.push({
        ym,
        label: `${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${String(d.getFullYear()).slice(2)}`,
        month_name: MONTH_NAMES[d.getMonth()],
        creditos: matching.length,
        valor: matching.reduce((s, m) => s + Number(m.valor_credito), 0),
      });
    }

    res.json({
      radar: {
        mes_actual_label: `${MONTH_NAMES[currentMonth - 1]} ${currentYear}`,
        proximo_mes_label: `${MONTH_NAMES[nextMonth - 1]} ${nextYear}`,
        mes_actual_corto: MONTH_NAMES[currentMonth - 1],
        proximo_mes_corto: MONTH_NAMES[nextMonth - 1],
        acaban_este_mes: acabanEsteMes,
        acaban_proximo_mes: acabanProximoMes,
        pagan_hoy: paganHoy,
        cumplen_este_mes: cumplenEsteMes,
        cumplen_hoy: cumplenHoy,
      },
      kpis: {
        total_clients: clients.length,
        active_credits: creditsTotals?.active_credits || 0,
        total_placed: creditsTotals?.total_placed || 0,
        total_collected: collectedRow?.total || 0,
        saldo_pendiente: clients.reduce((s, c) => s + c.total_saldo_pendiente, 0),
        codeudores_total: codeudoresStats?.total || 0,
        codeudores_prospects: codeudoresStats?.prospects || 0,
        referencias_total: referenciasRow?.c || 0,
      },
      demographics: {
        mujeres,
        hombres,
        otros,
        mamas,
        papas,
      },
      top_barrios: topBarrios,
      ending_forecast: endingForecast,
      barrios,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
