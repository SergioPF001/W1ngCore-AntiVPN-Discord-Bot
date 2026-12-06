import { loadRawConfig } from './config/loader.js';
import { unregisterCommands } from './utils/unregisterCommands.js';

function parseArgs(argv: string[]) {
  const args = new Set(argv);
  const isGlobal = args.has('--global');
  const guildFlagIndex = argv.findIndex((v) => v === '--guild');
  const guildFromFlag = guildFlagIndex >= 0 ? argv[guildFlagIndex + 1] : undefined;
  return { isGlobal, guildFromFlag };
}

async function main() {
  const cfg = loadRawConfig();
  const token = cfg.token as string;
  const clientId = cfg.clientId as string;
  if (!token || !clientId) {
    console.error('[unregister] token y clientId son requeridos en src/config/config.yml');
    process.exit(1);
  }

  const { isGlobal, guildFromFlag } = parseArgs(process.argv.slice(2));
  let guildId: string | undefined;
  if (isGlobal) {
    guildId = undefined;
  } else if (guildFromFlag) {
    guildId = guildFromFlag.trim();
  } else if (cfg.testGuildId && cfg.testGuildId.trim()) {
    guildId = cfg.testGuildId.trim();
  } else {
    guildId = undefined; // global por defecto si no hay testGuildId
  }

  const params: { token: string; clientId: string; guildId?: string } = { token, clientId };
  if (guildId) params.guildId = guildId;

  await unregisterCommands(params);
}

main().catch((err) => {
  console.error('[unregister] Falló al desregistrar comandos:', err);
  process.exit(1);
});
