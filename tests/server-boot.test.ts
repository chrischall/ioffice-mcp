// The built artifacts boot and answer tools/list with no credentials: the npm
// bin with node_modules, and dist/bundle.js copied alone (no node_modules), the
// way an .mcpb host runs it. The deferred-config-error pattern in client.ts
// exists so this install-time probe succeeds; this is the test that it does.
import { join } from 'node:path';
import { defineServerBootSuite } from '@chrischall/mcp-utils/test';

defineServerBootSuite({
  root: join(import.meta.dirname, '..'),
  minTools: 50,
  mustInclude: ['io_healthcheck', 'io_list_reservations', 'io_list_mail'],
  blankEnv: ['IOFFICE_HOST', 'IOFFICE_TOKEN', 'IOFFICE_USERNAME', 'IOFFICE_PASSWORD'],
});
