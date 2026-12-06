import { loadRawConfig } from './config/loader.js';
import { registerCommands } from './utils/registerCommands.js';

async function main() {
  const cfg = loadRawConfig();
  const token = cfg.token as string;
  const clientId = cfg.clientId as string;
  const guildId = (cfg.testGuildId || '').trim();
  if (!token || !clientId) {
    console.error('[register] token y clientId son requeridos en src/config/config.yml');
    process.exit(1);
  }
  const params: { token: string; clientId: string; guildId?: string } = { token, clientId };
  if (guildId) params.guildId = guildId;
  await registerCommands(params);
}

main().catch((err) => {
  console.error('[register] Falló el registro de comandos:', err);
  process.exit(1);
});
