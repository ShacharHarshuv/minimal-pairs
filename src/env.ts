import { defineEnvVars } from "@sveltejs/kit/env";

export const variables = defineEnvVars({
  PUBLIC_AUDIO_BASE: {
    public: true,
    // Inlined at build time; empty falls back to same-origin /audio/*.
    static: true,
    schema: (value) => (value ?? "").trim().replace(/\/+$/, ""),
    description: "Public audio CDN base URL (R2), no trailing slash.",
  },
});
