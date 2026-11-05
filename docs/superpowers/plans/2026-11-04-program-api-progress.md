# Execution ledger — plan: 2026-11-04-program-api.md

- User approved native execution in the existing checkout, with final independent review.
- Pre-flight: Task 2 consumes the three Task 1 HTTP contracts; Task 3 documents their executed evidence. No conflicting interfaces found.
- Execution adaptation: retain this small ledger beside the plan on Windows; no automatic commits or worktree creation, as the approved plan requires preserving existing uncommitted work.
- Task 1: complete; new HTTP tests failed with missing routes before implementation. Full isolated suite now passes 36 tests (10 new program tests). Corrected permissive integer path coercion using lexical validation, verified by the previously failing invalid-path test.
- Task 2: complete; runner passed all 11 real-MySQL checks on 8.0.46. Saved report swp_program_test_80a9cdf91db642b4bc21ebc6f7434d42.json confirms fixture removed and all 11 source tables/schema unchanged.
- Task 3: complete; documentation, local Markdown path targets, whitespace and original SQL SHA-256 checked. Independent reviewer identified two Important findings and no Critical/Minor findings.
- Final: fixed extreme exponent parser failure — test_unrepresentable_decimal_and_excessive_json_nesting_return_422 RED→GREEN; suite 38/38.
- Final: fixed misleading decimal request OpenAPI — test_openapi_decimal_inputs_are_numbers_with_real_bounds RED→GREEN; suite 38/38. Removed redundant unsupported name-field schema metadata while retaining the tested trimming validator.
- Review exclusions: production authentication, retry idempotency/pagination, training quality, external writers outside the lock protocol and network/browser acceptance remain the approved non-goals/limitations. No new product decisions were made; this handoff is local demo persistence only.
- No deferred minor findings. All approved plan tasks completed; work remains uncommitted in the existing checkout as agreed. No merge/push or new feature begun.
