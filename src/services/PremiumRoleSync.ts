import { Events } from 'discord.js';
import type { BotClient } from '../core/Client.js';

type Entitlement = { user_id: string; paid: boolean };
type Snapshot = { guild_id: string; role_id: string; members: Entitlement[] };

/** Reconciles the bot-owned premium role with the panel's current paid plans.
 * The panel never receives the bot token; the bot only needs a read-only,
 * shared-secret snapshot. Inactive links remain in that snapshot for removal.
 */
export function startPremiumRoleSync(client: BotClient): void {
  const endpoint = process.env.W1NGCORE_SYNC_URL;
  const secret = process.env.W1NGCORE_SYNC_SECRET;
  const guildId = process.env.W1NGCORE_SYNC_GUILD_ID;
  const roleId = process.env.W1NGCORE_SYNC_ROLE_ID;
  if (!endpoint && !secret && !guildId && !roleId) return;
  if (!endpoint || !secret || !guildId || !roleId || secret.length < 32 || !/^https:\/\//.test(endpoint)) {
    client.logger.error('Configuración de sincronización premium incompleta.');
    return;
  }

  let busy = false;
  const sync = async () => {
    if (busy || !client.isReady()) return;
    busy = true;
    try {
      const response = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${secret}`, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`El panel respondió ${response.status}`);
      const snapshot = await response.json() as Snapshot;
      if (snapshot.guild_id !== guildId || snapshot.role_id !== roleId || !Array.isArray(snapshot.members)) {
        throw new Error('La configuración del servidor o rol no coincide con el panel.');
      }
      const guild = await client.guilds.fetch(guildId);
      const role = await guild.roles.fetch(roleId);
      const self = await guild.members.fetchMe();
      if (!role || !self.permissions.has('ManageRoles') || self.roles.highest.position <= role.position) {
        throw new Error('El bot necesita Gestionar roles y un rol superior al rol premium.');
      }
      let changed = 0;
      for (const entry of snapshot.members) {
        if (!/^\d{15,22}$/.test(entry.user_id) || typeof entry.paid !== 'boolean') continue;
        try {
          const member = await guild.members.fetch({ user: entry.user_id, force: true });
          const hasRole = member.roles.cache.has(roleId);
          if (entry.paid && !hasRole) {
            await member.roles.add(roleId, 'Suscripción W1ngCore activa');
            changed++;
          } else if (!entry.paid && hasRole) {
            await member.roles.remove(roleId, 'Suscripción W1ngCore finalizada o cuenta desvinculada');
            changed++;
          }
        } catch (error: any) {
          // A linked account may not be in the guild yet. It is retried next cycle.
          if (error?.code !== 10007 && error?.code !== 10013) {
            client.logger.warn(`No se pudo sincronizar el rol de ${entry.user_id}: ${String(error?.message ?? error)}`);
          }
        }
      }
      if (changed > 0) client.logger.info(`Roles premium actualizados: ${changed}.`);
    } catch (error: any) {
      client.logger.warn(`Sincronización premium pendiente: ${String(error?.message ?? error)}`);
    } finally {
      busy = false;
    }
  };
  if (client.isReady()) void sync();
  else client.once(Events.ClientReady, () => { void sync(); });
  setInterval(() => { void sync(); }, 60000).unref();
}
