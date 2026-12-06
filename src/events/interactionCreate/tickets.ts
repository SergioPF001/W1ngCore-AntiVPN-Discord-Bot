import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, type ButtonInteraction, type ModalSubmitInteraction, ChannelType, type TextChannel, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, type StringSelectMenuInteraction, AttachmentBuilder, ContainerBuilder, TextDisplayBuilder, FileBuilder, MessageFlags } from 'discord.js';
import type { BotClient } from '../../core/Client.js';
import type { TicketService } from '../../services/TicketService.js';
import type { TicketsCfg, RatingEmbedCfg } from '../../config/loader.js';
import type { Database } from '../../core/Database.js';
import { BRAND_IMAGE_URL } from '../../config/branding.js';

function isButton(i: any): i is ButtonInteraction { return !!i && typeof i.isButton === 'function' && i.isButton(); }
function isModal(i: any): i is ModalSubmitInteraction { return !!i && typeof i.isModalSubmit === 'function' && i.isModalSubmit(); }
function isSelect(i: any): i is StringSelectMenuInteraction { return !!i && typeof i.isStringSelectMenu === 'function' && i.isStringSelectMenu(); }

// Utilidad para obtener partes del customId de forma segura
function part(id: string, idx: number): string | null {
  const ps = id.split(':');
  return (ps[idx] ?? null) as string | null;
}

// Helper para obtener el servicio de tickets de forma segura
function getTicketService(client: BotClient): TicketService | null {
  try {
    if (!(client.container as any).has || !client.container.has('tickets')) return null;
    return client.container.get<TicketService>('tickets');
  } catch {
    return null;
  }
}

// Verificar si un usuario tiene permisos de staff
function hasStaffRole(interaction: ButtonInteraction, cfg: TicketsCfg): boolean {
  if (!interaction.guild || !interaction.member) return false;
  const memberRoles = (interaction.member as any).roles?.cache ?? (interaction.member as any).roles;
  if (!memberRoles || typeof memberRoles.has !== 'function') return false;

  return cfg.staffRoleIds.some(roleId => memberRoles.has(roleId));
}

// Verificar si un usuario puede gestionar tickets (cerrar, reabrir, eliminar)
async function canManageTicket(interaction: ButtonInteraction, cfg: TicketsCfg, ticketUserId?: string): Promise<boolean> {
  // Solo staff puede gestionar tickets
  return hasStaffRole(interaction, cfg);
}

// Clona y deshabilita únicamente el select con el customId indicado dentro de cualquier estructura de components (v1 o v2)
function cloneAndDisableSelect(components: any, targetCustomId: string): any {
  const clone = (input: any): any => {
    if (Array.isArray(input)) return input.map(clone);
    if (!input || typeof input !== 'object') return input;
    const out: any = Array.isArray(input) ? [] : { ...input };
    // Normalizar propiedades anidadas típicas
    if ('components' in input && Array.isArray((input as any).components)) {
      out.components = (input as any).components.map(clone);
    }
    if ('children' in input && Array.isArray((input as any).children)) {
      out.children = (input as any).children.map(clone);
    }
    if ('data' in input && input.data && typeof input.data === 'object') {
      out.data = clone(input.data);
    }
    // Marcar disabled en el componente objetivo
    const cid = (input as any).custom_id || (input as any).customId || (input as any).data?.custom_id || (input as any).data?.customId;
    if (cid === targetCustomId) {
      out.disabled = true;
      if (out.data && typeof out.data === 'object') out.data.disabled = true;
    }
    return out;
  };
  return clone(components);
}

// Helper robusto para deshabilitar el select del DM original conservando texto y archivos
async function disableSelectOnDm(client: BotClient, userId: string, tId: number, knownMsgId?: string): Promise<void> {
  try {
    const dmCh = await client.users.fetch(userId).then(u => u.createDM()).catch(() => null as any);
    if (!dmCh) return;
    let msg: any = null;
    if (knownMsgId) msg = await dmCh.messages.fetch(knownMsgId).catch(() => null);
    if (!msg) {
      const fetched = await dmCh.messages.fetch({ limit: 50 }).catch(() => null);
      const botId = (client as any).user?.id;
      msg = fetched ? Array.from(fetched.values()).find((m: any) => m.author?.id === botId && Array.isArray(m.components) && m.components.some((r: any) => Array.isArray(r.components) && r.components.some((c: any) => (c.customId ?? c.custom_id) === `rating:select:${tId}`))) : null;
    }
    if (!msg) return;

    const json = typeof msg.toJSON === 'function' ? msg.toJSON() : null;
    const current = json?.components ?? (Array.isArray(msg.components) ? msg.components.map((r: any) => (typeof r.toJSON === 'function' ? r.toJSON() : r)) : []);
    const updated = cloneAndDisableSelect(current, `rating:select:${tId}`);

    // Intento simple (legacy y, a veces, v2)
    const trySimple = await msg.edit({ components: updated }).catch(() => null);
    if (trySimple) return;

    // Intento con flag de v2 si está disponible
    try {
      const djs: any = await import('discord.js');
      if (djs?.MessageFlags?.IsComponentsV2) {
        await msg.edit({ components: updated, flags: djs.MessageFlags.IsComponentsV2 }).catch(() => { });
      }
    } catch { }
  } catch { }
}

// Reemplaza variables en una cadena con los valores proporcionados
function replaceVars(text: string, vars: Record<string, string>): string {
  let result = text;
  for (const [key, val] of Object.entries(vars)) {
    result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), val);
  }
  return result;
}

