import { defineFleetConfig } from '@chrischall/mcp-utils/test/vitest';

// 100% v8 coverage over src/**/*.ts minus the stdio entry src/index.ts, and the
// fleet excludes (.claude/** worktrees among them).
export default defineFleetConfig({ coverage100: true });
