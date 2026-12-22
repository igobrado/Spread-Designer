/**
 * Project package (P9): a ZIP with the project and all its original photos, to move an album to
 * another computer. Inside, photo paths are relative (`photos/IMG_0001.jpg`, always with `/`),
 * so the package opens the same on macOS and Windows.
 */
import type { Project } from './model';

export const PACKAGE_PROJECT = 'project.sdalbum';
export const PACKAGE_PHOTOS = 'photos';
export const PACKAGE_EXTENSION = 'zip';

/** True for `/Users/…`, `C:\…`, `C:/…` and `\\server\…`, on any system. */
export function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[A-Za-z]:[\\/]/.test(path) || path.startsWith('\\\\');
}

const baseName = (path: string): string => path.split(/[\\/]/).pop() ?? path;

/**
 * The project as stored in the package, and which file goes where. Names stay as they were; two
 * photos with the same name (from different folders) get ` (2)`, ` (3)`… Names are compared
 * without case, because macOS and Windows file systems usually ignore it.
 */
export function packageContents(project: Project): {
  project: Project;
  files: { id: string; source: string; entry: string }[];
} {
  const taken = new Set<string>();
  const files = project.photos.map((photo) => {
    const name = baseName(photo.path);
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let candidate = name;
    for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${ext}`;
    taken.add(candidate.toLowerCase());
    return { id: photo.id, source: photo.path, entry: `${PACKAGE_PHOTOS}/${candidate}` };
  });
  const entryOf = new Map(files.map((f) => [f.id, f.entry]));
  return {
    project: { ...project, photos: project.photos.map((p) => ({ ...p, path: entryOf.get(p.id) ?? p.path })) },
    files,
  };
}

/**
 * An entry the package may contain: the project, or a file directly in `photos/`. Anything else,
 * and above all `..` or an absolute path, is refused, so a package cannot write outside its folder.
 */
export function isPackageEntry(name: string): boolean {
  if (name === PACKAGE_PROJECT) return true;
  const parts = name.split('/');
  return (
    parts.length === 2 &&
    parts[0] === PACKAGE_PHOTOS &&
    !!parts[1] &&
    parts[1] !== '.' &&
    parts[1] !== '..' &&
    !/[\\:]/.test(parts[1]) &&
    !parts[1].includes(String.fromCharCode(0))
  );
}

/** Relative photo paths (as in a package) made absolute against the project's folder. */
export function resolvePhotoPaths(
  project: Project,
  folder: string,
  join: (...parts: string[]) => string,
): Project {
  if (project.photos.every((p) => isAbsolutePath(p.path))) return project;
  return {
    ...project,
    photos: project.photos.map((p) =>
      isAbsolutePath(p.path) ? p : { ...p, path: join(folder, ...p.path.split('/')) },
    ),
  };
}