// Construye el embed de calificación usando la configuración
function buildRatingEmbed(embedCfg: RatingEmbedCfg | undefined, userId: string, score: number, ticketId: number, description: string, staff: string, userAvatarUrl?: string): EmbedBuilder {
  const vars: Record<string, string> = {
    user: `<@${userId}>`,
    score: String(score),
    ticket_number: String(ticketId),
    description,
    staff: staff || 'N/D',
    user_avatar: userAvatarUrl || '',
  };

  const embed = new EmbedBuilder().setThumbnail(userAvatarUrl || BRAND_IMAGE_URL);

  if (!embedCfg) {
    // Fallback si no hay configuración
    embed.setTitle('Nueva Calificación');
    embed.setDescription(description);
    embed.addFields(
      { name: 'Puntuación', value: `${score}/5`, inline: true },
      { name: 'Usuario', value: `<@${userId}>`, inline: true },
      { name: 'Ticket', value: `#${ticketId}`, inline: true },
      { name: 'Staff', value: staff || 'N/D', inline: true }
    );
    embed.setColor(0x00b894);
    return embed;
  }

  // Título
  if (embedCfg.title) {
    embed.setTitle(replaceVars(embedCfg.title, vars));
  }

  // Descripción
  if (embedCfg.description) {
    embed.setDescription(replaceVars(embedCfg.description, vars));
  }

  // Color
  if (typeof embedCfg.color === 'number') {
    embed.setColor(embedCfg.color);
  }

  // Autor
  if (embedCfg.author?.name) {
    const authorName = replaceVars(embedCfg.author.name, vars);
    const authorData: { name: string; iconURL?: string; url?: string } = { name: authorName, iconURL: BRAND_IMAGE_URL };
    if (embedCfg.author.url) {
      const url = replaceVars(embedCfg.author.url, vars);
      if (url) authorData.url = url;
    }
    embed.setAuthor(authorData);
  }

  // Imagen
  if (embedCfg.image) {
    const imgUrl = replaceVars(embedCfg.image, vars);
    if (imgUrl) embed.setImage(imgUrl);
  }

  // Footer
  if (embedCfg.footer?.text) {
    const footerText = replaceVars(embedCfg.footer.text, vars);
    const footerData: { text: string; iconURL?: string } = { text: footerText, iconURL: BRAND_IMAGE_URL };
    embed.setFooter(footerData);
  }

  // Campos (fields)
  if (Array.isArray(embedCfg.fields) && embedCfg.fields.length > 0) {
    const fields = embedCfg.fields.map((f: any) => ({
      name: replaceVars(f.name, vars),
      value: replaceVars(f.value, vars),
      inline: f.inline ?? false,
    }));
    embed.addFields(fields);
  }

  return embed;
}

// Reconstruye el contenedor v2 del DM con el select deshabilitado conservando archivo y textos; fallback a edición legacy si falla
async function rebuildRatingDmContainerDisabled(client: BotClient, tId: number, userId: string): Promise<void> {
  try {
    const db = (() => { try { return client.container.get<Database>('db'); } catch { return null as any; } })();
    const cfg = (() => { try { return client.container.get<TicketsCfg>('ticketsCfg'); } catch { return null as any; } })();
    if (!db) return;

    const ticketDoc = await db.tickets.findOne({ ticketId: tId }).catch(() => null as any);
    const dmCh = await client.users.fetch(userId).then((u: any) => u.createDM()).catch(() => null as any);
    if (!dmCh) return;

    let msg: any = null;
    const knownMsgId = ticketDoc?.ratingDmMessageId;
    if (knownMsgId) msg = await dmCh.messages.fetch(knownMsgId).catch(() => null);
    if (!msg) {
      const fetched = await dmCh.messages.fetch({ limit: 50 }).catch(() => null);
      const botId = (client as any).user?.id;
      msg = fetched ? Array.from(fetched.values()).find((m: any) => m.author?.id === botId && Array.isArray(m.components) && m.components.some((r: any) => Array.isArray(r.components) && r.components.some((c: any) => (c.customId ?? c.custom_id) === `rating:select:${tId}`))) : null;
    }
    if (!msg) return;

    const closedTsRel = ticketDoc?.closedAt ? `<t:${Math.floor(new Date(ticketDoc.closedAt).getTime() / 1000)}:R>` : 'N/D';
    const openedTsRel = ticketDoc?.openedAt ? `<t:${Math.floor(new Date(ticketDoc.openedAt).getTime() / 1000)}:R>` : 'N/D';

    // Determinar el nombre del attachment existente para referenciarlo en el FileBuilder
    const firstAtt = (msg?.attachments && typeof msg.attachments.first === 'function') ? msg.attachments.first() : null;

    // Obtener el usuario para su nickname y construir el nombre correcto del archivo
    const user = await client.users.fetch(userId).catch(() => null);
    const userNickname = user ? (user.username || user.tag || userId) : userId;
    const attachmentName: string = (firstAtt?.name) || `transcript-${userNickname}-${tId}.html`;
    const attachmentUrl: string | null = (firstAtt?.url) || null;

    // Construir el contenedor completo con todos los datos y el select deshabilitado
    const container = new ContainerBuilder();

    // Obtener textos configurables del contenedor de calificación DM
    const ratingDmCfg = cfg?.texts?.ratingDmContainer || {};
    const titleText = String(ratingDmCfg.title || '## Califica la atención');
    const ticketLineText = String(ratingDmCfg.ticketLine || 'Ticket: #{ticket_number}').replace('{ticket_number}', String(tId));
    const closedByText = String(ratingDmCfg.closedByLine || 'Cerrado por: {closed_by}').replace('{closed_by}', ticketDoc?.closedBy ? `<@${ticketDoc.closedBy}>` : 'N/D');
    const closedTimeText = String(ratingDmCfg.closedTimeLine || 'Cerrado: {closed_time}').replace('{closed_time}', closedTsRel);
    const openedTimeText = String(ratingDmCfg.openedTimeLine || 'Abierto: {opened_time}').replace('{opened_time}', openedTsRel);

    // Añadir todos los textos del ticket
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(titleText));
    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(ticketLineText),
      new TextDisplayBuilder().setContent(closedByText),
      new TextDisplayBuilder().setContent(closedTimeText),
      new TextDisplayBuilder().setContent(openedTimeText)
    );

    // Añadir el select menu DESHABILITADO
    container.addActionRowComponents((row: any) =>
      row.setComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`rating:select:${tId}`)
          .setPlaceholder(String(cfg?.texts?.ratingDmSelectPlaceholder ?? 'Elige tu calificación'))
          .setMinValues(1)
          .setMaxValues(1)
          .setDisabled(true)
          .addOptions(
            new StringSelectMenuOptionBuilder().setLabel('⭐ 1').setValue('1'),
            new StringSelectMenuOptionBuilder().setLabel('⭐⭐ 2').setValue('2'),
            new StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐ 3').setValue('3'),
            new StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐⭐ 4').setValue('4'),
            new StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐⭐⭐ 5').setValue('5')
          )
      )
    );

    // Añadir el archivo HTML del transcript
    if (attachmentUrl) {
      container.addFileComponents(new FileBuilder().setURL(attachmentUrl));
    } else {
      container.addFileComponents(new FileBuilder().setURL(`attachment://${attachmentName}`));
    }

    // Intentar editar el mensaje con el contenedor completo
    const editOptions: any = { components: [container] };
    if ((MessageFlags as any)?.IsComponentsV2) editOptions.flags = (MessageFlags as any).IsComponentsV2;

    try {
      await msg.edit(editOptions);
    } catch (err1) {
      // Intento sin flags
      try {
        await msg.edit({ components: [container] });
      } catch (err2) {
        // Último recurso: fallback a deshabilitar solo el select conservando estructura original
        await disableSelectOnDm(client, userId, tId, knownMsgId ?? undefined);
      }
    }

    // Guardar marca de tiempo
    try { await db.tickets.updateOne({ ticketId: tId }, { $set: { ratingDmSelectDisabledAt: new Date() } }); } catch { }
  } catch {
    // Último recurso: fallback a deshabilitar select in-situ
    try { await disableSelectOnDm(client, userId, tId); } catch { }
  }
}

