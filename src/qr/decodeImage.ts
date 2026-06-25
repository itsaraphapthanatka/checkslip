import { Jimp } from 'jimp'
import jsQRImport from 'jsqr'

// jsqr ships as CommonJS; its runtime default IS the function, but NodeNext
// types it as the module namespace. Cast it back to the callable signature.
type JsQR = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
) => { data: string } | null
const jsQR = jsQRImport as unknown as JsQR

/**
 * Decode the QR code embedded in a slip image.
 * Returns the raw QR payload string, or null if no QR was found.
 *
 * Tries the original image first, then a 2x upscale, which helps with the
 * small, low-contrast QR codes printed on many bank slips.
 */
export async function decodeQrFromImage(buf: Buffer): Promise<string | null> {
  const image = await Jimp.read(buf)

  for (const scale of [1, 2]) {
    const img = scale === 1 ? image.clone() : image.clone().scale(scale)
    const { data, width, height } = img.bitmap
    const rgba = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength)
    const code = jsQR(rgba, width, height)
    if (code?.data) return code.data
  }

  return null
}
