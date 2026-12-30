# Changelog

## [7.2.0](https://github.com/haex-space/vault-sdk/compare/v7.1.0...v7.2.0) (2026-12-30)


### Features

* **manifest:** accept background and backend tools of a backend ([a730b52](https://github.com/haex-space/vault-sdk/commit/a730b524f3fc85a728c19995e5dc262f361fdb90))
* **manifest:** accept background and backend tools of a backend ([961124f](https://github.com/haex-space/vault-sdk/commit/961124fad59526e36406f4671b7e8e69f42d588e))


### Bug Fixes

* **tools:** refuse a page handler for a backend-served tool ([1ffb092](https://github.com/haex-space/vault-sdk/commit/1ffb092c3abec1c25ff8ea3c5ef6e1e65d3ad5fc))

## [7.1.0](https://github.com/haex-space/vault-sdk/compare/v7.0.0...v7.1.0) (2026-12-27)


### Features

* **filesystem:** read big files as streams ([465140d](https://github.com/haex-space/vault-sdk/commit/465140d67d0a2f8d515bc2c1dba53aa38627e5f5))
* **filesystem:** read big files as streams ([c423ed2](https://github.com/haex-space/vault-sdk/commit/c423ed24daf4331ecea8744d07ce62406b4dae51))

## [7.0.0](https://github.com/haex-space/vault-sdk/compare/v6.6.1...v7.0.0) (2026-12-27)


### ⚠ BREAKING CHANGES

* client.spaces, SPACE_COMMANDS, the space types and the space key and challenge functions are gone. encryptWithPublicKeyAsync and decryptWithPrivateKeyAsync stay and read data sealed before.

### Bug Fixes

* **speckit:** stop tracking the extension registry ([a9506d1](https://github.com/haex-space/vault-sdk/commit/a9506d16596fab9b254cc8d631bdf8725cf31fa7))


### Code Refactoring

* remove the shared spaces API ([4958aa4](https://github.com/haex-space/vault-sdk/commit/4958aa4183993c8b1b8cddf2977b1e12aa48c4d9))

## [6.6.1](https://github.com/haex-space/vault-sdk/compare/v6.6.0...v6.6.1) (2026-12-25)


### Bug Fixes

* **client:** settle requests on destroy and keep newer handlers and context ([7c2e053](https://github.com/haex-space/vault-sdk/commit/7c2e05303833b8ab809e5d5597d702c73df3b7b1))
* **cli:** never overwrite a private key and apply init options ([80f792a](https://github.com/haex-space/vault-sdk/commit/80f792a938da0a0f65296068e0ba69f3d14444be))
* **cli:** say when init --name has no package.json to write to ([9fd20bd](https://github.com/haex-space/vault-sdk/commit/9fd20bd13b236c82f318e5e2349aafd9ac57a462))
* **database:** return Drizzle get() rows, count() values and send sql ([cc194fe](https://github.com/haex-space/vault-sdk/commit/cc194febfbddc0c3f26edb729c0cc66aa67811f9))
* **polyfills:** keep empty localStorage values and cookie values with = ([2a24a33](https://github.com/haex-space/vault-sdk/commit/2a24a330ab6920567f7ce69a62f72e38726c64de))
* **web:** honor long timeouts and send every Blob body ([cd46c09](https://github.com/haex-space/vault-sdk/commit/cd46c09c58d6e919f1963e195ac288b88a54033f))

## [6.6.0](https://github.com/haex-space/vault-sdk/compare/v6.5.0...v6.6.0) (2026-12-18)


### Features

* **web:** WebSocket connections through the host (client.web.socket) ([a47853d](https://github.com/haex-space/vault-sdk/commit/a47853d44699448f37c684219c985d58dd616f8e))


### Bug Fixes

* **web:** address websocket review findings ([2f428f7](https://github.com/haex-space/vault-sdk/commit/2f428f75472ab7094564e4d732d30feb6db1a862))

## [6.5.0](https://github.com/haex-space/vault-sdk/compare/v6.4.1...v6.5.0) (2026-12-17)


### Features

* **types:** declare an extension's device data safe to delete ([5a38edc](https://github.com/haex-space/vault-sdk/commit/5a38edc947092b3e8b8cd1cbbc0022fca07b5547))

## [6.4.1](https://github.com/haex-space/vault-sdk/compare/v6.4.0...v6.4.1) (2026-12-13)


### Bug Fixes

* **review-state:** address ledger review findings ([bef3d10](https://github.com/haex-space/vault-sdk/commit/bef3d10529601ce1fa5932a98d1063137a39f807))
* **review-state:** avoid cache files in clean-tree checks ([7dfc663](https://github.com/haex-space/vault-sdk/commit/7dfc663603808a084a6a89ea8318b52049d943cb))
* **review-state:** reject ambiguous finding anchors ([b6f35c2](https://github.com/haex-space/vault-sdk/commit/b6f35c27a7b20b6b0c07189fbbaa47b16392140c))
* **review-state:** sync delivered ledger to current atom ([5f0f98b](https://github.com/haex-space/vault-sdk/commit/5f0f98b828ff60e68e34df0e33a8679de9764bf0))

## [6.4.0](https://github.com/haex-space/vault-sdk/compare/v6.3.0...v6.4.0) (2026-12-04)


### Features

* **bundle:** check the backend block of the manifest ([65d0713](https://github.com/haex-space/vault-sdk/commit/65d0713a0b130346eb6b8284871128960d72863b))
* **bundle:** name the component in the backend block errors ([3476592](https://github.com/haex-space/vault-sdk/commit/3476592d244d04648fd3f890311ae19990ac100d))
* **client:** backend.call runs an operation of the extension's backend ([2d6daca](https://github.com/haex-space/vault-sdk/commit/2d6daca4ba84d39dddd94b727b1c54ab39e69603))
* **examples:** backend-echo, an extension backend as a WebAssembly component ([db0e772](https://github.com/haex-space/vault-sdk/commit/db0e772199e1fd9e64805c867b2e899fed465cd1))
* **types:** the backend block of the extension manifest ([3d0419b](https://github.com/haex-space/vault-sdk/commit/3d0419b1d7f6ef67f7c1421522153b81aa9a2b86))


### Bug Fixes

* **backend:** align SDK contract with host ([7e2ea0c](https://github.com/haex-space/vault-sdk/commit/7e2ea0cb3b4677b165e446d1d052da8c397f4065))

## [6.3.0](https://github.com/haex-space/vault-sdk/compare/v6.2.0...v6.3.0) (2026-12-03)


### Features

* **filesystem:** saveFilesAsync saves several files into a folder ([24e9bb2](https://github.com/haex-space/vault-sdk/commit/24e9bb27cc5628c9dfd92dd56dd583638555be16))


### Bug Fixes

* **filesystem:** export saveFiles types ([6bfc2dd](https://github.com/haex-space/vault-sdk/commit/6bfc2dd1ce3cc2dc1d854a0cb54ddec3780bf7e0))

## [6.2.0](https://github.com/haex-space/vault-sdk/compare/v6.1.0...v6.2.0) (2026-12-03)


### Features

* **types:** add optional tokens to ApplicationContext ([836a259](https://github.com/haex-space/vault-sdk/commit/836a2599421a03cd7ab2b288bc5276c368c6e1c3))

## [6.1.0](https://github.com/haex-space/vault-sdk/compare/v6.0.0...v6.1.0) (2026-12-02)


### Features

* **mail:** tell a refused login from other web errors ([a02d46c](https://github.com/haex-space/vault-sdk/commit/a02d46c464161555a3bf92e0460423c9c978fc33))

## [6.0.0](https://github.com/haex-space/vault-sdk/compare/v5.6.0...v6.0.0) (2026-11-22)


### ⚠ BREAKING CHANGES

* **contacts:** ContactHolziAddresses, ContactHolziDevice and ContactDetail.holziAddresses are removed; use ContactHaexVaultAddresses, ContactHaexVaultDevice and ContactDetail.haexAddresses.

### Features

* **contacts:** rename the types and wire field that carried the old app name ([aaf8a57](https://github.com/haex-space/vault-sdk/commit/aaf8a57c4ec1e47960e04dc71fc33e8dc53cb838))

## [5.6.0](https://github.com/haex-space/vault-sdk/compare/v5.5.0...v5.6.0) (2026-11-17)


### Features

* **header:** checked menu entries and the active dot ([192e741](https://github.com/haex-space/vault-sdk/commit/192e741548566869ce065fe27a1fe2746ab6d1e5))
* **header:** client.header.set and client.header.onEvent ([ae59198](https://github.com/haex-space/vault-sdk/commit/ae59198141630375ff2d2159c0c13276bed7f327))
* **header:** client.header.set and client.header.onEvent for the host window's header ([f711778](https://github.com/haex-space/vault-sdk/commit/f7117784118d2cd370514e1f38a825ac5e4a9542))


### Bug Fixes

* **header:** align menu types with host support ([96ccb88](https://github.com/haex-space/vault-sdk/commit/96ccb880a22aa32947981412e01e7cd47fc2bbb2))

## [5.5.0](https://github.com/haex-space/vault-sdk/compare/v5.4.2...v5.5.0) (2026-11-04)


### Features

* **mail:** delete and rename a mailbox ([f61d990](https://github.com/haex-space/vault-sdk/commit/f61d99078d5af886232ba812d63f0f3f6dc85a34))

## [5.4.2](https://github.com/haex-space/vault-sdk/compare/v5.4.1...v5.4.2) (2026-11-03)


### Bug Fixes

* **tools:** send the host plain JSON so tools/list reaches it ([e67c300](https://github.com/haex-space/vault-sdk/commit/e67c300b1671b14d363b399c400086ac875d68d1))
* **tools:** send the host plain JSON so tools/list reaches it ([728bc32](https://github.com/haex-space/vault-sdk/commit/728bc322c9a53c199ec1f3c3d0063b6001b81c43))

## [5.4.1](https://github.com/haex-space/vault-sdk/compare/v5.4.0...v5.4.1) (2026-11-02)


### Bug Fixes

* **package:** map every subpath export in typesVersions ([15dbd4e](https://github.com/haex-space/vault-sdk/commit/15dbd4e14af9276236b2b7cf1b06d72408f0dc64))
* **wasm:** resolve the types of the browser entries under node resolution ([118d0f0](https://github.com/haex-space/vault-sdk/commit/118d0f0a80d8a301ff6a43859a501f28c68d4b42))
* **wasm:** resolve the types of the browser entries under node resolution ([0291eb3](https://github.com/haex-space/vault-sdk/commit/0291eb3131957de50fb25b06713a76e4938efbd0))

## [5.4.0](https://github.com/haex-space/vault-sdk/compare/v5.3.0...v5.4.0) (2026-11-02)


### Features

* **wasm:** ship the autofill rule and the password generator as browser entries ([43e0992](https://github.com/haex-space/vault-sdk/commit/43e0992c429fde625cdd0074bdc575379423a3b0))

## [5.3.0](https://github.com/haex-space/vault-sdk/compare/v5.2.0...v5.3.0) (2026-11-02)


### Features

* **passgen:** add the haex-passgen crate, the one password generator ([5c91ad0](https://github.com/haex-space/vault-sdk/commit/5c91ad05ab8047c730d89365249e11ff2c84d63c))


### Bug Fixes

* **passgen:** validate random index ranges ([4f5294f](https://github.com/haex-space/vault-sdk/commit/4f5294f60b75ba0a073a7818a93464d8d8ad7c68))

## [5.2.0](https://github.com/haex-space/vault-sdk/compare/v5.1.0...v5.2.0) (2026-11-01)


### Features

* **autofill:** add the haex-autofill crate, the one autofill rule ([fe8e4b3](https://github.com/haex-space/vault-sdk/commit/fe8e4b326d6127c7ed91b378ba43de1cd76de561))


### Bug Fixes

* **autofill:** match credential names at word boundaries ([ae3dfc7](https://github.com/haex-space/vault-sdk/commit/ae3dfc73e71395c230c4c5bf95c5e850e345d7c3))
* **autofill:** respect card fields and explicit autocomplete mappings ([247500f](https://github.com/haex-space/vault-sdk/commit/247500fbc22e76faeb1bceb325583447bdede4a7))

## [5.1.0](https://github.com/haex-space/vault-sdk/compare/v5.0.0...v5.1.0) (2026-10-30)


### Features

* **bundle:** check the openers block of a manifest ([cdb6609](https://github.com/haex-space/vault-sdk/commit/cdb6609cd7f40590d02d137bff543c24077b0790))
* **openers:** register for kinds of links and take the host's requests ([517402a](https://github.com/haex-space/vault-sdk/commit/517402a94c7c2b5f2093f38e3930f4019ddbba8d))
* **openers:** take the requests a host hands to an extension ([b3c714a](https://github.com/haex-space/vault-sdk/commit/b3c714a90c2f87239ac40f7ff3134c89000efe16))


### Bug Fixes

* **openers:** handle startup request races ([7e189ff](https://github.com/haex-space/vault-sdk/commit/7e189ff49734fcca0d1a40df840773085497a2b5))

## [5.0.0](https://github.com/haex-space/vault-sdk/compare/v4.10.0...v5.0.0) (2026-10-25)


### ⚠ BREAKING CHANGES

* **models:** ModelJobStep.effort and ModelAccessRequest.effort are removed.

### Features

* **models:** leave the effort to the user ([2c9e6e3](https://github.com/haex-space/vault-sdk/commit/2c9e6e3849463c6d71df56ff9810dc3029fb11a3))

## [4.10.0](https://github.com/haex-space/vault-sdk/compare/v4.9.0...v4.10.0) (2026-10-24)


### Features

* **models:** ask for access and open the model settings ([7e628cd](https://github.com/haex-space/vault-sdk/commit/7e628cda1997d2a822dcd3452be08d90ef053d20))
* **models:** ask for access and open the model settings ([235d1b3](https://github.com/haex-space/vault-sdk/commit/235d1b30cc5e3ff324c609ede5365597823bc52e))

## [4.9.0](https://github.com/haex-space/vault-sdk/compare/v4.8.1...v4.9.0) (2026-10-23)


### Features

* **peers:** channels to frames of the extension in other vaults ([5b3021a](https://github.com/haex-space/vault-sdk/commit/5b3021a7c3da459c6760b3c6f9c07a6c455c56ab))
* **peers:** open channels to frames of the extension in other vaults ([bae45eb](https://github.com/haex-space/vault-sdk/commit/bae45eb1a8c8af6f5c1c8997962ae7329f7e6db3))


### Bug Fixes

* **peers:** reject malformed message data ([2edf9e9](https://github.com/haex-space/vault-sdk/commit/2edf9e97bcc6eddbb0a6deb6ab568c469ceb7f1c))

## [4.8.1](https://github.com/haex-space/vault-sdk/compare/v4.8.0...v4.8.1) (2026-10-21)


### Bug Fixes

* **filesystem:** let file dialogs wait for the user ([5f58cc9](https://github.com/haex-space/vault-sdk/commit/5f58cc94d2419821381e6d1f46871dc1dab15739))
* **filesystem:** let file dialogs wait for the user ([2ce0845](https://github.com/haex-space/vault-sdk/commit/2ce0845a3b3dfa9cb91e2190184bc50a667f3183))

## [4.8.0](https://github.com/haex-space/vault-sdk/compare/v4.7.1...v4.8.0) (2026-10-21)


### Features

* **models:** cancel a run through an abort signal ([35ab818](https://github.com/haex-space/vault-sdk/commit/35ab81800f826140ac15e9f6cf497f72e5ffeb88))


### Bug Fixes

* **models:** reject a failed cancel and start no job for an aborted signal ([9fdc8e4](https://github.com/haex-space/vault-sdk/commit/9fdc8e4819a873cda89ca7ba4d8ecc5bc3ca49fb))
* **models:** reject an unknown cancelled job ([5b5404d](https://github.com/haex-space/vault-sdk/commit/5b5404d70f312a71ff20787010531ac3d9671760))

## [4.7.1](https://github.com/haex-space/vault-sdk/compare/v4.7.0...v4.7.1) (2026-10-21)


### Bug Fixes

* **permissions:** wait for the permission holzi names in details ([b152473](https://github.com/haex-space/vault-sdk/commit/b1524738858e2416859f08677d25a0ae5fc3539a))
* **permissions:** wait for the permission holzi names in details ([b625124](https://github.com/haex-space/vault-sdk/commit/b62512414cbf4f48eec7e4dd98cc64f5b6ec3eed))

## [4.7.0](https://github.com/haex-space/vault-sdk/compare/v4.6.0...v4.7.0) (2026-10-21)


### Features

* **mail:** search, create mailbox and delete messages for good ([#78](https://github.com/haex-space/vault-sdk/issues/78)) ([3dde451](https://github.com/haex-space/vault-sdk/commit/3dde451472376ee7bcd834b690431e712b01743d))

## [4.6.0](https://github.com/haex-space/vault-sdk/compare/v4.5.0...v4.6.0) (2026-10-20)


### Features

* **models:** run jobs on host models ([42daebd](https://github.com/haex-space/vault-sdk/commit/42daebd9d28a8a4a8effa1e8a94cfe3ba925f7e1))

## [4.5.0](https://github.com/haex-space/vault-sdk/compare/v4.4.0...v4.5.0) (2026-10-16)


### Features

* **contacts:** read the host's address book ([#71](https://github.com/haex-space/vault-sdk/issues/71)) ([04a9cd6](https://github.com/haex-space/vault-sdk/commit/04a9cd614d68a13a94d0b28247208afeddfe5cca))

## [4.4.0](https://github.com/haex-space/vault-sdk/compare/v4.3.0...v4.4.0) (2026-10-13)


### Features

* **remoteStorage:** WebDAV and SFTP storages in the list and in proposals ([#67](https://github.com/haex-space/vault-sdk/issues/67)) ([6342179](https://github.com/haex-space/vault-sdk/commit/634217933842124ba1404ad3c39acdb62e1a8513))

## [4.3.0](https://github.com/haex-space/vault-sdk/compare/v4.2.0...v4.3.0) (2026-10-12)


### Features

* **encryptedFolders:** read and write encrypted folders through the host ([#65](https://github.com/haex-space/vault-sdk/issues/65)) ([fd7cfd0](https://github.com/haex-space/vault-sdk/commit/fd7cfd03030c48aee4b6c9ce36f47c8a831bfc9a))
* **tools:** serve extension tools to the host over MCP ([#64](https://github.com/haex-space/vault-sdk/issues/64)) ([280cebf](https://github.com/haex-space/vault-sdk/commit/280cebf63eba72422d1ddd62e1edeb5ad7e7d3cc))

## [4.2.0](https://github.com/haex-space/vault-sdk/compare/v4.1.0...v4.2.0) (2026-10-06)


### Features

* **remoteStorage:** propose storages without credentials ([99d95bb](https://github.com/haex-space/vault-sdk/commit/99d95bb5bf3ea846b423be82f15ff7e97230c6ae))
* **remoteStorage:** propose storages without credentials ([395b910](https://github.com/haex-space/vault-sdk/commit/395b910ecba52f52198f0d0cc0f904d7f14fe11f))


### Bug Fixes

* **remoteStorage:** align review tests and response types ([54093a7](https://github.com/haex-space/vault-sdk/commit/54093a7604e1ad988144275291f84cfc02bf6ebe))
* **remoteStorage:** reject credential-bearing configs ([66aaa0c](https://github.com/haex-space/vault-sdk/commit/66aaa0c5ea05fff4ad20cf39823a6235fc44d4d3))
* **remoteStorage:** restrict credential-free request types ([e388dad](https://github.com/haex-space/vault-sdk/commit/e388dada9c05325b1d5d78183a44215eb9d82c0a))

## [4.1.0](https://github.com/haex-space/vault-sdk/compare/v4.0.0...v4.1.0) (2026-10-05)


### Features

* **mail:** pass the IMAP config to startWatchingAsync ([f1588cf](https://github.com/haex-space/vault-sdk/commit/f1588cf5458c619c2b43b73ed3e73541669ce31b))
* **mail:** pass the IMAP config to startWatchingAsync ([d616104](https://github.com/haex-space/vault-sdk/commit/d6161043a235b608b85802510b636e8f07863604))
* **shell:** acknowledge shell output so the host can apply backpressure ([599dbca](https://github.com/haex-space/vault-sdk/commit/599dbca9dabcbe80b8d90e986fbd1df8ce5e4e5a))
* **shell:** acknowledge shell output so the host can apply backpressure ([b4e32d2](https://github.com/haex-space/vault-sdk/commit/b4e32d2f763b8ec2d8e1c9b60d59017c6ab60ae4))


### Bug Fixes

* **shell:** stop acknowledging when a native window's host lacks the command ([93e3f6f](https://github.com/haex-space/vault-sdk/commit/93e3f6f537044e5ffcff5491b2708a912a05b332))

## [4.0.0](https://github.com/haex-space/vault-sdk/compare/v3.7.0...v4.0.0) (2026-10-03)


### ⚠ BREAKING CHANGES

* **bundle:** the browser entry no longer exports the bundle format (`BUNDLE_FORMAT`, `BUNDLE_LIMITS`, `BundleError`, `canonicalizeJson`, `parseCanonicalJson`, `verifyBundleEntriesAsync`, ...). Use `verifyBundle` / `buildBundle` from `@haex-space/vault-sdk/node`. Building the SDK needs a Rust toolchain with the wasm32-unknown-unknown target and wasm-bindgen.
* **cli:** bundles signed by 3.x are rejected as legacy_signature_format and must be re-signed with `haex sign`. ExtensionManifest has no signature field. verifyExtensionSignature, sortObjectKeysRecursively and hexToBytes are replaced by verifyBundleEntriesAsync, canonicalizeJson and parseCanonicalJson; ExtensionSigner.hashDirectory and signExtension are removed. The CLI binary was already `haex`; scripts calling `haexhub` must use `haex`.

### Features

* **bundle:** one Rust implementation of the bundle format for the tool and hosts ([979074e](https://github.com/haex-space/vault-sdk/commit/979074e8e644242ad81fb4a567a9fcfcbeb2f259))
* **bundle:** pin manifest and migration rules with test vectors ([bfad438](https://github.com/haex-space/vault-sdk/commit/bfad4384e5a58006ce34c354c05b8d833a66b3fa))
* **client:** add client.tab.requestAttention ([5414640](https://github.com/haex-space/vault-sdk/commit/5414640116421e4ece718c617dae221ab1c18bec))
* **cli:** sign and verify bundles in format haextension-bundle/2 ([9a874d9](https://github.com/haex-space/vault-sdk/commit/9a874d9bfd84b117dc41d95923d1612735143596))
* **dialog:** confirm dialogs drawn by the host ([e2327bf](https://github.com/haex-space/vault-sdk/commit/e2327bf6933dc284ee69c294f7e72c66253ca187))


### Bug Fixes

* **bundle:** inflate entries over 64 KiB and require the writer's zip layout ([4426a78](https://github.com/haex-space/vault-sdk/commit/4426a788c19d6bdc283af9c8f51521e87299eefc))
* **bundle:** reject a local header that disagrees with the central directory ([ce17f9e](https://github.com/haex-space/vault-sdk/commit/ce17f9ebdb2db9f666471330907c6ef6659e629c))
* **client:** accept the handshake port only from window.parent ([c1cb3da](https://github.com/haex-space/vault-sdk/commit/c1cb3da85b67dc96ca7c1dc1cf20876e7b8b11f4))
* **cli:** normalize migrationsDir and keep the error kind of the self-check ([b90a281](https://github.com/haex-space/vault-sdk/commit/b90a28115b407821165b169477fe0a85c5016dfa))
* **cli:** ship the bundle module once and keep its error kinds typed ([ff011f1](https://github.com/haex-space/vault-sdk/commit/ff011f12a43f3442b76ca7b386bd076a55121577))
* **dialog:** wait for the user's answer without the request timeout ([47026b6](https://github.com/haex-space/vault-sdk/commit/47026b6aecd988f5ef247b67bca304767079b1fa))

## [3.7.0](https://github.com/haex-space/vault-sdk/compare/v3.6.0...v3.7.0) (2026-07-21)


### Features

* **spaces:** expose assignment author + space members to extensions ([93eb36e](https://github.com/haex-space/vault-sdk/commit/93eb36ec98d02806496bd2a3fe0b56447c272ef0))
* **spaces:** expose assignment author and space members to extensions ([7bba3f4](https://github.com/haex-space/vault-sdk/commit/7bba3f4fe4a4c16b5a69d38a6364a9b452e42bae))

## [3.6.0](https://github.com/haex-space/vault-sdk/compare/v3.5.1...v3.6.0) (2026-07-17)


### Features

* **mail:** add background new-mail watch API ([8f83d82](https://github.com/haex-space/vault-sdk/commit/8f83d82155241513a5b95e267708b9c923414ff8))
* **mail:** add background new-mail watch API ([044d8be](https://github.com/haex-space/vault-sdk/commit/044d8be8f502f50d62b42397e7c581674226b79e))

## [3.5.1](https://github.com/haex-space/vault-sdk/compare/v3.5.0...v3.5.1) (2026-07-16)


### Bug Fixes

* **deps:** silence TS6.0 baseUrl deprecation for typescript 6.0.3 bump ([4da0f67](https://github.com/haex-space/vault-sdk/commit/4da0f67daf3a993fa7b951b3ffbf8d635cd365d6))

## [3.5.0](https://github.com/haex-space/vault-sdk/compare/v3.4.0...v3.5.0) (2026-07-12)


### Features

* **mail:** add hasAttachments to MessageEnvelope ([#34](https://github.com/haex-space/vault-sdk/issues/34)) ([1c4e78e](https://github.com/haex-space/vault-sdk/commit/1c4e78e589dd3534391c8e0a69200c7a362fcf5f))

## [3.4.0](https://github.com/haex-space/vault-sdk/compare/v3.3.0...v3.4.0) (2026-07-12)


### Features

* **mail:** add MailAPI.fetchAttachmentAsync ([#26](https://github.com/haex-space/vault-sdk/issues/26)) ([b5f16d1](https://github.com/haex-space/vault-sdk/commit/b5f16d1ffc0f847f3d8c31d8529ad758f6a406a4))

## [3.3.0](https://github.com/haex-space/vault-sdk/compare/v3.2.6...v3.3.0) (2026-06-17)


### Features

* add generic notifications API (show/dismiss/onClick) ([93c9293](https://github.com/haex-space/vault-sdk/commit/93c92936c8239d2e383164d4148c61e48c3f0947))
* **permissions:** auto-retry requests after a permission prompt is resolved ([865a732](https://github.com/haex-space/vault-sdk/commit/865a7323d3f40c22aa2f3c309824982090c73997))


### Bug Fixes

* **web:** base64-encode string request bodies ([e70662f](https://github.com/haex-space/vault-sdk/commit/e70662f71b07be8c4581a059433fb8c59573ae56))
