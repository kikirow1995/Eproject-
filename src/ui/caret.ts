// The cursor, in a box of more than one line that has words in it already. Left to itself a browser puts it before them, and whatever is
// typed next goes there too. In a box of one line it is after them as it is.

/** After what is there. As the `ref` of a box that takes the cursor by itself (`autoFocus`) it is done once, when the box comes up. */
export const afterIt = (el: Element | null | undefined): void => {
  if (el instanceof HTMLTextAreaElement) el.setSelectionRange(el.value.length, el.value.length)
}

/** Puts the cursor in it, after what is there. */
export const typeOn = (el: HTMLElement | null | undefined, preventScroll = true): void => {
  el?.focus({ preventScroll })
  afterIt(el)
}
