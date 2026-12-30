export function waitForReturn(maxWaitToLeave = 1500) {
  return new Promise((resolve) => {
    let left = document.hidden
    const finish = () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onChange)
      resolve(left)
    }
    const onChange = () => {
      if (document.hidden) {
        left = true
        clearTimeout(timer)
      } else if (left) {
        finish()
      }
    }
    const timer = left ? null : setTimeout(finish, maxWaitToLeave)
    document.addEventListener('visibilitychange', onChange)
  })
}
