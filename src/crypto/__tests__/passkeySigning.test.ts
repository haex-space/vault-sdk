import { describe, it, expect } from 'vitest'
import {
  generatePasskeyPairAsync,
  importPrivateKeyAsync,
  importPublicKeyAsync,
  signWithPasskeyAsync,
  verifyWithPasskeyAsync,
  generateCredentialId,
  exportKeyPairAsync,
  COSE_ALGORITHM,
  arrayBufferToBase64,
} from '../passkey'

describe('passkey signatures and credentials', () => {
  // ============================================================================
  // Signing and Verification Tests
  // ============================================================================

  describe('signWithPasskeyAsync', () => {
    it('should sign data and return DER-encoded signature', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const testData = new TextEncoder().encode('Hello, World!')

      const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)

      expect(signature).toBeInstanceOf(ArrayBuffer)
      expect(signature.byteLength).toBeGreaterThan(0)

      // DER signature should start with SEQUENCE tag (0x30)
      const sigBytes = new Uint8Array(signature)
      expect(sigBytes[0]).toBe(0x30)
    })

    it('should produce different signatures for different data', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const data1 = new TextEncoder().encode('data 1')
      const data2 = new TextEncoder().encode('data 2')

      const sig1 = await signWithPasskeyAsync(keyPair.privateKey, data1)
      const sig2 = await signWithPasskeyAsync(keyPair.privateKey, data2)

      expect(arrayBufferToBase64(sig1)).not.toBe(arrayBufferToBase64(sig2))
    })

    it('should produce different signatures for same data (ECDSA randomness)', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const testData = new TextEncoder().encode('same data')

      // ECDSA uses random k value, so signatures should differ
      const sig1 = await signWithPasskeyAsync(keyPair.privateKey, testData)
      const sig2 = await signWithPasskeyAsync(keyPair.privateKey, testData)

      // Both should be valid
      expect(await verifyWithPasskeyAsync(keyPair.publicKey, sig1, testData)).toBe(true)
      expect(await verifyWithPasskeyAsync(keyPair.publicKey, sig2, testData)).toBe(true)

      // But different (with very high probability)
      expect(arrayBufferToBase64(sig1)).not.toBe(arrayBufferToBase64(sig2))
    })

    it('should handle Uint8Array input', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const testData = new Uint8Array([1, 2, 3, 4, 5])

      const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, testData)

      expect(verified).toBe(true)
    })

    it('should handle ArrayBuffer input', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const testData = new Uint8Array([1, 2, 3, 4, 5]).buffer

      const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, testData)

      expect(verified).toBe(true)
    })

    it('should handle empty data', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const emptyData = new Uint8Array(0)

      const signature = await signWithPasskeyAsync(keyPair.privateKey, emptyData)
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, emptyData)

      expect(verified).toBe(true)
    })

    it('should handle large data', async () => {
      const keyPair = await generatePasskeyPairAsync()
      // Use 64KB which is below the crypto.getRandomValues limit of 65536 bytes
      const largeData = crypto.getRandomValues(new Uint8Array(65000))

      const signature = await signWithPasskeyAsync(keyPair.privateKey, largeData)
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, largeData)

      expect(verified).toBe(true)
    })
  })

  describe('verifyWithPasskeyAsync', () => {
    it('should verify valid signature', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const testData = new TextEncoder().encode('test message')
      const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)

      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, testData)

      expect(verified).toBe(true)
    })

    it('should reject signature from different key', async () => {
      const keyPair1 = await generatePasskeyPairAsync()
      const keyPair2 = await generatePasskeyPairAsync()
      const testData = new TextEncoder().encode('test message')

      const signature = await signWithPasskeyAsync(keyPair1.privateKey, testData)

      // Verify with different public key should fail
      const verified = await verifyWithPasskeyAsync(keyPair2.publicKey, signature, testData)
      expect(verified).toBe(false)
    })

    it('should reject signature for different data', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const data1 = new TextEncoder().encode('original data')
      const data2 = new TextEncoder().encode('different data')

      const signature = await signWithPasskeyAsync(keyPair.privateKey, data1)

      // Verify with different data should fail
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, data2)
      expect(verified).toBe(false)
    })

    it('should reject corrupted signature', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const testData = new TextEncoder().encode('test message')
      const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)

      // Corrupt the signature
      const sigBytes = new Uint8Array(signature)
      const lastIndex = sigBytes.length - 1
      sigBytes[lastIndex] = (sigBytes[lastIndex] ?? 0) ^ 0xff

      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, sigBytes, testData)
      expect(verified).toBe(false)
    })

    it('should handle Uint8Array signature input', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const testData = new TextEncoder().encode('test')
      const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)

      const sigArray = new Uint8Array(signature)
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, sigArray, testData)

      expect(verified).toBe(true)
    })
  })

  // ============================================================================
  // Credential ID Generation Tests
  // ============================================================================

  describe('generateCredentialId', () => {
    it('should generate a 16-byte credential ID', () => {
      const credId = generateCredentialId()

      expect(credId).toBeInstanceOf(Uint8Array)
      expect(credId.length).toBe(16)
    })

    it('should generate unique IDs each time', () => {
      const ids = Array.from({ length: 100 }, () => generateCredentialId())

      // Check all IDs are unique
      const idStrings = ids.map((id) => arrayBufferToBase64(id))
      const uniqueIds = new Set(idStrings)
      expect(uniqueIds.size).toBe(100)
    })

    it('should not generate all-zero IDs', () => {
      const zeroId = new Uint8Array(16)

      for (let i = 0; i < 100; i++) {
        const credId = generateCredentialId()
        expect(arrayBufferToBase64(credId)).not.toBe(arrayBufferToBase64(zeroId))
      }
    })
  })

  // ============================================================================
  // COSE Algorithm Constants Tests
  // ============================================================================

  describe('COSE_ALGORITHM', () => {
    it('should have correct ES256 value', () => {
      expect(COSE_ALGORITHM.ES256).toBe(-7)
    })

    it('should have correct ES384 value', () => {
      expect(COSE_ALGORITHM.ES384).toBe(-35)
    })

    it('should have correct ES512 value', () => {
      expect(COSE_ALGORITHM.ES512).toBe(-36)
    })

    it('should have correct EdDSA value', () => {
      expect(COSE_ALGORITHM.EdDSA).toBe(-8)
    })

    it('should have correct RS256 value', () => {
      expect(COSE_ALGORITHM.RS256).toBe(-257)
    })
  })

  // ============================================================================
  // WebAuthn Simulation Tests
  // ============================================================================

  describe('WebAuthn Simulation', () => {
    it('should simulate full WebAuthn registration flow', async () => {
      // 1. Generate key pair (during navigator.credentials.create)
      const keyPair = await generatePasskeyPairAsync()

      // 2. Generate credential ID
      const credentialId = generateCredentialId()

      // 3. Export keys for storage
      const exported = await exportKeyPairAsync(keyPair)

      // Verify all required data is available
      expect(credentialId.length).toBe(16)
      expect(exported.publicKeyBase64).toBeDefined()
      expect(exported.privateKeyBase64).toBeDefined()
      expect(exported.publicKeyCoseBase64).toBeDefined()
    })

    it('should simulate full WebAuthn authentication flow', async () => {
      // Setup: Create and store a passkey
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportKeyPairAsync(keyPair)

      // 1. Server sends challenge
      const challenge = crypto.getRandomValues(new Uint8Array(32))

      // 2. Import stored private key
      const privateKey = await importPrivateKeyAsync(exported.privateKeyBase64)

      // 3. Build authenticator data (simplified - just rpIdHash + flags + counter)
      const rpIdHash = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode('example.com')
      )
      const flags = new Uint8Array([0x05]) // user present + user verified
      const counter = new Uint8Array([0, 0, 0, 1]) // sign count = 1
      const authenticatorData = new Uint8Array([
        ...new Uint8Array(rpIdHash),
        ...flags,
        ...counter,
      ])

      // 4. Build client data JSON
      const clientDataJSON = JSON.stringify({
        type: 'webauthn.get',
        challenge: arrayBufferToBase64(challenge),
        origin: 'https://example.com',
      })
      const clientDataHash = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(clientDataJSON)
      )

      // 5. Sign authenticatorData + clientDataHash
      const signedData = new Uint8Array([
        ...authenticatorData,
        ...new Uint8Array(clientDataHash),
      ])
      const signature = await signWithPasskeyAsync(privateKey, signedData)

      // 6. Server verification: Import public key and verify
      const publicKey = await importPublicKeyAsync(exported.publicKeyBase64)
      const verified = await verifyWithPasskeyAsync(publicKey, signature, signedData)

      expect(verified).toBe(true)
    })

    it('should handle multiple authentications with incrementing sign count', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const exported = await exportKeyPairAsync(keyPair)
      const privateKey = await importPrivateKeyAsync(exported.privateKeyBase64)
      const publicKey = await importPublicKeyAsync(exported.publicKeyBase64)

      for (let signCount = 1; signCount <= 5; signCount++) {
        // Create authenticator data with incrementing sign count
        const rpIdHash = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode('example.com')
        )
        const counter = new Uint8Array(4)
        new DataView(counter.buffer).setUint32(0, signCount, false)

        const authenticatorData = new Uint8Array([
          ...new Uint8Array(rpIdHash),
          0x05, // flags
          ...counter,
        ])

        const challenge = crypto.getRandomValues(new Uint8Array(32))
        const clientDataHash = await crypto.subtle.digest('SHA-256', challenge)

        const signedData = new Uint8Array([
          ...authenticatorData,
          ...new Uint8Array(clientDataHash),
        ])

        const signature = await signWithPasskeyAsync(privateKey, signedData)
        const verified = await verifyWithPasskeyAsync(publicKey, signature, signedData)

        expect(verified).toBe(true)
      }
    })
  })

  // ============================================================================
  // Performance Tests
  // ============================================================================

  describe('Performance', () => {
    it('should handle many sequential key generations', async () => {
      const startTime = Date.now()

      for (let i = 0; i < 20; i++) {
        const keyPair = await generatePasskeyPairAsync()
        expect(keyPair.publicKey).toBeDefined()
      }

      const elapsed = Date.now() - startTime
      // Should complete in reasonable time (less than 10 seconds)
      expect(elapsed).toBeLessThan(10000)
    })

    it('should handle many sequential sign/verify operations', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const testData = new TextEncoder().encode('performance test')

      const startTime = Date.now()

      for (let i = 0; i < 100; i++) {
        const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)
        const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, testData)
        expect(verified).toBe(true)
      }

      const elapsed = Date.now() - startTime
      // Should complete in reasonable time
      expect(elapsed).toBeLessThan(10000)
    })

    it('should handle concurrent operations', async () => {
      const keyPairs = await Promise.all(
        Array.from({ length: 10 }, () => generatePasskeyPairAsync())
      )

      const testData = new TextEncoder().encode('concurrent test')

      const results = await Promise.all(
        keyPairs.map(async (keyPair) => {
          const signature = await signWithPasskeyAsync(keyPair.privateKey, testData)
          return verifyWithPasskeyAsync(keyPair.publicKey, signature, testData)
        })
      )

      expect(results.every((r) => r === true)).toBe(true)
    })
  })

  // ============================================================================
  // Edge Cases
  // ============================================================================

  describe('Edge Cases', () => {
    it('should handle binary data with all byte values', async () => {
      const keyPair = await generatePasskeyPairAsync()

      // Create data with all possible byte values (0-255)
      const allBytes = new Uint8Array(256)
      for (let i = 0; i < 256; i++) {
        allBytes[i] = i
      }

      const signature = await signWithPasskeyAsync(keyPair.privateKey, allBytes)
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, allBytes)

      expect(verified).toBe(true)
    })

    it('should handle data with null bytes', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const dataWithNulls = new Uint8Array([0, 1, 0, 2, 0, 3, 0, 0, 0])

      const signature = await signWithPasskeyAsync(keyPair.privateKey, dataWithNulls)
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, dataWithNulls)

      expect(verified).toBe(true)
    })

    it('should handle single-byte data', async () => {
      const keyPair = await generatePasskeyPairAsync()
      const singleByte = new Uint8Array([42])

      const signature = await signWithPasskeyAsync(keyPair.privateKey, singleByte)
      const verified = await verifyWithPasskeyAsync(keyPair.publicKey, signature, singleByte)

      expect(verified).toBe(true)
    })
  })
})
