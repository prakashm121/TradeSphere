import { useState } from 'react'
import { motion } from 'motion/react'
import { formatPrice, formatChange } from '../../utils/format'

export function MarketsTable({
  stocks = [],
  portfolio = [],
  selectedStockId,
  onSelectStock,
  onTradeStock,
  loading,
  error,
  onRetry,
}) {
  const [query, setQuery] = useState('')

  const holdingsByStockId = new Map()
  portfolio.forEach((p) => {
    holdingsByStockId.set(p.stock_id, p.quantity)
  })

  const filteredStocks = stocks.filter((s) => {
    if (!query.trim()) return true
    const q = query.toLowerCase()
    return s.symbol?.toLowerCase().includes(q) || s.name?.toLowerCase().includes(q)
  })

  return (
    <section
      aria-label="Markets"
      className="lg:col-span-8 rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-semibold text-ink">Markets</h2>
          {stocks.length > 0 && (
            <span className="font-mono text-xs text-muted tabular-nums">
              {filteredStocks.length}
            </span>
          )}
        </div>

        {stocks.length > 6 && (
          <input
            type="search"
            aria-label="Filter markets"
            placeholder="Filter symbol"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-40 sm:w-48 min-h-[34px] px-2.5 rounded-[6px] bg-surface border border-border text-ink placeholder-muted text-xs focus:outline-none focus:ring-2 focus:ring-focus focus:border-focus"
          />
        )}
      </div>

      {loading ? (
        <div className="space-y-2 animate-pulse">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-12 rounded-[6px] bg-raised" />
          ))}
        </div>
      ) : error ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-sm text-muted">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-sm font-medium text-ink hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      ) : stocks.length === 0 ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-sm text-muted">No market instruments returned by exchange.</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-sm font-medium text-ink hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
            >
              Refresh markets
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[390px] overflow-y-auto pr-1">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-panel z-10">
              <tr className="border-b border-border text-muted">
                <th scope="col" className="py-2.5 pr-3 text-xs font-medium">
                  Instrument
                </th>
                <th scope="col" className="py-2.5 px-3 text-right text-xs font-medium">
                  Last (₹)
                </th>
                <th scope="col" className="py-2.5 px-3 text-right text-xs font-medium">
                  Change
                </th>
                <th scope="col" className="py-2.5 px-3 text-right text-xs font-medium hidden sm:table-cell">
                  You hold
                </th>
                <th scope="col" className="py-2.5 pl-3 text-right text-xs font-medium">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredStocks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-muted">
                    No instruments match &ldquo;{query}&rdquo;
                  </td>
                </tr>
              ) : (
                filteredStocks.map((stock) => {
                  const isSelected = stock.stock_id === selectedStockId
                  const price = Number(stock.last_traded_price ?? stock.price ?? 0)
                  const changeInfo = formatChange(stock.session_change ?? 0)
                  const held = holdingsByStockId.get(stock.stock_id)

                  const changeColor =
                    changeInfo.direction === 'up'
                      ? 'text-up'
                      : changeInfo.direction === 'down'
                      ? 'text-down'
                      : 'text-muted'

                  return (
                    <tr
                      key={stock.stock_id}
                      tabIndex={0}
                      aria-selected={isSelected}
                      onClick={() => onSelectStock && onSelectStock(stock)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelectStock && onSelectStock(stock)
                        }
                      }}
                      className={`cursor-pointer transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        isSelected ? 'bg-raised' : 'hover:bg-raised/70'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <span className="text-sm font-medium text-ink">{stock.symbol}</span>
                        <span className="text-xs text-muted ml-1.5 hidden sm:inline">
                          {stock.name}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-mono text-sm font-medium text-ink tabular-nums">
                          {formatPrice(price)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className={`font-mono text-sm font-medium tabular-nums ${changeColor}`}>
                          {changeInfo.direction === 'up'
                            ? `▲ ${changeInfo.text}`
                            : changeInfo.direction === 'down'
                            ? `▼ ${changeInfo.text}`
                            : changeInfo.text}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right hidden sm:table-cell">
                        <span
                          className={`font-mono text-sm font-medium tabular-nums ${
                            held ? 'text-ink' : 'text-muted'
                          }`}
                        >
                          {held ? held : '—'}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={(e) => {
                            e.stopPropagation()
                            onTradeStock && onTradeStock(stock)
                          }}
                          className={`inline-flex items-center justify-center px-3 min-h-[44px] sm:min-h-[36px] rounded-[6px] border border-border text-ink text-xs font-medium hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer ${
                            isSelected ? 'bg-panel' : 'bg-raised'
                          }`}
                        >
                          Trade
                        </motion.button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default MarketsTable
