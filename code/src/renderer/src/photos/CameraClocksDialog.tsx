import { useEffect, useRef, useState, type FormEvent, type JSX } from 'react';
import { cameraGroups, formatOffset, parseOffset, setCameraOffsets } from '@shared/photoBrowser';
import { strings } from '@shared/strings';
import { useProjectStore } from '../project/store';

const t = strings.cameraClocks;

interface Props {
  onClose(): void;
}

/** Clock correction per camera (P5): shifts the capture times of one camera when sorting. */
export function CameraClocksDialog({ onClose }: Props): JSX.Element {
  const project = useProjectStore((s) => s.project);
  const update = useProjectStore((s) => s.update);
  const groups = cameraGroups(project?.photos ?? []);
  const saved = project?.settings.cameraOffsetsSec ?? {};
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.map((g) => [g.camera, formatOffset(saved[g.camera] ?? 0)])),
  );
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => firstRef.current?.focus(), []);

  const invalid = groups.filter((g) => parseOffset(texts[g.camera] ?? '') === undefined).map((g) => g.camera);

  const apply = (e: FormEvent): void => {
    e.preventDefault();
    if (invalid.length) return;
    update((p) =>
      setCameraOffsets(
        p,
        Object.fromEntries(groups.map((g) => [g.camera, parseOffset(texts[g.camera] ?? '') ?? 0])),
      ),
    );
    onClose();
  };

  return (
    <div className="dialog-backdrop">
      <form
        className="dialog dialog-medium"
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-clocks-title"
        onSubmit={apply}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        noValidate
      >
        <h2 id="camera-clocks-title" className="dialog-title">
          {t.title}
        </h2>
        <p className="form-hint">{t.intro}</p>
        <table className="clock-table">
          <thead>
            <tr>
              <th>{t.camera}</th>
              <th>{t.photos}</th>
              <th>{t.offset}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g, i) => {
              const name = g.camera || t.unknownCamera;
              const bad = invalid.includes(g.camera);
              return (
                <tr key={g.camera}>
                  <td>{name}</td>
                  <td>{g.count}</td>
                  <td>
                    <input
                      ref={i === 0 ? firstRef : undefined}
                      className="input input-sm"
                      aria-label={`${t.offset}: ${name}`}
                      aria-invalid={bad}
                      autoComplete="off"
                      spellCheck={false}
                      value={texts[g.camera] ?? ''}
                      onChange={(e) => setTexts((v) => ({ ...v, [g.camera]: e.target.value }))}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {invalid.length > 0 && (
          <p className="form-error" role="alert">
            {t.invalid}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="button button-primary" disabled={invalid.length > 0}>
            {t.apply}
          </button>
        </div>
      </form>
    </div>
  );
}
