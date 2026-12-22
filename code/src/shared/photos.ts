import type { ImportedPhoto } from './importProtocol';
import type { FaceBox, Photo, Project } from './model';
import { strings } from './strings';

/**
 * Adds imported photos to a project, skipping files that are already in it (same path).
 * Returns the same project object when nothing was added.
 */
export function addImportedPhotos(
  project: Project,
  imported: ImportedPhoto[],
  newId: () => string = () => crypto.randomUUID(),
): Project {
  const known = new Set(project.photos.map((p) => p.path));
  const added: Photo[] = [];
  for (const photo of imported) {
    if (known.has(photo.path)) continue;
    known.add(photo.path);
    added.push({ ...photo, id: newId() });
  }
  return added.length ? { ...project, photos: [...project.photos, ...added] } : project;
}

/** Points photos at their new file locations (P7). Returns the same project when nothing moved. */
export function relinkPhotos(project: Project, newPaths: Readonly<Record<string, string>>): Project {
  let changed = false;
  const photos = project.photos.map((p) => {
    const path = newPaths[p.id];
    if (!path || path === p.path) return p;
    changed = true;
    return { ...p, path };
  });
  return changed ? { ...project, photos } : project;
}

/**
 * Swaps a photo's file for its edited version (P7). The photo keeps its id, so every frame keeps
 * its position and crop; marks and faces stay too. Capture time and camera fall back to the
 * original's when the edited file has none, so the photo keeps its place in the strip.
 */
export function replacePhotoFile(project: Project, id: string, edited: ImportedPhoto): Project {
  let changed = false;
  const photos = project.photos.map((p): Photo => {
    if (p.id !== id) return p;
    changed = true;
    const takenAt = edited.takenAt ?? p.takenAt;
    const camera = edited.camera ?? p.camera;
    const { takenAt: _t, camera: _c, ...rest } = p;
    return {
      ...rest,
      path: edited.path,
      size: edited.size,
      mtime: edited.mtime,
      quickHash: edited.quickHash,
      widthPx: edited.widthPx,
      heightPx: edited.heightPx,
      ...(takenAt ? { takenAt } : {}),
      ...(camera ? { camera } : {}),
    };
  });
  return changed ? { ...project, photos } : project;
}

/**
 * Message that stops an export when photos on spreads are missing, or undefined when it can go
 * ahead (P7). Missing photos that are not in the album do not matter for export.
 */
export function missingExportMessage(project: Project, missingIds: ReadonlySet<string>): string | undefined {
  const used = new Set(
    project.spreads.flatMap((s) => s.frames.flatMap((f) => (f.photoId ? [f.photoId] : []))),
  );
  const names = project.photos
    .filter((p) => missingIds.has(p.id) && used.has(p.id))
    .map((p) => p.path.split(/[\\/]/).pop() ?? p.path);
  if (!names.length) return undefined;
  const shown = names.slice(0, 5).join(', ') + (names.length > 5 ? ', …' : '');
  return `${strings.relink.exportBlocked} ${shown}`;
}

/** Stores detected faces (A5) on every photo with a matching quick hash; same project if unchanged. */
export function applyFaces(project: Project, facesByHash: ReadonlyMap<string, FaceBox[]>): Project {
  let changed = false;
  const photos = project.photos.map((p) => {
    const faces = facesByHash.get(p.quickHash);
    if (!faces || JSON.stringify(faces) === JSON.stringify(p.faces)) return p;
    changed = true;
    return { ...p, faces };
  });
  return changed ? { ...project, photos } : project;
}
