import { Activity, WifiOff } from 'lucide-react'

export function StatusPill({ status = 'connected', label }) {
  if (status === 'connected') {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
        </span>
        <span>{label || 'Live · Connected'}</span>
      </div>
    )
  }

  if (status === 'syncing' || status === 'connecting') {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 border border-amber-500/20 text-amber-400">
        <Activity className="w-3 h-3 animate-pulse" />
        <span>{label || 'Syncing feed...'}</span>
      </div>
    )
  }

  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-500/10 border border-rose-500/20 text-rose-400">
      <WifiOff className="w-3 h-3" />
      <span>{label || 'Disconnected'}</span>
    </div>
  )
}

export default StatusPill
