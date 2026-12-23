import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import {
  MAX_IMAGE_UPLOAD_BYTES,
  contentTypeForAssetKey,
  detectImageType,
  validateImageFile,
} from './file-validation';

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_HEADER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
]);
const WEBP_HEADER = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x1a, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]);

function makeFile(
  buffer: Buffer,
  mimetype = 'image/png',
  overrides: Partial<Express.Multer.File> = {},
): Express.Multer.File {
  return {
    fieldname: 'image',
    originalname: '../../foto.png',
    encoding: '7bit',
    mimetype,
    size: buffer.length,
    buffer,
    ...overrides,
  } as Express.Multer.File;
}

describe('file-validation (imágenes de especies)', () => {
  it('detecta PNG, JPEG y WebP por magic bytes', () => {
    expect(detectImageType(PNG_HEADER)).toBe('image/png');
    expect(detectImageType(JPEG_HEADER)).toBe('image/jpeg');
    expect(detectImageType(WEBP_HEADER)).toBe('image/webp');
    expect(detectImageType(Buffer.from('<svg></svg>'))).toBeNull();
  });

  it('acepta imágenes válidas y deriva extensión segura del contenido', () => {
    expect(validateImageFile(makeFile(PNG_HEADER, 'image/png'))).toEqual({
      contentType: 'image/png',
      extension: 'png',
    });
    expect(validateImageFile(makeFile(JPEG_HEADER, 'image/jpeg'))).toEqual({
      contentType: 'image/jpeg',
      extension: 'jpg',
    });
    expect(validateImageFile(makeFile(WEBP_HEADER, 'image/webp'))).toEqual({
      contentType: 'image/webp',
      extension: 'webp',
    });
    expect(validateImageFile(undefined)).toBeNull();
  });

  it('rechaza contenido que no es imagen aunque declare image/png', () => {
    try {
      validateImageFile(makeFile(Buffer.from('esto no es una imagen')));
      throw new Error('debía rechazar el archivo');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ code: 'INVALID_FILE_TYPE' }),
      );
    }
  });

  it('rechaza SVG y GIF (solo JPEG, PNG y WebP)', () => {
    expect(() =>
      validateImageFile(
        makeFile(Buffer.from('<svg onload="alert(1)"></svg>'), 'image/svg+xml'),
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      validateImageFile(makeFile(Buffer.from('GIF89a', 'ascii'), 'image/gif')),
    ).toThrow(BadRequestException);
  });

  it('rechaza cuando el MIME declarado no coincide con el contenido', () => {
    try {
      validateImageFile(makeFile(PNG_HEADER, 'image/jpeg'));
      throw new Error('debía rechazar el MIME incongruente');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ code: 'FILE_TYPE_MISMATCH' }),
      );
    }
  });

  it('rechaza archivos vacíos', () => {
    try {
      validateImageFile(makeFile(Buffer.alloc(0)));
      throw new Error('debía rechazar archivo vacío');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ code: 'EMPTY_FILE' }),
      );
    }
  });

  it('rechaza archivos sobre el límite de tamaño con 413', () => {
    const oversized = Buffer.alloc(MAX_IMAGE_UPLOAD_BYTES + 1);
    PNG_HEADER.copy(oversized);
    try {
      validateImageFile(makeFile(oversized));
      throw new Error('debía rechazar archivo demasiado grande');
    } catch (error) {
      expect(error).toBeInstanceOf(PayloadTooLargeException);
      expect((error as PayloadTooLargeException).getResponse()).toEqual(
        expect.objectContaining({ code: 'FILE_TOO_LARGE' }),
      );
    }
  });

  it('resuelve content-type solo para extensiones de imagen permitidas', () => {
    expect(contentTypeForAssetKey('a/b/foto.png')).toBe('image/png');
    expect(contentTypeForAssetKey('a/b/foto.JPG')).toBe('image/jpeg');
    expect(contentTypeForAssetKey('a/b/foto.webp')).toBe('image/webp');
    expect(contentTypeForAssetKey('a/b/foto.svg')).toBeNull();
    expect(contentTypeForAssetKey('a/b/foto')).toBeNull();
  });
});
