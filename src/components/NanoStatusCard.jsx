import { NANO_STATUS_TEXT } from '../utils/nanoClient'

const toMb = (bytes) => Math.round(bytes / (1024 * 1024))

export default function NanoStatusCard({ nano, onDownload, onRefresh }) {
  const { status, downloadedBytes, totalBytes, error } = nano
  const percent = totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : null
  const buttonClass = 'px-3 py-1.5 rounded bg-primary-fixed-dim/20 border border-primary-fixed-dim/40 text-primary-fixed-dim font-bold active:scale-95 transition-transform text-[11px]'

  return (
    <div className="p-2.5 bg-primary-fixed-dim/5 border border-primary-fixed-dim/30 rounded text-[11px] text-on-surface-variant leading-relaxed space-y-2">
      <p className="font-bold text-primary-fixed-dim" role="status">
        GEMINI NANO: {status ? NANO_STATUS_TEXT[status] || NANO_STATUS_TEXT.unavailable : 'Checking...'}
        {status === 'downloading' && percent !== null && ` ${percent}% of ${toMb(totalBytes)} MB`}
      </p>
      {status === 'downloading' && percent !== null && (
        <div className="h-1 rounded bg-white/10 overflow-hidden">
          <div className="h-full bg-primary-fixed-dim" style={{ width: `${percent}%` }} />
        </div>
      )}
      {error && <p className="text-red-400">{error}</p>}
      {status === 'downloadable' && <p>Android downloads the model once. It is large, so use Wi-Fi.</p>}
      {status === 'unavailable' && <p>Google supports the Pixel 9, 10 and 11 series (not the 9a) and some Samsung, Xiaomi, OnePlus and other phones. The bootloader must be locked and Android AICore up to date.</p>}
      <p>Chats are answered on this phone and never switch to an online AI. IRIS searches the web only if you turn on Web Search or choose Research. Photos are read on this phone too, one at a time. Copilot does not use Gemini Nano; it uses your saved Gemini or Groq key.</p>
      <div className="flex gap-2">
        {status === 'downloadable' && <button type="button" onClick={onDownload} className={buttonClass}>DOWNLOAD</button>}
        {status && status !== 'available' && <button type="button" onClick={onRefresh} className={buttonClass}>CHECK AGAIN</button>}
      </div>
    </div>
  )
}
