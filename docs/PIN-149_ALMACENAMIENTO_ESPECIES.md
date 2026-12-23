# PIN-149 — Almacenamiento de assets y subida de especies

Fuente: hallazgo S-12 del pentest 2026-12-22 de ONG Impacta (Informativa,
CVSS 4.0 0.0; funcionalidad rota, no vulnerabilidad).

## Diagnóstico

Se reprodujeron dos fallos independientes:

1. `GET /assets/ping` y `GET /assets/*` devolvían 404 (`Cannot GET ...`)
   porque `StorageController` existía pero **no estaba declarado en
   `StorageModule`**, y `StorageModule` no estaba importado en `AppModule`.
2. `POST /species` y `PATCH /species/:id` con imagen devolvían 500 antes de
   crear/actualizar el registro porque `StorageService` solo hablaba con
   MinIO/S3 (`MINIO_*` ausente en producción), sin fallback local ni manejo
   de errores de infraestructura. Además, el `FileInterceptor` no tenía
   límite de tamaño y el nombre del archivo se construía con
   `file.originalname` (sin validar tipo real ni límites).

## Corrección

- **Controlador y módulo**: `StorageModule` registra `StorageController` y
  `AppModule` importa `StorageModule`. `GET /assets/ping` responde 200 y
  `/assets/<clave>` sirve imágenes con `Content-Type` derivado de la
  extensión permitida y `X-Content-Type-Options: nosniff` (cabecera global).
  Los assets tienen límite propio de 300 req/min por IP para no heredar el
  límite global de 30/min cuando el catálogo carga varias imágenes.
- **Almacenamiento**: si `MINIO_ENDPOINT` está definido se mantiene el
  driver S3/MinIO; si no, se usa disco local en `UPLOAD_DIR` (por defecto
  `<tmpdir>/impacta-uploads`), creando el directorio de forma recursiva. Los fallos de
  escritura/lectura devuelven 503 controlado en lugar de 500. Los archivos
  inexistentes devuelven 404 controlado (`ASSET_NOT_FOUND`).
- **Validación OWASP ASVS L1 para subidas**:
  - tipo real validado por **magic bytes** (JPEG, PNG, WebP); se rechazan
    SVG/GIF/HTML y contenidos con MIME declarado incongruente (400 con
    `INVALID_FILE_TYPE` / `FILE_TYPE_MISMATCH`);
  - **límite de 5 MB** por archivo en Multer (413) y en la validación del
    servicio;
  - **nombre generado** por el servidor (`<uuid>.<ext>` derivado del
    contenido); se ignora por completo `originalname`;
  - **sin path traversal**: las claves de asset se validan por segmentos y
    se resuelven dentro de `UPLOAD_DIR`, rechazando `..`, rutas absolutas,
    backslashes, bytes nulos y caracteres no permitidos; los intentos de
    traversal devuelven 4xx;
  - **autorización/tenant**: sin JWT devuelve 401; rol distinto de ADMIN
    devuelve 403; cabecera `x-tenant-id` ajena devuelve 403; una operación
    sobre una especie de otro tenant devuelve 404 sin subir archivo.
- **URL pública**: los assets locales se exponen como
  `/api/assets/<organizaciones>/<org>/species/<uuid>.<ext>`, compatible con
  el proxy inverso `/api/` → backend.

## Archivos tocados

- `backend/src/modules/storage/file-validation.ts` (nuevo)
- `backend/src/modules/storage/storage.service.ts`
- `backend/src/modules/storage/storage.controller.ts`
- `backend/src/modules/storage/storage.module.ts`
- `backend/src/modules/storage/file-validation.spec.ts` (nuevo)
- `backend/src/modules/storage/storage.service.spec.ts` (nuevo)
- `backend/src/modules/species/species.controller.ts`
- `backend/src/modules/species/species.service.spec.ts` (nuevo)
- `backend/src/app.module.ts`
- `backend/test/pin-149-species-storage.e2e-spec.ts` (nuevo)
- `.env.example`, `backend/.gitignore`

No se modificaron Dockerfiles, migraciones ni configuración de producción.
No se aplicaron migraciones ni se desplegó nada.

## Pruebas

- Unitarias: `file-validation.spec.ts`, `storage.service.spec.ts`,
  `species.service.spec.ts` (detección por contenido, límites, generación de
  nombre, traversal, 404/503, aislamiento de tenant).
- E2E: `backend/test/pin-149-species-storage.e2e-spec.ts` (ping público,
  subida válida y descarga, PATCH válido, otro tenant 404, sin auth 401,
  MEMBER 403, `x-tenant-id` ajena 403, tipo/MIME/SVG 400, >5 MB 413, path
  traversal 4xx, asset inexistente 404).
- Comandos locales ejecutados: `npm run lint`, `npm run build`,
  `npm run test`, `npm run test:e2e` (PostgreSQL efímero en Docker,
  `localhost:5435`, `DATABASE_URL=...schema=test`).

## Pendientes operativos

- ~~En producción definir `UPLOAD_DIR` a un directorio persistente y
  escribible por el usuario del contenedor (montar un volumen con permisos
  acordes al usuario no root de PIN-146). Sin volumen, las imágenes
  sobreviven reinicios del proceso pero no la recreación del contenedor.~~
  Resuelto en PIN-155 con el volumen `impacta_uploads` montado en
  `/data/uploads` y `UPLOAD_DIR=/data/uploads`
  ([`docs/VOLUMEN_SUBIDAS_PIN155.md`](VOLUMEN_SUBIDAS_PIN155.md)); requiere
  desplegar el cambio en Fenix.
- Si se prefiere MinIO/S3, configurar `MINIO_ENDPOINT` y credenciales; el
  driver se activa automáticamente.
- Repetir la verificación en vivo tras autorizar despliegue:
  `GET /api/assets/ping` → 200; subir imagen válida → 201 y asset 200;
  archivo inválido → 400/413.
