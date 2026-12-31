// Reading a company's logo in. A logo saved from a phone or an email usually has a
// wide blank edge and a background that is not quite white: the edge is cut off, so
// that it is not printed small, and the background is made white, so that no box
// shows round it on the page.

export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

const CLEAR = 12
/** Paper, or as near to it as a photo or a JPEG gets. */
const pale = (d: Uint8ClampedArray, i: number) => Math.min(d[i], d[i + 1], d[i + 2]) >= 243

/** The part of a picture with something in it, and whether it stands on white. Undefined: it is blank. */
export function inkBox({ data, width, height }: Pixels): { x: number; y: number; w: number; h: number; white: boolean } | undefined {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((k) => k * 4)
  const white = corners.every((i) => data[i + 3] >= CLEAR && pale(data, i))
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] < CLEAR || (white && pale(data, i))) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  return x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, white }
}

/** Make what is nearly white, white. */
export function whiten({ data }: Pixels) {
  for (let i = 0; i < data.length; i += 4) if (pale(data, i)) data[i] = data[i + 1] = data[i + 2] = 255
}

/** A picture chosen for a logo, trimmed and at a size that stores and prints sensibly: it is at most 62 mm wide on paper, where 480 dots is close to 200 to the inch, and it is kept with every certificate that is issued. Rejects one that cannot be read. */
export async function readLogo(file: Blob, max = 480): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((ok, bad) => {
      img.onload = () => ok()
      img.onerror = () => bad(new Error('not a picture'))
      img.src = url
    })
    if (!img.width || !img.height) throw new Error('nothing in it')
    const draw = (w: number, h: number, from?: { x: number; y: number; w: number; h: number }) => {
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w))
      c.height = Math.max(1, Math.round(h))
      const g = c.getContext('2d', { willReadFrequently: true })!
      g.imageSmoothingQuality = 'high'
      const f = from ?? { x: 0, y: 0, w: img.width, h: img.height }
      g.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, c.width, c.height)
      return { c, g }
    }
    // found on a smaller copy: a photo straight from a camera is too big to go through dot by dot
    const k = Math.min(1, 1600 / Math.max(img.width, img.height))
    const look = draw(img.width * k, img.height * k)
    const box = inkBox(look.g.getImageData(0, 0, look.c.width, look.c.height))
    const edge = box ? Math.max(box.w, box.h) * 0.015 : 0
    const part = box && {
      x: Math.max(0, (box.x - edge) / k),
      y: Math.max(0, (box.y - edge) / k),
      w: 0,
      h: 0,
    }
    if (part && box) {
      part.w = Math.min(img.width, (box.x + box.w + edge) / k) - part.x
      part.h = Math.min(img.height, (box.y + box.h + edge) / k) - part.y
    }
    const [w, h] = part ? [part.w, part.h] : [img.width, img.height]
    const fit = Math.min(1, max / Math.max(w, h))
    const { c, g } = draw(w * fit, h * fit, part)
    const px = g.getImageData(0, 0, c.width, c.height)
    if (box?.white) {
      whiten(px)
      g.putImageData(px, 0, 0)
    }
    // It is kept with every certificate and every client's copy, so in whichever form is
    // smaller: a JPEG for one that came from a photo, unless it has a clear background.
    const png = c.toDataURL('image/png')
    for (let i = 3; i < px.data.length; i += 4) if (px.data[i] < 255) return png
    const jpeg = c.toDataURL('image/jpeg', 0.92)
    return jpeg.length < png.length ? jpeg : png
  } finally {
    URL.revokeObjectURL(url)
  }
}
