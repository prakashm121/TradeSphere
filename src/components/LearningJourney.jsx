import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { CheckCircle2, PlayCircle, Circle } from 'lucide-react'
import { formatMoney } from '../utils/format'
import { springPillTransition, staggerContainer, staggerItem } from '../utils/animations'

const MODULES = [
  {
    id: 1,
    title: 'What is a share?',
    summary:
      'Equity ownership, stock tickers, and how company valuations translate to per-share market value.',
    keyTakeaway:
      'Buying a share means acquiring fractional ownership in a company and its future cash flows.',
    exercise:
      'Compare market share prices across large-cap instruments in the Markets table and Order Book.',
  },
  {
    id: 2,
    title: 'The order book and depth',
    summary:
      'Understanding bids, asks, the bid-ask spread, and how price-time priority orders resting liquidity.',
    keyTakeaway:
      'The market price is not arbitrary; it is the most recent price where a buyer and seller matched.',
    exercise:
      'Watch resting bids and asks stack in the live depth ladder and note how depth bars shift.',
  },
  {
    id: 3,
    title: 'Market vs. limit orders',
    summary:
      'Execution certainty versus price certainty. Understanding slippage collars and resting limits.',
    keyTakeaway:
      'Market orders prioritize immediate execution over price. Limit orders guarantee price but may wait for a counterparty.',
    exercise:
      'Place a limit order inside the spread, then observe how an incoming market order crosses it.',
  },
  {
    id: 4,
    title: 'Cash escrow and buying power',
    summary:
      'How the exchange locks funds in escrow before routing orders, preventing overdrafts and settlement defaults.',
    keyTakeaway:
      'Available cash equals total balance minus buy-order escrow and short-position margin.',
    exercise:
      'Preview a limit buy order to observe the exact cash escrow reserved prior to execution.',
  },
  {
    id: 5,
    title: 'Candlesticks and volume',
    summary:
      'OHLCV bars (Open, High, Low, Close, Volume) across 1-minute, 5-minute, 1-hour, and daily intervals.',
    keyTakeaway:
      'Each candlestick summarizes all matched trades within a time bucket into price range and direction.',
    exercise:
      'Switch resolutions in the Trade terminal and verify how completed fills update the active bar.',
  },
  {
    id: 6,
    title: 'Position sizing and risk',
    summary:
      'Position sizing limits, portfolio weight awareness, and why capital preservation comes before return.',
    keyTakeaway:
      'Sizing each position relative to total equity prevents a single adverse move from wiping out your account.',
    exercise:
      'Review Weight of equity in Your positions and keep individual exposure balanced.',
  },
  {
    id: 7,
    title: 'Short selling and margin',
    summary:
      'Selling shares you borrow creates a short liability. If the market price rises, your liability grows and your account equity drops toward the 130% maintenance margin threshold, triggering forced liquidation.',
    keyTakeaway:
      'Shorting carries asymmetric risk: maximum gain is capped if price falls to zero, while upward loss is unbounded.',
    exercise:
      'Use the Short squeeze simulator below to step prices higher and observe the 130% threshold.',
  },
  {
    id: 8,
    title: 'Execution review and journal',
    summary:
      'Reviewing filled orders in History, evaluating execution prices vs. spreads, and spotting patterns.',
    keyTakeaway:
      'Auditing past fills removes guesswork and builds repeatable execution habits.',
    exercise:
      'Open the History tab and compare your fill prices against current market marks.',
  },
]

