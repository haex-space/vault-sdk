import { describe, it, expect } from 'vitest'
import {
  encryptWithPublicKeyAsync,
  decryptWithPrivateKeyAsync,
  type SealedData,
} from '../sealing'
import { KEY_AGREEMENT_ALGO } from '../userKeypair'
import { arrayBufferToBase64, generateVaultKey } from '../vaultKey'

async function generateTestAgreementKeypair() {
  const kp = await crypto.subtle.generateKey(KEY_AGREEMENT_ALGO, true, ['deriveBits']) as CryptoKeyPair
  const pub = arrayBufferToBase64(await crypto.subtle.exportKey('spki', kp.publicKey))
  const priv = arrayBufferToBase64(await crypto.subtle.exportKey('pkcs8', kp.privateKey))
  return { publicKey: pub, privateKey: priv }
}

describe('public-key encryption', () => {
  // ============================================================================
  // Encrypt / Decrypt Roundtrip Tests
  // ============================================================================

  describe('encrypt / decrypt roundtrip', () => {
    it('should encrypt for recipient and recipient can decrypt', async () => {
      const recipient = await generateTestAgreementKeypair()
      const key = generateVaultKey()

      const sealed = await encryptWithPublicKeyAsync(key, recipient.publicKey)
      const decrypted = await decryptWithPrivateKeyAsync(sealed, recipient.privateKey)

      expect(decrypted).toEqual(key)
    })

    it('should return valid Base64 strings in encrypted output', async () => {
      const recipient = await generateTestAgreementKeypair()
      const key = generateVaultKey()

      const sealed = await encryptWithPublicKeyAsync(key, recipient.publicKey)

      const base64Regex = /^[A-Za-z0-9+/]*={0,2}$/
      expect(sealed.encryptedData).toMatch(base64Regex)
      expect(sealed.nonce).toMatch(base64Regex)
      expect(sealed.ephemeralPublicKey).toMatch(base64Regex)
    })

    it('should produce different ciphertext each time (ephemeral key + nonce)', async () => {
      const recipient = await generateTestAgreementKeypair()
      const key = generateVaultKey()

      const sealed1 = await encryptWithPublicKeyAsync(key, recipient.publicKey)
      const sealed2 = await encryptWithPublicKeyAsync(key, recipient.publicKey)

      expect(sealed1.encryptedData).not.toBe(sealed2.encryptedData)
      expect(sealed1.ephemeralPublicKey).not.toBe(sealed2.ephemeralPublicKey)
    })
  })

  // ============================================================================
  // Multi-Recipient Tests
  // ============================================================================

  describe('multi-recipient encryption', () => {
    it('should encrypt same key for different recipients, each can decrypt', async () => {
      const alice = await generateTestAgreementKeypair()
      const bob = await generateTestAgreementKeypair()
      const key = generateVaultKey()

      const sealedForAlice = await encryptWithPublicKeyAsync(key, alice.publicKey)
      const sealedForBob = await encryptWithPublicKeyAsync(key, bob.publicKey)

      const decryptedByAlice = await decryptWithPrivateKeyAsync(sealedForAlice, alice.privateKey)
      const decryptedByBob = await decryptWithPrivateKeyAsync(sealedForBob, bob.privateKey)

      expect(decryptedByAlice).toEqual(key)
      expect(decryptedByBob).toEqual(key)
    })
  })

  // ============================================================================
  // Failure / Security Tests
  // ============================================================================

  describe('wrong private key', () => {
    it('should fail to decrypt with a different private key', async () => {
      const recipient = await generateTestAgreementKeypair()
      const attacker = await generateTestAgreementKeypair()
      const key = generateVaultKey()

      const sealed = await encryptWithPublicKeyAsync(key, recipient.publicKey)

      await expect(
        decryptWithPrivateKeyAsync(sealed, attacker.privateKey)
      ).rejects.toThrow()
    })
  })

  describe('tampered ciphertext', () => {
    it('should fail to decrypt when ciphertext is modified', async () => {
      const recipient = await generateTestAgreementKeypair()
      const key = generateVaultKey()

      const sealed = await encryptWithPublicKeyAsync(key, recipient.publicKey)

      const tampered: SealedData = {
        ...sealed,
        encryptedData: arrayBufferToBase64(crypto.getRandomValues(new Uint8Array(48))),
      }

      await expect(
        decryptWithPrivateKeyAsync(tampered, recipient.privateKey)
      ).rejects.toThrow()
    })
  })

  describe('tampered nonce', () => {
    it('should fail to decrypt when nonce is modified', async () => {
      const recipient = await generateTestAgreementKeypair()
      const key = generateVaultKey()

      const sealed = await encryptWithPublicKeyAsync(key, recipient.publicKey)

      const tampered: SealedData = {
        ...sealed,
        nonce: arrayBufferToBase64(crypto.getRandomValues(new Uint8Array(12))),
      }

      await expect(
        decryptWithPrivateKeyAsync(tampered, recipient.privateKey)
      ).rejects.toThrow()
    })
  })

  describe('key isolation', () => {
    it('should not allow user B to decrypt a key encrypted for user A', async () => {
      const userA = await generateTestAgreementKeypair()
      const userB = await generateTestAgreementKeypair()
      const key = generateVaultKey()

      const sealedForA = await encryptWithPublicKeyAsync(key, userA.publicKey)

      await expect(
        decryptWithPrivateKeyAsync(sealedForA, userB.privateKey)
      ).rejects.toThrow()
    })
  })
})
