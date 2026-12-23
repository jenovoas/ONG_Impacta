# Contenedores backend/frontend sin root (PIN-146 / S-09)

Fecha: 2026-12-23. Rama: `forja/pin-146-contenedores-sin-root`.
Alcance: `backend/Dockerfile`, `infrastructure/fenix/Dockerfile.frontend`,
`infrastructure/fenix/nginx.conf`, `docker-compose.yml` y
`infrastructure/fenix/compose.fenix.yaml`.

## Cambios aplicados

| Servicio | Imagen / usuario final | UID:GID | Cambios de runtime |
|---|---|---|---|
| Backend NestJS | `node:22-alpine` con usuario `impacta` | `10001:10001` | `USER 10001:10001`; `read_only: true`; `tmpfs: /tmp`; `cap_drop: ALL`; `no-new-privileges:true` |
| Frontend Nginx | `nginxinc/nginx-unprivileged:alpine` con usuario `nginx` | `101:101` | `USER 101:101`; escucha en `8080`; `read_only: true`; `tmpfs: /tmp`; `cap_drop: ALL`; `no-new-privileges:true` |

El puerto publicado en `infrastructure/fenix/compose.fenix.yaml` se mantiene
en `127.0.0.1:8085` (`8085:8080`), por lo que cloudflared/nginx externo no
requiere cambios. El healthcheck del frontend ahora consulta
`http://127.0.0.1:8080/health`.

`docker-compose.prod.yml` hereda las opciones de seguridad del servicio
`backend` definidas en `docker-compose.yml`.

## Rutas de escritura y volúmenes existentes

Se revisaron los manifiestos `docker-compose.yml`,
`docker-compose.prod.yml` e `infrastructure/fenix/compose.fenix.yaml`, y el
código del backend/frontend:

- **Backend:** no declara volúmenes locales en ningún compose. Los logs salen
  por stdout (`pino/file` con destino 1) o por Loki cuando `LOKI_HOST` está
  definido; no escribe archivos de log en disco. Las subidas de imágenes se
  envían a S3/MinIO mediante `StorageService` usando el buffer de Multer en
  memoria, no a un directorio local. Prisma escribe sólo en PostgreSQL por red.
- **Frontend:** sirve archivos estáticos en `/usr/share/nginx/html` (sólo
  lectura). En runtime Nginx necesita `/tmp` para el PID y los directorios
  temporales (`proxy_temp_path`, `client_body_temp_path`, etc.), resuelto con
  `tmpfs: /tmp`; logs van a stdout/stderr. No tiene volúmenes declarados.
- **Volúmenes existentes en Fenix:** los únicos volúmenes persistidos en los
  compose son `postgres_data` (`/var/lib/postgresql/data`, servicio
  `postgres`, UID/GID `70:70`) y, en el compose base/prod, `redis_data`
  (`/data`, servicio `redis`, UID `999`). Las imágenes y usuarios de
  `postgres` y `redis` no se modificaron, por lo que sus volúmenes existentes
  conservan propietario y permisos.

**No hace falta `chown`, init container ni paso de migración de permisos** para
desplegar este cambio: backend y frontend no montan volúmenes persistentes y
los volúmenes de datos no cambian de usuario. Si en el futuro se añade un
volumen local para backend o frontend, deberá crearse con propietario
`10001:10001` (backend) o `101:101` (frontend), o ajustarse antes de montarlo.

> **Actualización PIN-155 (2026-12-23):** el backend ahora monta el volumen
> con nombre `impacta_uploads` en `/data/uploads` con
> `UPLOAD_DIR=/data/uploads`. El directorio se crea en la imagen con
> propietario `10001:10001`; los volúmenes nuevos heredan ese propietario y
> un volumen preexistente con contenido de root requiere
> `chown -R 10001:10001`. Detalle en
> [`docs/VOLUMEN_SUBIDAS_PIN155.md`](VOLUMEN_SUBIDAS_PIN155.md).

## Despliegue

Requiere autorización del dueño para reconstruir/recrear contenedores; no se
aplicó en producción durante esta tarea.

- Backend en Fenix (compose base + prod): `./deploy.sh backend`. No aplica
  migraciones ni recrea PostgreSQL/Redis.
- Frontend en Fenix con `compose.fenix.yaml`: reconstruir y recrear sólo el
  servicio `frontend`:

  ```bash
  docker compose -f infrastructure/fenix/compose.fenix.yaml build frontend
  docker compose -f infrastructure/fenix/compose.fenix.yaml up -d --no-deps frontend
  ```

  El despliegue estático de Kingu mediante `./deploy.sh frontend` no usa este
  contenedor.
- No se requiere cambiar `.env`, secretos ni propietario de volúmenes.

## Verificación

Comandos de regresión (ejecutados en local con Docker 26.1.5):

```bash
docker inspect --format '{{.Name}} {{.Config.User}}' impacta-backend impacta-frontend
# esperado: 10001:10001 y 101:101, ninguno vacío ni root

curl -fsS http://127.0.0.1:31002/health
curl -fsS http://127.0.0.1:18085/health
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:18085/
```

También se comprobó con `docker inspect` que ambos contenedores tienen
`ReadonlyRootfs=true`, `CapDrop=["ALL"]` y
`SecurityOpt=["no-new-privileges:true"]`, y que `npx prisma migrate deploy` y
`npx prisma migrate status` funcionan con el backend no root, rootfs de sólo
lectura, `tmpfs /tmp` y `cap_drop: ALL`.

No se verificó contra el host Fenix en vivo ni se reconstruyeron imágenes de
producción; esa comprobación queda para el despliegue autorizado.