export function LearningJourney() {
  const [selectedModule, setSelectedModule] = useState(MODULES[6])
  const [completedModules, setCompletedModules] = useState([1, 2, 3, 4, 5, 6])

  const [shortQty] = useState(10)
  const [entryPrice] = useState(100.0)
  const [currentMarketPrice, setCurrentMarketPrice] = useState(100.0)
  const [userCash] = useState(2000.0)
  const [isLiquidated, setIsLiquidated] = useState(false)

  const currentLiability = shortQty * currentMarketPrice
  const accountEquity = userCash + shortQty * entryPrice - currentLiability
  const maintenanceMargin = currentLiability * 1.3
  const isMarginWarning =
    !isLiquidated && accountEquity <= maintenanceMargin * 1.15 && accountEquity > maintenanceMargin

  const handleStepPrice = (delta) => {
    if (isLiquidated) return
    const newPrice = Math.max(10, currentMarketPrice + delta)
    setCurrentMarketPrice(newPrice)

    const newLiability = shortQty * newPrice
    const newEquity = userCash + shortQty * entryPrice - newLiability
    const newMM = newLiability * 1.3

    if (newEquity <= newMM) {
      setIsLiquidated(true)
    }
  }

  const handleResetSandbox = () => {
    setCurrentMarketPrice(100.0)
    setIsLiquidated(false)
  }

  const toggleComplete = (id) => {
    setCompletedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    )
  }

  const progressPercent = (completedModules.length / MODULES.length) * 100
  const isSelectedCompleted = completedModules.includes(selectedModule.id)

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6"
    >
      {/* Curriculum Progress Banner */}
      <motion.section
        variants={staggerItem}
        aria-label="Academy progress"
        className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold text-ink tracking-tight">Financial academy</h1>
            <p className="text-sm text-muted max-w-prose">
              Eight modules covering order books, escrow accounting, candlestick structure, and
              margin risk.
            </p>
          </div>
          <div className="flex flex-col sm:items-end shrink-0">
            <span className="text-xs text-muted">Progress</span>
            <span className="font-mono text-xl font-semibold text-ink tabular-nums">
              {completedModules.length} / {MODULES.length} completed
            </span>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-raised overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="h-full bg-focus rounded-full"
          />
        </div>
      </motion.section>

      {/* 2-Column Curriculum Layout */}
      <motion.div variants={staggerItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Module List (4 cols) */}
        <section aria-label="Curriculum modules" className="lg:col-span-4 flex flex-col gap-2">
          <h2 className="text-base font-semibold text-ink mb-1">Modules</h2>

          {MODULES.map((m) => {
            const isCompleted = completedModules.includes(m.id)
            const isSelected = selectedModule.id === m.id

            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedModule(m)}
                className="relative w-full p-3 rounded-[10px] border border-transparent flex items-center justify-between text-left min-h-[44px] transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10"
              >
                {isSelected ? (
                  <motion.span
                    layoutId="academyModuleBorder"
                    transition={springPillTransition}
                    className="absolute inset-0 rounded-[10px] bg-raised border border-focus -z-10"
                  />
                ) : (
                  <span className="absolute inset-0 rounded-[10px] bg-panel border border-border hover:bg-raised/60 -z-10" />
                )}
                <div className="flex items-center gap-2.5 min-w-0">
                  {isSelected && !isCompleted ? (
                    <PlayCircle className="w-4 h-4 text-focus shrink-0" aria-hidden="true" />
                  ) : isCompleted ? (
                    <CheckCircle2 className="w-4 h-4 text-up shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={`text-sm font-medium truncate ${
                      !isCompleted && !isSelected ? 'text-muted' : 'text-ink'
                    }`}
                  >
                    {String(m.id).padStart(2, '0')} · {m.title}
                  </span>
                </div>
              </button>
            )
          })}
        </section>

        {/* Right: Active Module & Interactive Sandbox (8 cols) */}
        <section aria-label="Module detail" className="lg:col-span-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedModule.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-6"
            >
              <div className="flex flex-col gap-2">
                <span className="font-mono text-xs text-muted">
                  Module {String(selectedModule.id).padStart(2, '0')}
                </span>
                <h2 className="text-xl font-semibold text-ink tracking-tight">
                  {selectedModule.title}
                </h2>
                <p className="text-sm text-muted max-w-prose leading-relaxed">
                  {selectedModule.summary}
                </p>
              </div>

              <div className="rounded-[6px] bg-surface border border-border p-4 flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink">Key takeaway</span>
                <p className="text-xs text-muted leading-relaxed">{selectedModule.keyTakeaway}</p>
              </div>

              <div className="rounded-[6px] bg-surface border border-border p-4 flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink">Practice exercise</span>
                <p className="text-xs text-muted leading-relaxed">{selectedModule.exercise}</p>
              </div>

              {/* Interactive Short Squeeze Sandbox (Module 7) */}
              {selectedModule.id === 7 && (
                <div className="rounded-[10px] bg-surface border border-border p-5 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-semibold text-ink">Short squeeze simulator</h3>
                    <span
                      className={`font-mono text-xs ${
                        isLiquidated
                          ? 'text-down'
                          : isMarginWarning
                          ? 'text-warning'
                          : 'text-up'
                      }`}
                    >
                      {isLiquidated
                        ? 'Forced liquidation'
                        : isMarginWarning
                        ? 'Margin call warning'
                        : 'Margin healthy'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-muted">Short shares</span>
                      <span className="font-mono text-sm font-medium text-ink tabular-nums">
                        −{shortQty}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-muted">Market price</span>
                      <span className="font-mono text-sm font-medium text-ink tabular-nums">
                        {formatMoney(currentMarketPrice)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-muted">Account equity</span>
                      <span
                        className={`font-mono text-sm font-medium tabular-nums ${
                          accountEquity >= maintenanceMargin ? 'text-up' : 'text-down'
                        }`}
                      >
                        {formatMoney(accountEquity)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-muted">130% threshold</span>
                      <span className="font-mono text-sm font-medium text-warning tabular-nums">
                        {formatMoney(maintenanceMargin)}
                      </span>
                    </div>
                  </div>

                  <AnimatePresence>
                    {isLiquidated && (
                      <motion.p
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        role="alert"
                        className="text-xs text-down leading-relaxed"
                      >
                        Equity fell below the 130% maintenance threshold (
                        {formatMoney(maintenanceMargin)}). In live trading, the engine places an
                        immediate Market Buy IOC to close the short position.
                      </motion.p>
                    )}
                  </AnimatePresence>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => handleStepPrice(-10)}
                      disabled={isLiquidated}
                      className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-ink font-mono text-xs hover:border-muted disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                    >
                      −₹10.00
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => handleStepPrice(10)}
                      disabled={isLiquidated}
                      className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-ink font-mono text-xs hover:border-muted disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                    >
                      +₹10.00
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => handleStepPrice(25)}
                      disabled={isLiquidated}
                      className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-down font-mono text-xs hover:border-muted disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                    >
                      +₹25.00
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={handleResetSandbox}
                      className="min-h-[44px] px-4 rounded-[6px] bg-panel border border-border text-muted hover:text-ink text-xs font-medium ml-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                    >
                      Reset
                    </motion.button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
                <span className="text-xs text-muted">
                  {isSelectedCompleted
                    ? 'Module marked as completed.'
                    : 'Mark module complete to track your progress.'}
                </span>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => toggleComplete(selectedModule.id)}
                  className={`inline-flex items-center justify-center px-5 py-3 min-h-[44px] rounded-[6px] text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer transition-colors duration-120 ${
                    isSelectedCompleted
                      ? 'bg-raised border border-border text-up hover:border-muted'
                      : 'bg-primary text-on-primary hover:opacity-90'
                  }`}
                >
                  {isSelectedCompleted ? 'Completed' : 'Mark completed'}
                </motion.button>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>
      </motion.div>
    </motion.div>
  )
}

export default LearningJourney
