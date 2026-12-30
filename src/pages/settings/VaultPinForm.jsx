import { useState } from 'react'
import { setVaultPin } from '../../utils/vaultPin'

export default function VaultPinForm() {
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [message, setMessage] = useState(null)

  const handleSave = async () => {
    if (!/^\d{4}$/.test(pin)) return setMessage({ ok: false, text: 'PIN must be 4 digits' })
    if (pin !== confirmPin) return setMessage({ ok: false, text: 'PINs do not match' })
    const saved = await setVaultPin(pin).catch(() => false)
    setMessage(saved ? { ok: true, text: 'Vault PIN updated' } : { ok: false, text: 'PIN could not be saved' })
    setPin('')
    setConfirmPin('')
  }

  const inputProps = {
    type: 'password',
    inputMode: 'numeric',
    autoComplete: 'off',
    maxLength: 4,
    className: 'w-full bg-black/30 border border-outline-variant/30 rounded px-2 py-1.5 text-xs font-mono-data text-white focus:outline-none focus:border-primary-fixed-dim/60'
  }
  const digits = (e) => e.target.value.replace(/\D/g, '')

  return (
    <div className="border-t border-white/5 pt-3">
      <p className="text-[10.5px] text-on-surface-variant/40 uppercase mb-2">CHANGE VAULT PIN</p>
      <div className="grid grid-cols-3 gap-1.5">
        <input {...inputProps} placeholder="NEW PIN" aria-label="New vault PIN" value={pin} onChange={e => setPin(digits(e))} />
        <input {...inputProps} placeholder="CONFIRM" aria-label="Confirm vault PIN" value={confirmPin} onChange={e => setConfirmPin(digits(e))} />
        <button onClick={handleSave} className="rounded text-[10.5px] font-mono-data font-bold uppercase bg-primary-fixed-dim/20 border border-primary-fixed-dim/40 text-primary-fixed-dim active:scale-95 transition-transform">
          SAVE PIN
        </button>
      </div>
      {message && <p className={`text-[10px] mt-1 uppercase ${message.ok ? 'text-green-400' : 'text-error'}`}>{message.text}</p>}
    </div>
  )
}
