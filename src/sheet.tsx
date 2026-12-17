import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Icon, type Open } from './ui'
export function Sheet({
  title,
  children,
  footer,
  open,
  compact,
  busy = false,
}: {
  title: string
  children: ReactNode
  footer?: ReactNode
  open: Open
  compact?: boolean
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('#q')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      id="panel"
      ref={ref}
      aria-labelledby="panelTitle"
      className={compact ? 'compact' : ''}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) open(null)
      }}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        if (
          !busy &&
          e.target === e.currentTarget &&
          (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        )
          open(null)
      }}
    >
      <div className="panelTop">
        <h2 id="panelTitle">{title}</h2>
        <button
          className="square"
          type="button"
          disabled={busy}
          data-action="close"
          aria-label="Закрыть"
          onClick={() => open(null)}
        >
          <Icon name="X" size={22} />
        </button>
      </div>
      <div className="panelBody">{children}</div>
      {footer && <div className="panelBottom">{footer}</div>}
    </dialog>
  )
}
export function Feedback({ message }: { message?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [message])
  return (
    <p id="err" role="alert" ref={ref}>
      {message}
    </p>
  )
}
