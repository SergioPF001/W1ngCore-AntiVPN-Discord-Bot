// Copia src/config/config.yml a dist/config/config.yml de forma multiplataforma
import fs from 'node:fs/promises';
import path from 'node:path';

async function main() {
  const src = path.resolve(process.cwd(), 'src/config/config.yml');
  const destDir = path.resolve(process.cwd(), 'dist/config');
  const dest = path.join(destDir, 'config.yml');

  if (!await fs.stat(src).catch(() => null)) {
    console.log('[postbuild] config.yml no está en este checkout; se configura en el servidor.');
    return;
  }

  try {
    await fs.mkdir(destDir, { recursive: true });
    await fs.copyFile(src, dest);
    console.log(`[postbuild] Copiado ${src} -> ${dest}`);
  } catch (err) {
    console.error('[postbuild] Error copiando config.yml:', err);
    // No fallar el build si el archivo no existe, pero informar claramente
    process.exitCode = 0;
  }
}

main();
