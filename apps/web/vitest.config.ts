import { defineConfig } from 'vitest/config';

// tsconfig keeps JSX for Next; tests that import components need it compiled.
export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
});
