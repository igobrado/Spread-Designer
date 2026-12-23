/** True when a key press belongs to a text field rather than to an app shortcut. */
export function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

const NOT_TEXT = /^(range|checkbox|radio|color|button|submit)$/;

/** True when undo belongs to the text being typed. A slider or checkbox changes the album instead. */
export function isEditingText(target: EventTarget | null): boolean {
  if (target instanceof HTMLSelectElement) return false;
  return isTyping(target) && !(target instanceof HTMLInputElement && NOT_TEXT.test(target.type));
}
