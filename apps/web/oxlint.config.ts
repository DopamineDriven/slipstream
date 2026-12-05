import { defineConfig } from "oxlint";
import { next } from "@slipstream/oxlint";

export default defineConfig({ ...next("apps/web/") });
