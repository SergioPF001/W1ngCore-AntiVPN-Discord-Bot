import type { ChatInputCommandInteraction } from 'discord.js';
import type { BotEvent } from '../../core/EventHandler.js';
import { createLogger } from '../../core/Logger.js';
import type { BotClient } from '../../core/Client.js';

const log = createLogger('event:interactionCreate');

function isChatInput(i: unknown): i is ChatInputCommandInteraction {
  return !!i && typeof (i as any).isChatInputCommand === 'function' && (i as any).isChatInputCommand();
}

export const event: BotEvent<'interactionCreate'> = {
  async execute(interaction) {
    if (!isChatInput(interaction)) return;

    const client = interaction.client as BotClient;
    const cmd = client.commands.get(interaction.commandName);
    if (!cmd) return;

    try {
      await cmd.run(interaction, {});
    } catch (err) {
      log.error(`Error ejecutando /${interaction.commandName}`, err);
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp({ content: 'Ocurrió un error al ejecutar el comando.', ephemeral: true }).catch(() => {});
      } else {
        await interaction.reply({ content: 'Ocurrió un error al ejecutar el comando.', ephemeral: true }).catch(() => {});
      }
    }
  },
};
