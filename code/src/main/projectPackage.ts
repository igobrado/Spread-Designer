/**
 * Writes and reads project packages (P9). Photos are stored, not compressed: they are already
 * compressed, and storing keeps them byte-identical and fast. Originals are only read.
 */
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import * as yauzl from 'yauzl';
import * as yazl from 'yazl';
import { migrateProject } from '@shared/migrations';
import type { Project } from '@shared/model';
import { projectFileName } from '@shared/project';
import { isPackageEntry, packageContents, PACKAGE_PHOTOS, PACKAGE_PROJECT } from '@shared/projectPackage';
import { strings } from '@shared/strings';
import { saveProject } from './projectFile';

export type Progress = (done: number, total: number) => void;

const baseName = (path: string): string => path.split(/[\\/]/).pop() ?? path;

/** Writes the package to `target` (atomically: a failed write leaves no package behind). */
export async function writePackage(project: Project, target: string, progress?: Progress): Promise<void> {
  const { project: packed, files } = packageContents(project);
  const sizes = await Promise.all(
    files.map((f) =>
      stat(f.source).then(
        (s) => ({ ...f, size: s.size, mtime: s.mtime }),
        () => undefined,
      ),
    ),
  );
  const missing = files.filter((_, i) => !sizes[i]).map((f) => baseName(f.source));
  if (missing.length) {
    const shown = missing.slice(0, 5).join(', ') + (missing.length > 5 ? ', …' : '');
    throw new Error(strings.package.missingPhotos(shown));
  }

  const zip = new yazl.ZipFile();
  zip.addBuffer(Buffer.from(`${JSON.stringify(packed, null, 2)}\n`, 'utf-8'), PACKAGE_PROJECT);
  let total = 0;
  for (const file of sizes) {
    if (!file) continue;
    total += file.size;
    zip.addFile(file.source, file.entry, { compress: false, mtime: file.mtime });
  }
  zip.end();

  let written = 0;
  const count = new Transform({
    transform(chunk: Buffer, _enc, done) {
      written += chunk.length;
      progress?.(Math.min(written, total), total);
      done(null, chunk);
    },
  });
  const tmp = `${target}.${process.pid}.tmp`;
  try {
    await pipeline(zip.outputStream, count, createWriteStream(tmp));
    await rename(tmp, target);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}

async function readAll(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** A folder for the package that does not exist yet: `Name`, `Name (2)`, … */
export async function freeFolder(parent: string, name: string): Promise<string> {
  for (let n = 1; ; n++) {
    const candidate = join(parent, n === 1 ? name : `${name} (${n})`);
    const used = await readdir(candidate).then(
      (entries) => entries.length > 0,
      () => false,
    );
    if (!used) return candidate;
  }
}

/**
 * Unpacks a package into `folder` and writes the project there (photo paths stay relative, so
 * the folder can be moved). Photos get back their original modification time, which is part
 * of their identity (quick hash). Resolves to the project file.
 */
export async function readPackage(zipPath: string, folder: string, progress?: Progress): Promise<string> {
  const zip = await yauzl.openPromise(zipPath, { lazyEntries: true });
  let project: Project | undefined;
  try {
    const total = zip.entryCount;
    let done = 0;
    await mkdir(folder, { recursive: true });
    await new Promise<void>((resolve, reject) => {
      zip.on('error', reject);
      zip.on('end', () => resolve());
      zip.on('entry', (entry: yauzl.Entry) => {
        const name = entry.fileName;
        const next = (): void => {
          progress?.(++done, total);
          zip.readEntry();
        };
        // Folders and anything that is not part of a package are skipped, never written.
        if (name.endsWith('/') || !isPackageEntry(name)) return next();
        zip
          .openReadStreamPromise(entry)
          .then(async (stream) => {
            if (name === PACKAGE_PROJECT) {
              project = migrateProject(JSON.parse((await readAll(stream)).toString('utf-8')));
            } else {
              await mkdir(join(folder, PACKAGE_PHOTOS), { recursive: true });
              await pipeline(stream, createWriteStream(join(folder, ...name.split('/'))));
            }
          })
          .then(next, reject);
      });
      zip.readEntry();
    });
  } finally {
    zip.close();
  }
  if (!project) throw new Error(strings.package.notPackage);

  await Promise.all(
    project.photos.map((p) =>
      utimes(join(folder, ...p.path.split('/')), new Date(), new Date(p.mtime)).catch(() => undefined),
    ),
  );
  const file = join(folder, projectFileName(project.name));
  await saveProject(file, project);
  return file;
}
