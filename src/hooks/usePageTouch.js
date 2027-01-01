import { useEffect } from 'react'
import { tapThrough } from '../utils/tapThrough'

const pageOf = (el) => el?.closest?.('[data-page]')

export default function usePageTouch(activePage, leavingPage) {
  useEffect(() => {
    const focusedPage = pageOf(document.activeElement)
    if (focusedPage && focusedPage.dataset.page !== activePage) document.activeElement.blur()

    const onFocusIn = (event) => {
      const page = pageOf(event.target)
      if (page && page.dataset.page !== activePage) event.target.blur()
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [activePage])

  useEffect(() => {
    if (!leavingPage || leavingPage === 'home') return undefined
    return tapThrough((target) => {
      const page = pageOf(target)
      return page?.dataset.page === leavingPage ? page : null
    })
  }, [leavingPage])
}
