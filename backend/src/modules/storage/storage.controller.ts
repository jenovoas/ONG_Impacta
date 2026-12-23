import {
  Controller,
  Get,
  Param,
  Res,
  NotFoundException,
  BadRequestException,
  Logger,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { StorageService } from './storage.service';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/decorators/public.decorator';

@Public()
// Los assets son imágenes inmutables que el catálogo carga en lote; se les da
// un límite propio más alto que el global (30/min) para no romper la UI.
@Throttle({ default: { limit: 300, ttl: 60_000 } })
@Controller('assets')
export class StorageController {
  private readonly logger = new Logger(StorageController.name);
  constructor(private readonly storageService: StorageService) {}

  @Public()
  @Get('ping')
  async ping() {
    return { status: 'ok', message: 'Storage controller is reachable' };
  }

  @Public()
  @Get('*path')
  async getFile(@Param('path') path: string | string[], @Res() res: Response) {
    const rawPath = Array.isArray(path) ? path.join('/') : path;
    if (!rawPath) {
      throw new BadRequestException({
        code: 'INVALID_ASSET_PATH',
        message: 'Ruta de asset inválida.',
      });
    }

    const contentType = this.storageService.getAssetContentType(rawPath);
    if (!contentType) {
      throw new NotFoundException({
        code: 'ASSET_NOT_FOUND',
        message: 'Asset no encontrado.',
      });
    }

    this.logger.debug(`Fetching asset: ${rawPath}`);
    try {
      const stream = await this.storageService.getFileStream(rawPath);

      // Headers de caché para mejorar el rendimiento (nombres generados).
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Content-Type', contentType);

      stream.on('error', (error) => {
        this.logger.error('Asset stream failed', error);
        if (!res.headersSent) {
          res.status(404).json({
            statusCode: 404,
            code: 'ASSET_NOT_FOUND',
            message: 'Asset no encontrado.',
          });
        } else {
          res.destroy(error);
        }
      });
      stream.pipe(res);
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      this.logger.error('Failed to fetch asset', error);
      throw new ServiceUnavailableException({
        code: 'STORAGE_UNAVAILABLE',
        message: 'El almacenamiento de archivos no está disponible.',
      });
    }
  }
}
