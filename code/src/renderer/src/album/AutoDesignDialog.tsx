import { useEffect, useId, useRef, useState, type FormEvent, type JSX } from 'react';
import { chosenProduct, chosenSizeMm, type LabProfile } from '@shared/lab';
import { MAX_PHOTOS_PER_SPREAD, suggestedSpreads } from '@shared/layout';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';
import { useAlbumStore } from './albumStore';
import { runAutoDesign } from './runAutoDesign';

const t = strings.autoDesign;

interface Props {
  profile: LabProfile;
  onClose(): void;
}

/** Auto-design settings (A2) and the run (A1). The whole album is replaced in one change. */
export function AutoDesignDialog({ profile, onClose }: Props): JSX.Element {
  const project = useProjectStore((s) => s.project);
  const id = useId();
  const field = (key: string): string => `${id}-${key}`;
  const settings = project?.settings;
  const product = project ? chosenProduct(profile, project.lab) : undefined;
  const range = product?.spreads ?? { min: 1, max: 100 };
  const photoCount = project?.photos.length ?? 0;

  const [min, setMin] = useState(String(settings?.photosPerSpread.min ?? 1));
  const [max, setMax] = useState(String(Math.min(settings?.photosPerSpread.max ?? 6, MAX_PHOTOS_PER_SPREAD)));
  const [spreads, setSpreads] = useState(() =>
    String(
      suggestedSpreads(
        photoCount,
        { min: settings?.photosPerSpread.min ?? 1, max: settings?.photosPerSpread.max ?? 6 },
        range,
        settings,
      ),
    ),
  );
  const [margin, setMargin] = useState(String(settings?.marginMm ?? 10));
  const [gap, setGap] = useState(String(settings?.gapMm ?? 3));
  const [firstFull, setFirstFull] = useState(Boolean(settings?.firstSpreadFull));
  const [lastFull, setLastFull] = useState(Boolean(settings?.lastSpreadFull));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string>();
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => firstRef.current?.focus(), []);

  const values = {
    spreads: Math.round(Number(spreads)),
    min: Math.round(Number(min)),
    max: Math.round(Number(max)),
    margin: Number(margin),
    gap: Number(gap),
  };
  const valid =
    values.spreads >= 1 &&
    values.min >= 1 &&
    values.max <= MAX_PHOTOS_PER_SPREAD &&
    values.min <= values.max &&
    values.margin >= 0 &&
    values.gap >= 0;

  const run = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!project || !valid || running || photoCount === 0) return;
    setRunning(true);
    setError(undefined);
    try {
      const size = chosenSizeMm(profile, project.lab);
      const ends = { firstSpreadFull: firstFull, lastSpreadFull: lastFull };
      const photosPerSpread = { min: values.min, max: values.max };
      const result = await runAutoDesign(project.photos, {
        canvas: { w: size.width, h: size.height },
        marginMm: values.margin,
        gapMm: values.gap,
        gutterZoneMm: project.settings.gutterZoneMm,
        photosPerSpread,
        targetSpreads: values.spreads,
        productSpreads: range,
        cameraOffsetsSec: project.settings.cameraOffsetsSec,
        ends,
      });
      // One update: settings and spreads change together (one undo step once undo exists).
      useProjectStore.getState().update((p) => ({
        ...p,
        settings: { ...p.settings, marginMm: values.margin, gapMm: values.gap, photosPerSpread, ...ends },
        spreads: result.spreads,
      }));
      useAlbumStore.setState({ warnings: result.warnings });
      onClose();
    } catch (err) {
      setError(`${t.failed} ${(err as Error).message}`);
      setRunning(false);
    }
  };

  const numberInput = (key: string, label: string, value: string, set: (v: string) => void, step = 1) => (
    <>
      <label htmlFor={field(key)}>{label}</label>
      <input
        id={field(key)}
        ref={key === 'spreads' ? firstRef : undefined}
        className="input"
        type="number"
        min={0}
        step={step}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </>
  );

  return (
    <div className="dialog-backdrop">
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={field('title')}
        onSubmit={(e) => void run(e)}
        onKeyDown={(e) => e.key === 'Escape' && !running && onClose()}
        noValidate
        autoComplete="off"
      >
        <h2 id={field('title')} className="dialog-title">
          {t.title}
        </h2>
        {photoCount === 0 ? (
          <p className="form-error">{t.noPhotos}</p>
        ) : (
          <div className="form-grid">
            {numberInput('spreads', t.spreads, spreads, setSpreads)}
            <span />
            <span className="form-hint" data-testid="auto-design-hint">
              {product && `${t.productRange} ${range.min}–${range.max} ${t.spreadsWord} · `}
              {photoCount} {t.photosWord}
            </span>
            {numberInput('min', t.minPhotos, min, setMin)}
            {numberInput('max', t.maxPhotos, max, setMax)}
            {numberInput('margin', t.margin, margin, setMargin, 0.5)}
            {numberInput('gap', t.gap, gap, setGap, 0.5)}
            <span>{t.bothPages}</span>
            <span className="form-checks">
              <label className="field-inline">
                <input type="checkbox" checked={firstFull} onChange={(e) => setFirstFull(e.target.checked)} />
                {t.firstSpread}
              </label>
              <label className="field-inline">
                <input type="checkbox" checked={lastFull} onChange={(e) => setLastFull(e.target.checked)} />
                {t.lastSpread}
              </label>
            </span>
          </div>
        )}
        {project && project.spreads.length > 0 && (
          <p className="form-hint">
            {t.replaces} {project.spreads.length}
          </p>
        )}
        {!valid && (
          <p className="form-error" role="alert">
            {t.invalid}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={onClose} disabled={running}>
            {t.cancel}
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={!valid || running || photoCount === 0}
          >
            {running ? t.running : t.run}
          </button>
        </div>
      </form>
    </div>
  );
}
