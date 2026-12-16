import { useState } from 'react'
import { motion } from 'motion/react'
import { Search } from 'lucide-react'
import { formatPrice, formatChange } from '../utils/format'
import { springPillTransition } from '../utils/animations'

export function TradingStockList({
  stocks = [],
  selectedStock,
  onSelectStock,
  getOwnedQuantity,
}) {
  const [searchQuery, setSearchQuery] = useState('')

  const filteredStocks = stocks.filter((stock) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      stock.symbol?.toLowerCase().includes(q) ||
      stock.name?.toLowerCase().includes(q)
    )
  })

  return (
    <section
      aria-label="Instruments"
      className="rounded-[10px] bg-panel border border-border p-5 flex flex-col gap-4 min-w-0"
    >
      <div className="flex items-center justify-between">
        <h1 className="text-base font-semibold text-ink">Instruments</h1>
        <span className="font-mono text-xs text-muted tabular-nums">{stocks.length} listed</span>
      </div>

      <div className="relative">
        <Search
          className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Filter instruments"
          placeholder="Filter symbol or name"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full min-h-[42px] pl-9 pr-3 rounded-[6px] bg-surface border border-border text-ink placeholder-muted text-xs focus:outline-none focus:ring-2 focus:ring-focus focus:border-focus"
        />
      </div>

      <div
        className="flex flex-col gap-2 max-h-[580px] overflow-y-auto pr-1"
        role="listbox"
        aria-label="Select instrument"
      >
        {filteredStocks.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted">
            No instruments match &ldquo;{searchQuery}&rdquo;
          </div>
        ) : (
          filteredStocks.map((stock) => {
            const owned = getOwnedQuantity ? getOwnedQuantity(stock.stock_id) : 0
            const isSelected = selectedStock?.stock_id === stock.stock_id
            const price = Number(stock.last_traded_price ?? stock.price ?? 0)
            const changeInfo = formatChange(stock.session_change ?? 0)
            const changeColor =
              changeInfo.direction === 'up'
                ? 'text-up'
                : changeInfo.direction === 'down'
                ? 'text-down'
                : 'text-muted'

            return (
              <button
                key={stock.stock_id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelectStock(stock)}
                className="relative w-full px-3.5 py-3 rounded-[6px] flex items-center justify-between gap-3 text-left min-h-[56px] transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10 hover:bg-raised/60"
              >
                {isSelected && (
                  <motion.span
                    layoutId="activeTradeInstrument"
                    transition={springPillTransition}
                    className="absolute inset-0 rounded-[6px] bg-raised border border-focus -z-10"
                  />
                )}
                <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink tracking-tight">
                      {stock.symbol}
                    </span>
                    {owned !== 0 && (
                      <span className="font-mono text-[11px] text-muted bg-surface border border-border rounded-[4px] px-1.5 py-0.5 leading-none shrink-0">
                        {owned} held
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted truncate">{stock.name}</span>
                </div>

                <div className="flex flex-col items-end gap-0.5 shrink-0">
                  <span className="font-mono text-sm font-medium text-ink tabular-nums">
                    {formatPrice(price)}
                  </span>
                  <span className={`font-mono text-xs tabular-nums ${changeColor}`}>
                    {changeInfo.text}
                  </span>
                </div>
              </button>
            )
          })
        )}
      </div>
    </section>
  )
}

export default TradingStockList
