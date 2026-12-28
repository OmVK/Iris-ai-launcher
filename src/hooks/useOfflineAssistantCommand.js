import { useCallback } from 'react'
import { registerPlugin } from '@capacitor/core'
import { processCommand } from '../utils/OfflineCommandEngine'
import { handleSideEffect } from '../utils/offlineSideEffects'
import { queryIrisAI, syncActionTurnToAssistantStore } from '../utils/aiQueryBridge'
import { executeDeviceAgentIntent, updateLastAgentReply } from '../utils/aiAgentTools'
import { launchApp as nativeLaunch } from '../components/LauncherPlugin'
import { useAssistantStore } from '../stores/assistantStore'

const LauncherPlugin = registerPlugin('LauncherPlugin')

const launchApp = async (packageId, label) => {
  try {
    return await nativeLaunch(packageId, label)
  } catch (e) {
    console.warn('[IRIS] launchApp failed:', e)
    throw e
  }
}

export default function useOfflineAssistantCommand({
  pendingContext: _pendingContext, setPendingContext,
  pendingContextRef, pendingSuggestionsRef, pendingUninstallAppRef,
  pendingReminderTextRef, speechInterruptRef, conversationHistoryRef,
  mountedRef, timeoutsRef, isVisibleRef,
  setStatusText, setIsProcessing, setUserTranscript,
  startListening, onClose,
  dispatchCommand, speakTextNative,
}) {
  const handleNotifications = useCallback(async () => {
    try {
      const res = await LauncherPlugin.getActiveNotifications()
      let notifications = []
      if (Array.isArray(res)) {
        notifications = res
      } else if (res?.notifications) {
        notifications = typeof res.notifications === 'string' ? JSON.parse(res.notifications) : res.notifications
      }
      if (notifications.length === 0) return 'No new notifications.'
      if (notifications.length === 1) return `1 notification from ${notifications[0].title || 'someone'}.`
      let msg = `${notifications.length} notifications. `
      for (let i = 0; i < Math.min(3, notifications.length); i++) msg += `${notifications[i].appName || 'app'}: ${notifications[i].title}. `
      return msg
    } catch {
      return 'Cannot access notifications.'
    }
  }, [])

  const handleCommand = useCallback(async (text) => {
    setIsProcessing(true)
    if (typeof setUserTranscript === 'function') setUserTranscript(text)
    useAssistantStore.getState().setActiveUserTranscript(text)
    useAssistantStore.getState().setIsGenerating(true)
    let didClose = false
    let shouldKeepListening = false
    let aiQueryRan = false
    try {
      let result;

      // Cancel and exit commands close the overlay loop immediately
      if (/^(?:cancel|never\s*mind|nevermind|forget\s+it|scratch\s+that|exit|close|stop|bye|goodbye|that'?s\s+all|thank\s+you\s+bye|done|nothing\s+else)$/i.test(text.trim())) {
        setPendingContext(null)
        pendingSuggestionsRef.current = []
        pendingUninstallAppRef.current = ''
        pendingReminderTextRef.current = ''
        result = { success: true, response: 'Goodbye.' }
        didClose = true
        shouldKeepListening = false
      } else if (pendingContextRef.current === 'WAITING_FOR_REMINDER_TEXT') {
        setPendingContext(null)
        result = {
          success: true,
          response: `I'll remind you to ${text} in 15 minutes.`,
          sideEffects: [{ action: 'remind', params: { task: text, val: 15, unit: 'minutes' } }]
        }
      } else if (pendingContextRef.current === 'WAITING_FOR_UNINSTALL_CONFIRM') {
        setPendingContext(null)
        if (/^(?:yes|yep|yeah|confirm|do\s+it|go\s+ahead)$/i.test(text.trim())) {
          const app = pendingUninstallAppRef.current
          pendingUninstallAppRef.current = ''
          result = {
            success: true,
            commands: [{ action: 'uninstall', params: { app } }],
            response: `Uninstalling ${app}.`
          }
          didClose = true
          shouldKeepListening = false
        } else {
          pendingUninstallAppRef.current = ''
          result = { success: true, response: 'Uninstall cancelled.' }
        }
      } else if (pendingContextRef.current === 'WAITING_FOR_APP_SELECTION') {
        setPendingContext(null)
        const num = parseInt(text.trim())
        const suggestions = pendingSuggestionsRef.current
        if (num >= 1 && num <= suggestions.length) {
          const selected = suggestions[num - 1]
          try {
            await launchApp(selected.packageId, selected.label)
            result = { success: true, response: `Opening ${selected.label}.` }
            didClose = true
            shouldKeepListening = false
          } catch (e) {
            result = { success: true, response: `I couldn't open ${selected.label}.` }
          }
        } else {
          result = { success: true, response: "Invalid selection. Please say 1, 2, or 3." }
        }
        pendingSuggestionsRef.current = []
      } else if (pendingContextRef.current === 'WAITING_FOR_CONTACT_SELECTION') {
        setPendingContext(null)
        const num = parseInt(text.trim())
        const suggestions = pendingSuggestionsRef.current
        if (num >= 1 && num <= suggestions.length) {
          const selected = suggestions[num - 1]
          try {
            await LauncherPlugin.makeCall({ number: selected.number, speaker: false })
            result = { success: true, response: `Calling ${selected.label}.` }
            didClose = true
            shouldKeepListening = false
          } catch (e) {
            try {
              await LauncherPlugin.dialNumber({ number: selected.number })
              result = { success: true, response: `Opening dialer for ${selected.label}.` }
              didClose = true
              shouldKeepListening = false
            } catch (e2) {
              result = { success: true, response: `I couldn't call ${selected.label}.` }
            }
          }
        } else {
          result = { success: true, response: "Invalid selection. Please say 1, 2, or 3." }
        }
        pendingSuggestionsRef.current = []
      } else {
        const cleanedInput = text.trim().replace(/^(?:hey\s+iris|hi\s+iris|ok\s+iris|okay\s+iris|hello\s+iris|yo\s+iris|iris|ask\s+iris|hey\s+ai|hi\s+ai|ask\s+ai)[,.\s]+/i, '').trim() || text.trim()

        // Superpower 1: Universal Multi-Step Autonomous UI & Deep-Link Agent
        // Handles natural WhatsApp ("text Rahul how are you in whatsapp"), YouTube ("open youtube and search jai hanuman"),
        // Spotify, Google Maps, Chrome/Google, Play Store, Amazon, Flipkart, and generic "open <App> and search <Query>"
        const looksLikeAutonomousAppTask =
          /\b(?:whats\s*app|you\s*tube|spotify|play\s*store|amazon|flipkart|google\s*maps|maps|chrome|gmail|email|telegram|swiggy|zomato|twitter|uber|instagram)\b/i.test(cleanedInput) &&
          /\b(?:text|message|send|search|play|watch|find|look\s+up|navigate|directions|install|download|saying|email|mail|order|book|ride|to)\b/i.test(cleanedInput)
        const looksLikeGenericCompoundSearch = /^open\s+[A-Za-z0-9\s]{2,24}?\s+and\s+(?:search|find|look\s+up|play|message|text)\s+.+$/i.test(cleanedInput)
        const looksLikeNavigation = /^(?:navigate\s+to|get\s+directions\s+to|directions\s+to|take\s+me\s+to)\s+.+$/i.test(cleanedInput)

        if (looksLikeAutonomousAppTask || looksLikeGenericCompoundSearch || looksLikeNavigation) {
          try {
            const autoRes = await LauncherPlugin.executeAutonomousTask({ command: cleanedInput })
            if (autoRes?.handled) {
              result = { success: true, response: autoRes.response || 'Executing your task now.' }
              didClose = true
              shouldKeepListening = false
            }
          } catch { }
        }

        // Superpower 3: Cross-App Notification Brain ("What did I miss?" / "Catch me up")
        if (!result && /\b(?:what\s+did\s+i\s+miss|catch\s+me\s+up|summarize\s+(?:my\s+)?notifications)\b/i.test(cleanedInput)) {
          try {
            setStatusText('Scanning unread notifications...')
            const notifSummary = await handleNotifications()
            if (notifSummary && notifSummary !== 'No new notifications.') {
              try {
                const aiDigest = await queryIrisAI(
                  `Group and summarize these unread notifications by priority in 2 crisp spoken sentences: ${notifSummary}`,
                  (chunk) => setStatusText(chunk),
                  conversationHistoryRef.current
                )
                result = { success: true, response: aiDigest || notifSummary }
                shouldKeepListening = true
                aiQueryRan = true
              } catch {
                result = { success: true, response: notifSummary }
              }
            } else {
              result = { success: true, response: "You're all caught up with zero unread notifications." }
            }
          } catch {
            result = { success: true, response: "I couldn't read your notifications right now." }
          }
        }

        const isConversationalFollowupOrMemory =
          /^(?:why|how\s+come|what\s+about|how\s+about|and\s+(?:what|how|why|then|also)|tell\s+me\s+more|explain\s+(?:that|more)|elaborate|make\s+it|shorter|longer|in\s+hindi|in\s+english|translate\s+that|repeat\s+that|what\s+did\s+(?:i|you)\s+just|do\s+you\s+remember|remember\s+that|don'?t\s+forget|what\s+is\s+my\s+name|who\s+am\s+i|no\s+i\s+meant|not\s+that)/i.test(cleanedInput)

        if (!result) {
          result = isConversationalFollowupOrMemory
            ? { success: false, commands: [], sideEffects: [], response: '' }
            : await processCommand(cleanedInput)
        }

        if (!result.commands?.length && !result.sideEffects?.length && !result.requireMoreContext && !result.response) {
          const deviceActionSummary = await executeDeviceAgentIntent(cleanedInput, (liveBadges) => {
            if (Array.isArray(liveBadges) && liveBadges.length > 0) {
              setStatusText(liveBadges.map((b) => b.label).join('  →  '))
            }
          })

          const actionLines = deviceActionSummary
            ? deviceActionSummary
              .split('\n')
              .filter((l) => l.trim().startsWith('- '))
              .map((l) => l.replace(/^\s*-\s*/, '').trim())
            : []

          const hasKnowledgeQuestion = /\b(?:who|what|why|how|when|where|explain|tell\s+me|summarize|analyze|write|draft|translate|joke|story|weather|news|meaning|define|difference|remember)\b/i.test(cleanedInput)

          if (actionLines.length > 0 && !hasKnowledgeQuestion && !isConversationalFollowupOrMemory) {
            const conciseSummary = actionLines.join(' ')
            result = { success: true, response: conciseSummary }
            shouldKeepListening = false
          } else {
            try {
              setStatusText('Thinking...')
              const promptForAi = deviceActionSummary ? `${cleanedInput}\n${deviceActionSummary}` : cleanedInput
              const aiResponse = await queryIrisAI(promptForAi, (chunk) => setStatusText(chunk), conversationHistoryRef.current)
              if (aiResponse) {
                result = { success: true, response: aiResponse }
                // Keep listening after AI answers so user can carry on a multi-turn conversation
                shouldKeepListening = true
                aiQueryRan = true
              } else if (actionLines.length > 0) {
                result = { success: true, response: actionLines.join(' ') }
              }
            } catch (err) {
              console.warn('[Iris AI query failed]', err)
              if (actionLines.length > 0) {
                result = { success: true, response: actionLines.join(' ') }
              } else {
                result = { success: true, response: err?.message || "I'm ready. What would you like to do?" }
              }
            }
          }
        }

        if (result.requireMoreContext) {
          setPendingContext(result.requireMoreContext)
          if (result.requireMoreContext === 'WAITING_FOR_UNINSTALL_CONFIRM') {
            pendingUninstallAppRef.current = result.uninstallApp || cleanedInput.replace(/^uninstall\s+/i, '')
          }
          if (result.requireMoreContext === 'WAITING_FOR_REMINDER_TEXT') {
            pendingReminderTextRef.current = cleanedInput
          }
        } else {
          setPendingContext(null)
        }
      }

      // Maintain multi-turn conversational continuity (rolling memory buffer)
      conversationHistoryRef.current.push({ role: 'user', text })
      if (result.response) {
        conversationHistoryRef.current.push({ role: 'assistant', text: result.response })
      }
      if (conversationHistoryRef.current.length > 20) {
        conversationHistoryRef.current = conversationHistoryRef.current.slice(-20)
      }

      if (!result.success) {
        setStatusText(result.response)
        if (!speechInterruptRef.current) await speakTextNative(result.response)
        return
      }

      let responseText = result.response

      // Handle side effects FIRST
      if (result.sideEffects?.length > 0) {
        for (const effect of result.sideEffects) {
          const effectText = await handleSideEffect(effect, { LauncherPlugin, handleNotifications })
          if (effectText !== undefined) responseText = effectText
        }
      }

      // Show response text immediately
      setStatusText(responseText)

      // Execute system commands FIRST (open apps, calls, etc.)
      if (result.commands?.length > 0) {
        for (const cmd of result.commands) {
          const res = await dispatchCommand(cmd)
          if (res?.requireMoreContext) {
            setPendingContext(res.requireMoreContext)
            if (res.response) {
              responseText = res.response
              setStatusText(res.response)
            }
            didClose = false
            shouldKeepListening = res.keepListening !== false
            continue
          }
          if (res?.error) {
            setStatusText(res.error)
            responseText = res.error
            didClose = false
            shouldKeepListening = false
            continue
          }
          if (res?.response) {
            responseText = res.response
            setStatusText(res.response)
          }
          if (res?.close || cmd.action === 'open' || cmd.action === 'call' || cmd.action === 'uninstall') {
            didClose = true
            shouldKeepListening = false
          }
        }
      }

      if (responseText) {
        updateLastAgentReply(responseText)
        if (!didClose && /\?\s*$/.test(responseText.trim())) {
          shouldKeepListening = true
        }
      }

      // Action commands (e.g. open app) close immediately
      if (didClose) {
        setStatusText(responseText)
        useAssistantStore.getState().setActiveAiResponse(responseText)
        if (!aiQueryRan && responseText && result.success) {
          syncActionTurnToAssistantStore(text, responseText)
        }
        if (!speechInterruptRef.current && localStorage.getItem('assistant_tts_enabled') !== 'false') {
          speakTextNative(responseText).catch(() => { })
        }
        return
      }

      // Speak response aloud for conversation & AI queries
      if (!speechInterruptRef.current && responseText) {
        useAssistantStore.getState().setActiveAiResponse(responseText)
        if (!aiQueryRan && responseText && result.success) {
          syncActionTurnToAssistantStore(text, responseText)
        }
        await speakTextNative(responseText, () => {
          setStatusText(responseText)
        })
      } else {
        setStatusText(responseText)
        useAssistantStore.getState().setActiveAiResponse(responseText)
        if (!aiQueryRan && responseText && result.success) {
          syncActionTurnToAssistantStore(text, responseText)
        }
      }

    } catch (e) {
      console.error('[Iris] handleCommand error:', e)
      setStatusText("Tap to try again.")
      shouldKeepListening = false
    } finally {
      setIsProcessing(false)
      useAssistantStore.getState().setIsGenerating(false)
      if (!pendingContextRef.current && !shouldKeepListening) {
        LauncherPlugin.stopOfflineSpeech().catch(() => { })
      }
      if (isVisibleRef.current) {
        if (pendingContextRef.current) {
          const tid = setTimeout(() => {
            if (mountedRef.current && isVisibleRef.current) {
              startListening()
            }
          }, 300)
          timeoutsRef.current.push(tid)
        } else if (didClose) {
          if (typeof onClose === 'function') onClose()
        } else if (shouldKeepListening) {
          const tid = setTimeout(() => {
            if (mountedRef.current && isVisibleRef.current) {
              startListening()
            }
          }, 350)
          timeoutsRef.current.push(tid)
        } else {
          const currentReply = useAssistantStore.getState().activeAiResponse || ''
          const wordCount = currentReply.trim().split(/\s+/).filter(Boolean).length
          const dynamicHoldMs = Math.min(7200, Math.max(2400, wordCount * 260))
          const tid = setTimeout(() => {
            if (mountedRef.current && isVisibleRef.current && !pendingContextRef.current && !window.__iris_typing_followup) {
              if (typeof onClose === 'function') onClose()
            }
          }, dynamicHoldMs)
          timeoutsRef.current.push(tid)
        }
      }
    }
  }, [setPendingContext, pendingContextRef, pendingSuggestionsRef, pendingUninstallAppRef, pendingReminderTextRef, speechInterruptRef, conversationHistoryRef, mountedRef, timeoutsRef, isVisibleRef, setStatusText, setIsProcessing, setUserTranscript, startListening, onClose, dispatchCommand, speakTextNative, handleNotifications])

  return { handleCommand }
}
