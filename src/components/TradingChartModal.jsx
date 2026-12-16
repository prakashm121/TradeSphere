import { useEffect } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { X } from 'lucide-react'
import CandleChart from './CandleChart'
import { formatMoney } from '../utils/format'
import {
  modalBackdropVariants,
  modalPanelVariants,
  springPillTransition,
} from '../utils/animations'

export function TradingChartModal({
  isOpen,
  onClose,
  selectedStock,
  candles = [],
  candleLoading,
  candleResolution,
  setCandleResolution,
}) {
  useEffect(() => {
    if (!isOpen) return undefined
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = originalOverflow || ''
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, onClose])

  const reversedCandles = [...candles].reverse()
  const price = (selectedStock?.last_traded_price ?? selectedStock?.price) || 0

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedStock?.symbol} chart`}
        >
          <motion.div
            variants={modalBackdropVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={onClose}
            className="fixed inset-0 bg-black/70"
          />
          <motion.div
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="w-full max-w-5xl rounded-[10px] bg-panel border border-border overflow-hidden flex flex-col max-h-[92vh] relative z-10"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-semibold text-ink">{selectedStock?.symbol}</h2>
                  <span className="font-mono text-sm font-medium text-ink tabular-nums">
                    {formatMoney(price)}
                  </span>
                </div>
                <p className="text-xs text-muted">{selectedStock?.name}</p>
              </div>

              <div className="flex items-center gap-3">
                <div
                  className="hidden sm:flex items-center gap-1 p-1 rounded-[6px] bg-raised border border-border relative"
                  role="tablist"
                  aria-label="Chart timeframe"
                >
                  {['1m', '5m', '1h', '1D', '1W'].map((res) => {
                    const isActive = candleResolution === res
                    return (
                      <button
                        key={res}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setCandleResolution(res)}
                        className={`relative px-2.5 py-1 rounded-[6px] font-mono text-xs cursor-pointer z-10 ${
                          isActive ? 'text-ink' : 'text-muted hover:text-ink'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="modalChartTfPill"
                            transition={springPillTransition}
                            className="absolute inset-0 rounded-[6px] bg-panel border border-border -z-10"
                          />
                        )}
                        {res}
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close chart modal"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[6px] bg-raised border border-border text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              <div className="rounded-[6px] bg-surface border border-border p-4">
                {candleLoading ? (
                  <div className="flex h-72 items-center justify-center text-xs text-muted">
                    Loading candles...
                  </div>
                ) : (
                  <CandleChart candles={candles} resolution={candleResolution} height={340} />
                )}
              </div>

              <div className="rounded-[6px] bg-surface border border-border p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-border">
                  <h3 className="text-xs font-medium text-ink">OHLCV bars</h3>
                  <span className="font-mono text-xs text-muted">{reversedCandles.length} bars</span>
                </div>

                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="text-muted border-b border-border">
                        <th scope="col" className="py-2 px-2 font-medium">Time</th>
                        <th scope="col" className="py-2 px-2 text-right font-medium">Open</th>
                        <th scope="col" className="py-2 px-2 text-right font-medium">High</th>
                        <th scope="col" className="py-2 px-2 text-right font-medium">Low</th>
                        <th scope="col" className="py-2 px-2 text-right font-medium">Close</th>
                        <th scope="col" className="py-2 px-2 text-right font-medium">Volume</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-mono tabular-nums">
                      {reversedCandles.map((c, i) => {
                        const isBull = c.close >= c.open
                        return (
                          <tr key={c.open_time || i}>
                            <td className="py-2 px-2 text-muted">
                              {Number.isNaN(new Date(c.open_time).getTime())
                                ? '—'
                                : new Date(c.open_time).toLocaleTimeString('en-IN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    second: '2-digit',
                                  })}
                            </td>
                            <td className="py-2 px-2 text-right text-ink">{formatMoney(c.open)}</td>
                            <td className="py-2 px-2 text-right text-up">{formatMoney(c.high)}</td>
                            <td className="py-2 px-2 text-right text-down">{formatMoney(c.low)}</td>
                            <td className={`py-2 px-2 text-right font-medium ${isBull ? 'text-up' : 'text-down'}`}>
                              {formatMoney(c.close)}
                            </td>
                            <td className="py-2 px-2 text-right text-muted">{c.volume || 0}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

export default TradingChartModal
