import type { JSX, ReactNode } from 'react';

type Size = readonly [number, number];

/** A spread, or a row of slides, drawn as empty paper in its true proportions. */
export function SpreadShape(props: {
  /** Width and height in any unit; for slides, of one slide. */
  size: Size;
  /** Drawn as this many slides side by side instead of two pages. */
  slides?: number;
  /** Longest side in the same unit, when shapes are compared with each other. */
  scaleTo?: number;
}): JSX.Element {
  const [w, h] = props.size;
  const parts = props.slides ?? 2;
  const width = props.slides ? w * props.slides : w;
  const cuts = Array.from({ length: parts - 1 }, (_, i) => ((i + 1) * width) / parts);
  return (
    <svg
      className="spread-shape"
      viewBox={`0 0 ${width} ${h}`}
      style={props.scaleTo ? { width: `${(width / props.scaleTo) * 100}%` } : undefined}
      aria-hidden="true"
    >
      <rect width={width} height={h} />
      {cuts.map((x) => (
        <line key={x} x1={x} x2={x} y1={0} y2={h} />
      ))}
    </svg>
  );
}

export interface ShapeOption {
  id: string;
  name: string;
  /** Read out and shown as the tooltip: the name with its size. */
  label: string;
  size: Size;
}

/** A choice of formats, each drawn in its proportions at one scale. */
export function ShapeChoice(props: {
  /** Id of the element that names the group. */
  labelledBy: string;
  options: readonly ShapeOption[];
  value: string;
  /** One page instead of two: the slide of a carousel. */
  single?: boolean;
  onChange(id: string): void;
}): JSX.Element {
  const largest = Math.max(...props.options.map((o) => o.size[0]));
  return (
    <div className="shape-choice" role="radiogroup" aria-labelledby={props.labelledBy}>
      {props.options.map((o) => (
        <label key={o.id} className="shape-option" title={o.label}>
          <input
            type="radio"
            name={props.labelledBy}
            aria-label={o.label}
            checked={o.id === props.value}
            onChange={() => props.onChange(o.id)}
          />
          <span className="shape-box">
            <SpreadShape size={o.size} scaleTo={largest} {...(props.single ? { slides: 1 } : {})} />
          </span>
          {o.name}
        </label>
      ))}
    </div>
  );
}

/** Paper on the grey of the canvas, with a caption: what a choice in a dialog will give. */
export function ShapePreview(props: {
  size: Size | undefined;
  slides?: number;
  scaleTo?: number;
  children: ReactNode;
}): JSX.Element {
  const { size, slides, scaleTo } = props;
  return (
    <figure className="shape-preview">
      {size && <SpreadShape size={size} {...(slides ? { slides } : {})} {...(scaleTo ? { scaleTo } : {})} />}
      <figcaption>{props.children}</figcaption>
    </figure>
  );
}
