# Contract: the journey registry

Every acceptance scenario in [spec.md](../spec.md) is one end-to-end checkpoint (FR-270), and the
registry is how a run proves that each one ran.

## Ids and titles

- An id is `<prefix>-NN` from the spec's journey inventory (36 journeys, 730 ids). A scenario that
  cites two ids is two tests.
- A test's title starts with its id: `test("pro-19: <what it proves>", …)`. One test, one id.
- Journeys live in `e2e/journeys/<journey>.journey.spec.ts`, one file per prefix, sharing page
  objects in `e2e/page-objects/` and fixtures in `e2e/fixtures/`.
- The first recruit's ids ("was C1") appear only in the spec; tests carry the new ids.

## `e2e/coverage.json`

```json
{
  "version": 2,
  "journeys": {
    "pro": {
      "file": "e2e/journeys/pro.journey.spec.ts",
      "routes": [
        "/platform/[tenantKey]/prospects",
        "/platform/[tenantKey]/prospects/[id]"
      ],
      "checkpoints": {
        "pro-01": "Prospects lists the platform's count, 50 a page"
      }
    }
  }
}
```

A checkpoint only a shell test can prove (the native shells, US26) is registered as
`{ "description": "…", "proof": "scripts/shell-test.sh" }` instead of a test: that file names the
id at the step that proves it, so a run's output says what passed. It never also heads a Playwright
test and is never `"pending"`.

## The check (`pnpm e2e:coverage`, the rebuilt CRM's checker)

Runs in `pnpm test` and before a push. It fails when:

- an id in spec.md is not registered, or a registered id is not in spec.md
- a registered id has no test with that title, or a test's id is not registered
- an id appears twice
- a journey's routes are not in the spec's route inventory, or an inventory route has no journey
- the density falls below six checkpoints per 1,000 lines of app code
- the line reach (the share of the app's lines in files the journeys' pages import) falls below
  95 % (constitution VI)
- with `--no-regress`, the count of checkpoints falls against the pull request's base

## In every journey

- axe-core on every page a test visits; a WCAG 2.1 AA violation fails it (a11y-12).
- A console error on a page fails it (con-01).
- Records a test makes are `E2E`-prefixed and swept after the run (FR-271).
- The run's name, build, browser and counts go in the hand-over (constitution VI).
