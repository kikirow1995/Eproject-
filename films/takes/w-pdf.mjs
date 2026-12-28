// Harbour House's own report, as the app makes it: the PDF's bytes out to disk.
import { biz } from './work.mjs'
import { writeFileSync } from 'node:fs'
const p = await biz('laptop')
const out = await p.wait(async () => {
  const { useStore: S } = await import('/src/model/store.ts'), { pdfFile } = await import('/src/certs/pdf.ts'), { FORM } = await import('/src/certs/forms.ts').catch(() => ({}))
  await S.getState().openProject(S.getState().index.find((m) => m.name === 'Harbour House').id); const { project: q, settings: s } = S.getState(), c = q.certificates[0]
  const forms = FORM ?? (await import('/src/certs/index.ts')).FORM, f = await pdfFile(c, forms[c.formId], q, s), b = new Uint8Array(await f.blob.arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); return { name: f.name, b64: btoa(t) }
})
writeFileSync(`${process.env.FILMS}/pdf/work-eicr.pdf`, Buffer.from(out.b64, 'base64')); console.log(out.name, out.b64.length, p.errors.slice(0, 3)); await p.close()
