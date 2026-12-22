import { readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { isImportable } from '@shared/importProtocol';

/**
 * Expands dropped or chosen paths into importable files: folders are searched recursively
 * (hidden entries skipped), files are kept if their extension is supported. Order is stable
 * and duplicates are removed.
 */
export async function expandImportPaths(paths: string[]): Promise<string[]> {
  const out = new Set<string>();

  async function visit(path: string): Promise<void> {
    let info;
    try {
      info = await stat(path);
    } catch {
      return;
    }
    if (info.isDirectory()) {
      const entries = (await readdir(path)).filter((n) => !n.startsWith('.')).sort();
      for (const name of entries) await visit(join(path, name));
    } else if (info.isFile() && isImportable(path)) {
      out.add(path);
    }
  }

  for (const path of paths) await visit(resolve(path));
  return [...out];
}
