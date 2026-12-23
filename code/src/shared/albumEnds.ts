/** Keeps the blank halves of the first and last spread blank when the order of spreads changes. */
import { blankPage, boundsOf, clampCrop, layoutSpread, photoZone, printedSide } from './layout';
import type { Project, RectMm, Spread } from './model';
import { applyCandidate, gridContext, photoMap, spreadPhotos, withSpread } from './spreadEdit';

const overlapsX = (a: RectMm, b: RectMm): boolean => a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01;

/** Frames of a free spread scaled together into the printed page. */
function fitFrames(spread: Spread, project: Project, zone: RectMm): Spread {
  const box = boundsOf(spread.frames.map((f) => f.rect));
  if (!box) return spread;
  const photos = photoMap(project);
  const s = Math.min(1, zone.w / box.w, zone.h / box.h);
  const left = zone.x + (zone.w - box.w * s) / 2;
  const top = zone.y + (zone.h - box.h * s) / 2;
  return {
    ...spread,
    frames: spread.frames.map((f) => {
      const rect = {
        x: left + (f.rect.x - box.x) * s,
        y: top + (f.rect.y - box.y) * s,
        w: f.rect.w * s,
        h: f.rect.h * s,
      };
      const photo = f.photoId ? photos.get(f.photoId) : undefined;
      return { ...f, rect, crop: photo ? clampCrop(photo, rect, f.crop) : f.crop };
    }),
  };
}

/**
 * `after` with every spread that got or lost a printed page (it became or stopped being the first or
 * last one, or the album's setting for those changed) laid out for the
 * pages it has now, and any left on a blank page moved off it. The other spreads stay exactly as they are.
 */
export function settleEnds(before: Project, after: Project, canvas: { w: number; h: number }): Project {
  if (after === before) return after;
  const sideBefore = new Map(
    before.spreads.map((s, i) => [s.id, printedSide(i, before.spreads.length, before.settings)]),
  );
  return after.spreads.reduce((project, spread, i): Project => {
    const side = printedSide(i, after.spreads.length, after.settings);
    const blank = blankPage(canvas, side);
    const onBlank =
      blank !== undefined && [...spread.frames, ...spread.texts].some((b) => overlapsX(b.rect, blank));
    if (side === sideBefore.get(spread.id) && !onBlank) return project;
    const zone = photoZone(canvas, side, project.settings.marginMm, project.settings.gutterZoneMm);
    let next = project;
    if (spread.mode === 'grid') {
      const photos = spreadPhotos(project, spread.id);
      const ctx = gridContext(project, canvas, spread.id);
      const best = photos && layoutSpread(photos, ctx.zone, { ...ctx, maxCandidates: 1 })[0];
      if (best) next = applyCandidate(next, spread.id, best);
    } else if (blank && spread.frames.some((f) => overlapsX(f.rect, blank))) {
      next = withSpread(next, spread.id, (s) => fitFrames(s, project, zone));
    }
    if (blank && spread.texts.some((t) => overlapsX(t.rect, blank))) {
      next = withSpread(next, spread.id, (s) => ({
        ...s,
        texts: s.texts.map((t) => {
          if (!overlapsX(t.rect, blank)) return t;
          const w = Math.min(t.rect.w, zone.w);
          const x = Math.min(Math.max(t.rect.x, zone.x), zone.x + zone.w - w);
          return { ...t, rect: { ...t.rect, x, w } };
        }),
      }));
    }
    return next;
  }, after);
}

/** Prints both pages of the first or last spread, or one again, and lays that spread out for it. */
export function setSpreadFull(
  project: Project,
  end: 'first' | 'last',
  full: boolean,
  canvas: { w: number; h: number },
): Project {
  const key = end === 'first' ? 'firstSpreadFull' : 'lastSpreadFull';
  if (Boolean(project.settings[key]) === full) return project;
  const { [key]: _, ...rest } = project.settings;
  return settleEnds(
    project,
    { ...project, settings: full ? { ...rest, [key]: true } : (rest as Project['settings']) },
    canvas,
  );
}
