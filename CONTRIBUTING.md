# Contributing to Takhti

Thank you for helping keep Indian GST & MSME tooling accurate, private, and open source.

## Principles

1. **Zero uploads, zero telemetry.** No external API calls, font CDNs, or analytics scripts.
2. **Deterministic rules only.** Every tax/reconciliation rule must be pure TypeScript in `packages/core`, carry a `TKT-*` Rule ID, cite the exact Notification / Circular / Act section, and include unit tests covering both pre- and post-change cases.
3. **Never commit real financial data.** Anonymize all fixtures with synthetic Mod-36-valid dummy GSTINs and fictional names.

## Adding a Rule or Fixing an Export Quirk

1. Check [docs/SPEC.md](docs/SPEC.md) and update the rule spec + effective date.
2. Implement cleanly in `packages/core/src/`.
3. Add regression tests in `packages/core/tests/`.
4. Run all validators:
   ```bash
   npm run check:deps
   npm --workspace=@takhti/core run build && npm --workspace=@takhti/core run test
   npm --workspace=@takhti/web run build
   npm run typecheck
   python3 apps/web/e2e/verify_all.py
   ```
5. Update [CONTEXT.md](CONTEXT.md) if a decision or snapshot date changed.
