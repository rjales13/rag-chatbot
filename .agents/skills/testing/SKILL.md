---
name: testing
description: "Write, review, or debug unit, API, integration, and browser tests for Paperchat using Vitest and Playwright. Use when adding test coverage, fixing regressions, or validating Next.js and React behavior."
---

# Testing Paperchat

## Project context

Paperchat uses Next.js App Router, React, TypeScript, PostgreSQL with pgvector,
OpenAI, Vitest with V8 coverage, and Playwright. Read `package.json`, the relevant
implementation, existing tests, and test configuration before writing tests.
Check the installed Next.js documentation in `node_modules/next/dist/docs/`
when working with Next.js behavior.

Vitest uses the Node environment by default and explicit Vitest imports.
Component tests use React Testing Library and opt into jsdom with
`// @vitest-environment jsdom`. Cleanup is explicit; globals, automatic mock
cleanup, and jest-dom are not configured. Do not assume other settings exist.
Add dependencies only when required by the task, and use the project's actual
configuration rather than copying examples from other projects.

## Testing philosophy

- Test observable behavior and public contracts, not private implementation details.
- Keep tests deterministic and isolated; use meaningful fixtures and descriptive names.
- Mock external boundaries, not the functionality under test.
- Cover relevant validation, boundaries, failure, loading, empty, and success states.
- Reproduce bugs with regression tests. Never skip or weaken tests to make them pass.
- Do not write tests solely to increase coverage numbers.
- Keep TypeScript strict: prefer inferred or explicit types, avoid `any` and casts that hide errors.
- Do not claim a test verifies behavior outside its actual boundary.

## Organization

- Colocate Vitest tests with their source: `<name>.test.ts` for non-UI code and
  `<name>.test.tsx` when JSX is needed. Group related behavior with `describe`.
- Keep Playwright browser tests under `tests/e2e/` with `.spec.ts` filenames.
- Keep custom hook implementation and non-JSX test files as `.ts`.
- Do not add a one-off abstraction when a direct assertion is clearer.

## Choosing the test level

### Unit and handler tests

Test pure functions directly, including meaningful boundary and invalid-input
cases permitted by their contracts. For PDF extraction, use deterministic,
local fixtures; do not rely on external documents or services.

Call Route Handler exports directly with `Request` and inspect the response
status and body. Mock the relevant `@/lib/db`, `@/lib/ai`, or `@/lib/pdf`
boundary when appropriate. A mocked database or provider does not validate real
SQL, pgvector, OpenAI, the HTTP server, or deployment behavior. Do not send real
requests to OpenAI or use a development database in unit tests.

For mocks, distinguish `vi.clearAllMocks()` (history), `vi.resetAllMocks()`
(history and implementations), and `vi.restoreAllMocks()` (spies and replaced
properties). Module mocks remain mocked. Explicitly reset or restore state as
needed; the current configuration does not do it automatically.

### React and browser tests

Test user-visible behavior through accessible roles, labels, and text. Cover
interactions and relevant loading, empty, success, and error states. The project
uses React Testing Library for component tests and Playwright for browser tests.
Async Server Components and actual framework navigation require browser or
appropriate Next.js integration tests, not only direct function tests.

Playwright uses Chromium and starts an isolated Next.js development server on
`127.0.0.1:3100` with `.next-playwright/` output. Existing tests intercept API
requests, so they exercise the UI and navigation but not the real backend.
Use semantic locators and wait for observable results; do not use fixed sleeps.
Test real services only when the task calls for them and the environment is safe.

### Database integration tests

Use an explicitly configured, dedicated PostgreSQL/pgvector test database when
real database behavior matters. Require a test-only connection string; never
fall back to the development or production database. Verify the target before
any writes or cleanup, isolate test records, and delete only records created by
the test. Inspect `db/schema.sql` and `lib/db.ts` before configuring a client.
Separate real-service integration tests from ordinary unit tests, and document
their setup and execution if added.

## Workflow

1. Inspect the implementation, tests, configuration, and relevant contracts.
2. Select the appropriate test level and identify meaningful cases and boundaries.
3. Write deterministic tests using real project types and behavior; mock only
   dependencies outside the scope. Restore spies, globals, timers, and resources.
4. Run the smallest relevant test command, then broader tests when appropriate.
5. Run ESLint on all created or modified test files with `--max-warnings 0`.
6. Run `npx tsc --noEmit --pretty false --incremental false` for the whole project.
7. Report commands actually run and any untested boundaries or failures.

## Commands

```bash
npm test                                      # Vitest, once
npm run test:watch                            # Vitest watch mode
npm run test:coverage                         # V8 text and HTML reports
npm test -- lib/text.test.ts                  # One Vitest file
npm test -- -t "chunks preserve"              # Tests matching a name
npx playwright install chromium               # One-time browser setup
npm run test:e2e                              # Playwright browser tests
npm run test:e2e -- tests/e2e/app.spec.ts     # One browser test file
npx eslint lib/text.test.ts --max-warnings 0  # Lint modified tests
npx tsc --noEmit --pretty false --incremental false
```

Coverage reports are generated in `coverage/`; they do not prove correctness.
The report currently targets `lib/**/*.ts` and `app/**/*.{ts,tsx}`, excluding tests.
Never report test success without running the corresponding command.