// Control de eliminaciones pendientes para evitar duplicados por múltiples clics
const pendingDeletionTickets = new Set<number>();

// Evitar procesamiento concurrente de confirmaciones de cierre (para prevenir envíos duplicados)
const pendingCloseTickets = new Set<number>();

// Control de tickets en proceso de creación para evitar duplicados
const pendingTicketCreation = new Map<string, Promise<any>>();

// Sistema de caché para prevenir calificaciones duplicadas (CRÍTICO)
// Formato: "ticketId:userId" -> timestamp
const submittedRatings = new Map<string, number>();
const RATING_CACHE_EXPIRY_MS = 86400000; // 24 horas

function hasSubmittedRating(ticketId: number, userId: string): boolean {
  const key = `${ticketId}:${userId}`;
  const timestamp = submittedRatings.get(key);
  if (!timestamp) return false;

  // Limpiar entrada si expiró
  if (Date.now() - timestamp > RATING_CACHE_EXPIRY_MS) {
    submittedRatings.delete(key);
    return false;
  }

  return true;
}

function markRatingAsSubmitted(ticketId: number, userId: string): void {
  const key = `${ticketId}:${userId}`;
  submittedRatings.set(key, Date.now());
}

// Limpieza periódica del caché de calificaciones
setInterval(() => {
  const now = Date.now();
  for (const [key, timestamp] of submittedRatings.entries()) {
    if (now - timestamp > RATING_CACHE_EXPIRY_MS) {
      submittedRatings.delete(key);
    }
  }
}, 3600000); // Limpiar cada hora

// Sistema global de deduplicación de interacciones para prevenir procesamiento duplicado
const processedInteractions = new Map<string, number>();
const INTERACTION_EXPIRY_MS = 15000; // 15 segundos

function isInteractionProcessed(interactionId: string): boolean {
  const now = Date.now();

  // Limpiar interacciones expiradas
  for (const [id, timestamp] of processedInteractions.entries()) {
    if (now - timestamp > INTERACTION_EXPIRY_MS) {
      processedInteractions.delete(id);
    }
  }

  // Verificar si ya fue procesada
  if (processedInteractions.has(interactionId)) {
    return true;
  }

  // Marcar como procesada
  processedInteractions.set(interactionId, now);
  return false;
}

