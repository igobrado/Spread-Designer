import { useId, useState, type FormEvent, type JSX } from 'react';
import type { Binding, LabProfile } from '@shared/lab';
import {
  draftFromProfile,
  EMPTY_DRAFT,
  profileFromDraft,
  type ProductDraft,
  type ProfileDraft,
} from '@shared/labEdit';
import { strings } from '@shared/strings';
import { Icon } from '../shell/Icon';
import { SpreadShape } from './SpreadShape';

const t = strings.labProfiles;

/**
 * Editor for the user's own lab profile (L3): lab, defaults, products and formats in mm. Main
 * validates it like a built-in profile before saving it in the user's profiles folder.
 */
export function LabProfilesDialog(props: {
  profiles: LabProfile[];
  onSaved(): void;
  onClose(): void;
}): JSX.Element {
  const id = useId();
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState<string>();

  const set = (patch: Partial<ProfileDraft>): void => setDraft((d) => ({ ...d, ...patch }));
  const setProduct = (i: number, patch: Partial<ProductDraft>): void =>
    setDraft((d) => ({ ...d, products: d.products.map((p, k) => (k === i ? { ...p, ...patch } : p)) }));
  const num = (v: string): number => (v.trim() === '' ? Number.NaN : Number(v));

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setSaved(undefined);
    const result = await window.api.lab.saveProfile(profileFromDraft(draft));
    if (result.ok) {
      setErrors([]);
      setSaved(t.saved(draft.lab));
      props.onSaved();
    } else {
      setErrors(result.errors);
    }
  };

  const numberField = (
    key: string,
    label: string,
    value: number,
    onChange: (v: number) => void,
    step = 1,
  ) => (
    <>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input
        id={`${id}-${key}`}
        className="input"
        type="number"
        min={0}
        step={step}
        value={Number.isNaN(value) ? '' : value}
        onChange={(e) => onChange(num(e.target.value))}
      />
    </>
  );

  return (
    <div className="dialog-backdrop">
      <form
        className="dialog dialog-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onSubmit={(e) => void submit(e)}
        onKeyDown={(e) => e.key === 'Escape' && props.onClose()}
        noValidate
        autoComplete="off"
      >
        <h2 id={`${id}-title`} className="dialog-title">
          {t.title}
        </h2>
        <div className="form-grid form-grid-pairs">
          <label htmlFor={`${id}-start`}>{t.startFrom}</label>
          <select
            id={`${id}-start`}
            className="input"
            defaultValue=""
            onChange={(e) => {
              const from = props.profiles.find((p) => p.id === e.target.value);
              setDraft(from ? { ...draftFromProfile(from), lab: t.copyOf(from.lab) } : EMPTY_DRAFT);
            }}
          >
            <option value="">{t.empty}</option>
            {props.profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {t.copyOf(p.lab)}
              </option>
            ))}
          </select>
          <label htmlFor={`${id}-lab`}>{t.lab}</label>
          <input
            id={`${id}-lab`}
            className="input"
            value={draft.lab}
            onChange={(e) => set({ lab: e.target.value })}
          />
          {numberField('dpi', t.dpi, draft.dpi, (dpi) => set({ dpi }))}
          {numberField('margin', t.margin, draft.marginMm, (marginMm) => set({ marginMm }), 0.5)}
          {numberField('safe', t.safe, draft.safeZoneMm, (safeZoneMm) => set({ safeZoneMm }), 0.5)}
          {numberField('gutter', t.gutter, draft.gutterZoneMm, (gutterZoneMm) => set({ gutterZoneMm }), 0.5)}
        </div>
        <p className="form-hint">{t.gutterHint}</p>

        <div className="profile-products">
          {draft.products.map((product, pi) => (
            <fieldset key={pi} className="profile-product" data-testid="profile-product">
              <legend className="section-title">
                {t.product} {pi + 1}
              </legend>
              <button
                type="button"
                className="link-button profile-remove"
                onClick={() => setDraft((d) => ({ ...d, products: d.products.filter((_, k) => k !== pi) }))}
              >
                {t.remove}
              </button>
              <div className="form-grid form-grid-pairs">
                <label htmlFor={`${id}-p${pi}-name`}>{t.productName}</label>
                <input
                  id={`${id}-p${pi}-name`}
                  className="input"
                  value={product.name}
                  onChange={(e) => setProduct(pi, { name: e.target.value })}
                />
                <label htmlFor={`${id}-p${pi}-binding`}>{t.binding}</label>
                <select
                  id={`${id}-p${pi}-binding`}
                  className="input"
                  value={product.binding}
                  onChange={(e) => setProduct(pi, { binding: e.target.value as Binding })}
                >
                  <option value="magazine">{t.magazine}</option>
                  <option value="layflat">{t.layflat}</option>
                </select>
                <label htmlFor={`${id}-p${pi}-min`}>{t.spreads}</label>
                <span className="field-inline">
                  <input
                    id={`${id}-p${pi}-min`}
                    className="input"
                    type="number"
                    min={1}
                    value={Number.isNaN(product.minSpreads) ? '' : product.minSpreads}
                    onChange={(e) => setProduct(pi, { minSpreads: num(e.target.value) })}
                  />
                  –
                  <input
                    aria-label={`${t.spreads} max`}
                    className="input"
                    type="number"
                    min={1}
                    value={Number.isNaN(product.maxSpreads) ? '' : product.maxSpreads}
                    onChange={(e) => setProduct(pi, { maxSpreads: num(e.target.value) })}
                  />
                </span>
              </div>
              <p className="form-hint">{t.formats}</p>
              {product.formats.map((f, fi) => {
                const widest = Math.max(...product.formats.map((x) => x.widthMm || 0));
                const setFormat = (patch: Partial<typeof f>): void =>
                  setProduct(pi, {
                    formats: product.formats.map((x, k) => (k === fi ? { ...x, ...patch } : x)),
                  });
                return (
                  <div key={fi} className="profile-format" data-testid="profile-format">
                    <span className="shape-box">
                      {f.widthMm > 0 && f.heightMm > 0 && (
                        <SpreadShape size={[f.widthMm, f.heightMm]} scaleTo={widest} />
                      )}
                    </span>
                    <input
                      aria-label={t.formatName}
                      placeholder={t.formatName}
                      className="input"
                      value={f.name}
                      onChange={(e) => setFormat({ name: e.target.value })}
                    />
                    <input
                      aria-label={t.width}
                      placeholder={t.width}
                      className="input"
                      type="number"
                      min={0}
                      step={0.5}
                      value={Number.isNaN(f.widthMm) || f.widthMm === 0 ? '' : f.widthMm}
                      onChange={(e) => setFormat({ widthMm: num(e.target.value) })}
                    />
                    ×
                    <input
                      aria-label={t.height}
                      placeholder={t.height}
                      className="input"
                      type="number"
                      min={0}
                      step={0.5}
                      value={Number.isNaN(f.heightMm) || f.heightMm === 0 ? '' : f.heightMm}
                      onChange={(e) => setFormat({ heightMm: num(e.target.value) })}
                    />
                    <button
                      type="button"
                      className="icon-button icon-button-sm"
                      aria-label={f.name ? `${t.remove}: ${f.name}` : t.remove}
                      title={t.remove}
                      onClick={() => setProduct(pi, { formats: product.formats.filter((_, k) => k !== fi) })}
                    >
                      <Icon name="close" />
                    </button>
                  </div>
                );
              })}
              <div className="frame-actions">
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() =>
                    setProduct(pi, { formats: [...product.formats, { name: '', widthMm: 0, heightMm: 0 }] })
                  }
                >
                  <Icon name="plus" />
                  {t.addFormat}
                </button>
              </div>
            </fieldset>
          ))}
          <button
            type="button"
            className="button button-quiet"
            onClick={() =>
              setDraft((d) => ({ ...d, products: [...d.products, EMPTY_DRAFT.products[0] as ProductDraft] }))
            }
          >
            <Icon name="plus" />
            {t.addProduct}
          </button>
        </div>

        {errors.length > 0 && (
          <div className="form-error" role="alert" data-testid="profile-errors">
            {t.invalid}
            <ul>
              {errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}
        {saved && (
          <p className="form-hint" role="status" data-testid="profile-saved">
            {saved}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={props.onClose}>
            {t.close}
          </button>
          <button type="submit" className="button button-primary">
            {t.save}
          </button>
        </div>
      </form>
    </div>
  );
}
