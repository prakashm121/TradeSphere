import { useState, useEffect, useRef, useCallback } from 'react'
import axios from 'axios'
import { MotionConfig, motion, AnimatePresence } from 'motion/react'
import { BarChart3, TrendingUp, Wallet, History, BookOpen } from 'lucide-react'
import Landing from './components/Landing'
import Login from './components/Login'
import Dashboard from './components/Dashboard'
import Portfolio from './components/Portfolio'
import Trading from './components/Trading'
import Transactions from './components/Transactions'
import LearningJourney from './components/LearningJourney'
import Ticker from './components/dashboard/Ticker'
import './App.css'
import { auth } from './utils/auth'
import { API_BASE_URL } from './utils/axiosAuthSetup'
import { supabase, signOutSupabase } from './utils/supabase'
import { useMarketStream } from './hooks/useMarketStream'
import { pageVariants, springPillTransition } from './utils/animations'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'trading', label: 'Trade', icon: TrendingUp },
  { id: 'portfolio', label: 'Portfolio', icon: Wallet },
  { id: 'transactions', label: 'History', icon: History },
  { id: 'learning', label: 'Academy', icon: BookOpen },
]

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('dashboard')
  const [authView, setAuthView] = useState('landing')
  const [selectedStockId, setSelectedStockId] = useState(null)
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('ts_theme') || 'dark'
    } catch {
      return 'dark'
    }
  })

  const candleHandlerRef = useRef(null)
  const handleCandleEvent = useCallback((evt) => {
    if (candleHandlerRef.current) {
      candleHandlerRef.current(evt)
    }
  }, [])

  const registerCandleHandler = useCallback((fn) => {
    candleHandlerRef.current = fn
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    try {
      localStorage.setItem('ts_theme', theme)
    } catch {
      // ignore storage errors
    }
  }, [theme])

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'bright' : 'dark'))
  }, [])

  useEffect(() => {
    let isMounted = true

    const syncSupabaseSession = async (session) => {
      if (!session?.user?.email) return false
      try {
        const res = await axios.post(`${API_BASE_URL}/auth/google`, {
          email: session.user.email,
          access_token: session.access_token,
        })
        const data = res.data
        const token = data?.access_token
        if (token) {
          auth.setToken(token)
          const validatedUser = {
            user_id: data.user?.user_id ?? 1,
            email: data.user?.email ?? session.user.email,
            balance: typeof data.user?.balance === 'number' ? data.user.balance : 50000.0,
          }
          if (isMounted) {
            setUser(validatedUser)
            auth.setUser(validatedUser)
            if (window.location.hash) {
              window.history.replaceState(null, '', window.location.pathname)
            }
          }
          return true
        }
      } catch (err) {
        console.error('Supabase session exchange error:', err)
      }
      return false
    }

    const initAuth = async () => {
      try {
        const { data } = await supabase.auth.getSession()
        if (data?.session?.user?.email) {
          const synced = await syncSupabaseSession(data.session)
          if (synced) {
            if (isMounted) setLoading(false)
            return
          }
        }

        const token = auth.getToken()
        const savedUser = auth.getUser()

        if (token && savedUser && savedUser.user_id && typeof savedUser.balance === 'number') {
          if (isMounted) {
            setUser(savedUser)
          }
          try {
            const [meRes, balanceRes] = await Promise.all([
              axios.get(`${API_BASE_URL}/auth/me`),
              axios.get(`${API_BASE_URL}/balance`),
            ])
            const updatedUser = {
              user_id: meRes.data.user_id,
              email: meRes.data.email,
              balance:
                typeof balanceRes.data?.balance === 'number'
                  ? balanceRes.data.balance
                  : savedUser.balance,
            }
            if (isMounted) {
              setUser(updatedUser)
              auth.setUser(updatedUser)
            }
          } catch {
            // Keep savedUser if background refresh fails
          }
        } else {
          auth.clearAuth()
        }
      } catch (err) {
        console.warn('Initial auth check warning:', err)
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    initAuth()

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session) {
        await syncSupabaseSession(session)
        if (isMounted) setLoading(false)
      }
    })

    return () => {
      isMounted = false
      authListener?.subscription?.unsubscribe()
    }
  }, [])

  const handleLogin = (userData) => {
    setUser(userData)
    auth.setUser(userData)
  }

  const handleLogout = async () => {
    setUser(null)
    auth.clearAuth()
    await signOutSupabase()
    setActiveTab('dashboard')
    setAuthView('landing')
  }

  const updateUserBalance = useCallback((newBalance) => {
    setUser((prev) => {
      if (!prev) return prev
      const updatedUser = { ...prev, balance: newBalance }
      auth.setUser(updatedUser)
      return updatedUser
    })
  }, [])

  useEffect(() => {
    const onForcedLogout = () => {
      setUser(null)
      setActiveTab('dashboard')
      setAuthView('landing')
    }
    window.addEventListener('auth:logout', onForcedLogout)
    return () => window.removeEventListener('auth:logout', onForcedLogout)
  }, [])

  const marketStream = useMarketStream({
    userId: user?.user_id,
    selectedStockId,
    onCandleEvent: handleCandleEvent,
  })

  const navigateToTrading = useCallback((stockId) => {
    if (stockId) {
      setSelectedStockId(stockId)
    }
    setActiveTab('trading')
  }, [])

  if (loading) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-surface flex flex-col items-center justify-center text-ink gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-border border-t-focus animate-spin" />
          <p className="text-muted text-xs font-mono">Loading TradeSphere...</p>
        </div>
      </MotionConfig>
    )
  }

  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="wait">
          {authView === 'login' ? (
            <motion.div
              key="login"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              <Login onLogin={handleLogin} onBack={() => setAuthView('landing')} />
            </motion.div>
          ) : (
            <motion.div
              key="landing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              <Landing
                onLoginClick={() => setAuthView('login')}
                onSignupClick={() => setAuthView('login')}
                theme={theme}
                onToggleTheme={toggleTheme}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    )
  }

  const displayHandle = user.email?.split('@')[0] || user.username || 'Trader'

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return (
          <Dashboard
            user={user}
            updateBalance={updateUserBalance}
            onNavigateToTrading={navigateToTrading}
            marketStream={marketStream}
            selectedStockId={selectedStockId}
            onSelectStockId={setSelectedStockId}
          />
        )
      case 'trading':
        return (
          <Trading
            user={user}
            updateBalance={updateUserBalance}
            marketStream={marketStream}
            selectedStockId={selectedStockId}
            onSelectStockId={setSelectedStockId}
            registerCandleHandler={registerCandleHandler}
          />
        )
      case 'portfolio':
        return (
          <Portfolio
            user={user}
            onNavigateToTrading={navigateToTrading}
            marketStream={marketStream}
          />
        )
      case 'transactions':
        return <Transactions user={user} />
      case 'learning':
        return <LearningJourney />
      default:
        return (
          <Dashboard
            user={user}
            updateBalance={updateUserBalance}
            onNavigateToTrading={navigateToTrading}
            marketStream={marketStream}
            selectedStockId={selectedStockId}
            onSelectStockId={setSelectedStockId}
          />
        )
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen md:h-screen md:overflow-hidden bg-surface text-ink flex flex-col md:flex-row">
        {/* Persistent Desktop Sidebar (200px, locked to viewport) */}
        <aside className="hidden md:flex md:w-[200px] md:h-full shrink-0 bg-surface border-r border-border flex-col justify-between p-4">
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-2.5 px-2">
              <img
                src="/Stock.png"
                alt="TradeSphere logo"
                className="w-7 h-7 rounded-[6px] object-contain shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <span className="text-base font-semibold text-ink tracking-tight whitespace-nowrap leading-tight">
                  TradeSphere
                </span>
                <span className="text-[11px] text-muted whitespace-nowrap">
                  Simulated exchange
                </span>
              </div>
            </div>

            <nav aria-label="Primary" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative min-h-[44px] px-3 rounded-[6px] text-sm font-medium flex items-center whitespace-nowrap text-left transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10 ${
                      isActive ? 'text-ink' : 'text-muted hover:text-ink hover:bg-panel/60'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebarNavIndicator"
                        transition={springPillTransition}
                        className="absolute inset-0 rounded-[6px] bg-raised border border-border -z-10"
                      />
                    )}
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 pt-4 border-t border-border px-2 min-w-0">
            <span className="text-xs text-muted truncate">{displayHandle}</span>
            <span className="text-xs text-muted shrink-0" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-muted hover:text-ink transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-[6px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </aside>

        {/* Mobile Top Identity Bar (<768px) */}
        <div className="md:hidden h-12 px-4 border-b border-border bg-surface flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/Stock.png"
              alt="TradeSphere logo"
              className="w-6 h-6 rounded-[4px] object-contain shrink-0"
            />
            <span className="text-sm font-semibold text-ink whitespace-nowrap">TradeSphere</span>
            <span className="text-xs text-muted truncate">Simulated exchange</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-muted max-w-[100px] truncate">{displayHandle}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[36px] px-2 text-xs text-muted hover:text-ink rounded-[6px] border border-border bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer whitespace-nowrap"
            >
              Sign out
            </button>
          </div>
        </div>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col md:h-full md:overflow-hidden pb-16 md:pb-0">
          <Ticker
            stocks={marketStream.stocks}
            socketStatus={marketStream.socketStatus}
            onSelectStock={(stock) => {
              setSelectedStockId(stock.stock_id)
              if (activeTab !== 'trading') {
                setActiveTab('dashboard')
              }
            }}
            theme={theme}
            onToggleTheme={toggleTheme}
          />

          <main className="flex-1 md:overflow-y-auto p-4 sm:p-6 flex flex-col">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                variants={pageVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-[1440px] mx-auto"
              >
                {renderContent()}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Mobile Bottom Tab Bar (<768px) */}
        <nav
          aria-label="Primary mobile"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-border grid grid-cols-5 px-1 py-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-[6px] text-[11px] font-medium transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer z-10 ${
                  isActive ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobileNavIndicator"
                    transition={springPillTransition}
                    className="absolute inset-0 rounded-[6px] bg-raised -z-10"
                  />
                )}
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </MotionConfig>
  )
}

export default App
