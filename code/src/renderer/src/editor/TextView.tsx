import { useEffect, useRef, type JSX, type PointerEvent } from 'react';
import type { TextBox } from '@shared/model';
import { textBoxStyle } from '@shared/text';

/**
 * A text box on the spread (T1), drawn in mm with the same style export uses. Double-click to
 * type; the text is stored when the box loses focus, so one edit is one undo step.
 */
export function TextView(props: {
  box: TextBox;
  selected: boolean;
  editing: boolean;
  onPointerDown(e: PointerEvent, box: TextBox): void;
  onDoubleClick(box: TextBox): void;
  onCommit(box: TextBox, text: string): void;
}): JSX.Element {
  const { box, selected, editing } = props;
  const ref = useRef<HTMLDivElement>(null);

  // The text is written to the DOM directly: React must not fight the browser while typing.
  useEffect(() => {
    const el = ref.current;
    if (el && !editing && el.innerText !== box.text) el.innerText = box.text;
  }, [box.text, editing]);

  useEffect(() => {
    const el = ref.current;
    if (!editing || !el) return;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  }, [editing]);

  const s = textBoxStyle(box);
  return (
    <div
      ref={ref}
      className="text-box"
      data-testid="text-box"
      data-text-id={box.id}
      data-selected={selected || undefined}
      data-editing={editing || undefined}
      contentEditable={editing ? 'plaintext-only' : false}
      suppressContentEditableWarning
      spellCheck={false}
      style={{
        left: s.left,
        top: s.top,
        width: s.width,
        height: s.height,
        zIndex: box.z,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        lineHeight: s.lineHeight,
        textAlign: s.textAlign,
        color: s.color,
      }}
      onPointerDown={(e) => !editing && props.onPointerDown(e, box)}
      onDoubleClick={() => props.onDoubleClick(box)}
      onBlur={() => editing && props.onCommit(box, ref.current?.innerText ?? box.text)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') ref.current?.blur();
        e.stopPropagation();
      }}
    />
  );
}
