import type { ChatInputCommandInteraction, PermissionResolvable, RESTPostAPIChatInputApplicationCommandsJSONBody } from 'discord.js';

export type CommandCategory = 'music' | 'moderation' | 'economy' | 'utils' | 'general';

export interface CommandContext {
  // Puedes extender este contexto con más dependencias/servicios si lo deseas
}

export interface CommandMeta {
  name: string;
  description: string;
  category?: CommandCategory;
  defaultMemberPermissions?: PermissionResolvable;
  dmPermission?: boolean;
  cooldownMs?: number;
}

export interface Command {
  meta: CommandMeta;
  // Datos para registrar el slash command
  build(): RESTPostAPIChatInputApplicationCommandsJSONBody;
  // Lógica cuando se ejecuta el comando
  run(interaction: ChatInputCommandInteraction, ctx: CommandContext): Promise<void> | void;
}

export type CommandMap = Map<string, Command>;
