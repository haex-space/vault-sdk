import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { readManifest } from '../manifest'
import type { BackendBlock, ManifestTool } from '../types'

const countUnread: ManifestTool = {
  name: 'count_unread',
  title: { de: 'Ungelesene zählen', en: 'Count unread' },
  description: 'Counts unread items.',
  inputSchema: { type: 'object', properties: {} },
  effect: 'read',
  examples: { de: ['Wie viele ungelesene habe ich?'], en: ['How many unread do I have?'] },
}

const backend: BackendBlock = {
  component: 'backend/backend.wasm',
  world: 'haex:backend@0.1.0',
  resources: { wallClockMs: 5000, memoryMiB: 128, fuel: 2_000_000_000 },
}

let root: string | null = null

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true })
  root = null
  vi.restoreAllMocks()
})

function extension(manifest: Record<string, unknown>): string {
  root = mkdtempSync(join(tmpdir(), 'vault-sdk-manifest-'))
  mkdirSync(join(root, 'haextension'))
  writeFileSync(join(root, 'haextension', 'manifest.json'), JSON.stringify(manifest))
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'mail', version: '1.2.0' }))
  return root
}

describe('readManifest', () => {
  it('keeps the tools an extension offers to the agent', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const manifest = readManifest({ rootDir: extension({ publicKey: 'ab', tools: [countUnread] }) })
    expect(manifest?.tools).toEqual([countUnread])
  })

  it('has no tools when the manifest declares none', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const manifest = readManifest({ rootDir: extension({ publicKey: 'ab' }) })
    expect(manifest?.tools ?? null).toBeNull()
  })

  it('keeps the backend block of an extension that ships a backend', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const manifest = readManifest({ rootDir: extension({ publicKey: 'ab', backend }) })
    expect(manifest?.backend).toEqual(backend)
  })

  it('has no backend when the manifest declares none', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const manifest = readManifest({ rootDir: extension({ publicKey: 'ab' }) })
    expect(manifest?.backend ?? null).toBeNull()
  })

  it('refuses a key the backend block does not know, by its type', () => {
    // @ts-expect-error `extra` is not a key of the block
    const bad: BackendBlock = { component: 'backend/backend.wasm', world: 'haex:backend@0.1.0', extra: 1 }
    expect(bad.component).toBe('backend/backend.wasm')
  })
})
