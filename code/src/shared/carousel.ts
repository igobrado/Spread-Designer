/**
 * Instagram carousel: a project with one wide free spread, cut into equal slides on export. The
 * size of a slide is a format in a profile marked `carousel`; `lab.slides` says how many there are.
 */
import type { LabProfile } from './lab';
import type { Mm, Project, RectMm, Spread } from './model';

/** Overlaps smaller than this do not count as being on a slide, mm. */
const TOUCH_MM = 0.5;

/** Number of slides, or undefined for an album. */
export const slidesOf = (project: Pick<Project, 'lab'> | undefined): number | undefined =>
  project?.lab.slides;

export const carouselProfile = (profiles: readonly LabProfile[]): LabProfile | undefined =>
  profiles.find((p) => p.carousel);

/** Profiles of real labs, to choose from for an album. */
export const labProfiles = (profiles: readonly LabProfile[]): LabProfile[] =>
  profiles.filter((p) => !p.carousel);

/** The slides as rectangles on the canvas, left to right. */
export function slideRects(canvas: { w: Mm; h: Mm }, slides: number): RectMm[] {
  const w = canvas.w / slides;
  return Array.from({ length: slides }, (_, i) => ({ x: i * w, y: 0, w, h: canvas.h }));
}

/** Index of the slide at `x`, the nearest one outside the canvas. */
export function slideAt(canvas: { w: Mm }, slides: number, x: Mm): number {
  return Math.min(slides - 1, Math.max(0, Math.floor((x / canvas.w) * slides)));
}

/** True when no photo reaches into the slide. */
export const isSlideEmpty = (spread: Spread, slide: RectMm): boolean =>
  !spread.frames.some(({ rect: r }) => r.x < slide.x + slide.w - TOUCH_MM && r.x + r.w > slide.x + TOUCH_MM);

/** True when a photo or text lies wholly past `width`, where it would be lost. */
export const hasItemsPast = (project: Project, width: Mm): boolean =>
  project.spreads.some((s) => [...s.frames, ...s.texts].some((i) => i.rect.x >= width - TOUCH_MM));

/** Adds slides at the end or takes them away there; everything on the others stays where it is. */
export function setSlides(project: Project, slides: number): Project {
  if (project.lab.slides === undefined || project.lab.slides === slides) return project;
  return { ...project, lab: { ...project.lab, slides } };
}
