import { integrationTestConfig } from "../../vitest.shared";

export default integrationTestConfig({
  globalSetup: ["./tests/integration/global-setup.ts"],
});
