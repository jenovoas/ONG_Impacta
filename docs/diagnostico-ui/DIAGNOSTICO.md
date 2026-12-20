# Diagnóstico de UI y propuesta de diseño — Impacta+

**Fecha de observación:** 20 de diciembre de 2026 (UTC)  
**Host:** `luna` · **Sitio revisado:** <https://impacta.pinguinoseguro.cl>  
**Checkout:** `jenovoas/ong-impacta-diagnosis-design` · base observada `258525e`  
**Alcance:** lectura del sitio y repositorio; solicitudes HTTP GET; pruebas locales de lint, build y tests unitarios. No se enviaron formularios públicos ni se crearon cuentas. No se hicieron cambios de producto ni solicitudes mutantes en producción.

## 1. Recorrido y stack

### Páginas revisadas

| Pantalla/ruta | Estado público observado | Implementación del repo |
|---|---|---|
| `/` | HTTP 200; landing pública con hero, módulos, “cómo funciona”, ilustración de panel, métricas y CTA de demo. | `frontend/src/pages/LandingPage.tsx`; recibe estadísticas por `GET /api/organizations/public-stats`. |
| `/login` | HTTP 200 para el shell SPA; sin enviar credenciales. | `frontend/src/pages/Login.tsx`; sesión JWT y rutas cliente. |
| `/register` | HTTP 200 para el shell SPA; formulario visible, sin enviarlo. | `frontend/src/pages/Register.tsx`; cliente manda `POST /api/auth/register`. Backend `backend/src/auth/auth.controller.ts` tiene la ruta. |
| `/dashboard/overview`, `/portal` | HTTP 200 en la capa web; sin sesión la SPA redirige a `/login`, conforme a `frontend/src/App.tsx`. No se inspeccionaron datos con sesión. | `Overview.tsx`, `PortalDonante.tsx` y `DashboardLayout.tsx`; rutas protegidas por estado de autenticación cliente. |
| Dashboard | No accesible sin sesión creada; no se generó cuenta. | `donations`, `campaigns`, `species`, `missions`, `members`, `organization`. Algunas pantallas consumen API privada. |

Capturas del sitio publicado, viewport CSS de 390×844 y 1440×1000, primera vista de cada ruta:

| Pantalla | 390 px | 1440 px |
|---|---|---|
| Inicio | ![Inicio, 390 px](inicio-390.png) | ![Inicio, 1440 px](inicio-1440.png) |
| Login | ![Login, 390 px](login-390.png) | ![Login, 1440 px](login-1440.png) |
| Registro | ![Registro, 390 px](registro-390.png) | ![Registro, 1440 px](registro-1440.png) |

### Stack y CI del repo

- Monorepo con **backend NestJS 11 + Prisma 5**, **frontend React 19 + Vite + React Router**, PostgreSQL, y `landing/` con **Next.js 16**. El README identifica explícitamente Next como referencia no desplegada; el HTML del sitio publicado carga artefactos `/assets/...` de Vite y concuerda con `frontend/`.
- `frontend/src/App.tsx` concentra rutas, usa lazy loading; sesión vive en `useAuthStore` y páginas de dashboard requieren token.
- CI: `.github/workflows/ci.yml`. Backend corre `npm ci`, Prisma generate/migrate deploy, lint, build, Jest y E2E con Postgres de servicio. Frontend y landing ejecutan `npm ci`, lint y build.
- `landing/` no es la experiencia publicada observada: la raíz ofrece `/` y `/_not-found` prerenderizados. No confundir su build correcto con el frontend en producción.

## 2. Qué funciona y qué sigue siendo maqueta o no está verificado

