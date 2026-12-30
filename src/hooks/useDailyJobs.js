import { useEffect } from 'react'
import { isNative } from '../components/LauncherPlugin'
import { backUpIfDue } from '../utils/autoBackup'
import { checkForUpdateIfDue, restoreFoundUpdate } from '../utils/updateWatch'

const START_DELAY_MS = 8000

export default function useDailyJobs() {
  useEffect(() => {
    if (!isNative) return
    let timer = null
    const run = async () => {
      if (document.hidden) return
      await backUpIfDue()
      await checkForUpdateIfDue()
    }
    const schedule = () => {
      clearTimeout(timer)
      if (!document.hidden) timer = setTimeout(run, START_DELAY_MS)
    }
    restoreFoundUpdate().then(schedule)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [])
}
