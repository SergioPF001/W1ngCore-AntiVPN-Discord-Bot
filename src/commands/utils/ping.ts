import type { Command, CommandContext } from '../../types/command.js';
import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';

export const command: Command = {
  meta: {
    name: 'ping',
    description: 'Responde con Pong! y latencia',
    category: 'utils',
  },
  build() {
    return new SlashCommandBuilder().setName('ping').setDescription('Pong!').toJSON();
  },
  async run(interaction: ChatInputCommandInteraction, _ctx: CommandContext) {
    // Reconocer rápido para evitar timeouts del REST
    const started = Date.now();
    try {
      await interaction.deferReply();
    } catch (e) {
      // Si defer falla (por timing), intentar respuesta directa como fallback
      try {
        await interaction.reply({ content: 'Pong!' });
      } catch {}
      return;
    }

    const apiLatency = Date.now() - started;
    const wsLatency = Math.round(interaction.client.ws.ping);

    const content = `Pong! WS: ${wsLatency}ms, API: ~${apiLatency}ms`;
    try {
      await interaction.editReply(content);
    } catch {
      // Fallback por si edit falla
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp({ content }).catch(() => {});
      } else {
        await interaction.reply({ content }).catch(() => {});
      }
    }
  },
};
