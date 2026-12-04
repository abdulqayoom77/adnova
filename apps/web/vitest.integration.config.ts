import { mergeConfig } from "vitest/config";

import { integrationTestConfig } from "../../vitest.shared";

import { webResolve } from "./vitest.config";

export default mergeConfig(
  integrationTestConfig({ globalSetup: ["./tests/integration/global-setup.ts"] }),
  { resolve: webResolve },
);
