import { useMemo } from 'react'
import { formatPrice } from '../utils/format'

function formatTimeLabel(openTime, resolution) {
  const date = new Date(openTime)
  if (Number.isNaN(date.getTime())) return ''

  if (resolution === '1D' || resolution === '1W') {
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  }

  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
}

function toNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

export function CandleChart({
  candles = [],
  width = 720,
  height = 280,
  maxBars = 40,
  resolution = '5m',
}) {
  const chartCandles = useMemo(
    () =>
      candles
        .map((c) => ({
          ...c,
          open: toNumber(c.open),
          high: toNumber(c.high),
          low: toNumber(c.low),
          close: toNumber(c.close),
          volume: Number.isFinite(Number(c.volume)) ? Number(c.volume) : 0,
        }))
        .sort((a, b) => new Date(a.open_time) - new Date(b.open_time))
        .slice(-maxBars),
    [candles, maxBars]
  )

  if (!chartCandles.length) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-muted text-xs py-6 gap-1">
        <p>No candlestick bars available for this timeframe yet.</p>
      </div>
    )
  }

  const values = chartCandles.flatMap((c) => [c.open, c.high, c.low, c.close])
  const maxValue = Math.max(...values)
  const minValue = Math.min(...values)
  const valueRange = maxValue - minValue || 1
  const volumeMax = Math.max(...chartCandles.map((c) => c.volume || 0), 1)

  const paddingLeft = 10
  const paddingRight = 64
  const paddingTop = 16
  const paddingBottom = 26
  const chartWidth = width - paddingLeft - paddingRight
  const priceHeight = height - paddingTop - paddingBottom - 40
  const volumeHeight = 32

  const visibleCandles = Math.max(chartCandles.length, 10)
  const candleGap = chartWidth / visibleCandles
  const candleWidth = Math.min(16, Math.max(4, candleGap * 0.6))

  const scalePrice = (val) => paddingTop + ((maxValue - val) / valueRange) * priceHeight
  const scaleVolume = (vol) =>
    paddingTop + priceHeight + 8 + volumeHeight - (vol / volumeMax) * volumeHeight

  const latestCandle = chartCandles[chartCandles.length - 1]
  const lastPrice = latestCandle?.close || 0
  const lastPriceY = scalePrice(lastPrice)

  return (
    <div className="relative w-full overflow-hidden select-none">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-muted pb-2 mb-2 border-b border-border">
        <span>
          O <strong className="text-ink font-medium">{formatPrice(latestCandle.open)}</strong>
        </span>
        <span>
          H <strong className="text-up font-medium">{formatPrice(latestCandle.high)}</strong>
        </span>
        <span>
          L <strong className="text-down font-medium">{formatPrice(latestCandle.low)}</strong>
        </span>
        <span>
          C <strong className="text-ink font-medium">{formatPrice(latestCandle.close)}</strong>
        </span>
        <span>
          Vol{' '}
          <strong className="text-ink font-medium">
            {latestCandle.volume.toLocaleString('en-IN')}
          </strong>
        </span>
      </div>

      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block"
        role="img"
        aria-label={`Candlestick chart (${resolution})`}
      >
        {[0, 0.33, 0.66, 1].map((ratio) => {
          const y = paddingTop + ratio * priceHeight
          const value = maxValue - ratio * valueRange
          return (
            <g key={`grid-${ratio}`}>
              <line
                x1={paddingLeft}
                x2={width - paddingRight}
                y1={y}
                y2={y}
                stroke="var(--ts-border)"
                strokeWidth="1"
              />
              <text
                x={width - paddingRight + 6}
                y={y + 3.5}
                textAnchor="start"
                fontSize="10"
                fontFamily="IBM Plex Mono, monospace"
                fill="var(--ts-muted)"
              >
                {value.toFixed(2)}
              </text>
            </g>
          )
        })}

        {/* Volume Bars */}
        {chartCandles.map((c, idx) => {
          const isBull = c.close >= c.open
          const x = paddingLeft + idx * candleGap + (candleGap - candleWidth) / 2
          const y = scaleVolume(c.volume)
          const barHeight = paddingTop + priceHeight + 8 + volumeHeight - y
          return (
            <rect
              key={`vol-${idx}`}
              x={x}
              y={y}
              width={candleWidth}
              height={Math.max(1, barHeight)}
              fill={isBull ? 'var(--ts-up)' : 'var(--ts-down)'}
              opacity="0.25"
            />
          )
        })}

        {/* Candlesticks */}
        {chartCandles.map((c, idx) => {
          const isBull = c.close >= c.open
          const x = paddingLeft + idx * candleGap + (candleGap - candleWidth) / 2
          const centerX = x + candleWidth / 2
          const highY = scalePrice(c.high)
          const lowY = scalePrice(c.low)
          const openY = scalePrice(c.open)
          const closeY = scalePrice(c.close)
          const bodyY = Math.min(openY, closeY)
          const bodyHeight = Math.max(1.5, Math.abs(closeY - openY))

          return (
            <g key={`candle-${idx}`}>
              <line
                x1={centerX}
                x2={centerX}
                y1={highY}
                y2={lowY}
                stroke={isBull ? 'var(--ts-up)' : 'var(--ts-down)'}
                strokeWidth="1.5"
              />
              <rect
                x={x}
                y={bodyY}
                width={candleWidth}
                height={bodyHeight}
                fill={isBull ? 'var(--ts-up)' : 'var(--ts-down)'}
                rx="1"
              />
            </g>
          )
        })}

        {/* Current Last Price Line */}
        <line
          x1={paddingLeft}
          x2={width - paddingRight}
          y1={lastPriceY}
          y2={lastPriceY}
          stroke="var(--ts-focus)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Bottom Time Labels */}
        {chartCandles.map((c, idx) => {
          const step = Math.max(1, Math.ceil(chartCandles.length / 5))
          if (idx % step !== 0) return null
          const x = paddingLeft + idx * candleGap + candleGap / 2
          const y = height - 6
          return (
            <text
              key={`time-${idx}`}
              x={x}
              y={y}
              textAnchor="middle"
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
              fill="var(--ts-muted)"
            >
              {formatTimeLabel(c.open_time, resolution)}
            </text>
          )
        })}
      </svg>
    </div>
  )
}

export default CandleChart
