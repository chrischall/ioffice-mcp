import type { McpServer } from '@modelcontextprotocol/server';
import type { IOfficeClient } from '../src/client.js';
import { registerBuildingTools } from '../src/tools/buildings.js';
import { registerFloorTools } from '../src/tools/floors.js';
import { registerSpaceTools } from '../src/tools/spaces.js';
import { registerUserTools } from '../src/tools/users.js';
import { registerReservationTools } from '../src/tools/reservations.js';
import { registerVisitorTools } from '../src/tools/visitors.js';
import { registerMaintenanceTools } from '../src/tools/maintenance.js';
import { registerMailTools } from '../src/tools/mail.js';
import { registerMoveTools } from '../src/tools/moves.js';
import { registerHealthcheckTools } from '../src/tools/health.js';

/** Every registrar `src/index.ts` hands to `runMcp`, in the same order. */
export const REGISTRARS = [
  registerBuildingTools,
  registerFloorTools,
  registerSpaceTools,
  registerUserTools,
  registerReservationTools,
  registerVisitorTools,
  registerMaintenanceTools,
  registerMailTools,
  registerMoveTools,
  registerHealthcheckTools,
] as const;

/** One registrar that registers the whole served tool set against `client`. */
export function registerAll(client: IOfficeClient) {
  return (server: McpServer): void => {
    for (const register of REGISTRARS) register(server, client);
  };
}
