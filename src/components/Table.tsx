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
   * The rows come best first. Numbers them, and gives the best one the yellow;
   * both stay with their row however the table is then sorted.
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

  // Lined up with the page's margins on a phone, where a table runs edge to edge.
  const edge = (index: number) =>
    `${index === columns.length - 1 ? 'pr-4' : ''} ${index === 0 && !ranked ? 'pl-4' : ''}`

  return (
    <div className="overflow-x-auto bg-white md:rounded-2xl">
      <table aria-label={label} className="w-full">
        <thead className="border-b-2 border-ink">
          <tr>
            {ranked && <th scope="col" className="w-11"><span className="sr-only">Rank</span></th>}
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
                    className={`min-h-12 w-full px-1 py-2 text-xs leading-tight tracking-tight sm:tracking-normal font-bold hover:bg-grass sm:px-3 sm:text-sm ${column.type === 'number' ? 'text-right' : 'text-left'} ${edge(index)}`}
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
            <tr key={rank} className={`border-b border-line last:border-0 ${ranked && rank === 1 ? 'bg-ball' : ''}`}>
              {ranked && <td className="pl-2 text-center text-sm font-bold">{rank}</td>}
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
