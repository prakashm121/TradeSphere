import { motion, AnimatePresence } from 'motion/react'
import { formatMoney, formatPercent, formatSignedMoney } from '../../utils/format'

export function AccountSummary({
  loading,
  error,
  onRetry,
  cash = 0,
  invested = 0,
  unrealizedPnl = 0,
  totalCostBasis = 0,
  hasPositions = false,
  recoveryStatus,
  claimingRecovery = false,
  recoveryFeedback = null,
  onClaimRecovery,
  onOpenTerminal,
}) {
  if (loading) {
    return (
      <section
        aria-label="Account summary"
        className="rounded-[10px] bg-panel border border-border p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="flex-1 space-y-3 animate-pulse">
          <div className="h-3 w-24 rounded bg-raised" />
          <div className="h-11 w-56 rounded bg-raised" />
          <div className="h-3 w-48 rounded bg-raised" />
          <div className="h-2 w-full rounded-full bg-raised mt-2" />
        </div>
        <div className="flex flex-col gap-2 lg:w-[236px] animate-pulse">
          <div className="h-11 rounded-[6px] bg-raised" />
          <div className="h-11 rounded-[6px] bg-raised" />
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section
        aria-label="Account summary"
        className="rounded-[10px] bg-panel border border-border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-ink">Account summary unavailable</h2>
          <p className="text-xs text-muted">{error}</p>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-sm font-medium text-ink hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer shrink-0"
          >
            Retry
          </button>
        )}
      </section>
    )
  }

  const equity = Number(cash || 0) + Number(invested || 0)
  const investedPct = equity > 0 ? Math.min(100, Math.max(0, (invested / equity) * 100)) : 0
  const pnlInfo = formatSignedMoney(unrealizedPnl)
  const pnlPct = totalCostBasis > 0 ? (unrealizedPnl / totalCostBasis) * 100 : null

  const pnlColor =
    pnlInfo.direction === 'up'
      ? 'text-up'
      : pnlInfo.direction === 'down'
      ? 'text-down'
      : 'text-muted'

  const canRecover = recoveryStatus?.can_recover ?? false
  const cooldownLabel =
    recoveryStatus && !canRecover
      ? `Next boost in ${recoveryStatus.hours_left ?? 0}h ${recoveryStatus.minutes_left ?? 0}m`
      : 'Add ₹5,000 practice cash'

  return (
    <section
      aria-label="Account summary"
      className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
    >
      <div className="flex-1 flex flex-col gap-3 min-w-0">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted">Account equity</span>
          <h1 className="font-mono text-[32px] leading-[36px] lg:text-[44px] lg:leading-[48px] font-semibold tracking-[-0.02em] text-ink tabular-nums">
            {formatMoney(equity)}
          </h1>
          {hasPositions ? (
            <p className={`font-mono text-xs tabular-nums ${pnlColor}`}>
              {pnlInfo.arrow ? `${pnlInfo.arrow} ` : ''}
              {pnlInfo.text}
              {pnlPct !== null ? ` (${formatPercent(pnlPct, 2, true)})` : ''} unrealized PnL
            </p>
          ) : (
            <p className="font-mono text-xs text-muted tabular-nums">
              No open positions · Practice cash excluded from return
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <div
            className="w-full h-2 rounded-full bg-raised overflow-hidden flex justify-end"
            aria-label={`Invested ${investedPct.toFixed(1)}% of equity`}
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${investedPct}%` }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="h-full bg-focus rounded-full"
            />
          </div>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="font-mono text-xs text-muted tabular-nums">
              Cash {formatMoney(cash)}
            </span>
            <span className="font-mono text-xs text-muted tabular-nums">
              Invested {formatMoney(invested)}
            </span>
          </div>
        </div>

        <AnimatePresence>
          {recoveryFeedback && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              role="status"
              className={`text-xs font-mono ${
                recoveryFeedback.type === 'success' ? 'text-up' : 'text-down'
              }`}
            >
              {recoveryFeedback.message}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-col gap-2 shrink-0 lg:w-[236px]">
        <motion.button
          type="button"
          whileTap={{ scale: 0.99 }}
          onClick={onOpenTerminal}
          className="inline-flex items-center justify-center px-5 py-3 min-h-[44px] rounded-[6px] bg-primary text-on-primary text-sm font-medium hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus transition-opacity duration-120 cursor-pointer"
        >
          Open terminal
        </motion.button>
        <motion.button
          type="button"
          whileTap={canRecover && !claimingRecovery ? { scale: 0.99 } : undefined}
          onClick={onClaimRecovery}
          disabled={!canRecover || claimingRecovery}
          className="inline-flex items-center justify-center px-4 py-3 min-h-[44px] rounded-[6px] bg-raised text-ink border border-border text-sm font-medium hover:border-muted disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus transition-colors duration-120 whitespace-nowrap cursor-pointer"
        >
          {claimingRecovery ? 'Adding practice cash...' : cooldownLabel}
        </motion.button>
      </div>
    </section>
  )
}

export default AccountSummary
