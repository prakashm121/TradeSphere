import { useState, useEffect, useRef, useCallback } from 'react'
import axios from 'axios'
import { API_BASE_URL, WS_BASE_URL } from '../utils/axiosAuthSetup'
import { auth } from '../utils/auth'

/**
 * Shared live market data & WebSocket stream hook.
 * Connects to /ws/market, sends in-message JWT auth, handles reconnects with
 * /events/resync catch-up, and tracks session price changes accurately.
 */
export function useMarketStream({ userId, selectedStockId, onCandleEvent }) {
  const [stocks, setStocks] = useState([])
  const [portfolio, setPortfolio] = useState([])
  const [orderBook, setOrderBook] = useState(null)
  const [bookLoading, setBookLoading] = useState(false)
  const [bookError, setBookError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [socketStatus, setSocketStatus] = useState('reconnecting') // 'live' | 'reconnecting' | 'offline'

  const sessionBaselineRef = useRef({})
  const lastEventIdRef = useRef(0)
  const selectedStockIdRef = useRef(selectedStockId)
  const onCandleEventRef = useRef(onCandleEvent)
  const retryCountRef = useRef(0)

  useEffect(() => {
    selectedStockIdRef.current = selectedStockId
  }, [selectedStockId])

  useEffect(() => {
    onCandleEventRef.current = onCandleEvent
  }, [onCandleEvent])

  const enrichStocks = useCallback((rawStocks) => {
    return (rawStocks || []).map((stock) => {
      const price = Number(stock.last_traded_price ?? stock.price ?? 0)
      if (sessionBaselineRef.current[stock.stock_id] == null && price > 0) {
        sessionBaselineRef.current[stock.stock_id] =
          stock.previous_close ?? stock.open_price ?? price
      }
      const baseline = sessionBaselineRef.current[stock.stock_id] ?? price
      const change = price - baseline
      return {
        ...stock,
        session_baseline: baseline,
        session_change: Number.isFinite(change) ? change : 0,
      }
    })
  }, [])

  const fetchMarketAndPortfolio = useCallback(async () => {
    if (!userId) return
    setRefreshing(true)
    setError(null)
    try {
      const [stocksRes, portfolioRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/stocks`, { timeout: 8000 }),
        axios.get(`${API_BASE_URL}/portfolio`, { timeout: 8000 }),
      ])
      setStocks(enrichStocks(stocksRes.data))
      setPortfolio(Array.isArray(portfolioRes.data) ? portfolioRes.data : [])
    } catch (err) {
      console.error('Market fetch failed:', err)
      setError(`Unable to reach exchange at ${API_BASE_URL}`)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [userId, enrichStocks])

  const fetchOrderBook = useCallback(async (stockId) => {
    if (!stockId) {
      setOrderBook(null)
      return
    }
    setBookLoading(true)
    setBookError(null)
    try {
      const res = await axios.get(`${API_BASE_URL}/stocks/${stockId}/book`, { timeout: 8000 })
      setOrderBook(res.data)
    } catch (err) {
      console.error('Order book fetch failed:', err)
      setBookError('Failed to load order book')
    } finally {
      setBookLoading(false)
    }
  }, [])

  const resyncMissedEvents = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/events/resync`, {
        params: { since: lastEventIdRef.current, limit: 100 },
        timeout: 8000,
      })
      if (typeof res.data?.current_head === 'number') {
        lastEventIdRef.current = res.data.current_head
      }
      if (res.data?.count > 0) {
        await fetchMarketAndPortfolio()
        if (selectedStockIdRef.current) {
          await fetchOrderBook(selectedStockIdRef.current)
        }
      }
    } catch (err) {
      console.warn('Events resync skipped:', err?.message)
    }
  }, [fetchMarketAndPortfolio, fetchOrderBook])

  const handleSocketEvent = useCallback((event) => {
    if (!event?.type) return

    if (event.type === 'market_snapshot' && event.data) {
      const updatesByStockId = new Map()
      Object.values(event.data).forEach((item) => {
        if (item?.stock_id != null) {
          updatesByStockId.set(item.stock_id, item)
        }
      })
      setStocks((prev) =>
        prev.map((stock) => {
          const upd = updatesByStockId.get(stock.stock_id)
          if (!upd) return stock
          const nextPrice = Number(upd.last_price ?? stock.last_traded_price ?? stock.price ?? 0)
          const baseline = sessionBaselineRef.current[stock.stock_id] ?? nextPrice
          return {
            ...stock,
            price: nextPrice,
            last_traded_price: nextPrice,
            bid_price: upd.bid ?? stock.bid_price,
            ask_price: upd.ask ?? stock.ask_price,
            session_change: nextPrice - baseline,
          }
        })
      )
      return
    }

    if (event.type === 'price_update') {
      const nextPrice = Number(event.price)
      if (!Number.isFinite(nextPrice)) return
      setStocks((prev) =>
        prev.map((stock) => {
          if (stock.stock_id !== event.stock_id) return stock
          const baseline = sessionBaselineRef.current[stock.stock_id] ?? nextPrice
          return {
            ...stock,
            price: nextPrice,
            last_traded_price: nextPrice,
            bid_price: event.bid ?? stock.bid_price,
            ask_price: event.ask ?? stock.ask_price,
            session_change: nextPrice - baseline,
          }
        })
      )
      return
    }

    if (event.type === 'trade_tick') {
      const tradePrice = Number(event.price)
      if (!Number.isFinite(tradePrice)) return
      setStocks((prev) =>
        prev.map((stock) => {
          if (stock.stock_id !== event.stock_id) return stock
          const baseline = sessionBaselineRef.current[stock.stock_id] ?? tradePrice
          return {
            ...stock,
            price: tradePrice,
            last_traded_price: tradePrice,
            session_change: tradePrice - baseline,
          }
        })
      )
      if (onCandleEventRef.current) {
        onCandleEventRef.current(event)
      }
      return
    }

    if (event.type === 'book_snapshot' && selectedStockIdRef.current === event.stock_id) {
      setOrderBook({
        stock_id: event.stock_id,
        bids: event.bids || [],
        asks: event.asks || [],
      })
      return
    }

    if (event.type === 'candle_update' && onCandleEventRef.current) {
      onCandleEventRef.current(event)
    }
  }, [])

  // Initial load
  useEffect(() => {
    if (!userId) return
    fetchMarketAndPortfolio()
    const poll = setInterval(fetchMarketAndPortfolio, 30000)
    return () => clearInterval(poll)
  }, [userId, fetchMarketAndPortfolio])

  // Fetch selected stock order book whenever selection changes
  useEffect(() => {
    if (!userId || !selectedStockId) return
    fetchOrderBook(selectedStockId)
  }, [userId, selectedStockId, fetchOrderBook])

  // WebSocket connection + exponential backoff reconnect + resync
  useEffect(() => {
    if (!userId) return

    let socket = null
    let reconnectTimer = null
    let disposed = false

    const connect = () => {
      if (disposed) return
      setSocketStatus(retryCountRef.current > 0 ? 'reconnecting' : 'reconnecting')
      try {
        socket = new WebSocket(`${WS_BASE_URL}/ws/market`)

        socket.addEventListener('open', () => {
          if (disposed) return
          const hadDisconnected = retryCountRef.current > 0
          retryCountRef.current = 0
          setSocketStatus('live')
          const token = auth.getToken()
          if (token) {
            socket.send(JSON.stringify({ type: 'auth', token }))
          }
          if (hadDisconnected) {
            resyncMissedEvents()
          } else {
            // Seed current outbox head so future reconnects replay cleanly
            axios
              .get(`${API_BASE_URL}/events/resync`, { params: { since: 0, limit: 1 }, timeout: 5000 })
              .then((r) => {
                if (typeof r.data?.current_head === 'number') {
                  lastEventIdRef.current = r.data.current_head
                }
              })
              .catch(() => {})
          }
        })

        socket.addEventListener('message', (msg) => {
          try {
            const parsed = JSON.parse(msg.data)
            handleSocketEvent(parsed)
          } catch {
            // ignore malformed frames
          }
        })

        socket.addEventListener('close', () => {
          if (disposed) return
          retryCountRef.current += 1
          setSocketStatus(retryCountRef.current >= 3 ? 'offline' : 'reconnecting')
          const delay = Math.min(15000, 1500 * Math.pow(1.5, retryCountRef.current - 1))
          reconnectTimer = setTimeout(connect, delay)
        })

        socket.addEventListener('error', () => {
          if (disposed) return
          setSocketStatus('reconnecting')
        })
      } catch {
        setSocketStatus('offline')
      }
    }

    connect()

    return () => {
      disposed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (socket) {
        try {
          socket.close(1000, 'Client cleanup')
        } catch {
          // ignore
        }
      }
    }
  }, [userId, handleSocketEvent, resyncMissedEvents])

  return {
    stocks,
    portfolio,
    orderBook,
    bookLoading,
    bookError,
    loading,
    refreshing,
    error,
    socketStatus,
    refreshMarketAndPortfolio: fetchMarketAndPortfolio,
    fetchOrderBook,
  }
}
