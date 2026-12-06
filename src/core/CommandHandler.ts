import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import type { Command, CommandMap } from '../types/command.js';
import { createLogger } from './Logger.js';

const log = createLogger('CommandHandler');

export class CommandHandler {
  private commands: CommandMap = new Map();

  get(name: string) {
    return this.commands.get(name);
  }

  getAll(): CommandMap {
    return this.commands;
  }

  private async loadFromDir(dir: string) {
    const categories = await readdir(dir, { withFileTypes: true });
    for (const cat of categories) {
      if (!cat.isDirectory()) continue;
      const catDir = path.resolve(dir, cat.name);
      const files = await readdir(catDir, { withFileTypes: true });
      for (const f of files) {
        if (!f.isFile()) continue;
        if (!f.name.endsWith('.js') && !f.name.endsWith('.ts')) continue;
        if (f.name.endsWith('.d.ts')) continue;
        const full = path.resolve(catDir, f.name);
        const mod = await import(pathToFileURL(full).href);
        const cmd: Command | undefined = mod.default ?? mod.command;
        if (!cmd) {
          log.warn(`Archivo de comando sin export default/command: ${f.name}`);
          continue;
        }
        this.commands.set(cmd.meta.name, cmd);
        log.info(`Comando cargado: ${cmd.meta.name} (cat=${cmd.meta.category ?? 'general'})`);
      }
    }
  }

  async loadAll() {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const base = path.resolve(__dirname, '../commands');
    await this.loadFromDir(base);
  }
}
