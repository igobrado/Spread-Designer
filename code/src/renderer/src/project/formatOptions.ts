import type { LabProduct } from '@shared/lab';
import type { ShapeOption } from './SpreadShape';

/** The formats of a product, for choosing one by its shape. */
export const formatOptions = (product: LabProduct | undefined): ShapeOption[] =>
  (product?.formats ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    label: `${f.name} — ${f.spreadMm[0]} × ${f.spreadMm[1]} mm`,
    size: f.spreadMm,
  }));
