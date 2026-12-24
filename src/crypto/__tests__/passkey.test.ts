import { describe, it, expect } from 'vitest'
import {
  generatePasskeyPairAsync,
  exportPublicKeyAsync,
  exportPrivateKeyAsync,
  exportPublicKeyCoseAsync,
  importPrivateKeyAsync,
  importPublicKeyAsync,
  signWithPasskeyAsync,
  verifyWithPasskeyAsync,
  exportKeyPairAsync,
  arrayBufferToBase64,
  base64ToArrayBuffer,
} from '../passkey'

describe('passkey crypto utilities', () => {
  // ============================================================================
  // Key Generation Tests
  // ============================================================================

  describe('generatePasskeyPairAsync', () => {
    it('should generate a valid ECDSA P-256 key pair', async () => {
      const keyPair = await generatePasskeyPairAsync()

      expect(keyPair.publicKey).toBeDefined()
      expect(keyPair.privateKey).toBeDefined()
      expect(keyPair.publicKey).toBeInstanceOf(CryptoKey)
      expect(keyPair.privateKey).toBeInstanceOf(CryptoKey)
    })

    it('should generate extractable keys', async () => {
      const keyPair = await generatePasskeyPairAsync()

      expect(keyPair.publicKey.extractable).toBe(true)
      expect(keyPair.privateKey.extractable).toBe(true)
    })

    it('should generate keys with correct algorithm', async () => {
      const keyPair = await generatePasskeyPairAsync()

      expect(keyPair.publicKey.algorithm.name).toBe('ECDSA')
      expect((keyPair.publicKey.algorithm as EcKeyAlgorithm).namedCurve).toBe('P-256')
      expect(keyPair.privateKey.algorithm.name).toBe('ECDSA')
      expect((keyPair.privateKey.algorithm as EcKeyAlgorithm).namedCurve).toBe('P-256')
    })

    it('should generate keys with correct usages', async () => {
      const keyPair = await generatePasskeyPairAsync()

      expect(keyPair.publicKey.usages).toContain('verify')
      expect(keyPair.privateKey.usages).toContain('sign')
    })

    it('should generate unique key pairs each time', async () => {
      const keyPair1 = await generatePasskeyPairAsync()
      const keyPair2 = await generatePasskeyPairAsync()

      const pub1 = await exportPublicKeyAsync(keyPair1.publicKey)
      const pub2 = await exportPublicKeyAsync(keyPair2.publicKey)

      expect(pub1).not.toBe(pub2)
    })
  })

  // ============================================================================
  // Key Export Tests
  // ============================================================================

  describe('exportPublicKeyAsync', () => {
    it('should export public key as base64 SPKI', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportPublicKeyAsync(keyPair.publicKey)

      expect(typeof exported).toBe('string')
      expect(exported.length).toBeGreaterThan(0)
      // Base64 should only contain valid characters
      expect(exported).toMatch(/^[A-Za-z0-9+/]*={0,2}$/)
    })

    it('should produce consistent output for same key', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported1 = await exportPublicKeyAsync(keyPair.publicKey)
      const exported2 = await exportPublicKeyAsync(keyPair.publicKey)

      expect(exported1).toBe(exported2)
    })
  })

  describe('exportPrivateKeyAsync', () => {
    it('should export private key as base64 PKCS8', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportPrivateKeyAsync(keyPair.privateKey)

      expect(typeof exported).toBe('string')
      expect(exported.length).toBeGreaterThan(0)
      expect(exported).toMatch(/^[A-Za-z0-9+/]*={0,2}$/)
    })

    it('should produce consistent output for same key', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported1 = await exportPrivateKeyAsync(keyPair.privateKey)
      const exported2 = await exportPrivateKeyAsync(keyPair.privateKey)

      expect(exported1).toBe(exported2)
    })
  })

  describe('exportPublicKeyCoseAsync', () => {
    it('should export public key in COSE format', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const coseKey = await exportPublicKeyCoseAsync(keyPair.publicKey)

      expect(typeof coseKey).toBe('string')
      expect(coseKey.length).toBeGreaterThan(0)
      expect(coseKey).toMatch(/^[A-Za-z0-9+/]*={0,2}$/)
    })

    it('should produce valid COSE key structure', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const coseKey = await exportPublicKeyCoseAsync(keyPair.publicKey)
      const coseBytes = base64ToArrayBuffer(coseKey)

      // COSE_Key for P-256 should start with 0xa5 (map with 5 items)
      expect(coseBytes[0]).toBe(0xa5)

      // Should contain kty: EC2 (1: 2)
      expect(coseBytes[1]).toBe(0x01) // key 1
      expect(coseBytes[2]).toBe(0x02) // value 2

      // Should contain alg: ES256 (3: -7)
      expect(coseBytes[3]).toBe(0x03) // key 3
      expect(coseBytes[4]).toBe(0x26) // value -7 in CBOR
    })

    it('should produce consistent output for same key', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const cose1 = await exportPublicKeyCoseAsync(keyPair.publicKey)
      const cose2 = await exportPublicKeyCoseAsync(keyPair.publicKey)

      expect(cose1).toBe(cose2)
    })
  })

  describe('exportKeyPairAsync', () => {
    it('should export all key formats at once', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportKeyPairAsync(keyPair)

      expect(exported.publicKeyBase64).toBeDefined()
      expect(exported.privateKeyBase64).toBeDefined()
      expect(exported.publicKeyCoseBase64).toBeDefined()

      expect(typeof exported.publicKeyBase64).toBe('string')
      expect(typeof exported.privateKeyBase64).toBe('string')
      expect(typeof exported.publicKeyCoseBase64).toBe('string')
    })

    it('should match individual export functions', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportKeyPairAsync(keyPair)

      const publicKey = await exportPublicKeyAsync(keyPair.publicKey)
      const privateKey = await exportPrivateKeyAsync(keyPair.privateKey)
      const coseKey = await exportPublicKeyCoseAsync(keyPair.publicKey)

      expect(exported.publicKeyBase64).toBe(publicKey)
      expect(exported.privateKeyBase64).toBe(privateKey)
      expect(exported.publicKeyCoseBase64).toBe(coseKey)
    })
  })

  // ============================================================================
  // Key Import Tests
  // ============================================================================

  describe('importPrivateKeyAsync', () => {
    it('should import an exported private key', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportPrivateKeyAsync(keyPair.privateKey)

      const imported = await importPrivateKeyAsync(exported)

      expect(imported).toBeInstanceOf(CryptoKey)
      expect(imported.algorithm.name).toBe('ECDSA')
      expect(imported.usages).toContain('sign')
    })

    it('should produce functionally equivalent key', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportPrivateKeyAsync(keyPair.privateKey)
      const imported = await importPrivateKeyAsync(exported)

      // Both should be able to sign the same data
      const testData = new TextEncoder().encode('test data')
      const sig1 = await signWithPasskeyAsync(keyPair.privateKey, testData)
      const sig2 = await signWithPasskeyAsync(imported, testData)

      // Both signatures should be valid (verifiable with public key)
      const verified1 = await verifyWithPasskeyAsync(keyPair.publicKey, sig1, testData)
      const verified2 = await verifyWithPasskeyAsync(keyPair.publicKey, sig2, testData)

      expect(verified1).toBe(true)
      expect(verified2).toBe(true)
    })

    it('should fail with invalid base64', async () => {
      await expect(importPrivateKeyAsync('not-valid-base64!@#')).rejects.toThrow()
    })

    it('should fail with invalid key data', async () => {
      const invalidData = arrayBufferToBase64(crypto.getRandomValues(new Uint8Array(32)))
      await expect(importPrivateKeyAsync(invalidData)).rejects.toThrow()
    })
  })

  describe('importPublicKeyAsync', () => {
    it('should import an exported public key', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportPublicKeyAsync(keyPair.publicKey)

      const imported = await importPublicKeyAsync(exported)

      expect(imported).toBeInstanceOf(CryptoKey)
      expect(imported.algorithm.name).toBe('ECDSA')
      expect(imported.usages).toContain('verify')
    })

    it('should produce functionally equivalent key', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exportedPub = await exportPublicKeyAsync(keyPair.publicKey)
      const importedPub = await importPublicKeyAsync(exportedPub)

      // Sign with original private key
      const testData = new TextEncoder().encode('test data')
      const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)

      // Both original and imported public key should verify
      const verified1 = await verifyWithPasskeyAsync(keyPair.publicKey, signature, testData)
      const verified2 = await verifyWithPasskeyAsync(importedPub, signature, testData)

      expect(verified1).toBe(true)
      expect(verified2).toBe(true)
    })

    it('should fail with invalid base64', async () => {
      await expect(importPublicKeyAsync('not-valid-base64!@#')).rejects.toThrow()
    })

    it('should fail with invalid key data', async () => {
      const invalidData = arrayBufferToBase64(crypto.getRandomValues(new Uint8Array(32)))
      await expect(importPublicKeyAsync(invalidData)).rejects.toThrow()
    })
  })

  // ============================================================================
  // Round-Trip Tests (Export -> Import)
  // ============================================================================

  describe('Key Export/Import Round-Trip', () => {
    it('should round-trip private key through base64', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportPrivateKeyAsync(keyPair.privateKey)
      const imported = await importPrivateKeyAsync(exported)
      const reExported = await exportPrivateKeyAsync(imported)

      expect(reExported).toBe(exported)
    })

    it('should round-trip public key through base64', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportPublicKeyAsync(keyPair.publicKey)
      const imported = await importPublicKeyAsync(exported)
      const reExported = await exportPublicKeyAsync(imported)

      expect(reExported).toBe(exported)
    })

    it('should maintain signing capability after round-trip', async () => {
      const keyPair = await generatePasskeyPairAsync()

      // Export and import both keys
      const exportedPrivate = await exportPrivateKeyAsync(keyPair.privateKey)
      const exportedPublic = await exportPublicKeyAsync(keyPair.publicKey)
      const importedPrivate = await importPrivateKeyAsync(exportedPrivate)
      const importedPublic = await importPublicKeyAsync(exportedPublic)

      // Sign with imported private key
      const testData = new TextEncoder().encode('round-trip test')
      const signature = await signWithPasskeyAsync(importedPrivate, testData)

      // Verify with imported public key
      const verified = await verifyWithPasskeyAsync(importedPublic, signature, testData)
      expect(verified).toBe(true)
    })
  })
})
