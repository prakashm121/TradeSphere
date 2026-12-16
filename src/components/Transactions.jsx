import { useState, useEffect, useCallback } from 'react'
import { motion } from 'motion/react'
import axios from 'axios'
import { API_BASE_URL } from '../utils/axiosAuthSetup'
import { formatMoney } from '../utils/format'
import { springPillTransition, staggerContainer, staggerItem } from '../utils/animations'

export function Transactions({ user }) {
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all')

  const fetchTransactions = useCallback(async () => {
    setError(null)
    try {
      const response = await axios.get(`${API_BASE_URL}/transactions`, { timeout: 8000 })
      setTransactions(response.data || [])
    } catch (err) {
      console.error('Error fetching transactions:', err)
      setError('Failed to load order fill history.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!user?.user_id) return
    fetchTransactions()
  }, [user?.user_id, fetchTransactions])

  const filteredTransactions = transactions.filter((t) => {
    if (filter === 'all') return true
    return t.type?.toLowerCase() === filter.toLowerCase()
  })

  const formatDate = (dateString) => {
    if (!dateString) return '—'
    const date = new Date(dateString)
    if (Number.isNaN(date.getTime())) return '—'
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
  }

  const buysCount = transactions.filter((t) => t.type?.toUpperCase() === 'BUY').length
  const sellsCount = transactions.filter((t) => t.type?.toUpperCase() === 'SELL').length

  const totalBuyAmount = transactions
    .filter((t) => t.type?.toUpperCase() === 'BUY')
    .reduce((sum, t) => sum + Number(t.price_at_transaction || 0) * Number(t.quantity || 0), 0)

  const totalSellAmount = transactions
    .filter((t) => t.type?.toUpperCase() === 'SELL')
    .reduce((sum, t) => sum + Number(t.price_at_transaction || 0) * Number(t.quantity || 0), 0)

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6"
    >
      {/* Summary & Filter */}
      <motion.section
        variants={staggerItem}
        aria-label="Execution summary"
        className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 flex-1">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">Executed fills</span>
            <h1 className="font-mono text-xl font-semibold text-ink tabular-nums">
              {transactions.length}
            </h1>
            <span className="text-xs text-muted">
              {buysCount} {buysCount === 1 ? 'buy' : 'buys'} · {sellsCount}{' '}
              {sellsCount === 1 ? 'sell' : 'sells'}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">Capital deployed</span>
            <span className="font-mono text-xl font-semibold text-ink tabular-nums">
              {formatMoney(totalBuyAmount)}
            </span>
            <span className="text-xs text-muted">Buy executions</span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted">Proceeds received</span>
            <span className="font-mono text-xl font-semibold text-ink tabular-nums">
              {formatMoney(totalSellAmount)}
            </span>
            <span className="text-xs text-muted">Sell executions</span>
          </div>
        </div>

        <div
          className="flex items-center gap-1 p-1 rounded-[6px] bg-raised border border-border self-start lg:self-auto relative"
          role="tablist"
          aria-label="Filter executions"
        >
          {[
            { id: 'all', label: 'All' },
            { id: 'buy', label: 'Buys' },
            { id: 'sell', label: 'Sells' },
          ].map((tab) => {
            const isActive = filter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setFilter(tab.id)}
                className={`relative min-h-[36px] px-3 rounded-[6px] text-xs font-medium transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10 ${
                  isActive ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="historyFilterPill"
                    transition={springPillTransition}
                    className="absolute inset-0 rounded-[6px] bg-panel border border-border -z-10"
                  />
                )}
                {tab.label}
              </button>
            )
          })}
        </div>
      </motion.section>

      {/* Order Fills Table */}
      <motion.section
        variants={staggerItem}
        aria-label="Order fills"
        className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-4"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">Order fills</h2>
          <span className="text-xs text-muted">
            {filteredTransactions.length} {filteredTransactions.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {loading ? (
          <div className="space-y-2 animate-pulse">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 rounded-[6px] bg-raised" />
            ))}
          </div>
        ) : error ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-muted">{error}</p>
            <button
              type="button"
              onClick={fetchTransactions}
              className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-sm font-medium text-ink hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-muted">
              {filter === 'all'
                ? 'No executed fills yet. Place a buy or sell order from the terminal.'
                : `No ${filter} executions recorded.`}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th scope="col" className="py-3 pr-3 text-xs font-medium">
                    Side
                  </th>
                  <th scope="col" className="py-3 px-3 text-xs font-medium">
                    Instrument
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium">
                    Shares
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium">
                    Fill price
                  </th>
                  <th scope="col" className="py-3 px-3 text-right text-xs font-medium">
                    Total
                  </th>
                  <th scope="col" className="py-3 pl-3 text-right text-xs font-medium hidden sm:table-cell">
                    Executed at
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredTransactions.map((tx, idx) => {
                  const isBuy = tx.type?.toUpperCase() === 'BUY'
                  const total = Number(tx.price_at_transaction || 0) * Number(tx.quantity || 0)

                  return (
                    <tr
                      key={tx.trade_id || tx.transaction_id || idx}
                      className="hover:bg-raised/60 transition-colors duration-120"
                    >
                      <td className="py-3 pr-3">
                        <span
                          role="status"
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] bg-raised border border-border text-xs font-medium whitespace-nowrap ${
                            isBuy ? 'text-up' : 'text-down'
                          }`}
                        >
                          {isBuy ? '▲ Buy' : '▼ Sell'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-sm font-medium text-ink">
                          {tx.symbol || tx.stock?.symbol || 'EQUITY'}
                        </span>
                        {(tx.name || tx.stock?.name) && (
                          <span className="text-xs text-muted ml-1.5 hidden sm:inline">
                            {tx.name || tx.stock?.name}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-mono text-sm font-medium text-ink tabular-nums">
                          {tx.quantity}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-mono text-sm font-medium text-ink tabular-nums">
                          {formatMoney(tx.price_at_transaction)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span className="font-mono text-sm font-medium text-ink tabular-nums">
                          {formatMoney(total)}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right hidden sm:table-cell">
                        <span className="font-mono text-xs text-muted tabular-nums">
                          {formatDate(tx.timestamp || tx.transaction_time || tx.created_at)}
                        </span>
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

export default Transactions
