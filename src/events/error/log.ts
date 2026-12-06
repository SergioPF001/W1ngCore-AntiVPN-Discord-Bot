import type { BotEvent } from '../../core/EventHandler.js';
import { createLogger } from '../../core/Logger.js';

const log = createLogger('event:error');

export const event: BotEvent<'error'> = {
  execute(err) {
    log.error('Cliente emitió error', err);
  },
};
