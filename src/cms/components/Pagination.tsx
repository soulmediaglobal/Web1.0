import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './Button'

export function Pagination({ page, total, pageSize, onPage, disabled = false }: { page: number; total: number; pageSize: number; onPage: (page: number) => void; disabled?: boolean }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(page * pageSize, total)
  return (
    <div className="cms-pagination">
      <p>{total ? `${from}–${to} of ${total}` : 'No records'}</p>
      <div>
        <Button variant="outline" onClick={() => onPage(page - 1)} disabled={disabled || page <= 1} startIcon={<ChevronLeft size={16} />}>Prev</Button>
        <span>Page {page} / {totalPages}</span>
        <Button variant="outline" onClick={() => onPage(page + 1)} disabled={disabled || page >= totalPages} startIcon={<ChevronRight size={16} />}>Next</Button>
      </div>
    </div>
  )
}
