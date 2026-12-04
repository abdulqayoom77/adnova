import { applyMigrationsToTestDatabase } from "@adnova/database/testing";

export default function setup(): void {
  applyMigrationsToTestDatabase();
}
