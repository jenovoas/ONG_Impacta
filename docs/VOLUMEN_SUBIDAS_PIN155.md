# PIN-155 — Volumen persistente de subidas en Compose

Fecha: 2026-12-23. Rama: `forja/pin-155-volumen-subidas`.
Alcance: `backend/Dockerfile`, `docker-compose.yml`,
`docker-compose.prod.yml`, `infrastructure/fenix/compose.fenix.yaml` y
`.env.example`.

## Volumen y respaldo

- **Nombre del volumen:** `impacta_uploads` (nombre Docker exacto declarado
  con `name: impacta_uploads`).
- **Punto de montaje:** `/data/uploads` en el servicio `backend`.
- **Variable:** `UPLOAD_DIR=/data/uploads`.
- **Respaldo en Fenix:** incluir el volumen `impacta_uploads` junto con
  `postgres_data`. El respaldo de la base de datos no incluye las imágenes.

El cambio aplica a los dos caminos de despliegue:

- `infrastructure/fenix/compose.fenix.yaml` (compose alternativo de Fenix).
- `docker-compose.yml` + `docker-compose.prod.yml` (usado por
  `./deploy.sh backend`). El override de producción hereda el volumen y la
  variable del compose base.

## Cambios aplicados

- `backend/Dockerfile`: crea `/data/uploads` en la imagen runtime con
  propietario `10001:10001` y permisos `0750`, antes de `USER 10001:10001`.
- `infrastructure/fenix/compose.fenix.yaml` y `docker-compose.yml`: añaden
  `UPLOAD_DIR: /data/uploads` y el montaje
  `impacta_uploads:/data/uploads` en `backend`; declaran el volumen con
  nombre explícito `impacta_uploads`.
- `docker-compose.prod.yml`: documenta que hereda el volumen y la variable.
- `.env.example`: aclara que `UPLOAD_DIR=./uploads` es solo para ejecutar el
  backend directamente en el host; Compose lo sobrescribe a `/data/uploads`.

## Propiedad del volumen (10001:10001)

- **Volumen nuevo (recomendado):** al montar por primera vez un volumen con
  nombre vacío en `/data/uploads`, Docker copia el propietario y permisos del
  directorio de la imagen (`10001:10001`, `0750`). No requiere pasos manuales.
  Comprobado en luna con un volumen creado con `docker volume create`: el
  contenedor lo vio como `10001:10001 750` y pudo subir archivos.
- **Volumen preexistente con contenido de root:** si el volumen ya tiene
  archivos o directorios creados por `root` (por ejemplo, subidas locales
  anteriores o un volumen inicializado manualmente por root), Docker no
  reaplica el propietario de la imagen. La subida falla con
  `503 STORAGE_UNAVAILABLE`. Antes de desplegar hay que corregir la propiedad
  una sola vez:

  ```bash
  docker run --rm --user 0:0 -v impacta_uploads:/data/uploads \
    --entrypoint chown impacta-backend:latest -R 10001:10001 /data/uploads
  ```

  Si la imagen tiene otro nombre (`IMPACTA_BACKEND_IMAGE`), usar esa imagen.
  Tras el `chown`, verificar con:

  ```bash
  docker run --rm -v impacta_uploads:/data/uploads alpine:latest \
    stat -c '%u:%g %a %n' /data/uploads
  # esperado: 10001:10001 750 /data/uploads
  ```

  No es necesario si `impacta_uploads` es un volumen nuevo.

## Pasos de despliegue

No hay migraciones de base de datos ni cambios en `.env` de Fenix (Compose
sobrescribe `UPLOAD_DIR`).

- Con `compose.fenix.yaml`:

  ```bash
  docker compose -f infrastructure/fenix/compose.fenix.yaml build backend
  docker compose -f infrastructure/fenix/compose.fenix.yaml up -d --no-deps backend
  ```

- Con el camino de `deploy.sh` (compose base + prod):

  ```bash
  ./deploy.sh backend
  ```

Solo se recrea `backend`; `postgres` y `redis` no se recrean y el volumen
`impacta_uploads` se conserva. Si el volumen ya existía con contenido de root,
aplicar el `chown` indicado antes de subir imágenes.

Verificación rápida tras el despliegue:

```bash
docker exec impacta-backend stat -c '%u:%g %a %n' /data/uploads
# esperado: 10001:10001 750 /data/uploads
```

## Verificación en luna

Se construyó la imagen `impacta-backend:pin155-test` con
`flock /tmp/docker-build.lock docker build` y se ejecutó el backend con
rootfs de solo lectura, `cap_drop: ALL`, `no-new-privileges`, `tmpfs /tmp`,
`UPLOAD_DIR=/data/uploads` y el volumen `pin155-test-uploads`, contra un
PostgreSQL efímero con migraciones aplicadas.

Salida relevante:

