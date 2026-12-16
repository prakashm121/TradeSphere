import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { ArrowLeft, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { signInWithGoogle } from '../utils/supabase'

export function Login({ onBack }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleGoogleSignIn = async () => {
    try {
      setLoading(true)
      setError('')
      await signInWithGoogle()
    } catch (err) {
      console.error('Google sign-in error:', err)
      setError(err?.message || 'Failed to sign in with Google. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-surface text-ink flex flex-col justify-center items-center p-6">
      <main className="w-full max-w-[420px] flex flex-col gap-4">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink self-start min-h-[36px] rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to home</span>
          </button>
        )}

        <section
          aria-label="Sign in"
          className="rounded-[10px] bg-panel border border-border p-8 flex flex-col gap-6"
        >
          <div className="flex items-center gap-3">
            <img
              src="/Stock.png"
              alt="TradeSphere logo"
              className="w-9 h-9 rounded-[6px] object-contain shrink-0"
            />
            <div className="flex flex-col gap-0.5">
              <h1 className="text-xl font-semibold text-ink tracking-tight">TradeSphere</h1>
              <p className="text-sm text-muted">
                Sign in to access your simulated exchange account.
              </p>
            </div>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                role="alert"
                className="p-3 rounded-[6px] bg-raised border border-down/40 text-down text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full min-h-[44px] px-5 py-3 rounded-[6px] bg-ink text-surface text-sm font-medium inline-flex items-center justify-center gap-3 hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus transition-opacity duration-120 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>{loading ? 'Redirecting to Google...' : 'Continue with Google'}</span>
          </motion.button>

          <div className="pt-4 border-t border-border flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs text-muted">
              <CheckCircle2 className="w-4 h-4 text-up shrink-0" aria-hidden="true" />
              <span>₹50,000.00 starting practice cash</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted">
              <CheckCircle2 className="w-4 h-4 text-up shrink-0" aria-hidden="true" />
              <span>Live L2 order books and 8-module academy</span>
            </div>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            Simulated paper trading only. No real funds or monetary liability.
          </p>
        </section>
      </main>
    </div>
  )
}

export default Login
