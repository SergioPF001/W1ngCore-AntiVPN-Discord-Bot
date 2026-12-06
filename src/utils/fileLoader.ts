import { readdir } from 'node:fs/promises';
import path from 'node:path';

export async function listFilesRecursive(dir: string, filter: (name: string) => boolean) {
  const out: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const p = path.resolve(dir, e.name);
    if (e.isDirectory()) {
      const nested = await listFilesRecursive(p, filter);
      out.push(...nested);
    } else if (e.isFile() && filter(e.name)) {
      out.push(p);
    }
  }
  return out;
}
