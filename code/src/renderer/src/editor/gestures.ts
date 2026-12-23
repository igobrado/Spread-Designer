/** MIME type of a photo dragged from the photo strip onto a spread. */
export const PHOTO_DRAG_TYPE = 'application/x-sd-photo';
/** Set as well when the photo is dragged off a spread, to that spread's id: the drop moves it. */
export const SPREAD_DRAG_TYPE = 'application/x-sd-from-spread';

let gesture = 0;
/** A merge key for one gesture: all store updates of one drag become one undo step. */
export const newGestureKey = (kind: string): string => `${kind}-${++gesture}`;
