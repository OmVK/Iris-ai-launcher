const MALE = /\b(?:male|man|david|guy|george|oliver|daniel)\b/i
const FEMALE = /\b(?:female|woman|hazel|victoria|emma|aria|samantha|zira)\b/i

const isMaleVoice = (voice) => MALE.test(voice.name) && !FEMALE.test(voice.name)

export function pickWebVoice(voices, timbre) {
  const british = timbre === 'british_female' || timbre === 'british_male'
  const male = timbre === 'british_male' || timbre === 'natural_male' || timbre === 'narrator'
  const byRegion = voices.filter(v => v.lang.startsWith(british ? 'en-GB' : 'en-US'))
  const pool = byRegion.length > 0 ? byRegion : voices.filter(v => v.lang.startsWith('en'))
  return pool.find(v => male ? isMaleVoice(v) : FEMALE.test(v.name)) ||
    (male ? null : pool.find(v => !isMaleVoice(v))) ||
    pool[0] || voices[0] || null
}

export function hasWebSpeech() {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis)
}
