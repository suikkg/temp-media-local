/**
 * Unit tests: lib/utils.js
 * Tests utility functions: sanitize, format, parse, crypto helpers
 */
const utils = require('../../lib/utils');

describe('sanitizeFilename', () => {
  test('strips path separators', () => {
    expect(utils.sanitizeFilename('/etc/passwd')).toBe('passwd');
    expect(utils.sanitizeFilename('a/b/c.txt')).toBe('c.txt');
  });

  test('replaces special chars with underscore', () => {
    const cleaned = utils.sanitizeFilename('file name with spaces.txt');
    expect(cleaned).toBe('file_name_with_spaces.txt');
  });

  test('handles empty gracefully', () => {
    expect(utils.sanitizeFilename('')).toBe('file');
  });

  test('preserves safe chars', () => {
    expect(utils.sanitizeFilename('my-file_v1.0.tar.gz')).toBe('my-file_v1.0.tar.gz');
  });
});

describe('formatBytes', () => {
  test('formats zero', () => {
    expect(utils.formatBytes(0)).toBe('0 B');
  });

  test('formats KB', () => {
    expect(utils.formatBytes(1500)).toMatch(/1\.5.*KB/);
  });

  test('formats MB', () => {
    const result = utils.formatBytes(1048576);
    expect(result).toMatch(/1\.0[45].*MB/);
  });

  test('formats GB', () => {
    expect(utils.formatBytes(1073741824)).toMatch(/1\.0[78].*GB/);
  });

  test('handles NaN', () => {
    expect(utils.formatBytes(NaN)).toBe('未知');
  });
});

describe('guessContentType', () => {
  test('detects video types', () => {
    expect(utils.guessContentType('video.mp4')).toBe('video/mp4');
    expect(utils.guessContentType('movie.webm')).toBe('video/webm');
    expect(utils.guessContentType('clip.mkv')).toBe('video/x-matroska');
  });

  test('detects image types', () => {
    expect(utils.guessContentType('photo.jpg')).toBe('image/jpeg');
    expect(utils.guessContentType('icon.png')).toBe('image/png');
    expect(utils.guessContentType('anim.gif')).toBe('image/gif');
  });

  test('detects audio types', () => {
    expect(utils.guessContentType('song.mp3')).toBe('audio/mpeg');
    expect(utils.guessContentType('sound.wav')).toBe('audio/wav');
  });

  test('defaults to octet-stream', () => {
    expect(utils.guessContentType('unknown.xyz')).toBe('application/octet-stream');
  });
});

describe('parseRangeHeader', () => {
  test('parses bytes=0-99', () => {
    const range = utils.parseRangeHeader('bytes=0-99', 500);
    expect(range).toEqual({ start: 0, end: 99 });
  });

  test('parses bytes=100-', () => {
    const range = utils.parseRangeHeader('bytes=100-', 500);
    expect(range).toEqual({ start: 100, end: 499 });
  });

  test('parses bytes=-200 (suffix)', () => {
    const range = utils.parseRangeHeader('bytes=-200', 500);
    expect(range).toEqual({ start: 300, end: 499 });
  });

  test('returns null for invalid header', () => {
    expect(utils.parseRangeHeader('', 500)).toBeNull();
    expect(utils.parseRangeHeader('invalid', 500)).toBeNull();
  });

  test('returns null for out-of-range', () => {
    expect(utils.parseRangeHeader('bytes=600-700', 500)).toBeNull();
  });
});

describe('randomId', () => {
  test('generates 32-char hex string', () => {
    const id = utils.randomId();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
  });

  test('generates unique values', () => {
    const ids = new Set();
    for (let i = 0; i < 100; i++) ids.add(utils.randomId());
    expect(ids.size).toBe(100);
  });
});

describe('createToken / verifyToken', () => {
  test('round-trips correctly', async () => {
    const secret = 'test-secret-key-32bytes!!';
    const key = 'group123/file.txt';
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;

    const token = await utils.createToken(secret, key, expiresAt);
    const data = await utils.verifyToken(secret, token, key);
    expect(data).not.toBeNull();
    expect(data.k).toBe(key);
    expect(data.exp).toBe(expiresAt);
  });

  test('rejects expired token', async () => {
    const secret = 'test-secret-key-32bytes!!';
    const key = 'group/file.txt';
    const expiresAt = Math.floor(Date.now() / 1000) - 60; // in the past

    const token = await utils.createToken(secret, key, expiresAt);
    const data = await utils.verifyToken(secret, token, key);
    expect(data).toBeNull();
  });

  test('accepts any key in same group', async () => {
    // Tokens are group-scoped: any file in the same group passes verification
    const secret = 'test-secret-key-32bytes!!';
    const token = await utils.createToken(secret, 'group/a.txt', 9999999999);
    const data = await utils.verifyToken(secret, token, 'group/b.txt');
    expect(data).not.toBeNull();
    expect(data.k).toBe('group/a.txt');
  });

  test('rejects key in different group', async () => {
    const secret = 'test-secret-key-32bytes!!';
    const token = await utils.createToken(secret, 'groupA/x.txt', 9999999999);
    const data = await utils.verifyToken(secret, token, 'groupB/x.txt');
    expect(data).toBeNull();
  });

  test('rejects tampered token', async () => {
    const secret = 'test-secret-key-32bytes!!';
    const token = await utils.createToken(secret, 'group/x.txt', 9999999999);
    const tampered = token.slice(0, -4) + 'XXXX';
    const data = await utils.verifyToken(secret, tampered, 'group/x.txt');
    expect(data).toBeNull();
  });
});

describe('getEnv', () => {
  test('returns numeric fallback when unset', () => {
    delete process.env.TEST_NUM;
    expect(utils.getEnv('TEST_NUM', 42)).toBe(42);
  });

  test('returns parsed numeric value', () => {
    process.env.TEST_NUM = '99';
    expect(utils.getEnv('TEST_NUM', 42)).toBe(99);
    delete process.env.TEST_NUM;
  });
});