export const event = {
  async execute(interaction: any) {
    // ⚡ DEDUPLICACIÓN GLOBAL: Evitar procesar la misma interacción múltiples veces
    if (isInteractionProcessed(interaction.id)) {
      console.warn(`[tickets] Interacción duplicada detectada y descartada: ${interaction.id}`);
      return;
    }

    const client = interaction.client as BotClient;
    const cfg = client.container.get<TicketsCfg>('ticketsCfg');
    if (isButton(interaction)) {
      const id = interaction.customId as string;
      // Compatibilidad con DMs antiguos con botón
      if (id.startsWith('rating:start:')) {
        const tIdRaw = part(id, 2);
        const tId = tIdRaw ? Number(tIdRaw) : NaN;
        if (!Number.isFinite(tId)) return;
        const modal = new ModalBuilder().setCustomId(`rating:modal:${tId}:0`).setTitle(String(cfg?.texts?.ratingModalTitle ?? 'Calificación'));
        const desc = new TextInputBuilder().setCustomId('desc').setLabel(String(cfg?.texts?.ratingModalLabelDesc ?? 'Describe tu experiencia')).setStyle(TextInputStyle.Paragraph).setPlaceholder(String(cfg?.texts?.ratingModalPlaceholderDesc ?? 'Cuéntanos cómo fue tu experiencia con nuestro soporte...')).setRequired(true);
        const staff = new TextInputBuilder().setCustomId('staff').setLabel(String(cfg?.texts?.ratingModalLabelStaff ?? 'Staff que te atendió')).setStyle(TextInputStyle.Short).setPlaceholder(String(cfg?.texts?.ratingModalPlaceholderStaff ?? 'Nombre del staff que te ayudó')).setRequired(true);
        modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(desc), new ActionRowBuilder<TextInputBuilder>().addComponents(staff));
        await interaction.showModal(modal);
        return;
      }
      if (id.startsWith('ticket:open:')) {
        const guild = interaction.guild;
        if (!guild) return;
        const key = part(id, 2);
        if (!key) {
          await interaction.reply({ content: String(cfg?.texts?.notAvailable ?? 'No disponible.'), ephemeral: true }).catch(() => { });
          return;
        }
        const svc = getTicketService(client);
        if (!svc || !cfg) {
          await interaction.reply({ content: String(cfg?.texts?.notAvailable ?? 'No disponible.'), ephemeral: true }).catch(() => { });
          return;
        }

        // ⚡ RESPONDER INMEDIATAMENTE para evitar timeout (antes de cualquier operación lenta)
        await interaction.deferReply({ ephemeral: true }).catch(() => { });

        // Clave única para prevenir duplicados: usuario + servidor + categoría
        const lockKey = `${guild.id}:${interaction.user.id}:${key}`;

        // Si ya hay una creación en proceso para este usuario+categoría, esperar a que termine
        if (pendingTicketCreation.has(lockKey)) {
          try {
            const existingPromise = pendingTicketCreation.get(lockKey);
            const result = await existingPromise;
            if (result && result.channel) {
              const msg = String(cfg.texts?.openSuccess ?? 'Tu ticket ha sido abierto: {channel}').replace('{channel}', `<#${result.channel.id}>`);
              await interaction.editReply({ content: msg }).catch(() => { });
            } else {
              await interaction.editReply({ content: String(cfg?.texts?.notAvailable ?? 'No disponible.') }).catch(() => { });
            }
          } catch {
            await interaction.editReply({ content: String(cfg?.texts?.error ?? 'Error.') }).catch(() => { });
          }
          return;
        }

        // Crear una promesa para la creación del ticket y almacenarla
        const creationPromise = (async () => {
          try {
            // Verificar si el usuario puede abrir un ticket
            const canOpen = await svc.canOpenTicket(guild.id, interaction.user.id);
            if (!canOpen) {
              return null;
            }

            // Crear el ticket
            const res = await svc.openTicket(guild, interaction.user, key);
            return res;
          } catch (err) {
            console.error('[tickets] Error creando ticket:', err);
            return null;
          } finally {
            // Limpiar el lock después de un breve delay para evitar race conditions
            setTimeout(() => {
              pendingTicketCreation.delete(lockKey);
            }, 2000);
          }
        })();

        // Registrar la promesa para que otros clics la reutilicen
        pendingTicketCreation.set(lockKey, creationPromise);

        // Esperar el resultado
        const res = await creationPromise;

        if (!res) {
          const canOpen = await svc.canOpenTicket(guild.id, interaction.user.id);
          if (!canOpen) {
            const maxTicketsMsg = String(cfg.texts?.maxTicketsReached ?? 'Ya tienes el máximo de tickets abiertos permitidos. Cierra uno antes de abrir otro.');
            await interaction.editReply({ content: maxTicketsMsg }).catch(() => { });
          } else {
            await interaction.editReply({ content: String(cfg?.texts?.notAvailable ?? 'No disponible.') }).catch(() => { });
          }
          return;
        }

        const msg = String(cfg.texts?.openSuccess ?? 'Tu ticket ha sido abierto: {channel}').replace('{channel}', `<#${res.channel.id}>`);
        await interaction.editReply({ content: msg }).catch(() => { });
        return;
      }
      if (id.startsWith('ticket:close:')) {
        const tIdRaw = part(id, 2);
        const tId = tIdRaw ? Number(tIdRaw) : NaN;
        if (!Number.isFinite(tId)) {
          await interaction.reply({ content: String(cfg?.texts?.error ?? 'Error.'), ephemeral: true }).catch(() => { });
          return;
        }

        // Verificar permisos antes de permitir cerrar el ticket - SOLO STAFF
        const svc = getTicketService(client);
        if (!svc) {
          await interaction.reply({ content: String(cfg?.texts?.error ?? 'Error.'), ephemeral: true }).catch(() => { });
          return;
        }

        const ticketDoc = await svc.getByTicketId(tId);
        const ticketUserId = ticketDoc?.userId;

        const hasPermission = await canManageTicket(interaction, cfg, ticketUserId);
        if (!hasPermission) {
          await interaction.reply({
            content: String(cfg?.texts?.noPermission ?? 'No tienes permisos para realizar esta acción.'),
            ephemeral: true
          }).catch(() => { });
          return;
        }

        // Ack inmediato para evitar timeout y mostrar progreso
        await interaction.deferUpdate().catch(() => { });
        const processingMsg = String(cfg?.texts?.processing ?? 'Procesando...');
        await interaction.followUp({ content: processingMsg, ephemeral: true }).catch(() => { });

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`ticket:confirmClose:yes:${tId}`).setLabel(cfg?.texts?.buttons?.confirmYes ?? 'Sí').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId(`ticket:confirmClose:no:${tId}`).setLabel(cfg?.texts?.buttons?.confirmNo ?? 'No').setStyle(ButtonStyle.Secondary)
        );
        const embed = new EmbedBuilder().setTitle(cfg?.texts?.closeConfirmTitle ?? 'Confirmación').setDescription(cfg?.texts?.closeConfirmDesc ?? '¿Cerrar ticket?').setColor(0xffa500).setThumbnail(BRAND_IMAGE_URL);
        // Enviar confirmación como nuevo mensaje
        await interaction.followUp({ embeds: [embed], components: [row] }).catch(() => { });
        return;
      }
      if (id.startsWith('ticket:confirmClose:')) {
        const ans = part(id, 2);
        const tIdStr = part(id, 3);
        if (!ans || !tIdStr) return;
        const tId = Number(tIdStr);
        if (!interaction.guild || !Number.isFinite(tId)) return;
        const svc = getTicketService(client);
        const channel = interaction.channel as TextChannel | null;
        if (!svc || !cfg || !channel || channel.type !== ChannelType.GuildText) return;

        // Evitar procesamiento concurrente para el mismo ticket
        if (pendingCloseTickets.has(tId)) {
          // Ya se está procesando - silenciar interacción duplicada
          await interaction.deferUpdate().catch(() => { });
          return;
        }

        // Marcar inmediatamente como en progreso ANTES de cualquier operación asíncrona
        pendingCloseTickets.add(tId);

        try {
          // Deshabilitar botones INMEDIATAMENTE para evitar doble clic
          await interaction.deferUpdate().catch(() => { });

          const disabledRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId(`ticket:confirmClose:yes:${tId}`).setLabel(cfg?.texts?.buttons?.confirmYes ?? 'Sí').setStyle(ButtonStyle.Danger).setDisabled(true),
            new ButtonBuilder().setCustomId(`ticket:confirmClose:no:${tId}`).setLabel(cfg?.texts?.buttons?.confirmNo ?? 'No').setStyle(ButtonStyle.Secondary).setDisabled(true)
          );
          await interaction.message.edit({ components: [disabledRow] }).catch(() => { });

          // Procesar respuesta
          if (ans === 'yes') {
            // Mover a cerrado
            await svc.moveToClosed(channel, tId, interaction.user.id);

            // Publicar panel admin UNA SOLA VEZ
            const adminRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
              new ButtonBuilder().setCustomId(`ticket:admin:transcript:${tId}`).setLabel(cfg.texts?.buttons?.adminTranscript ?? 'Transcript').setStyle(ButtonStyle.Primary),
              new ButtonBuilder().setCustomId(`ticket:admin:reopen:${tId}`).setLabel(cfg.texts?.buttons?.adminReopen ?? 'Reabrir').setStyle(ButtonStyle.Success),
              new ButtonBuilder().setCustomId(`ticket:admin:delete:${tId}`).setLabel(cfg.texts?.buttons?.adminDelete ?? 'Borrar').setStyle(ButtonStyle.Danger)
            );
            const adminEmbed = new EmbedBuilder()
              .setTitle(cfg.texts?.adminPanelTitle ?? 'Panel')
              .setDescription(cfg.texts?.adminPanelDesc ?? 'Acciones')
              .setColor(0x2b2d31)
              .setThumbnail(BRAND_IMAGE_URL);

            await channel.send({ embeds: [adminEmbed], components: [adminRow] }).catch(() => { });

            // Generar y enviar transcript por DM UNA SOLA VEZ
            try {
              const mod = await import('discord-html-transcripts').catch(() => null as any);
              if (mod && mod.createTranscript && mod.ExportReturnType) {
                const buffer = await mod.createTranscript(channel as any, { limit: -1, returnType: mod.ExportReturnType.Buffer });

                const db = client.container.get<Database>('db');
                const ticketDoc = await db.tickets.findOne({ ticketId: tId }).catch(() => null as any);
                const userId = ticketDoc?.userId;

                if (userId) {
                  const djs: any = await import('discord.js');
                  const hasV2 = !!(djs?.ContainerBuilder && djs?.TextDisplayBuilder && djs?.FileBuilder);
                  const dmCh = await client.users.fetch(userId).then((u: any) => u.createDM()).catch(() => null as any);

                  if (dmCh) {
                    const closedTsRel = ticketDoc?.closedAt ? `<t:${Math.floor(new Date(ticketDoc.closedAt).getTime() / 1000)}:R>` : 'N/D';
                    const openedTsRel = ticketDoc?.openedAt ? `<t:${Math.floor(new Date(ticketDoc.openedAt).getTime() / 1000)}:R>` : 'N/D';

                    // Obtener el usuario para su nickname
                    const user = await client.users.fetch(userId).catch(() => null);
                    const userNickname = user ? (user.username || user.tag || userId) : userId;
                    const attachmentName = `transcript-${userNickname}-${tId}.html`;
                    const attach = new AttachmentBuilder(buffer, { name: attachmentName });

                    let sentMsg: any;
                    if (hasV2) {
                      // Obtener textos configurables del contenedor de calificación DM
                      const ratingDmCfg = cfg?.texts?.ratingDmContainer || {};
                      const titleText = String(ratingDmCfg.title || '## Califica la atención');
                      const ticketLineText = String(ratingDmCfg.ticketLine || 'Ticket: #{ticket_number}').replace('{ticket_number}', String(tId));
                      const closedByText = String(ratingDmCfg.closedByLine || 'Cerrado por: {closed_by}').replace('{closed_by}', ticketDoc?.closedBy ? `<@${ticketDoc.closedBy}>` : 'N/D');
                      const closedTimeText = String(ratingDmCfg.closedTimeLine || 'Cerrado: {closed_time}').replace('{closed_time}', closedTsRel);
                      const openedTimeText = String(ratingDmCfg.openedTimeLine || 'Abierto: {opened_time}').replace('{opened_time}', openedTsRel);

                      const container = new djs.ContainerBuilder();
                      container.addTextDisplayComponents((td: any) => td.setContent(titleText));
                      container.addTextDisplayComponents(
                        (td: any) => td.setContent(ticketLineText),
                        (td: any) => td.setContent(closedByText),
                        (td: any) => td.setContent(closedTimeText),
                        (td: any) => td.setContent(openedTimeText)
                      );
                      container.addActionRowComponents((row: any) =>
                        row.setComponents(
                          new djs.StringSelectMenuBuilder()
                            .setCustomId(`rating:select:${tId}`)
                            .setPlaceholder(String(cfg.texts?.ratingDmSelectPlaceholder ?? 'Elige tu calificación'))
                            .setMinValues(1)
                            .setMaxValues(1)
                            .setDisabled(false)
                            .addOptions(
                              new djs.StringSelectMenuOptionBuilder().setLabel('⭐ 1').setValue('1'),
                              new djs.StringSelectMenuOptionBuilder().setLabel('⭐⭐ 2').setValue('2'),
                              new djs.StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐ 3').setValue('3'),
                              new djs.StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐⭐ 4').setValue('4'),
                              new djs.StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐⭐⭐ 5').setValue('5')
                            )
                        )
                      );
                      container.addFileComponents(new djs.FileBuilder().setURL(`attachment://${attachmentName}`));

                      const options: any = { components: [container], files: [attach] };
                      if (djs?.MessageFlags?.IsComponentsV2) options.flags = djs.MessageFlags.IsComponentsV2;

                      try {
                        sentMsg = await dmCh.send(options);
                      } catch {
                        sentMsg = await dmCh.send({ components: [container], files: [attach] }).catch(() => null);
                      }
                    }

                    if (!sentMsg) {
                      // Fallback legacy
                      const select = new StringSelectMenuBuilder()
                        .setCustomId(`rating:select:${tId}`)
                        .setPlaceholder(String(cfg.texts?.ratingDmSelectPlaceholder ?? 'Elige tu calificación'))
                        .addOptions(
                          new StringSelectMenuOptionBuilder().setLabel('⭐ 1').setValue('1'),
                          new StringSelectMenuOptionBuilder().setLabel('⭐⭐ 2').setValue('2'),
                          new StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐ 3').setValue('3'),
                          new StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐⭐ 4').setValue('4'),
                          new StringSelectMenuOptionBuilder().setLabel('⭐⭐⭐⭐⭐ 5').setValue('5')
                        );
                      const rows = [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select)];
                      const content = [
                        'Califica la atención',
                        `Ticket: #${tId}`,
                        `Cerrado por: ${ticketDoc?.closedBy ? `<@${ticketDoc.closedBy}>` : 'N/D'}`,
                        `Cerrado: ${closedTsRel}`,
                        `Abierto: ${openedTsRel}`
                      ].join('\n');
                      sentMsg = await dmCh.send({ content, components: rows, files: [attach] }).catch(() => null);
                    }

                    if (sentMsg) {
                      await db.tickets.updateOne({ ticketId: tId }, { $set: { ratingDmMessageId: String(sentMsg.id), ratingDmSentAt: new Date() } }).catch(() => { });
                    }
                  }
                }
              }
            } catch (err) {
              console.error(`[tickets] Error enviando DM de calificación para ticket #${tId}:`, err);
            }
          }
        } catch (err) {
          console.error(`[tickets] Error procesando cierre del ticket #${tId}:`, err);
        } finally {
          // Limpiar flag SIEMPRE para permitir futuras acciones
          pendingCloseTickets.delete(tId);
        }
        return;
      }
      if (id.startsWith('ticket:admin:transcript:')) {
        const tIdRaw = part(id, 3);
        const tId = tIdRaw ? Number(tIdRaw) : NaN;
        const ch = interaction.channel as TextChannel | null;
        if (!cfg || !ch || ch.type !== ChannelType.GuildText || !Number.isFinite(tId)) return;

        // Verificar permisos antes de generar transcript
        const svc = getTicketService(client);
        if (!svc) return;

        const ticketDoc = await svc.getByTicketId(tId);
        const ticketUserId = ticketDoc?.userId;

        const hasPermission = await canManageTicket(interaction, cfg, ticketUserId);
        if (!hasPermission) {
          await interaction.reply({
            content: String(cfg?.texts?.noPermission ?? 'No tienes permisos para realizar esta acción.'),
            ephemeral: true
          }).catch(() => { });
          return;
        }

        await interaction.deferReply({ ephemeral: true }).catch(() => { });
        try {
          const mod = await import('discord-html-transcripts').catch((e) => { console.error('[tickets] No se pudo cargar discord-html-transcripts:', e); return null as any; });
          const doc = svc ? await svc.getByTicketId(tId) : null;
          const target = await client.channels.fetch(cfg.transcriptsChannelId).catch(() => null) as any;
          if (!target || !target.isTextBased()) { await interaction.editReply({ content: String(cfg.texts?.error ?? 'Error.') }).catch(() => { }); return; }

          // Nombre de adjunto seguro para evitar errores de referencia
          const attachmentName = `transcript-${tId}.html`;

          if (!mod || !mod.createTranscript || !mod.ExportReturnType) { await interaction.editReply({ content: String(cfg.texts?.error ?? 'Error.') }).catch(() => { }); return; }
          // Generar Buffer y construir AttachmentBuilder con el nombre EXACTO
          const buffer = await mod.createTranscript(ch as any, { limit: -1, returnType: mod.ExportReturnType.Buffer });
          const attach = new AttachmentBuilder(buffer, { name: attachmentName });

          // Enviar al canal de transcripts SOLO como Container v2
          const djs: any = await import('discord.js');
          const hasV2 = !!(djs?.ContainerBuilder && djs?.TextDisplayBuilder && djs?.SeparatorBuilder && djs?.FileBuilder);
          if (!hasV2) { await interaction.editReply({ content: String(cfg.texts?.error ?? 'Error.') }).catch(() => { }); return; }

          const container = new djs.ContainerBuilder();
          const uId = doc?.userId;
          const cBy = doc?.closedBy;
          const closedAtDate = doc && doc.closedAt ? new Date(doc.closedAt) : null;
          const cAtStr = closedAtDate ? `<t:${Math.floor(closedAtDate.getTime() / 1000)}:F>` : 'N/D';

          // Obtener textos configurables del contenedor de transcripts
          const transcriptCfg = cfg?.texts?.transcriptContainer || {};
          const titleText = String(transcriptCfg.title || '## Transcript del ticket #{ticket_number}').replace('{ticket_number}', String(tId));
          const numberLineText = String(transcriptCfg.numberLine || 'Número: #{ticket_number}').replace('{ticket_number}', String(tId));
          const createdByText = String(transcriptCfg.createdByLine || 'Creado por: {created_by}').replace('{created_by}', uId ? `<@${uId}>` : 'N/D');
          const closedByText = String(transcriptCfg.closedByLine || 'Cerrado por: {closed_by}').replace('{closed_by}', cBy ? `<@${cBy}>` : 'N/D');
          const closedDateText = String(transcriptCfg.closedDateLine || 'Fecha de cierre: {closed_date}').replace('{closed_date}', cAtStr);

          const lines: string[] = [titleText, numberLineText, createdByText, closedByText, closedDateText];
          for (const l of lines) container.addTextDisplayComponents(new djs.TextDisplayBuilder().setContent(l));
          container.addSeparatorComponents(new djs.SeparatorBuilder());
          container.addFileComponents(new djs.FileBuilder().setURL(`attachment://${attachmentName}`));
          const options: any = { components: [container], files: [attach] };
          if (djs?.MessageFlags?.IsComponentsV2) options.flags = djs.MessageFlags.IsComponentsV2;
          const sent = await target.send(options);
          const att = sent.attachments.find((a: any) => a.name === attachmentName) ?? sent.attachments.first();
          const finalUrl = att?.url ? String(att.url) : null;

          // Ya no se envía DM aquí. Opcional: guardar URL en DB para referencia
          try {
            if (finalUrl) {
              const db = client.container.get<Database>('db');
              await db.tickets.updateOne({ ticketId: tId }, { $set: { transcriptUrl: finalUrl } });
            }
          } catch { }

          await interaction.editReply({ content: String(cfg.texts?.sent ?? 'Enviado.') }).catch(() => { });
        } catch (e) {
          console.error('[tickets] Error generando transcript:', e);
          await interaction.editReply({ content: String(cfg.texts?.error ?? 'Error.') }).catch(() => { });
        }
        return;
      }
      if (id.startsWith('ticket:admin:reopen:')) {
        const tIdRaw = part(id, 3);
        const tId = tIdRaw ? Number(tIdRaw) : NaN;
        const svc = getTicketService(client);
        const channel = interaction.channel as TextChannel | null;
        if (!svc || !channel || channel.type !== ChannelType.GuildText || !Number.isFinite(tId)) return;

        // Verificar permisos antes de reabrir el ticket
        const ticketDoc = await svc.getByTicketId(tId);
        const ticketUserId = ticketDoc?.userId;

        const hasPermission = await canManageTicket(interaction, cfg, ticketUserId);
        if (!hasPermission) {
          await interaction.reply({
            content: String(cfg?.texts?.noPermission ?? 'No tienes permisos para realizar esta acción.'),
            ephemeral: true
          }).catch(() => { });
          return;
        }

        // Responder INMEDIATAMENTE
        await interaction.deferUpdate().catch(() => { });

        // Ejecutar en background
        setImmediate(async () => {
          try {
            await svc.moveToOpen(channel, tId);
            await interaction.message.delete().catch(() => { });
            await interaction.followUp({ content: String(cfg.texts?.reopened ?? 'Reabierto.'), ephemeral: true }).catch(() => { });
          } catch (err) {
            await interaction.followUp({ content: String(cfg.texts?.error ?? 'Error.'), ephemeral: true }).catch(() => { });
          }
        });
        return;
      }
      if (id.startsWith('ticket:admin:delete:')) {
        const channel = interaction.channel as TextChannel | null;
        if (!channel || channel.type !== ChannelType.GuildText) return;

        const tIdRaw = part(id, 3);
        const tId = tIdRaw ? Number(tIdRaw) : NaN;

        // Verificar permisos antes de eliminar el ticket
        const svc = getTicketService(client);
        if (svc && Number.isFinite(tId)) {
          const ticketDoc = await svc.getByTicketId(tId);
          const ticketUserId = ticketDoc?.userId;

          const hasPermission = await canManageTicket(interaction, cfg, ticketUserId);
          if (!hasPermission) {
            await interaction.reply({
              content: String(cfg?.texts?.noPermission ?? 'No tienes permisos para realizar esta acción.'),
              ephemeral: true
            }).catch(() => { });
            return;
          }
        }

        // Responder INMEDIATAMENTE
        await interaction.deferUpdate().catch(() => { });

        // Deshabilitar TODOS los botones del panel de administración
        try {
          const disabledAdminRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder().setCustomId(`ticket:admin:transcript:${tId}`).setLabel(cfg?.texts?.buttons?.adminTranscript ?? 'Transcript').setStyle(ButtonStyle.Primary).setDisabled(true),
            new ButtonBuilder().setCustomId(`ticket:admin:reopen:${tId}`).setLabel(cfg?.texts?.buttons?.adminReopen ?? 'Reabrir').setStyle(ButtonStyle.Success).setDisabled(true),
            new ButtonBuilder().setCustomId(`ticket:admin:delete:${tId}`).setLabel(cfg?.texts?.buttons?.adminDelete ?? 'Borrar').setStyle(ButtonStyle.Danger).setDisabled(true)
          );
          await interaction.message.edit({ components: [disabledAdminRow] }).catch(() => { });
        } catch { }

        // Tiempo de espera de 10 segundos antes de eliminar
        const deleteDelay = 10000; // 10 segundos
        const ts = Math.floor(Date.now() / 1000) + Math.floor(deleteDelay / 1000);
        const template = String(cfg?.texts?.deleteCountdown ?? 'El canal será borrado {relative}');
        const content = template.replace('{relative}', `<t:${ts}:R>`);
        await interaction.followUp({ content, ephemeral: false }).catch(() => { });

        const db = (() => { try { return (interaction.client as BotClient).container.get<Database>('db'); } catch { return null; } })();

        // Evitar duplicados por doble clic
        const canSchedule = Number.isFinite(tId) ? !pendingDeletionTickets.has(tId) : true;
        if (Number.isFinite(tId)) pendingDeletionTickets.add(tId);
        if (canSchedule) {
          // Ejecutar eliminación con 10 segundos de delay y reintentos más agresivos
          await scheduleTicketDeletion(client, channel.id, Number.isFinite(tId) ? tId : null, db, deleteDelay, 3);
        }
        return;
      }
    }
    else if (isSelect(interaction)) {
      const id = interaction.customId as string;
      if (id.startsWith('rating:select:')) {
        const tIdRaw = part(id, 2);
        const tId = tIdRaw ? Number(tIdRaw) : NaN;
        const value = Array.isArray((interaction as any).values) && (interaction as any).values[0] ? Number((interaction as any).values[0]) : NaN;
        if (!Number.isFinite(tId) || !Number.isFinite(value)) return;

        // ⚡ VERIFICACIÓN CRÍTICA: Prevenir múltiples calificaciones con caché en memoria
        if (hasSubmittedRating(tId, interaction.user.id)) {
          await interaction.reply({ content: 'You have already submitted a rating for this ticket.', ephemeral: true }).catch(() => { });
          return;
        }

        // Abrir modal para descripción y staff; score viene del select
        const modal = new ModalBuilder().setCustomId(`rating:modal:${tId}:${value}`).setTitle(String(cfg?.texts?.ratingModalTitle ?? 'Calificación'));
        const desc = new TextInputBuilder().setCustomId('desc').setLabel(String(cfg?.texts?.ratingModalLabelDesc ?? 'Describe tu experiencia')).setStyle(TextInputStyle.Paragraph).setPlaceholder(String(cfg?.texts?.ratingModalPlaceholderDesc ?? 'Cuéntanos cómo fue tu experiencia con nuestro soporte...')).setRequired(true);
        const staff = new TextInputBuilder().setCustomId('staff').setLabel(String(cfg?.texts?.ratingModalLabelStaff ?? 'Staff que te atendió')).setStyle(TextInputStyle.Short).setPlaceholder(String(cfg?.texts?.ratingModalPlaceholderStaff ?? 'Nombre del staff que te ayudó')).setRequired(true);
        modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(desc), new ActionRowBuilder<TextInputBuilder>().addComponents(staff));
        await interaction.showModal(modal);
        return;
      }
    }
    else if (isModal(interaction)) {
      if (interaction.customId.startsWith('rating:modal:')) {
        const parts = (interaction.customId as string).split(':');
        const tIdStr = parts[2] ?? null;
        const scoreStr = parts[3] ?? '0';
        if (!tIdStr) return;
        const tId = Number(tIdStr);
        const scoreFromSelect = Number(scoreStr);
        // Defer inmediatamente para evitar fallos; en DMs no usar ephemeral
        const isGuild = !!interaction.guildId;
        await interaction.deferReply(isGuild ? { ephemeral: true } : {}).catch(() => { });

        if (!cfg) {
          await interaction.editReply({ content: 'No disponible.' }).catch(() => { });
          return;
        }

        // ⚡ VERIFICACIÓN CRÍTICA: Segunda capa de protección contra duplicados
        if (hasSubmittedRating(tId, interaction.user.id)) {
          await interaction.editReply({ content: 'You have already submitted a rating for this ticket.' }).catch(() => { });
          return;
        }

        // ⚡ MARCAR INMEDIATAMENTE como enviado ANTES de cualquier operación
        markRatingAsSubmitted(tId, interaction.user.id);

        const desc = interaction.fields.getTextInputValue('desc');
        const staff = interaction.fields.getTextInputValue('staff');
        const score = Number.isFinite(scoreFromSelect) && scoreFromSelect > 0 ? scoreFromSelect : 0;

        // Publicar calificación en el canal configurado
        const channel = await client.channels.fetch(cfg.ratingsChannelId).catch(() => null) as any;
        if (channel && channel.isTextBased()) {
          // Obtener el avatar del usuario que calificó
          const userAvatarUrl = interaction.user.displayAvatarURL({ size: 256 });
          // Construir embed usando configuración
          const ratingEmbedCfg = cfg.texts?.ratingEmbed;
          const embed = buildRatingEmbed(ratingEmbedCfg, interaction.user.id, score, tId, desc, staff, userAvatarUrl);
          await channel.send({ embeds: [embed] });
        }

        // ⚡ DESHABILITAR EL SELECTOR CON MÚLTIPLES INTENTOS (CRÍTICO)
        const disableAttempts = 3;
        let disableSuccess = false;

        for (let attempt = 0; attempt < disableAttempts && !disableSuccess; attempt++) {
          try {
            if (attempt > 0) {
              console.log(`[tickets] Reintentando deshabilitar selector de calificación (intento ${attempt + 1}/${disableAttempts}) para ticket #${tId}`);
              await new Promise(resolve => setTimeout(resolve, 1000)); // Esperar 1s entre intentos
            }

            await rebuildRatingDmContainerDisabled(client, tId, interaction.user.id);
            disableSuccess = true;
            console.log(`[tickets] Selector de calificación deshabilitado exitosamente para ticket #${tId}`);
          } catch (err) {
            console.error(`[tickets] Error al deshabilitar selector (intento ${attempt + 1}):`, err);

            if (attempt === disableAttempts - 1) {
              // Último intento fallido, usar fallback simple
              try {
                const db = (() => { try { return client.container.get<Database>('db'); } catch { return null; } })();
                if (db) {
                  const doc = await db.tickets.findOne({ ticketId: tId }).catch(() => null);
                  await disableSelectOnDm(client, interaction.user.id, tId, (doc as any)?.ratingDmMessageId);
                  disableSuccess = true;
                  console.log(`[tickets] Selector deshabilitado con método fallback para ticket #${tId}`);
                }
              } catch (fallbackErr) {
                console.error(`[tickets] Error crítico: No se pudo deshabilitar el selector para ticket #${tId}. El caché en memoria previene duplicados.`, fallbackErr);
              }
            }
          }
        }

        await interaction.editReply({ content: String(cfg.texts?.ratingSubmitted ?? 'Gracias') }).catch(() => { });
        return;
      }
    }
  },
};


