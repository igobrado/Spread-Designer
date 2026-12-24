import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dmgUrl, RELEASES_REPO, type UpdateStatus } from '@shared/updates';
import { UpdateService, type UpdaterLike } from '../src/main/updateService';

type Found = { isUpdateAvailable: boolean; updateInfo: { version: string } };

class FakeUpdater implements UpdaterLike {
  autoDownload = true;
  checks = 0;
  downloads = 0;
  readonly log: string[] = [];
  check: () => Promise<Found> = () =>
    Promise.resolve({ isUpdateAvailable: true, updateInfo: { version: '2.0.0' } });
  download: () => Promise<void> = () => Promise.resolve();
  private readonly listeners = new Map<string, (arg: never) => void>();

  checkForUpdates(): Promise<Found> {
    this.checks++;
    return this.check();
  }
  downloadUpdate(): Promise<void> {
    this.downloads++;
    return this.download();
  }
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void {
    this.log.push(`install ${isSilent} ${isForceRunAfter}`);
  }
  on(event: string, listener: (arg: never) => void): void {
    this.listeners.set(event, listener);
  }
  fire(event: string, arg: unknown): void {
    this.listeners.get(event)?.(arg as never);
  }
}

function setup(over: { canInstall?: boolean; saved?: boolean; installed?: boolean } = {}) {
  const updater = new FakeUpdater();
  const seen: UpdateStatus[] = [];
  const state = { busy: false, saved: over.saved ?? true };
  const service = new UpdateService({
    updater: over.installed === false ? undefined : updater,
    version: '1.0.0',
    canInstall: over.canInstall ?? true,
    emit: (s) => seen.push(s),
    isBusy: () => state.busy,
    save: () => {
      updater.log.push('save');
      return Promise.resolve(state.saved);
    },
  });
  return { updater, seen, state, service };
}

const none = (): Promise<Found> =>
  Promise.resolve({ isUpdateAvailable: false, updateInfo: { version: '1.0.0' } });
const offline = (): Promise<never> => Promise.reject(new Error('offline'));

describe('updates (G7)', () => {
  it('the check at start says nothing when offline, up to date or still downloading', async () => {
    const { updater, seen, service } = setup();
    updater.check = offline;
    await service.check(false);
    updater.check = none;
    await service.check(false);
    expect(seen).toEqual([]);
    updater.check = new FakeUpdater().check;
    await service.check(false);
    expect(seen).toEqual([{ state: 'ready', version: '2.0.0' }]);
    expect(updater.autoDownload).toBe(false);
  });

  it('a check the user asked for reports every outcome', async () => {
    const { updater, seen, service } = setup();
    updater.check = none;
    await service.check(true);
    updater.check = offline;
    await service.check(true);
    updater.check = new FakeUpdater().check;
    updater.download = offline;
    await service.check(true);
    expect(seen).toEqual([
      { state: 'checking' },
      { state: 'current', version: '1.0.0' },
      { state: 'checking' },
      { state: 'failed', step: 'check' },
      { state: 'checking' },
      { state: 'downloading', version: '2.0.0', percent: 0 },
      { state: 'failed', step: 'download' },
    ]);
  });

  it('asking during the silent download shows its progress and does not start another', async () => {
    const { updater, seen, service } = setup();
    let finish = (): void => undefined;
    updater.download = () => new Promise((r) => (finish = r));
    const running = service.check(false);
    await Promise.resolve();
    await Promise.resolve();
    updater.fire('download-progress', { percent: 41.7 });
    expect(seen).toEqual([]);
    void service.check(true);
    expect(seen).toEqual([{ state: 'downloading', version: '2.0.0', percent: 42 }]);
    finish();
    await running;
    await service.check(true);
    expect(seen.at(-1)).toEqual({ state: 'ready', version: '2.0.0' });
    expect([updater.checks, updater.downloads]).toEqual([1, 1]);
  });

  it('where the app cannot replace itself it only offers the download', async () => {
    const { updater, seen, service } = setup({ canInstall: false });
    await service.check(false);
    expect(seen).toEqual([{ state: 'available', version: '2.0.0' }]);
    expect(service.available).toBe('2.0.0');
    expect(updater.downloads).toBe(0);
    expect(await service.install()).toBe('busy');
    expect(updater.log).toEqual([]);
  });

  it('saves the project before the installer starts', async () => {
    const { updater, service } = setup();
    await service.check(false);
    expect(await service.install()).toBe('restarting');
    expect(updater.log).toEqual(['save', 'install true true']);
  });

  it('does not restart during an export or when the project cannot be saved', async () => {
    const { updater, state, service } = setup();
    await service.check(false);
    state.busy = true;
    expect(await service.install()).toBe('busy');
    state.busy = false;
    state.saved = false;
    expect(await service.install()).toBe('save-failed');
    expect(updater.log).toEqual(['save']);
    state.saved = true;
    expect(await service.install()).toBe('restarting');
  });

  it('reports an installer that did not start', async () => {
    const { updater, seen, service } = setup();
    await service.check(false);
    await service.install();
    updater.fire('error', new Error('blocked'));
    expect(seen.at(-1)).toEqual({ state: 'failed', step: 'install' });
  });

  it('running from source there is nothing to update', async () => {
    const { seen, service } = setup({ installed: false });
    await service.check(false);
    await service.check(true);
    expect(seen).toEqual([{ state: 'not-installed' }]);
  });

  it('download links are built only from a real version, for the repository of the installers', () => {
    expect(dmgUrl('1.2.3', 'arm64')).toBe(
      'https://github.com/igobrado/Spread-Designer/releases/download/v1.2.3/Spread-Designer-1.2.3-arm64.dmg',
    );
    expect(dmgUrl('1.2.3/../../evil', 'arm64')).toBeUndefined();
    const builder = readFileSync(resolve(__dirname, '../electron-builder.yml'), 'utf-8');
    const [owner, repo] = RELEASES_REPO.split('/');
    expect(builder).toContain(`owner: ${owner}\n  repo: ${repo}\n`);
    expect(builder).toContain('artifactName: Spread-Designer-${version}-${arch}.${ext}');
  });
});
