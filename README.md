# W1ngCore (Discord.js + TypeScript)

Base escalable con buenas prácticas: cliente extendido, handlers de comandos y eventos por carpetas, logger y DI opcional.

## Requisitos
- Node.js 20.10+ (o Node 22+) para soportar import attributes/ESM
- Bot de Discord con token y (opcional) intents privilegiados habilitados

## Estructura
```
src/
 ├─ core/
 │   ├─ Client.ts
 │   ├─ CommandHandler.ts
 │   ├─ EventHandler.ts
 │   ├─ Logger.ts
 │   └─ Container.ts
 ├─ commands/
 │   └─ utils/
 │       └─ ping.ts
 ├─ events/
 │   ├─ ready/
 │   │   └─ log.ts
 │   ├─ interactionCreate/
 │   │   └─ commands.ts
 │   ├─ error/
 │   │   └─ log.ts
 │   ├─ shardError/
 │   │   └─ log.ts
 │   └─ warn/
 │       └─ log.ts
 ├─ types/
 │   └─ command.ts
 ├─ utils/
 │   └─ registerCommands.ts
 ├─ config/
 │   ├─ config.yml
 │   └─ loader.ts
 └─ index.ts
```

## Configuración (YAML)
Edita `src/config/config.yml`:
```yaml
token: REEMPLAZA_CON_TU_BOT_TOKEN
clientId: "TU_CLIENT_ID"
testGuildId: "OPCIONAL_GUILD_ID"
intents:
  - Guilds
  - GuildMessages
  - MessageContent
partials: []
presence:
  status: online
  activities:
    - name: W1ngCore
      type: 0
```
- `testGuildId` opcional: si está, el registro es por guild (instantáneo); si no, global (puede tardar).

## Instalación
```cmd
npm install
```

## Desarrollo (ts-node ESM)
```cmd
npm run dev
```

## Build y ejecución
```cmd
npm run build
npm start
```
- `postbuild` copia `src\config\config.yml` a `dist\config\config.yml`.

## Registrar Slash Commands
```cmd
npm run register
```
- Usa token/clientId/testGuildId desde `src/config/config.yml`.

## Añadir un evento
Crea una carpeta `src/events/<NombreDelEvento>/` y añade archivos `.ts` con export default de un objeto `{ once?: boolean; execute(...) {} }`.
- El nombre del evento se infiere de la carpeta; puedes omitir `name`.
- Puedes tener múltiples archivos por evento; todos se registran.

## Añadir un comando
Coloca un archivo `src/commands/<categoria>/<nombre>.ts` que exporte un `Command`.
- Ejemplo: `src/commands/utils/ping.ts`.

## Notas
- ESM con `module: NodeNext` y rutas relativas con `.js` en imports internos.
- Configuración en YAML (parseada con `yaml`).
- `.gitignore` evita subir `src/config/config.yml`.
- `src/config/branding.ts` contiene la URL pública del logo y los emojis del panel de soporte. La configuración privada del servidor conserva el token y los IDs de canales y roles.

## Troubleshooting
- Asegura Node 20.10+; revisa intents privilegiados (Message Content) en el portal del bot.
