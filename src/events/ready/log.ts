import type { BotEvent } from '../../core/EventHandler.js';
import { createLogger } from '../../core/Logger.js';

const log = createLogger('event:ready');

export const event: BotEvent<'ready'> = {
  once: true,
  execute(client) {
    log.info(`Bot conectado como ${client.user?.tag}`);
  },
};
