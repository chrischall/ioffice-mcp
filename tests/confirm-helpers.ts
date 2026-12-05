import type { McpServer } from '@modelcontextprotocol/server';
import { callConfirmed, createTestHarness, type TestHarness } from '@chrischall/mcp-utils/test';

type Args = Record<string, unknown>;

/**
 * Per-call harnesses over the real MCP RPC path for one registrar: `call` makes a
 * single call (phase 1 for a gated write), `callConfirmed` completes the token flow
 * with the mcp-utils test kit's `callConfirmed` (which throws when phase 1 did not
 * stop at confirmation-required). Results are loosely typed so assertions can index
 * into `content[0].text`.
 */
export function toolCallers(register: (server: McpServer) => void) {
  const run =
    (fn: (h: TestHarness, name: string, args: Args) => Promise<unknown>) =>
    async (name: string, args: Args = {}): Promise<any> => {
      const h = await createTestHarness(register);
      try {
        return await fn(h, name, args);
      } finally {
        await h.close();
      }
    };
  return {
    call: run((h, name, args) => h.callTool(name, args)),
    callConfirmed: run(callConfirmed),
  };
}
