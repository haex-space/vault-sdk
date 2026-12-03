# Feature Specification: Colour tokens in the application context

**Feature Branch**: `feat/application-context-tokens`

**Created**: 2026-12-03

**Status**: Draft

**Input**: The host (haex-vault) will tell extensions the colours the person chose, next to `theme` and `locale`, as a
flat map in the context (host side: `haex-space/haex-vault` spec 108, "The host tells extensions the colours"). The SDK
gets `tokens` in `ApplicationContext` as pure data and applies nothing.

## Background

`ApplicationContext` is what an extension reads about its host: `theme`, `locale`, `platform`, `deviceId`. The SDK
asks the host for it once and replaces its copy whenever a `haextension:context:changed` event brings a new one. It
does not pick fields, so a field the host adds already reaches the extension at runtime; what is missing is the type.
The shared UI layer of the haextensions (`@haex-space/ui`) reads `context.tokens` to colour an extension like the host.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - An author reads the host's colours with types (Priority: P1)

An extension author reads `context.tokens` next to `context.theme` and gets a typed map of colour variable names to CSS
colours, or nothing when the host does not send one.

**Why this priority**: It is the whole change; without it the field is invisible to type checking.

**Independent Test**: A TypeScript file that reads `context?.tokens?.['--primary']` type-checks; `pnpm typecheck` and
`pnpm test` pass.

**Acceptance Scenarios**:

1. **Given** the SDK, **When** an author reads the application context, **Then** `tokens` is an optional
   `Record<string, string>` next to the existing fields.
2. **Given** a host that sends no `tokens`, **When** the SDK delivers the context, **Then** the field is absent and
   nothing fails.
3. **Given** a context-changed event whose context has new `tokens`, **When** the SDK handles it, **Then** the client's
   context is the new one, whole, and its subscribers are notified; a map the new context lacks is gone.

### User Story 2 - The SDK does nothing with the colours (Priority: P1)

The SDK only carries the data. It writes nothing to the page, to storage or to the network because of it, and an
extension that ignores it is unaffected.

**Independent Test**: Read the diff: only a type and a test and documentation change.

## Requirements *(mandatory)*

- **FR-001**: `ApplicationContext` MUST declare `tokens?: Record<string, string>` with a doc comment: colour token
  values of the host for the scheme shown, variable name with `--` to CSS colour, data only.
- **FR-002**: The SDK MUST NOT apply, validate, cache or persist `tokens`; no runtime code changes.
- **FR-003**: A context without `tokens` MUST stay valid (no required field, no default).
- **FR-004**: A test MUST show that a context-changed event carrying `tokens` hands the whole context, `tokens`
  included, to the client's handler.

## Success Criteria *(mandatory)*

- **SC-001**: `pnpm typecheck`, `pnpm test` and `pnpm lint` pass.
- **SC-002**: The published type of `ApplicationContext` has the optional field; an existing extension compiles
  unchanged.

## Assumptions

- A pure addition: a minor version through release-please (`feat(types):`).
- The host's side and the layer's plugin are separate work (haex-vault spec 108, haextension#196).
