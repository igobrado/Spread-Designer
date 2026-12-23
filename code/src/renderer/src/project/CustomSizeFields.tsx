import { useId, type JSX } from 'react';
import { customFormat, isValidCustomSize, MAX_SPREAD_MM, MIN_SPREAD_MM } from '@shared/lab';
import { strings } from '@shared/strings';

const t = strings.customSize;

/** What is typed for an own spread size: width and height in mm. */
export type SizeText = readonly [string, string];

/** The typed size, or undefined while it is not a usable one. */
export function parseSize(text: SizeText): [number, number] | undefined {
  // A comma is accepted as the decimal sign too.
  const [w, h] = text.map((v) => (v.trim() === '' ? NaN : Number(v.replace(',', '.'))));
  const size: [number, number] = [w ?? NaN, h ?? NaN];
  return isValidCustomSize(size) ? size : undefined;
}

/** Rows of a form grid for an own spread size, with the page and file size it gives (L1). */
export function CustomSizeFields(props: {
  value: SizeText;
  dpi: number;
  onChange(value: SizeText): void;
}): JSX.Element {
  const id = useId();
  const { value, onChange } = props;
  const size = parseSize(value);
  const format = size && customFormat(props, size);
  const round = (v: number): number => Math.round(v * 10) / 10;
  return (
    <>
      <label htmlFor={`${id}-w`}>{t.width}</label>
      <input
        id={`${id}-w`}
        className="input"
        inputMode="decimal"
        value={value[0]}
        onChange={(e) => onChange([e.target.value, value[1]])}
      />
      <label htmlFor={`${id}-h`}>{t.height}</label>
      <input
        id={`${id}-h`}
        className="input"
        inputMode="decimal"
        value={value[1]}
        onChange={(e) => onChange([value[0], e.target.value])}
      />
      <span />
      <span className={size ? 'form-hint' : 'form-error'} data-testid="custom-size-result">
        {size && format
          ? `${t.hint} ${t.result(round(size[0] / 2), round(size[1]), ...format.spreadPx)}`
          : t.invalid(MIN_SPREAD_MM, MAX_SPREAD_MM)}
      </span>
    </>
  );
}
