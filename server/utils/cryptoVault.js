// ================================================================
//  server/utils/cryptoVault.js
//  Authenticated AES-256-GCM Session Encryption & Local Vault
// ================================================================

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { logger } = require('./logger');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits standard for GCM
const TAG_LENGTH = 16; // 128 bits auth tag
const VERSION = 0x01; // Envelope version 1

// Derive or retrieve 256-bit encryption key
function getVaultKey(customKey = null) {
  const rawKey = customKey || process.env.SESSION_SECRET_KEY || 'linkedai-default-secure-vault-key-2026';
  // Use SHA-256 to ensure exactly 32 bytes
  return crypto.createHash('sha256').update(String(rawKey)).digest();
}

/**
 * Encrypts a buffer using AES-256-GCM.
 * Output format: [1 byte version][12 bytes IV][16 bytes Auth Tag][Ciphertext]
 */
function encryptData(plainBuffer, key = getVaultKey()) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();

  const versionBuf = Buffer.from([VERSION]);
  return Buffer.concat([versionBuf, iv, tag, encrypted]);
}

/**
 * Decrypts an AES-256-GCM envelope buffer.
 */
function decryptData(envelopeBuffer, key = getVaultKey()) {
  if (!envelopeBuffer || envelopeBuffer.length < 1 + IV_LENGTH + TAG_LENGTH) {
    throw new Error('Invalid encrypted envelope: payload too short');
  }

  const version = envelopeBuffer.readUInt8(0);
  if (version !== VERSION) {
    throw new Error(`Unsupported envelope version: ${version}`);
  }

  const iv = envelopeBuffer.subarray(1, 1 + IV_LENGTH);
  const tag = envelopeBuffer.subarray(1 + IV_LENGTH, 1 + IV_LENGTH + TAG_LENGTH);
  const ciphertext = envelopeBuffer.subarray(1 + IV_LENGTH + TAG_LENGTH);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/**
 * Encrypts a JSON object and saves to disk as .enc
 */
function saveEncryptedSession(filePath, sessionObject, key = getVaultKey()) {
  const jsonStr = JSON.stringify(sessionObject);
  const encryptedBuf = encryptData(Buffer.from(jsonStr, 'utf8'), key);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, encryptedBuf);
  logger.info({ event: 'session_encrypted', file: path.basename(filePath) }, 'Saved AES-256-GCM encrypted session');
}

/**
 * Reads and decrypts a .enc session file into a parsed JavaScript object
 */
function loadEncryptedSession(filePath, key = getVaultKey()) {
  if (!fs.existsSync(filePath)) return null;
  const encryptedBuf = fs.readFileSync(filePath);
  const decryptedBuf = decryptData(encryptedBuf, key);
  return JSON.parse(decryptedBuf.toString('utf8'));
}

/**
 * Automatically migrates existing plaintext linkedin_state.json to linkedin_state.enc
 */
function migratePlaintextSession(plainJsonPath, encPath, key = getVaultKey()) {
  if (fs.existsSync(plainJsonPath)) {
    try {
      const raw = fs.readFileSync(plainJsonPath, 'utf8');
      const parsed = JSON.parse(raw);
      saveEncryptedSession(encPath, parsed, key);
      fs.unlinkSync(plainJsonPath);
      logger.info({ event: 'plaintext_session_migrated', rawRemoved: true }, 'Migrated plaintext session to AES-256-GCM');
      return true;
    } catch (err) {
      logger.error({ err: err.message }, 'Failed to migrate plaintext session');
      return false;
    }
  }
  return false;
}

/**
 * Self-test to verify encryption, decryption, and tampering detection
 */
function runSelfTest() {
  const testPayload = JSON.stringify({ test: 'LinkedAI Session Security', timestamp: Date.now() });
  const key = getVaultKey('test-key-1234567890');
  
  // 1. Round-trip test
  const encrypted = encryptData(Buffer.from(testPayload, 'utf8'), key);
  const decrypted = decryptData(encrypted, key).toString('utf8');
  if (decrypted !== testPayload) {
    throw new Error('Self-test FAILED: decrypted text does not match original');
  }

  // 2. Tampering test
  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0xff; // Flip a bit in ciphertext
  let tamperingCaught = false;
  try {
    decryptData(tampered, key);
  } catch (_) {
    tamperingCaught = true;
  }
  if (!tamperingCaught) {
    throw new Error('Self-test FAILED: tampered ciphertext was not detected by auth tag');
  }

  return { success: true, message: 'AES-256-GCM CryptoVault passed all self-tests' };
}

module.exports = {
  getVaultKey,
  encryptData,
  decryptData,
  saveEncryptedSession,
  loadEncryptedSession,
  migratePlaintextSession,
  runSelfTest,
};

