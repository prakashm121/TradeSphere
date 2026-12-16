import { formatMoney, formatPercent, formatSignedMoney } from '../../utils/format'

export function PositionsTable({
  portfolio = [],
  accountEquity = 0,
  loading,
  error,
  onRetry,
  onOpenTerminal,
}) {
  return (
    <section
      aria-label="Your positions"
      className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-4"
    >
      <h2 className="text-base font-semibold text-ink">Your positions</h2>

      {loading ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-10 rounded-[6px] bg-raised" />
          <div className="h-10 rounded-[6px] bg-raised" />
        </div>
      ) : error ? (
        <div className="py-6 text-center space-y-3">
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
      ) : portfolio.length === 0 ? (
        <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-muted">
            No open positions. Your account is currently 100% cash.
          </p>
          {onOpenTerminal && (
            <button
              type="button"
              onClick={onOpenTerminal}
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
                <th scope="col" className="py-3 pl-3 text-right text-xs font-medium">
                  Weight of equity
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {portfolio.map((item) => {
                const pnl = Number(item.unrealised_pnl || 0)
                const costBasis = Math.abs(Number(item.quantity || 0)) * Number(item.avg_entry_price || 0)
                const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : null
                const pnlInfo = formatSignedMoney(pnl)
                const weight =
                  accountEquity > 0
                    ? (Math.abs(Number(item.current_value || 0)) / accountEquity) * 100
                    : 0

                const pnlColor =
                  pnlInfo.direction === 'up'
                    ? 'text-up'
                    : pnlInfo.direction === 'down'
                    ? 'text-down'
                    : 'text-muted'

                return (
                  <tr key={item.stock_id}>
                    <td className="py-3 pr-3">
                      <span className="text-sm font-medium text-ink">{item.symbol}</span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="font-mono text-sm font-medium text-ink tabular-nums">
                        {item.quantity}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right hidden sm:table-cell">
                      <span className="font-mono text-sm font-medium text-muted tabular-nums">
                        {formatMoney(item.avg_entry_price)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="font-mono text-sm font-medium text-ink tabular-nums">
                        {formatMoney(item.price)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className="font-mono text-sm font-medium text-ink tabular-nums">
                        {formatMoney(item.current_value)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right hidden md:table-cell">
                      <span className={`font-mono text-sm font-medium tabular-nums ${pnlColor}`}>
                        {pnlInfo.text}
                        {pnlPct !== null ? ` (${formatPercent(pnlPct, 2, true)})` : ''}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <span className="font-mono text-sm font-medium text-ink tabular-nums">
                        {formatPercent(weight, 1, false)}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default PositionsTable
