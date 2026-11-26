const express = require('express');
const db = require('../db');
const { verificarToken, soloRoles } = require('../autenticacion/middleware');

const router = express.Router();
const soloAdmin = [verificarToken, soloRoles('administrador')];

// ---------- CATEGORÍAS ----------

router.get('/categorias', (req, res) => {
  res.json(db.prepare('SELECT * FROM categorias ORDER BY nombre').all());
});

router.post('/categorias', soloAdmin, (req, res) => {
  const { nombre } = req.body;
  if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
  try {
    const info = db.prepare('INSERT INTO categorias (nombre) VALUES (?)').run(nombre);
    res.status(201).json({ id: info.lastInsertRowid, nombre });
  } catch {
    res.status(409).json({ error: 'La categoría ya existe' });
  }
});

router.put('/categorias/:id', soloAdmin, (req, res) => {
  const { nombre } = req.body;
  if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
  try {
    const info = db.prepare('UPDATE categorias SET nombre = ? WHERE id = ?').run(nombre, req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: 'Categoría no encontrada' });
    res.json({ id: Number(req.params.id), nombre });
  } catch {
    res.status(409).json({ error: 'Ya existe una categoría con ese nombre' });
  }
});

router.delete('/categorias/:id', soloAdmin, (req, res) => {
  const enUso = db.prepare('SELECT id FROM platos WHERE categoria_id = ?').get(req.params.id);
  if (enUso) return res.status(409).json({ error: 'No se puede eliminar: tiene platos asociados' });
  const info = db.prepare('DELETE FROM categorias WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Categoría no encontrada' });
  res.json({ mensaje: 'Categoría eliminada' });
});

// ---------- PLATOS ----------

router.get('/platos', (req, res) => {
  const { categoria_id } = req.query;
  const sql = `
    SELECT p.*, c.nombre AS categoria
    FROM platos p JOIN categorias c ON c.id = p.categoria_id
    ${categoria_id ? 'WHERE p.categoria_id = ?' : ''}
    ORDER BY c.nombre, p.nombre`;
  const filas = categoria_id ? db.prepare(sql).all(categoria_id) : db.prepare(sql).all();
  res.json(filas);
});

router.get('/platos/:id', (req, res) => {
  const plato = db.prepare(`
    SELECT p.*, c.nombre AS categoria
    FROM platos p JOIN categorias c ON c.id = p.categoria_id
    WHERE p.id = ?`).get(req.params.id);
  if (!plato) return res.status(404).json({ error: 'Plato no encontrado' });
  res.json(plato);
});

router.post('/platos', soloAdmin, (req, res) => {
  const { nombre, descripcion, precio, categoria_id } = req.body;
  if (!nombre || !(precio > 0) || !categoria_id) {
    return res.status(400).json({ error: 'Nombre, precio (mayor a 0) y categoria_id son obligatorios' });
  }
  if (!db.prepare('SELECT id FROM categorias WHERE id = ?').get(categoria_id)) {
    return res.status(404).json({ error: 'La categoría no existe' });
  }
  const info = db
    .prepare('INSERT INTO platos (nombre, descripcion, precio, categoria_id) VALUES (?, ?, ?, ?)')
    .run(nombre, descripcion || null, precio, categoria_id);
  res.status(201).json({ id: info.lastInsertRowid, nombre, descripcion, precio, categoria_id, disponible: 1 });
});

router.put('/platos/:id', soloAdmin, (req, res) => {
  const actual = db.prepare('SELECT * FROM platos WHERE id = ?').get(req.params.id);
  if (!actual) return res.status(404).json({ error: 'Plato no encontrado' });

  const nombre = req.body.nombre ?? actual.nombre;
  const descripcion = req.body.descripcion ?? actual.descripcion;
  const precio = req.body.precio ?? actual.precio;
  const categoria_id = req.body.categoria_id ?? actual.categoria_id;
  const disponible = req.body.disponible ?? actual.disponible;

  if (!(precio > 0)) return res.status(400).json({ error: 'El precio debe ser mayor a 0' });
  if (!db.prepare('SELECT id FROM categorias WHERE id = ?').get(categoria_id)) {
    return res.status(404).json({ error: 'La categoría no existe' });
  }
  db.prepare(`UPDATE platos SET nombre = ?, descripcion = ?, precio = ?, categoria_id = ?, disponible = ?
              WHERE id = ?`).run(nombre, descripcion, precio, categoria_id, disponible ? 1 : 0, req.params.id);
  res.json({ id: Number(req.params.id), nombre, descripcion, precio, categoria_id, disponible: disponible ? 1 : 0 });
});

router.delete('/platos/:id', soloAdmin, (req, res) => {
  const info = db.prepare('DELETE FROM platos WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Plato no encontrado' });
  res.json({ mensaje: 'Plato eliminado' });
});

module.exports = router;