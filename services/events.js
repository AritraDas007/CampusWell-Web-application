import { randomUUID } from 'crypto';
import { handleEvent } from './achievementsEngine.js';

/**
 * Normalise and emit an application event.
 * Expected fields:
 *   - type: string (e.g., 'mood.logged')
 *   - userId: number
 *   - props?: object
 *   - id?: string (auto if missing)
 *   - ts?: ISO string (auto if missing)
 */
export function emitEvent(evt) {
  const normalised = {
    id: evt.id ?? randomUUID(),
    ts: evt.ts ?? new Date().toISOString(),
    props: {},
    ...evt
  };

  // Fire-and-forget; any engine error should not break feature flows.
  Promise.resolve(handleEvent(normalised)).catch((err) => {
    console.error('[emitEvent] engine error:', err);
  });
}
