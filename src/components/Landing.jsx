import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Layers,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react'
import { signInWithGoogle } from '../utils/supabase'
import { springPillTransition, staggerContainer, staggerItem } from '../utils/animations'
import { formatMoney } from '../utils/format'

const PREVIEW_BOOKS = {
  AAPL: {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    last: 208.1,
    changePct: 1.24,
    asks: [
      { price: 209.4, qty: 140, width: 88 },
      { price: 208.9, qty: 85, width: 54 },
      { price: 208.45, qty: 40, width: 26 },
    ],
    bids: [
      { price: 207.75, qty: 52, width: 34 },
      { price: 207.3, qty: 108, width: 68 },
      { price: 206.85, qty: 160, width: 100 },
    ],
  },
  RELIANCE: {
    symbol: 'RELIANCE',
    name: 'Reliance Industries',
    last: 2532.95,
    changePct: 0.68,
    asks: [
      { price: 2544.5, qty: 32, width: 84 },
      { price: 2539.8, qty: 20, width: 52 },
      { price: 2535.4, qty: 10, width: 26 },
    ],
    bids: [
      { price: 2530.5, qty: 12, width: 32 },
      { price: 2526.2, qty: 24, width: 64 },
      { price: 2521.4, qty: 38, width: 100 },
    ],
  },
  NVDA: {
    symbol: 'NVDA',
    name: 'NVIDIA Corp.',
    last: 892.85,
    changePct: -0.42,
    asks: [
      { price: 897.2, qty: 75, width: 86 },
      { price: 895.1, qty: 44, width: 50 },
      { price: 893.6, qty: 18, width: 22 },
    ],
    bids: [
      { price: 892.1, qty: 26, width: 31 },
      { price: 889.9, qty: 58, width: 68 },
      { price: 887.4, qty: 84, width: 100 },
    ],
  },
}

const PREVIEW_SYMBOLS = Object.keys(PREVIEW_BOOKS)

const ENGINE_STEPS = [
  {
    index: '01',
    title: 'Escrow & validation',
    detail: 'Cash for buys and shares for sells lock atomically before your order enters the book.',
    icon: Lock,
  },
  {
    index: '02',
    title: 'Price-time matching',
    detail: 'Incoming orders sweep resting liquidity strictly by best price first, then earliest timestamp.',
    icon: Layers,
  },
  {
    index: '03',
    title: 'Double-entry settlement',
    detail: 'Every fill, partial fill, and cancellation writes an immutable server-side ledger entry.',
    icon: ShieldCheck,
  },
]

const PILLARS = [
  {
    spec: 'FIFO · NO SYNTHETIC DRIFT',
    title: 'Pure order book matching',
    body: 'Prices move only when resting bids and asks match in PostgreSQL under row-level locks.',
  },
  {
    spec: '±5.00% IOC COLLAR',
    title: 'Slippage protection',
    body: 'Market orders run immediate-or-cancel with an automatic 5% price collar on thin books.',
  },
  {
    spec: '8 GUIDED MODULES',
    title: 'Built for learning first',
    body: 'Pair live practice with step-by-step lessons on spreads, market depth, margin, and escrow.',
  },
]

