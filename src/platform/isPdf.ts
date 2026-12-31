// Whether a file is a PDF. By itself, because anything may be handed to the app from its first page on: what opens one is big,
// and is only fetched for one (see pdf.ts).

export const isPdf = (file: File): boolean => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
/** Whether it is one, going by what is in it: a phone does not always say what a file from another app is, nor keep the end of its name. Some have a few other words in front. */
export const holdsPdf = async (file: Blob): Promise<boolean> => /%PDF-\d/.test(await file.slice(0, 1024).text().catch(() => ''))
