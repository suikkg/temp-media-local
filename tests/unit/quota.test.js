/**
 * Unit tests: lib/quota.js
 * Tests in-memory quota management with SQLite persistence
 */
const path = require('path');
const os = require('os');

// Use temp DB
const testDir = path.join(os.tmpdir(), 'tml-test-quota-' + Date.now());
process.env.STORE_DIR = testDir;
process.env.MAX_TOTAL_BYTES = '100';

// Reset the DB module's cached connection
delete require.cache[require.resolve('../../lib/db')];
delete require.cache[require.resolve('../../lib/quota')];

const fs = require('fs');
fs.mkdirSync(testDir, { recursive: true });

const quota = require('../../lib/quota');

// Reset quota state to zero for clean test isolation
quota.syncUsed(0);
quota.syncReserved({});

afterAll(() => {
  fs.rmSync(testDir, { recursive: true, force: true });
});

describe('quota.reserve', () => {
  test('reserves space successfully', () => {
    const result = quota.reserve('token-1', 30, 100);
    expect(result.ok).toBe(true);
  });

  test('prevents exceeding max total', () => {
    // Already reserved 30, try to reserve 80 more -> 30+80=110 > 100
    const result = quota.reserve('token-2', 80, 100);
    expect(result.ok).toBe(false);
  });

  test('idempotent re-reserve same token', () => {
    // Reserve same token again should be ok
    const result = quota.reserve('token-1', 30, 100);
    expect(result.ok).toBe(true);
  });
});

describe('quota.commit', () => {
  test('moves reserved to used', () => {
    const before = quota.status();
    quota.commit('token-1');
    const after = quota.status();
    expect(after.usedBytes).toBe(before.usedBytes + 30);
    expect(after.reservedBytes).toBe(before.reservedBytes - 30);
  });

  test('no-op for unknown token', () => {
    const before = quota.status();
    quota.commit('nonexistent');
    const after = quota.status();
    expect(after.usedBytes).toBe(before.usedBytes);
  });
});

describe('quota.release', () => {
  test('frees reserved space', () => {
    quota.reserve('token-rel', 20, 500);
    const before = quota.status();
    quota.release('token-rel');
    const after = quota.status();
    expect(after.reservedBytes).toBe(before.reservedBytes - 20);
    expect(after.usedBytes).toBe(before.usedBytes);
  });
});

describe('quota.syncUsed', () => {
  test('sets usedBytes to exact value', () => {
    quota.syncUsed(42);
    expect(quota.status().usedBytes).toBe(42);
  });
});

describe('quota.syncReserved', () => {
  test('replaces reserved map from kv snapshot', () => {
    quota.syncReserved({ 'a': 10, 'b': 20 });
    const s = quota.status();
    expect(s.reservedBytes).toBe(30);
  });
});

describe('quota.status', () => {
  test('returns percent and formatted values', () => {
    quota.syncUsed(25);
    quota.syncReserved({});
    const s = quota.status();
    expect(s.usedBytes).toBe(25);
    expect(s.maxTotalBytes).toBe(100);
    expect(s.percent).toBe(25);
  });
});
