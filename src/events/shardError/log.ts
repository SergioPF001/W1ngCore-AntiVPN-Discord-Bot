import type { BotEvent } from '../../core/EventHandler.js';
import { createLogger } from '../../core/Logger.js';

const log = createLogger('event:shardError');

export const event: BotEvent<'shardError'> = {
  execute(err) {
    log.error('Shard error', err);
  },
};
