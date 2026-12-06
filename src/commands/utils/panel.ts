import type { Command, CommandContext } from '../../types/command.js';
import { SlashCommandBuilder, ButtonStyle, PermissionFlagsBits, MessageFlags } from 'discord.js';
import { PANEL_BACKGROUND_URL, CATEGORIES_EMOJI, SUPPORT_PANEL_EMOJI, TICKET_CATEGORY_EMOJIS } from '../../config/branding.js';

function headingWithEmoji(text: string, emoji: string): string {
  const customEmoji = /<a?:[\w]+:\d+>/;
  return customEmoji.test(text) ? text.replace(customEmoji, emoji) : `${emoji} ${text}`;
}

export const command: Command = {
  meta: { name: 'panel', description: 'Muestra el panel para abrir tickets', category: 'utils' },
  build() {
    return new SlashCommandBuilder().setName('panel').setDescription('Panel de tickets').toJSON();
  },
  async run(interaction, _ctx: CommandContext) {
    const client: any = interaction.client;
    const cfg = client.container?.get?.('ticketsCfg');
    if (!cfg) {
      await interaction.reply({ content: String(cfg?.texts?.notAvailable ?? 'Sistema de tickets no configurado.'), ephemeral: true }).catch(() => {});
      return;
    }

    const channel: any = interaction.channel;
    if (!channel || !channel.isTextBased?.()) {
      await interaction.reply({ content: String(cfg?.texts?.notAvailable ?? 'No disponible.'), ephemeral: true }).catch(() => {});
      return;
    }

    // Permisos básicos
    try {
      const me = channel.guild?.members?.me ?? (await channel.guild?.members?.fetch?.(client.user?.id).catch(() => null));
      const perms = me ? channel.permissionsFor(me) : null;
      if (perms && !perms.has(PermissionFlagsBits.SendMessages)) {
        await interaction.reply({ content: 'No tengo permisos para enviar mensajes en este canal.', ephemeral: true }).catch(() => {});
        return;
      }
    } catch {}

    const categories = Array.isArray(cfg.categories) ? cfg.categories : [];
    if (categories.length === 0) {
      await interaction.reply({ content: String(cfg?.texts?.noCategories ?? 'No hay categorías configuradas.'), ephemeral: true }).catch(() => {});
      return;
    }

    await interaction.deferReply({ ephemeral: true }).catch(() => {});

    // Configuración del panel desde config
    const panelTitle = headingWithEmoji(String(cfg?.texts?.panelTitle ?? 'SUPPORT PANEL'), SUPPORT_PANEL_EMOJI);
    const panelWelcome = String(cfg?.texts?.panelWelcome ?? 'Bienvenido al sistema de tickets de **VanityMC Network**. Estamos aquí para ayudarte con cualquier consulta o problema que puedas tener.');
    const panelCategoriesTitle = headingWithEmoji(String(cfg?.texts?.panelCategoriesTitle ?? 'Available Categories'), CATEGORIES_EMOJI);
    const panelBottomText = String(cfg?.texts?.panelBottomText ?? '');
    const imageUrl = PANEL_BACKGROUND_URL;
    const accentColor = cfg?.texts?.panelAccentColor ? Number(cfg.texts.panelAccentColor) : 0x2b2d31;
    const panelFooter = cfg?.texts?.panelFooter ? String(cfg.texts.panelFooter) : '';

    try {
      // Importar builders dinámicamente
      const djs: any = await import('discord.js');
      const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, MediaGalleryBuilder } = djs;

      // Verificar que existan los builders necesarios
      if (!ContainerBuilder || !TextDisplayBuilder || !SeparatorBuilder) {
        throw new Error('ContainerBuilder v2 no está disponible en esta versión de discord.js');
      }

      // Construir el contenedor v2
      const container = new ContainerBuilder();

      // 1. Añadir imagen de cabecera usando MediaGalleryBuilder si está configurada
      if (imageUrl && imageUrl.trim() && MediaGalleryBuilder) {
        try {
          const media = new MediaGalleryBuilder().addItems([
            {
              media: {
                url: imageUrl,
              },
            },
          ]);
          container.addMediaGalleryComponents(media);
        } catch (e) {
          console.warn('[panel] No se pudo añadir imagen:', e);
        }
      }

      // 2. Añadir título principal
      container.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(panelTitle)
      );

      // 3. Añadir texto de bienvenida
      if (panelWelcome && panelWelcome.trim()) {
        container.addTextDisplayComponents(
          new TextDisplayBuilder().setContent(panelWelcome)
        );
      }

      // 4. Añadir separador antes de las categorías
      try {
        container.addSeparatorComponents(new SeparatorBuilder());
      } catch (e) {
        console.warn('[panel] No se pudo añadir separador:', e);
      }

      // 5. Añadir título de categorías
      if (panelCategoriesTitle && panelCategoriesTitle.trim()) {
        container.addTextDisplayComponents(
          new TextDisplayBuilder().setContent(panelCategoriesTitle)
        );
      }

      // 6. Añadir separador después del título de categorías
      try {
        container.addSeparatorComponents(new SeparatorBuilder());
      } catch (e) {
        console.warn('[panel] No se pudo añadir separador después del título de categorías:', e);
      }

      // 7. Añadir cada categoría como SectionBuilder con texto y botón accessory a la derecha
      const { SectionBuilder, ButtonBuilder } = djs;

      if (!SectionBuilder) {
        throw new Error('SectionBuilder no está disponible en esta versión de discord.js');
      }

      for (const cat of categories) {
        const categoryIcon = TICKET_CATEGORY_EMOJIS[cat.key];
        const emoji = categoryIcon?.mention || cat.emoji || '';
        const label = cat.label || cat.key;
        const description = cat.leftText || cat.description || `Selecciona para recibir soporte sobre ${label.toLowerCase()}.`;

        // Texto de la categoría con emoji, nombre y descripción
        const categoryText = `${emoji} **${label}**\n${description}`;

        // Crear sección con texto y botón como accessory (a la derecha)
        const section = new SectionBuilder()
          .addTextDisplayComponents(
            (textDisplay: any) => textDisplay.setContent(categoryText)
          )
          .setButtonAccessory((button: any) => {
            button
              .setCustomId(`ticket:open:${cat.key}`)
              .setLabel(cat.buttonLabel || label)
              .setStyle(cat.buttonStyle ? Number(cat.buttonStyle) : ButtonStyle.Primary);

            // Añadir emoji al botón si está configurado
            // Usar buttonEmoji si existe, si no, usar emoji como fallback
            const buttonEmojiValue = categoryIcon?.id || cat.buttonEmoji || cat.emoji;
            if (buttonEmojiValue) {
              try {
                // Si el emoji es solo números, es un emoji personalizado (necesita ID)
                // Si contiene otros caracteres, es un emoji Unicode (necesita name)
                if (/^\d+$/.test(buttonEmojiValue)) {
                  // Emoji personalizado: usar ID
                  button.setEmoji({ id: buttonEmojiValue });
                } else {
                  // Emoji Unicode: usar name
                  button.setEmoji({ name: buttonEmojiValue });
                }
              } catch (e) {
                console.warn(`[panel] No se pudo añadir emoji ${buttonEmojiValue} al botón:`, e);
              }
            }

            return button;
          });

        container.addSectionComponents(section);
      }

      // 8. Añadir separador antes del texto inferior
      if (panelBottomText && panelBottomText.trim()) {
        try {
          container.addSeparatorComponents(new SeparatorBuilder());
        } catch (e) {
          console.warn('[panel] No se pudo añadir separador inferior:', e);
        }

        container.addTextDisplayComponents(
          new TextDisplayBuilder().setContent(panelBottomText)
        );
      }

      // 9. Añadir separador después del texto inferior
      try {
        container.addSeparatorComponents(new SeparatorBuilder());
      } catch (e) {
        console.warn('[panel] No se pudo añadir separador final:', e);
      }

      // 10. Añadir pie de página si está configurado
      if (panelFooter && panelFooter.trim()) {
        container.addTextDisplayComponents(
          new TextDisplayBuilder().setContent(panelFooter)
        );
      }

      // Intentar enviar el contenedor con flags v2
      let sent: any = null;
      let lastError: any = null;

      // Intento 1: Con flags v2 al canal (prioritario)
      if ((MessageFlags as any)?.IsComponentsV2) {
        try {
          sent = await channel.send({
            components: [container],
            flags: (MessageFlags as any).IsComponentsV2
          });
        } catch (e) {
          lastError = e;
          console.warn('[panel] Intento 1 (flags v2 canal) falló:', e);
        }
      }

      // Intento 2: Sin flags al canal (fallback)
      if (!sent) {
        try {
          sent = await channel.send({ components: [container] });
        } catch (e) {
          lastError = e;
          console.warn('[panel] Intento 2 (sin flags canal) falló:', e);
        }
      }

      // Intento 3: Como followUp con flags v2
      if (!sent && (MessageFlags as any)?.IsComponentsV2) {
        try {
          sent = await interaction.followUp({
            components: [container],
            flags: (MessageFlags as any).IsComponentsV2
          });
        } catch (e) {
          lastError = e;
          console.warn('[panel] Intento 3 (flags v2 followUp) falló:', e);
        }
      }

      // Intento 4: Como followUp sin flags
      if (!sent) {
        try {
          sent = await interaction.followUp({ components: [container] });
        } catch (e) {
          lastError = e;
          console.warn('[panel] Intento 4 (sin flags followUp) falló:', e);
        }
      }

      if (!sent) {
        const errorMsg = lastError?.message || 'desconocido';
        throw new Error(`No se pudo enviar el contenedor v2. Último error: ${errorMsg}`);
      }

      await interaction.editReply({
        content: String(cfg?.texts?.sent ?? 'Panel enviado correctamente.')
      }).catch(() => {});

    } catch (e: any) {
      console.error('[panel] Error al enviar el contenedor v2:', e);
      const errorMessage = e?.message || 'Error desconocido';
      await interaction.editReply({
        content: `Error al crear el panel: ${errorMessage}\n\nAsegúrate de tener discord.js v14.16+ con soporte para ContainerBuilder v2.`
      }).catch(() => {});
    }
  },
};
