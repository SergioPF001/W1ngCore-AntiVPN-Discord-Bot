import { GatewayIntentBits, Partials, type ClientOptions } from 'discord.js';
import { BotClient, type BotConfig } from './core/Client.js';
import { createLogger } from './core/Logger.js';
import { loadRawConfig } from './config/loader.js';
import { registerCommands } from './utils/registerCommands.js';
import { Database } from './core/Database.js';
import { TicketService } from './services/TicketService.js';
import { startPremiumRoleSync } from './services/PremiumRoleSync.js';
import { Blob as NodeBlob } from 'buffer';

// Manejar y filtrar advertencias de Node para no mostrar mensajes indeseados en consola
process.on('warning', (warning: NodeJS.ErrnoException & { name?: string; message?: string }) => {
  const msg = String(warning.message ?? '');

  // Filtrar los mensajes exactos/fragmentos que el usuario indicó
  if (
    msg.includes('The ready event has been renamed to clientReady') ||
    msg.includes('Supplying "ephemeral" for interaction response options is deprecated') ||
    msg.includes('buffer.File is an experimental feature')
  ) {
    // No imprimir nada para estas advertencias
    return;
  }

  // Para otras advertencias, imprimir con el prefijo solicitado
  const name = warning.name ?? 'Warning';
  console.warn(`[W1ngCore] ${name}: ${msg}`);
});

// Polyfill simplificado de File para compatibilidad
(() => {
  const g: any = globalThis as any;
  if (typeof g.File === 'undefined') {
    const BaseBlob = typeof g.Blob !== 'undefined' ? g.Blob : (NodeBlob as any);
    g.File = class extends BaseBlob {
      constructor(bits: any[] = [], name = 'file', options: any = {}) {
        super(bits, options);
        Object.assign(this, { name: String(name), lastModified: options?.lastModified ?? Date.now(), webkitRelativePath: '' });
      }
    };
  }
})();

const log = createLogger('index');
const raw = loadRawConfig();

if (!raw.token || raw.token === 'REEMPLAZA_CON_TU_BOT_TOKEN') {
  log.error('Debes establecer un token válido en src/config/config.yml');
  process.exit(1);
}

let intents = (raw.intents ?? ['Guilds', 'GuildMessages', 'MessageContent'])
  .map((v) => (typeof v === 'number' ? v : (GatewayIntentBits as any)[v]))
  .filter((v: any) => typeof v === 'number');

if (intents.length === 0) {
  intents = [GatewayIntentBits.Guilds];
}

let partialsList = (raw.partials ?? [])
  .map((v) => (typeof v === 'number' ? v : (Partials as any)[v]))
  .filter((v: any) => typeof v === 'number');

const options: ClientOptions = { intents };
if (partialsList.length > 0) options.partials = partialsList as Partials[];
if (raw.presence) options.presence = raw.presence as any;

const botConfig: BotConfig = {
  token: raw.token,
  intents,
  partials: partialsList,
  ...(raw.clientId ? { clientId: raw.clientId } : {}),
  ...(raw.testGuildId ? { testGuildId: raw.testGuildId } : {}),
  ...(options.presence ? { presence: options.presence } : {}),
};

async function main() {
  const shouldRegister = raw.registerOnStart !== false;
  if (shouldRegister && raw.clientId) {
    try {
      const params: { token: string; clientId: string; guildId?: string } = { token: raw.token, clientId: raw.clientId };
      if (raw.testGuildId) params.guildId = raw.testGuildId;
      await registerCommands(params);
    } catch (err) {
      log.warn('No se pudieron registrar comandos automáticamente.');
    }
  }

  const client = new BotClient(options, botConfig);

  // Configuración de tickets
  if (raw.tickets) {
    client.container.set('ticketsCfg', raw.tickets);
  }

  // Conexión a MongoDB
  if (raw.mongo?.uri && raw.mongo?.db) {
    try {
      const db = new Database();
      await db.connect(raw.mongo.uri, raw.mongo.db);
      client.container.set('db', db);
      if (raw.tickets) {
        const svc = new TicketService(db, raw.tickets);
        client.container.set('tickets', svc);
      }
      log.info('Conectado a MongoDB.');
    } catch (err: any) {
      log.error('No se pudo conectar a MongoDB. El bot continuará sin funciones de base de datos.');
    }
  }

  await client.start();
  startPremiumRoleSync(client);
}

main().catch((err) => {
  log.error('Fallo al iniciar el bot', err);
  process.exit(1);
});
