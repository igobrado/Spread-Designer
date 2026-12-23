import { useId, useState, type FormEvent, type JSX } from 'react';
import { changeFormat } from '@shared/formatChange';
import { CUSTOM_FORMAT_ID, getProduct, type LabProfile } from '@shared/lab';
import { strings } from '@shared/strings';
import { CustomSizeFields, parseSize, type SizeText } from '../project/CustomSizeFields';
import { useProjectStore } from '../project/store';

const t = strings.changeFormat;

/** Moves the open project to another product or format (L4); one undo step. */
export function ChangeFormatDialog(props: { profiles: LabProfile[]; onClose(): void }): JSX.Element | null {
  const id = useId();
  const project = useProjectStore((s) => s.project);
  const [profileId, setProfileId] = useState(project?.lab.profileId ?? '');
  const [productId, setProductId] = useState(project?.lab.productId ?? '');
  const [formatId, setFormatId] = useState(project?.lab.formatId ?? '');
  const [size, setSize] = useState<SizeText>(() => {
    const [w, h] = project?.lab.customMm ?? [];
    return [String(w ?? ''), String(h ?? '')];
  });
  const [error, setError] = useState<string>();
  if (!project) return null;

  const current = props.profiles.find((p) => p.id === project.lab.profileId);
  const profile = props.profiles.find((p) => p.id === profileId);
  const product = profile ? getProduct(profile, productId) : undefined;
  const customMm = formatId === CUSTOM_FORMAT_ID ? parseSize(size) : undefined;
  const sizeMissing = formatId === CUSTOM_FORMAT_ID && !customMm;
  const unchanged =
    profileId === project.lab.profileId &&
    productId === project.lab.productId &&
    formatId === project.lab.formatId &&
    customMm?.join() === project.lab.customMm?.join();

  const chooseProduct = (p: LabProfile | undefined, next: string): void => {
    setProductId(next);
    // An own size does not depend on the product.
    if (formatId !== CUSTOM_FORMAT_ID) setFormatId(p ? (getProduct(p, next)?.formats[0]?.id ?? '') : '');
  };
  // An own size starts from the format chosen before it.
  const chooseFormat = (next: string): void => {
    const from = product?.formats.find((f) => f.id === formatId);
    if (next === CUSTOM_FORMAT_ID && from) setSize([String(from.spreadMm[0]), String(from.spreadMm[1])]);
    setFormatId(next);
  };

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!current || !profile || !product || unchanged || sizeMissing) return;
    try {
      useProjectStore
        .getState()
        .update((p) =>
          changeFormat(p, current, { profile, productId, formatId, ...(customMm ? { customMm } : {}) }),
        );
      props.onClose();
    } catch (err) {
      setError((err as Error).message);
    }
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
          {t.title}
        </h2>
        <div className="form-grid">
          <label htmlFor={`${id}-profile`}>{t.profile}</label>
          <select
            id={`${id}-profile`}
            className="input"
            value={profileId}
            onChange={(e) => {
              const next = props.profiles.find((p) => p.id === e.target.value);
              setProfileId(e.target.value);
              chooseProduct(next, next?.products[0]?.id ?? '');
            }}
          >
            {props.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.lab}
              </option>
            ))}
          </select>
          <label htmlFor={`${id}-product`}>{t.product}</label>
          <select
            id={`${id}-product`}
            className="input"
            value={productId}
            onChange={(e) => chooseProduct(profile, e.target.value)}
          >
            {profile?.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <label htmlFor={`${id}-format`}>{t.format}</label>
          <select
            id={`${id}-format`}
            className="input"
            value={formatId}
            onChange={(e) => chooseFormat(e.target.value)}
          >
            {product?.formats.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} — {f.spreadMm[0]} × {f.spreadMm[1]} mm
              </option>
            ))}
            <option value={CUSTOM_FORMAT_ID}>{strings.customSize.option}</option>
          </select>
          {formatId === CUSTOM_FORMAT_ID && profile && (
            <CustomSizeFields value={size} dpi={profile.dpi} onChange={setSize} />
          )}
        </div>
        <p className="form-hint">{t.note}</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={props.onClose}>
            {t.cancel}
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={unchanged || !product || sizeMissing}
          >
            {t.apply}
          </button>
        </div>
      </form>
    </div>
  );
}
