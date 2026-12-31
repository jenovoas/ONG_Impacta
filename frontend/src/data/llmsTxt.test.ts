import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const content = readFileSync(resolve(process.cwd(), 'public/llms.txt'), 'utf8');
const sitemap = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
const robots = readFileSync(resolve(process.cwd(), 'public/robots.txt'), 'utf8');
const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const viteConfig = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf8');
const nginxFiles = [
  '../infra/nginx/impacta.pinguinoseguro.cl.conf',
  '../infrastructure/fenix/nginx.conf',
].map((path) => readFileSync(resolve(process.cwd(), path), 'utf8'));

describe('public SEO documents', () => {
  it('serves llms.txt as plain UTF-8 text with llmstxt.org structure', () => {
    expect(content).toMatch(/^# .+\n> .+\n\n## .+\n- \[.+\]\(https:\/\/impacta\.pinguinoseguro\.cl\/\): .+\n$/);
    expect(content).not.toMatch(/[üÜ]/);
    expect(content).not.toMatch(/(?:\b\d{1,2}\.\d{3}\.\d{3}-[\dkK]\b|\b\+?\d[\d ()-]{7,}\b|\b\S+@\S+\b|\$|\bprecio\b|\bprueba\b|\ben desarrollo\b)/i);
  });

  it('serves XML sitemap with the same only-public canonical URL', () => {
    expect(sitemap).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    expect(sitemap).toContain('<loc>https://impacta.pinguinoseguro.cl/</loc>');
    expect(sitemap).not.toMatch(/\/(?:login|register|dashboard|portal|api)(?:\/|<)/);
  });

  it('provides SEO metadata and the visible landing heading in initial HTML', () => {
    for (const expected of [
      '<title>Impacta+ | Plataforma digital para ONGs</title>',
      'name="description" content="Impacta+ reúne herramientas para ordenar personas, campañas, biodiversidad y trabajo en terreno desde un mismo espacio."',
      'rel="canonical" href="https://impacta.pinguinoseguro.cl/"',
      'property="og:title"',
      'property="og:description"',
      'name="twitter:card"',
      'application/ld+json',
      '<h1>Cada aporte suma vida real al territorio</h1>',
      'type="text/plain" href="/llms.txt"',
    ]) expect(html).toContain(expected);
  });

  it('sets preview HTTP content types for both public text files', () => {
    expect(viteConfig).toContain("'/llms.txt') response.setHeader('Content-Type', 'text/plain; charset=utf-8')");
    expect(viteConfig).toContain("'/sitemap.xml') response.setHeader('Content-Type', 'application/xml; charset=utf-8')");
  });

  it('announces sitemap and disallows private routes in robots.txt', () => {
    expect(robots).toContain('Sitemap: https://impacta.pinguinoseguro.cl/sitemap.xml');
    for (const path of ['/login', '/register', '/dashboard', '/portal', '/api/']) expect(robots).toContain(`Disallow: ${path}`);
  });

  it('sets explicit content types and UTF-8 ahead of the SPA catch-all in both Nginx configs', () => {
    for (const nginx of nginxFiles) {
      expect(nginx).toMatch(/location = \/llms\.txt \{\s*default_type text\/plain;\s*charset utf-8;\s*try_files \/llms\.txt =404;/);
      expect(nginx).toMatch(/location = \/sitemap\.xml \{\s*default_type application\/xml;\s*charset utf-8;\s*try_files \/sitemap\.xml =404;/);
      const sitemapRoute = nginx.indexOf('location = /sitemap.xml');
      expect(sitemapRoute).toBeGreaterThanOrEqual(0);
      expect(nginx.indexOf('location / {', sitemapRoute)).toBeGreaterThan(sitemapRoute);
    }
  });
});
