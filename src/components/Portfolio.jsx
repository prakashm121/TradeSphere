import { useState, useEffect, useCallback } from 'react'
import { motion } from 'motion/react'
import axios from 'axios'
import { API_BASE_URL } from '../utils/axiosAuthSetup'
import { formatMoney, formatPercent, formatSignedMoney } from '../utils/format'
import { staggerContainer, staggerItem } from '../utils/animations'

export function Portfolio({ user, onNavigateToTrading, marketStream }) {
  const [localPortfolio, setLocalPortfolio] = useState([])
  const [loading, setLoading] = useState(!marketStream)
  const [error, setError] = useState(null)

  const fetchPortfolio = useCallback(async () => {
    setError(null)
    try {
      const response = await axios.get(`${API_BASE_URL}/portfolio`, { timeout: 8000 })
      setLocalPortfolio(response.data || [])
    } catch (err) {
      console.error('Error fetching portfolio:', err)
      setError('Failed to load portfolio positions.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!user?.user_id) return
    if (!marketStream) {
      fetchPortfolio()
    }
  }, [user?.user_id, marketStream, fetchPortfolio])

  const portfolio = marketStream?.portfolio ?? localPortfolio
  const isLoading = marketStream ? marketStream.loading && portfolio.length === 0 : loading
  const activeError = marketStream
    ? marketStream.error && portfolio.length === 0
      ? marketStream.error
      : null
    : error
  const handleRetry = marketStream?.refreshMarketAndPortfolio ?? fetchPortfolio

  const totalValue = portfolio.reduce((sum, item) => sum + Number(item.current_value || 0), 0)
  const totalShares = portfolio.reduce((sum, item) => sum + Math.abs(Number(item.quantity || 0)), 0)
  const cash = Number(user?.balance || 0)
  const totalEquity = cash + totalValue
  const cashWeight = totalEquity > 0 ? (cash / totalEquity) * 100 : 100

  const totalUnrealized = portfolio.reduce((sum, item) => sum + Number(item.unrealised_pnl || 0), 0)
  const totalCost = portfolio.reduce(
    (sum, item) => sum + Math.abs(Number(item.quantity || 0)) * Number(item.avg_entry_price || 0),
    0
  )
  const totalPnlPct = totalCost > 0 ? (totalUnrealized / totalCost) * 100 : null
  const totalPnlInfo = formatSignedMoney(totalUnrealized)
  const pnlColor =
    totalPnlInfo.direction === 'up'
      ? 'text-up'
      : totalPnlInfo.direction === 'down'
      ? 'text-down'
      : 'text-muted'

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6"
    >
      {/* Portfolio Summary */}
      <motion.section
        variants={staggerItem}
        aria-label="Portfolio summary"
        className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 flex-1">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">Portfolio value</span>
            <h1 className="font-mono text-xl font-semibold text-ink tabular-nums">
              {formatMoney(totalValue)}
            </h1>
            <span className={`font-mono text-xs tabular-nums ${pnlColor}`}>
              {totalPnlInfo.arrow ? `${totalPnlInfo.arrow} ` : ''}
              {totalPnlInfo.text}
              {totalPnlPct !== null ? ` (${formatPercent(totalPnlPct, 2, true)})` : ''}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">Available cash</span>
            <span className="font-mono text-xl font-semibold text-ink tabular-nums">
              {formatMoney(cash)}
            </span>
            <span className="text-xs text-muted">
              {formatPercent(cashWeight, 1, false)} of equity
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">Open positions</span>
            <span className="font-mono text-xl font-semibold text-ink tabular-nums">
              {portfolio.length}
            </span>
            <span className="text-xs text-muted">
              {totalShares.toLocaleString('en-IN')} total shares
            </span>
          </div>
        </div>

        {onNavigateToTrading && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            onClick={() => onNavigateToTrading()}
            className="inline-flex items-center justify-center px-5 py-3 min-h-[44px] rounded-[6px] bg-primary text-on-primary text-sm font-medium hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus transition-opacity duration-120 shrink-0 cursor-pointer self-start lg:self-auto"
          >
            Open terminal
          </motion.button>
        )}
      </motion.section>

      {/* Positions Table */}
      <motion.section
        variants={staggerItem}
        aria-label="Positions"
        className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-4"
      >
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <h2 className="text-base font-semibold text-ink">Positions</h2>
          <span className="text-xs text-muted">Marked to last traded price</span>
        </div>

        {isLoading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 rounded-[6px] bg-raised" />
            ))}
          </div>
        ) : activeError ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-muted">{activeError}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-sm font-medium text-ink hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : portfolio.length === 0 ? (
          <div className="py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-muted">
              No holdings yet. Open the terminal to place your first buy or limit order.
            </p>
            {onNavigateToTrading && (
              <button
                type="button"
                onClick={() => onNavigateToTrading()}
                className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-sm font-medium text-ink hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer shrink-0 self-start sm:self-auto"
              >
                Open terminal
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th scope="col" className="py-3 pr-3 text-xs font-medium">
                    Instrument
                  </th>
                  <th scope="col" className="py-3 px-3 text-xs font-medium">
                    Side
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium">
                    Shares
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium hidden sm:table-cell">
                    Avg cost
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium">
                    Price
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium">
                    Value
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium hidden md:table-cell">
                    Unrealized PnL
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium hidden sm:table-cell">
                    Weight
                  </th>
                  <th scope="col" className="py-3 pl-3 text-right text-xs font-medium">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {portfolio.map((stock) => {
                  const isShort = Number(stock.quantity || 0) < 0
                  const weight =
                    totalEquity > 0
                      ? (Math.abs(Number(stock.current_value || 0)) / totalEquity) * 100
                      : 0
                  const pnlInfo = formatSignedMoney(stock.unrealised_pnl || 0)
                  const itemPnlColor =
                    pnlInfo.direction === 'up'
                      ? 'text-up'
                      : pnlInfo.direction === 'down'
                      ? 'text-down'
                      : 'text-muted'

                  return (
                    <tr key={stock.stock_id} className="hover:bg-raised/60 transition-colors duration-120">
                      <td className="py-3 pr-3">
                        <span className="text-sm font-medium text-ink">{stock.symbol}</span>
                        <span className="text-xs text-muted ml-1.5 hidden sm:inline">
                          {stock.name}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          role="status"
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-raised border border-border text-xs font-medium whitespace-nowrap ${
                            isShort ? 'text-down' : 'text-up'
                          }`}
                        >
                          {isShort ? '▼ Short' : '▲ Long'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-mono text-sm font-medium text-ink tabular-nums">
                          {stock.quantity}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right hidden sm:table-cell">
                        <span className="font-mono text-sm font-medium text-muted tabular-nums">
                          {formatMoney(stock.avg_entry_price)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-mono text-sm font-medium text-ink tabular-nums">
                          {formatMoney(stock.price)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-mono text-sm font-medium text-ink tabular-nums">
                          {formatMoney(stock.current_value)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right hidden md:table-cell">
                        <span className={`font-mono text-sm font-medium tabular-nums ${itemPnlColor}`}>
                          {pnlInfo.text}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right hidden sm:table-cell">
                        <span className="font-mono text-sm font-medium text-ink tabular-nums">
                          {formatPercent(weight, 1, false)}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => onNavigateToTrading && onNavigateToTrading(stock.stock_id)}
                          className="inline-flex items-center justify-center px-3 min-h-[44px] sm:min-h-[36px] rounded-[6px] bg-raised border border-border text-ink text-xs font-medium hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                        >
                          Trade
                        </motion.button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </motion.section>
    </motion.div>
  )
}

export default Portfolio