```text
$ docker run --rm --entrypoint sh impacta-backend:pin155-test -c \
    'id; stat -c "%u:%g %a %n" /data/uploads'
uid=10001(impacta) gid=10001(impacta) groups=10001(impacta)
10001:10001 750 /data/uploads

$ docker inspect --format \
    'ReadonlyRootfs={{.HostConfig.ReadonlyRootfs}} CapDrop={{.HostConfig.CapDrop}} SecurityOpt={{.HostConfig.SecurityOpt}} User={{.Config.User}}' \
    pin155-test-backend
ReadonlyRootfs=true CapDrop=[ALL] SecurityOpt=[no-new-privileges:true] User=10001:10001

$ curl -F commonName='PIN155 Alerce' \
    -F image=@docs/diagnostico-ui/login-390.png \
    -H "Authorization: Bearer <JWT>" http://127.0.0.1:33155/species
HTTP 201
{"imageUrl":"/api/assets/organizations/11111111-1111-4111-8111-111111111111/species/8934ef51-6c4e-4002-8250-41579e0055d5.png", ...}

$ curl -o descargada.png http://127.0.0.1:33155/api/assets/.../8934ef51-....png
GET asset HTTP 200 content-type=image/png
7602cc4afef24c9130779c292ffe9bcb1b53114995fc77bb09ae5dc3c62b0dcc  docs/diagnostico-ui/login-390.png
7602cc4afef24c9130779c292ffe9bcb1b53114995fc77bb09ae5dc3c62b0dcc  descargada.png

$ docker rm -f pin155-test-backend && docker run -d ... \
    -v pin155-test-uploads:/data/uploads ... impacta-backend:pin155-test
$ curl ... http://127.0.0.1:33155/api/assets/.../8934ef51-....png
GET asset tras recrear HTTP 200 content-type=image/png
7602cc4afef24c9130779c292ffe9bcb1b53114995fc77bb09ae5dc3c62b0dcc  descargada.png
```

También se levantó el stack con el propio `infrastructure/fenix/compose.fenix.yaml`
(sin `/etc/impacta/app.env`; solo un override temporal de prueba con
`DATABASE_URL`, `JWT_SECRET` y puerto local, sin variables `UPLOAD`, `MINIO`,
`STORAGE` ni `S3`), usando la imagen real construida del repo con
`flock /tmp/docker-build.lock`:

```text
$ IMPACTA_BACKEND_IMAGE=impacta-backend:pin155-compose-test docker compose \
    -p pin155compose -f infrastructure/fenix/compose.fenix.yaml build backend
# imagen impacta-backend:pin155-compose-test construida desde backend/Dockerfile

$ docker compose ... config (backend)
environment:
  UPLOAD_DIR: /data/uploads
volumes:
  - type: volume
    source: impacta_uploads
    target: /data/uploads

$ docker compose ... exec backend sh -c 'id; echo UPLOAD_DIR=$UPLOAD_DIR; stat -c "%u:%g %a %n" /data/uploads'
uid=10001(impacta) gid=10001(impacta) groups=10001(impacta)
UPLOAD_DIR=/data/uploads
10001:10001 750 /data/uploads

$ docker inspect pin155compose-backend-1
ReadonlyRootfs=true CapDrop=[ALL] SecurityOpt=[no-new-privileges:true] User=10001:10001
volume impacta_uploads -> /data/uploads

$ curl -F commonName='PIN155 Compose Alerce' \
    -F image=@docs/diagnostico-ui/login-390.png \
    -H "Authorization: Bearer <JWT>" http://127.0.0.1:33155/species
HTTP 201
{"imageUrl":"/api/assets/organizations/11111111-1111-4111-8111-111111111111/species/5c1cc6fc-6f38-49d0-bc80-0fa075615069.png", ...}

$ curl -o descargada.png http://127.0.0.1:33155/api/assets/.../5c1cc6fc-....png
GET asset HTTP 200 content-type=image/png
7602cc4afef24c9130779c292ffe9bcb1b53114995fc77bb09ae5dc3c62b0dcc  docs/diagnostico-ui/login-390.png
7602cc4afef24c9130779c292ffe9bcb1b53114995fc77bb09ae5dc3c62b0dcc  descargada.png

$ docker compose ... up -d --force-recreate backend
OLD_ID=a6d5487ae12ccf3d01c83ffbd7dacde5debee378be765fe8fc5ce521e9fd378a
NEW_ID=9e49becd0b280132d187e17fe5e24b3abdd07791f756d2e067767850a9ee4d2b
GET asset tras force-recreate HTTP 200 content-type=image/png
7602cc4afef24c9130779c292ffe9bcb1b53114995fc77bb09ae5dc3c62b0dcc  docs/diagnostico-ui/login-390.png
7602cc4afef24c9130779c292ffe9bcb1b53114995fc77bb09ae5dc3c62b0dcc  descargada.png
```

También se comprobó el caso de un volumen preexistente con directorios
`0:0` (contenido de root):

```text
volumen preexistente con contenido raíz 0:0 -> POST /species: HTTP 503
{"code":"STORAGE_UNAVAILABLE","message":"El almacenamiento de archivos no está disponible."}

tras chown -R 10001:10001 /data/uploads -> POST /species: HTTP 201
```

Los contenedores, volúmenes, red, imagen de prueba y la imagen `alpine:latest`
descargada para la prueba se eliminaron al terminar. No se tocó producción ni
Fenix; no se desplegó nada. La verificación en vivo en Fenix queda pendiente
del despliegue autorizado.
