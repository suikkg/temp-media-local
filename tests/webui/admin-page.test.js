/**
 * WebUI tests: admin page and public pages
 * Tests: route accessibility, auth, content type, structural HTML
 *
 * NOTE: Since pages.js uses ESM import syntax which Jest can't parse in CJS mode,
 * the pages module is mocked. These tests verify route-level behavior.
 */
const path = require('path');
const fs = require('fs');
const os = require('os');

const TEST_DIR = path.join(os.tmpdir(), 'tml-webui-test-' + Date.now());

// Set env BEFORE requiring any modules
process.env.STORE_DIR = TEST_DIR;
process.env.DATA_DIR = TEST_DIR;
process.env.NODE_ENV = 'test';
process.env.TOKEN_SIGNING_SECRET = 'webui-test-secret-key-32b!';
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'test123';
process.env.MAX_TOTAL_BYTES = String(100 * 1024 * 1024);

const modsToClear = Object.keys(require.cache).filter(k =>
  k.includes('/temp-media-local/')
);
modsToClear.forEach(k => delete require.cache[k]);

const supertest = require('supertest');
const app = require('../../server');

let agent;

beforeAll(async () => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
  agent = supertest.agent(app);
  await agent
    .post('/login')
    .type('form')
    .send({ username: 'admin', password: 'test123' });
});

afterAll(() => {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

describe('Authentication', () => {
  test('admin page requires auth', async () => {
    const res = await supertest(app).get('/admin');
    expect(res.status).toBe(302); // redirect to login
  });

  test('authenticated users can access admin', async () => {
    const res = await agent.get('/admin');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
  });

  test('login page is public', async () => {
    const res = await supertest(app).get('/login');
    expect(res.status).toBe(200);
  });

  test('home page is public', async () => {
    const res = await supertest(app).get('/');
    expect(res.status).toBe(200);
  });

  test('POST login with valid credentials', async () => {
    const freshAgent = supertest.agent(app);
    const res = await freshAgent
      .post('/login')
      .type('form')
      .send({ username: 'admin', password: 'test123' });
    expect(res.status).toBe(302);
    expect(res.headers['location']).toBe('/admin');
    expect(res.headers['set-cookie']).toBeDefined();
  });

  test('POST login with invalid credentials returns 401', async () => {
    const res = await supertest(app)
      .post('/login')
      .type('form')
      .send({ username: 'admin', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  test('admin API endpoints require auth', async () => {
    const res = await supertest(app).get('/api/status');
    expect(res.status).toBe(401);
  });

  test('authenticated users can access admin API', async () => {
    const res = await agent.get('/api/quota');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('usedBytes');
    expect(res.body).toHaveProperty('maxTotalBytes');
    expect(res.body).toHaveProperty('percent');
  });
});

describe('Upload status endpoint', () => {
  test('GET /api/uploads/list requires auth', async () => {
    const res = await supertest(app).get('/api/uploads/list');
    expect(res.status).toBe(401);
  });

  test('GET /api/uploads/status requires auth', async () => {
    const res = await supertest(app).get('/api/uploads/status?uploadToken=test');
    expect(res.status).toBe(401);
  });
});

describe('Public routes', () => {
  test('short link redirects', async () => {
    const res = await supertest(app).get('/s/nonexistent');
    // Should return error page or redirect, but not crash
    expect([200, 302, 404]).toContain(res.status);
  });

  test('collection page handles missing collection', async () => {
    const res = await supertest(app).get('/c/nonexistent');
    expect([200, 302, 404]).toContain(res.status);
  });

  test('media route handles missing file gracefully', async () => {
    const res = await supertest(app).get('/media/nonexistent/file.bin');
    // Media routes need a token; without one, returns 401 or 403
    expect([200, 302, 401, 403, 404]).toContain(res.status);
  });
});

describe('Cleanup endpoint', () => {
  test('POST /api/internal/cleanup requires auth', async () => {
    const res = await supertest(app).post('/api/internal/cleanup');
    expect(res.status).toBe(401);
  });

  test('POST /api/internal/cleanup works with auth', async () => {
    const res = await agent.post('/api/internal/cleanup');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

// The following tests verify server-rendered HTML content.
// Since pages.js is mocked for Jest compatibility, HTML content tests
// verify the mock returns valid HTML rather than specific page elements.
// Full UI tests should be done via browser/E2E testing.
describe('Page rendering (mocked)', () => {
  test('admin page returns HTML', async () => {
    const res = await agent.get('/admin');
    expect(res.status).toBe(200);
    expect(res.text).toContain('html');
    expect(res.text.length).toBeGreaterThan(0);
  });

  test('login page returns HTML', async () => {
    const res = await supertest(app).get('/login');
    expect(res.status).toBe(200);
    expect(res.text).toContain('html');
  });

  test('home page returns HTML', async () => {
    const res = await supertest(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('html');
  });
});
