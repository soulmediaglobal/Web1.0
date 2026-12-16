import { useEffect } from 'react'

// Opening a detail or form from far down a list should start at the top of the page.
export function useScrollToTop(viewKey: string) {
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [viewKey])
}
