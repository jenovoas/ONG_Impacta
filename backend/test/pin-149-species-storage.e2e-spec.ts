import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcrypt';
import { promises as fs } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { resetDb } from './helpers/reset-db';
import { MAX_IMAGE_UPLOAD_BYTES } from '../src/modules/storage/file-validation';

const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
]);

function binaryParser(
  res: NodeJS.ReadableStream,
  callback: (err: Error | null, body: Buffer) => void,
) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
  res.on('error', (err) => callback(err as Error, Buffer.alloc(0)));
}

async function listFilesRecursive(dir: string): Promise<string[]> {
  const result: string[] = [];
  const walk = async (current: string, prefix: string) => {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    for (const entry of entries) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(path.join(current, entry.name), relative);
      } else {
        result.push(relative);
      }
    }
  };
  await walk(dir, '');
  return result.sort();
}

describe('PIN-149 almacenamiento de assets y subida de especies (e2e)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let uploadDir: string;
  let orgAId: string;
  let orgBId: string;
  let tokenAdminA: string;
  let tokenAdminB: string;
  let tokenMemberA: string;

  const previousUploadDir = process.env.UPLOAD_DIR;
  const previousMinioEndpoint = process.env.MINIO_ENDPOINT;
  const previousTrustProxy = process.env.TRUST_PROXY;
  let ipCounter = 0;

  const nextIp = () => {
    ipCounter += 1;
    const second = (Math.floor(ipCounter / 65536) % 200) + 1;
    const third = Math.floor(ipCounter / 256) % 256;
    const fourth = (ipCounter % 254) + 1;
    return `198.19.${second}.${third}.${fourth}`;
  };

  const api = () => {
    const server = app.getHttpServer();
    return {
      get: (url: string) =>
        request(server).get(url).set('X-Forwarded-For', nextIp()),
      post: (url: string) =>
        request(server).post(url).set('X-Forwarded-For', nextIp()),
      patch: (url: string) =>
        request(server).patch(url).set('X-Forwarded-For', nextIp()),
    };
  };

  const login = async (email: string, orgSlug: string) => {
    const res = await api()
      .post('/auth/login')
      .send({ email, password: 'pw123456', orgSlug })
      .expect(200);
    return res.body.access_token as string;
  };

  const createSpecies = async (token: string, commonName: string) => {
    const res = await api()
      .post('/species')
      .set('Authorization', `Bearer ${token}`)
      .field('commonName', commonName)
      .expect(201);
    return res.body as { id: string; imageUrl: string | null };
  };

  beforeAll(async () => {
    uploadDir = await mkdtemp(path.join(os.tmpdir(), 'impacta-pin149-e2e-'));
    process.env.UPLOAD_DIR = uploadDir;
    delete process.env.MINIO_ENDPOINT;
    process.env.TRUST_PROXY = '127.0.0.1/32';

    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    db = mod.get(DatabaseService);
    await resetDb(db);

    const passwordHash = await bcrypt.hash('pw123456', 10);
    const orgA = await db.organization.create({
      data: {
        name: 'Org A PIN149',
        slug: 'org-a-pin149',
        plan: 'FREE',
        users: {
          create: [
            { email: 'admin-a@pin149.cl', passwordHash, role: 'ADMIN' },
            { email: 'member-a@pin149.cl', passwordHash, role: 'MEMBER' },
          ],
        },
      },
    });
    const orgB = await db.organization.create({
      data: {
        name: 'Org B PIN149',
        slug: 'org-b-pin149',
        plan: 'FREE',
        users: {
          create: { email: 'admin-b@pin149.cl', passwordHash, role: 'ADMIN' },
        },
      },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;

    tokenAdminA = await login('admin-a@pin149.cl', 'org-a-pin149');
    tokenMemberA = await login('member-a@pin149.cl', 'org-a-pin149');
    tokenAdminB = await login('admin-b@pin149.cl', 'org-b-pin149');
  });

  afterAll(async () => {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
    if (previousUploadDir === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = previousUploadDir;
    if (previousMinioEndpoint === undefined) delete process.env.MINIO_ENDPOINT;
    else process.env.MINIO_ENDPOINT = previousMinioEndpoint;
    if (previousTrustProxy === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = previousTrustProxy;
  });

  it('GET /assets/ping responde 200 sin autenticación', async () => {
    const res = await api().get('/assets/ping').expect(200);
    expect(res.body).toEqual(expect.objectContaining({ status: 'ok' }));
  });

  it('assets tienen límite propio y no heredan el 30/min global', async () => {
    const server = app.getHttpServer();
    const ip = '203.0.113.201';
    for (let i = 0; i < 35; i++) {
      await request(server)
        .get('/assets/ping')
        .set('X-Forwarded-For', ip)
        .expect(200);
    }
  });

  it('POST /species con imagen válida crea registro y sirve el asset', async () => {
    const res = await api()
      .post('/species')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .field('commonName', 'Alerce')
      .field('scientificName', 'Fitzroya cupressoides')
      .attach('image', PNG, {
        filename: '../../evil.png',
        contentType: 'image/png',
      })
      .expect(201);

    expect(res.body.organizationId).toBe(orgAId);
    expect(res.body.imageUrl).toMatch(
      new RegExp(
        `^/api/assets/organizations/${orgAId}/species/[0-9a-f-]{36}\\.png$`,
      ),
    );
    expect(res.body.imageUrl).not.toContain('evil');

    const assetUrl = (res.body.imageUrl as string).replace(/^\/api/, '');
    const asset = await api()
      .get(assetUrl)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(asset.headers['content-type']).toMatch(/^image\/png/);
    expect((asset.body as Buffer).equals(PNG)).toBe(true);

    const own = await api()
      .get(`/species/${res.body.id}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .expect(200);
    expect(own.body.imageUrl).toBe(res.body.imageUrl);

    await api()
      .get(`/species/${res.body.id}`)
      .set('Authorization', `Bearer ${tokenAdminB}`)
      .expect(404);
  });

  it('PATCH /species con imagen válida actualiza el asset', async () => {
    const species = await createSpecies(tokenAdminA, 'Coihue');
    expect(species.imageUrl).toBeNull();

    const res = await api()
      .patch(`/species/${species.id}`)
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .field('commonName', 'Coihue actualizado')
      .attach('image', PNG, {
        filename: 'nueva.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(res.body.commonName).toBe('Coihue actualizado');
    expect(res.body.imageUrl).toMatch(
      new RegExp(
        `^/api/assets/organizations/${orgAId}/species/[0-9a-f-]{36}\\.png$`,
      ),
    );

    const assetUrl = (res.body.imageUrl as string).replace(/^\/api/, '');
    await api().get(assetUrl).expect(200);
  });

  it('PATCH de especie de otro tenant devuelve 404 y no guarda archivo', async () => {
    const species = await createSpecies(tokenAdminA, 'Mañío');
    const before = await listFilesRecursive(uploadDir);

    await api()
      .patch(`/species/${species.id}`)
      .set('Authorization', `Bearer ${tokenAdminB}`)
      .attach('image', PNG, {
        filename: 'ajena.png',
        contentType: 'image/png',
      })
      .expect(404);

    const after = await listFilesRecursive(uploadDir);
    expect(after).toEqual(before);
    const stored = await db.species.findUnique({
      where: { id: species.id },
    });
    expect(stored?.imageUrl).toBeNull();
  });

  it('POST /species con cabecera x-tenant-id ajena devuelve 403', async () => {
    const beforeCount = await db.species.count();
    const beforeFiles = await listFilesRecursive(uploadDir);

    await api()
      .post('/species')
      .set('Authorization', `Bearer ${tokenAdminB}`)
      .set('x-tenant-id', orgAId)
      .field('commonName', 'Intrusa')
      .attach('image', PNG, {
        filename: 'intrusa.png',
        contentType: 'image/png',
      })
      .expect(403);

    expect(await db.species.count()).toBe(beforeCount);
    expect(await listFilesRecursive(uploadDir)).toEqual(beforeFiles);
  });

  it('POST /species sin autenticación devuelve 401', async () => {
    const beforeCount = await db.species.count();
    const beforeFiles = await listFilesRecursive(uploadDir);

    await api()
      .post('/species')
      .field('commonName', 'Sin auth')
      .attach('image', PNG, {
        filename: 'foto.png',
        contentType: 'image/png',
      })
      .expect(401);

    expect(await db.species.count()).toBe(beforeCount);
    expect(await listFilesRecursive(uploadDir)).toEqual(beforeFiles);
  });

  it('POST /species con rol MEMBER devuelve 403', async () => {
    const beforeCount = await db.species.count();

    await api()
      .post('/species')
      .set('Authorization', `Bearer ${tokenMemberA}`)
      .field('commonName', 'Solo admin')
      .attach('image', PNG, {
        filename: 'foto.png',
        contentType: 'image/png',
      })
      .expect(403);

    expect(await db.species.count()).toBe(beforeCount);
  });

  it('POST /species rechaza contenido no-imagen con 400 claro', async () => {
    const beforeCount = await db.species.count();
    const beforeFiles = await listFilesRecursive(uploadDir);

    const res = await api()
      .post('/species')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .field('commonName', 'Archivo falso')
      .attach('image', Buffer.from('<svg onload="alert(1)"></svg>'), {
        filename: 'falsa.png',
        contentType: 'image/png',
      })
      .expect(400);

    expect(res.body.code).toBe('INVALID_FILE_TYPE');
    expect(await db.species.count()).toBe(beforeCount);
    expect(await listFilesRecursive(uploadDir)).toEqual(beforeFiles);
  });

  it('POST /species rechaza MIME incongruente con el contenido', async () => {
    const res = await api()
      .post('/species')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .field('commonName', 'MIME falso')
      .attach('image', PNG, {
        filename: 'foto.jpg',
        contentType: 'image/jpeg',
      })
      .expect(400);

    expect(res.body.code).toBe('FILE_TYPE_MISMATCH');
  });

  it('POST /species rechaza SVG con 400', async () => {
    const res = await api()
      .post('/species')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .field('commonName', 'SVG')
      .attach('image', Buffer.from('<svg></svg>'), {
        filename: 'x.svg',
        contentType: 'image/svg+xml',
      })
      .expect(400);

    expect(res.body.code).toBe('INVALID_FILE_TYPE');
  });

  it('POST /species rechaza archivos sobre 5 MB con 413', async () => {
    const beforeCount = await db.species.count();
    const beforeFiles = await listFilesRecursive(uploadDir);
    const oversized = Buffer.alloc(MAX_IMAGE_UPLOAD_BYTES + 1);
    PNG.copy(oversized);

    await api()
      .post('/species')
      .set('Authorization', `Bearer ${tokenAdminA}`)
      .field('commonName', 'Demasiado grande')
      .attach('image', oversized, {
        filename: 'grande.png',
        contentType: 'image/png',
      })
      .expect(413);

    expect(await db.species.count()).toBe(beforeCount);
    expect(await listFilesRecursive(uploadDir)).toEqual(beforeFiles);
  });

  it('GET /assets rechaza path traversal con 4xx y no filtra archivos externos', async () => {
    const secretPath = path.join(
      path.dirname(uploadDir),
      `secret-pin149-${Date.now()}.png`,
    );
    await writeFile(secretPath, 'CONTENIDO-SECRETO-PIN149');
    const secretName = path.basename(secretPath);

    try {
      const attempts = [
        `/assets/..%2F${secretName}`,
        `/assets/organizations/..%2F..%2F${secretName}`,
        `/assets/%2e%2e%2f${secretName}`,
        `/assets/..%5C${secretName}`,
      ];
      for (const url of attempts) {
        const res = await api().get(url);
        expect([400, 404]).toContain(res.status);
        expect(res.text ?? '').not.toContain('CONTENIDO-SECRETO-PIN149');
      }
    } finally {
      await fs.rm(secretPath, { force: true });
    }
  });

  it('GET /assets de un archivo inexistente devuelve 404 controlado', async () => {
    const res = await api()
      .get('/assets/organizations/org-inexistente/species/no-existe.png')
      .expect(404);
    expect(res.body.code).toBe('ASSET_NOT_FOUND');
  });

  it('organización B no puede leer ni modificar especies de A', async () => {
    const speciesA = await createSpecies(tokenAdminA, 'Lingue');

    await api()
      .get(`/species/${speciesA.id}`)
      .set('Authorization', `Bearer ${tokenAdminB}`)
      .expect(404);

    const listB = await api()
      .get('/species')
      .set('Authorization', `Bearer ${tokenAdminB}`)
      .expect(200);
    expect(
      (listB.body as Array<{ id: string }>).some((s) => s.id === speciesA.id),
    ).toBe(false);
    expect(orgBId).toBeTruthy();
  });
});
