import { useEffect, useRef, useState } from 'react'

interface TypewriterTextProps {
  text: string
  /** When true (newly mounted or freshly updated), types out only the new/changed suffix. */
  animate: boolean
  className?: string
}

function commonPrefixLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length)
  let i = 0
  while (i < max && a[i] === b[i]) i++
  return i
}

export default function TypewriterText({ text, animate, className }: TypewriterTextProps) {
  const [shown, setShown] = useState(animate ? '' : text)
  const [typing, setTyping] = useState(animate)
  const prevTextRef = useRef(animate ? '' : text)

  useEffect(() => {
    const prev = prevTextRef.current
    prevTextRef.current = text

    if (!animate || text === prev) {
      setShown(text)
      setTyping(false)
      return
    }

    const total = text.length
    if (total === 0) {
      setShown('')
      setTyping(false)
      return
    }

    // Preserve any unchanged prefix so appended text types right onto the end without erasing!
    const prefixLen = commonPrefixLength(prev, text)
    const remaining = total - prefixLen
    if (remaining <= 0) {
      setShown(text)
      setTyping(false)
      return
    }

    const stepMs = Math.max(8, Math.min(14, Math.floor(240 / remaining)))
    const stride = remaining > 40 ? 2 : 1
    let idx = prefixLen
    setShown(text.slice(0, idx))
    setTyping(true)

    const timer = window.setInterval(() => {
      idx += stride
      if (idx >= total) {
        setShown(text)
        setTyping(false)
        window.clearInterval(timer)
      } else {
        setShown(text.slice(0, idx))
      }
    }, stepMs)

    return () => window.clearInterval(timer)
  }, [text, animate])

  return (
    <span className={className}>
      {shown}
      {typing && <span className="tw-caret" aria-hidden="true" />}
    </span>
  )
}
