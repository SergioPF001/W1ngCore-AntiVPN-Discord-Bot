import type { Guild, TextChannel, User } from 'discord.js';
import { ChannelType, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, type OverwriteResolvable } from 'discord.js';
import type { TicketsCfg, TicketEmbedCfg } from '../config/loader.js';
import { BRAND_IMAGE_URL } from '../config/branding.js';
import { Database, type TicketDoc } from '../core/Database.js';

export class TicketService {
  constructor(private db: Database, private cfg: TicketsCfg) {}

  private mentionRoles(ids: string[]) {
    return ids.filter(Boolean).map((id) => `<@&${id}>`).join(' ');
  }

  // Reemplaza variables en una cadena con los valores del ticket
  private replaceVars(text: string, vars: Record<string, string>): string {
    let result = text;
    for (const [key, val] of Object.entries(vars)) {
      result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), val);
    }
    return result;
  }

  // Construye el embed inicial del ticket usando la configuración
  private buildTicketEmbed(embedCfg: TicketEmbedCfg | undefined, opener: User, category: string, ticketNumber: number): EmbedBuilder {
    const now = Math.floor(Date.now() / 1000);

    const vars: Record<string, string> = {
      user: `<@${opener.id}>`,
      category,
      ticket_number: String(ticketNumber),
      time_relative: `<t:${now}:R>`,
      time_absolute: `<t:${now}:F>`,
    };

    const embed = new EmbedBuilder().setThumbnail(BRAND_IMAGE_URL);

    if (!embedCfg) {
      // Fallback si no hay configuración
      embed.setTitle('Ticket');
      embed.setDescription(`${vars.user} abrió un ticket en ${vars.category}`);
      embed.addFields(
        { name: 'Ticket', value: `#${ticketNumber}`, inline: true },
        { name: 'Abierto', value: vars.time_relative ?? `<t:${now}:R>`, inline: true }
      );
      embed.setColor(0x2b2d31);
      return embed;
    }

    // Título
    if (embedCfg.title) {
      embed.setTitle(this.replaceVars(embedCfg.title, vars));
    }

    // Descripción
    if (embedCfg.description) {
      embed.setDescription(this.replaceVars(embedCfg.description, vars));
    }

    // Color
    if (typeof embedCfg.color === 'number') {
      embed.setColor(embedCfg.color);
    }

    // Autor
    if (embedCfg.author?.name) {
      const authorName = this.replaceVars(embedCfg.author.name, vars);
      const authorData: { name: string; iconURL?: string; url?: string } = { name: authorName, iconURL: BRAND_IMAGE_URL };
      if (embedCfg.author.url) {
        const url = this.replaceVars(embedCfg.author.url, vars);
        if (url) authorData.url = url;
      }
      embed.setAuthor(authorData);
    }

    // Imagen
    if (embedCfg.image) {
      const imgUrl = this.replaceVars(embedCfg.image, vars);
      if (imgUrl) embed.setImage(imgUrl);
    }

    // Footer
    if (embedCfg.footer?.text) {
      const footerText = this.replaceVars(embedCfg.footer.text, vars);
      const footerData: { text: string; iconURL?: string } = { text: footerText, iconURL: BRAND_IMAGE_URL };
      embed.setFooter(footerData);
    }

    // Campos (fields)
    if (Array.isArray(embedCfg.fields) && embedCfg.fields.length > 0) {
      const fields = embedCfg.fields.map((f) => ({
        name: this.replaceVars(f.name, vars),
        value: this.replaceVars(f.value, vars),
        inline: f.inline ?? false,
      }));
      embed.addFields(fields);
    }

    return embed;
  }

  async getByTicketId(ticketId: number) {
    return this.db.tickets.findOne({ ticketId });
  }

  async hasOpenTicket(guildId: string, userId: string) {
    const existing = await this.db.tickets.findOne({ guildId, userId, status: 'open' });
    return existing ?? null;
  }

  /**
   * Cuenta cuántos tickets abiertos tiene un usuario en un servidor
   */
  async countOpenTickets(guildId: string, userId: string): Promise<number> {
    return await this.db.tickets.countDocuments({ guildId, userId, status: 'open' });
  }

  /**
   * Verifica si el usuario puede abrir un nuevo ticket según el límite configurado
   * @returns true si puede abrir un ticket, false si alcanzó el límite
   */
  async canOpenTicket(guildId: string, userId: string): Promise<boolean> {
    const maxTickets = this.cfg.maxOpenTicketsPerUser ?? 0;

    // Si el límite es 0, significa sin límite
    if (maxTickets === 0) return true;

    const currentCount = await this.countOpenTickets(guildId, userId);
    return currentCount < maxTickets;
  }

  async openTicket(guild: Guild, opener: User, categoryKey: string): Promise<{ channel: TextChannel; doc: TicketDoc } | null> {
    const cat = (this.cfg.categories || []).find((c) => c.key === categoryKey);
    if (!cat) return null;

    // Verificar si el usuario puede abrir un nuevo ticket según el límite configurado
    const canOpen = await this.canOpenTicket(guild.id, opener.id);
    if (!canOpen) {
      return null;
    }

    const overwrites: OverwriteResolvable[] = [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: opener.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks] },
      ...this.cfg.staffRoleIds.filter(Boolean).map((id) => ({ id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] })),
    ];

    // Reintentos por si hay colisión de ticketId (race conditions)
    for (let attempt = 0; attempt < 3; attempt++) {
      const seq = await this.db.nextSequence('ticket');
      const slug = (s: string) => s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9-_]/g, '-')
        .replace(/-+/g, '-')
        .toLowerCase();
      const catSlug = slug(cat.label || cat.key);
      const safeName = slug(opener.username);
      const name = `${catSlug}-${safeName}-${seq}`;

      const channel = (await guild.channels.create({
        name,
        type: ChannelType.GuildText,
        parent: this.cfg.openCategoryId || null,
        permissionOverwrites: overwrites,
      })) as TextChannel;

      const doc: TicketDoc = {
        ticketId: seq,
        guildId: guild.id,
        channelId: channel.id,
        userId: opener.id,
        categoryKey,
        status: 'open',
        openedAt: new Date(),
      };
      try {
        await this.db.tickets.insertOne(doc);
      } catch (err: any) {
        // Si falla por duplicado, reintentar con otra secuencia
        const isDup = err && (err.code === 11000 || /duplicate key/i.test(String(err?.message)));
        if (isDup) {
          await channel.delete().catch(() => {});
          if (attempt < 2) continue;
        }
        throw err;
      }

      const staffPing = this.mentionRoles(this.cfg.staffRoleIds);

      // Construir embed usando configuración
      const embedCfg = (this.cfg.texts?.ticketEmbed as TicketEmbedCfg | undefined);
      const embed = this.buildTicketEmbed(embedCfg, opener, cat.label, seq);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`ticket:close:${seq}`).setLabel(this.cfg.texts?.buttons?.close ?? 'Cerrar').setStyle(ButtonStyle.Danger)
      );

      const payload: any = { embeds: [embed], components: [row] };
      if (staffPing) payload.content = staffPing;
      await channel.send(payload);

      return { channel, doc };
    }

    return null;
  }

  async moveToClosed(channel: TextChannel, ticketId: number, closedBy: string) {
    const doc = await this.getByTicketId(ticketId);
    if (doc) {
      await channel.permissionOverwrites.edit(doc.userId, { ViewChannel: false }).catch(() => {});
    }
    if (this.cfg.closedCategoryId) await channel.setParent(this.cfg.closedCategoryId).catch(() => {});
    await this.db.tickets.updateOne({ ticketId }, { $set: { status: 'closed', closedBy, closedAt: new Date() } });
  }

  async moveToOpen(channel: TextChannel, ticketId: number) {
    const doc = await this.getByTicketId(ticketId);
    if (doc) {
      await channel.permissionOverwrites.edit(doc.userId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true }).catch(() => {});
    }
    if (this.cfg.openCategoryId) await channel.setParent(this.cfg.openCategoryId).catch(() => {});
    await this.db.tickets.updateOne({ ticketId }, { $set: { status: 'open' }, $unset: { closedBy: true, closedAt: true } });
  }
}
