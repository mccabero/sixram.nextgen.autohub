// @ts-nocheck
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bold, Italic, Underline, Strikethrough,
  List, ListOrdered,
  AlignLeft, AlignCenter, AlignRight,
  Link, Unlink, Undo2, Redo2,
} from 'lucide-react'

type Props = {
  value: string
  onChange: (html: string) => void
  disabled?: boolean
  placeholder?: string
  minHeight?: number
}

export default function HtmlEditor({
  value,
  onChange,
  disabled = false,
  placeholder = 'Start typing...',
  minHeight = 420,
}: Props) {
  const editorRef = useRef<HTMLDivElement>(null)
  const lastValueRef = useRef('')
  const [activeCommands, setActiveCommands] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = value
      lastValueRef.current = value
    }
  }, []) // mount only — sets initial HTML

  useEffect(() => {
    if (!editorRef.current) return
    if (value !== lastValueRef.current) {
      lastValueRef.current = value
      editorRef.current.innerHTML = value
    }
  }, [value])

  const refreshActiveCommands = useCallback(() => {
    const checks = ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList']
    const next = new Set<string>()
    for (const cmd of checks) {
      try { if (document.queryCommandState(cmd)) next.add(cmd) } catch {}
    }
    setActiveCommands(next)
  }, [])

  const exec = useCallback((command: string, val?: string) => {
    if (!editorRef.current || disabled) return
    editorRef.current.focus()
    document.execCommand(command, false, val)
    const html = editorRef.current.innerHTML
    lastValueRef.current = html
    onChange(html)
    refreshActiveCommands()
  }, [onChange, disabled, refreshActiveCommands])

  const handleInput = useCallback(() => {
    if (!editorRef.current) return
    const html = editorRef.current.innerHTML
    lastValueRef.current = html
    onChange(html)
  }, [onChange])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (disabled) return
    if (e.ctrlKey || e.metaKey) {
      switch (e.key.toLowerCase()) {
        case 'b': e.preventDefault(); exec('bold'); break
        case 'i': e.preventDefault(); exec('italic'); break
        case 'u': e.preventDefault(); exec('underline'); break
        case 'z': e.preventDefault(); exec(e.shiftKey ? 'redo' : 'undo'); break
        case 'y': e.preventDefault(); exec('redo'); break
      }
    }
  }, [exec, disabled])

  const handleInsertLink = useCallback(() => {
    if (disabled) return
    const url = window.prompt('Enter URL:', 'https://')
    if (url?.trim()) exec('createLink', url.trim())
  }, [exec, disabled])

  const isActive = (cmd: string) => activeCommands.has(cmd)

  const btn = (title: string, onPress: () => void, icon: React.ReactNode, cmd?: string) => (
    <button
      key={title}
      type="button"
      title={title}
      disabled={disabled}
      onMouseDown={e => { e.preventDefault(); onPress() }}
      className={[
        'flex h-7 w-7 items-center justify-center rounded transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-40',
        cmd && isActive(cmd)
          ? 'bg-bosch-blue/10 text-bosch-blue dark:bg-sky-500/20 dark:text-sky-300'
          : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-600',
      ].join(' ')}
    >
      {icon}
    </button>
  )

  const sep = (key: string) => <div key={key} className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-600" />

  return (
    <div className={`mt-5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 ${disabled ? 'pointer-events-none opacity-70' : ''}`}>
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800">
        <select
          disabled={disabled}
          onChange={e => {
            const val = e.target.value
            if (!val) return
            exec('formatBlock', val)
            e.target.value = ''
          }}
          defaultValue=""
          className="h-7 cursor-pointer rounded border border-slate-200 bg-white px-1 text-xs text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200"
        >
          <option value="">Format...</option>
          <option value="<p>">Paragraph</option>
          <option value="<h1>">Heading 1</option>
          <option value="<h2>">Heading 2</option>
          <option value="<h3>">Heading 3</option>
          <option value="<h4>">Heading 4</option>
        </select>

        {sep('s1')}
        {btn('Bold (Ctrl+B)',      () => exec('bold'),          <Bold size={13} />,          'bold')}
        {btn('Italic (Ctrl+I)',    () => exec('italic'),        <Italic size={13} />,        'italic')}
        {btn('Underline (Ctrl+U)',  () => exec('underline'),     <Underline size={13} />,     'underline')}
        {btn('Strikethrough',      () => exec('strikeThrough'), <Strikethrough size={13} />, 'strikeThrough')}

        {sep('s2')}
        {btn('Align Left',   () => exec('justifyLeft'),   <AlignLeft size={13} />)}
        {btn('Align Center', () => exec('justifyCenter'), <AlignCenter size={13} />)}
        {btn('Align Right',  () => exec('justifyRight'),  <AlignRight size={13} />)}

        {sep('s3')}
        {btn('Bullet List',   () => exec('insertUnorderedList'), <List size={13} />,        'insertUnorderedList')}
        {btn('Numbered List', () => exec('insertOrderedList'),   <ListOrdered size={13} />, 'insertOrderedList')}

        {sep('s4')}
        {btn('Insert Link', handleInsertLink,          <Link size={13} />)}
        {btn('Remove Link', () => exec('unlink'),      <Unlink size={13} />)}

        {sep('s5')}
        {btn('Undo (Ctrl+Z)', () => exec('undo'), <Undo2 size={13} />)}
        {btn('Redo (Ctrl+Y)', () => exec('redo'), <Redo2 size={13} />)}
      </div>

      <div
        ref={editorRef}
        contentEditable={!disabled}
        suppressContentEditableWarning
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onKeyUp={refreshActiveCommands}
        onMouseUp={refreshActiveCommands}
        data-placeholder={placeholder}
        className="html-editor-area px-4 py-3 text-sm text-slate-900 outline-none dark:text-slate-100"
        style={{ minHeight }}
      />
    </div>
  )
}
