import { useId, useState, type FormEvent, type JSX } from 'react';
import { changeFormat } from '@shared/formatChange';
import { CUSTOM_FORMAT_ID, getProduct, type LabProfile } from '@shared/lab';
import { strings } from '@shared/strings';
import { CustomSizeFields, parseSize, type SizeText } from '../project/CustomSizeFields';
import { formatOptions } from '../project/formatOptions';
import { ShapeChoice, ShapePreview } from '../project/SpreadShape';
import { useProjectStore } from '../project/store';
import { Icon } from '../shell/Icon';

const t = strings.changeFormat;

/** The spread size a choice gives, or undefined while there is none. */
function sizeOf(
  profile: LabProfile,
  productId: string,
  formatId: string,
  customMm: readonly [number, number] | undefined,
): readonly [number, number] | undefined {
  if (formatId === CUSTOM_FORMAT_ID) return customMm;
  return getProduct(profile, productId)?.formats.find((f) => f.id === formatId)?.spreadMm;
}

function nameOf(profile: LabProfile | undefined, productId: string, formatId: string): string {
  if (formatId === CUSTOM_FORMAT_ID) return strings.customSize.name;
  const product = profile && getProduct(profile, productId);
  return `${product?.name ?? ''} ${product?.formats.find((f) => f.id === formatId)?.name ?? ''}`;
}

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
  const custom = formatId === CUSTOM_FORMAT_ID;
  const customMm = custom ? parseSize(size) : undefined;
  const sizeMissing = custom && !customMm;
  const unchanged =
    profileId === project.lab.profileId &&
    productId === project.lab.productId &&
    formatId === project.lab.formatId &&
    customMm?.join() === project.lab.customMm?.join();

  const nowMm = current && sizeOf(current, project.lab.productId, project.lab.formatId, project.lab.customMm);
  const nextMm = profile && sizeOf(profile, productId, formatId, customMm);
  // Both drawn at one scale, so a smaller album looks smaller.
  const widest = Math.max(nowMm?.[0] ?? 1, nextMm?.[0] ?? 1);

  const chooseProduct = (p: LabProfile | undefined, next: string): void => {
    setProductId(next);
    setFormatId(p ? (getProduct(p, next)?.formats[0]?.id ?? '') : '');
  };
  const chooseLab = (next: string): void => {
    if (next === CUSTOM_FORMAT_ID) {
      // An own size starts from the format chosen before it. It has no product to choose: the
      // album keeps the DPI and the fold zone of the one it has.
      const from = product?.formats.find((f) => f.id === formatId);
      if (from) setSize([String(from.spreadMm[0]), String(from.spreadMm[1])]);
      setProfileId(project.lab.profileId);
      setProductId(project.lab.productId);
      setFormatId(CUSTOM_FORMAT_ID);
      return;
    }
    const p = props.profiles.find((other) => other.id === next);
    setProfileId(next);
    chooseProduct(p, p?.products[0]?.id ?? '');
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
        className="dialog dialog-medium"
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
            value={custom ? CUSTOM_FORMAT_ID : profileId}
            onChange={(e) => chooseLab(e.target.value)}
          >
            {props.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.lab}
              </option>
            ))}
            <option value={CUSTOM_FORMAT_ID}>{strings.customSize.option}</option>
          </select>
          {custom ? (
            profile && <CustomSizeFields value={size} dpi={profile.dpi} onChange={setSize} />
          ) : (
            <>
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
              <span id={`${id}-format`}>{t.format}</span>
              <ShapeChoice
                labelledBy={`${id}-format`}
                options={formatOptions(product)}
                value={formatId}
                onChange={setFormatId}
              />
            </>
          )}
        </div>
        {nowMm && (
          <div className="shape-change">
            <ShapePreview size={nowMm} scaleTo={widest}>
              {t.now} {nameOf(current, project.lab.productId, project.lab.formatId)}
            </ShapePreview>
            <Icon name="right" />
            <ShapePreview size={nextMm} scaleTo={widest}>
              <strong>{nameOf(profile, productId, formatId)}</strong>
            </ShapePreview>
          </div>
        )}
        <p className="form-hint">{t.note}</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={props.onClose}>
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
