/**
 * System tests: cleanup handler
 * Tests: expired file cleanup, orphaned .parts cleanup, quota resync
 */
const path = require('path');
const fs = require('fs');
const os = require('os');

const TEST_DIR = path.join(os.tmpdir(), 'tml-sys-test-' + Date.now());
const TOKEN_SECRET = 'system-test-secret-key-32b!!!';

beforeAll(() => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
});

afterAll(() => {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
});

// Clear caches and set env
function resetModules() {
  const modsToClear = Object.keys(require.cache).filter(k =>
    k.includes('/temp-media-local/')
  );
  modsToClear.forEach(k => delete require.cache[k]);
  process.env.STORE_DIR = TEST_DIR;
  process.env.DATA_DIR = TEST_DIR;
  process.env.NODE_ENV = 'test';
  process.env.TOKEN_SIGNING_SECRET = TOKEN_SECRET;
}

describe('cleanup: expired files', () => {
  beforeEach(() => {
    resetModules();
  });

  test('removes files with past expiresAt', async () => {
    const store = require('../../lib/store');
    const { saveMeta } = require('../../lib/meta');
    const { handleCleanup } = require('../../handlers/cleanup');

    // Create an expired file
    const key = 'expired/file.bin';
    await store.put(key, Buffer.from('expired data'), {
      customMetadata: { expiresAt: '2020-01-01T00:00:00.000Z' },
    });
    await saveMeta(key, {
      key, originalName: 'file.bin', size: 12,
      uploadedAt: '2020-01-01T00:00:00.000Z',
      expiresAt: '2020-01-01T00:00:00.000Z', groupId: 'expired',
    });

    // Create a non-expired file
    const key2 = 'valid/file.bin';
    await store.put(key2, Buffer.from('valid data'), {
      customMetadata: { expiresAt: '2099-01-01T00:00:00.000Z' },
    });
    await saveMeta(key2, {
      key: key2, originalName: 'file.bin', size: 10,
      uploadedAt: new Date().toISOString(),
      expiresAt: '2099-01-01T00:00:00.000Z', groupId: 'valid',
    });

    await handleCleanup();

    // Expired file should be gone
    expect(store.head(key)).toBeNull();
    // Valid file should remain
    expect(store.head(key2)).not.toBeNull();
    expect(store.head(key2).size).toBe(10);
  });
});

describe('cleanup: orphaned .parts', () => {
  beforeEach(() => {
    resetModules();
  });

  test('removes .parts directories with no corresponding upload token', async () => {
    const store = require('../../lib/store');
    const db = require('../../lib/db');
    const { handleCleanup } = require('../../handlers/cleanup');

    // Create an orphaned .parts directory (no corresponding upload token in DB)
    const orphanToken = 'deadbeef1234567890abcdef12345678';
    const partsDir = path.join(TEST_DIR, '.parts', orphanToken);
    fs.mkdirSync(partsDir, { recursive: true });
    fs.writeFileSync(path.join(partsDir, 'part_00001'), Buffer.alloc(1024 * 1024)); // 1MB
    fs.writeFileSync(path.join(partsDir, 'part_00002'), Buffer.alloc(512 * 1024)); // 0.5MB

    // Create an ACTIVE .parts directory (token exists in DB)
    const activeToken = 'active11111111111111111111111111';
    const activePartsDir = path.join(TEST_DIR, '.parts', activeToken);
    fs.mkdirSync(activePartsDir, { recursive: true });
    fs.writeFileSync(path.join(activePartsDir, 'part_00001'), Buffer.alloc(100));
    db.kvPut(`upload:${activeToken}`, JSON.stringify({
      key: 'active/test.bin', size: 1024, groupId: 'active',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      originalName: 'test.bin',
    }), { expirationTtl: 86400 });

    await handleCleanup();

    // Orphaned parts should be deleted
    expect(fs.existsSync(partsDir)).toBe(false);

    // Active parts should remain
    expect(fs.existsSync(activePartsDir)).toBe(true);

    // Cleanup active token
    db.kvDelete(`upload:${activeToken}`);
    fs.rmSync(activePartsDir, { recursive: true, force: true });
  });
});

describe('cleanup: quota resync', () => {
  beforeEach(() => {
    resetModules();
  });

  test('syncs used bytes to actual file sizes on disk', async () => {
    const store = require('../../lib/store');
    const quota = require('../../lib/quota');
    const { saveMeta } = require('../../lib/meta');
    const { handleCleanup } = require('../../handlers/cleanup');

    // Clean up any leftover files from previous tests
    const storeDir = TEST_DIR;
    if (fs.existsSync(storeDir)) {
      for (const entry of fs.readdirSync(storeDir)) {
        if (entry.startsWith('.')) continue;
        fs.rmSync(path.join(storeDir, entry), { recursive: true, force: true });
      }
    }

    // Set a wrong usedBytes value
    quota.syncUsed(999999);
    quota.syncReserved({});

    // Create files totaling 50 bytes
    await store.put('sync/a.bin', Buffer.from('A'.repeat(20)), {
      customMetadata: { expiresAt: '2099-01-01T00:00:00.000Z' },
    });
    await saveMeta('sync/a.bin', {
      key: 'sync/a.bin', originalName: 'a.bin', size: 20,
      uploadedAt: new Date().toISOString(),
      expiresAt: '2099-01-01T00:00:00.000Z', groupId: 'sync',
    });

    await store.put('sync/b.bin', Buffer.from('B'.repeat(30)), {
      customMetadata: { expiresAt: '2099-01-01T00:00:00.000Z' },
    });
    await saveMeta('sync/b.bin', {
      key: 'sync/b.bin', originalName: 'b.bin', size: 30,
      uploadedAt: new Date().toISOString(),
      expiresAt: '2099-01-01T00:00:00.000Z', groupId: 'sync',
    });

    await handleCleanup();

    // Used bytes should now reflect actual files on disk
    const status = quota.status();
    expect(status.usedBytes).toBe(50);
  });
});
