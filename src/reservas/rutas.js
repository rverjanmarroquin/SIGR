const express = require('express');
const db = require('../db');
const { verificarToken, soloRoles } = require('../autenticacion/middleware');

const router = express.Router();
router.use(verificarToken);

const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

// Crear reserva: { mesa, fecha: "2026-12-05", hora: "19:30", personas }
router.post('/', (req, res) => {
  const { mesa, fecha, hora, personas } = req.body;
  if (!Number.isInteger(mesa) || mesa <= 0 || !Number.isInteger(personas) || personas <= 0) {
    return res.status(400).json({ error: 'Mesa y personas deben ser números enteros mayores a 0' });
  }
  if (!REGEX_FECHA.test(fecha || '') || !REGEX_HORA.test(hora || '')) {
    return res.status(400).json({ error: 'Formato inválido. Fecha: AAAA-MM-DD, hora: HH:MM (24 h)' });
  }
  if (new Date(`${fecha}T${hora}:00`) <= new Date()) {
    return res.status(400).json({ error: 'No se puede reservar en una fecha y hora pasadas' });
  }
  const ocupada = db.prepare(
    "SELECT id FROM reservas WHERE mesa = ? AND fecha = ? AND hora = ? AND estado = 'activa'"
  ).get(mesa, fecha, hora);
  if (ocupada) {
    return res.status(409).json({ error: 'Esa mesa ya está reservada en esa fecha y hora' });
  }
  const info = db.prepare(
    'INSERT INTO reservas (usuario_id, mesa, fecha, hora, personas) VALUES (?, ?, ?, ?, ?)'
  ).run(req.usuario.id, mesa, fecha, hora, personas);
  res.status(201).json(db.prepare('SELECT * FROM reservas WHERE id = ?').get(info.lastInsertRowid));
});

// Listar reservas (el cliente solo ve las suyas). Filtro opcional: ?fecha=AAAA-MM-DD
router.get('/', (req, res) => {
  const { fecha } = req.query;
  const condiciones = [];
  const params = [];
  if (req.usuario.rol === 'cliente') { condiciones.push('usuario_id = ?'); params.push(req.usuario.id); }
  if (fecha) { condiciones.push('fecha = ?'); params.push(fecha); }
  const where = condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : '';
  res.json(db.prepare(`SELECT * FROM reservas ${where} ORDER BY fecha, hora`).all(...params));
});

// Cancelar reserva (dueño, mesero o administrador)
router.patch('/:id/cancelar', (req, res) => {
  const reserva = db.prepare('SELECT * FROM reservas WHERE id = ?').get(req.params.id);
  if (!reserva) return res.status(404).json({ error: 'Reserva no encontrada' });
  if (req.usuario.rol === 'cliente' && reserva.usuario_id !== req.usuario.id) {
    return res.status(403).json({ error: 'No tienes permiso para cancelar esta reserva' });
  }
  if (reserva.estado === 'cancelada') {
    return res.status(409).json({ error: 'La reserva ya estaba cancelada' });
  }
  db.prepare("UPDATE reservas SET estado = 'cancelada' WHERE id = ?").run(req.params.id);
  res.json({ ...reserva, estado: 'cancelada' });
});

module.exports = router;