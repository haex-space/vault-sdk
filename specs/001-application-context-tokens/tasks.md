# Tasks: Colour tokens in the application context

- [x] T001 Spec and plan in `specs/001-application-context-tokens/`.
- [x] T002 Write `src/client/__tests__/contextTokens.test.ts` first: `processEvent` with a `haextension:context:changed`
      event calls the handler with the whole context, `tokens` included; a later event without `tokens` hands on a
      context without it; a type-level case (`@ts-expect-error`) that a non-string value is refused. See it fail.
- [x] T003 Add `tokens?: Record<string, string>` with its doc comment to `ApplicationContext` in `src/types.ts`.
- [x] T004 Name the field next to `theme` and `locale` in `README.md`.
- [x] T005 Run `pnpm typecheck`, `pnpm test`, `pnpm lint`.
- [x] T006 Open the pull request with a `feat(types):` commit; release-please makes the minor version.
