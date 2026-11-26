const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { verificarToken, soloRoles, SECRET } = require('./middleware');

const router = express.Router();
const ROLES = ['cliente', 'mesero', 'administrador'];

// Registro público: siempre crea un cliente
router.post('/registro', (req, res) => {
  const { nombre, email, password } = req.body;
  if (!nombre || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Nombre, email y contraseña (mínimo 6 caracteres) son obligatorios' });
  }
  if (db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'El email ya está registrado' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare('INSERT INTO usuarios (nombre, email, password, rol) VALUES (?, ?, ?, ?)')
    .run(nombre, email, hash, 'cliente');
  res.status(201).json({ id: info.lastInsertRowid, nombre, email, rol: 'cliente' });
});

// Login para los 3 roles
router.post('/login', (req, res) => {
  const { email, password } = req.body;
  const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
  if (!usuario || !bcrypt.compareSync(password || '', usuario.password)) {
    return res.status(401).json({ error: 'Credenciales incorrectas' });
  }
  const token = jwt.sign(
    { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol },
    SECRET,
    { expiresIn: '8h' }
  );
  res.json({ token, usuario: { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol } });
});

// Solo el administrador crea meseros u otros administradores
router.post('/usuarios', verificarToken, soloRoles('administrador'), (req, res) => {
  const { nombre, email, password, rol } = req.body;
  if (!nombre || !email || !password || !ROLES.includes(rol)) {
    return res.status(400).json({ error: 'Datos inválidos' });
  }
  if (db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'El email ya está registrado' });
  }
  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare('INSERT INTO usuarios (nombre, email, password, rol) VALUES (?, ?, ?, ?)')
    .run(nombre, email, hash, rol);
  res.status(201).json({ id: info.lastInsertRowid, nombre, email, rol });
});

// Perfil del usuario autenticado
router.get('/perfil', verificarToken, (req, res) => {
  res.json(req.usuario);
});

module.exports = router;