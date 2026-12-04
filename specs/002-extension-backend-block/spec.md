# Feature Specification: The backend block of the manifest, and `backend.call`

**Feature Branch**: `feat/backend-block`

**Created**: 2026-12-04

**Status**: Draft

**Input**: haex-vault is adding a backend to extensions: a WebAssembly component in the bundle that the host runs when the
extension's frame asks (host side: `haex-space/haex-vault` spec 110, "An extension can ship a backend"). This repository
carries the two parts the host cannot: the bundle format learns the `backend` block of the manifest (checked in
`haex-bundle`, used by the `haex` tool and by haex-vault), and the client gets `backend.call(operation, payload)` over a new
bridge method. A template for authors comes with it. Whether the component is a valid component is not checked here; the
host does that.

## Background

`haex-bundle` is the one implementation of the bundle format; the `haex` tool uses its WebAssembly build and haex-vault
uses the crate. It checks every manifest block in `verify.rs` (`tools`, `openers`, ...), each in its own module, and it
does not reject unknown top-level fields. A block that the format does not know is today ignored by an older host and
signed by the tool without a check.

The client (`src/`) talks to the host over the bridge, with one API file per area, and repeats a call that the host
answers with the prompt-required error (`1004`) after the user answered (`permissionRetry.ts`, at most 8 prompts).

Three decisions from the host side shape this spec:

- **The shape is checked here, the component there.** `haex-bundle` also builds to WebAssembly for the `haex` tool and
  must not depend on a WebAssembly runtime. It checks the block's shape and that the named file is in the bundle; the
  host compiles the component and refuses one that is not valid or does not fit its interface.
- **The list of supported interface versions is the host's.** The block names the interface version as a string; the
  format checks only its form, as it does for the opener kinds.
- **The caller repeats after a prompt.** A backend call that needs a permission ends with the prompt-required error, the
  user answers, and the client repeats the whole call. The repeat runs the backend again from a clean state, so an author
  must put requests that can prompt before the first write.

