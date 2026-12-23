import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { contentTypeForAssetKey, validateImageFile } from './file-validation';

const MAX_KEY_LENGTH = 512;
const SAFE_KEY_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Normaliza y valida una clave de asset. Rechaza rutas absolutas, `..`,
 * separadores de Windows, bytes nulos y caracteres no permitidos para evitar
 * path traversal tanto en disco local como en claves S3.
 */
export function normalizeAssetKey(rawKey: string): string {
  if (typeof rawKey !== 'string') {
    throw new BadRequestException({
      code: 'INVALID_ASSET_PATH',
      message: 'Ruta de asset inválida.',
    });
  }

  const key = rawKey.trim();
  if (
    !key ||
    key.length > MAX_KEY_LENGTH ||
    key.startsWith('/') ||
    key.includes('\\') ||
    key.includes('\0')
  ) {
    throw new BadRequestException({
      code: 'INVALID_ASSET_PATH',
      message: 'Ruta de asset inválida.',
    });
  }

  const segments = key.split('/');
  for (const segment of segments) {
    if (
      !segment ||
      segment === '.' ||
      segment === '..' ||
      !SAFE_KEY_SEGMENT.test(segment)
    ) {
      throw new BadRequestException({
        code: 'INVALID_ASSET_PATH',
        message: 'Ruta de asset inválida.',
      });
    }
  }

  return key;
}

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly bucketName = process.env.MINIO_BUCKET || 'impacta-assets';
  private s3Client?: S3Client;
  private useS3 = false;

  onModuleInit() {
    this.useS3 = Boolean(process.env.MINIO_ENDPOINT?.trim());

    if (!this.useS3) {
      this.logger.log(
        `Storage local habilitado en ${this.getLocalStorageDir()}`,
      );
      return;
    }

    const protocol = process.env.MINIO_USE_SSL === 'true' ? 'https' : 'http';
    const endpoint = process.env.MINIO_ENDPOINT!.trim();
    const port = process.env.MINIO_PORT || '9000';

    this.s3Client = new S3Client({
      endpoint: `${protocol}://${endpoint}:${port}`,
      region: process.env.MINIO_REGION || 'us-east-1',
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.MINIO_ACCESS_KEY || 'minioadmin',
        secretAccessKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
      },
    });
  }

  private getLocalStorageDir(): string {
    return path.resolve(
      process.env.UPLOAD_DIR || path.join(os.tmpdir(), 'impacta-uploads'),
    );
  }

  private resolveLocalPath(key: string): string {
    const root = this.getLocalStorageDir();
    const safeKey = normalizeAssetKey(key);
    const resolved = path.resolve(root, ...safeKey.split('/'));
    const relative = path.relative(root, resolved);

    if (
      !relative ||
      relative.startsWith('..') ||
      path.isAbsolute(relative) ||
      resolved === root
    ) {
      throw new BadRequestException({
        code: 'INVALID_ASSET_PATH',
        message: 'Ruta de asset inválida.',
      });
    }

    return resolved;
  }

  private async ensureBucket(): Promise<void> {
    try {
      await this.s3Client!.send(
        new HeadBucketCommand({ Bucket: this.bucketName }),
      );
    } catch (error) {
      let statusCode: number | undefined;
      let errorName: string | undefined;
      if (error && typeof error === 'object') {
        if ('name' in error && typeof error.name === 'string')
          errorName = error.name;
        if (
          '$metadata' in error &&
          error.$metadata &&
          typeof error.$metadata === 'object'
        ) {
          if (
            'httpStatusCode' in error.$metadata &&
            typeof error.$metadata.httpStatusCode === 'number'
          ) {
            statusCode = error.$metadata.httpStatusCode;
          }
        }
      }
      if (
        statusCode !== 404 &&
        errorName !== 'NotFound' &&
        errorName !== 'NoSuchBucket'
      ) {
        throw error;
      }
      await this.s3Client!.send(
        new CreateBucketCommand({ Bucket: this.bucketName }),
      );
    }
  }

  /**
   * Sube una imagen validada con nombre generado por el servidor (UUID +
   * extensión derivada del contenido), nunca usando el nombre original del
   * cliente. Devuelve la URL pública del asset.
   */
  async uploadFile(file: Express.Multer.File, prefix: string): Promise<string> {
    const validated = validateImageFile(file);
    if (!validated) {
      throw new BadRequestException({
        code: 'EMPTY_FILE',
        message: 'El archivo está vacío.',
      });
    }

    const safePrefix = normalizeAssetKey(prefix);
    const fileName = `${randomUUID()}.${validated.extension}`;
    const key = `${safePrefix}/${fileName}`;

    if (this.useS3) {
      return this.uploadToS3(file, key, validated.contentType);
    }

    const destination = this.resolveLocalPath(key);

    try {
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, file.buffer, { flag: 'wx' });
    } catch (error) {
      this.logger.error('No se pudo guardar el archivo subido', error);
      throw new ServiceUnavailableException({
        code: 'STORAGE_UNAVAILABLE',
        message: 'El almacenamiento de archivos no está disponible.',
      });
    }

    const basePath = (
      process.env.ASSET_PUBLIC_BASE_PATH || '/api/assets'
    ).replace(/\/+$/, '');
    return `${basePath}/${key}`;
  }

  private async uploadToS3(
    file: Express.Multer.File,
    key: string,
    contentType: string,
  ): Promise<string> {
    try {
      await this.ensureBucket();
      await this.s3Client!.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: key,
          Body: file.buffer,
          ContentLength: file.size,
          ContentType: contentType,
        }),
      );
    } catch (error) {
      this.logger.error('No se pudo guardar el archivo en S3/MinIO', error);
      throw new ServiceUnavailableException({
        code: 'STORAGE_UNAVAILABLE',
        message: 'El almacenamiento de archivos no está disponible.',
      });
    }

    const protocol = process.env.MINIO_USE_SSL === 'true' ? 'https' : 'http';
    const host =
      process.env.MINIO_PUBLIC_URL ||
      `${process.env.MINIO_ENDPOINT}:${process.env.MINIO_PORT || '9000'}`;

    return `${protocol}://${host}/${this.bucketName}/${key}`;
  }

  async getFileStream(rawKey: string): Promise<Readable> {
    const key = normalizeAssetKey(rawKey);

    if (this.useS3) {
      try {
        const response = await this.s3Client!.send(
          new GetObjectCommand({ Bucket: this.bucketName, Key: key }),
        );
        if (!(response.Body instanceof Readable)) {
          throw new Error('Storage response body is not a readable stream');
        }
        return response.Body;
      } catch (error) {
        if (
          error &&
          typeof error === 'object' &&
          'name' in error &&
          (error.name === 'NoSuchKey' || error.name === 'NotFound')
        ) {
          throw new NotFoundException({
            code: 'ASSET_NOT_FOUND',
            message: 'Asset no encontrado.',
          });
        }
        throw error;
      }
    }

    const filePath = this.resolveLocalPath(key);
    try {
      const info = await stat(filePath);
      if (!info.isFile()) {
        throw new NotFoundException({
          code: 'ASSET_NOT_FOUND',
          message: 'Asset no encontrado.',
        });
      }
      return createReadStream(filePath);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        (error.code === 'ENOENT' || error.code === 'ENOTDIR')
      ) {
        throw new NotFoundException({
          code: 'ASSET_NOT_FOUND',
          message: 'Asset no encontrado.',
        });
      }
      this.logger.error('No se pudo leer el asset', error);
      throw new ServiceUnavailableException({
        code: 'STORAGE_UNAVAILABLE',
        message: 'El almacenamiento de archivos no está disponible.',
      });
    }
  }

  getAssetContentType(key: string): string | null {
    return contentTypeForAssetKey(key);
  }
}
