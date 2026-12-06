import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import type { Command } from '../../types/command.js';
import { buildCommunityRulesPanel } from '../../features/communityRules.js';

export const command: Command = {
  meta: { name: 'rules', description: 'Publica el panel de reglas de la comunidad', category: 'utils' },
  build() {
    return new SlashCommandBuilder()
      .setName('rules')
      .setDescription('Publica el panel de reglas de la comunidad')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .toJSON();
  },
  async run(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ content: 'Necesitas permiso para administrar el servidor.', flags: MessageFlags.Ephemeral });
      return;
    }
    const channel = interaction.channel;
    if (!channel?.isTextBased() || !('send' in channel)) {
      await interaction.reply({ content: 'No se puede publicar el panel en este canal.', flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const message = await channel.send(buildCommunityRulesPanel());
    await interaction.editReply({ content: `Panel de reglas publicado: ${message.url}` });
  },
};
