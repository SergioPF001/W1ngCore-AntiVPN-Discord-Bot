import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export interface TicketCategoryCfg {
  key: string;
  label: string; // texto dentro del botón
  emoji?: string; // emoji para el label/texto descriptivo
  buttonEmoji?: string; // emoji del botón (opcional, si no se especifica usa emoji)
  leftText?: string; // texto descriptivo a la izquierda del botón (para contenedor v2)
}

export interface TicketEmbedAuthorCfg {
  name?: string;
  iconUrl?: string;
  url?: string;
}

export interface TicketEmbedFooterCfg {
  text?: string;
  iconUrl?: string;
}

export interface TicketEmbedFieldCfg {
  name: string;
  value: string;
  inline?: boolean;
}

export interface TicketEmbedCfg {
  title?: string;
  description?: string;
  color?: number;
  author?: TicketEmbedAuthorCfg;
  thumbnail?: string;
  image?: string;
  footer?: TicketEmbedFooterCfg;
  fields?: TicketEmbedFieldCfg[];
}

export interface RatingEmbedCfg {
  title?: string;
  description?: string;
  color?: number;
  author?: TicketEmbedAuthorCfg;
  thumbnail?: string;
  image?: string;
  footer?: TicketEmbedFooterCfg;
  fields?: TicketEmbedFieldCfg[];
}

export interface TicketsCfg {
  openCategoryId: string;
  closedCategoryId: string;
  transcriptsChannelId: string;
  ratingsChannelId: string;
  maxOpenTicketsPerUser?: number;
  staffRoleIds: string[];
  onlyStaffCanManageTickets?: boolean; // Si true, solo staff puede cerrar/reabrir/eliminar tickets
  categories: TicketCategoryCfg[];
  texts: Record<string, any>;
}

export interface RawYamlConfig {
  token: string;
  clientId?: string;
  testGuildId?: string;
  intents?: Array<string | number>;
  partials?: Array<string | number>;
  presence?: any;

  mongo?: { uri: string; db: string };
  tickets?: TicketsCfg;
  registerOnStart?: boolean;
  network?: { dnsServers?: string[] };
}

export function resolveConfigPath(): string {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  const distPath = path.resolve(__dirname, './config.yml');
  if (fs.existsSync(distPath)) return distPath;

  const srcPath = path.resolve(__dirname, './config.yml');
  if (fs.existsSync(srcPath)) return srcPath;
  // fallback absoluto a proyecto
  const projectYml = path.resolve(process.cwd(), 'src/config/config.yml');
  if (fs.existsSync(projectYml)) return projectYml;

  throw new Error('No se encontró src/config/config.yml');
}

export function loadRawConfig(): RawYamlConfig {
  const file = resolveConfigPath();
  const raw = fs.readFileSync(file, 'utf-8');
  const data = YAML.parse(raw) as RawYamlConfig;
  if (!data || typeof data !== 'object') throw new Error('config.yml inválido');
  return data;
}
