import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		// The "obsidian" package ships types only; tests get a stand-in.
		alias: {
			obsidian: fileURLToPath(new URL("./tests/helpers/obsidian.ts", import.meta.url)),
		},
	},
});
