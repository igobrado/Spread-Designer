import { create } from 'zustand';
import type { AutoDesignWarning } from '@shared/layout';

/** Warnings of the last auto-design, shown in the spreads panel until the next run. */
export const useAlbumStore = create<{ warnings: AutoDesignWarning[] }>(() => ({ warnings: [] }));
