/** View of the open spread, for the toolbar and commands; set while a spread is shown. */
export const canvasView: {
  zoomIn?(): void;
  zoomOut?(): void;
  fit?(): void;
  /** Middle of the view along the spread, mm. */
  middle?(): number;
} = {};