// Programa la eliminación del canal del ticket con reintentos tras el delay inicial
async function scheduleTicketDeletion(client: BotClient, channelId: string, tId: number | null, db: Database | null, delayMs = 10_000, maxRetries = 3): Promise<void> {
  const attemptDelete = async (tryIdx: number): Promise<void> => {
    try {
      const ch: any = await client.channels.fetch(channelId).catch(() => null);
      if (!ch) {
        // Ya no existe, considerar como completado
        if (db && typeof tId === 'number' && Number.isFinite(tId)) {
          try { await db.tickets.deleteOne({ ticketId: tId }); } catch { }
        }
        if (typeof tId === 'number' && Number.isFinite(tId)) pendingDeletionTickets.delete(tId);
        return;
      }
      // Intentar borrar canal de forma más agresiva
      await ch.delete().catch((err: any) => {
        console.error(`[tickets] Error al eliminar canal ${channelId} (intento ${tryIdx + 1}):`, err);
        throw new Error('delete_failed');
      });
      // Borrar de DB si corresponde (best-effort)
      if (db && typeof tId === 'number' && Number.isFinite(tId)) {
        try { await db.tickets.deleteOne({ ticketId: tId }); } catch { }
      }
      if (typeof tId === 'number' && Number.isFinite(tId)) pendingDeletionTickets.delete(tId);
      console.log(`[tickets] Canal ${channelId} eliminado exitosamente (ticket #${tId})`);
    } catch {
      if (tryIdx < maxRetries) {
        // Reducir tiempo entre reintentos de 3s a 1.5s para ser más agresivo
        const retryDelay = 1500; // 1.5 segundos
        console.log(`[tickets] Reintentando eliminar canal ${channelId} en ${retryDelay}ms (intento ${tryIdx + 2}/${maxRetries + 1})`);
        setTimeout(() => { attemptDelete(tryIdx + 1); }, retryDelay);
      } else {
        console.error(`[tickets] No se pudo eliminar el canal ${channelId} después de ${maxRetries + 1} intentos`);
        if (typeof tId === 'number' && Number.isFinite(tId)) pendingDeletionTickets.delete(tId);
      }
    }
  };

  // Programar el primer intento después del delay especificado
  setTimeout(() => {
    console.log(`[tickets] Iniciando eliminación del canal ${channelId} (ticket #${tId})`);
    attemptDelete(0);
  }, delayMs);
}
