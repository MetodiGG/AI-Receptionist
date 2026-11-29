'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from './icon'

const letterCount = value => (value.match(/\p{L}/gu) || []).length
const titleKey = value => String(value || '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('bg')
const cacheLifetimeMs = 12000
const cacheLimit = 16

export function SignupServiceSuggestions({ existingNames = [], onAdd, locale = 'bg', disabled = false }) {
  const id = useId(), input = useRef(null), rows = useRef([]), composing = useRef(false), cache = useRef(new Map())
  const [value, setValue] = useState(''), [open, setOpen] = useState(false), [active, setActive] = useState(-1), [response, setResponse] = useState(null)
  const en = locale === 'en'
  const title = value.trim().replace(/\s+/gu, ' '), titleId = titleKey(title), enough = letterCount(title) >= 2
  const requestKey = `${locale}:${title}`
  const existing = new Set(existingNames.map(titleKey).filter(Boolean))
  const exact = response?.requestKey === requestKey ? response : null
  const suggestions = exact?.suggestions?.filter(name => !existing.has(titleKey(name))).slice(0, 6) || []
  const allowCustom = enough && !existing.has(titleId) && !suggestions.some(name => titleKey(name) === titleId)
  const options = suggestions.map(name => ({ name, text: name, kind: 'catalogue' }))
  if (allowCustom) options.push({ name: title, text: en ? `Add “${title}” as a new service` : `Добави „${title}“ като нова услуга`, kind: 'custom' })
  const expanded = !disabled && open && enough && options.length > 0
  const visibleActive = expanded && active >= 0 && active < options.length ? active : -1

  useEffect(() => {
    if (disabled || !open || !enough || composing.current) return
    const cached = cache.current.get(requestKey)
    if (cached?.expiresAt > Date.now()) {
      setResponse(cached.value)
      return
    }
    const abort = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const result = await fetch('/api/public/signup-service-suggestions', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: title, locale }), signal: abort.signal,
        })
        if (!result.ok) throw Error('SUGGESTIONS_UNAVAILABLE')
        const json = await result.json()
        if (!abort.signal.aborted) {
          const result = { requestKey, suggestions: Array.isArray(json.suggestions)
            ? json.suggestions.filter(name => typeof name === 'string' && name.length <= 120 && letterCount(name) >= 2) : [] }
          cache.current.delete(requestKey)
          cache.current.set(requestKey, { value: result, expiresAt: Date.now() + cacheLifetimeMs })
          if (cache.current.size > cacheLimit) cache.current.delete(cache.current.keys().next().value)
          setActive(-1)
          setResponse(result)
        }
      } catch {
        if (!abort.signal.aborted) setResponse({ requestKey, suggestions: [], unavailable: true })
      }
    }, 180)
    return () => { clearTimeout(timer); abort.abort() }
  }, [disabled, enough, locale, open, requestKey, title])

  useEffect(() => {
    if (visibleActive >= 0) rows.current[visibleActive]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [visibleActive])

  function add(option) {
    if (disabled || !option || composing.current || existing.has(titleKey(option.name))) return
    if (onAdd?.(option.name) === false) return
    setValue(''); setOpen(false); setActive(-1); setResponse(null)
    input.current?.focus()
  }

  function onKeyDown(event) {
    if (composing.current || event.nativeEvent?.isComposing || event.keyCode === 229) return
    if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); setActive(-1) }
    else if (event.key === 'Tab') { setOpen(false); setActive(-1) }
    else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.length) {
      event.preventDefault(); setOpen(true)
      setActive(visibleActive < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1)
        : (visibleActive + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (expanded && visibleActive >= 0) add(options[visibleActive])
      else if (enough) add(options.find(option => titleKey(option.name) === titleId))
    }
  }

  const hint = !enough ? (en ? 'Suggestions after 2 letters.' : 'Предложения след 2 букви.')
    : existing.has(titleId) ? (en ? 'This service is already added.' : 'Тази услуга вече е добавена.')
      : exact?.unavailable ? (en ? 'You can still add your own service.' : 'Можеш да добавиш услуга със свое име.')
        : suggestions.length ? (en ? 'Choose a suggestion.' : 'Избери от предложенията.')
          : exact ? (en ? 'No catalogue matches.' : 'Няма съвпадение в каталога.') : ''

  return <section className="signup-service-suggestions" aria-label={en ? 'Your services' : 'Твоите услуги'}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1) } }}>
    <header className="signup-service-suggestions-heading"><h3>{en ? 'Your services' : 'Твоите услуги'}</h3><p>{en ? 'Search the catalogue or enter your own name.' : 'Потърси в каталога или добави свое име.'}</p></header>
    <div className="signup-service-suggestions-input"><Icon name="search" />
      <input id={`${id}-query`} ref={input} className="text-input" type="search" role="combobox" autoComplete="off"
        aria-label={en ? 'Search services' : 'Търси услуга'} aria-describedby={`${id}-hint`} aria-autocomplete="list" aria-haspopup="listbox"
        aria-expanded={expanded} aria-controls={expanded ? `${id}-list` : undefined} aria-activedescendant={visibleActive >= 0 ? `${id}-option-${visibleActive}` : undefined}
        disabled={disabled} maxLength={120} value={value} placeholder={en ? 'E.g. manicure' : 'Напр. маникюр'}
        onKeyDown={onKeyDown} onFocus={() => setOpen(Boolean(value.trim()))}
        onChange={event => { setValue(event.currentTarget.value); setOpen(!composing.current); setActive(-1); setResponse(null) }}
        onCompositionStart={() => { composing.current = true; setOpen(false); setActive(-1) }}
        onCompositionEnd={event => { composing.current = false; setValue(event.currentTarget.value); setOpen(true) }} />
    </div>
    <p id={`${id}-hint`} className="signup-service-suggestions-help" aria-live="polite">{hint}</p>
    {expanded && <ul id={`${id}-list`} className="signup-service-suggestions-options" role="listbox" aria-label={en ? 'Suggested services' : 'Предложения за услуги'}>
      {options.map((option, index) => <li key={`${option.kind}:${option.name}`} role="presentation"><button id={`${id}-option-${index}`}
        className={`signup-service-suggestions-option${option.kind === 'custom' ? ' signup-service-suggestions-custom' : ''}`}
        type="button" role="option" aria-selected={index === visibleActive} tabIndex={-1} ref={element => { rows.current[index] = element }}
        onPointerDown={event => { if (event.isPrimary !== false && (event.button === 0 || event.pointerType === 'touch')) event.preventDefault() }}
        onMouseDown={event => event.preventDefault()} onClick={() => add(option)}>{option.text}</button></li>)}
    </ul>}
  </section>
}
