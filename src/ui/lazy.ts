/** Fetch a part of the app that loads on demand, trying once more if the first request fails. */
export const twice = <T>(load: () => Promise<T>): Promise<T> =>
  load().catch(
    () =>
      new Promise<T>((resolve, reject) => {
        setTimeout(() => load().then(resolve, reject), 900)
      }),
  )
