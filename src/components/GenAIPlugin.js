import { registerPlugin } from '@capacitor/core'

const IrisGenAI = registerPlugin('IrisGenAI')

export const GenAI = {
  async getStatus() {
    try {
      return await IrisGenAI.getStatus()
    } catch (e) {
      console.warn('Gemini Nano status check failed:', e)
      return { status: 'unavailable' }
    }
  },
  download: () => IrisGenAI.download(),
  generateText: (request) => IrisGenAI.generateText(request),
  cancel: () => IrisGenAI.cancel(),
  onDownload: (listener) => IrisGenAI.addListener('nanoDownload', listener),
}
