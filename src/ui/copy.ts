import { useStore } from '../model/store'

/** Put words on the clipboard, and say so. Where a browser will not have it, they are put up to be copied by hand. */
export async function copyWords(text: string, done = 'Copied'): Promise<void> {
  const { toast } = useStore.getState()
  try {
    await navigator.clipboard.writeText(text)
    toast(done, 5000)
  } catch {
    // an older way that still works inside another page
    const box = document.createElement('textarea')
    box.value = text
    box.style.cssText = 'position:fixed;top:0;opacity:0'
    document.body.append(box)
    box.select()
    const ok = document.execCommand('copy')
    box.remove()
    toast(ok ? done : 'This browser would not copy it. Hold on the words to choose them, then copy.', 6000)
  }
}
