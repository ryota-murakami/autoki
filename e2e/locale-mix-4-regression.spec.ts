import { registerRegressionTests, regressionPart, test } from "./locale-regression-register";

/** Snapshot rows 3, 7, 11, ... See `locale-mix-1-regression.spec.ts`. */
test.describe.configure({ mode: "parallel" });

registerRegressionTests(regressionPart(3));
