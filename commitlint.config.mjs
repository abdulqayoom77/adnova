/** @type {import('@commitlint/types').UserConfig} */
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      1,
      "always",
      [
        "web",
        "worker",
        "database",
        "config",
        "logger",
        "permissions",
        "validation",
        "storage",
        "queue",
        "shared",
        "auth",
        "organizations",
        "workspaces",
        "ci",
        "deps",
        "docs",
        "security",
      ],
    ],
    "body-max-line-length": [1, "always", 100],
  },
};
