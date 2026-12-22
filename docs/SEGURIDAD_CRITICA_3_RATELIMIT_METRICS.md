# Seguridad crítica 3: rate limit por IP real y métricas protegidas

Fecha: 2026-12-22. Rama: `forja/impacta-ratelimit-metrics` (desde `origin/main`, independiente de #18 y #20).

## 1. Rate limit por IP real del cliente

Problema: el backend detrás de nginx veía una sola IP de proxy, así que el límite global de 30 req/min se compartía entre todo el tráfico externo y un anónimo podía agotar la cuota de los demás.

- Express/NestJS configura `trust proxy` explícitamente en `main.ts` y mediante `TrustProxyMiddleware` (antes de guards/interceptores, para que también aplique en apps de pruebas creadas desde `AppModule`).
- Variable de entorno nueva: **`TRUST_PROXY`**. Formato:
  - vacío/ausente → `1` (un salto confiable: nginx de borde → backend);
  - entero `0..20` → número de saltos confiables (`0` desactiva la confianza en cabeceras);
  - lista separada por comas de IPs/CIDR de proxies confiables (p. ej. `10.88.0.2/32,127.0.0.1/32`). Se rechazan `true`, `*`, comodines o `/0` para impedir confiar en cualquier origen.
- Proxy inverso: los dos nginx del repo (`infra/nginx/impacta.pinguinoseguro.cl.conf` y `infrastructure/fenix/nginx.conf`) ahora **sobrescriben** `X-Forwarded-For` con `$remote_addr` en lugar de usar `$proxy_add_x_forwarded_for`. Un cliente no puede falsificar el valor que el backend confía; si existe una cadena de proxies, `TRUST_PROXY` debe listar solo los hops/CIDR confiables y cada proxy debe reenviar la cadena de forma controlada.
- `ClientIpThrottlerGuard` extiende `ThrottlerGuard` y toma como tracker `req.ip` (calculado por Express con `trust proxy`), normalizado (`::ffff:IPv4` → `IPv4`); nunca lee `X-Forwarded-For` arbitrario por su cuenta.
- Límites revisados: global 30 req/min por IP real; `POST /auth/login` 10/min; `POST /auth/register` 5/min; `POST /auth/oauth/login` 10/min (bajado de 15); `POST /auth/oauth/register` 5/min. No existe aún endpoint de recuperación de contraseña en el backend; cuando se agregue debe usar un límite estricto por IP (y por email/cuenta) y no heredar solo el global.
- Pruebas e2e: dos IPs distintas no comparten cuota; un `X-Forwarded-For` con entradas spoofeadas a la izquierda no evade el límite porque el tracker usa la IP real del extremo confiable.

## 2. `GET /api/metrics` restringido

- Variables de entorno nuevas: **`METRICS_TOKEN`** (Bearer token) y **`METRICS_ALLOWED_IPS`** (lista separada por comas de IPs/CIDR internos). Ambas opcionales; **sin ninguna configurada la ruta responde `404`** (cerrada por defecto).
- Acceso: `Authorization: Bearer <METRICS_TOKEN>` comparado en tiempo constante (`SHA-256` + `crypto.timingSafeEqual`) **o** IP cliente (`req.ip` con `TRUST_PROXY`) dentro de `METRICS_ALLOWED_IPS`. Con configuración presente pero sin credencial/IP permitida responde `403`.
- Contenido: se eliminó la etiqueta `tenant` y la variable `METRICS_TENANT`; las métricas exponen solo método, handler de ruta, estado, histograma, uptime y RSS. Para rutas no emparejadas el handler se etiqueta `unmatched` (no se usa la ruta cruda del cliente).
- El guard solo aplica a `GET /metrics`; `GET /health` sigue público y sin rate limit, por lo que los healthchecks de `docker-compose.yml` y de `infrastructure/fenix/compose.fenix.yaml` (`/health`) no cambian.
- `infrastructure/fenix/nginx.conf` conserva su allowlist interna para `/api/metrics` como defensa en profundidad.

### Configuración en Fenix y monitoreo

- Archivo de entorno en Fenix: el `.env` privado de la raíz del repo, cargado por `docker-compose.yml` (`env_file: - .env`) y `deploy.sh` (`$REPO_ROOT/.env`); según la disposición documentada en Fenix es `/home/jnovoas/proyectos/ONG_Impacta/.env`. Si se usa el compose alternativo `infrastructure/fenix/compose.fenix.yaml`, el archivo es `/etc/impacta/app.env`. Solo se agregan nombres; nunca versionar valores.
  - `TRUST_PROXY=1` (o hops/CIDR confiables si cambia la topología).
  - `METRICS_TOKEN=<token aleatorio>` y/o `METRICS_ALLOWED_IPS=<IPs/CIDR internos>`.
- Prometheus (no hay `prometheus.yml` versionado en el repo; se documenta el scrape a configurar):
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
  El archivo `/etc/prometheus/impacta-metrics-token` debe contener el mismo valor que `METRICS_TOKEN` y permisos restringidos. Alternativa sin token: `METRICS_ALLOWED_IPS` con la IP/CIDR real desde la que scrapea Prometheus (verificar el origen observado; recomendado token). Si Prometheus scrapea vía `https://impacta.pinguinoseguro.cl/api/metrics`, usar también el Bearer token (y `infrastructure/fenix/nginx.conf` exige además origen interno).
- Healthcheck: sin cambios; `GET /health` responde `200` aunque métricas esté cerrado.

## Pendientes

- Aplicar los cambios de nginx (recarga controlada) y desplegar el backend con las variables nuevas en Fenix; no realizado en esta tarea.
- Configurar Prometheus con token/allowlist y verificar el scrape real.
- Si se agrega recuperación de contraseña, aplicarle rate limit estricto propio.
- Re-ejecutar ataques de Argos/Vera y revisar PR antes de fusionar.
