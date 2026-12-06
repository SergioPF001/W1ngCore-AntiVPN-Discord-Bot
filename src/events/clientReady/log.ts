import type { BotEvent } from '../../core/EventHandler.js';
import { createLogger } from '../../core/Logger.js';

const log = createLogger('event:clientReady');

export const event: BotEvent<'clientReady'> = {
  once: true,
  execute(client) {
    log.info(`Bot conectado como ${client.user?.tag}`);
  },
};
