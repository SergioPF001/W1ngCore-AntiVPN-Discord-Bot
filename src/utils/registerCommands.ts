import { REST, Routes, type RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { createLogger } from '../core/Logger.js';

const log = createLogger('registerCommands');

async function loadCommandsFrom(dir: string): Promise<RESTPostAPIChatInputApplicationCommandsJSONBody[]> {
  const out: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [];
  const categories = await readdir(dir, { withFileTypes: true });
  for (const cat of categories) {
    if (!cat.isDirectory()) continue;
    const catDir = path.resolve(dir, cat.name);
    const files = await readdir(catDir, { withFileTypes: true });
    for (const f of files) {
      if (!f.isFile()) continue;
      if (!f.name.endsWith('.js') && !f.name.endsWith('.ts')) continue;
      if (f.name.endsWith('.d.ts')) continue;
      const full = path.resolve(catDir, f.name);
      const mod = await import(pathToFileURL(full).href);
      const cmd = (mod.default ?? mod.command) as { build?: () => RESTPostAPIChatInputApplicationCommandsJSONBody };
      if (!cmd?.build) continue;
      out.push(cmd.build());
    }
  }
  return out;
}

function isTransientNetworkError(err: any): boolean {
  const code = (err && (err.code || err.name)) ? String(err.code || err.name) : '';
  const msg = (err && err.message) ? String(err.message) : '';
  return (
    /ETIMEDOUT|ECONNRESET|EAI_AGAIN|ENOTFOUND|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT/i.test(code) ||
    /timeout|timed out|connect ECONNRESET|socket hang up|network error/i.test(msg)
  );
}

async function withRetry<T>(fn: () => Promise<T>, ctx: string, maxAttempts = 4, baseDelayMs = 1500): Promise<T> {
  let lastErr: any = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (attempt > 1) log.warn(`[retry] ${ctx}: intento ${attempt}/${maxAttempts}`);
      const res = await fn();
      if (attempt > 1) log.info(`[retry] ${ctx}: éxito en intento ${attempt}`);
      return res;
    } catch (err: any) {
      lastErr = err;
      if (attempt >= maxAttempts || !isTransientNetworkError(err)) {
        break;
      }
      const backoff = baseDelayMs * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, backoff));
    }
  }
  throw lastErr;
}

async function verifyApplication(rest: REST, expectedClientId: string) {
  const app = (await withRetry(() => rest.get(Routes.oauth2CurrentApplication()) as any, 'oauth2CurrentApplication')) as any;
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

export async function registerCommands(params: { token: string; clientId: string; guildId?: string }) {
  const { token, clientId, guildId } = params;
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const base = path.resolve(__dirname, '../commands');
  const body = await loadCommandsFrom(base);
  const rest = new REST({ version: '10' }).setToken(token);

  // Verificar que el token corresponde a la app esperada
  const actualId = await verifyApplication(rest, clientId);
  log.info(`Aplicación verificada: ${actualId}`);

  const ctx = guildId ? `applicationGuildCommands(${clientId}, ${guildId})` : `applicationCommands(${clientId})`;
  const route = guildId ? Routes.applicationGuildCommands(clientId, guildId) : Routes.applicationCommands(clientId);
  const scope = guildId ? `GUILD: ${guildId}` : 'GLOBAL';

  if (guildId && guildId === clientId) {
    log.warn('guildId es igual a clientId. Esto suele indicar que configuraste mal los IDs. Corrige config.yml.');
  }
  log.info(`Registrando ${body.length} comandos (${scope})`);

  try {
    await withRetry(() => rest.put(route as any, { body }) as any, `PUT ${ctx}`);
  } catch (err: any) {
    const code = err?.code || err?.name || 'UNKNOWN';
    log.warn(`Fallo registrando comandos (${scope}). Código=${code}.`);
    if (isTransientNetworkError(err)) {
      log.warn('Parece un error transitorio de red (timeout/resolve). Sugerencias:');
      log.warn(' - Reintenta más tarde; Cloudflare/ISP puede estar limitando momentáneamente.');
      log.warn(' - Configura DNS en config.yml -> network.dnsServers: ["1.1.1.1", "8.8.8.8"]');
      log.warn(' - Fuerza IPv4 (ya aplicado en index con dns.setDefaultResultOrder("ipv4first"))');
      log.warn(' - Verifica cortafuegos/proxy que no bloqueen https hacia discord.com');
    } else {
      log.warn('No es un error de red transitorio. Revisa clientId/token/testGuildId, permisos, o errores de API.');
    }
    throw err;
  }

  log.info('Registro de comandos completado');
}
