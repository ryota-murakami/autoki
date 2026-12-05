import { registerRegressionTests, regressionPart, test } from "./locale-regression-register";

/** Snapshot rows 1, 5, 9, ... See `locale-mix-1-regression.spec.ts`. */
test.describe.configure({ mode: "parallel" });

registerRegressionTests(regressionPart(1));
