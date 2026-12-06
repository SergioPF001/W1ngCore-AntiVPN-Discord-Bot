import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import type { ClientEvents } from 'discord.js';
import type { BotClient } from './Client.js';
import { createLogger } from './Logger.js';

export interface BotEvent<K extends keyof ClientEvents = keyof ClientEvents> {
  // Si no se define name, se infiere del nombre de la carpeta (eventName)
  name?: K;
  once?: boolean;
  execute: (...args: ClientEvents[K]) => Promise<void> | void;
}

const log = createLogger('EventHandler');

export class EventHandler {
  constructor(private client: BotClient) {}

  private async loadHandlersFrom(eventDir: string, eventName: keyof ClientEvents) {
    const entries = await readdir(eventDir, { withFileTypes: true });
    for (const f of entries) {
      if (!f.isFile()) continue;
      if (!f.name.endsWith('.js') && !f.name.endsWith('.ts')) continue;
      if (f.name.endsWith('.d.ts')) continue;
      const full = path.resolve(eventDir, f.name);
      const mod = await import(pathToFileURL(full).href);
      const def = mod.default ?? mod.event;
      if (!def) {
        log.warn(`Handler inválido en ${eventName}/${f.name}`);
        continue;
      }
      const evt: BotEvent<any> = typeof def === 'function' ? { execute: def } : def;
      const name: keyof ClientEvents = (evt.name as any) ?? eventName;
      const register = evt.once ? this.client.once.bind(this.client) : this.client.on.bind(this.client);
      register(name, (...args: any[]) => evt.execute(...args));
      log.info(`Evento cargado: ${String(name)} ← ${f.name} (once=${!!evt.once})`);
    }
  }

  async loadAll() {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const base = path.resolve(__dirname, '../events');
    const entries = await readdir(base, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const eventName = entry.name as keyof ClientEvents;
      const eventDir = path.resolve(base, eventName);
      await this.loadHandlersFrom(eventDir, eventName);
    }
  }
}
