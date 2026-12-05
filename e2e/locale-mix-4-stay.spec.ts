import { test } from "./fixtures/coverage";
import { registerStayTests, stayPart } from "./locale-stay-register";

/** Visitors 3, 7, 11, ... See `locale-mix-1-stay.spec.ts`. */
test.describe.configure({ mode: "parallel" });

registerStayTests(stayPart(3));
