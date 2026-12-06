import type { BotEvent } from '../../core/EventHandler.js';
import { createLogger } from '../../core/Logger.js';

const log = createLogger('event:warn');

export const event: BotEvent<'warn'> = {
  execute(msg) {
    log.warn(String(msg));
  },
};
