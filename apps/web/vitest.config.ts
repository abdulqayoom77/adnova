import path from "node:path";
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { mergeConfig } from "vitest/config";

import { unitTestConfig } from "../../vitest.shared";

const here = path.dirname(fileURLToPath(import.meta.url));

export const webResolve = {
  alias: {
    "@": path.join(here, "src"),
    // `server-only` throws outside React Server Components; tests run server code directly.
    "server-only": path.join(here, "tests/support/empty-module.ts"),
  },
};

export default mergeConfig(unitTestConfig({ setupFiles: ["./tests/support/setup-dom.ts"] }), {
  plugins: [react()],
  resolve: webResolve,
});
