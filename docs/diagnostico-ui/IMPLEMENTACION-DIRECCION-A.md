# Implementación de Dirección A — Impacta sobria

Fecha: 2026-12-20 · Host: Luna · Rama: `codex/impacta-sobria-p0-p1`, creada desde `jenovoas/ong-impacta-diagnosis-design` para conservar el diagnóstico.

## Cambios

- Landing de la aplicación: header adaptado a móvil, marca compacta, controles táctiles de al menos 44 px, fondo carbón estático, contraste reforzado y retirada del componente Three.js del primer render. El bundle de la landing bajó de aproximadamente 914 kB (241.7 kB gzip) a 28.15 kB (5.81 kB gzip); medida del chunk de landing en el build local.
- Cero métricas públicas: el estado vacío dice “Sin actividad publicada todavía” y explica que se actualizará con datos reales. Errores de carga muestran indisponibilidad, no ceros.
- Demo: conserva la solicitud conectada a `POST /api/demo-requests`, con CTA “Solicitar demo”, sin emoji de cohete ni promesa de tiempo de respuesta. Pagos/donaciones y alta pública de voluntariado se presentan como pendientes por implementar/en hoja de ruta. Retiradas métricas y afirmaciones visuales ficticias.
- Login/registro: eliminado el autorrelleno de credenciales ficticias; etiquetas y controles táctiles ajustados.
- Landing: `lang="es"`, `<main>`, meta description; robots.txt servido como `text/plain` con reglas válidas.
- Next.js: actualizado de 16.4.2 a 16.4.5, mismo major. `npm audit` previo indicó que las siete advisories de Next afectaban versiones hasta 16.4.4; el build local de 16.4.5 pasó. No se hizo un cambio mayor. `npm install` aún informó vulnerabilidades en otras dependencias; no se afirma que la auditoría completa esté limpia.

## Evidencia de verificación

Playwright local (Vite, sin enviar formularios; respuesta de stats interceptada localmente con seis ceros para comprobar el estado vacío):

| Pantalla | Móvil | Escritorio |
|---|---|---|
| Inicio | [390×844](despues/inicio-390.png) | [1440×1000](despues/inicio-1440.png) |
| Login | [390×844](despues/login-390.png) | [1440×1000](despues/login-1440.png) |
| Registro | [390×844](despues/registro-390.png) | [1440×1000](despues/registro-1440.png) |

Mediciones DOM Playwright: inicio móvil `scrollWidth=390`, sin solape entre marca/login, `<main>` presente, estado vacío presente y objetivos interactivos visibles ≥44×44 px; inicio escritorio `scrollWidth=1440`. Login y registro: scrollWidth coincide con viewport en 390 y 1440 px; ningún objetivo visible medido quedó debajo de 44×44 px. Registro: cuatro campos asociados a etiquetas.

Comandos ejecutados desde los respectivos directorios:

- `frontend`: `npm run lint` (0); `npm run build` (0; LandingPage 28.15 kB, 5.81 kB gzip).
- `backend`: `npx eslint "{src,apps,libs,test}/**/*.ts"` (0, sin `--fix`); `npm run build` (0); `npm test -- --runInBand` (22 suites, 63 tests pasaron). No se ejecutó E2E destructivo.
- `landing`: `npm run lint` (0, sin avisos); `npm run build` (0, compilación, TypeScript y prerender correctos).
- `git diff --check` (0); `curl -sS -D - http://127.0.0.1:5173/robots.txt` respondió HTTP 200 y `Content-Type: text/plain`.

No se comprobó producción ni se enviaron formularios. No se hizo merge, despliegue ni migración. La medición visual corresponde a servidores locales; el backend conectado a servicios reales no fue ejercitado.

## Estado de ramas

- Revalidación completada en `jnovoas/impacta-revalidacion` y fusionada en `main` mediante el commit `3be2422`.
- Correcciones de Vera (sin merge) en `jnovoas/impacta-vera-fixes`.
