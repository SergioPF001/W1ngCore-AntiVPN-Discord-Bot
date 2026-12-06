import type { ModalSubmitInteraction, TextBasedChannel } from 'discord.js';
import type { BotEvent } from '../../core/EventHandler.js';
import { createLogger } from '../../core/Logger.js';

const log = createLogger('event:interactionCreate:sayModal');

function isModalSubmit(i: unknown): i is ModalSubmitInteraction {
    return !!i && typeof (i as any).isModalSubmit === 'function' && (i as any).isModalSubmit();
}

export const event: BotEvent<'interactionCreate'> = {
    async execute(interaction) {
        if (!isModalSubmit(interaction)) return;
        if (interaction.customId !== 'say_modal') return;

        try {
            const messageContent = interaction.fields.getTextInputValue('message_input');

            if (!messageContent || messageContent.trim() === '') {
                await interaction.reply({ content: 'El mensaje no puede estar vacío.', ephemeral: true });
                return;
            }

            // Verificar si el canal existe y tiene el método send
            const channel = interaction.channel;
            if (channel && 'send' in channel && typeof (channel as any).send === 'function') {
                await (channel as any).send({ content: messageContent });
                await interaction.reply({ content: '¡Se ha enviado correctamente!', ephemeral: true });
            } else {
                await interaction.reply({ content: 'No se pudo enviar el mensaje en este canal.', ephemeral: true });
            }

        } catch (err) {
            log.error('Error handling say_modal', err);
            if (!interaction.replied && !interaction.deferred) {
                await interaction.reply({ content: 'Ocurrió un error al enviar el mensaje.', ephemeral: true }).catch(() => { });
            }
        }
    },
};
