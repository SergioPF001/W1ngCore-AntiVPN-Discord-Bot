import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import type { Command } from '../../types/command.js';
import { buildCommunityRulesPanel } from '../../features/communityRules.js';

export const command: Command = {
  meta: { name: 'rules', description: 'Post the community rules panel', category: 'utils' },
  build() {
    return new SlashCommandBuilder()
      .setName('rules')
      .setDescription('Post the community rules panel')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .toJSON();
  },
  async run(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await interaction.reply({ content: 'You need permission to manage this server.', flags: MessageFlags.Ephemeral });
      return;
    }
    const channel = interaction.channel;
    if (!channel?.isTextBased() || !('send' in channel)) {
      await interaction.reply({ content: 'The rules panel cannot be posted in this channel.', flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const message = await channel.send(buildCommunityRulesPanel());
    await interaction.editReply({ content: `Rules panel posted: ${message.url}` });
  },
};
