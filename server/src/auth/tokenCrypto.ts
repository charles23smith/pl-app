import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Encrypts secrets we must be able to read back later (Google refresh tokens), unlike passwords
// and session tokens, which are only ever compared and so are hashed instead.
//
// AES-256-GCM: authenticated encryption, so a tampered value fails to decrypt rather than
// decrypting to garbage. The key lives in server/.env (TOKEN_ENCRYPTION_KEY), not in the
// database, so a leaked database dump alone doesn't expose the tokens.
//
// Stored format: "v1.<base64url(iv | authTag | ciphertext)>". The "v1." prefix leaves room to
// change the scheme or rotate keys later without guessing which format a row uses.

const VERSION = "v1";
const IV_BYTES = 12; // the standard nonce size for GCM
const TAG_BYTES = 16;

// TOKEN_ENCRYPTION_KEY is 32 random bytes, base64-encoded. Generate one with:
//   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
export function parseEncryptionKey(base64: string | undefined): Buffer | null {
  if (!base64) return null;
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded");
  return key;
}

export function encryptToken(plain: string, key: Buffer): string {
  const iv = randomBytes(IV_BYTES); // fresh per value: reusing an IV with GCM breaks its security
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION}.${Buffer.concat([iv, tag, ciphertext]).toString("base64url")}`;
}

export function decryptToken(stored: string, key: Buffer): string {
  const [version, payload] = stored.split(".");
  if (version !== VERSION || !payload) throw new Error("Unknown token format");
  const data = Buffer.from(payload, "base64url");
  const iv = data.subarray(0, IV_BYTES);
  const tag = data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = data.subarray(IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
