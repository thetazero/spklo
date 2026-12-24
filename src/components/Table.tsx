import { useState } from 'react'

type CellValue = {
  simple: string | number
  rendered: React.ReactNode
}

type ColumnType = 'string' | 'number'
type SortDirection = 'asc' | 'desc'

interface Column {
  header: string
  type: ColumnType
}

interface TableProps {
  /** Says what the table is, for a screen reader. */
  label: string
  columns: Column[]
  rows: CellValue[][]
  /** The column the rows already come sorted by, highest first. */
  sortedBy?: number
  /**
   * The rows come best first. Numbers them; a number stays with its
   * row however the table is then sorted.
   */
  ranked?: boolean
}

export function Table({ label, columns, rows, sortedBy, ranked = false }: TableProps) {
  const [sortColumn, setSortColumn] = useState<number | null>(sortedBy ?? null)
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')

  const handleSort = (columnIndex: number) => {
    if (sortColumn === columnIndex) {
      // Toggle direction if clicking the same column
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      // New column, default to descending
      setSortColumn(columnIndex)
      setSortDirection('desc')
    }
  }

  const sortedRows = rows.map((cells, index) => ({ cells, rank: index + 1 }))
  if (sortColumn !== null) {
    const { type } = columns[sortColumn]
    sortedRows.sort((a, b) => {
      const aValue = a.cells[sortColumn].simple
      const bValue = b.cells[sortColumn].simple

      let comparison = 0
      if (type === 'number') {
        // No number (shown as a dash) goes last either way; NaN would break the whole order.
        const missing = Number(Number.isNaN(aValue)) - Number(Number.isNaN(bValue))
        if (missing !== 0) return missing
        if (Number.isNaN(aValue)) return 0
        comparison = (aValue as number) - (bValue as number)
      } else {
        comparison = String(aValue).localeCompare(String(bValue))
      }

      return sortDirection === 'asc' ? comparison : -comparison
    })
  }

  // The outer columns line up with the rest of the page.
  const edge = (index: number) =>
    `${index === columns.length - 1 ? 'pr-0 sm:pr-0' : ''} ${index === 0 && !ranked ? 'pl-0 sm:pl-0' : ''}`

  return (
    <div className="mx-4 overflow-x-auto md:mx-0">
      <table aria-label={label} className="w-full">
        <thead className="border-b border-line">
          <tr>
            {ranked && <th scope="col" className="w-8"><span className="sr-only">Rank</span></th>}
            {columns.map((column, index) => {
              const sorted = sortColumn === index
              return (
                <th
                  key={column.header}
                  scope="col"
                  aria-sort={sorted ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                  className="p-0 align-bottom"
                >
                  <button
                    onClick={() => handleSort(index)}
                    className={`min-h-12 w-full min-w-11 px-1 py-2 text-xs leading-tight font-medium text-muted hover:text-fg sm:px-3 sm:text-sm ${column.type === 'number' ? 'text-right' : 'text-left'} ${edge(index)}`}
                  >
                    {column.header}
                    {sorted && (
                      <span aria-hidden="true" className="text-[0.625rem]">
                        {' '}{sortDirection === 'asc' ? '▲' : '▼'}
                      </span>
                    )}
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map(({ cells, rank }) => (
            <tr key={rank} className="border-b border-line last:border-0">
              {ranked && <td className="text-sm text-muted">{rank}</td>}
              {cells.map((cell, index) => (
                <td
                  key={index}
                  className={`h-12 px-1 sm:px-3 ${columns[index].type === 'number' ? 'text-right whitespace-nowrap' : ''} ${edge(index)}`}
                >
                  {cell.rendered}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
