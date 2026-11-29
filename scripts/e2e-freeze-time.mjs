/**
 * Freeze `Date` for the visual-regression server.
 *
 * `scripts/e2e-server.mjs` loads this with `--import` only when
 * `E2E_FREEZE_TIME=1`. Playwright's clock fixes the browser; this fixes
 * server components that call `new Date()` while rendering. Timers still
 * run, so requests do not hang. The instant matches `e2e/visual/clock.ts`.
 */
const FIXED_MS = Date.parse("2026-11-15T00:00:00.000Z");
const NativeDate = globalThis.Date;

class FrozenDate extends NativeDate {
  constructor(...args) {
    if (args.length === 0) {
      super(FIXED_MS);
      return;
    }
    super(...args);
  }

  static now() {
    return FIXED_MS;
  }

  static parse(value) {
    return NativeDate.parse(value);
  }

  static UTC(...args) {
    return NativeDate.UTC(...args);
  }
}

globalThis.Date = FrozenDate;
