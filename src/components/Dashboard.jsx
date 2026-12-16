import { useState, useEffect, useCallback } from 'react'
import { motion } from 'motion/react'
import axios from 'axios'
import { API_BASE_URL } from '../utils/axiosAuthSetup'
import AccountSummary from './dashboard/AccountSummary'
import MarketsTable from './dashboard/MarketsTable'
import OrderBook from './dashboard/OrderBook'
import PositionsTable from './dashboard/PositionsTable'
import { staggerContainer, staggerItem } from '../utils/animations'

export function Dashboard({
  user,
  updateBalance,
  onNavigateToTrading,
  marketStream,
  selectedStockId,
  onSelectStockId,
}) {
  const [recoveryStatus, setRecoveryStatus] = useState(null)
  const [claimingRecovery, setClaimingRecovery] = useState(false)
  const [recoveryFeedback, setRecoveryFeedback] = useState(null)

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

  const fetchRecoveryStatus = useCallback(async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/balance/recovery-status`, { timeout: 8000 })
      setRecoveryStatus(response.data)
    } catch (err) {
      console.error('Error fetching recovery status:', err)
    }
  }, [])

  useEffect(() => {
    if (!user?.user_id) return
    fetchRecoveryStatus()
  }, [user?.user_id, fetchRecoveryStatus])

  useEffect(() => {
    if (!selectedStockId && stocks.length > 0 && onSelectStockId) {
      onSelectStockId(stocks[0].stock_id)
    }
  }, [selectedStockId, stocks, onSelectStockId])

  const handleRecovery = async () => {
    setClaimingRecovery(true)
    setRecoveryFeedback(null)
    try {
      const response = await axios.post(`${API_BASE_URL}/balance/recover`, null, { timeout: 8000 })
      updateBalance(response.data.new_balance)
      await fetchRecoveryStatus()
      setRecoveryFeedback({ type: 'success', message: 'Added ₹5,000.00 practice cash.' })
      setTimeout(() => setRecoveryFeedback(null), 5000)
    } catch (err) {
      setRecoveryFeedback({
        type: 'error',
        message: err.response?.data?.detail || err.response?.data?.error || 'Could not add practice cash.',
      })
      setTimeout(() => setRecoveryFeedback(null), 6000)
    } finally {
      setClaimingRecovery(false)
    }
  }

  const cash = Number(user?.balance || 0)
  const invested = portfolio.reduce((sum, item) => sum + Number(item.current_value || 0), 0)
  const accountEquity = cash + invested
  const unrealizedPnl = portfolio.reduce((sum, item) => sum + Number(item.unrealised_pnl || 0), 0)
  const totalCostBasis = portfolio.reduce(
    (sum, item) => sum + Math.abs(Number(item.quantity || 0)) * Number(item.avg_entry_price || 0),
    0
  )

  const selectedStock =
    stocks.find((s) => s.stock_id === selectedStockId) || stocks[0] || null

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="show"
      className="flex flex-col gap-6"
    >
      <motion.div variants={staggerItem}>
        <AccountSummary
          loading={loading && stocks.length === 0}
          error={error && stocks.length === 0 ? error : null}
          onRetry={refreshMarketAndPortfolio}
          cash={cash}
          invested={invested}
          unrealizedPnl={unrealizedPnl}
          totalCostBasis={totalCostBasis}
          hasPositions={portfolio.length > 0}
          recoveryStatus={recoveryStatus}
          claimingRecovery={claimingRecovery}
          recoveryFeedback={recoveryFeedback}
          onClaimRecovery={handleRecovery}
          onOpenTerminal={() => onNavigateToTrading && onNavigateToTrading(selectedStock?.stock_id)}
        />
      </motion.div>

      <motion.div variants={staggerItem} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <MarketsTable
          stocks={stocks}
          portfolio={portfolio}
          selectedStockId={selectedStock?.stock_id}
          onSelectStock={(stock) => onSelectStockId && onSelectStockId(stock.stock_id)}
          onTradeStock={(stock) => onNavigateToTrading && onNavigateToTrading(stock.stock_id)}
          loading={loading && stocks.length === 0}
          error={error && stocks.length === 0 ? error : null}
          onRetry={refreshMarketAndPortfolio}
        />

        <OrderBook
          stock={selectedStock}
          orderBook={orderBook}
          loading={bookLoading}
          error={bookError}
          onRetry={() => selectedStock && fetchOrderBook && fetchOrderBook(selectedStock.stock_id)}
          onOpenTerminal={() => onNavigateToTrading && onNavigateToTrading(selectedStock?.stock_id)}
        />
      </motion.div>

      <motion.div variants={staggerItem}>
        <PositionsTable
          portfolio={portfolio}
          accountEquity={accountEquity}
          loading={loading && stocks.length === 0}
          error={error && portfolio.length === 0 ? error : null}
          onRetry={refreshMarketAndPortfolio}
          onOpenTerminal={() => onNavigateToTrading && onNavigateToTrading(selectedStock?.stock_id)}
        />
      </motion.div>
    </motion.div>
  )
}

export default Dashboard
