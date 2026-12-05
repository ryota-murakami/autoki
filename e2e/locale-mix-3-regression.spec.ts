import { registerRegressionTests, regressionPart, test } from "./locale-regression-register";

/** Snapshot rows 2, 6, 10, ... See `locale-mix-1-regression.spec.ts`. */
test.describe.configure({ mode: "parallel" });

registerRegressionTests(regressionPart(2));
