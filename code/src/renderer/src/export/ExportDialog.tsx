import { useId, useState, type FormEvent, type JSX } from 'react';
import { DEFAULT_EXPORT_SETTINGS, isPdf, type ExportSettings } from '@shared/exportProtocol';
import { slidesOf } from '@shared/carousel';
import { outputSize, type ExportSize } from '@shared/exportPlan';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { runExport } from './runExport';

const t = strings.export;
const tc = strings.carousel;

const FILE_TYPES: readonly (readonly [ExportSettings['fileType'], string])[] = [
  ['jpg', t.jpg],
  ['tiff', t.tiff],
  ['pdf', t.pdf],
  ['client-pdf', t.clientPdf],
];
const SPLITS: readonly (readonly [ExportSettings['split'], string])[] = [
  ['spread', t.perSpread],
  ['page', t.perPage],
];

/** A named choice as two cells of a form grid: the name, and every option in view. */
function Radios<T extends string>(props: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  disabled?: boolean;
  onChange(value: T): void;
}): JSX.Element {
  const id = useId();
  return (
    <>
      <span id={id}>{props.label}</span>
      <div className="radio-list" role="radiogroup" aria-labelledby={id}>
        {props.options.map(([value, text]) => (
          <label key={value} className="field-inline">
            <input
              type="radio"
              name={id}
              checked={value === props.value}
              disabled={props.disabled}
              onChange={() => props.onChange(value)}
            />
            {text}
          </label>
        ))}
      </div>
    </>
  );
}

/** Export for the lab (X1–X3): file type and split, then a folder; the export runs in the background. */
export function ExportDialog(props: { project: Project; size: ExportSize; onClose(): void }): JSX.Element {
  const id = useId();
  const [settings, setSettings] = useState<ExportSettings>(DEFAULT_EXPORT_SETTINGS);
  const [busy, setBusy] = useState(false);
  const empty = props.project.spreads.length === 0;
  const pdf = isPdf(settings.fileType);
  const size = outputSize(props.size, settings);
  const slides = slidesOf(props.project);

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (empty || busy) return;
    setBusy(true);
    void runExport(props.project, props.size, settings).then((started) =>
      started ? props.onClose() : setBusy(false),
    );
  };

  return (
    <div className="dialog-backdrop">
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onSubmit={submit}
        onKeyDown={(e) => e.key === 'Escape' && props.onClose()}
        noValidate
      >
        <h2 id={`${id}-title`} className="dialog-title">
          {slides ? tc.exportTitle : t.title}
        </h2>
        {!slides && (
          <div className="form-grid form-grid-top">
            <Radios
              label={t.fileType}
              options={FILE_TYPES}
              value={settings.fileType}
              onChange={(fileType) => setSettings({ ...settings, fileType })}
            />
            <Radios
              label={t.split}
              options={SPLITS}
              value={pdf ? 'spread' : settings.split}
              disabled={pdf}
              onChange={(split) => setSettings({ ...settings, split })}
            />
          </div>
        )}
        <p className="form-hint" data-testid="export-size">
          {slides
            ? tc.exportNote(slides, size.width / slides, size.height)
            : empty
              ? t.noSpreads
              : t.note(size.width, size.height, size.dpi)}
        </p>
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={props.onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="button button-primary" disabled={empty || busy}>
            {t.start}
          </button>
        </div>
      </form>
    </div>
  );
}
