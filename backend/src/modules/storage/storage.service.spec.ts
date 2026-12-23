import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { StorageService, normalizeAssetKey } from './storage.service';

const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52,
]);

function makeFile(
  buffer: Buffer,
  mimetype = 'image/png',
  originalname = '../../evil.png',
): Express.Multer.File {
  return {
    fieldname: 'image',
    originalname,
    encoding: '7bit',
    mimetype,
    size: buffer.length,
    buffer,
  } as Express.Multer.File;
}

async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  }
  return Buffer.concat(chunks);
}

describe('StorageService (disco local)', () => {
  let tmpDir: string;
  let previousUploadDir: string | undefined;
  let previousMinioEndpoint: string | undefined;

  beforeEach(async () => {
    previousUploadDir = process.env.UPLOAD_DIR;
    previousMinioEndpoint = process.env.MINIO_ENDPOINT;
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'impacta-storage-'));
    process.env.UPLOAD_DIR = tmpDir;
    delete process.env.MINIO_ENDPOINT;
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
    if (previousUploadDir === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = previousUploadDir;
    if (previousMinioEndpoint === undefined) delete process.env.MINIO_ENDPOINT;
    else process.env.MINIO_ENDPOINT = previousMinioEndpoint;
  });

  function createService(): StorageService {
    const service = new StorageService();
    service.onModuleInit();
    return service;
  }

  it('crea el directorio, genera nombre UUID y sirve el archivo', async () => {
    const service = createService();
    process.env.UPLOAD_DIR = path.join(tmpDir, 'nested', 'uploads');

    const url = await service.uploadFile(
      makeFile(PNG),
      'organizations/org-1/species',
    );

    expect(url).toMatch(
      /^\/api\/assets\/organizations\/org-1\/species\/[0-9a-f-]{36}\.png$/,
    );
    expect(url).not.toContain('evil');

    const key = url.replace('/api/assets/', '');
    const stored = await readFile(
      path.join(process.env.UPLOAD_DIR, ...key.split('/')),
    );
    expect(stored.equals(PNG)).toBe(true);

    const stream = await service.getFileStream(key);
    expect((await readAll(stream)).equals(PNG)).toBe(true);
  });

  it('rechaza tipos inválidos sin escribir archivos', async () => {
    const service = createService();

    await expect(
      service.uploadFile(
        makeFile(Buffer.from('<svg></svg>'), 'image/png'),
        'organizations/org-1/species',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(readdir(tmpDir)).resolves.toEqual([]);
  });

  it('rechaza prefijos con path traversal', async () => {
    const service = createService();

    await expect(
      service.uploadFile(makeFile(PNG), 'organizations/../../etc'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza path traversal al leer assets', async () => {
    const service = createService();
    const invalidKeys = [
      '../secret.png',
      '/etc/passwd.png',
      'organizations/../secret.png',
      'organizations/./secret.png',
      'organizations\\..\\secret.png',
      'organizations/%2e%2e/secret.png',
      'organizations/..%2fsecret.png',
      'organizations/\0secret.png',
    ];

    for (const key of invalidKeys) {
      await expect(service.getFileStream(key)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
  });

  it('devuelve 404 controlado para assets inexistentes', async () => {
    const service = createService();

    await expect(
      service.getFileStream('organizations/org-1/species/no-existe.png'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('devuelve 503 si el directorio de uploads no es escribible/creable', async () => {
    const service = createService();
    const blocker = path.join(tmpDir, 'archivo');
    await writeFile(blocker, 'no soy directorio');
    process.env.UPLOAD_DIR = path.join(blocker, 'subdir');

    await expect(
      service.uploadFile(makeFile(PNG), 'organizations/org-1/species'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('normaliza claves seguras y rechaza segmentos peligrosos', () => {
    expect(normalizeAssetKey('organizations/abc/species/foto.png')).toBe(
      'organizations/abc/species/foto.png',
    );
    expect(() => normalizeAssetKey('')).toThrow(BadRequestException);
    expect(() => normalizeAssetKey('a//b.png')).toThrow(BadRequestException);
    expect(() => normalizeAssetKey('a/../b.png')).toThrow(BadRequestException);
  });
});
