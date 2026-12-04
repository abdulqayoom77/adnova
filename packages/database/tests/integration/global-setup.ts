import { applyMigrationsToTestDatabase } from "../../src/testing";

export default function setup(): void {
  applyMigrationsToTestDatabase();
}
