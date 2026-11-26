const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./src/db');

const app = express();
app.use(express.json());

app.get('/', (req, res) => res.json({ sistema: 'SIGR', version: '1.0', estado: 'activo' }));
app.use('/api/auth', require('./src/autenticacion/rutas'));
app.use('/api/menu', require('./src/menu/rutas'));
app.use('/api/pedidos', require('./src/pedidos/rutas'));
app.use('/api/reservas', require('./src/reservas/rutas'));
app.use('/api/caja', require('./src/caja_reportes/rutas'));

// Crea un administrador inicial si no existe ninguno
const hayAdmin = db.prepare("SELECT id FROM usuarios WHERE rol = 'administrador'").get();
if (!hayAdmin) {
  db.prepare('INSERT INTO usuarios (nombre, email, password, rol) VALUES (?, ?, ?, ?)')
    .run('Administrador', 'admin@sigr.com', bcrypt.hashSync('Admin123', 10), 'administrador');
  console.log('Administrador inicial creado: admin@sigr.com / Admin123');
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`SIGR escuchando en http://localhost:${PORT}`));