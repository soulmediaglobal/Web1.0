import { Search, X } from 'lucide-react'

export type ToolbarFilter = {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}

type Props = {
  query?: string
  onQuery?: (value: string) => void
  placeholder?: string
  filters?: ToolbarFilter[]
  shown?: number
  total?: number
}

// Shared search + filter bar for CMS lists (same look as the Employee list).
export function ListToolbar({ query, onQuery, placeholder = 'Search…', filters = [], shown, total }: Props) {
  const filtered = Boolean(query?.trim()) || filters.some((filter) => filter.value !== '')
  return (
    <div className="cms-employee-toolbar" role="search">
      {onQuery ? (
        <label className="cms-employee-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={query ?? ''} onChange={(event) => onQuery(event.target.value)} placeholder={placeholder} aria-label={placeholder} />
        </label>
      ) : null}
      {filters.map((filter) => (
        <select key={filter.label} className="cms-select" value={filter.value} onChange={(event) => filter.onChange(event.target.value)} aria-label={filter.label}>
          {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ))}
      {filtered ? (
        <button type="button" className="cms-link-button cms-toolbar-reset" onClick={() => { onQuery?.(''); filters.forEach((filter) => filter.onChange('')) }}>
          <X size={14} /> Clear{shown !== undefined && total !== undefined ? ` · ${shown} of ${total}` : ''}
        </button>
      ) : null}
    </div>
  )
}

export function NoMatchRow({ colSpan, text = 'Nothing matches these filters.' }: { colSpan: number; text?: string }) {
  return <tr className="is-static"><td colSpan={colSpan}>{text}</td></tr>
}
