import { describe, expect, it } from "vitest";
import { missingSettings, REQUIRED_IN_PRODUCTION } from "./productionEnv.js";

const complete = Object.fromEntries(REQUIRED_IN_PRODUCTION.map((name) => [name, "x"]));

describe("missingSettings", () => {
  it("is empty when every setting is there", () => {
    expect(missingSettings(complete)).toEqual([]);
  });

  it("names every missing or blank setting, not just the first", () => {
    const env = { ...complete, GOOGLE_CLIENT_SECRET: undefined, APP_ORIGINS: "  ", TOKEN_ENCRYPTION_KEY: "" };
    expect(missingSettings(env)).toEqual(["APP_ORIGINS", "GOOGLE_CLIENT_SECRET", "TOKEN_ENCRYPTION_KEY"]);
  });

  it("needs the database, the public address and all of Google", () => {
    expect(missingSettings({})).toEqual([
      "DATABASE_URL",
      "APP_ORIGINS",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "TOKEN_ENCRYPTION_KEY",
      "GOOGLE_PICKER_API_KEY",
      "GOOGLE_PROJECT_NUMBER",
    ]);
  });
});
