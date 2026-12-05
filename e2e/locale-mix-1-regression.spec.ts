import {
  registerRegressionAllowlist,
  registerRegressionTests,
  regressionPart,
  test,
} from "./locale-regression-register";

/** Fast snapshot GETs. Paired with `locale-mix-1-stay.spec.ts` in the shard slice. */
test.describe.configure({ mode: "parallel" });

registerRegressionAllowlist();
registerRegressionTests(regressionPart(0));
