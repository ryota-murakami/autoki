import { test } from "./fixtures/coverage";
import { registerStayTests, stayPart } from "./locale-stay-register";

/** Visitors 1, 5, 9, ... See `locale-mix-1-stay.spec.ts`. */
test.describe.configure({ mode: "parallel" });

registerStayTests(stayPart(1));
