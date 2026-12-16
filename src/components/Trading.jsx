import { useState, useEffect, useCallback } from 'react'
import { motion } from 'motion/react'
import { Maximize2 } from 'lucide-react'
import axios from 'axios'
import { API_BASE_URL } from '../utils/axiosAuthSetup'
import TradingStockList from './TradingStockList'
import TradingOrderPanel from './TradingOrderPanel'
import TradingChartModal from './TradingChartModal'
import CandleChart from './CandleChart'
import OrderBook from './dashboard/OrderBook'
import { formatMoney } from '../utils/format'
import { springPillTransition, staggerContainer, staggerItem } from '../utils/animations'

export function Trading({
  user,
  updateBalance,
  marketStream,
  selectedStockId,
  onSelectStockId,
  registerCandleHandler,
}) {
  const [tradeType, setTradeType] = useState('buy')
  const [orderType, setOrderType] = useState('MARKET')
  const [limitPrice, setLimitPrice] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [trading, setTrading] = useState(false)
  const [candles, setCandles] = useState([])
  const [candleResolution, setCandleResolution] = useState('5m')
  const [candleLoading, setCandleLoading] = useState(false)
  const [isChartOpen, setIsChartOpen] = useState(false)
  const [tradeFeedback, setTradeFeedback] = useState(null)

  const {
    stocks = [],
    portfolio = [],
    orderBook,
    bookLoading,
    bookError,
    loading,
    error,
    refreshMarketAndPortfolio,
    fetchOrderBook,
  } = marketStream || {}

  useEffect(() => {
    if (!selectedStockId && stocks.length > 0 && onSelectStockId) {
      onSelectStockId(stocks[0].stock_id)
    }
  }, [selectedStockId, stocks, onSelectStockId])

  const selectedStock =
    stocks.find((s) => s.stock_id === selectedStockId) || stocks[0] || null
  const activeStockId = selectedStock?.stock_id

  const fetchCandles = useCallback(async (stockId, resolution) => {
    if (!stockId) return
    setCandleLoading(true)
    try {
      const response = await axios.get(`${API_BASE_URL}/stocks/${stockId}/candles`, {
        params: { resolution, limit: 60 },
      })
      const incoming = response.data || []
      const sorted = [...incoming].sort((a, b) => new Date(a.open_time) - new Date(b.open_time))
      setCandles(sorted)
    } catch (err) {
      console.error('Error fetching candles:', err)
      setCandles([])
    } finally {
      setCandleLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!activeStockId) {
      setCandles([])
      return
    }
    fetchCandles(activeStockId, candleResolution)
  }, [activeStockId, candleResolution, fetchCandles])

  useEffect(() => {
    if (!selectedStock) return
    const initialPrice = Number(selectedStock.last_traded_price ?? selectedStock.price)
    setLimitPrice(Number.isFinite(initialPrice) && initialPrice > 0 ? initialPrice.toFixed(2) : '')
  }, [activeStockId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!registerCandleHandler) return undefined
    registerCandleHandler((event) => {
      if (event.type === 'candle_update' && event.stock_id === activeStockId && event.resolution === candleResolution) {
        setCandles((prev) => {
          if (!prev || prev.length === 0) return [event.candle]
          const eventTime = new Date(event.candle.open_time).getTime()
          const next = [...prev]
          const idx = next.findIndex(
            (c) => Math.abs(new Date(c.open_time).getTime() - eventTime) < 2000
          )
          if (idx >= 0) {
            const existing = next[idx]
            next[idx] = {
              ...existing,
              ...event.candle,
              open: Number(existing.open ?? event.candle.open),
              high: Math.max(Number(existing.high ?? event.candle.high), Number(event.candle.high)),
              low: Math.min(Number(existing.low ?? event.candle.low), Number(event.candle.low)),
              close: Number(event.candle.close),
              volume: Number(event.candle.volume ?? existing.volume),
            }
          } else {
            next.push(event.candle)
            next.sort((a, b) => new Date(a.open_time) - new Date(b.open_time))
          }
          return next.slice(-60)
        })
      } else if (event.type === 'trade_tick' && event.stock_id === activeStockId) {
        const tradePrice = Number(event.price)
        const tradeQty = Number(event.quantity || 1)
        setCandles((prev) => {
          if (!prev || prev.length === 0) return prev
          const next = [...prev]
          const lastIdx = next.length - 1
          const lastCandle = next[lastIdx]
          next[lastIdx] = {
            ...lastCandle,
            high: Math.max(Number(lastCandle.high || tradePrice), tradePrice),
            low: Math.min(Number(lastCandle.low || tradePrice), tradePrice),
            close: tradePrice,
            volume: Number(lastCandle.volume || 0) + tradeQty,
          }
          return next
        })
      }
    })
    return () => registerCandleHandler(null)
  }, [registerCandleHandler, activeStockId, candleResolution])

  const handleTrade = async () => {
    if (!selectedStock || quantity <= 0) return

    if (orderType === 'LIMIT' && (!limitPrice || Number(limitPrice) <= 0)) {
      setTradeFeedback({ type: 'error', message: 'Please enter a valid limit price.' })
      return
    }

    setTrading(true)
    setTradeFeedback(null)
    try {
      const requestBody = {
        stock_id: selectedStock.stock_id,
        side: tradeType === 'buy' ? 'BUY' : 'SELL',
        order_type: orderType,
        quantity: parseInt(quantity, 10),
        ...(orderType === 'LIMIT' ? { price: Number(limitPrice) } : {}),
      }

      const idemKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`

      const response = await axios.post(`${API_BASE_URL}/orders`, requestBody, {
        headers: { 'Idempotency-Key': idemKey },
      })
      updateBalance(response.data.new_balance)
      await Promise.all([
        refreshMarketAndPortfolio && refreshMarketAndPortfolio(),
        fetchOrderBook && fetchOrderBook(selectedStock.stock_id),
      ])

      const filledQty = Number(response.data?.filled_qty || 0)
      const statusLabel = response.data?.order?.status || 'ACCEPTED'
      setQuantity(1)
      setTradeFeedback({
        type: 'success',
        message:
          filledQty > 0
            ? `Filled ${filledQty} shares of ${selectedStock.symbol} (${orderType} ${tradeType.toUpperCase()}).`
            : `Order ${statusLabel.toLowerCase()} for ${quantity} shares of ${selectedStock.symbol}.`,
      })
    } catch (err) {
      console.error('Order error:', err)
      const detail = err?.response?.data?.detail || err?.response?.data?.error
      const message = detail || err?.message || 'Order execution failed.'
      setTradeFeedback({ type: 'error', message })
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        window.dispatchEvent(new Event('auth:logout'))
      }
    } finally {
      setTrading(false)
    }
  }

  const getOwnedQuantity = (stockId) => {
    if (!Array.isArray(portfolio)) return 0
    const holding = portfolio.find((p) => p.stock_id === stockId)
    return holding ? holding.quantity : 0
  }

  const orderPrice = () => {
    if (!selectedStock) return 0
    if (orderType === 'LIMIT') {
      return Number(limitPrice) || 0
    }
    if (tradeType === 'sell') {
      return Number(selectedStock.bid_price ?? selectedStock.last_traded_price ?? selectedStock.price ?? 0)
    }
    return Number(selectedStock.ask_price ?? selectedStock.last_traded_price ?? selectedStock.price ?? 0)
  }

  const calculateTotal = () => orderPrice() * quantity

  const canAfford = () => {
    if (!selectedStock) return false
    if (tradeType === 'sell') return true
    return calculateTotal() <= Number(user?.balance || 0)
  }

  if (loading && stocks.length === 0) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
        <div className="lg:col-span-3 h-96 rounded-[10px] bg-panel border border-border" />
        <div className="lg:col-span-5 h-96 rounded-[10px] bg-panel border border-border" />
        <div className="lg:col-span-4 h-96 rounded-[10px] bg-panel border border-border" />
      </div>
    )
  }

  if (error && stocks.length === 0) {
    return (
      <div className="rounded-[10px] bg-panel border border-border p-8 text-center max-w-md mx-auto my-8 space-y-3">
        <h2 className="text-base font-semibold text-ink">Unable to connect to exchange</h2>
        <p className="text-xs text-muted">{error}</p>
        <button
          type="button"
          onClick={refreshMarketAndPortfolio}
          className="min-h-[44px] px-4 rounded-[6px] bg-raised border border-border text-sm font-medium text-ink hover:border-muted cursor-pointer"
        >
          Retry
        </button>
      </div>
    )
  }

  const currentPrice = Number(selectedStock?.last_traded_price ?? selectedStock?.price ?? 0)
  const bestBid = selectedStock?.bid_price
  const bestAsk = selectedStock?.ask_price

  return (
    <>
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_340px] xl:grid-cols-[340px_minmax(0,1fr)_370px] gap-6 items-start"
      >
        {/* Left: Instrument Selector */}
        <TradingStockList
          stocks={stocks}
          selectedStock={selectedStock}
          onSelectStock={(stock) => onSelectStockId && onSelectStockId(stock.stock_id)}
          getOwnedQuantity={getOwnedQuantity}
        />

        {/* Center: Candlestick Chart + Order Book */}
        <motion.div variants={staggerItem} className="min-w-0 flex flex-col gap-6">
          <section
            aria-label="Price chart"
            className="rounded-[10px] bg-panel border border-border p-5 sm:p-6 flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-xl font-semibold text-ink">{selectedStock?.symbol}</h2>
                  <span className="text-xs text-muted">{selectedStock?.name}</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-3">
                  <motion.span
                    key={currentPrice}
                    initial={{ opacity: 0.75 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.18 }}
                    className="font-mono text-xl font-semibold text-ink tabular-nums"
                  >
                    {formatMoney(currentPrice)}
                  </motion.span>
                  <span className="font-mono text-xs text-muted tabular-nums">
                    Bid {bestBid ? formatMoney(bestBid) : '—'} · Ask{' '}
                    {bestAsk ? formatMoney(bestAsk) : '—'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div
                  className="flex items-center gap-0.5 bg-raised border border-border rounded-[6px] p-1 relative"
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
                        className={`relative px-2 py-1 rounded-[6px] font-mono text-xs cursor-pointer z-10 ${
                          isActive ? 'text-ink' : 'text-muted hover:text-ink'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="chartTimeframePill"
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
                  onClick={() => setIsChartOpen(true)}
                  aria-label="Expand chart"
                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-[6px] bg-raised border border-border text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="rounded-[6px] bg-surface border border-border p-3 min-h-[240px]">
              {candleLoading ? (
                <div className="h-56 flex items-center justify-center text-xs text-muted">
                  Loading chart...
                </div>
              ) : (
                <CandleChart candles={candles} resolution={candleResolution} height={240} />
              )}
            </div>
          </section>

          <OrderBook
            stock={selectedStock}
            orderBook={orderBook}
            loading={bookLoading}
            error={bookError}
            onRetry={() => activeStockId && fetchOrderBook && fetchOrderBook(activeStockId)}
          />
        </motion.div>

        {/* Right: Order Entry Panel (4 cols) */}
        <TradingOrderPanel
          selectedStock={selectedStock}
          tradeType={tradeType}
          setTradeType={setTradeType}
          orderType={orderType}
          setOrderType={setOrderType}
          limitPrice={limitPrice}
          setLimitPrice={setLimitPrice}
          quantity={quantity}
          setQuantity={setQuantity}
          getOwnedQuantity={getOwnedQuantity}
          orderPrice={orderPrice}
          calculateTotal={calculateTotal}
          canAfford={canAfford}
          handleTrade={handleTrade}
          trading={trading}
          userBalance={user?.balance}
          tradeFeedback={tradeFeedback}
          setTradeFeedback={setTradeFeedback}
        />
      </motion.div>

      <TradingChartModal
        isOpen={isChartOpen}
        onClose={() => setIsChartOpen(false)}
        selectedStock={selectedStock}
        candles={candles}
        candleLoading={candleLoading}
        candleResolution={candleResolution}
        setCandleResolution={setCandleResolution}
      />
    </>
  )
}

export default Trading
