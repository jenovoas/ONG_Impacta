import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Dominio público canónico, el mismo que usan sitemap.xml y robots.txt.
const SITE_ORIGIN = 'https://impacta.pinguinoseguro.cl';

const llmsTxt = readFileSync(resolve(process.cwd(), 'public/llms.txt'), 'utf8');
const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

/** Extrae los href de los enlaces markdown [texto](url) de llms.txt. */
function extractLinks(content: string): string[] {
  return [...content.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1]);
}

/**
 * Lee la etiqueta <Route ...> que empieza en `start` respetando strings y
 * llaves (los props `element={...}` contienen '>' y '/>'), y devuelve su
 * texto completo junto al índice donde termina.
 */
function readRouteTag(source: string, start: number): { tag: string; end: number } {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < source.length; i += 1) {
    const char = source[i];
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
    } else if (char === '>' && depth === 0) {
      return { tag: source.slice(start, i + 1), end: i + 1 };
    }
  }
  throw new Error('Etiqueta <Route> sin cerrar en src/App.tsx');
}

/** Une segmentos de ruta en un path absoluto; los `index` aportan el path del padre. */
function joinPath(segments: string[]): string {
  const parts = segments
    .filter((segment) => segment !== '' && segment !== '*')
    .map((segment) => segment.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean);
  return parts.length > 0 ? `/${parts.join('/')}` : '/';
}

/**
 * Declara las rutas de la app resolviendo el anidamiento de <Route> en
 * src/App.tsx a paths completos, p. ej. /dashboard/donations/:donationId.
 */
function extractRoutes(source: string): string[] {
  const routes: string[] = [];
  const stack: string[] = [];
  let cursor = 0;
  for (;;) {
    const nextOpen = source.indexOf('<Route', cursor);
    const nextClose = source.indexOf('</Route>', cursor);
    if (nextOpen === -1 && nextClose === -1) break;
    if (nextClose !== -1 && (nextOpen === -1 || nextClose < nextOpen)) {
      stack.pop();
      cursor = nextClose + '</Route>'.length;
      continue;
    }
    const { tag, end } = readRouteTag(source, nextOpen);
    cursor = end;
    const pathMatch = tag.match(/path="([^"]*)"/);
    const path = pathMatch ? pathMatch[1] : '';
    if (tag.endsWith('/>')) {
      routes.push(joinPath([...stack, path]));
    } else {
      stack.push(path);
    }
  }
  return routes;
}

/** Convierte un patrón de ruta en expresión regular; los :param aceptan cualquier segmento. */
function routeMatches(linkPath: string, routePattern: string): boolean {
  const pattern = routePattern
    .split('/')
    .map((segment) =>
      segment.startsWith(':')
        ? '[^/]+'
        : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    )
    .join('/');
  return new RegExp(`^${pattern}/?$`).test(linkPath);
}

function isExistingFile(linkPath: string): boolean {
  const candidate = resolve(process.cwd(), 'public', ...linkPath.split('/').filter(Boolean));
  try {
    return statSync(candidate).isFile();
  } catch {
    return false;
  }
}

const routes = extractRoutes(appSource);

describe('own links in llms.txt', () => {
  const ownPaths = extractLinks(llmsTxt)
    .map((href) => {
      try {
        const url = new URL(href);
        return url.origin === SITE_ORIGIN ? url.pathname : null;
      } catch {
        return null;
      }
    })
    .filter((path): path is string => path !== null);

  it('declares at least one link to its own domain', () => {
    expect(ownPaths.length).toBeGreaterThan(0);
  });

  it.each(ownPaths)('link %s points to an existing route or public file', (pathname) => {
    const clean = pathname.replace(/\/+$/, '') || '/';
    const resolves = isExistingFile(clean) || routes.some((route) => routeMatches(clean, route));
    expect(
      resolves,
      `El enlace ${SITE_ORIGIN}${clean} de public/llms.txt no coincide con ninguna ruta de src/App.tsx ni con ningún archivo de frontend/public.`,
    ).toBe(true);
  });
});