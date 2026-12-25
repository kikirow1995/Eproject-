/** Class names put together, leaving out what does not apply. */
export const cls = (...x: (string | false | null | undefined)[]) => x.filter(Boolean).join(' ')
