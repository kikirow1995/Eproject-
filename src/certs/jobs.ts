// How a job is called where nobody has named it, and how an address typed in one box is taken apart.

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i

/** An address as it is typed in one box, as the address and its postcode. */
export function splitAddress(text: string): { address: string; postcode: string } {
  const lines = text.split('\n').map((x) => x.trim()).filter(Boolean)
  const last = lines[lines.length - 1] ?? ''
  if (lines.length > 1 && POSTCODE.test(last)) return { address: lines.slice(0, -1).join('\n'), postcode: last }
  // written on the end of the last line: "14 Elm Road, Leeds LS1 4AB"
  const m = /^(.*?)[,\s]+([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})$/i.exec(last)
  if (m) return { address: [...lines.slice(0, -1), m[1]].join('\n'), postcode: m[2] }
  return { address: lines.join('\n'), postcode: '' }
}

/** The name of a job nobody has named: where it is, or who it is for. */
export const jobName = (client: string, address: string): string => address.split('\n')[0].trim() || client.trim() || UNNAMED
export const UNNAMED = 'Certificates'
