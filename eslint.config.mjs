import obsidianmd from "eslint-plugin-obsidianmd";
import tseslint from "typescript-eslint";

export default tseslint.config(
	...obsidianmd.configs.recommended,
	{
		// Generated embedded-font data (src/fonts/*.ts) is excluded: the
		// TypeScript parser overflows on those very long string literals.
		ignores: ["main.js", "esbuild.config.mjs", "src/fonts/*.ts"],
	},
	{
		languageOptions: {
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
	}
);
