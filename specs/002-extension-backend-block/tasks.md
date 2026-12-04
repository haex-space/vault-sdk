# Tasks: The backend block of the manifest, and `backend.call`

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Tests**: required, written first and seen to fail. Rust tests inline in `backend.rs` as in `openers.rs`; the shared vectors
come from `scripts/generate-bundle-vectors.mjs`; client tests are `vitest`.

**Format**: `- [ ] T### [P?] [US?] description with file path`. Commands run through the Nix devShell
(`nix develop --command <command>`). Commits are Conventional Commits, English, short, with no tool or model attribution
lines; the same holds for the pull request description. One pull request from `feat/backend-block`, rebase-merge, no squash.
Before a task authors a new named function, struct or module, consult the graph (`graphify query "<intent>"`).

**Stories** (spec.md): US1 the tool and the host refuse a bad `backend` block · US2 a frame calls its backend with one
function · US3 an author can start from a working example.

---

- [x] T001 Spec and plan in `specs/002-extension-backend-block/`.

## US1: the format checks the block

- [x] T002 [P] [US1] Write the inline tests of `crates/haex-bundle/src/backend.rs` first (a `#[cfg(test)]` module as in
      `openers.rs`): a valid block passes; not an object; an unknown key in the block and in `resources`; `component` missing,
      not a string, breaking the path rule (use `path_rule_violation` of `format.rs`), not ending `.wasm`, not a file of the
      given `files`; `world` missing or off the pattern `^haex:[a-z][a-z0-9-]*@\d+\.\d+\.\d+$` (write the check by hand, no
      regex dependency); a resource that is 0, negative, a string, a boolean, null, an array or an object (the format's JSON has no fractions: `jcs.rs`); an empty `resources`. See them
      fail.
- [x] T003 [US1] Create `crates/haex-bundle/src/backend.rs` with
      `pub fn check_backend(backend: &JsonValue, files: &[SignedFile]) -> Result<(), String>` (the error names the first broken
      rule, like `check_openers`), add `pub mod backend;` to `lib.rs`, and call it in `assert_valid_manifest` of `verify.rs`
      right after `check_openers`, for a field that is present and not `null`. Make T002 pass.
- [x] T004 [P] [US1] Add the vectors to `scripts/generate-bundle-vectors.mjs`: one valid bundle with a block; and one per rule
      of scenarios 1.2 to 1.5 (not an object, unknown key in the block, unknown key in `resources`, component not in the
      bundle, component with a bad path, component not ending `.wasm`, `world` off the pattern, a resource of 0 or a string); plus a
      bundle with `"backend": null`. Add their entries to `test-vectors/bundles/expected.json` (`valid: false`, kind
      `manifest_invalid`, the path where the format gives one), describe each rule in `test-vectors/bundles/README.md`, raise
      the lower bound in `crates/haex-bundle/tests/vectors.rs` (`expected.len() >= 56`) to the new count, and run
      `node scripts/generate-bundle-vectors.mjs`.
- [x] T005 [US1] Run `cargo test` in `crates/haex-bundle` and the repository's WebAssembly build and its tests (see
      `scripts/build-wasm.mjs`, `src/bundle/__tests__`): the old vectors still verify exactly as before (SC-002) and the new
      ones give their outcome through both the crate and the WebAssembly build (SC-001).
- [x] T006 [P] [US1] In `src/types.ts` add `BackendBlock` (`component: string`, `world: string`, `resources?: {wallClockMs?,
      memoryMiB?, fuel?: number}`) and `backend?: BackendBlock | null` on `ExtensionManifest`, with doc comments that say what
      the host checks and the format does not. Test in `src/__tests__/manifestBackend.test.ts`: `readManifest` keeps the block
      from a temporary `manifest.json` (it spreads `parsed`); a type-level case (`@ts-expect-error`) that an unknown key is
      refused by the type.

## US2: the client

- [x] T007 [P] [US2] Create `src/commands/backend.ts` with `BACKEND_COMMANDS = { call: "extension_backend_call" } as const`
      and the same header comment as `src/commands/notifications.ts` (permission: none of its own, naming convention), and
      export it from `src/commands/index.ts`.
