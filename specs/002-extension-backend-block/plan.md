# Implementation Plan: The backend block of the manifest, and `backend.call`

**Branch**: `feat/backend-block` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-extension-backend-block/spec.md`. The host side is
`haex-space/haex-vault` spec 110; its contracts are pinned at
`haex-space/haex-vault@83600f4b048cf2199d29baad5ce9cb630071d3e6`, paths
`specs/110-wasm-extension-backend/contracts/manifest-backend.md`, `.../bridge-backend.md`, `.../backend-world.wit`.

## Summary

Two small changes and one example, in this order:

1. **`haex-bundle`**: `crates/haex-bundle/src/backend.rs` with `check_backend`, the pattern of `openers.rs` and
   `tools.rs` (the graph names both as the existing manifest-block modules), called from `assert_valid_manifest` in
   `verify.rs` next to `check_openers`. The `files` argument that function already has is how the block learns that the
   component is a file of the bundle. The `haex` tool gets the check through the WebAssembly build without further code.
2. **Client**: `BackendAPI` in `src/api/backend.ts`, wired as `client.backend` like `NotificationsAPI`, over the command
   `extension_backend_call` in `src/commands/backend.ts`. The prompt-required retry is already in `HaexVaultSdk.request`
   (`withPermissionRetry`), so `backend.call` needs no retry code of its own; it adds the argument checks and the error
   type. The manifest type gets the block; `readManifest` already spreads every field the developer wrote, so the block
   reaches the signed manifest without a change there.
3. **Example**: `examples/backend-echo/`, a Rust crate for `wasm32-unknown-unknown`, turned into a component, with its extension project and README. Not
   `wasm32-wasip2`: that target's standard library imports `wasi:` interfaces the host's interface does not provide.

## Technical Context

**Language/Version**: Rust (the crate's edition, as it is) and TypeScript (the repository's `tsconfig`).

**Primary Dependencies**: none new in the crate or the client. The example crate uses `wit-bindgen`, pinned to an exact
version, in its own `Cargo.toml` (it is not part of the published packages).

**Storage**: none.

**Testing**: the crate's unit tests inline in `backend.rs` (as `openers.rs` does) and the shared vectors
(`test-vectors/bundles/`, generated independently of the crate by `scripts/generate-bundle-vectors.mjs`, listed in
`expected.json`, read by `crates/haex-bundle/tests/vectors.rs`). Client: `vitest`, with the harness the other API tests
use (`src/api/__tests__/iframeHost.ts`). Everything runs through the Nix devShell (`nix develop --command`).

**Target Platform**: the SDK runs in a browser frame and in Node (the `haex` tool).

**Constraints**: no new crate dependency in `haex-bundle`, none on a WebAssembly runtime (spec, assumptions); the block must
not change the verdict for any manifest without it (SC-002, the existing vectors).

## Constitution Check

The bindings are the spaex constitution of this repository (`.spaex/constitution.md`). The speckit constitution
`.specify/memory/constitution.md` is still the unfilled template, so it adds nothing.

| Principle                                    | Verdict | Note                                                                                                            |
| -------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| No secrets in git                            | Pass    | The vectors use the test keys the generator already uses; no key material is added.                             |
| No local absolute paths                      | Pass    | Every path in the documents is repository-relative; the host contracts are cited as repository, SHA and path.   |
| Cross-repo references pin immutable revisions | Pass   | The host contracts are cited by full commit SHA; the example's WIT copy names the same SHA.                     |
| Conventional commits                         | Pass    | `feat(bundle):`, `feat(client):`, `docs(spec):`; release-please reads them for the minor version.               |
| PR for main, no squash                       | Pass    | One pull request from `feat/backend-block`, rebase-merge.                                                       |
| Speckit workflow                             | Pass    | Spec, plan and tasks precede the code; the plan was checked against this table.                                 |
| Phasing discipline                           | Pass    | The host's planning documents define no phase sequence that places this later (haex-vault spec 110 plan).       |

## Structure

```text
crates/haex-bundle/src/backend.rs          # NEW: check_backend + inline tests
crates/haex-bundle/src/lib.rs              # + pub mod backend
crates/haex-bundle/src/verify.rs           # + the call next to check_openers
crates/haex-bundle/tests/vectors.rs        # the lower bound of the vector count
scripts/generate-bundle-vectors.mjs        # + the backend vectors
test-vectors/bundles/                      # + the vectors, expected.json, README.md (the rules)
src/commands/backend.ts                    # NEW: BACKEND_COMMANDS
src/commands/index.ts                      # + export
src/api/backend.ts                         # NEW: BackendAPI, BackendCallError
src/api/__tests__/backend.test.ts          # NEW
src/client.ts                              # + `public readonly backend: BackendAPI`
src/index.ts                               # + exports
src/types.ts                               # + BackendBlock, ExtensionManifest.backend
examples/backend-echo/                     # NEW: crate, manifest.json, wit/, README.md
README.md                                  # the block, the interface version form, the author rule
```

## Decisions and findings

- **D1 (decided by the operator, 2026-12-04): the parameter key of the call.** `HaexVaultSdk.request` in native-window mode adds
  `publicKey` and `name` (the extension's own name) to every command's params, "the standard parameter name used by all
  extension commands". The host contract names the backend command `name`, so in that mode the extension's own name would
  silently replace the command. In a frame (the host's only mode) nothing is added. Decision: the SDK sends the key
  `operation` (not `command`, which the client already uses for the bridge method); the host's bridge contract, tasks and data model follow (haex-vault pull request #1267), and the component still
  receives it as the `name` field of the invocation JSON, so the interface file is unchanged.
- **D2: the error type.** `BackendCallError extends Error`, carrying `class` (from `details.class`), the numeric `code` of the
  host, the `message` and the `details`. It does not extend `HaexVaultSdkError`, whose `code` is a string enum for the client's own
  errors; the host's answer arrives as a plain `{code, message, details}` object. Errors that carry no class (a transport
  timeout, a disabled extension) stay exactly as `HaexVaultSdkError` or the host's object give them.
- **D3: vectors.** The `backend` vectors come from the independent generator script, not from the crate, so the crate and
  the generator cannot agree on a mistake. Every rule of `contracts/manifest-backend.md` has one vector.
- **D4: the example's interface file.** `examples/backend-echo/wit/world.wit` is the host's
  `backend-world.wit` at the pinned commit, unchanged, under a three-line header that names the commit.
- **D5: what the example is built for.** `wasm32-unknown-unknown`, then turned into a component. A `wasm32-wasip2` build imports twelve
  `wasi:` interfaces from the standard library's runtime support, which the host's interface does not provide, so the host would
  refuse it. Measured with the example: the `unknown-unknown` component imports only `haex:backend/host@0.1.0` and ran against
  a linker that provides that one import (wasmtime). The Nix devShell does not provide `lld` for this target; build with
  the host rustup toolchain's `rust-lld` outside the devShell after installing `wasm32-unknown-unknown` with rustup.

## Complexity Tracking

None: no constitution violation, no new dependency, no abstraction beyond what `openers.rs` and `NotificationsAPI` already show.
