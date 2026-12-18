// Settings a deployed server can't run without (#80). In dev a missing Google key just turns that
// feature off; in production that would be a broken deploy that looks fine, so startup stops instead.
export const REQUIRED_IN_PRODUCTION = [
  "DATABASE_URL",
  "APP_ORIGINS",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "TOKEN_ENCRYPTION_KEY",
  "GOOGLE_PICKER_API_KEY",
  "GOOGLE_PROJECT_NUMBER",
] as const;

export function missingSettings(env: NodeJS.ProcessEnv): string[] {
  return REQUIRED_IN_PRODUCTION.filter((name) => !env[name]?.trim());
}

// Runs on import. index.ts imports this before anything that reads a setting, so a deploy with
// several missing names them all at once, rather than failing on the first module that needs one.
if (process.env.NODE_ENV === "production") {
  const missing = missingSettings(process.env);
  if (missing.length > 0) {
    console.error(`Missing settings: ${missing.join(", ")}. Set them in the host's environment (see docs/deploy.md).`);
    process.exit(1);
  }
}