- [x] T008 [P] [US2] Write `src/api/__tests__/backend.test.ts` first, with the harness of the other API tests
      (`iframeHost.ts`): `call(operation, payload)` sends `extension_backend_call` with the params of decision D1 and returns the
      result; a host answer `1004` then `extension:permission-resolved` repeats the call and returns the second answer (SC-004;
      one repeat is enough, the limit is `permissionRetry`'s own); each class of the host contract (`no_backend`, `timeout`,
      `out_of_cpu`, `out_of_memory`, `result_too_large`, `busy`, `invalid_payload`, `invalid_result`, `backend_failure`,
      `cancelled`, `permission_denied`) rejects with a `BackendCallError` that has that `class`, the host's `code` and the
      message (SC-003); an answer without `details.class` is passed on as the client gives it, not as a `BackendCallError`; a payload of 4 MiB or more
      once serialized rejects with class `invalid_payload` and sends nothing; an `operation` that is missing, empty, not a string or
      over 128 characters rejects the same way. See them fail.
- [x] T009 [US2] Create `src/api/backend.ts` with `BackendCallError` and `BackendAPI` (`constructor(client: HaexVaultSdk)`,
      `call<T = unknown>(operation: string, payload?: unknown): Promise<T>`), modelled on `NotificationsAPI`: validate first, then
      `client.request(BACKEND_COMMANDS.call, { operation, payload })` (D1), and rethrow a `HaexVaultSdkError` whose `details.class`
      is a string as a `BackendCallError`. Read how `sendPostMessage` in `src/client/transport.ts` builds the rejection from the
      host's `{code, message, details}` and use exactly what it gives. Make T008 pass.
- [x] T010 [US2] Wire it: in `src/client.ts` add `public readonly backend: BackendAPI;` next to `notifications` and
      `this.backend = new BackendAPI(this)` next to its constructor line; export `BackendAPI`, `BackendCallError` and the
      block type from `src/index.ts`.

## US3: the example

- [x] T011 [P] [US3] Create `examples/backend-echo/` as its own Rust crate for `wasm32-unknown-unknown`, turned into a component: `Cargo.toml` (crate type
      `cdylib`, `wit-bindgen` at an exact version), `wit/world.wit` (the file
      `haex-space/haex-vault@630ada726659f525fdf6977443ab7ba6a40dd052:specs/110-wasm-extension-backend/contracts/backend-world.wit`
      unchanged, under a header that names that commit), `src/lib.rs` implementing `handle` with an `echo`, a `parse` and a `count` operation, the
      names of the 13 methods of the host's first backend list as constants and typed helpers for the five storage methods (the
      other methods go through `host::call`), an extension project (`extension/`, build output in `public/`, because the
      repository's `.gitignore` ignores `dist/`) with the manifest that has the `backend` block, and a `README.md` with the
      build commands (`cargo build --release --target wasm32-unknown-unknown`, then `wasm-tools component new`), how to package it with the `haex` tool, and the author rule:
      requests that may prompt go before the first write, because a prompt ends the call and the caller repeats it.
- [x] T012 [US3] Build the example with the README's command and package it with the tool; the bundle verifies (SC-005).
      Record the command and the result in the pull request.

## Documentation, gates, pull request

- [ ] T013 [P] Document the block in `README.md` (where manifests are described): the fields, the form of the interface version
      and that the host checks the component itself, plus `client.backend.call` with its error classes.
- [ ] T014 Run `nix develop --command pnpm typecheck`, `pnpm test`, `pnpm lint`, and `cargo test` in `crates/haex-bundle`; run
      `graphify update .` after the code is in (AST only). Put the exact commands and results in the pull request.
- [ ] T015 Open the pull request from `feat/backend-block` with `feat(bundle):` and `feat(client):` commits (release-please makes
      the minor version), merge with rebase-merge, let the release publish, and record the **full merge commit SHA** for
      haex-vault's pin (haex-vault spec 110, T051 to T053).

## Dependencies

T002 → T003; T004 needs T003 for the verdict but can be written in parallel; T005 needs T003 and T004. T006 is independent.
T007 and T008 in parallel, then T009 → T010. T011 can start at once; T012 needs T003 and the release build of the tool. T014
needs everything before it.
