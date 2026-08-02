/**
 * Unit tests: lib/store.js
 * Tests local file storage: put, get, head, del, list
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

// Use a temp directory for test isolation
const testDir = path.join(os.tmpdir(), 'tml-test-store-' + Date.now());
process.env.STORE_DIR = testDir;

// Clear module cache so store picks up new STORE_DIR
delete require.cache[require.resolve('../../lib/store')];
const store = require('../../lib/store');

beforeAll(() => {
  fs.mkdirSync(testDir, { recursive: true });
});

afterAll(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('store.put', () => {
  test('writes a buffer and returns key + size', async () => {
    const buf = Buffer.from('hello world');
    const result = await store.put('test/buffer.txt', buf, {
      httpMetadata: { contentType: 'text/plain' },
    });
    expect(result.key).toBe('test/buffer.txt');
    expect(result.size).toBe(11);
    expect(fs.existsSync(path.join(testDir, 'test', 'buffer.txt'))).toBe(true);
    expect(fs.existsSync(path.join(testDir, 'test', 'buffer.txt.meta.json'))).toBe(true);
  });

  test('writes a string', async () => {
    const result = await store.put('test/string.txt', 'hello', {});
    expect(result.size).toBe(5);
    expect(fs.readFileSync(path.join(testDir, 'test', 'string.txt'), 'utf-8')).toBe('hello');
  });
});

describe('store.get', () => {
  beforeAll(async () => {
    await store.put('get-test/file.bin', Buffer.from('test data'), {
      httpMetadata: { contentType: 'application/octet-stream' },
      customMetadata: { expiresAt: '2099-01-01T00:00:00.000Z' },
    });
  });

  test('returns file metadata and readable stream', () => {
    const obj = store.get('get-test/file.bin');
    expect(obj).not.toBeNull();
    expect(obj.key).toBe('get-test/file.bin');
    expect(obj.size).toBe(9);
    expect(obj.httpMetadata.contentType).toBe('application/octet-stream');
    expect(obj.customMetadata.expiresAt).toBe('2099-01-01T00:00:00.000Z');
    expect(typeof obj.body.pipe).toBe('function');
  });

  test('returns null for missing file', () => {
    expect(store.get('nonexistent')).toBeNull();
  });
});

describe('store.head', () => {
  test('returns file info without body stream', () => {
    const obj = store.head('get-test/file.bin');
    expect(obj).not.toBeNull();
    expect(obj.key).toBe('get-test/file.bin');
    expect(obj.size).toBe(9);
    expect(obj.customMetadata.expiresAt).toBe('2099-01-01T00:00:00.000Z');
    expect(obj.body).toBeUndefined();
  });

  test('returns null for missing file', () => {
    expect(store.head('nonexistent')).toBeNull();
  });
});

describe('store.del', () => {
  beforeAll(async () => {
    await store.put('del-test/temp.txt', Buffer.from('delete me'), {});
  });

  test('deletes file and meta', () => {
    const fp = path.join(testDir, 'del-test', 'temp.txt');
    expect(fs.existsSync(fp)).toBe(true);

    const result = store.del('del-test/temp.txt');
    expect(result.deleted).toBe(true);
    expect(result.size).toBe(9);
    expect(fs.existsSync(fp)).toBe(false);
    expect(fs.existsSync(fp + '.meta.json')).toBe(false);
  });
});

describe('store.list', () => {
  beforeAll(async () => {
    await store.put('list/a.txt', Buffer.from('a'), {});
    await store.put('list/b.txt', Buffer.from('bb'), {});
  });

  test('lists files', () => {
    const listing = store.list({ limit: 10 });
    expect(listing.objects.length).toBeGreaterThanOrEqual(2);
    const keys = listing.objects.map(o => o.key);
    expect(keys).toContain('list/a.txt');
    expect(keys).toContain('list/b.txt');
  });

  test('excludes .meta.json files', () => {
    const listing = store.list({ limit: 50 });
    for (const obj of listing.objects) {
      expect(obj.key).not.toMatch(/\.meta\.json$/);
    }
  });

  test('excludes hidden directories (.parts)', () => {
    // Create a .parts directory with files
    const partsDir = path.join(testDir, '.parts', 'test-token');
    fs.mkdirSync(partsDir, { recursive: true });
    fs.writeFileSync(path.join(partsDir, 'part_00001'), 'chunk-data');
    fs.writeFileSync(path.join(partsDir, 'part_00002'), 'chunk-data');

    const listing = store.list({ limit: 50 });
    for (const obj of listing.objects) {
      expect(obj.key).not.toMatch(/^\.parts/);
    }

    // Cleanup
    fs.rmSync(path.join(testDir, '.parts'), { recursive: true, force: true });
  });
});
