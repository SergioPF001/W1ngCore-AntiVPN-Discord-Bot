import type { Command, CommandContext } from '../../types/command.js';
import { SlashCommandBuilder, type ChatInputCommandInteraction, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } from 'discord.js';

export const command: Command = {
    meta: {
        name: 'say',
        description: 'Envía un mensaje a través del bot',
        category: 'utils',
    },
    build() {
        return new SlashCommandBuilder()
            .setName('say')
            .setDescription('Envía un mensaje como el bot usando un modal')
            .toJSON();
    },
    async run(interaction: ChatInputCommandInteraction, _ctx: CommandContext) {
        const modal = new ModalBuilder()
            .setCustomId('say_modal')
            .setTitle('Mensaje del Bot');

        const messageInput = new TextInputBuilder()
            .setCustomId('message_input')
            .setLabel('¿Qué quieres que diga?')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setPlaceholder('Escribe tu mensaje aquí (soporta Markdown)...');

        const row = new ActionRowBuilder<TextInputBuilder>().addComponents(messageInput);
        modal.addComponents(row);

        await interaction.showModal(modal);
    },
};