| Área | Evidencia de código/HTTP | Conclusión acotada |
|---|---|---|
| Landing y métricas | `LandingPage.tsx` hace GET a `/api/organizations/public-stats`; la ruta está en `organizations.controller.ts`. El GET real respondió `200 application/json`: `speciesCount`, `totalDonated`, `donationsCount`, `missionsCount`, `orgsCount`, `membersCount`, todos `0`. | El conteo está conectado al backend; el valor cero es dato devuelto, no número decorativo. La ventana “Panel de Control / Impacta+ en la red” es una ilustración fija con métricas dinámicas, no un acceso a un dashboard público. |
| Solicitud de demo | Landing manda `POST /api/demo-requests` con nombre, email, organización y teléfono. `demo-requests.controller.ts` marca POST como público; service persiste a `demoRequest`. No se hizo POST en producción. `GET /api/demo-requests` respondió 401, como corresponde al listado protegido. | El formulario parece conectado por código a una persistencia real, pero su entrega/seguimiento y envío exitoso quedan sin comprobar. La CTA “Demo” abre solicitud; no se vio una demo en vivo o cuenta de prueba. |
| Alta de organización | `Register.tsx` recoge nombre de org, slug, email y contraseña, luego llama `/auth/register`; `AuthController` tiene `@Post('register')` y `AuthService` crea usuario/organización. GET a `/register` solo sirvió la SPA. No se hizo POST ni se creó una cuenta. OAuth providers respondió `configured:false` en Google, Facebook y GitHub. | La interfaz y endpoint existen; no se verificó alta productiva de extremo a extremo ni confirmación por correo, validación operacional o política de aprobación. Presentar con cuidado hasta acordar el proceso de incorporación. |
| Donaciones/pagos | `DonationsController` define API autenticada de donaciones y callback público. `DonationsService.create()` asigna `gatewayRef` con prefijo `mock_ref_` y devuelve `/pay/<ref>`. No se encontró ruta `/pay` en `frontend/src/App.tsx` ni módulo de proveedor de pago en `backend/src/modules`. GET `/api/donations` anónimo respondió 401. | Registro interno y estado callback existen en forma parcial; cobro real no acreditado. No anunciar pago, checkout ni donación online disponible. Propuesta de copy: “El módulo de donaciones con pago en línea está pendiente por implementar y forma parte de la hoja de ruta.” |
| Voluntariado/miembros | `Members.tsx` es módulo de panel; endpoints `/members` están bajo guard/roles. No hay ruta pública de inscripción de voluntariado en `App.tsx`. | Directorio operativo privado, no alta pública de voluntarios. Copy sugerido: “La inscripción de voluntariado está pendiente por implementar; hoy el equipo puede organizar su directorio desde el panel.” Dueño debe definir formulario, consentimiento y datos mínimos. |
| Campañas, especies, misiones | Páginas y módulos API existen (`Campaigns`, `Species`, `Missions`); esos módulos no son accesibles sin sesión. La landing incluye claims de offline, trazabilidad, reportes y listado visual. | Separar capacidad implementada de capacidad con evidencia de uso real. El modo sin conexión, exportaciones y operación con datos reales quedan sin validar en este diagnóstico. No poblar la web con registros ficticios. |
| Contenido | Hero general y tarjetas son copy de producto; la vista de “datos agregados” mezcla diseño fijo con contadores API. En captura publicada los contadores están en 0. Footer no muestra email de contacto. `DISENO_IDENTIDAD_VISUAL.md` aún contiene muestras `via.placeholder.com`. | Sustituir los ceros por estado informativo sin fingir actividad. Falta relato y material institucional real: propósito, caso piloto, métricas aprobadas, fotografías con derechos, logos válidos y nombres de responsables. No usar datos de ejemplo en código o producción. |

Las solicitudes HTTP GET ejecutadas (20-12-2026): `/` 200; `/login` 200; `/register` 200; `/dashboard/overview` 200; `/portal` 200; `/api/organizations/public-stats` 200; `/api/health` 200 con `{"status":"ok","service":"impacta-backend",...}`; `/api/auth/oauth/providers` 200 con tres proveedores `configured:false`; `/api/demo-requests` 401; `/api/donations` 401. Un 200 en ruta de frontend indica entrega del shell SPA, no acceso autorizado ni operación completa.

## 3. Bloqueos para presentarla como producto listo

### P0 — antes de captar solicitudes

