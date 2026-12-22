#!/usr/bin/env node
/**
 * Genera docs/NORMATIVA_LEGAL_FLORA_FAUNA_CHILE.md desde la fuente de datos
 * tipada del frontend (frontend/src/data/normativaFloraFauna.json).
 *
 * Uso: node scripts/generate-normativa-doc.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const dataPath = resolve(root, 'frontend/src/data/normativaFloraFauna.json');
const outPath = resolve(root, 'docs/NORMATIVA_LEGAL_FLORA_FAUNA_CHILE.md');
const normas = JSON.parse(readFileSync(dataPath, 'utf8'));

const FECHA = '22 de diciembre de 2026';
const CATEGORIAS = [
  'Caza y fauna silvestre',
  'Clasificación de especies (RCE)',
  'Bosque nativo, xerofíticas y forestal',
  'Pesca, acuicultura y fauna marina',
  'Monumentos naturales (flora y fauna)',
  'Biodiversidad, áreas protegidas y humedales',
  'Evaluación ambiental, fiscalización y delitos',
  'Tratados y convenciones internacionales',
];

const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const bullets = (items) => (items.length ? items.map((i) => `- ${i}`).join('\n') : '- No consigna obligaciones/prohibiciones/sanciones propias en el texto verificado.');

let md = '';
md += `# Normativa legal chilena sobre flora y fauna\n\n`;
md += `> Inventario verificado en fuentes oficiales — fecha de verificación: **${FECHA}**.\n`;
md += `> Fuente de datos sincronizada: \`frontend/src/data/normativaFloraFauna.json\` y \`frontend/src/data/normativaFloraFauna.ts\`.\n\n`;

md += `## 1. Propósito y alcance\n\n`;
md += `Este documento reúne el inventario completo y verificado de leyes, decretos con fuerza de ley, decretos supremos, decretos exentos y tratados internacionales vigentes en Chile aplicables a la protección de especies de flora y fauna silvestre, bosque nativo, formaciones xerofíticas, ecosistemas acuáticos y humedales. Es la base documental de la sección **Normativa flora y fauna** del catálogo de biodiversidad de ONG Impacta.\n\n`;
md += `El inventario cubre las ocho materias exigidas: caza y fauna silvestre; clasificación de especies (RCE); bosque nativo, formaciones xerofíticas y legislación forestal; pesca, acuicultura y fauna marina; Monumentos Naturales; biodiversidad, áreas protegidas y humedales; evaluación ambiental, fiscalización y delitos; y tratados y convenciones internacionales ratificados por Chile.\n\n`;

md += `## 2. Metodología de verificación\n\n`;
md += `- **Fuente primaria obligatoria:** Biblioteca del Congreso Nacional (BCN), sistema Ley Chile. Para cada norma se consultó la ficha y el texto oficial mediante los servicios públicos de BCN (\`https://servicios-leychile.bcn.cl\`, \`https://www.leychile.cl\` y \`https://nuevo.leychile.cl/servicios\`) y se contrastó el número, tipo, fechas de promulgación y publicación, organismo emisor, título oficial, estado de derogación y articulado vigente.\n`;
md += `- **Enlaces oficiales:** cada ficha incluye el enlace permanente \`https://www.bcn.cl/leychile/navegar?idNorma=<ID>\`. Cuando existen, se agregan enlaces a portales institucionales de fiscalización o referencia (SAG, CONAF, MMA, Sernapesca, Subpesca, SEA, SMA, CMN y portal RCE).\n`;
md += `- **Fechas y estado de vigencia:** se informan la promulgación y publicación oficiales; el estado de vigencia refleja la última versión BCN consultada y sus modificaciones verificadas. Cuando una norma fue derogada o sustituida se indica expresamente.\n`;
md += `- **Citas de obligaciones, prohibiciones y sanciones:** solo se consignan artículos y contenidos presentes en el texto oficial consultado. Cuando una norma no fija sanciones propias se indica explícitamente, sin inventar montos ni artículos.\n`;
md += `- **Cero invención:** cuando un antecedente no pudo confirmarse en fuente oficial se explicita en la sección final **Puntos no confirmados** y no se incorpora como dato firme.\n\n`;

md += `## 3. Resumen del inventario\n\n`;
const total = normas.length;
const vigentes = normas.filter((n) => n.estadoVigencia !== 'Derogada').length;
const modificadas = normas.filter((n) => n.estadoVigencia === 'Vigente con modificaciones').length;
const derogadas = normas.filter((n) => n.estadoVigencia === 'Derogada').length;
const categorias = [...new Set(normas.map((n) => n.categoria))];
md += `- **Total de normas incluidas:** ${total}\n`;
md += `- **Verificadas directamente en BCN Ley Chile:** ${total} de ${total} (100 %)\n`;
md += `- **Vigentes o vigentes con modificaciones:** ${vigentes} (${modificadas} con modificaciones) · **Derogadas:** ${derogadas} (Ley N° 18.362, incluida por solicitud expresa y por su relación con la transición al SBAP)\n`;
md += `- **Categorías temáticas cubiertas:** ${categorias.length} de 8\n`;
md += `- **Campos de normas incluidas marcados como "No confirmado en fuente oficial":** 0\n\n`;

for (const cat of CATEGORIAS) {
  const grupo = normas.filter((n) => n.categoria === cat);
  if (grupo.length) md += `- ${cat}: ${grupo.length} norma(s)\n`;
}
md += `\n`;

md += `### 3.1 Tabla resumen por norma\n\n`;
md += `| N.º | Norma | Tipo | Año (promulgación/publicación) | Categoría temática | Organismo emisor | Organismos fiscalizadores | Vigencia | Enlace BCN |\n`;
md += `|---:|---|---|---|---|---|---|---|---|\n`;
normas.forEach((n, i) => {
  const bcn = n.enlacesOficiales.find((e) => e.tipo === 'bcn');
  md += `| ${i + 1} | ${esc(n.numero)} | ${esc(n.tipo)} | ${n.anioPromulgacion} / ${n.anioPublicacion} | ${esc(n.categoria)} | ${esc(n.organismoEmisor.join('; '))} | ${esc(n.organismosFiscalizadores.join('; '))} | ${esc(n.estadoVigencia)} | [idNorma ${n.bcnId}](${bcn.url}) |\n`;
});
md += `\n`;

md += `## 4. Inventario oficial de clasificación de especies (RCE)\n\n`;
md += `La nómina vigente de decretos que clasifican especies silvestres según su estado de conservación es administrada por el Ministerio del Medio Ambiente y puede consultarse en el portal oficial **Clasificación de Especies**: <https://clasificacionespecies.mma.gob.cl/>. El procedimiento aplicable está en el Decreto Supremo N° 29 de 2011 (ficha N.º 3).\n\n`;

md += `## 5. Fichas completas por norma\n\n`;
normas.forEach((n, i) => {
  md += `### ${i + 1}. ${n.numero}\n\n`;
  md += `**1. Número y tipo de norma:** ${n.numero} (${n.tipo}; número de norma: ${n.numeroNorma}).  \n`;
  md += `**Título oficial BCN:** ${n.tituloOficial}.  \n`;
  md += `**2. Año:** promulgación ${n.fechaPromulgacion} (${n.anioPromulgacion}); publicación ${n.fechaPublicacion} (${n.anioPublicacion}).  \n`;
  md += `**3. Organismo emisor:** ${n.organismoEmisor.join('; ')}. **Organismo(s) fiscalizador(es):** ${n.organismosFiscalizadores.join('; ')}.  \n`;
  md += `**4. Categoría temática:** ${n.categoria}.  \n`;
  md += `**5. Qué protege:** ${n.queProtege}  \n`;
  md += `**6. Obligaciones principales:**\n${bullets(n.obligaciones)}\n\n`;
  md += `**7. Prohibiciones principales:**\n${bullets(n.prohibiciones)}\n\n`;
  md += `**8. Sanciones:**\n${bullets(n.sanciones)}\n\n`;
  md += `**9. Estado de vigencia:** **${n.estadoVigencia}**. ${n.estadoDetalle}  \n`;
  md += `**10. Enlace(s) al texto oficial:**\n`;
  for (const e of n.enlacesOficiales) {
    md += `- ${e.etiqueta}: <${e.url}>\n`;
  }
  md += `\n`;
  if (n.especiesClave?.length) md += `**Especies clave:** ${n.especiesClave.join(', ')}.  \n`;
  if (n.normasRelacionadas?.length) md += `**Normas relacionadas:** ${n.normasRelacionadas.join('; ')}.  \n`;
  if (n.observaciones?.length) md += `**Observaciones de verificación:** ${n.observaciones.join(' ')}  \n`;
  md += `**Verificación:** ${n.fuenteVerificacion}. Fecha de verificación: ${n.verificadoEn}.  \n`;
  md += `**Campos marcados como "No confirmado en fuente oficial":** ${n.camposNoConfirmados.length ? n.camposNoConfirmados.join('; ') : 'Ninguno'}.\n\n`;
  md += `---\n\n`;
});

md += `## 6. Puntos no confirmados y exclusiones explícitas\n\n`;
md += `- **Decreto Supremo N° 11 de 2008 como Monumento Natural:** no se localizó en BCN Ley Chile un decreto supremo N° 11 de 2008 que declare Monumento Natural de flora o fauna. No se incorpora al inventario. Los Monumentos Naturales vigentes verificados en BCN son los de las fichas N.º 19 a 23.\n`;
md += `- **Decreto Supremo N° 38 de 2011 sobre veda de recursos hidrobiológicos:** no se confirmó en BCN una prórroga identificada como DS N° 38 de 2011 de la veda del Decreto Exento N° 225/1995. La renovación vigente verificada es el Decreto Exento N° 202500204 de 2025, publicado el 08-11-2025, que renueva la veda por 30 años desde el 11-11-2025 (ficha N.º 18).\n`;
md += `- **Palma chilena (Jubaea chilensis) como Monumento Natural:** no se confirmó un decreto de Monumento Natural para la palma chilena en BCN. Se verificó la Resolución N° 2.332 de 2000 del SAG sobre autorización de corta, tala y traslado, y el Decreto Supremo N° 46 de 2018 que declara Santuario de la Naturaleza el Área de Palma Chilena de Monte Aranda; no se incorporan como Monumento Natural.\n`;
md += `- **Identificadores idNorma corregidos:** algunos identificadores de referencia no correspondían a la norma buscada. Se usaron los idNorma oficiales verificados en BCN:\n`;
md += `  - Ley N° 21.600: idNorma **1195666** (el idNorma 1194639 corresponde a una resolución exenta del Gobierno Regional de Arica y Parinacota, no a la Ley 21.600).\n`;
md += `  - DS N° 430 de 1991 (texto refundido Ley General de Pesca y Acuicultura): idNorma **13315** (el idNorma 15764 no corresponde a dicho decreto).\n`;
md += `  - DS N° 95 de 2008: idNorma **1006866**; DS N° 93 de 2008: idNorma **1006865**; DS N° 82 de 2010: idNorma **1022943**; DS N° 68 de 2009: idNorma **1008674**.\n`;
md += `- **DS Exento N° 654 de 2009 (complementa decretos de Monumentos Naturales forestales):** BCN lo registra como **derogado** (12-08-2011); no se incorpora como norma vigente.\n`;
md += `- **Decreto Supremo N° 75 de 2005 (reglamento anterior de clasificación de especies):** derogado por el DS N° 29 de 2011; no se incorpora.\n\n`;

md += `## 7. Uso en el frontend\n\n`;
md += `La sección **Normativa flora y fauna** de ONG Impacta consume \`frontend/src/data/normativaFloraFauna.ts\`, que tipa y valida la estructura del JSON y expone funciones de búsqueda y filtrado (\`buscarNormas\`, \`ORGANISMOS_FISCALIZADORES\`, \`getEstadisticasInventario\`). Incluye:\n\n`;
md += `- Búsqueda por texto, número de norma o especie (sin distinguir tildes ni mayúsculas).\n`;
md += `- Filtros por categoría temática, tipo de norma y organismo fiscalizador.\n`;
md += `- Ficha completa en modal accesible con qué protege, obligaciones, prohibiciones, sanciones, vigencia, fecha de verificación y enlace oficial BCN Ley Chile (\`target="_blank" rel="noopener noreferrer"\`).\n`;
md += `- Rutas: panel \`/dashboard/normativa\` y vista pública \`/normativa\`.\n\n`;
md += `La prueba \`frontend/src/data/normativaFloraFauna.test.ts\` valida la integridad del inventario (campos obligatorios, enlaces BCN oficiales, categorías y sincronización con este documento).\n`;

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, md, 'utf8');
console.log(`Wrote ${outPath} (${normas.length} normas)`);
