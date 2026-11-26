const express = require('express');
const db = require('../db');
const { verificarToken, soloRoles } = require('../autenticacion/middleware');

const router = express.Router();
router.use(verificarToken, soloRoles('administrador'));

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Fecha de hoy en hora local (AAAA-MM-DD)
const hoy = () => new Date().toLocaleDateString('en-CA');

function calcularReporte(fecha) {
  const resumen = db.prepare(`
    SELECT COUNT(*) AS num_pedidos, COALESCE(SUM(total), 0) AS total_ventas
    FROM pedidos
    WHERE estado = 'entregado' AND date(actualizado_en, 'localtime') = ?`).get(fecha);

  const porPlato = db.prepare(`
    SELECT p.nombre, SUM(i.cantidad) AS unidades, SUM(i.cantidad * i.precio_unitario) AS subtotal
    FROM pedido_items i
    JOIN pedidos pe ON pe.id = i.pedido_id
    JOIN platos p ON p.id = i.plato_id
    WHERE pe.estado = 'entregado' AND date(pe.actualizado_en, 'localtime') = ?
    GROUP BY p.id ORDER BY subtotal DESC`).all(fecha);

  const abiertos = db.prepare(`
    SELECT COUNT(*) AS n FROM pedidos
    WHERE estado IN ('pendiente', 'en_preparacion', 'listo')
      AND date(creado_en, 'localtime') = ?`).get(fecha).n;

  return { fecha, ...resumen, pedidos_abiertos: abiertos, ventas_por_plato: porPlato };
}

// Reporte de ventas del día: ?fecha=AAAA-MM-DD (por defecto, hoy)
router.get('/reporte', (req, res) => {
  const fecha = req.query.fecha || hoy();
  if (!REGEX_FECHA.test(fecha)) {
    return res.status(400).json({ error: 'Formato de fecha inválido. Use AAAA-MM-DD' });
  }
  res.json(calcularReporte(fecha));
});

// Cierre de caja: { fecha?, efectivo_contado, observaciones? }
router.post('/cierre', (req, res) => {
  const fecha = req.body.fecha || hoy();
  const { efectivo_contado, observaciones } = req.body;
  if (!REGEX_FECHA.test(fecha)) {
    return res.status(400).json({ error: 'Formato de fecha inválido. Use AAAA-MM-DD' });
  }
  if (typeof efectivo_contado !== 'number' || efectivo_contado < 0) {
    return res.status(400).json({ error: 'efectivo_contado debe ser un número mayor o igual a 0' });
  }
  if (db.prepare('SELECT id FROM cierres_caja WHERE fecha = ?').get(fecha)) {
    return res.status(409).json({ error: 'La caja de esa fecha ya fue cerrada' });
  }

  const r = calcularReporte(fecha);
  const diferencia = efectivo_contado - r.total_ventas;
  const info = db.prepare(`
    INSERT INTO cierres_caja
      (usuario_id, fecha, num_pedidos, total_ventas, efectivo_contado, diferencia, observaciones)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(req.usuario.id, fecha, r.num_pedidos, r.total_ventas, efectivo_contado, diferencia, observaciones || null);

  res.status(201).json({
    ...db.prepare('SELECT * FROM cierres_caja WHERE id = ?').get(info.lastInsertRowid),
    pedidos_abiertos: r.pedidos_abiertos
  });
});

// Historial de cierres
router.get('/cierres', (req, res) => {
  res.json(db.prepare('SELECT * FROM cierres_caja ORDER BY fecha DESC').all());
});

module.exports = router;