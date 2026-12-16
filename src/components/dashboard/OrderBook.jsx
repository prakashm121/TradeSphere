import { motion } from 'motion/react'
import { formatMoney, formatPrice } from '../../utils/format'

export function OrderBook({
  stock,
  orderBook,
  loading,
  error,
  onRetry,
  onOpenTerminal,
}) {
  const symbol = stock?.symbol || '—'
  const lastPrice = Number(stock?.last_traded_price ?? stock?.price ?? 0)

  const asks = (orderBook?.asks || []).slice(0, 5)
  const bids = (orderBook?.bids || []).slice(0, 5)

  // Highest ask on top, lowest (best) ask right above Spread
  const displayAsks = [...asks].sort((a, b) => Number(b.price) - Number(a.price))
  // Highest (best) bid right below Spread
  const displayBids = [...bids].sort((a, b) => Number(b.price) - Number(a.price))

  const bestAsk = asks.length > 0 ? Math.min(...asks.map((a) => Number(a.price))) : null
  const bestBid = bids.length > 0 ? Math.max(...bids.map((b) => Number(b.price))) : null
  const spread = bestAsk !== null && bestBid !== null ? bestAsk - bestBid : null

  const maxDepthQty = Math.max(
    1,
    ...displayAsks.map((a) => Number(a.quantity || 0)),
    ...displayBids.map((b) => Number(b.quantity || 0))
  )

  let dislocationWarning = null
  if (lastPrice > 0 && bestAsk !== null && bestAsk > 0) {
    const pctAboveAsk = ((lastPrice - bestAsk) / bestAsk) * 100
    if (pctAboveAsk > 5) {
      dislocationWarning = `Last trade ${formatMoney(lastPrice)} is ${pctAboveAsk.toFixed(0)}% above the best ask. It may be out of date.`
    }
  }
  if (!dislocationWarning && lastPrice > 0 && bestBid !== null && bestBid > 0) {
    const pctBelowBid = ((bestBid - lastPrice) / bestBid) * 100
    if (pctBelowBid > 5) {
      dislocationWarning = `Last trade ${formatMoney(lastPrice)} is ${pctBelowBid.toFixed(0)}% below the best bid. It may be out of date.`
    }
  }

  return (
    <section
      aria-label="Order book"
      className="lg:col-span-4 rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">{symbol} order book</h2>
        <span className="text-xs text-muted">Price · Size</span>
      </div>

      {loading && !orderBook ? (
        <div className="space-y-1.5 animate-pulse py-2">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-7 rounded-[6px] bg-raised" />
          ))}
        </div>
      ) : error ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-xs text-muted">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-xs font-medium text-ink hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      ) : displayAsks.length === 0 && displayBids.length === 0 ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-xs text-muted">No resting orders in the {symbol} book right now.</p>
          {onOpenTerminal && (
            <button
              type="button"
              onClick={onOpenTerminal}
              className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-xs font-medium text-ink hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
            >
              Place limit order
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Asks */}
          <div className="flex flex-col gap-1">
            {displayAsks.length === 0 ? (
              <div className="px-2 py-2 text-xs font-mono text-muted text-center">No resting asks</div>
            ) : (
              displayAsks.map((ask, idx) => {
                const widthPct = Math.min(100, Math.max(8, (Number(ask.quantity) / maxDepthQty) * 100))
                return (
                  <div
                    key={`ask-${ask.price}-${idx}`}
                    className="relative flex items-center justify-between px-2 py-1 rounded-[6px] overflow-hidden"
                  >
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${widthPct}%` }}
                      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                      className="absolute inset-y-0 right-0 bg-down/15"
                    />
                    <span className="relative font-mono text-xs text-down tabular-nums">
                      {formatPrice(ask.price)}
                    </span>
                    <span className="relative font-mono text-xs text-ink tabular-nums">
                      {ask.quantity}
                    </span>
                  </div>
                )
              })
            )}
          </div>

          {/* Spread */}
          <div className="flex items-center justify-between py-2 px-2 border-y border-border">
            <span className="text-xs text-muted">Spread</span>
            <span className="font-mono text-xs text-ink tabular-nums">
              {spread !== null ? formatMoney(spread) : '—'}
            </span>
          </div>

          {/* Bids */}
          <div className="flex flex-col gap-1">
            {displayBids.length === 0 ? (
              <div className="px-2 py-2 text-xs font-mono text-muted text-center">No resting bids</div>
            ) : (
              displayBids.map((bid, idx) => {
                const widthPct = Math.min(100, Math.max(8, (Number(bid.quantity) / maxDepthQty) * 100))
                return (
                  <div
                    key={`bid-${bid.price}-${idx}`}
                    className="relative flex items-center justify-between px-2 py-1 rounded-[6px] overflow-hidden"
                  >
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${widthPct}%` }}
                      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                      className="absolute inset-y-0 right-0 bg-up/15"
                    />
                    <span className="relative font-mono text-xs text-up tabular-nums">
                      {formatPrice(bid.price)}
                    </span>
                    <span className="relative font-mono text-xs text-ink tabular-nums">
                      {bid.quantity}
                    </span>
                  </div>
                )
              })
            )}
          </div>

          {dislocationWarning && (
            <p className="text-xs text-warning pt-1 leading-relaxed">{dislocationWarning}</p>
          )}
        </>
      )}
    </section>
  )
}

export default OrderBook