1. **Clarificar alta y atención.** El registro crea organización/administrador en código, pero falta validar el ciclo real, los campos, onboarding, soporte, errores, aviso legal y recuperación de cuenta. Confirmar si el alta debe ser abierta o aprobada por Pingüino Seguro/ONG Impacta.
2. **No afirmar pagos activos.** `mock_ref_*` y ausencia de checkout `/pay` bloquean donación con pago real. Para la vitrina, describir este módulo como pendiente por implementar / hoja de ruta.
3. **Resolver claims de voluntariado.** Hay directorio privado, pero no una inscripción pública. Diferenciar gestión interna de recepción de postulaciones.
4. **Aclarar actividad real.** Mostrar seis contadores en cero no aporta prueba social y el texto “Únete a la red ... ya están transformando” supone organizaciones activas. El dueño debe confirmar cifras y alcance antes de afirmar red existente.
5. **Accesibilidad móvil básica.** En 390 px, `documentElement.scrollWidth=400`; botones de las cuatro tarjetas de módulo miden 33 px de alto. Landing publicada declara `lang="en"` aunque el contenido es español y no presenta `<main>`. Esos puntos requieren corrección y revisión de foco/teclado.

### P1 — estabilidad, rendimiento y contenido

- Lighthouse móvil en landing: **Accessibility 98**, Best Practices 96, SEO 83, Agentic Browsing 50. Hallazgos: landmark main ausente, meta description ausente y robots.txt inválido. Lighthouse detectó fallos WebGL al ejecutarse en navegador de auditoría con GPU deshabilitada; no se deben atribuir todos esos errores al equipo de un visitante. El primer recorrido normal registró 0 errores y 5 advertencias: `THREE.Clock` deprecado y cuatro mensajes de driver sobre `ReadPixels`/GPU stall.
- Traza de laboratorio de la raíz: LCP **3.616 ms**, CLS **0**, TTFB 12 ms, render delay 3.604 ms; no hay datos CrUX para esta página. No es medición de campo ni debe generalizarse a todos los dispositivos.
- Build local de Vite reporta chunk `LandingPage` de **913,90 kB** sin gzip (**241,70 kB gzip**), por encima del aviso de 500 kB. Landing carga EarthBackground/Three.js; considerar poster estático o carga diferida para móviles/reduced motion.
- Inputs del alta tienen etiquetas visuales; revisar asociación `htmlFor/id`, gestión de errores, teclado, contraste real, tamaño de toque, zoom 200/400%, `prefers-reduced-motion`, y diálogos. Lighthouse score por sí solo no acredita WCAG 2.2 AA.
- La cabecera en móvil no se adapta bien: overflow medido 10 px. El texto `lang` y estructura semántica requieren ajuste. No hay constancia de auditoría manual completa WCAG.
- Se encontró warning de Three.js `Clock` deprecated. No hubo errores en consola durante primer recorrido, pero la auditoría Lighthouse aislada provocó errores WebGL en su sandbox. No se probó consola de cada módulo privado con sesión.
- Copy de la landing alterna “Demo”, “Solicitar demostración gratis” y “Acceso Impacta” aunque el último también abre el modal de demo; aclarar intención de cada CTA. Usar solo contactos reales de Pingüino Seguro si el dueño decide añadir contacto.

### Salida de verificaciones locales

Dependencias instaladas con `npm ci` por proyecto. Salidas clave:

| Comando | Resultado |
|---|---|
| `cd backend && npx eslint "{src,apps,libs,test}/**/*.ts"` | **Exit 0**, sin diagnósticos. Se evitó `npm run lint` porque el script del backend añade `--fix` y podía modificar archivos; se ejecutó ESLint equivalente sin autocorrección. |
| `cd backend && npm run build` | **Exit 0**, `nest build`. |
| `cd backend && npm test -- --runInBand` | **Exit 0**; 22 suites y 63 tests pasan. |
| Backend `npm run test:e2e` | **No ejecutado.** La suite `backend/test/helpers/reset-db.ts` ejecuta TRUNCATE sobre las tablas de la DB configurada; no se aprovisionó una instancia aislada para este diagnóstico y el alcance prohíbe migraciones. |
| `cd frontend && npm run lint` | **Exit 0**, sin diagnósticos. |
| `cd frontend && npm run build` | **Exit 0**; `tsc -b` y Vite concluyen. Vite avisa que `LandingPage` excede 500 kB. |
| `cd landing && npm run lint` | **Exit 0** con 1 warning: `@next/next/no-page-custom-font` en `landing/src/app/layout.tsx:17`. |
| `cd landing && npm run build` | Compila y prerenderiza; termina **Exit 1** al detenerse Next.js con `SecurityFatalError`: la versión instalada está afectada por vulnerabilidad conocida y recomienda actualizar Next.js. No se ejecutó upgrade en este encargo de solo documentación. |

