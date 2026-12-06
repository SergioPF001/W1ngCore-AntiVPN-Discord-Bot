import { MessageFlags } from 'discord.js';
import type { BotEvent } from '../../core/EventHandler.js';
import { buildCommunityRuleDetail } from '../../features/communityRules.js';

export const event: BotEvent<'interactionCreate'> = {
  async execute(interaction) {
    if (!interaction.isButton() || !interaction.customId.startsWith('community-rule:')) return;
    const number = Number(interaction.customId.slice('community-rule:'.length));
    const embed = buildCommunityRuleDetail(number);
    if (!embed) {
      await interaction.reply({ content: 'Regla no disponible.', flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
