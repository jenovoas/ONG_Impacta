# Impacta+ — SaaS multi-tenant para ONG 🌿

**Impacta+** es una plataforma multi-tenant para organizaciones sin fines de lucro: gestión de socios, campañas y donaciones, especies, misiones de campo, publicaciones y comunidad. El backend NestJS aplica el contexto de la organización autenticada sobre un esquema Prisma compartido; el frontend Vite + React 19 sirve la landing pública, autenticación, portal y panel en un solo build.

## 🛠️ Stack Tecnológico

- **Backend**: NestJS 11 + Prisma 5 (`backend/package.json`, `backend/prisma/schema.prisma`).
- **Frontend**: Vite + React 19 (`frontend/package.json`).
- **Datos**: PostgreSQL 16 + Redis 7 (`docker-compose.yml`).
- **Node**: 22 (ver `.nvmrc`).
- **Landing**: proyecto Next.js independiente en `landing/`.

## 📂 Estructura del Proyecto

```text
├── backend/           # API RESTful NestJS, Prisma, seed y pruebas
├── frontend/          # Vite + React 19: landing, auth, portal y panel
├── landing/           # proyecto Next.js independiente
├── infra/nginx/       # configuración de Nginx versionada
├── infrastructure/    # compose, Dockerfile de frontend y Nginx por entorno
├── docs/              # documentación técnica
├── deploy.sh          # automatización de despliegue y verificación
├── docker-compose.yml
└── docker-compose.prod.yml
```

## 📖 Documentación Relacionada

- **[PLAN.md](PLAN.md)**: roadmap y estado del proyecto.
- **[ARQUITECTURA_TECNICA.md](ARQUITECTURA_TECNICA.md)**: diseño y aislamiento multi-tenant.
- **[DISENO_IDENTIDAD_VISUAL.md](DISENO_IDENTIDAD_VISUAL.md)**: tokens de diseño y guía de estilo.
- **[PENDIENTES.md](PENDIENTES.md)** y **[HANDOFF.md](HANDOFF.md)**: estado operativo e historial reciente.
- **[docs/](docs/)**: documentación técnica y de seguridad.

## 🛠️ Desarrollo Local

Requisitos: Node 22, npm y Docker con Docker Compose.

1. **Crear el archivo de entorno antes de levantar la base.** Copia `.env.example` a `.env` en la raíz y completa como mínimo `JWT_SECRET`, `SEED_SUPERADMIN_PASSWORD` y `SEED_OPERATOR_PASSWORD`:

   ```sh
   cp .env.example .env
   ```

   Los valores por defecto de `POSTGRES_PASSWORD`, `DATABASE_URL` y `REDIS_URL` ya apuntan a los puertos locales publicados por `docker-compose.yml`: PostgreSQL en `127.0.0.1:5435` y Redis en `127.0.0.1:6381`.

2. **Levantar PostgreSQL y Redis.** Docker Compose lee el `.env` de la raíz (el servicio `postgres` exige `POSTGRES_PASSWORD`):

   ```sh
   docker compose up -d postgres redis
   ```

3. **Instalar, migrar y cargar los datos demo del backend.** Prisma CLI carga automáticamente `backend/.env` cuando se ejecuta desde `backend/`, así que copia allí el archivo:

   ```sh
   cd backend
   cp ../.env .env
   npm install
   npm run build
   npx prisma migrate deploy
   npx prisma db seed
   ```

   El seed está configurado en `backend/package.json` (`prisma.seed`) como `node dist/prisma/seed.js`; por eso hay que ejecutar `npm run build` antes. Se niega a ejecutarse con `NODE_ENV=production`. Crea la organización `demo` con dos cuentas:

   | Cuenta | Rol | Contraseña |
   | :--- | :--- | :--- |
   | `admin@demo.impacta.cl` | `SUPERADMIN` | valor de `SEED_SUPERADMIN_PASSWORD` |
   | `operador@demo.impacta.cl` | `OPERATOR` | valor de `SEED_OPERATOR_PASSWORD` |

   En el login hay que indicar la organización `demo`.

4. **Iniciar el backend.** El servidor NestJS no carga `.env` por sí solo; exporta las variables de `backend/.env` en la shell antes de arrancarlo:

   ```sh
   cd backend
   set -a; source .env; set +a
   npm run start:dev
   ```

   El puerto por defecto es `3001` (`PORT` en `.env.example`). Si está ocupado, usa otro puerto por variable, por ejemplo `PORT=3101 npm run start:dev`.

5. **Iniciar el frontend** en otra terminal:

   ```sh
   cd frontend
   npm install
   npm run dev
   ```

   Vite sirve el sitio en `http://localhost:5173` y proxea `/api/*` al backend (por defecto `http://localhost:3001`). Si el backend usa otro puerto, indícalo con `VITE_PROXY_TARGET=http://localhost:3101 npm run dev`. Si `5173` está ocupado: `npm run dev -- --port 5180`.

### Build y `start:prod`

```sh
cd backend
npm run build
set -a; source .env; set +a
PORT=3101 npm run start:prod
```

`npm run start:prod` ejecuta `node dist/src/main` (igual que `backend/Dockerfile`), así que requiere `npm run build` previo y las variables ya exportadas en la shell. El puerto se puede cambiar con `PORT`; si se usa un valor distinto de `3001`, recuerda ajustar `VITE_PROXY_TARGET` en el frontend.

### Verificación

- Backend: `cd backend && npm run build` y `npm run test`.
- Frontend: `cd frontend && npm run build`, `npm run typecheck` y `npm run test`.
- CI: [`.github/workflows/ci.yml`](.github/workflows/ci.yml) ejecuta lint, build, pruebas unitarias y E2E del backend; lint, typecheck, pruebas y build del frontend; y lint y build de `landing`.
- El backend expone `GET /health` (estado) y `GET /metrics` (protegido por `METRICS_TOKEN` o `METRICS_ALLOWED_IPS`; sin configurar responde `404`).

### Logs del backend

- El backend emite logs estructurados JSON a stdout; en desarrollo usa `pino-pretty`.
- Para enviar una copia a Loki, configura `LOKI_HOST` en el entorno del backend. `LOKI_USERNAME` y `LOKI_PASSWORD` son opcionales y deben configurarse juntos. La salida a stdout se mantiene.

### Despliegue

El repositorio incluye `deploy.sh`, `docker-compose.prod.yml`, `infra/nginx/` e `infrastructure/fenix/` con la configuración de contenedores y proxy. Revisa esos archivos antes de ejecutar cualquier despliegue; `./deploy.sh` documenta sus subcomandos (`frontend`, `frontend-list`, `frontend-rollback`, `backend`, `migrate`, `verify`).

---
*Desarrollado con ❤️ para el ecosistema de conservación por el equipo de **PinguinoSeguro**.*
