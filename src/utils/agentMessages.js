import { answerCall, endCall, getScreenContext, makeCall, sendMessage, sendSMS, setSpeakerphone } from '../components/LauncherPlugin'
import { useNotificationStore } from '../stores/notificationStore'
import { NEEDS } from './actionOutcome'
import { stopAtLinkedApp } from './agentLaunch'
import { copyText } from './agentLookups'
import { findContact } from './contactLookup'
import { explainNoMatch } from './contactMatch'

const PRONOUN_RE = /^(?:him|her|them)(?:\s+back)?$/i

const unquote = (text) => text.trim().replace(/^["']|["']$/g, '')

async function whoIs(target, report, context) {
  if (PRONOUN_RE.test(target)) {
    if (context.lastContact?.number) return context.lastContact
    report.fail(`I do not know who "${target}" is. Say the name.`, 'person_off', 'Who?')
    return null
  }
  const digits = target.replace(/[^0-9+]/g, '')
  if (digits.length >= 3 && /^[+\d\s()-]+$/.test(target)) return { name: digits, number: digits }
  const match = await findContact(target)
  if (match.status === 'one') return { name: match.name, number: match.number }
  report.fail(explainNoMatch(target, match), 'person_off', match.status === 'permission' ? 'Needs Contacts permission' : `No clear contact: ${target}`, match.status === 'permission' ? 'permission' : 'failed')
  return null
}

async function shareToWhatsApp(body, report, { done, icon, label }) {
  if (stopAtLinkedApp(report, 'WhatsApp')) return
  const opened = report.act(await sendMessage('whatsapp', body), { done, icon, label, what: 'open WhatsApp' })
  if (opened) report.didLaunchExternalApp = true
}

async function splitNameFromBody(name, body) {
  const words = body.split(/\s+/)
  for (let extra = Math.min(2, words.length - 1); extra > 0; extra--) {
    const longer = `${name} ${words.slice(0, extra).join(' ')}`
    if ((await findContact(longer)).status !== 'none') return [longer, words.slice(extra).join(' ')]
  }
  return [name, body]
}

async function writeSms(target, body, report, context) {
  const person = await whoIs(target, report, context)
  if (!person) return
  const opened = report.act(await sendSMS(person.number, body), { done: `Opened SMS composer to ${person.name}: "${body}". It is not sent until you tap send.`, icon: 'sms', label: `SMS to ${person.name}`, what: `open an SMS to ${person.name}` })
  if (!opened) return
  context.lastContact = person
  report.didLaunchExternalApp = true
}

async function call(text, report, context) {
  const match = text.match(/^(?:call|dial|phone|ring)\s+(.+?)(?:\s+on\s+(speaker|speakerphone))?[.?]?$/i)
  if (!match) return false
  const target = match[1].replace(/(?:\s+(?:please|now|right\s+now|for\s+me))+$/i, '').trim()
  const useSpeaker = Boolean(match[2])
  const person = await whoIs(target, report, context)
  if (!person) return true
  const who = person.name === person.number ? person.number : `${person.name} (${person.number})`
  const opened = report.act(await makeCall(person.number, useSpeaker), { done: `Opened the dialer for ${who}${useSpeaker ? ' on speakerphone' : ''}. Tap call to start.`, icon: 'call', label: `Dialer: ${person.name}`, what: `open the dialer for ${person.name}` })
  if (opened) {
    context.lastContact = person
    report.didLaunchExternalApp = true
  }
  return true
}

async function replyToLast(body, report, context) {
  const last = (useNotificationStore.getState().history || []).find((n) => n.title)
  const isWhatsApp = /whatsapp/i.test(`${last?.appName || ''} ${last?.packageName || ''}`)
  if (last && !isWhatsApp) {
    const match = await findContact(last.title)
    if (match.status === 'one') return writeSms(match.name, body, report, context)
  }
  await shareToWhatsApp(body, report, {
    done: `Opened WhatsApp with the reply "${body}"${last ? ` for ${last.title}` : ''}. Pick the chat and tap send.`, icon: 'reply', label: 'Reply Ready',
  })
}

async function shareScreen(lower, report) {
  const screen = await getScreenContext()
  if (!screen?.success || !Array.isArray(screen.texts) || screen.texts.length === 0) {
    report.fail(`Could not read the screen. ${NEEDS.accessibility}`, 'visibility_off', 'Needs Accessibility', 'permission')
    return
  }
  const summary = screen.texts.slice(0, 14).join('\n')
  const copied = await copyText(summary)
  if (/\bwhatsapp\b/.test(lower)) {
    await shareToWhatsApp(summary, report, { done: `Extracted text from ${screen.appName || 'screen'} and opened WhatsApp to share it.`, icon: 'ios_share', label: 'Screen → WhatsApp' })
  } else {
    report.act(copied, { done: `Copied ${screen.texts.length} lines of screen text to clipboard.`, icon: 'content_copy', label: 'Screen Text Copied', what: 'copy the screen text' })
  }
}

export async function runCallStep({ text, lower }, report, context) {
  if (/^(?:answer|pick\s+up|accept|take)(?:\s+(?:the\s+|this\s+|my\s+)?(?:incoming\s+)?(?:phone\s+)?(?:call|phone))?(?:\s+on\s+speaker(?:phone)?)?$/.test(lower)) {
    const useSpeaker = /\bspeaker/.test(lower)
    report.act(await answerCall(useSpeaker), { done: `Answered incoming call${useSpeaker ? ' on speakerphone' : ''}.`, icon: 'call', label: useSpeaker ? 'Answered (Speaker)' : 'Call Answered', what: 'answer the call', needs: NEEDS.phone })
    return true
  }
  if (/^(?:hang\s+up|decline|reject|(?:end|drop|terminate|decline|reject|hang\s+up)\s+(?:the\s+|this\s+|my\s+)?(?:incoming\s+)?(?:phone\s+)?(?:call|phone))$/.test(lower)) {
    report.act(await endCall(), { done: 'Ended phone call.', icon: 'call_end', label: 'Call Ended', what: 'end the call', needs: NEEDS.phone })
    return true
  }
  const speaker = lower.match(/^(turn\s+on|enable|switch\s+to|turn\s+off|disable)\s+(?:the\s+)?speaker(?:phone)?$/)
  if (speaker) {
    const on = !/off|disable/.test(speaker[1])
    report.act(await setSpeakerphone(on), { done: `Speakerphone turned ${on ? 'ON' : 'OFF'}.`, icon: on ? 'volume_up' : 'phone_in_talk', label: `Speaker ${on ? 'ON' : 'OFF'}`, what: `turn the speakerphone ${on ? 'on' : 'off'}` })
    return true
  }
  return call(text, report, context)
}

export async function runMessageStep({ text, lower }, report, context) {
  if (/^(?:send\s+(?:that|this|it)\s+(?:on|to|via)\s+whatsapp|share\s+(?:that|it)\s+on\s+whatsapp)$/.test(lower)) {
    if (!context.lastReplyText) report.fail('There is no earlier answer to share yet.', 'send', 'Nothing to share')
    else await shareToWhatsApp(context.lastReplyText, report, { done: 'Opened WhatsApp with the previous response. Pick the chat and tap send.', icon: 'send', label: 'WhatsApp Ready' })
    return true
  }
  if (/^(?:share\s+(?:this\s+|my\s+)?screen\s+(?:text\s+)?to\s+whatsapp|send\s+what(?:'s|\s+is)\s+on\s+(?:my\s+|the\s+)?screen\s+to\s+whatsapp|copy\s+(?:all\s+)?screen\s+text)$/.test(lower)) {
    await shareScreen(lower, report)
    return true
  }
  const reply = text.match(/^(?:reply\s+to\s+(?:the\s+)?last\s+(?:message|notification)\s+(?:saying|with)|reply\s+saying)\s+(.+)$/i)
  if (reply) {
    await replyToLast(unquote(reply[1]), report, context)
    return true
  }
  const sms = text.match(/^(?:send\s+(?:a\s+)?(?:text|sms|message)\s+to|text|sms|message)\s+([\p{L}\p{M}\p{N}\s+().'’-]{2,40}?)\s+(?:saying|that|with\s+message|:)\s+(.+)$/iu)
  if (sms) {
    await writeSms(sms[1].trim(), unquote(sms[2]), report, context)
    return true
  }
  const loose = text.match(/^(?:text|sms)\s+([\p{L}\p{M}\p{N}+().'’-]{2,24})\s+(.+)$/iu)
  if (loose) {
    const isName = !PRONOUN_RE.test(loose[1]) && !/^[+\d()-]+$/.test(loose[1])
    const [name, body] = isName ? await splitNameFromBody(loose[1], loose[2]) : [loose[1], loose[2]]
    await writeSms(name, unquote(body), report, context)
    return true
  }
  const whatsapp = text.match(/^(?:send\s+(?:a\s+)?whatsapp(?:\s+message)?(?:\s+saying)?|whatsapp)\s+(.+)$/i)
  if (whatsapp) {
    const body = unquote(whatsapp[1])
    await shareToWhatsApp(body, report, { done: `Opened WhatsApp with message: "${body}". Pick the chat and tap send.`, icon: 'chat', label: 'WhatsApp Ready' })
    return true
  }
  return false
}
