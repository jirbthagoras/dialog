/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** True when the request carries a valid signed admin session cookie. */
    isAdmin: boolean;
  }
}

interface ImportMetaEnv {
  readonly ADMIN_PASSWORD_HASH: string;
  readonly SESSION_SECRET: string;
  readonly DATA_DIR?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
