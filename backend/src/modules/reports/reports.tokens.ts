import crypto from 'node:crypto';

const BASE64URL_TOKEN_REGEX = /^[A-Za-z0-9_-]{43,128}$/;

/**
 * Generates an unguessable URL-safe base64 token with at least 32 bytes of CSPRNG entropy.
 */
export function generateOpaqueToken(byteLength = 32): string {
  if (byteLength < 32) {
    throw new Error('Token byteLength must be at least 32 bytes');
  }
  return crypto.randomBytes(byteLength).toString('base64url');
}

/**
 * Computes the SHA-256 hex digest of a raw token for database storage and lookup.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

/**
 * Constant-time verification of a raw capability/share token against a stored SHA-256 hex hash.
 */
export function verifyTokenHash(rawToken: string, expectedSha256Hex: string): boolean {
  const actualBuf = Buffer.from(hashToken(rawToken), 'hex');
  const expectedBuf = Buffer.from(expectedSha256Hex, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function isValidPublicTokenFormat(rawToken: string): boolean {
  return BASE64URL_TOKEN_REGEX.test(rawToken);
}
