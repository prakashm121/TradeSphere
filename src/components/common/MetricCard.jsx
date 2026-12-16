import { HelpCircle } from 'lucide-react'

export function MetricCard({
  title,
  value,
  subvalue,
  trend, // 'up' | 'down' | 'neutral'
  trendLabel,
  icon: Icon,
  tooltip,
  accentColor = 'blue', // 'blue' | 'emerald' | 'purple' | 'amber'
}) {
  const getAccentStyles = () => {
    switch (accentColor) {
      case 'emerald':
        return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
      case 'purple':
        return 'text-purple-400 bg-purple-500/10 border-purple-500/20'
      case 'amber':
        return 'text-amber-400 bg-amber-500/10 border-amber-500/20'
      case 'rose':
        return 'text-rose-400 bg-rose-500/10 border-rose-500/20'
      default:
        return 'text-sky-400 bg-sky-500/10 border-sky-500/20'
    }
  }

  return (
    <div className="ts-card p-5 relative overflow-hidden group">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <span>{title}</span>
            {tooltip && (
              <span className="cursor-help text-zinc-500 hover:text-zinc-300" title={tooltip}>
                <HelpCircle className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
          <div className="text-2xl font-bold tracking-tight text-white font-mono tabular-nums">
            {value}
          </div>
        </div>
        {Icon && (
          <div className={`p-2.5 rounded-xl border ${getAccentStyles()}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>

      {(subvalue || trendLabel) && (
        <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
          {subvalue && <span className="text-zinc-400 font-mono tabular-nums">{subvalue}</span>}
          {trendLabel && (
            <span
              className={`font-semibold font-mono tabular-nums ${
                trend === 'up'
                  ? 'text-emerald-400'
                  : trend === 'down'
                  ? 'text-rose-400'
                  : 'text-zinc-400'
              }`}
            >
              {trendLabel}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export default MetricCard
