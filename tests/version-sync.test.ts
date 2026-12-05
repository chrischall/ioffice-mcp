// Invariant: every `// x-release-please-version` annotation in src/
// must hold a version string that matches package.json's `version`.
//
// Why this exists: a recurring class of bug where a VERSION constant
// (used as the MCP server's self-reported version + as the fetchproxy
// bridge identity) drifts from package.json because release-please's
// `extra-files` registration lacks the marker — so release-please
// silently skips bumping it on each release. resy-mcp v0.2.0 and
// opentable-mcp every release since v0.9.1 hit this.
//
// This test catches it at CI time. The walk/assert logic now lives in
// `@chrischall/mcp-utils/test#versionSyncTest`; this file just points it
// at this repo's `src/` and `package.json`.
import { describe, it, expect } from 'vitest';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { versionSyncTest } from '@chrischall/mcp-utils/test';
import { VERSION } from '../src/version.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('version sync', () => {
  it('every `x-release-please-version` annotation matches package.json', () => {
    const mismatches = versionSyncTest({
      srcDir: join(ROOT, 'src'),
      pkgPath: join(ROOT, 'package.json'),
    });
    expect(mismatches, mismatches.join('\n')).toEqual([]);
  });

  it("the version the server reports is package.json's", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
    expect(VERSION).toBe(pkg.version);
  });
});
