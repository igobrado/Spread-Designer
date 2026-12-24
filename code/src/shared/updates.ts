/** Updates from GitHub Releases (G7). `electron-builder.yml` names the same repository. */
export const RELEASES_REPO = 'igobrado/Spread-Designer';

export type UpdateStatus =
  | { state: 'checking' }
  /** The running version is the newest. */
  | { state: 'current'; version: string }
  | { state: 'downloading'; version: string; percent: number }
  /** Downloaded; installed by a restart, or when the app is next closed. */
  | { state: 'ready'; version: string }
  /** macOS: the app cannot replace itself without an Apple signature, so the user downloads it. */
  | { state: 'available'; version: string }
  | { state: 'failed'; step: 'check' | 'download' | 'install' }
  /** Running from source: there is no installed app to update. */
  | { state: 'not-installed' };

/** Why "Restart to Update" did not restart, or that it will. */
export type InstallResult = 'restarting' | 'busy' | 'save-failed';

const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

/** The macOS installer of a version; undefined if the version is not one (it comes from the network). */
export function dmgUrl(version: string, arch: string): string | undefined {
  if (!VERSION.test(version)) return undefined;
  return `https://github.com/${RELEASES_REPO}/releases/download/v${version}/Spread-Designer-${version}-${arch}.dmg`;
}
