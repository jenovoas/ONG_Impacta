# Resumen ejecutivo — Impacta+

**Diagnóstico del 20-12-2026 · checkout `jenovoas/ong-impacta-diagnosis-design` · host Luna**

Impacta+ ya tiene una landing pública, login/registro y una aplicación React con módulos de gestión. La landing obtiene sus contadores de una API real, pero el endpoint devolvió cero en todas las métricas al revisar. El formulario para solicitar demo está conectado a una ruta que guarda solicitudes; no se envió ningún formulario. El registro de organización está implementado en el cliente y el backend, pero no se creó una cuenta para comprobarlo en producción.

La mayor brecha de producto visible es donaciones: el servicio genera una referencia `mock_ref_*` y devuelve una URL `/pay/...`, pero no existe ruta de pago en el frontend ni integración de proveedor acreditada por el código inspeccionado. No presentar cobros como disponibles. El alta inicial sí se ofrece en `/register`, aunque falta validar con el dueño el proceso operativo, datos requeridos y atención posterior. No hay formulario público de voluntariado; el directorio de miembros requiere acceso.

## Prioridades

| Prioridad | Acción propuesta | Evidencia / criterio |
|---|---|---|
| **P0** | Ajustar la promesa de pago y las CTAs: describir donaciones y voluntariado como pendientes de habilitar hasta contar con el flujo completo; mantener solicitud de demo como canal conectado. Acordar con el dueño cómo atender las altas reales. | La creación de donación devuelve `mock_ref_*`; `/pay` no está implementado en las rutas React. La demo usa `POST /api/demo-requests`. |
| **P0** | Corregir el overflow de 10 px a 390 px; poner `lang="es"` y un landmark `<main>` en la landing. | En viewport 390, `scrollWidth=400`; HTML publicado declara `lang="en"`; landing no tiene `<main>`. |
| **P1** | Sustituir ceros por una presentación honesta cuando no haya datos: “Sin actividad publicada todavía” con explicación. Confirmar con el dueño métricas autorizadas y textos institucionales antes de publicarlas. | `GET /api/organizations/public-stats` respondió seis métricas en cero. |
| **P1** | Afinar el peso de la landing y reducir dependencia de WebGL para el primer render; perseguir LCP de laboratorio inferior a 2,5 s. | LCP observado 3.616 ms, CLS 0; chunk LandingPage de 913,90 kB sin comprimir (241,70 kB gzip) y avisos Three.js/WebGL. |
| **P1** | Revisar SEO y contenido de marca antes de hacer captación: descripción, robots, tono, logos y claims. | Lighthouse móvil: SEO 83; meta description ausente y robots.txt inválido. El documento de identidad tiene imágenes `via.placeholder.com`. |
| **P2** | Validar navegación por teclado, lector de pantalla y contraste de la landing, login y registro tras el rediseño. | Lighthouse móvil de landing: accesibilidad 98; no es una certificación WCAG. |

## Dos direcciones para aprobación

1. **A — Impacta sobria (recomendada):** conservar carbón, blanco, azul y verde de Impacta+, con menos brillo y menos adorno 3D; ordenar el relato alrededor de gestión, trazabilidad y trabajo de terreno. Estimación preliminar: **3–5 jornadas** de diseño/contenido/implementación visual, sin contar backend de pagos.
2. **B — Editorial de territorio:** base clara cálida, fotografía real de proyectos aportada por la ONG, tipografía con carácter y acentos azules/verdes puntuales; tono más institucional, menos “SaaS”. Estimación preliminar: **4–6 jornadas**, incluyendo selección y preparación de imágenes reales.

Las estimaciones son aproximadas y dependen de que el dueño entregue contenido y apruebe una dirección. La propuesta extensa, evidencia de rutas, pruebas, límites y preguntas abiertas está en [DIAGNOSTICO.md](DIAGNOSTICO.md). Capturas de landing, login y registro en 390 y 1440 px están en esta carpeta.

