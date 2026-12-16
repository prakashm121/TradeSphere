import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Sun, Moon } from 'lucide-react'
import { formatPrice, formatChange } from '../../utils/format'

function TickerItem({ stock, onSelect }) {
  const price = Number(stock.last_traded_price ?? stock.price ?? 0)
  const changeInfo = formatChange(stock.session_change ?? 0)
  const prevPriceRef = useRef(price)
  const [flash, setFlash] = useState(null)

  useEffect(() => {
    const prev = prevPriceRef.current
    if (prev !== price && prev > 0) {
      setFlash(price > prev ? 'up' : 'down')
      const t = setTimeout(() => setFlash(null), 200)
      prevPriceRef.current = price
      return () => clearTimeout(t)
    }
    prevPriceRef.current = price
    return undefined
  }, [price])

  const changeColor =
    changeInfo.direction === 'up'
      ? 'text-up'
      : changeInfo.direction === 'down'
      ? 'text-down'
      : 'text-muted'

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      onClick={() => onSelect && onSelect(stock)}
      className={`flex items-center gap-2 shrink-0 px-1.5 py-1 rounded-[6px] hover:bg-raised transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer ${
        flash === 'up' ? 'animate-tick-up' : flash === 'down' ? 'animate-tick-down' : ''
      }`}
    >
      <span className="text-xs font-medium text-ink">{stock.symbol}</span>
      <span className="font-mono text-xs text-ink tabular-nums">{formatPrice(price)}</span>
      <span className={`font-mono text-xs tabular-nums ${changeColor}`}>{changeInfo.text}</span>
    </motion.button>
  )
}

export function Ticker({
  stocks = [],
  socketStatus = 'live',
  onSelectStock,
  theme = 'dark',
  onToggleTheme,
}) {
  const statusConfig =
    socketStatus === 'live'
      ? { dot: 'bg-up', text: 'text-up', label: 'Live', pulse: true }
      : socketStatus === 'reconnecting'
      ? { dot: 'bg-warning', text: 'text-warning', label: 'Reconnecting', pulse: true }
      : { dot: 'bg-down', text: 'text-down', label: 'Offline', pulse: false }

  // Show top 6 liquid instruments in a clean single-line ribbon with a subtle fade mask so symbols never clip mid-word
  const visibleTickers = stocks.slice(0, 6)

  return (
    <header className="h-11 border-b border-border bg-surface px-4 sm:px-6 flex items-center gap-4 sm:gap-5 overflow-hidden whitespace-nowrap shrink-0">
      <span
        role="status"
        className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 whitespace-nowrap ${statusConfig.text}`}
      >
        <span className="relative flex h-2 w-2">
          {statusConfig.pulse && (
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${statusConfig.dot}`}
            />
          )}
          <span className={`relative inline-flex rounded-full h-2 w-2 ${statusConfig.dot}`} />
        </span>
        <span>{statusConfig.label}</span>
      </span>

      <div className="flex items-center gap-4 sm:gap-5 overflow-hidden no-scrollbar flex-1 min-w-0 [mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent_100%)]">
        {visibleTickers.length === 0 ? (
          <span className="text-xs text-muted">Loading market feed...</span>
        ) : (
          visibleTickers.map((stock) => (
            <TickerItem key={stock.stock_id} stock={stock} onSelect={onSelectStock} />
          ))
        )}
      </div>

      {onToggleTheme && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'bright' : 'dark'} theme`}
          className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] rounded-[6px] bg-raised border border-border text-muted hover:text-ink text-xs font-medium shrink-0 transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bright</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark</span>
            </>
          )}
        </motion.button>
      )}
    </header>
  )
}

export default Ticker