export function Landing({ onLoginClick, onSignupClick, theme = 'dark', onToggleTheme }) {
  const [googleLoading, setGoogleLoading] = useState(false)
  const [activeSymbol, setActiveSymbol] = useState('AAPL')
  const [simulatedFill, setSimulatedFill] = useState(null)
  const [pulsePhase, setPulsePhase] = useState(0)
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    if (prefersReducedMotion) return undefined
    const timer = setInterval(() => {
      setPulsePhase((p) => (p + 1) % 3)
    }, 2600)
    return () => clearInterval(timer)
  }, [prefersReducedMotion])

  const book = PREVIEW_BOOKS[activeSymbol]
  const bestAsk = book.asks[book.asks.length - 1]
  const bestBid = book.bids[0]
  const spread = bestAsk.price - bestBid.price

  const handleDirectGoogleAuth = async () => {
    try {
      setGoogleLoading(true)
      await signInWithGoogle()
    } catch (err) {
      console.error('Google OAuth launch error:', err)
      setGoogleLoading(false)
      if (onLoginClick) onLoginClick()
    }
  }

  const handleSimulateFill = (side) => {
    const fillPrice = side === 'BUY' ? bestAsk.price : bestBid.price
    setSimulatedFill({
      side,
      symbol: book.symbol,
      qty: 5,
      price: fillPrice,
      key: `${book.symbol}-${side}-${Date.now()}`,
    })
  }

  const handleSymbolChange = (sym) => {
    setActiveSymbol(sym)
    setSimulatedFill(null)
  }

  return (
    <div className="min-h-screen bg-surface text-ink flex flex-col relative overflow-x-hidden">
      {/* Subtle architectural hairline grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] opacity-30 [background-image:linear-gradient(to_right,var(--ts-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--ts-border)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_70%_70%_at_50%_0%,#000_40%,transparent_100%)]"
      />

      {/* Top Navigation */}
      <header className="sticky top-0 z-20 border-b border-border bg-surface/85 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/Stock.png"
              alt="TradeSphere logo"
              className="w-7 h-7 rounded-[6px] object-contain shrink-0"
            />
            <span className="text-base font-semibold text-ink tracking-tight whitespace-nowrap">
              TradeSphere
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {onToggleTheme && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={onToggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'bright' : 'dark'} theme`}
                className="min-h-[44px] px-3 rounded-[6px] bg-raised border border-border text-muted hover:text-ink text-xs font-medium inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Bright</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Dark</span>
                  </>
                )}
              </motion.button>
            )}
            <button
              type="button"
              onClick={onLoginClick || handleDirectGoogleAuth}
              className="min-h-[44px] px-3 sm:px-4 rounded-[6px] text-muted hover:text-ink text-sm font-medium inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer whitespace-nowrap"
            >
              Sign in
            </button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={onSignupClick || handleDirectGoogleAuth}
              disabled={googleLoading}
              className="min-h-[44px] px-4 sm:px-5 rounded-[6px] bg-primary text-on-primary text-sm font-medium inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer whitespace-nowrap"
            >
              <span>{googleLoading ? 'Connecting...' : 'Open dashboard'}</span>
              <ArrowUpRight className="w-4 h-4 hidden sm:inline" aria-hidden="true" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <motion.main
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="relative z-10 flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-10 sm:gap-14"
      >
        {/* Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <motion.div variants={staggerItem} className="lg:col-span-7 flex flex-col gap-5">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-panel border border-border text-xs text-muted">
              <span className="w-1.5 h-1.5 rounded-full bg-up" aria-hidden="true" />
              <span>FIFO limit order book · Zero real capital at risk</span>
            </div>

            <h1 className="font-mono text-[32px] leading-[36px] lg:text-[44px] lg:leading-[48px] font-semibold tracking-[-0.02em] text-ink">
              Learn real order book mechanics without risking real capital.
            </h1>

            <p className="text-sm sm:text-base text-muted max-w-prose leading-relaxed">
              Prices move only when limit or market orders match in the order book. Practice
              price-time priority, cash escrow, and short-selling margin rules with ₹50,000.00 in
              starting practice cash.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <motion.button
                type="button"
                whileTap={{ scale: 0.99 }}
                onClick={handleDirectGoogleAuth}
                disabled={googleLoading}
                className="min-h-[44px] px-5 py-3 rounded-[6px] bg-primary text-on-primary text-sm font-medium inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
              >
                <span>
                  {googleLoading ? 'Connecting to Google...' : 'Start with ₹50,000.00 practice cash'}
                </span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.99 }}
                onClick={onLoginClick || handleDirectGoogleAuth}
                className="min-h-[44px] px-4 py-3 rounded-[6px] bg-raised border border-border text-ink text-sm font-medium inline-flex items-center gap-2 hover:border-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-muted" aria-hidden="true" />
                <span>Explore 8-module academy</span>
              </motion.button>
            </div>

            {/* Key Account Mechanics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-border">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted">Starting cash</span>
                <span className="font-mono text-base sm:text-xl font-semibold text-ink tabular-nums">
                  ₹50,000.00
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted">Daily top-up</span>
                <span className="font-mono text-base sm:text-xl font-semibold text-ink tabular-nums">
                  ₹5,000.00
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted">Equities</span>
                <span className="font-mono text-base sm:text-xl font-semibold text-ink tabular-nums">
                  22 tickers
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted">Curriculum</span>
                <span className="font-mono text-base sm:text-xl font-semibold text-ink tabular-nums">
                  8 modules
                </span>
              </div>
            </div>
          </motion.div>

          {/* Right: Interactive L2 Order Book Preview */}
          <motion.div
            variants={staggerItem}
            className="lg:col-span-5 rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-4"
          >
            {/* Symbol switcher pills */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
              <div className="flex items-center gap-1 p-1 rounded-[6px] bg-raised border border-border">
                {PREVIEW_SYMBOLS.map((sym) => {
                  const isActive = sym === activeSymbol
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => handleSymbolChange(sym)}
                      className={`relative px-2.5 py-1 text-xs font-mono font-medium rounded-[4px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${isActive ? 'text-ink' : 'text-muted hover:text-ink'
                        }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="landing-preview-symbol"
                          transition={springPillTransition}
                          className="absolute inset-0 rounded-[4px] bg-panel border border-border"
                        />
                      )}
                      <span className="relative z-10">{sym}</span>
                    </button>
                  )
                })}
              </div>
              <span className="text-xs text-muted">Interactive preview</span>
            </div>

            {/* Instrument header */}
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="text-xs text-muted">
                  {book.symbol} · {book.name}
                </div>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={book.symbol}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16 }}
                    className="font-mono text-2xl font-semibold text-ink tabular-nums mt-0.5"
                  >
                    {formatMoney(book.last)}
                  </motion.div>
                </AnimatePresence>
              </div>
              <span
                className={`font-mono text-xs font-medium tabular-nums ${book.changePct >= 0 ? 'text-up' : 'text-down'
                  }`}
              >
                {book.changePct >= 0 ? `▲ +${book.changePct.toFixed(2)}%` : `▼ ${book.changePct.toFixed(2)}%`}
              </span>
            </div>

            {/* L2 Depth Ladder */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-medium text-muted">
                <span>Ask price</span>
                <span>Size</span>
              </div>
              {book.asks.map((ask, idx) => {
                const deltaQty = pulsePhase === idx ? 4 : 0
                const barWidth = Math.min(100, ask.width + (pulsePhase === idx ? 5 : 0))
                return (
                  <div
                    key={`${book.symbol}-ask-${ask.price}`}
                    className="relative flex items-center justify-between px-2.5 py-1.5 rounded-[6px] overflow-hidden"
                  >
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${barWidth}%` }}
                      transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
                      className="absolute inset-y-0 right-0 bg-down/15"
                    />
                    <span className="relative font-mono text-xs text-down tabular-nums">
                      {ask.price.toFixed(2)}
                    </span>
                    <span className="relative font-mono text-xs text-ink tabular-nums">
                      {ask.qty + deltaQty}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="flex items-center justify-between py-2 px-2.5 border-y border-border bg-raised/50 rounded-[6px]">
              <span className="text-xs text-muted">Spread</span>
              <span className="font-mono text-xs font-medium text-ink tabular-nums">
                {formatMoney(spread)}
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-medium text-muted">
                <span>Bid price</span>
                <span>Size</span>
              </div>
              {book.bids.map((bid, idx) => {
                const deltaQty = pulsePhase === (2 - idx) ? 6 : 0
                const barWidth = Math.min(100, bid.width + (pulsePhase === (2 - idx) ? 4 : 0))
                return (
                  <div
                    key={`${book.symbol}-bid-${bid.price}`}
                    className="relative flex items-center justify-between px-2.5 py-1.5 rounded-[6px] overflow-hidden"
                  >
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${barWidth}%` }}
                      transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
                      className="absolute inset-y-0 right-0 bg-up/15"
                    />
                    <span className="relative font-mono text-xs text-up tabular-nums">
                      {bid.price.toFixed(2)}
                    </span>
                    <span className="relative font-mono text-xs text-ink tabular-nums">
                      {bid.qty + deltaQty}
                    </span>
                  </div>
                )
              })}
            </div>

            {/* Interactive Match Tester */}
            <div className="pt-2 border-t border-border flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleSimulateFill('BUY')}
                  className="min-h-[40px] px-3 rounded-[6px] bg-up/15 border border-up/30 text-up text-xs font-medium hover:bg-up/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                >
                  Simulate buy 5 @ {bestAsk.price.toFixed(2)}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleSimulateFill('SELL')}
                  className="min-h-[40px] px-3 rounded-[6px] bg-down/15 border border-down/30 text-down text-xs font-medium hover:bg-down/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                >
                  Simulate sell 5 @ {bestBid.price.toFixed(2)}
                </motion.button>
              </div>

              <AnimatePresence mode="wait">
                {simulatedFill ? (
                  <motion.div
                    key={simulatedFill.key}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="flex items-center gap-2 px-3 py-2 rounded-[6px] bg-raised border border-border text-xs text-ink"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-up shrink-0" aria-hidden="true" />
                    <span className="font-mono tabular-nums">
                      Sample fill: {simulatedFill.side} 5 {simulatedFill.symbol} @{' '}
                      {formatMoney(simulatedFill.price)} · Total{' '}
                      {formatMoney(simulatedFill.price * simulatedFill.qty)}
                    </span>
                  </motion.div>
                ) : (
                  <div className="text-[11px] text-muted px-1">
                    Click above to preview how a 5-share market order sweeps the best resting quote.
                  </div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </section>

        {/* How Every Order Clears */}
        <motion.section
          variants={staggerItem}
          className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-border">
            <h2 className="text-base font-semibold text-ink">How every order settles</h2>
            <span className="text-xs text-muted">
              Server-authoritative matching inside PostgreSQL transactions
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ENGINE_STEPS.map((step) => {
              const Icon = step.icon
              return (
                <div key={step.index} className="flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-[6px] bg-raised border border-border flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-focus" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-muted">{step.index}</span>
                      <h3 className="text-sm font-semibold text-ink">{step.title}</h3>
                    </div>
                    <p className="text-xs text-muted leading-relaxed">{step.detail}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </motion.section>

        {/* Architectural Pillars */}
        <motion.section
          variants={staggerItem}
          className="grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          {PILLARS.map((pillar) => (
            <article
              key={pillar.title}
              className="rounded-[10px] bg-panel border border-border p-6 flex flex-col gap-2.5"
            >
              <span className="font-mono text-[11px] font-medium text-muted tracking-wider">
                {pillar.spec}
              </span>
              <h2 className="text-base font-semibold text-ink">{pillar.title}</h2>
              <p className="text-xs text-muted leading-relaxed">{pillar.body}</p>
            </article>
          ))}
        </motion.section>
      </motion.main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-border bg-surface">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted">
          <span>TradeSphere · Simulated exchange for equity & order book practice</span>
          <button
            type="button"
            onClick={handleDirectGoogleAuth}
            disabled={googleLoading}
            className="text-ink hover:underline font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-[4px] px-1 py-0.5"
          >
            {googleLoading ? 'Connecting...' : 'Sign in with Google →'}
          </button>
        </div>
      </footer>
    </div>
  )
}

export default Landing
