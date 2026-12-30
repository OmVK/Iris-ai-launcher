import qrcode from 'qrcode-generator'

const QUIET_ZONE = 1

const utf8Bytes = (text) => Array.from(new TextEncoder().encode(text))

const escapeWifiValue = (value) => value.replace(/([\\;,:"])/g, '\\$1')

export function buildWifiQrContent(ssid, password, type = 'WPA') {
  const name = escapeWifiValue(ssid)
  if (!password) return `WIFI:S:${name};T:nopass;;`
  return `WIFI:S:${name};T:${type};P:${escapeWifiValue(password)};;`
}

export function createQrPath(text) {
  qrcode.stringToBytes = utf8Bytes
  try {
    const qr = qrcode(0, 'L')
    qr.addData(text, 'Byte')
    qr.make()
    const count = qr.getModuleCount()
    let path = ''
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (!qr.isDark(row, col)) continue
        const start = col
        while (col + 1 < count && qr.isDark(row, col + 1)) col++
        const width = col - start + 1
        path += `M${start + QUIET_ZONE} ${row + QUIET_ZONE}h${width}v1h-${width}z`
      }
    }
    return { path, size: count + QUIET_ZONE * 2 }
  } catch {
    return null
  }
}
