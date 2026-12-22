# Seguridad crítica 3: rate limit por IP real y métricas protegidas

Fecha: 2026-12-22. Rama: `forja/impacta-ratelimit-metrics` (integrada con `origin/main` y la rama de #20).

## 1. Rate limit por IP real del cliente

Problema original: el backend detrás de nginx veía una sola IP de proxy; además, confiar en un conteo fijo de saltos permitía que un peer no confiable falsificara `X-Forwarded-For` y evadiera el límite (y entrar a `/metrics` con allowlist de IP).

Diseño corregido:

- **Sin proxy confiable por defecto.** Si `TRUST_PROXY` está ausente o vacío, Express usa `trust proxy = false`: la IP es la del socket y nunca se lee `X-Forwarded-For`. No se admiten números de saltos, `true`, `*` ni `/0`.
- **Variable de entorno `TRUST_PROXY`:** únicamente lista separada por comas de IPs/CIDR de proxies confiables. Valores por entorno:
  - `development` local directo y tests sin proxy: vacío (`TRUST_PROXY=`), sin proxies confiables.
  - Tests que simulan nginx local: `127.0.0.1/32` (fijado dentro del test, no default).
  - **Fenix** (`cloudflared -> nginx -> backend`, red local Docker `172.24.0.0/16`, peer observado del gateway `172.24.0.1`): `TRUST_PROXY=172.24.0.0/16`. El backend confía solo en el CIDR del nginx; si se conoce la IP fija del contenedor nginx puede acotarse a `/32`.
  - Kingu/borde con `infra/nginx` directo al backend: configurar el CIDR/IP exacto desde el que nginx llega al backend (en la topología documentada Kingu es `10.88.0.2/32` por WireGuard; ajustar si cambia la red); nunca un rango público ni el rango del gateway por defecto.
- Configurado en `main.ts` y en `TrustProxyMiddleware` global (antes de guards/interceptores, también en apps de pruebas).
- `ClientIpThrottlerGuard` extiende `ThrottlerGuard` y usa `req.ip` normalizado (`::ffff:IPv4` → IPv4); no lee `X-Forwarded-For` por su cuenta.
- **Proxies del repo:**
  - `infra/nginx/impacta.pinguinoseguro.cl.conf` (borde directo Kingu): conserva `X-Forwarded-For $remote_addr` (sobrescribe cualquier valor del cliente); no usa `$proxy_add_x_forwarded_for`.
  - `infrastructure/fenix/nginx.conf` (Fenix, `cloudflared -> nginx`): agrega `set_real_ip_from 172.24.0.0/16;` y `real_ip_header CF-Connecting-IP;`. Nginx reescribe `$remote_addr` con la IP real del cliente y luego envía `X-Forwarded-For $remote_addr` al backend. El backend confía únicamente en el CIDR del nginx (`TRUST_PROXY=172.24.0.0/16`). Si el peer de cloudflared se fija a una sola IP, se puede estrechar `set_real_ip_from` a `172.24.0.1/32`.
- **Puertos de desarrollo:** `docker-compose.yml` publica el backend solo en loopback (`127.0.0.1:3001:3001`) en lugar de `0.0.0.0:3001`; `docker-compose.prod.yml` ya lo publica solo en `10.88.0.1:3102` por WireGuard.
- Límites revisados: global 30 req/min por IP real; `POST /auth/login` 10/min; `POST /auth/register` 5/min; `POST /auth/oauth/login` 10/min (bajado de 15); `POST /auth/oauth/register` 5/min. No existe aún endpoint de recuperación de contraseña en el backend; cuando se agregue debe usar un límite estricto por IP (y por email/cuenta) y no heredar solo el global.
- Pruebas e2e: dos IPs detrás de proxy confiable no comparten cuota; XFF spoofeado a la izquierda con proxy confiable no evade; un peer no confiable con `X-Forwarded-For` falsificado usa la IP del socket (misma cuota para todas las cabeceras falsas); límites de login/registro.

## 2. `GET /api/metrics` restringido

- Variables de entorno nuevas: **`METRICS_TOKEN`** (Bearer token) y **`METRICS_ALLOWED_IPS`** (lista separada por comas de IPs/CIDR internos). Sin ninguna configurada la ruta responde `404` (cerrada por defecto).
- Acceso: `Authorization: Bearer <METRICS_TOKEN>` comparado en tiempo constante (`SHA-256` + `crypto.timingSafeEqual`) **o** IP cliente calculada con `TRUST_PROXY` (y solo proxies confiables) dentro de `METRICS_ALLOWED_IPS`. Con configuración presente pero sin credencial/IP permitida responde `403`.
- En Fenix el acceso público pasa por `cloudflared -> nginx -> backend`; `infrastructure/fenix/nginx.conf` ya **no** tiene allowlist de rangos privados para `/api/metrics` (el rango del gateway `172.16/12` habría dejado pasar tráfico público). **`/api/metrics` en Fenix queda autorizado solo por `METRICS_TOKEN`**; no configurar `METRICS_ALLOWED_IPS` con el rango del gateway/nginx para esa ruta pública.
- Contenido: se eliminó la etiqueta `tenant` y la variable `METRICS_TENANT` (también de `infrastructure/fenix/compose.fenix.yaml`); las métricas exponen solo método, handler de ruta, estado, histograma, uptime y RSS. Para rutas no emparejadas el handler se etiqueta `unmatched` (no la ruta cruda del cliente).
- El guard solo aplica a `GET /metrics`; `GET /health` sigue público y sin rate limit, por lo que los healthchecks de `docker-compose.yml` y de `infrastructure/fenix/compose.fenix.yaml` (`/health`) no cambian.

### Configuración en Fenix y monitoreo

- Archivo de entorno en Fenix: `.env` privado de la raíz del repo cargado por `docker-compose.yml` (`env_file: - .env`) y `deploy.sh` (`$REPO_ROOT/.env`); en la disposición documentada de Fenix es `/home/jnovoas/proyectos/ONG_Impacta/.env`. Si se usa el compose alternativo `infrastructure/fenix/compose.fenix.yaml`, el archivo es `/etc/impacta/app.env`. Solo se agregan nombres; nunca versionar valores.
  - `TRUST_PROXY=172.24.0.0/16` (CIDR local del nginx en Fenix; sin valor por defecto en código).
  - `METRICS_TOKEN=<token aleatorio>` (recomendado; `/metrics` en Fenix solo por token).
  - `METRICS_ALLOWED_IPS=` vacío en Fenix para la ruta pública; usar solo para scrapes directos internos si se necesita.
- Prometheus (no hay `prometheus.yml` versionado en el repo; scrape a configurar):
  ```yaml
  scrape_configs:
    - job_name: impacta-backend
      metrics_path: /metrics
      authorization:
        type: Bearer
        credentials_file: /etc/prometheus/impacta-metrics-token
      static_configs:
        - targets: ['10.88.0.1:3102'] # backend directo por WireGuard en Fenix
  ```
  El archivo `/etc/prometheus/impacta-metrics-token` debe contener el mismo valor que `METRICS_TOKEN` y permisos restringidos. Si Prometheus scrapea vía `https://impacta.pinguinoseguro.cl/api/metrics` (`cloudflared -> nginx`), usar el mismo Bearer token; no depender de allowlist por IP del gateway.
- Healthcheck: sin cambios; `GET /health` responde `200` aunque métricas esté cerrado.

## Pendientes

- Recargar nginx con `real_ip_header CF-Connecting-IP`/`set_real_ip_from 172.24.0.0/16` (Fenix) y `X-Forwarded-For $remote_addr` (Kingu), y desplegar el backend con `TRUST_PROXY` y `METRICS_TOKEN` configurados; no realizado en esta tarea.
- Configurar Prometheus con token y verificar el scrape real.
- Si se agrega recuperación de contraseña, aplicarle rate limit estricto propio.
- Re-ejecutar ataques de Argos/Vera y revisar PR antes de fusionar.
