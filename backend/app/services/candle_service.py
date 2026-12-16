"""
CandleService: Aggregates executed trades into OHLCV candles.

For each trade tick:
- Floors trade timestamp to resolution window in UTC.
- If candle for window exists: updates high, low, close in-place and increments volume.
- If new window: creates a new candle bar.
"""
import logging
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.models.candle import Candle
from app.models.stock import Stock

logger = logging.getLogger(__name__)


class CandleService:
    """Update OHLCV candles from executed trade data."""

    RESOLUTIONS = {
        "1m": 60,          # 1 minute in seconds
        "5m": 300,         # 5 minutes
        "1h": 3600,        # 1 hour
        "1D": 86400,       # 1 day
        "1W": 604800,      # 1 week
    }

    @staticmethod
    def _floor_to_resolution(ts: datetime, resolution: str) -> datetime:
        """
        Floor a timestamp to the exact start of its resolution window in UTC.
        """
        if resolution not in CandleService.RESOLUTIONS:
            resolution = "5m"

        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        else:
            ts = ts.astimezone(timezone.utc)

        if resolution == "1D":
            return datetime(ts.year, ts.month, ts.day, 0, 0, 0, tzinfo=timezone.utc)
        if resolution == "1W":
            date = ts.date()
            start_of_week = date - timedelta(days=date.weekday())
            return datetime(start_of_week.year, start_of_week.month, start_of_week.day, 0, 0, 0, tzinfo=timezone.utc)

        seconds = CandleService.RESOLUTIONS[resolution]
        epoch_seconds = int(ts.timestamp())
        floored_epoch = (epoch_seconds // seconds) * seconds
        return datetime.fromtimestamp(floored_epoch, tz=timezone.utc)

    @staticmethod
    def update(db: Session, stock_id: int, trade_price: float, trade_qty: int, trade_ts: datetime) -> list[Candle]:
        """
        Update all intraday candles (1m, 5m, 1h) for a stock after a trade executes.
        """
        updated_candles = []
        for resolution in ("1m", "5m", "1h"):
            candle = CandleService._update_candle_for_resolution(db, stock_id, resolution, trade_price, trade_qty, trade_ts)
            if candle:
                updated_candles.append(candle)
        return updated_candles

    @staticmethod
    def _update_candle_for_resolution(
        db: Session,
        stock_id: int,
        resolution: str,
        trade_price: float,
        trade_qty: int,
        trade_ts: datetime,
    ) -> Candle:
        """
        Update the candle for a specific resolution.
        Updates high, low, close, and volume in-place on the current active bar.
        Only creates a new bar when the time window rolls over.
        """
        open_time = CandleService._floor_to_resolution(trade_ts, resolution)

        candle = (
            db.query(Candle)
            .filter(
                Candle.stock_id == stock_id,
                Candle.resolution == resolution,
                Candle.open_time == open_time,
            )
            .first()
        )

        if candle is None:
            # New candle for this window
            candle = Candle(
                stock_id=stock_id,
                resolution=resolution,
                open_time=open_time,
                open=trade_price,
                high=trade_price,
                low=trade_price,
                close=trade_price,
                volume=trade_qty,
            )
            db.add(candle)
        else:
            # Proper update strategy for existing active candle:
            # - High = max(existing high, trade_price)
            # - Low = min(existing low, trade_price)
            # - Close = latest trade_price
            # - Volume accumulates
            candle.high = max(float(candle.high), trade_price)
            candle.low = min(float(candle.low), trade_price)
            candle.close = trade_price
            candle.volume = int(candle.volume or 0) + trade_qty

        return candle
