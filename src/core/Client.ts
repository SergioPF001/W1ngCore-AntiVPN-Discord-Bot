import { Client, type ClientOptions } from 'discord.js';
import { CommandHandler } from './CommandHandler.js';
import { EventHandler } from './EventHandler.js';
import { Container } from './Container.js';
import { createLogger } from './Logger.js';

export interface BotConfig {
  token: string;
  clientId?: string;
  testGuildId?: string;
  intents: number[];
  partials?: number[];
  presence?: ClientOptions['presence'];
}

export class BotClient extends Client {
  public readonly commands: CommandHandler;
  public readonly events: EventHandler;
  public readonly container: Container;
  public readonly logger = createLogger('BotClient');
  public readonly config: BotConfig;

  constructor(options: ClientOptions, config: BotConfig) {
    super(options);
    this.config = config;
    this.container = new Container();
    this.commands = new CommandHandler();
    this.events = new EventHandler(this);
  }

  async init() {
    await this.commands.loadAll();
    await this.events.loadAll();
  }

  private async delay(ms: number) { return new Promise((res) => setTimeout(res, ms)); }

  async start() {
    await this.init();
    const maxAttempts = 3; // Reducido de 5 a 3 para inicio más rápido
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        if (attempt > 1) {
          this.logger.info(`Reintentando login (${attempt}/${maxAttempts})...`);
        }
        await this.login(this.config.token);
        this.logger.info('Bot conectado exitosamente.');
        return;
      } catch (err: any) {
        const code = err?.code || err?.name || '';
        const msg = String(err?.message || err);
        const transient = /timeout|etimedout|econnreset|enotfound/i.test(code + ' ' + msg);

        if (!transient || attempt === maxAttempts) {
          this.logger.error(`Error al conectar: ${msg}`);
          throw err;
        }

        const backoff = 1000 * attempt; // Backoff lineal más rápido: 1s, 2s, 3s
        this.logger.warn(`Reintentando en ${backoff / 1000}s...`);
        await this.delay(backoff);
      }
    }
  }
}
