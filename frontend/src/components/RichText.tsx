import { useEffect, useRef, useState } from 'react'
import { Bold, ImagePlus, Italic, List, ListOrdered, Loader2 } from 'lucide-react'
import { api } from '../api'
import { useToast } from '../context/ToastContext'

/**
 * 轻量富文本编辑器（contenteditable）：加粗/斜体/有序无序列表 + 图片上传/粘贴。
 * 输出 HTML 字符串（后端入库时会净化）。
 */
export default function RichText({
  value,
  onChange,
  placeholder = '背景、验收标准、复现步骤…支持粘贴或上传图片',
}: {
  value: string
  onChange: (html: string) => void
  placeholder?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()
  const [uploading, setUploading] = useState(false)
  const [empty, setEmpty] = useState(!value)

  // 仅初始化时写入一次，之后由 DOM 维护，避免光标跳动
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || ''
      setEmpty(!ref.current.textContent && !ref.current.querySelector('img'))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function emit() {
    const el = ref.current
    if (!el) return
    setEmpty(!el.textContent?.trim() && !el.querySelector('img'))
    onChange(el.innerHTML)
  }

  function exec(cmd: string) {
    document.execCommand(cmd, false)
    ref.current?.focus()
    emit()
  }

  async function uploadAndInsert(file: File) {
    if (!file.type.startsWith('image/')) return
    setUploading(true)
    try {
      const { url } = await api.uploadImage(file)
      ref.current?.focus()
      document.execCommand('insertHTML', false, `<img src="${url}" alt="" />`)
      emit()
    } catch (err) {
      toast('error', err instanceof Error ? err.message : '图片上传失败')
    } finally {
      setUploading(false)
    }
  }

  function onPaste(e: React.ClipboardEvent) {
    const items = e.clipboardData?.items
    if (!items) return
    for (const it of items) {
      if (it.type.startsWith('image/')) {
        const f = it.getAsFile()
        if (f) {
          e.preventDefault()
          uploadAndInsert(f)
          return
        }
      }
    }
  }

  const btn =
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-violet-600 dark:text-slate-400 dark:hover:bg-slate-700'

  return (
    <div className="rounded-xl border border-slate-200 bg-white transition focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/30 dark:border-slate-700 dark:bg-slate-800/70">
      <div className="flex items-center gap-0.5 border-b border-slate-200 px-1.5 py-1 dark:border-slate-700">
        <button
          type="button"
          className={btn}
          title="加粗"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('bold')}
        >
          <Bold size={15} />
        </button>
        <button
          type="button"
          className={btn}
          title="斜体"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('italic')}
        >
          <Italic size={15} />
        </button>
        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          className={btn}
          title="无序列表"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertUnorderedList')}
        >
          <List size={15} />
        </button>
        <button
          type="button"
          className={btn}
          title="有序列表"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertOrderedList')}
        >
          <ListOrdered size={15} />
        </button>
        <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          className={btn}
          title="插入图片"
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) uploadAndInsert(f)
            e.target.value = ''
          }}
        />
        <span className="ml-auto pr-1 text-[10px] text-slate-400">支持粘贴图片</span>
      </div>
      <div className="relative">
        {empty && (
          <span className="pointer-events-none absolute left-3 top-2.5 text-sm text-slate-400">
            {placeholder}
          </span>
        )}
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          onInput={emit}
          onBlur={emit}
          onPaste={onPaste}
          className="rich-content max-h-72 min-h-[96px] overflow-y-auto px-3 py-2.5 text-sm leading-relaxed text-slate-800 outline-none dark:text-slate-100"
        />
      </div>
    </div>
  )
}
