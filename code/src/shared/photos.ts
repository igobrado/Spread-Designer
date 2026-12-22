import type { ImportedPhoto } from './importProtocol';
import type { Photo, Project } from './model';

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
