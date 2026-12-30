import React, { useState, useEffect, useRef, useCallback } from 'react'
import { logNotification, authenticateBiometric, authorizeVaultSession, recordFailedVaultAttempt, getVaultLockoutMs } from './LauncherPlugin'
import PinKeypad from './PinKeypad'
import ChronoClockDial from './ChronoClockDial'
import ThreatPhotoCapture from './ThreatPhotoCapture'
import HapticFeedback from '../utils/HapticFeedback'
import { hasVaultPin, checkVaultPin, setVaultPin } from '../utils/vaultPin'
import { saveThreatPhoto } from '../utils/vaultMedia'

let lockoutUntil = 0

const LOG_LIST_TEMPLATE = [
  "SYS: [0.0s] CHRONO-PASSKEY NETWORK SYNCHRONIZER ONLINE...",
  "SYS: [0.3s] PAGING SYSTEM REALTIME CLOCK MODULE...",
  "SYS: [0.6s] PASSKEY VERIFIER READY",
  "SYS: [0.9s] VAULT ENVELOPE ARMED. ENCRYPTED PASSCODE SYNCED.",
  "SYS: [1.2s] AWAITING PIN ENTRY FOR SYSTEM VAULT..."
]

export default function ChronoPinLock({ onUnlockSuccess, onClose, source }) {
  const [, setCurrentTime] = useState(new Date())
  const [pinInput, setPinInput] = useState('')
  const [logs, setLogs] = useState([])
  const [statusState, setStatusState] = useState('AWAITING_PASSKEY') // 'AWAITING_PASSKEY' | 'VALIDATING' | 'GRANTED' | 'DENIED'
  const [isShaking, setIsShaking] = useState(false)
  const [mode, setMode] = useState('UNLOCK')
  const [usesClockCode] = useState(() => !hasVaultPin())
  const newPinRef = useRef('')
  const grantAccessRef = useRef(null)
  const verifyPinRef = useRef(null)
  const consoleEndRef = useRef(null)
  const biometricTimeoutRef = useRef(null)
  const mountedRef = useRef(true)
  const onUnlockSuccessRef = useRef(onUnlockSuccess)
  onUnlockSuccessRef.current = onUnlockSuccess

  const addLog = useCallback((text) => {
    const timestamp = new Date().toLocaleTimeString([], { hour12: false })
    setLogs(prev => [...prev, `[${timestamp}] ${text}`])
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (biometricTimeoutRef.current) clearTimeout(biometricTimeoutRef.current)
    }
  }, [])

  // Live ticking clock syncer (updates time every 1s — sufficient for PIN validation)
  useEffect(() => {
    const clockTimer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)

    // Initial technical logging sequence
    let currentLogIndex = 0
    const logTimer = setInterval(() => {
      if (currentLogIndex < LOG_LIST_TEMPLATE.length) {
        addLog(LOG_LIST_TEMPLATE[currentLogIndex])
        currentLogIndex++
      } else {
        clearInterval(logTimer)
      }
    }, 200)

    return () => {
      clearInterval(clockTimer)
      clearInterval(logTimer)
    }
  }, [addLog])

  // Silent WebRTC Security Camera Capture
  const captureThreatPhoto = useCallback(async () => {
    if (!mountedRef.current) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
      const video = document.createElement('video')
      video.srcObject = stream
      video.play()

      // Wait a tiny bit for the camera to auto-expose and focus
      await new Promise(resolve => setTimeout(resolve, 800))

      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth || 640
      canvas.height = video.videoHeight || 480
      const ctx = canvas.getContext('2d')
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      
      const dataUri = canvas.toDataURL('image/jpeg', 0.8) // Compressed JPEG
      
      stream.getTracks().forEach(t => t.stop())

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
      const prefix = source === 'private' ? 'Private_Threat_' : 'Threat_'
      await saveThreatPhoto(`${prefix}${timestamp}`, dataUri)

      addLog(`SYS: [SECURITY] THREAT PHOTO CAPTURED AND STORED.`)

    } catch(err) {
      addLog(`SYS: [WARNING] CAMERA SENSOR ACCESS DENIED OR FAILED.`)
    }
  }, [source, addLog])

  // Biometric Auth Hook
  useEffect(() => {
    const runBiometric = async () => {
      addLog("SYS: CHECKING BIOMETRIC HARDWARE STATUS...")
      try {
        const { NativeBiometric } = await import('@capgo/capacitor-native-biometric')
        const avail = await NativeBiometric.isAvailable()
        
        if (avail.isAvailable) {
          await NativeBiometric.verifyIdentity({
            reason: "Authenticate to access Iris Vault",
            title: "Iris Security"
          })
          addLog("SYS: BIOMETRIC IDENTITY CONFIRMED. ACCESS GRANTED.")
          if (mountedRef.current) await grantAccessRef.current('fingerprint')
        } else {
          addLog("SYS: BIOMETRIC HARDWARE UNAVAILABLE. FALLING BACK TO PIN.")
          // Don't capture threat if hardware is just unavailable
        }
      } catch (e) {
        const msg = e?.message || 'Cancelled'
        addLog(`SYS: BIOMETRIC AUTHENTICATION FAILED OR CANCELLED: ${msg}`)
        const isBenignCancel = /cancel|negative|user|dismiss|fallback/i.test(msg)
        if (!isBenignCancel) {
          if (msg.includes("Too many") || msg.includes("lockout")) {
            logNotification('BIOMETRIC', 'Scanner temporarily locked out. Please use your PIN.', 'error')
          }
          captureThreatPhoto()
        }
      }
    }
    // Delay slightly to let the UI render the lock screen first
    biometricTimeoutRef.current = setTimeout(runBiometric, 500)
    return () => { if (biometricTimeoutRef.current) clearTimeout(biometricTimeoutRef.current) }
  }, [addLog, captureThreatPhoto])

  // Auto-scroll the terminal logs console to bottom
  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [logs])

  // Calculate dynamic active PINs based on clock + optional salt offset
  const getCorrectPins = () => {
    const rawOffset = parseInt(localStorage.getItem('iris_chrono_pin_offset') || '0', 10)
    const offsetMinutes = isNaN(rawOffset) ? 0 : rawOffset
    const targetDate = new Date(Date.now() + offsetMinutes * 60 * 1000)

    const h24 = targetDate.getHours()
    const minutes = String(targetDate.getMinutes()).padStart(2, '0')
    const h24Str = String(h24).padStart(2, '0')
    
    const h12 = h24 % 12
    const h12Str = String(h12 === 0 ? 12 : h12).padStart(2, '0')
    
    return [
      `${h24Str}${minutes}`,
      `${h12Str}${minutes}`
    ]
  }

  const resetInput = () => {
    setPinInput('')
    setStatusState('AWAITING_PASSKEY')
    setIsShaking(false)
  }

  const showLockedOut = () => {
    addLog("SYS: [LOCKOUT] VAULT TEMPORARILY LOCKED. TRY AGAIN SHORTLY.")
    HapticFeedback.error()
    resetInput()
  }

  const finishUnlock = () => {
    setStatusState('GRANTED')
    addLog("SYS: ACCESS GRANTED. UNLOCKING VAULT MATRIX INDICES.")
    biometricTimeoutRef.current = setTimeout(() => {
      if (mountedRef.current && onUnlockSuccessRef.current) onUnlockSuccessRef.current()
    }, 1200)
  }

  const grantAccess = async (method) => {
    const session = await authorizeVaultSession()
    if (!mountedRef.current) return
    if (!session?.authorized) return showLockedOut()
    logNotification('BIOMETRIC', `Access Granted via ${method}`, 'success')
    HapticFeedback.success()
    if (hasVaultPin()) return finishUnlock()
    addLog("SYS: CREATE A PERSONAL PIN TO REPLACE THE CLOCK CODE.")
    setMode('CREATE')
    resetInput()
  }

  const denyAccess = async () => {
    setStatusState('DENIED')
    setIsShaking(true)
    addLog("SYS: [WARNING] PASSKEY MISMATCH ENCOUNTERED.")
    logNotification('SECURITY', 'Access Denied: Unrecognized vault PIN.', 'warning')
    captureThreatPhoto()
    HapticFeedback.error()
    const [res] = await Promise.all([
      recordFailedVaultAttempt(),
      new Promise(resolve => setTimeout(resolve, 1000))
    ])
    if (res?.lockedOut) {
      lockoutUntil = Date.now() + (res.remainingLockoutMs || 30000)
      const seconds = Math.ceil((lockoutUntil - Date.now()) / 1000)
      logNotification('SECURITY', `Vault locked out for ${seconds}s due to repeated failures.`, 'error')
      if (mountedRef.current) addLog(`SYS: [LOCKOUT] REPEATED FAILURES. LOCKED FOR ${seconds}s.`)
    }
    if (mountedRef.current) resetInput()
  }

  const handleNewPin = async (input) => {
    if (mode === 'CREATE') {
      newPinRef.current = input
      setMode('CONFIRM')
      return resetInput()
    }
    if (input !== newPinRef.current) {
      addLog("SYS: PINS DID NOT MATCH. START AGAIN.")
      HapticFeedback.error()
      setMode('CREATE')
      return resetInput()
    }
    setStatusState('VALIDATING')
    const saved = await setVaultPin(input).catch(() => false)
    if (!mountedRef.current) return
    addLog(saved ? "SYS: PERSONAL PIN SAVED." : "SYS: [ERROR] PIN COULD NOT BE SAVED ON THIS DEVICE.")
    finishUnlock()
  }

  const handleVerifyPin = async (input) => {
    if (mode !== 'UNLOCK') return handleNewPin(input)
    setStatusState('VALIDATING')
    addLog("SYS: VERIFYING PASSKEY...")
    const clockPins = getCorrectPins()
    try {
      const lockoutMs = await getVaultLockoutMs()
      if (!mountedRef.current) return
      if (lockoutMs > 0) {
        lockoutUntil = Date.now() + lockoutMs
        return showLockedOut()
      }
      const isCorrect = hasVaultPin() ? await checkVaultPin(input) : clockPins.includes(input)
      if (!mountedRef.current) return
      if (isCorrect) await grantAccess('PIN')
      else await denyAccess()
    } catch (e) {
      console.warn('PIN check failed:', e)
      if (mountedRef.current) {
        addLog("SYS: [ERROR] PIN CHECK FAILED. TRY AGAIN.")
        resetInput()
      }
    }
  }

  grantAccessRef.current = grantAccess
  verifyPinRef.current = handleVerifyPin

  // Monitor PIN entry length to trigger fluid instant verification on 4th digit
  useEffect(() => {
    if (pinInput.length === 4) verifyPinRef.current(pinInput)
  }, [pinInput])

  const handleKeyPress = (num) => {
    if (statusState !== 'AWAITING_PASSKEY') return
    if (pinInput.length >= 4) return
    if (Date.now() < lockoutUntil) {
      HapticFeedback.error()
      addLog(`SYS: [LOCKOUT] KEYPAD DISABLED. RETRY IN ${Math.ceil((lockoutUntil - Date.now()) / 1000)}s.`)
      return
    }

    // Trigger haptic rumble feedback if device supports it
    HapticFeedback.light()

    const nextPin = pinInput + num
    setPinInput(nextPin)
    addLog("KEYPAD: DIGIT ENTERED")
  }

  const handleBackspace = () => {
    if (statusState === 'VALIDATING' || statusState === 'GRANTED') return
    if (pinInput.length === 0) return

    HapticFeedback.light()
    
    setPinInput(prev => prev.slice(0, -1))
    addLog("KEYPAD: ERASED PREVIOUS ENTRY DIGIT")
  }

  const handleClear = () => {
    if (statusState === 'VALIDATING' || statusState === 'GRANTED') return
    if (pinInput.length === 0) return

    HapticFeedback.medium()

    setPinInput('')
    addLog("KEYPAD: ENTIRE SECURE BUFFER CLEARED")
  }

  return (
    <div className="fixed inset-0 bg-[#020617]/95 backdrop-blur-xl z-50 flex items-center justify-center p-4">
      <div 
        className={`w-full max-w-sm glass-surface rounded-xl p-5 flex flex-col items-center relative overflow-hidden transition-all duration-300 border border-primary-fixed-dim/40 ${
          statusState === 'GRANTED' 
            ? 'shadow-[0_0_40px_rgba(0,255,102,0.4)] border-[#39ff14]/50 bg-[#0f172a]/95' 
            : statusState === 'DENIED' 
              ? 'shadow-[0_0_40px_rgba(255,23,68,0.4)] border-error/50 bg-[#1c0f14]/95 animate-shake' 
              : 'shadow-[0_0_30px_rgba(var(--primary-rgb),0.3)]'
        } ${isShaking ? 'animate-shake' : ''}`}
        style={{
          animation: isShaking ? 'shake 0.4s ease-in-out' : 'none'
        }}
      >
        {/* Animated perimeter scan glow sweep */}
        <div className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-primary-fixed-dim to-transparent animate-pulse`} />

        {/* Close Button */}
        <button 
          onClick={onClose} 
          disabled={statusState === 'GRANTED'}
          className="absolute top-3 right-3 text-on-surface-variant/40 hover:text-white transition-colors"
        >
          <span className="material-symbols-outlined text-sm">close</span>
        </button>

        {/* Dynamic Chrono Lock Title */}
        <div className="text-center w-full select-none mt-2">
          <h2 className="font-label-caps text-label-caps text-primary-fixed-dim tracking-[0.25em] text-xs font-bold leading-none">
            {mode === 'CREATE' ? 'CREATE YOUR VAULT PIN' : mode === 'CONFIRM' ? 'CONFIRM YOUR VAULT PIN' : 'SECURE AUTHENTICATION REQUIRED'}
          </h2>
          <p className="font-mono-data text-[7.5px] text-on-surface-variant/40 tracking-wider uppercase mt-1">
            {mode !== 'UNLOCK' ? 'CHOOSE 4 DIGITS. THIS REPLACES THE CLOCK CODE.' : usesClockCode ? 'FINGERPRINT, OR CURRENT TIME AS HHMM' : 'FINGERPRINT OR VAULT PIN'}
          </p>
        </div>

        <ChronoClockDial
          statusState={statusState}
          onBiometricTap={async () => {
            addLog("SYS: MANUAL BIOMETRIC OVERRIDE TRIGGERED...")
            const res = await authenticateBiometric()
            if (res.success) {
              addLog("SYS: BIOMETRIC MATCH CONFIRMED!")
              await grantAccess('fingerprint')
            } else {
              addLog(`SYS: MANUAL BIOMETRIC FAILED: ${res.error || 'No match'}`)
              if (!/cancel|dismiss|user/i.test(res.error || '')) {
                captureThreatPhoto()
              }
            }
          }}
          onCaptureThreat={captureThreatPhoto}
        />

        {/* Dynamic Passcode Dot Indicators */}
        <div className="w-full flex items-center justify-center gap-4 mb-4 select-none">
          {[0, 1, 2, 3].map((idx) => {
            const isFilled = pinInput.length > idx
            const isVerifying = statusState === 'VALIDATING'
            let dotColor = 'border-primary-fixed-dim/40 bg-surface-container/20'

            if (isVerifying) {
              dotColor = 'border-primary-fixed-dim bg-primary-fixed-dim animate-pulse'
            } else if (statusState === 'GRANTED') {
              dotColor = 'border-[#39ff14]/60 bg-[#39ff14] shadow-[0_0_8px_#39ff14]'
            } else if (statusState === 'DENIED') {
              dotColor = 'border-error/60 bg-error shadow-[0_0_8px_rgba(255,23,68,0.7)] animate-bounce'
            } else if (isFilled) {
              dotColor = 'border-primary-fixed-dim bg-primary-fixed-dim shadow-[0_0_10px_rgba(var(--primary-rgb),0.6)]'
            }

            return (
              <div 
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border transition-all duration-200 ${dotColor}`}
              />
            )
          })}
        </div>

        {/* Secure Tech Status Panel */}
        <ThreatPhotoCapture />

        <PinKeypad
          onKeyPress={(num) => handleKeyPress(num)}
          onBackspace={handleBackspace}
          onClear={handleClear}
        />

        {/* Dynamic scrolling Diagnostic Logs panel */}
        <div className="w-full bg-black/60 rounded border border-outline-variant/20 p-2.5 h-20 overflow-y-auto scroll-container font-mono-data text-[7.5px] leading-relaxed text-on-surface-variant flex flex-col gap-1.5">
          {logs.map((log, idx) => (
            <p key={idx} className="truncate select-text">
              {log}
            </p>
          ))}
          <div ref={consoleEndRef} />
        </div>
      </div>

      {/* Styled shake anim CSS injection inside component markup */}
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-8px); }
          40%, 80% { transform: translateX(8px); }
        }
      `}</style>
    </div>
  )
}
