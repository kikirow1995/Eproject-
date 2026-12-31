// Handing a finished file to someone: through the phone's own Share sheet (email, messages, Files)
// where there is one, and as an ordinary download everywhere else.

import { downloadBlob, marked } from '../model/actions'

/** `saved`: downloaded instead. `cancelled`: the sheet was put away without choosing anywhere. */
export type Sent = 'sent' | 'saved' | 'cancelled'

const asFile = (blob: Blob, name: string) => (typeof File === 'undefined' ? undefined : new File([blob], name, { type: blob.type || 'application/octet-stream' }))

/** Would sending open the Share sheet here? Not on a desktop, where it is little use, and not in a frame, where it is not allowed. */
export function canSend(type = 'application/pdf', name = 'file.pdf'): boolean {
  if (typeof window === 'undefined' || window.top !== window.self || !matchMedia('(pointer: coarse)').matches) return false
  const file = asFile(new Blob(['x'], { type }), name)
  return !!file && !!navigator.canShare?.({ files: [file] })
}

/** Opens WhatsApp with the words in it, at whoever has that number. With no number, or one that could not be a mobile (a landline, or two of them in one box), it asks there who it is for. */
export function whatsApp(text: string, phone = ''): string {
  const n = phone.replace(/[^\d+]/g, '').replace(/^(\+|00)/, '').replace(/^(44)?0/, '44')
  const mobile = n.startsWith('44') ? /^447\d{9}$/.test(n) : /^\d{9,15}$/.test(n)
  return `https://wa.me/${mobile ? n : ''}?text=${encodeURIComponent(text)}`
}

export async function sendFile(made: Blob, called: string, title: string, text = ''): Promise<Sent> {
  const [blob, name] = marked(made, called)
  const file = asFile(blob, name)
  if (file && canSend(file.type, name)) {
    try {
      await navigator.share({ files: [file], title, ...(text ? { text } : {}) })
      return 'sent'
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return 'cancelled'
      // anything else, such as a phone that took too long making the file: it is still saved
    }
  }
  await downloadBlob(blob, name)
  return 'saved'
}

/** For where there is no Share sheet: the file is saved, to be attached by hand to an email that opens with the words in it. A web page cannot do that part. */
export async function writeEmail(file: { blob: Blob; name: string }, email: string, title: string, text: string): Promise<void> {
  await downloadBlob(file.blob, file.name)
  const a = document.createElement('a')
  a.href = `mailto:${encodeURIComponent(email.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`
  a.click()
}
