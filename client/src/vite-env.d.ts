/// <reference types="vite/client" />

// Build-time settings (Vite only exposes names starting with VITE_). Public: they end up in the app's code.
interface ImportMetaEnv {
  readonly VITE_TEMPLATE_SHEET_URL?: string // the template sheet new users copy (#81, docs/deploy.md)
}
