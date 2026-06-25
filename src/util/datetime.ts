/**
 * Current time as an ISO-8601 string with a fixed UTC offset (default +07:00,
 * Bangkok). KBank APIs expect requestDt/rqDt in this form, e.g.
 * "2026-06-26T00:08:20.000+07:00".
 */
export function isoNowWithOffset(offsetHours = 7): string {
  const shifted = new Date(Date.now() + offsetHours * 3_600_000)
  const p = (n: number, len = 2) => String(n).padStart(len, '0')
  const sign = offsetHours >= 0 ? '+' : '-'
  const oh = p(Math.floor(Math.abs(offsetHours)))
  const om = p(Math.round((Math.abs(offsetHours) % 1) * 60))
  return (
    `${shifted.getUTCFullYear()}-${p(shifted.getUTCMonth() + 1)}-${p(shifted.getUTCDate())}` +
    `T${p(shifted.getUTCHours())}:${p(shifted.getUTCMinutes())}:${p(shifted.getUTCSeconds())}` +
    `.${p(shifted.getUTCMilliseconds(), 3)}${sign}${oh}:${om}`
  )
}
