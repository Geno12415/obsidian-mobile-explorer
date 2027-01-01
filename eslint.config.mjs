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
		// Integration tests and their Obsidian stand-in reach into private
		// state and fake app objects, so ESLint skips them (tsc still checks them).
		ignores: ["tests/helpers/**", "tests/*Integration.test.ts"],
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
