import { REST, Routes } from 'discord.js';
import { createLogger } from '../core/Logger.js';

const log = createLogger('unregisterCommands');

async function verifyApplication(rest: REST, expectedClientId: string) {
  const app = (await rest.get(Routes.oauth2CurrentApplication())) as any;
  const actualId = app?.id as string | undefined;
  if (!actualId) {
    throw new Error('No se pudo obtener la aplicación actual con el token proporcionado. Verifica el token.');
  }
  if (actualId !== expectedClientId) {
    throw new Error(
      `El clientId (${expectedClientId}) no coincide con el id de la aplicación del token (${actualId}). ` +
      'Asegúrate de usar el Application ID correcto en config.yml y el token del mismo bot.'
    );
  }
  return actualId;
}

export async function unregisterCommands(params: { token: string; clientId: string; guildId?: string }) {
  const { token, clientId, guildId } = params;
  const rest = new REST({ version: '10' }).setToken(token);

  // Verificar app/token
  const actualId = await verifyApplication(rest, clientId);
  log.info(`Aplicación verificada: ${actualId}`);

  if (guildId) {
    log.info(`Eliminando TODOS los comandos del GUILD: ${guildId}`);
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: [] });
    log.info('Comandos de guild eliminados');
  } else {
    log.info('Eliminando TODOS los comandos GLOBAL');
    await rest.put(Routes.applicationCommands(clientId), { body: [] });
    log.info('Comandos globales eliminados');
  }
}
