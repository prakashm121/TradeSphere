const moneyFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/**
 * Formats an amount in INR with exactly two decimals using en-IN grouping.
 * Example: 76984.8 -> "₹76,984.80"
 */
export function formatMoney(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  const abs = Math.abs(num)
  const formatted = moneyFormatter.format(abs)
  return num < 0 ? `−₹${formatted}` : `₹${formatted}`
}

/**
 * Formats a numeric price without currency symbol (for columns labeled "Last (₹)").
 */
export function formatPrice(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  return moneyFormatter.format(num)
}

/**
 * Formats a signed INR delta with semantic direction ('up' | 'down' | 'neutral').
 * Zero is strictly neutral.
 */
export function formatSignedMoney(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) {
    return { text: '—', direction: 'neutral', arrow: '' }
  }
  const rounded = Math.round(num * 100) / 100
  if (rounded > 0) {
    return {
      text: `+₹${moneyFormatter.format(rounded)}`,
      direction: 'up',
      arrow: '▲',
    }
  }
  if (rounded < 0) {
    return {
      text: `−₹${moneyFormatter.format(Math.abs(rounded))}`,
      direction: 'down',
      arrow: '▼',
    }
  }
  return {
    text: `₹${moneyFormatter.format(0)}`,
    direction: 'neutral',
    arrow: '',
  }
}

/**
 * Formats a plain delta (no ₹ symbol) for ticker / markets table.
 * Zero is strictly neutral.
 */
export function formatChange(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) {
    return { text: '—', direction: 'neutral' }
  }
  const rounded = Math.round(num * 100) / 100
  if (rounded > 0) {
    return { text: `+${moneyFormatter.format(rounded)}`, direction: 'up' }
  }
  if (rounded < 0) {
    return { text: `−${moneyFormatter.format(Math.abs(rounded))}`, direction: 'down' }
  }
  return { text: moneyFormatter.format(0), direction: 'neutral' }
}

/**
 * Formats percentage with 2 decimals (e.g. "+6.72%" or "2.7%").
 */
export function formatPercent(value, decimals = 2, signed = false) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  const rounded = Number(num.toFixed(decimals))
  if (signed) {
    if (rounded > 0) return `+${rounded.toFixed(decimals)}%`
    if (rounded < 0) return `−${Math.abs(rounded).toFixed(decimals)}%`
  }
  return `${rounded.toFixed(decimals)}%`
}
