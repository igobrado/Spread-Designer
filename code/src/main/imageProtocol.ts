import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';
import { CACHE_KEY_PATTERN } from '@shared/importProtocol';
import { cachePaths } from '../workers/cachePaths';

export const IMAGE_SCHEME = 'sdimg';

/** Must run before app `ready`. */
export function registerImageScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: IMAGE_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);
}

/**
 * Serves cached thumbnails and previews: `sdimg://thumb/<hash>` and `sdimg://preview/<hash>`.
 * The renderer never sees file paths, and only well-formed cache keys are accepted.
 */
export function handleImageScheme(cacheDir: string): void {
  protocol.handle(IMAGE_SCHEME, (request) => {
    const url = new URL(request.url);
    const kind = url.hostname;
    const key = url.pathname.replace(/^\//, '');
    if ((kind !== 'thumb' && kind !== 'preview') || !CACHE_KEY_PATTERN.test(key)) {
      return new Response('Not found', { status: 404 });
    }
    const paths = cachePaths(cacheDir, key);
    return net.fetch(pathToFileURL(kind === 'thumb' ? paths.thumb : paths.preview).toString());
  });
}
