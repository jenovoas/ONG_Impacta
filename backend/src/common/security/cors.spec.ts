import {
  buildCorsOptions,
  createCorsOriginValidator,
  isAllowedCorsOrigin,
  parseConfiguredOrigins,
  resolveAllowedOrigins,
} from './cors';

describe('configuración CORS', () => {
  it('parsea CORS_ORIGINS ignorando espacios y entradas vacías', () => {
    expect(parseConfiguredOrigins(undefined)).toEqual([]);
    expect(parseConfiguredOrigins('')).toEqual([]);
    expect(
      parseConfiguredOrigins(
        ' https://a.example , ,https://b.example,  https://c.example ',
      ),
    ).toEqual(['https://a.example', 'https://b.example', 'https://c.example']);
  });

  it('resuelve orígenes permitidos sin abrir CORS en producción', () => {
    const prod = resolveAllowedOrigins({
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://extra.example',
    });
    expect(prod.has('https://impacta.pinguinoseguro.cl')).toBe(true);
    expect(prod.has('https://extra.example')).toBe(true);
    expect(prod.has('http://localhost:5173')).toBe(false);
    expect(prod.has('http://localhost:3000')).toBe(false);
    expect(prod.has('http://127.0.0.1:8085')).toBe(false);
    expect(prod.size).toBe(2);
  });

  it('mantiene localhost permitido solo fuera de producción', () => {
    const dev = resolveAllowedOrigins({ NODE_ENV: 'development' });
    expect(dev.has('https://impacta.pinguinoseguro.cl')).toBe(true);
    expect(dev.has('http://localhost:5173')).toBe(true);
    expect(dev.has('http://localhost:3000')).toBe(true);
    expect(dev.has('http://127.0.0.1:8085')).toBe(true);
    expect(dev.has('http://localhost:5174')).toBe(false);
  });

  it('acepta origen permitido o ausencia de origen', () => {
    const allowed = new Set(['https://permitido.example']);
    expect(isAllowedCorsOrigin('https://permitido.example', allowed)).toBe(
      true,
    );
    expect(isAllowedCorsOrigin(undefined, allowed)).toBe(true);
  });

  it('rechaza origen no permitido sin lanzar error', () => {
    const validator = createCorsOriginValidator(
      new Set(['https://permitido.example']),
    );
    const allowedCallback = jest.fn();
    validator('https://permitido.example', allowedCallback);
    expect(allowedCallback).toHaveBeenCalledWith(null, true);

    const deniedCallback = jest.fn();
    validator('https://evil.example', deniedCallback);
    expect(deniedCallback).toHaveBeenCalledWith(null, false);
    expect(deniedCallback).not.toHaveBeenCalledWith(
      expect.any(Error),
      expect.anything(),
    );
  });

  it('buildCorsOptions conserva métodos, credenciales y validador', () => {
    const options = buildCorsOptions({
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://permitido.example',
    });
    expect(options.methods).toBe('GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
    expect(options.credentials).toBe(true);
    expect(typeof options.origin).toBe('function');

    const callback = jest.fn();
    (options.origin as (origin: string, cb: jest.Mock) => void)(
      'https://permitido.example',
      callback,
    );
    expect(callback).toHaveBeenCalledWith(null, true);
  });
});
