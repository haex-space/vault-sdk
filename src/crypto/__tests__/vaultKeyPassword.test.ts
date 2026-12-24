import { describe, it, expect } from 'vitest'
import {
  generateVaultKey,
  wrapKey,
  unwrapKey,
  arrayBufferToBase64,
  base64ToArrayBuffer,
  encryptVaultKey,
  decryptVaultKey,
  deriveKeyFromPassword,
  encryptString,
  decryptString,
} from '../vaultKey'

describe('vaultKey password encryption and encoding', () => {
  // ============================================================================
  // Password-Based Encryption Tests (encryptVaultKey / decryptVaultKey)
  // ============================================================================

  describe('encryptVaultKey / decryptVaultKey (password-based)', () => {
    it('should encrypt and decrypt vault key with password', async () => {
      const vaultKey = generateVaultKey()
      const password = 'test-password-123'

      const encrypted = await encryptVaultKey(vaultKey, password)
      const decrypted = await decryptVaultKey(
        encrypted.encryptedVaultKey,
        encrypted.salt,
        encrypted.vaultKeyNonce,
        password
      )

      expect(arrayBufferToBase64(decrypted)).toBe(arrayBufferToBase64(vaultKey))
    })

    it('should produce different ciphertext for same key with different passwords', async () => {
      const vaultKey = generateVaultKey()

      const encrypted1 = await encryptVaultKey(vaultKey, 'password1')
      const encrypted2 = await encryptVaultKey(vaultKey, 'password2')

      expect(encrypted1.encryptedVaultKey).not.toBe(encrypted2.encryptedVaultKey)
      expect(encrypted1.salt).not.toBe(encrypted2.salt)
    })

    it('should fail to decrypt with wrong password', async () => {
      const vaultKey = generateVaultKey()
      const encrypted = await encryptVaultKey(vaultKey, 'correct-password')

      await expect(
        decryptVaultKey(
          encrypted.encryptedVaultKey,
          encrypted.salt,
          encrypted.vaultKeyNonce,
          'wrong-password'
        )
      ).rejects.toThrow()
    })

    it('should handle passwords with special characters', async () => {
      const vaultKey = generateVaultKey()
      const passwords = ['pässwörd!@#$%', '密码123', '🔐secure🔑', 'pass word with spaces']

      for (const password of passwords) {
        const encrypted = await encryptVaultKey(vaultKey, password)
        const decrypted = await decryptVaultKey(
          encrypted.encryptedVaultKey,
          encrypted.salt,
          encrypted.vaultKeyNonce,
          password
        )
        expect(arrayBufferToBase64(decrypted)).toBe(arrayBufferToBase64(vaultKey))
      }
    })

    it('should handle empty password', async () => {
      const vaultKey = generateVaultKey()
      const encrypted = await encryptVaultKey(vaultKey, '')
      const decrypted = await decryptVaultKey(
        encrypted.encryptedVaultKey,
        encrypted.salt,
        encrypted.vaultKeyNonce,
        ''
      )
      expect(arrayBufferToBase64(decrypted)).toBe(arrayBufferToBase64(vaultKey))
    })
  })

  // ============================================================================
  // String Encryption Tests (encryptString / decryptString)
  // ============================================================================

  describe('encryptString / decryptString', () => {
    it('should encrypt and decrypt strings', async () => {
      const salt = crypto.getRandomValues(new Uint8Array(32))
      const derivedKey = await deriveKeyFromPassword('test-password', salt)

      const originalString = 'Hello, World!'
      const encrypted = await encryptString(originalString, derivedKey)
      const decrypted = await decryptString(encrypted.encryptedData, encrypted.nonce, derivedKey)

      expect(decrypted).toBe(originalString)
    })

    it('should handle empty strings', async () => {
      const salt = crypto.getRandomValues(new Uint8Array(32))
      const derivedKey = await deriveKeyFromPassword('test', salt)

      const encrypted = await encryptString('', derivedKey)
      const decrypted = await decryptString(encrypted.encryptedData, encrypted.nonce, derivedKey)

      expect(decrypted).toBe('')
    })

    it('should handle Unicode strings', async () => {
      const salt = crypto.getRandomValues(new Uint8Array(32))
      const derivedKey = await deriveKeyFromPassword('test', salt)

      const unicodeStrings = ['Größe', '加密文字', 'שלום עולם', '🎉🔐🗝️']

      for (const str of unicodeStrings) {
        const encrypted = await encryptString(str, derivedKey)
        const decrypted = await decryptString(encrypted.encryptedData, encrypted.nonce, derivedKey)
        expect(decrypted).toBe(str)
      }
    })
  })

  // ============================================================================
  // Base64 Conversion Tests
  // ============================================================================

  describe('arrayBufferToBase64 / base64ToArrayBuffer', () => {
    it('should round-trip Uint8Array through base64', () => {
      const original = crypto.getRandomValues(new Uint8Array(32))
      const base64 = arrayBufferToBase64(original)
      const recovered = base64ToArrayBuffer(base64)

      expect(Array.from(recovered)).toEqual(Array.from(original))
    })

    it('should handle ArrayBuffer input', () => {
      const original = new Uint8Array([1, 2, 3, 4, 5])
      const base64 = arrayBufferToBase64(original.buffer)
      const recovered = base64ToArrayBuffer(base64)

      expect(Array.from(recovered)).toEqual([1, 2, 3, 4, 5])
    })

    it('should handle empty arrays', () => {
      const empty = new Uint8Array(0)
      const base64 = arrayBufferToBase64(empty)
      const recovered = base64ToArrayBuffer(base64)

      expect(recovered.length).toBe(0)
    })

    it('should produce valid base64 strings', () => {
      const data = crypto.getRandomValues(new Uint8Array(100))
      const base64 = arrayBufferToBase64(data)

      // Base64 should only contain valid characters
      expect(base64).toMatch(/^[A-Za-z0-9+/]*={0,2}$/)
    })
  })

  // ============================================================================
  // Performance / Stress Tests
  // ============================================================================

  describe('Performance', () => {
    it('should handle many sequential wrap/unwrap operations', async () => {
      const wrappingKey = generateVaultKey()

      for (let i = 0; i < 100; i++) {
        const key = generateVaultKey()
        const wrapped = await wrapKey(key, wrappingKey)
        const unwrapped = await unwrapKey(wrapped, wrappingKey)
        expect(arrayBufferToBase64(unwrapped)).toBe(arrayBufferToBase64(key))
      }
    })

    it('should handle concurrent wrap/unwrap operations', async () => {
      const wrappingKey = generateVaultKey()
      const keys = Array.from({ length: 50 }, () => generateVaultKey())

      const results = await Promise.all(
        keys.map(async (key) => {
          const wrapped = await wrapKey(key, wrappingKey)
          const unwrapped = await unwrapKey(wrapped, wrappingKey)
          return {
            original: arrayBufferToBase64(key),
            recovered: arrayBufferToBase64(unwrapped),
          }
        })
      )

      for (const result of results) {
        expect(result.recovered).toBe(result.original)
      }
    })
  })
})