`npm ci` informó auditorías de dependencias: backend 29 (27 moderate, 1 high, 1 critical), frontend 13 (8 moderate, 3 high, 2 critical), landing 12 (11 moderate, 1 critical). No se ejecutó `npm audit` detallado ni se tocaron lockfiles para corregirlas.

## 4. Propuesta para aprobar

Las horas/días son **estimaciones aproximadas** de trabajo de diseño y frontend, sujetas a contenido y aprobación. No incluyen implementación de integración de pagos ni cambios de backend.

### Opción A — Impacta sobria (recomendada)

**Dirección.** Conservar carbón, blanco, azul Impacta y verde Restore (según `DISENO_IDENTIDAD_VISUAL.md`), con contraste y carácter; bajar el glow y hacer que el contenido sea protagonista. Reemplazar claims grandiosos por verbos concretos y estados verificables. Mantener 3D solo como detalle; tener alternativa estática respetando movimiento reducido.

| Pantalla | Cambio propuesto |
|---|---|
| Inicio | Hero: “Una plataforma para ordenar el trabajo y mostrar el impacto de tu organización”, sujeto a aprobación; botones con destinos inequívocos “Solicitar una demo” y “Ver cómo funciona”. Sección breve de capacidades hoy / hoja de ruta. Métricas vacías por “Todavía no hay actividad pública” o retirarlas hasta tener datos autorizados. Caso real solo si dueño aporta autorización y cifras. |
| Plataforma/módulos | Cards de socios, campañas, especies y terreno con alcance exacto. Donaciones en hoja de ruta; gestión privada de miembros diferenciada de inscripción de voluntariado. |
| Alta | Encabezado que explique resultado, pasos siguientes, quién recibe la solicitud y plazo solo si el dueño lo confirma. No pedir información personal que no sea necesaria. CTA adicional “Conversar sobre la incorporación” si se aporta correo real. |
| Login | Ayuda de acceso, recuperación, vínculo de registro; errores claros y teclado. Confirmar canal real de soporte antes de agregarlo. |
| Registro | Mantener campos actuales solo tras validar dueño; informar condiciones de slug y qué pasa al pulsar crear. Si requiere revisión, comunicar “solicitud recibida” y estado, no prometer acceso inmediato. |
| Pie | Propósito de ONG, operador, privacidad/contacto real y enlaces acordados. No inventar datos institucionales. |

**Estimación:** 3–5 jornadas de contenido/diseño/frontend. Primer orden: semántica y móvil (0,5–1 j), copy y jerarquía (1 j), componentes/CTAs y estados reales (1–2 j), pulido y revisión accesible (0,5–1 j).

### Opción B — Editorial de territorio

**Dirección.** Composición clara cálida, tipografía de títulos con carácter, áreas oscuras puntuales para conservar parentesco con el producto y acentos azules/verdes. Fotografía documental real de territorio y trabajo, siempre entregada/autorizada por ONG Impacta; nada de stock que parezca evidencia de proyectos.

| Pantalla | Cambio propuesto |
|---|---|
| Inicio | Relato institucional primero: problema, labor, cómo Impacta+ ayuda. Hero fotográfico con texto corto; cifras y resultados solo con fuente/fecha aprobadas. |
| Módulos | Bloques narrativos con una imagen real por capacidad; “disponible”, “en piloto” o “pendiente por implementar” se define por confirmación de dueño. |
| Alta | Proceso explicado editorialmente, formulario de 3–4 pasos solo si la validación confirma necesidad; alternativa de contacto oficial. |
| Login/registro | Mantener continuidad con colores, estructura accesible y layout compacto; mensajes con tono institucional. |
| Pie | Datos legales, equipo, contacto institucional y políticas que aporte la ONG. |

