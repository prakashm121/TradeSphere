import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'
import { formatMoney } from '../utils/format'
import {
  modalBackdropVariants,
  modalPanelVariants,
  springPillTransition,
} from '../utils/animations'

export function TradingOrderPanel({
  selectedStock,
  tradeType,
  setTradeType,
  orderType,
  setOrderType,
  limitPrice,
  setLimitPrice,
  quantity,
  setQuantity,
  getOwnedQuantity,
  orderPrice,
  calculateTotal,
  canAfford,
  handleTrade,
  trading,
  userBalance = 50000,
  tradeFeedback,
  setTradeFeedback,
}) {
  const [showPreviewModal, setShowPreviewModal] = useState(false)

  const stockPrice = Number(selectedStock?.last_traded_price ?? selectedStock?.price ?? 0)
  const ownedQty = selectedStock && getOwnedQuantity ? getOwnedQuantity(selectedStock.stock_id) : 0
  const currentTotal = calculateTotal()
  const pricePerShare = orderPrice()

  const handleQuickQty = (amount) => {
    if (amount === 'max') {
      if (tradeType === 'sell') {
        setQuantity(Math.max(1, ownedQty || 1))
      } else {
        const p = pricePerShare > 0 ? pricePerShare : stockPrice
        if (p > 0) {
          const maxAffordable = Math.floor(userBalance / (p * 1.05))
          setQuantity(Math.max(1, maxAffordable))
        }
      }
    } else {
      setQuantity(amount)
    }
  }

  const handleConfirmOrder = () => {
    setShowPreviewModal(false)
    handleTrade()
  }

  const referenceLabel =
    orderType === 'LIMIT'
      ? 'Limit price'
      : tradeType === 'buy'
      ? 'Best ask'
      : 'Best bid'

  const referencePrice =
    orderType === 'LIMIT'
      ? Number(limitPrice) || 0
      : tradeType === 'buy'
      ? Number(selectedStock?.ask_price ?? stockPrice)
      : Number(selectedStock?.bid_price ?? stockPrice)

  return (
    <section
      aria-label="Order entry"
      className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-4 min-w-0"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-ink">Place order</h2>
        <span className="font-mono text-xs text-muted">{selectedStock?.symbol || '—'}</span>
      </div>

      {!selectedStock ? (
        <p className="py-8 text-center text-xs text-muted">
          Select an instrument to place an order.
        </p>
      ) : (
        <>
          {/* Buy / Sell Side Toggle with Sliding Spring Pill */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-[6px] bg-raised border border-border relative">
            <button
              type="button"
              onClick={() => setTradeType('buy')}
              className={`relative min-h-[40px] rounded-[6px] text-sm font-medium transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10 ${
                tradeType === 'buy' ? 'text-up' : 'text-muted hover:text-ink'
              }`}
            >
              {tradeType === 'buy' && (
                <motion.span
                  layoutId="tradeSidePill"
                  transition={springPillTransition}
                  className="absolute inset-0 rounded-[6px] bg-panel border border-up -z-10"
                />
              )}
              Buy
            </button>
            <button
              type="button"
              onClick={() => setTradeType('sell')}
              className={`relative min-h-[40px] rounded-[6px] text-sm font-medium transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10 ${
                tradeType === 'sell' ? 'text-down' : 'text-muted hover:text-ink'
              }`}
            >
              {tradeType === 'sell' && (
                <motion.span
                  layoutId="tradeSidePill"
                  transition={springPillTransition}
                  className="absolute inset-0 rounded-[6px] bg-panel border border-down -z-10"
                />
              )}
              Sell
            </button>
          </div>

          {/* Order Type with Sliding Spring Pill */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">Order type</span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-[6px] bg-raised border border-border relative">
              <button
                type="button"
                onClick={() => setOrderType('MARKET')}
                className={`relative min-h-[36px] rounded-[6px] text-xs font-medium transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10 ${
                  orderType === 'MARKET' ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {orderType === 'MARKET' && (
                  <motion.span
                    layoutId="orderTypePill"
                    transition={springPillTransition}
                    className="absolute inset-0 rounded-[6px] bg-panel border border-border -z-10"
                  />
                )}
                Market
              </button>
              <button
                type="button"
                onClick={() => setOrderType('LIMIT')}
                className={`relative min-h-[36px] rounded-[6px] text-xs font-medium transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10 ${
                  orderType === 'LIMIT' ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {orderType === 'LIMIT' && (
                  <motion.span
                    layoutId="orderTypePill"
                    transition={springPillTransition}
                    className="absolute inset-0 rounded-[6px] bg-panel border border-border -z-10"
                  />
                )}
                Limit
              </button>
            </div>
          </div>

          {/* Conditional Limit Price */}
          <AnimatePresence initial={false}>
            {orderType === 'LIMIT' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col gap-1.5 overflow-hidden"
              >
                <label htmlFor="limit-price" className="text-xs font-medium text-muted">
                  Limit price (₹)
                </label>
                <input
                  id="limit-price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] px-3 rounded-[6px] bg-surface border border-border text-ink font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-focus focus:border-focus"
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Shares Quantity */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="order-qty" className="text-xs font-medium text-muted">
                Shares
              </label>
              <span className="text-xs text-muted">Held: {ownedQty}</span>
            </div>
            <input
              id="order-qty"
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full min-h-[44px] px-3 rounded-[6px] bg-surface border border-border text-ink font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-focus focus:border-focus"
            />
            <div className="grid grid-cols-5 gap-1 pt-1">
              {[1, 5, 10, 25].map((qty) => (
                <motion.button
                  key={qty}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => handleQuickQty(qty)}
                  className={`min-h-[36px] rounded-[6px] bg-raised border font-mono text-xs transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer ${
                    Number(quantity) === qty
                      ? 'border-muted text-ink'
                      : 'border-border text-muted hover:text-ink'
                  }`}
                >
                  {qty}
                </motion.button>
              ))}
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => handleQuickQty('max')}
                className="min-h-[36px] rounded-[6px] bg-raised border border-border text-muted hover:text-ink font-mono text-xs transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
              >
                Max
              </motion.button>
            </div>
          </div>

          {/* Order Summary */}
          <div className="rounded-[6px] bg-surface border border-border p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">{referenceLabel}</span>
              <span className="font-mono text-xs text-ink tabular-nums">
                {referencePrice > 0 ? formatMoney(referencePrice) : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">Estimated total</span>
              <span className="font-mono text-sm font-medium text-ink tabular-nums">
                {formatMoney(currentTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="text-xs text-muted">Available cash</span>
              <span className="font-mono text-xs text-ink tabular-nums">
                {formatMoney(userBalance)}
              </span>
            </div>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            {orderType === 'MARKET'
              ? 'Market orders execute as immediate-or-cancel with a 5% slippage collar.'
              : 'Limit orders rest in the order book until matched at your limit price or better.'}
          </p>

          <AnimatePresence>
            {tradeFeedback && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                role="status"
                className={`p-3 rounded-[6px] bg-raised border text-xs flex items-start gap-2 ${
                  tradeFeedback.type === 'success'
                    ? 'border-up/40 text-up'
                    : 'border-down/40 text-down'
                }`}
              >
                {tradeFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span className="flex-1 text-ink">{tradeFeedback.message}</span>
                {setTradeFeedback && (
                  <button
                    type="button"
                    onClick={() => setTradeFeedback(null)}
                    aria-label="Dismiss message"
                    className="text-muted hover:text-ink cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            whileTap={!trading && canAfford() ? { scale: 0.99 } : undefined}
            onClick={() => setShowPreviewModal(true)}
            disabled={trading || !canAfford()}
            className="w-full inline-flex items-center justify-center px-5 py-3 min-h-[44px] rounded-[6px] bg-primary text-on-primary text-sm font-medium hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus transition-opacity duration-120 cursor-pointer"
          >
            {trading
              ? 'Submitting order...'
              : tradeType === 'buy'
              ? 'Place buy order'
              : 'Place sell order'}
          </motion.button>

          <AnimatePresence>
            {showPreviewModal && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-label="Confirm order"
              >
                <motion.div
                  variants={modalBackdropVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  onClick={() => setShowPreviewModal(false)}
                  className="fixed inset-0 bg-black/70"
                />
                <motion.div
                  variants={modalPanelVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="w-full max-w-md rounded-[10px] bg-panel border border-border p-6 space-y-4 relative z-10"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-border">
                    <h3 className="text-base font-semibold text-ink">Confirm order</h3>
                    <button
                      type="button"
                      onClick={() => setShowPreviewModal(false)}
                      aria-label="Close confirmation"
                      className="text-muted hover:text-ink p-1 rounded-[6px] cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="rounded-[6px] bg-surface border border-border p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted">Instrument</span>
                      <span className="text-ink font-medium">
                        {selectedStock.symbol} · {selectedStock.name}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Action</span>
                      <span className={`font-medium ${tradeType === 'buy' ? 'text-up' : 'text-down'}`}>
                        {tradeType === 'buy' ? 'Buy' : 'Sell'} {quantity} shares ({orderType})
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-border">
                      <span className="text-muted">Estimated total</span>
                      <span className="font-mono font-medium text-ink tabular-nums">
                        {formatMoney(currentTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowPreviewModal(false)}
                      className="flex-1 min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-sm font-medium text-ink hover:border-muted cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmOrder}
                      className="flex-1 min-h-[44px] px-4 rounded-[6px] bg-primary text-on-primary text-sm font-medium hover:opacity-90 cursor-pointer"
                    >
                      Confirm order
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </>
      )}
    </section>
  )
}

export default TradingOrderPanel
