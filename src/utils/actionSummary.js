export const actionSummary = (context) => String(context || '')
  .replace(/^\s*\[REAL-TIME DEVICE OS ACTIONS EXECUTED BY IRIS\]:\s*/, '')
  .replace(/\n(?:IMPORTANT:|Confirm )[\s\S]*$/, '')
  .trim()
