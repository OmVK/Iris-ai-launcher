import React, { useState } from 'react'
import HapticFeedback from '../../utils/HapticFeedback'
import { hasVaultPin, setVaultPin } from '../../utils/vaultPin'
import PinKeypad from '../PinKeypad'

export default function SetupVaultStep({ onNext }) {
  const [saved, setSaved] = useState(hasVaultPin)
  const [firstPin, setFirstPin] = useState('')
  const [pin, setPin] = useState('')
  const [message, setMessage] = useState('')

  const handleKeyPress = async (num) => {
    if (saved || pin.length >= 4) return
    const next = pin + num
    setPin(next)
    HapticFeedback.light()
    if (next.length < 4) return

    if (!firstPin) {
      setFirstPin(next)
      setMessage('')
    } else if (next === firstPin && await setVaultPin(next).catch(() => false)) {
      setSaved(true)
      HapticFeedback.double()
    } else {
      setMessage(next === firstPin ? 'PIN could not be saved. Try again.' : 'PINs did not match. Start again.')
      setFirstPin('')
      HapticFeedback.error()
    }
    setPin('')
  }

  return (
    <div className="space-y-4 animate-fade-in text-center">
      <div className="border-b border-white/10 pb-3">
        <h2 className="text-base font-bold text-primary-fixed-dim uppercase tracking-widest">
          Vault Security
        </h2>
        <p className="text-[10.5px] text-on-surface-variant/70 uppercase tracking-wider mt-0.5">
          Personal 4-Digit PIN
        </p>
      </div>

      <p className="bg-black/50 border border-primary-fixed-dim/20 rounded-xl p-3 text-left text-[11px] text-white/90 leading-relaxed font-sans">
        Your PIN or fingerprint opens the IRIS Private Vault and locked apps. If you skip this step, the current time (HHMM) opens the vault once, then you choose a PIN.
      </p>

      <p className="text-[10.5px] uppercase tracking-widest text-on-surface-variant/70 font-bold">
        {saved ? 'VAULT PIN IS SET' : firstPin ? 'CONFIRM YOUR PIN' : 'CREATE YOUR PIN'}
      </p>

      {!saved && (
        <div className="flex flex-col items-center gap-3">
          <div className="flex justify-center gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`w-3 h-3 rounded-full border border-primary-fixed-dim/40 ${pin.length > i ? 'bg-primary-fixed-dim' : 'bg-black/40'}`}
              />
            ))}
          </div>
          {message && <p className="text-[10.5px] text-error uppercase">{message}</p>}
          <PinKeypad onKeyPress={handleKeyPress} onBackspace={() => setPin(p => p.slice(0, -1))} onClear={() => setPin('')} />
        </div>
      )}

      <button
        type="button"
        onClick={onNext}
        className="w-full py-2.5 bg-primary-fixed-dim/20 border border-primary-fixed-dim/50 text-primary-fixed-dim font-bold rounded-xl hover:bg-primary-fixed-dim/30 transition-all active:scale-95 uppercase tracking-widest text-xs shadow-[0_0_20px_rgba(var(--primary-rgb),0.2)] mt-1"
      >
        {saved ? 'CONTINUE' : 'SKIP FOR NOW'}
      </button>
    </div>
  )
}
