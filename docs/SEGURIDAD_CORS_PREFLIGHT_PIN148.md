# PIN-148 — Rechazo limpio de preflight CORS

## Hallazgo (S-11)

Un preflight `OPTIONS` con un `Origin` no permitido devolvía `500 Internal server error`
porque el callback de `origin` en `backend/src/main.ts` lanzaba
`new Error('CORS origin not allowed: ...')`. No había fuga de datos ni CORS permisivo,
pero se ensuciaban logs/monitoreo y el cliente recibía un error de servidor.

## Corrección

La política CORS se movió a `backend/src/common/security/cors.ts` (usada por
`main.ts` y por las pruebas):

- Se mantienen exactamente los mismos orígenes permitidos: el origen de producción,
  los de `CORS_ORIGINS` (separados por coma) y `localhost`/`127.0.0.1` solo fuera de
  `NODE_ENV=production`.
- Un origen no permitido responde al callback con `callback(null, false)` en vez de
  lanzar una excepción: el middleware CORS no agrega `Access-Control-Allow-Origin` ni
  otras cabeceras permisivas, y la petición sigue su flujo normal sin 500.
- Sin cabecera `Origin` se conserva el comportamiento previo (permitido, sin ACAO).
- Se conservan `credentials: true` y los métodos `GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS`.

## Pruebas añadidas

- Unitarias: `backend/src/common/security/cors.spec.ts` cubre parseo de `CORS_ORIGINS`,
  orígenes permitidos en producción y desarrollo, origen permitido, origen no permitido
  sin error y sin origen.
- E2E: `backend/test/cors-preflight.e2e-spec.ts` cubre preflight con origen permitido
  (`204` + `Access-Control-Allow-Origin`), origen de producción, origen no permitido
  (sin `500` y sin cabeceras CORS), petición real con origen no permitido y casos sin
  cabecera `Origin`.
