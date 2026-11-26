const express = require('express');
const db = require('../db');
const { verificarToken, soloRoles } = require('../autenticacion/middleware');

const router = express.Router();
router.use(verificarToken);

const TRANSICIONES = {
  pendiente: ['en_preparacion', 'cancelado'],
  en_preparacion: ['listo', 'cancelado'],
  listo: ['entregado'],
  entregado: [],
  cancelado: []
};

function obtenerPedido(id) {
  const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
  if (!pedido) return null;
  pedido.items = db.prepare(`
    SELECT i.plato_id, p.nombre, i.cantidad, i.precio_unitario
    FROM pedido_items i JOIN platos p ON p.id = i.plato_id
    WHERE i.pedido_id = ?`).all(id);
  return pedido;
}

// Crear pedido: { mesa, items: [{ plato_id, cantidad }] }
router.post('/', (req, res) => {
  const { mesa, items } = req.body;
  if (!Number.isInteger(mesa) || mesa <= 0 || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Se requiere mesa (número) y al menos un ítem' });
  }

  const lineas = [];
  let total = 0;
  for (const it of items) {
    if (!Number.isInteger(it.cantidad) || it.cantidad <= 0) {
      return res.status(400).json({ error: 'Cada ítem necesita una cantidad entera mayor a 0' });
    }
    const plato = db.prepare('SELECT * FROM platos WHERE id = ?').get(it.plato_id);
    if (!plato) return res.status(404).json({ error: `El plato ${it.plato_id} no existe` });
    if (!plato.disponible) return res.status(409).json({ error: `El plato "${plato.nombre}" no está disponible` });
    lineas.push({ plato_id: plato.id, cantidad: it.cantidad, precio: plato.precio });
    total += plato.precio * it.cantidad;
  }

  const crear = db.transaction(() => {
    const info = db.prepare('INSERT INTO pedidos (usuario_id, mesa, total) VALUES (?, ?, ?)')
      .run(req.usuario.id, mesa, total);
    const insertar = db.prepare(
      'INSERT INTO pedido_items (pedido_id, plato_id, cantidad, precio_unitario) VALUES (?, ?, ?, ?)');
    for (const l of lineas) insertar.run(info.lastInsertRowid, l.plato_id, l.cantidad, l.precio);
    return info.lastInsertRowid;
  });

  res.status(201).json(obtenerPedido(crear()));
});

// Listar pedidos (el cliente solo ve los suyos). Filtro opcional: ?estado=pendiente
router.get('/', (req, res) => {
  const { estado } = req.query;
  const condiciones = [];
  const params = [];
  if (req.usuario.rol === 'cliente') { condiciones.push('usuario_id = ?'); params.push(req.usuario.id); }
  if (estado) { condiciones.push('estado = ?'); params.push(estado); }
  const where = condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : '';
  res.json(db.prepare(`SELECT * FROM pedidos ${where} ORDER BY creado_en DESC`).all(...params));
});

// Ver un pedido con su detalle
router.get('/:id', (req, res) => {
  const pedido = obtenerPedido(req.params.id);
  if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado' });
  if (req.usuario.rol === 'cliente' && pedido.usuario_id !== req.usuario.id) {
    return res.status(403).json({ error: 'No tienes permiso para ver este pedido' });
  }
  res.json(pedido);
});

// Cambiar estado (mesero y administrador)
router.patch('/:id/estado', soloRoles('mesero', 'administrador'), (req, res) => {
  const { estado } = req.body;
  const pedido = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(req.params.id);
  if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado' });
  if (!TRANSICIONES[pedido.estado].includes(estado)) {
    return res.status(400).json({
      error: `No se puede pasar de "${pedido.estado}" a "${estado}"`,
      permitidos: TRANSICIONES[pedido.estado]
    });
  }
  db.prepare('UPDATE pedidos SET estado = ?, actualizado_en = CURRENT_TIMESTAMP WHERE id = ?')
    .run(estado, req.params.id);
  res.json(obtenerPedido(req.params.id));
});

module.exports = router;