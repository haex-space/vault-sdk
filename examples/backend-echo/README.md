# backend-echo

An example **backend** for a haextension: a WebAssembly component that haex-vault runs when the extension's page calls
`client.backend.call(operation, payload)`. It implements the interface `haex:backend@0.1.0` (`wit/world.wit`, a copy of
the host's file) and offers three operations:

| Operation | Payload            | Result                                                        |
| --------- | ------------------ | ------------------------------------------------------------- |
| `echo`    | any JSON           | the payload                                                   |
| `parse`   | `{ "text": "..." }` | `{ "words": n, "lines": n, "chars": n }`                      |
| `count`   | none               | `{ "calls": n }`, counted in the extension's storage          |

`count` shows two rules at once. The component is dropped after every call, so nothing in memory survives and the
count lives in the extension's storage (`host::storage_*`). And a request to the host may need a permission the manifest
did not declare: the host then shows the usual prompt, the call ends, and the client repeats the whole call after the
answer. **Make every request that may prompt before the first write, or make the writes idempotent.**

## Layout

```text
Cargo.toml, src/, wit/        the backend crate (cdylib)
extension/                    the project of the extension, as the `haex` tool expects it
  package.json
  haextension/manifest.json   the manifest, with the `backend` block
  public/index.html             the build output of the page
  public/backend/backend.wasm   the component (built by the steps below, not committed)
```

## Build

The component must be built for `wasm32-unknown-unknown` and turned into a component. **Do not build for
`wasm32-wasip2`**: the standard library of that target imports `wasi:` interfaces (twelve of them for this crate, such as
`wasi:cli/environment` and `wasi:io/streams`, though it uses none), the host provides none, and install refuses a
component with an import outside `haex:backend/host`.

```sh
rustup target add wasm32-unknown-unknown
cargo build --release --target wasm32-unknown-unknown

# turn the module into a component; `wit-bindgen` has put its interface into the module
mkdir -p extension/public/backend
wasm-tools component new target/wasm32-unknown-unknown/release/backend_echo.wasm \
  -o extension/public/backend/backend.wasm
```

`wasm-tools` is `cargo install wasm-tools --locked`. Linking for `wasm32-unknown-unknown` needs `lld`; the Nix
devShell does not provide it for this target. Run the Rust build commands outside `nix develop` with the host's rustup
toolchain, which provides `rust-lld`.

## Package and check

The `haex` tool reads `haextension/manifest.json` and `package.json` from the current directory and takes the build
output as its argument:

```sh
cd extension
haex keygen                                   # once; writes haextension/private.key, never commit it
haex sign public -k haextension/private.key -o backend-echo.xt
haex verify backend-echo.xt
```

`haex sign` refuses a bad `backend` block (for example a `world` that is not of the form
`haex:<name>@<major>.<minor>.<patch>`) with `manifest_invalid` and the rule named. It does not look inside the component:
whether it is a valid component that fits the interface is checked by haex-vault at install.

## The host, as the backend sees it

`src/host.rs` has `call(method, params)` for the methods a backend may use in this version, their names as constants in
`host::names`, and typed helpers for the storage ones. Every request is checked against the extension's own permissions,
exactly like the same request from the page, and a method outside that list answers "not supported".

## The interface file

`wit/world.wit` is a copy of the host's `backend-world.wit` at
`haex-space/haex-vault@83600f4b048cf2199d29baad5ce9cb630071d3e6`
(`specs/110-wasm-extension-backend/contracts/backend-world.wit`); its first three lines name that commit and the rest is the
file unchanged. `wit-bindgen` is pinned to an exact version in `Cargo.toml` because the generated bindings must match it.