References (immutable, as this repository's constitution asks): the host's contracts at
`haex-space/haex-vault@83600f4b048cf2199d29baad5ce9cb630071d3e6`, paths
`specs/110-wasm-extension-backend/contracts/manifest-backend.md`, `.../bridge-backend.md` and `.../backend-world.wit`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The tool and the host refuse a bad `backend` block (Priority: P1)

An extension author adds a `backend` block to the manifest. When they sign the bundle with the `haex` tool, a block that
is malformed is refused with a reason that names the broken rule and path, the same way every other block is. The host
runs the same check at install and gets the same verdict.

**Why this priority**: Without the check, a bad block is signed and only found on the user's device. It is also the
prerequisite for the host to bump its pin and start reading the block.

**Independent Test**: Verify bundles with a valid block and with each broken one. Only the valid one passes; each broken
one fails with `manifest_invalid` and a message that names the rule.

**Acceptance Scenarios**:

1. **Given** a manifest with `backend` naming a `.wasm` file that is in the bundle and a well-formed `world`, **When** the
   bundle is verified, **Then** it passes.
2. **Given** a `backend` that is not an object, or has a key the block does not know, or a `resources` key it does not
   know, **When** verified, **Then** it fails with `manifest_invalid`.
3. **Given** a `component` that is missing, not a string, breaks the bundle path rule, does not end in `.wasm`, or is not a
   file of the bundle, **When** verified, **Then** it fails with `manifest_invalid` naming the path.
4. **Given** a `world` that is missing or does not have the form `haex:<name>@<major>.<minor>.<patch>`, **When** verified,
   **Then** it fails with `manifest_invalid`.
5. **Given** a `resources` value that is not a positive integer, **When** verified, **Then** it fails with
   `manifest_invalid` naming the key.
6. **Given** a manifest without a `backend` block, or with `null`, **When** verified, **Then** nothing changes from before.

---

### User Story 2 - A frame calls its backend with one function (Priority: P1)

An extension author calls `backend.call("parse", payload)` from the extension's frame and gets the result, or an error
that says what class of failure it was. A permission prompt raised by the backend is handled like any other: the call
waits for the answer and is repeated.

**Why this priority**: It is how a frame uses a backend at all; the host side is useless without a client.

**Independent Test**: With a fake bridge, `backend.call` sends the right method and parameters, returns the result,
repeats after a prompt, and turns each error class into an error object that carries its class.

**Acceptance Scenarios**:

1. **Given** a bridge that answers a result, **When** the frame calls `backend.call(operation, payload)`, **Then** the
   bridge receives the method `extension_backend_call` with `{operation, payload}` and the function returns the result.
2. **Given** a bridge that answers the prompt-required error, **When** the user answers and the host signals it,
   **Then** the call is repeated, up to the same limit as every other call.
3. **Given** a bridge error whose `details.class` is one of `no_backend`, `timeout`, `out_of_cpu`, `out_of_memory`,
   `result_too_large`, `busy`, `invalid_payload`, `invalid_result`, `backend_failure`, `cancelled`, `permission_denied`,
   **When** the call fails, **Then** the rejection carries that class, the numeric code and the message.
4. **Given** a payload of 4 MiB or more once serialized, **When** the frame calls, **Then** the call is rejected before it
   is sent, with the class `invalid_payload`.
5. **Given** a call with a missing or empty `operation`, or one longer than 128 characters, **When** called, **Then** it is
   rejected before it is sent, with the class `invalid_payload`.

---

### User Story 3 - An author can start from a working example (Priority: P2)

An extension author finds, in the examples of this repository, a backend written in Rust for `wasm32-unknown-unknown`, turned
into a component, that implements the host's interface, with a typed wrapper over the host call, an `echo`, a `parse` and a `count` operation, a manifest
that has the block, and a note on the one rule that is not obvious (requests that may prompt go before the first write).

**Why this priority**: It is not needed to ship the format and the client, but nobody can write a backend without it.

**Independent Test**: The example builds with the command in its README and, packaged with the tool, verifies.

**Acceptance Scenarios**:

1. **Given** the example crate, **When** built for `wasm32-unknown-unknown` and turned into a component with the README's commands, **Then** it
   produces a component file that imports only the host's interface (no `wasi:` import).
2. **Given** that file and the example manifest, **When** packaged and verified with the tool, **Then** the bundle passes.

---

### Edge Cases

- A bundle whose manifest has a `backend` block is opened by a host that predates the feature: the format ignores unknown
  top-level fields, so it installs without a backend. Nothing here changes that.
- The component file is large: it counts toward the bundle limits (25 MiB per entry, 64 MiB in total) like any file; no
  new limit is added here.
- A `world` string of the right form that no host supports: valid here, refused by the host with the version named.
- `resources` is present but empty: valid.
- Two blocks of the manifest name the same file (the entry page and the component): not checked; the format does not forbid
  a file serving two roles, and the host reads each by its own field.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The bundle format MUST check the `backend` block of the manifest when it is present and not `null`, in one
  function of `haex-bundle`, called from the manifest check next to the other blocks.
- **FR-002**: The block MUST be an object with a required string `component` and a required string `world`, and an
  optional object `resources`. A key outside these, in the block or in `resources`, MUST be refused.
- **FR-003**: `component` MUST satisfy the bundle path rule, end in `.wasm`, and name a file of the bundle.
- **FR-004**: `world` MUST match `^haex:[a-z][a-z0-9-]*@\d+\.\d+\.\d+$`. Which worlds a host supports MUST NOT be checked.
- **FR-005**: `resources` MAY contain `wallClockMs`, `memoryMiB` and `fuel`, each a positive integer (the format's JSON has
  integers only, up to 2^53 - 1, so a fraction or a larger number never reaches this check); any other key MUST be refused.
- **FR-006**: Every refusal MUST use the existing manifest-invalid kind, name the first rule that is broken, and name the
  path where the format already does (the component path, the manifest path, the resource key).
- **FR-007**: A manifest without the block, or with `null`, MUST be verified exactly as before.
- **FR-008**: The `haex` tool (its WebAssembly build) MUST refuse a bad block at signing, through the same function.
- **FR-009**: The TypeScript manifest type MUST describe the block, and a manifest builder or validator in this repository,
  if one exists, MUST refuse the same blocks.
- **FR-010**: The client MUST offer `backend.call(operation, payload?)` that sends the bridge method `extension_backend_call`
  with `{operation, payload}` and returns the result. The key is `operation`: not `name`, because in native-window mode the
  client adds the extension's own `name` to the params of every command, and not `command`, which the client already uses
  for the bridge method itself.
- **FR-011**: The client MUST repeat a call that the host answers with the prompt-required error, by the same mechanism
  and with the same limit as every other call.
- **FR-012**: The client MUST turn a bridge error into a rejection that carries the numeric `code`, the `message` and the
  `class` from `details.class` when present.
- **FR-013**: The client MUST reject, before sending, an `operation` that is not a non-empty string of at most 128 characters
  and a payload of 4 MiB or more once serialized, with the class `invalid_payload`.
- **FR-014**: The repository MUST contain an example backend crate and its manifest, with a README that gives the build
  command and the author rule about requests that may prompt.
- **FR-015**: The documentation of the manifest MUST describe the block, the form of the interface version and what the
  host checks that the format does not (that the component is valid and fits its interface).

### Key Entities

- **Backend block**: the optional `backend` object of the manifest, with `component`, `world` and optional `resources`.
- **Resource request**: what the extension would like (`wallClockMs`, `memoryMiB`, `fuel`); the format only checks its
  shape.
- **Backend error**: the rejection of `backend.call`, with `code`, `message` and `class`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Each broken block of scenarios 1.2 to 1.5 is refused 100 % of the time by the crate's tests and by the
  `haex` tool's build, with the rule named.
- **SC-002**: Every manifest of the existing test vectors verifies exactly as before.
- **SC-003**: Every error class of the host's contract reaches the caller of `backend.call` with its class, in the
  client's tests.
- **SC-004**: A call that the host answers with the prompt-required error is repeated and succeeds after the answer,
  in the client's tests.
- **SC-005**: The example backend builds and its bundle verifies with the tool, in a documented command.

## Assumptions

- The host (haex-vault spec 110) is built in parallel; this change lands and is released first, because the host pins this
  repository's commit for `haex-bundle`.
- The interface version in the example is `haex:backend@0.1.0`, the first one; its file is a copy of the host's
  `backend-world.wit` at the commit named above.
- No new crate dependency is added to `haex-bundle`; in particular none on a WebAssembly runtime.
- The release is a minor one (new feature, no break), through the repository's release tooling and conventional commits.
- Typed wrappers for individual host methods in the example cover the 13 methods the host allows a backend in its first
  version; more can follow when the host adds methods.
- Out of this spec: validating the component itself, a typed WIT interface per host method, a dev mode that loads a
  component from a local file, and any host-side behaviour.
