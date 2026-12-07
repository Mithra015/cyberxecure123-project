/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Vite dev/preview proxy target. Defaults to http://127.0.0.1:8000. */
  readonly VITE_API_TARGET?: string
  /** Absolute backend origin used by static deployments (e.g. Vercel). */
  readonly VITE_API_BASE_URL?: string
  /** Optional explicit WebSocket origin; defaults to VITE_API_BASE_URL. */
  readonly VITE_WS_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