**Estimación:** 4–6 jornadas, incluye selección/preparación de imágenes y más validación editorial.

### Orden recomendado de implementación

1. Aprobación de tono, datos, destino de CTAs y estado real de alta/pago/voluntariado (**dueño**, previo a diseño final).
2. P0 técnico de landing: overflow, idioma, landmark, estados vacíos honestos y distinción de CTAs.
3. Contenido real aprobado y de fuente identificada; reemplazar arte/maquetas por texto, fotos y datos reales.
4. Pulido de pantallas de alta/login y navegación móvil/accesible.
5. Rendimiento, Lighthouse/lectores y revisión final; después decidir implementación separada para pago real.

### Preguntas abiertas (con propuesta por defecto)

1. ¿Registro abierto o solicitud revisada? **Por defecto:** mantener registro visible solo si el dueño puede recibir y atender altas; mostrar claramente pasos reales.
2. ¿Qué email de Pingüino Seguro atiende las demos? **Por defecto:** mantener el formulario existente y no mostrar email hasta confirmar una dirección real del dominio.
3. ¿Hay ONGs, cifras o fotos aprobadas para publicar? **Por defecto:** no publicar prueba social ni cifras; usar estado “sin actividad pública todavía” y ocultar nombres/fotos.
4. ¿Voluntariado es captación de personas o gestión de voluntarios ya incorporados? **Por defecto:** explicar el directorio privado como gestión interna y marcar inscripción pública como pendiente por implementar.
5. ¿Cuándo se ofrecerán pagos? **Por defecto:** no usar CTA “donar” ni afirmar cobro hasta tener proveedor, checkout, callback, recibos y prueba de conciliación.
6. ¿Qué identidad manda: el sistema oscuro de Impacta+ o el tono más institucional de la ONG? **Por defecto:** opción A, conservar tokens de Impacta+ con uso más sobrio y resolver las muestras placeholder de la guía.

## 5. Evidencia, comandos y límites

- **Rama:** `jenovoas/ong-impacta-diagnosis-design`; branch inicial observado en este checkout.
- **Archivos de evidencia visual:** `inicio-390.png`, `inicio-1440.png`, `login-390.png`, `login-1440.png`, `registro-390.png`, `registro-1440.png`. Tomados del sitio publicado; contienen solo contenido público, no datos de formulario.
- **Código principal:** `frontend/src/App.tsx`, `frontend/src/pages/LandingPage.tsx`, `Login.tsx`, `Register.tsx`, `Donations.tsx`, `Members.tsx`; backend `auth/auth.controller.ts`, `modules/demo-requests/*`, `modules/donations/*`, `modules/organizations/organizations.controller.ts`; CI `.github/workflows/ci.yml`; identidad `DISENO_IDENTIDAD_VISUAL.md`.
- **Comandos/observación:** `hostname` → `luna`; `curl -I https://impacta.pinguinoseguro.cl` → HTTP/2 200; `curl` GET de rutas/API según tabla anterior; Playwright para capturas y DOM; Lighthouse móvil; traza Performance; `npm ci` y comandos de lint/build/tests en tabla anterior.
- **No comprobado:** POST de registro y demo en el sitio publicado; sesión real, alta de voluntario, flujo de donación/pago, permisos de cada rol y datos de dashboard; entrega/seguimiento de solicitudes; prueba completa de lector de pantalla/WCAG manual; comportamiento de usuarios reales/CrUX; estado remoto de GitHub Actions. Los 200 de rutas SPA no prueban esos flujos.
- **Cautela de las fuentes:** el índice codebase-memory disponible estaba desactualizado respecto de su checkout (`indexed_at` 17-12; SHA indexado distinto a SHA del repo local), así que las conclusiones se basan en los archivos inspeccionados directamente y la observación web, no en inferencias del índice.

