import { useState, type ReactNode } from 'react'
import { Modal, Spinner } from './ui'

interface Props {
  icon: ReactNode
  iconCls: string
  title: string
  message: ReactNode
  confirmText: string
  confirmCls?: string
  onConfirm: () => Promise<void>
  onClose: () => void
}

export default function ConfirmDialog({
  icon,
  iconCls,
  title,
  message,
  confirmText,
  confirmCls = 'bg-rose-600 shadow-rose-600/25',
  onConfirm,
  onClose,
}: Props) {
  const [busy, setBusy] = useState(false)

  async function handle() {
    setBusy(true)
    try {
      await onConfirm()
      onClose()
    } catch {
      setBusy(false)
    }
  }

  return (
    <Modal onClose={onClose} width="max-w-sm">
      <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${iconCls}`}>
        {icon}
      </div>
      <h3 className="mb-1.5 text-base font-bold">{title}</h3>
      <p className="mb-5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{message}</p>
      <div className="flex justify-end gap-3">
        <button className="btn-ghost" onClick={onClose}>
          取消
        </button>
        <button
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 ${confirmCls}`}
          onClick={handle}
          disabled={busy}
        >
          {busy && <Spinner />}
          {confirmText}
        </button>
      </div>
    </Modal>
  )
}
