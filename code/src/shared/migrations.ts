/** Project schema migrations. Each step upgrades a project from version N to N + 1. */
import { CURRENT_SCHEMA_VERSION, type Project } from './model';

type Migration = (project: Record<string, unknown>) => Record<string, unknown>;

/** `migrations[n]` upgrades schema version n to n + 1. Version 1 is the first, so none exist yet. */
export const migrations: Record<number, Migration> = {};

export class ProjectVersionError extends Error {}

export function migrateProject(
  raw: unknown,
  steps: Record<number, Migration> = migrations,
  target: number = CURRENT_SCHEMA_VERSION,
): Project {
  if (typeof raw !== 'object' || raw === null) throw new ProjectVersionError('Project file is not an object');
  let project = raw as Record<string, unknown>;
  let version = project['schemaVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new ProjectVersionError('Project file has no valid schemaVersion');
  }
  if (version > target) {
    throw new ProjectVersionError(
      `Project was saved by a newer version of Spread Designer (schema ${version}, this app supports ${target})`,
    );
  }
  while (version < target) {
    const step = steps[version];
    if (!step) throw new ProjectVersionError(`No migration from schema ${version}`);
    project = { ...step(project), schemaVersion: version + 1 };
    version += 1;
  }
  return project as unknown as Project;
}
