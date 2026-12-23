import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;

export type AllowedImageContentType = 'image/jpeg' | 'image/png' | 'image/webp';
export type AllowedImageExtension = 'jpg' | 'png' | 'webp';

export interface ValidatedImage {
  contentType: AllowedImageContentType;
  extension: AllowedImageExtension;
}

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const IMAGE_EXTENSION_BY_TYPE: Record<
  AllowedImageContentType,
  AllowedImageExtension
> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const IMAGE_CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/**
 * Detecta el tipo real de una imagen a partir de su firma binaria (magic
 * bytes), sin confiar en el nombre ni en el Content-Type declarado por el
 * cliente. Solo se aceptan JPEG, PNG y WebP.
 */
export function detectImageType(
  buffer: Buffer,
): AllowedImageContentType | null {
  if (!buffer || buffer.length < 3) {
    return null;
  }

  if (buffer.length >= PNG_SIGNATURE.length) {
    if (buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
      return 'image/png';
    }
  }

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Valida una imagen subida según OWASP ASVS L1: tamaño máximo, contenido
 * real por magic bytes, coherencia con el MIME declarado y extensión segura
 * derivada del contenido (nunca del nombre original).
 */
export function validateImageFile(
  file: Express.Multer.File | undefined,
): ValidatedImage | null {
  if (!file) {
    return null;
  }

  if (!file.buffer || file.buffer.length === 0) {
    throw new BadRequestException({
      code: 'EMPTY_FILE',
      message: 'El archivo está vacío.',
    });
  }

  if (
    file.size > MAX_IMAGE_UPLOAD_BYTES ||
    file.buffer.length > MAX_IMAGE_UPLOAD_BYTES
  ) {
    throw new PayloadTooLargeException({
      code: 'FILE_TOO_LARGE',
      message: `El archivo supera el límite de ${MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)} MB.`,
    });
  }

  const detected = detectImageType(file.buffer);
  if (!detected) {
    throw new BadRequestException({
      code: 'INVALID_FILE_TYPE',
      message:
        'Tipo de archivo no permitido. Solo se aceptan imágenes JPEG, PNG o WebP.',
    });
  }

  const declared = (file.mimetype || '').toLowerCase();
  if (declared !== detected) {
    throw new BadRequestException({
      code: 'FILE_TYPE_MISMATCH',
      message:
        'El tipo declarado del archivo no coincide con su contenido real.',
    });
  }

  return {
    contentType: detected,
    extension: IMAGE_EXTENSION_BY_TYPE[detected],
  };
}

export function contentTypeForAssetKey(key: string): string | null {
  const extension = key.split('.').pop()?.toLowerCase();
  if (!extension) {
    return null;
  }
  return IMAGE_CONTENT_TYPE_BY_EXTENSION[extension] ?? null;
}
