# SIGR - Sistema Integral de Gestión de Restaurante

Aplicación web (API REST) para gestionar pedidos, reservas, menús, control de caja y reportes de ventas.

## Requisitos

- Node.js 20 o superior
- Git

## Instalación y ejecución

```bash
git clone https://github.com/rverjanmarroquin/SIGR.git
cd sigr
npm install
npm start
```

El servidor queda disponible en http://localhost:3000

## Usuario inicial

- Administrador: `admin@sigr.com` / `Admin123` (se crea automáticamente en el primer arranque)

## Módulos y rutas

| Módulo | Ruta base |
|---|---|
| Autenticación | /api/auth |
| Menú digital | /api/menu |
| Pedidos | /api/pedidos |
| Reservas | /api/reservas |
| Caja y reportes | /api/caja |

## Roles

cliente, mesero y administrador.

## Estructura del proyecto

- `src/`: módulos del sistema
- `docs/`: documentación técnica
- `tests/`: pruebas

## Licencia

MIT