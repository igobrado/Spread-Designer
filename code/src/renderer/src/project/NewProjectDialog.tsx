import { useEffect, useId, useRef, useState, type FormEvent, type JSX } from 'react';
import { carouselProfile, labProfiles } from '@shared/carousel';
import { CUSTOM_FORMAT_ID, getProduct, type LabProfile } from '@shared/lab';
import type { Project } from '@shared/model';
import { createProject } from '@shared/project';
import { strings } from '@shared/strings';
import { CustomSizeFields, parseSize, type SizeText } from './CustomSizeFields';
import { formatOptions } from './formatOptions';
import { ShapeChoice, ShapePreview } from './SpreadShape';

interface Props {
  profiles: LabProfile[];
  onCancel(): void;
  /** Receives the new project; the caller asks where to save it. */
  onCreate(project: Project): void;
}

const t = strings.newProject;
const tc = strings.carousel;
const DEFAULT_SLIDES = 5;

export function NewProjectDialog({ profiles: all, onCancel, onCreate }: Props): JSX.Element {
  const profiles = labProfiles(all);
  const instagram = carouselProfile(all);
  const slideProduct = instagram?.products[0];
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [weddingDate, setWeddingDate] = useState('');
  const [profileId, setProfileId] = useState(profiles[0]?.id ?? '');
  const [productId, setProductId] = useState(profiles[0]?.products[0]?.id ?? '');
  const [formatId, setFormatId] = useState(profiles[0]?.products[0]?.formats[0]?.id ?? '');
  const [size, setSize] = useState<SizeText>(['', '']);
  const [paper, setPaper] = useState('');
  const [carousel, setCarousel] = useState(false);
  const [ratio, setRatio] = useState(slideProduct?.formats[0]?.id ?? '');
  const [slidesText, setSlidesText] = useState(String(DEFAULT_SLIDES));
  const [error, setError] = useState<string>();

  const profile = profiles.find((p) => p.id === profileId);
  const product = profile ? getProduct(profile, productId) : undefined;

  useEffect(() => nameRef.current?.focus(), []);

  // A parent choice resets its dependent choices to the first valid option.
  const chooseProduct = (next: LabProfile | undefined, id: string): void => {
    const p = next ? getProduct(next, id) : undefined;
    setProductId(id);
    setFormatId(p?.formats[0]?.id ?? '');
    setPaper('');
  };
  const chooseLab = (id: string): void => {
    if (id === CUSTOM_FORMAT_ID) {
      // An own size starts from the format chosen before it. It has no product: the DPI and the
      // zones come from the first profile, whatever was chosen before.
      const from = product?.formats.find((f) => f.id === formatId);
      if (from) setSize([String(from.spreadMm[0]), String(from.spreadMm[1])]);
      setProfileId(profiles[0]?.id ?? '');
      setProductId(profiles[0]?.products[0]?.id ?? '');
      setFormatId(CUSTOM_FORMAT_ID);
      setPaper('');
      return;
    }
    const next = profiles.find((p) => p.id === id);
    setProfileId(id);
    chooseProduct(next, next?.products[0]?.id ?? '');
  };

  const custom = formatId === CUSTOM_FORMAT_ID;
  const customMm = custom ? parseSize(size) : undefined;
  const sizeMissing = custom && !customMm;

  const spreads = product ? `${product.spreads.min}–${product.spreads.max}` : '';

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!name.trim()) {
      setError(carousel ? tc.nameRequired : t.nameRequired);
      nameRef.current?.focus();
      return;
    }
    if (carousel) {
      if (!instagram || !slideProduct) return;
      const { min, max } = slideProduct.spreads;
      const slides = Number(slidesText);
      if (!Number.isInteger(slides) || slides < min || slides > max)
        return setError(tc.slidesRange(min, max));
      return onCreate(
        createProject({ name, profile: instagram, productId: slideProduct.id, formatId: ratio, slides }),
      );
    }
    if (!profile || sizeMissing) return;
    onCreate(
      createProject({
        name,
        client,
        weddingDate,
        profile,
        productId,
        formatId,
        ...(paper ? { paper } : {}),
        ...(customMm ? { customMm } : {}),
      }),
    );
  };

  const field = (key: string): string => `${id}-${key}`;

  const slideFormat = slideProduct?.formats.find((f) => f.id === ratio);
  const format = product?.formats.find((f) => f.id === formatId);
  const paperMm = custom ? customMm : format?.spreadMm;
  const slides = Number(slidesText);
  const preview =
    carousel && slideProduct && slideFormat ? (
      <ShapePreview
        size={slideFormat.spreadPx}
        slides={Math.min(slideProduct.spreads.max, Math.max(1, Math.floor(slides) || 1))}
      >
        <strong>{tc.ratioOption(slideFormat.name, ...slideFormat.spreadPx)}</strong>
        {tc.slideRange(slideProduct.spreads.min, slideProduct.spreads.max)}
      </ShapePreview>
    ) : (
      profiles.length > 0 && (
        <ShapePreview size={paperMm}>
          {paperMm && <strong>{strings.inspector.sizeMm(...paperMm)}</strong>}
          {!custom && product && (
            <span>
              <span data-testid="spread-range">{spreads}</span> {t.spreads}
            </span>
          )}
        </ShapePreview>
      )
    );

  return (
    <div className="dialog-backdrop">
      <form
        className="dialog dialog-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby={field('title')}
        onSubmit={submit}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        noValidate
        autoComplete="off"
      >
        <h2 id={field('title')} className="dialog-title">
          {t.title}
        </h2>
        {slideProduct && (
          <div className="tabs dialog-tabs" role="group" aria-label={tc.kind}>
            {[false, true].map((kind) => (
              <button
                key={String(kind)}
                type="button"
                className="tab"
                aria-pressed={carousel === kind}
                onClick={() => {
                  setCarousel(kind);
                  setError(undefined);
                }}
              >
                {kind ? tc.carousel : tc.album}
              </button>
            ))}
          </div>
        )}
        <div className="dialog-columns">
          {carousel && slideProduct ? (
            <div className="form-grid">
              <label htmlFor={field('name')}>{tc.name}</label>
              <input
                id={field('name')}
                ref={nameRef}
                className="input"
                spellCheck={false}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(error) && !name.trim()}
                aria-describedby={error ? field('error') : undefined}
              />
              <span id={field('ratio')}>{tc.ratio}</span>
              <ShapeChoice
                labelledBy={field('ratio')}
                single
                options={slideProduct.formats.map((f) => ({
                  id: f.id,
                  name: f.name,
                  label: tc.ratioOption(f.name, ...f.spreadPx),
                  size: f.spreadPx,
                }))}
                value={ratio}
                onChange={setRatio}
              />
              <label htmlFor={field('slides')}>{tc.slides}</label>
              <input
                id={field('slides')}
                className="input"
                type="number"
                min={slideProduct.spreads.min}
                max={slideProduct.spreads.max}
                value={slidesText}
                onChange={(e) => setSlidesText(e.target.value)}
              />
            </div>
          ) : profiles.length === 0 ? (
            <p className="form-error">{t.noProfiles}</p>
          ) : (
            <div className="form-grid">
              <label htmlFor={field('name')}>{t.name}</label>
              <input
                id={field('name')}
                ref={nameRef}
                className="input"
                spellCheck={false}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? field('error') : undefined}
              />

              <label htmlFor={field('client')}>{t.client}</label>
              <input
                id={field('client')}
                className="input"
                spellCheck={false}
                value={client}
                onChange={(e) => setClient(e.target.value)}
              />

              <label htmlFor={field('date')}>{t.weddingDate}</label>
              <input
                id={field('date')}
                className="input"
                spellCheck={false}
                type="date"
                value={weddingDate}
                onChange={(e) => setWeddingDate(e.target.value)}
              />

              <label htmlFor={field('lab')}>{t.lab}</label>
              <select
                id={field('lab')}
                className="input"
                spellCheck={false}
                value={custom ? CUSTOM_FORMAT_ID : profileId}
                onChange={(e) => chooseLab(e.target.value)}
              >
                {profiles.map((p) => (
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
                  <label htmlFor={field('product')}>{t.product}</label>
                  <select
                    id={field('product')}
                    className="input"
                    spellCheck={false}
                    value={productId}
                    onChange={(e) => chooseProduct(profile, e.target.value)}
                  >
                    {profile?.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <span id={field('format')}>{t.format}</span>
                  <ShapeChoice
                    labelledBy={field('format')}
                    options={formatOptions(product)}
                    value={formatId}
                    onChange={setFormatId}
                  />

                  <label htmlFor={field('paper')}>{t.paper}</label>
                  <select
                    id={field('paper')}
                    className="input"
                    spellCheck={false}
                    value={paper}
                    onChange={(e) => setPaper(e.target.value)}
                  >
                    <option value="">{t.noPaper}</option>
                    {product?.papers.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}
          {preview}
        </div>
        {error && (
          <p id={field('error')} className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={onCancel}>
            {t.cancel}
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={!carousel && (profiles.length === 0 || sizeMissing)}
          >
            {t.create}
          </button>
        </div>
      </form>
    </div>
  );
}
