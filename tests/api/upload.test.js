/**
 * API tests: upload lifecycle
 * Tests: start → part → status → complete, abort, resume via API endpoints
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const TEST_DIR = path.join(os.tmpdir(), 'tml-api-test-' + Date.now());

// Set env BEFORE requiring any modules
process.env.STORE_DIR = TEST_DIR;
process.env.DATA_DIR = TEST_DIR;
process.env.NODE_ENV = 'test';
process.env.TOKEN_SIGNING_SECRET = 'test-secret-32-bytes-long!!!';
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'test123';
process.env.MAX_TOTAL_BYTES = String(100 * 1024 * 1024); // 100MB
process.env.PORT = '0'; // Don't listen

// Need to clear all module caches since env vars affect init
const modsToClear = Object.keys(require.cache).filter(k =>
  k.includes('/temp-media-local/')
);
modsToClear.forEach(k => delete require.cache[k]);

const supertest = require('supertest');
const app = require('../../server');

let agent;

beforeAll(async () => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
  // Login and get a session
  agent = supertest.agent(app);
  await agent
    .post('/login')
    .type('form')
    .send({ username: 'admin', password: 'test123' });
});

afterAll(() => {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

describe('POST /api/uploads/start', () => {
  test('creates new upload session', async () => {
    const res = await agent
      .post('/api/uploads/start')
      .send({ filename: 'test.bin', size: 10485760, contentType: 'application/octet-stream' });
    expect(res.status).toBe(200);
    expect(res.body.uploadToken).toMatch(/^[0-9a-f]{32}$/);
    expect(res.body.key).toMatch(/^[0-9a-f]+\/test\.bin$/);
    expect(res.body.partSize).toBeGreaterThan(0);
    expect(res.body.expires_in).toBeGreaterThan(0);
  });

  test('rejects missing size', async () => {
    const res = await agent
      .post('/api/uploads/start')
      .send({ filename: 'test.bin' });
    expect(res.status).toBe(400);
  });

  test('rejects oversized file', async () => {
    const res = await agent
      .post('/api/uploads/start')
      .send({ filename: 'big.bin', size: 10 * 1024 * 1024 * 1024 }); // 10GB
    expect(res.status).toBe(413);
  });

  test('requires admin auth', async () => {
    const res = await supertest(app)
      .post('/api/uploads/start')
      .send({ filename: 'x.bin', size: 100 });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/uploads/part', () => {
  let uploadToken;

  beforeAll(async () => {
    const res = await agent
      .post('/api/uploads/start')
      .send({ filename: 'parts.bin', size: 16 * 1024 * 1024, contentType: 'application/octet-stream' });
    uploadToken = res.body.uploadToken;
  });

  test('uploads a part via raw body', async () => {
    const chunk = crypto.randomBytes(1024);
    const res = await agent
      .post(`/api/uploads/part?uploadToken=${uploadToken}&partNumber=1`)
      .set('Content-Type', 'application/octet-stream')
      .send(chunk);
    expect(res.status).toBe(200);
    expect(res.body.partNumber).toBe(1);
    expect(res.body.etag).toMatch(/^[0-9a-f]{32}$/);
  });

  test('rejects upload without token', async () => {
    const res = await agent
      .post('/api/uploads/part?partNumber=1')
      .send(Buffer.from('data'));
    expect(res.status).toBe(400);
  });
});

describe('GET /api/uploads/status', () => {
  let uploadToken;

  beforeAll(async () => {
    const res = await agent
      .post('/api/uploads/start')
      .send({ filename: 'status.bin', size: 20 * 1024 * 1024, contentType: 'application/octet-stream' });
    uploadToken = res.body.uploadToken;
    // Upload 2 parts
    await agent
      .post(`/api/uploads/part?uploadToken=${uploadToken}&partNumber=1`)
      .send(crypto.randomBytes(8 * 1024 * 1024));
    await agent
      .post(`/api/uploads/part?uploadToken=${uploadToken}&partNumber=3`)
      .send(crypto.randomBytes(4 * 1024 * 1024));
  });

  test('reports uploaded parts correctly', async () => {
    const res = await agent.get(`/api/uploads/status?uploadToken=${uploadToken}`);
    expect(res.status).toBe(200);
    expect(res.body.uploadToken).toBe(uploadToken);
    expect(res.body.size).toBe(20 * 1024 * 1024);
    expect(res.body.uploadedParts).toContain(1);
    expect(res.body.uploadedParts).toContain(3);
    expect(res.body.uploadedParts).not.toContain(2);
    expect(res.body.uploadedPercent).toBeGreaterThan(0);
    expect(res.body.totalParts).toBe(3); // 20MB / 8MB = 3 parts
  });

  test('returns 404 for expired/missing token', async () => {
    const res = await agent.get('/api/uploads/status?uploadToken=nonexistent1234567890123456');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/uploads/list', () => {
  test('lists all active uploads', async () => {
    // Start one more upload so we have something to list
    await agent
      .post('/api/uploads/start')
      .send({ filename: 'listme.bin', size: 1024 });

    const res = await agent.get('/api/uploads/list');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.uploads)).toBe(true);
    expect(res.body.uploads.length).toBeGreaterThanOrEqual(1);
    expect(res.body.uploads[0].uploadToken).toMatch(/^[0-9a-f]{32}$/);
    expect(res.body.uploads[0].originalName).toBeTruthy();
  });
});

describe('POST /api/uploads/complete', () => {
  let uploadToken;

  beforeAll(async () => {
    const res = await agent
      .post('/api/uploads/start')
      .send({ filename: 'complete.bin', size: 10 * 1024 * 1024 });
    uploadToken = res.body.uploadToken;
    // Upload all 2 parts
    await agent
      .post(`/api/uploads/part?uploadToken=${uploadToken}&partNumber=1`)
      .send(crypto.randomBytes(8 * 1024 * 1024));
    await agent
      .post(`/api/uploads/part?uploadToken=${uploadToken}&partNumber=2`)
      .send(crypto.randomBytes(2 * 1024 * 1024));
  });

  test('completes upload and merges parts', async () => {
    const res = await agent
      .post('/api/uploads/complete')
      .send({ uploadToken, parts: [] });
    expect(res.status).toBe(200);
    expect(res.body.key).toMatch(/complete\.bin$/);
    expect(res.body.shortUrl || res.body.viewUrl).toBeTruthy();
    expect(res.body.expires_in).toBeGreaterThan(0);

    // Verify file exists on disk
    const fp = path.join(TEST_DIR, res.body.key);
    expect(fs.existsSync(fp)).toBe(true);
    expect(fs.statSync(fp).size).toBe(10 * 1024 * 1024);
  });
});

describe('POST /api/upload/abort', () => {
  let uploadToken, key;

  beforeAll(async () => {
    const res = await agent
      .post('/api/uploads/start')
      .send({ filename: 'abort.bin', size: 5 * 1024 * 1024 });
    uploadToken = res.body.uploadToken;
    key = res.body.key;
    await agent
      .post(`/api/uploads/part?uploadToken=${uploadToken}&partNumber=1`)
      .send(crypto.randomBytes(1024));
  });

  test('aborts upload and cleans up', async () => {
    const res = await agent
      .post('/api/upload/abort')
      .send({ uploadToken, key });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Verify token is gone
    const statusRes = await agent.get(`/api/uploads/status?uploadToken=${uploadToken}`);
    expect(statusRes.status).toBe(404);

    // Verify parts cleaned up
    const partDir = path.join(TEST_DIR, '.parts', uploadToken);
    expect(fs.existsSync(partDir)).toBe(false);
  });
});

describe('Resume scenarios (integration)', () => {
  test('status after partial upload then page refresh simulation', async () => {
    // Start an upload
    const startRes = await agent
      .post('/api/uploads/start')
      .send({ filename: 'resume.bin', size: 16 * 1024 * 1024 });
    const token = startRes.body.uploadToken;

    // Upload part 1
    await agent
      .post(`/api/uploads/part?uploadToken=${token}&partNumber=1`)
      .send(crypto.randomBytes(8 * 1024 * 1024));

    // Simulate page refresh — query status
    const statusRes = await agent.get(`/api/uploads/status?uploadToken=${token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.uploadedParts).toEqual([1]);
    expect(statusRes.body.totalParts).toBe(2);

    // Upload remaining part 2
    await agent
      .post(`/api/uploads/part?uploadToken=${token}&partNumber=2`)
      .send(crypto.randomBytes(8 * 1024 * 1024));

    // Complete
    const compRes = await agent
      .post('/api/uploads/complete')
      .send({ uploadToken: token, parts: [] });
    expect(compRes.status).toBe(200);

    // Verify merged file size
    const fp = path.join(TEST_DIR, compRes.body.key);
    expect(fs.statSync(fp).size).toBe(16 * 1024 * 1024);
  });
});
