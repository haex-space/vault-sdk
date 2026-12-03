# Implementation Plan: Colour tokens in the application context

**Spec**: [spec.md](spec.md)

## Summary

Add one optional field to `ApplicationContext` in `src/types.ts` and prove with a test that the event path hands it on
whole. No runtime change (`src/client/events.ts` already passes `event.data.context` on as it is).

## Technical Context

**Language**: TypeScript. **Testing**: vitest (`pnpm test`), `pnpm typecheck`, `pnpm lint`. **Constraints**: no
runtime behaviour change; the SDK must apply nothing (FR-002).

## Constitution Check

Pass: the workflow (this spec, plan and tasks before the change), tests with the behaviour, no secrets, no change to
what an extension may do.

## Structure

```text
src/types.ts                              # ApplicationContext.tokens?
src/client/__tests__/contextTokens.test.ts # the event path hands the whole context on
src/__tests__/types.test.ts               # (type-level) optional field
README.md                                 # the field is named where the context is described
```
