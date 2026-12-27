import { useId, useState, type FormEvent, type JSX } from 'react';
import { DEFAULT_EXPORT_SETTINGS, isPdf, type ExportSettings } from '@shared/exportProtocol';
import { slidesOf } from '@shared/carousel';
import { outputSize, type ExportSize } from '@shared/exportPlan';
import type { Project } from '@shared/model';
import { strings } from '@shared/strings';
import { runExport } from './runExport';

const t = strings.export;
const tc = strings.carousel;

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
          <div className="form-grid">
            <label htmlFor={`${id}-type`}>{t.fileType}</label>
            <select
              id={`${id}-type`}
              className="input"
              value={settings.fileType}
              onChange={(e) =>
                setSettings({ ...settings, fileType: e.target.value as ExportSettings['fileType'] })
              }
            >
              <option value="jpg">{t.jpg}</option>
              <option value="tiff">{t.tiff}</option>
              <option value="pdf">{t.pdf}</option>
              <option value="client-pdf">{t.clientPdf}</option>
            </select>
            <label htmlFor={`${id}-split`}>{t.split}</label>
            <select
              id={`${id}-split`}
              className="input"
              value={pdf ? 'spread' : settings.split}
              disabled={pdf}
              onChange={(e) => setSettings({ ...settings, split: e.target.value as ExportSettings['split'] })}
            >
              <option value="spread">{t.perSpread}</option>
              <option value="page">{t.perPage}</option>
            </select>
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
          <button type="button" className="button" onClick={props.onClose}>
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
