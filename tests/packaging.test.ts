// The publish-time invariants that otherwise only fail once a tag exists:
// package.json `files`/`bin`, plugin.json `mcpServers`, `.mcp.json` launching
// through npx, server.json's 100-char description and schema date, the mcpb
// manifest schema, the manifest's tool roster, and every version-bearing file
// registered with release-please. The rules are the mcp-utils test kit's.
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import {
  checkManifestRoster,
  checkPackaging,
  checkReleaseFiles,
  listRegisteredTools,
} from '@chrischall/mcp-utils/test';
import type { IOfficeClient } from '../src/client.js';
import { registerAll } from './_registry.js';

const root = join(import.meta.dirname, '..');

describe('packaging', () => {
  it('package.json, plugin, .mcp.json, server.json and manifest.json are publishable', () => {
    expect(checkPackaging({ root })).toEqual([]);
  });

  it('manifest.json lists exactly the served tools', async () => {
    const registered = await listRegisteredTools(
      registerAll({ request: async () => undefined } as unknown as IOfficeClient),
    );
    expect(checkManifestRoster({ root, registered })).toEqual([]);
  });

  it('every version-bearing file is registered with release-please', () => {
    expect(checkReleaseFiles({ root, versionFiles: ['src/version.ts'] })).toEqual([]);
  });
});
