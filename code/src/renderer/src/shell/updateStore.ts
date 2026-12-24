import { create } from 'zustand';
import type { InstallResult, UpdateStatus } from '@shared/updates';

interface UpdateState {
  status: UpdateStatus | undefined;
  /** Why the last "Restart to Update" did not restart. */
  refused: Exclude<InstallResult, 'restarting'> | undefined;
}

/** What main last said about a new version (G7). */
export const useUpdateStore = create<UpdateState>(() => ({ status: undefined, refused: undefined }));

let subscribed = false;

export function listenToUpdates(): void {
  if (subscribed) return;
  subscribed = true;
  window.api.updates.onStatus((status) => useUpdateStore.setState({ status, refused: undefined }));
}

export async function installUpdate(): Promise<void> {
  const result = await window.api.updates.install();
  useUpdateStore.setState({ refused: result === 'restarting' ? undefined : result });
}

export const dismissUpdate = (): void => useUpdateStore.setState({ status: undefined, refused: undefined });
