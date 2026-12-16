import random
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timedelta, timezone

from app.core.database import get_db
from app.models.stock import Stock
from app.models.order import Order
from app.models.candle import Candle
from app.schemas.trade import StockResponse, TradeHistoryResponse
from app.schemas.order import BookLevel, BookSnapshot
from app.services.candle_service import CandleService

router = APIRouter(prefix="/stocks", tags=["stocks"])


@router.get("", response_model=list[StockResponse])
def get_stocks(db: Session = Depends(get_db)):
    """Get all stocks with their latest prices."""
    stocks = (
        db.query(Stock)
        .filter(~Stock.symbol.in_(("TEST_TS", "STAGE2_TS", "AUDIT_STK")))
        .order_by(Stock.stock_id.asc())
        .all()
    )
    return stocks


@router.get("/{stock_id}", response_model=StockResponse)
def get_stock(stock_id: int, db: Session = Depends(get_db)):
    """Get a single stock by ID."""
    stock = db.query(Stock).filter(Stock.stock_id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stock not found")
    return stock


@router.get("/{stock_id}/book", response_model=BookSnapshot)
def get_order_book(stock_id: int, limit: int = 5, db: Session = Depends(get_db)):
    """Get top bid and ask levels for a stock."""
    stock = db.query(Stock).filter(Stock.stock_id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stock not found")
    
    bids_rows = (
        db.query(Order.price, func.sum(Order.remaining_quantity))
        .filter(
            Order.stock_id == stock_id,
            Order.side == "BUY",
            Order.status.in_(("OPEN", "PARTIAL", "PARTIALLY_FILLED")),
            Order.remaining_quantity > 0,
            Order.price.isnot(None),
        )
        .group_by(Order.price)
        .order_by(Order.price.desc())
        .limit(limit)
        .all()
    )
    
    asks_rows = (
        db.query(Order.price, func.sum(Order.remaining_quantity))
        .filter(
            Order.stock_id == stock_id,
            Order.side == "SELL",
            Order.status.in_(("OPEN", "PARTIAL", "PARTIALLY_FILLED")),
            Order.remaining_quantity > 0,
            Order.price.isnot(None),
        )
        .group_by(Order.price)
        .order_by(Order.price.asc())
        .limit(limit)
        .all()
    )
    
    return {
        "stock_id": stock_id,
        "bids": [BookLevel(price=float(p), quantity=int(q)) for p, q in bids_rows],
        "asks": [BookLevel(price=float(p), quantity=int(q)) for p, q in asks_rows],
    }


@router.get("/{stock_id}/candles", response_model=List[dict])
def get_candles(
    stock_id: int,
    resolution: str = "5m",
    limit: int = 60,
    db: Session = Depends(get_db),
):
    """
    Get OHLCV candles for a stock.
    Returns indexed, chronological candles with proper open, high, low, close values.
    """
    valid_resolutions = ("1m", "5m", "1h", "1D", "1W")
    if resolution not in valid_resolutions:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid resolution. Must be 1m, 5m, 1h, 1D, or 1W.")
    
    stock = db.query(Stock).filter(Stock.stock_id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stock not found")

    limit = max(10, min(limit, 200))
    step_seconds = CandleService.RESOLUTIONS.get(resolution, 300)
    now = datetime.now(timezone.utc)

    # 1. Fetch latest stored candles
    db_candles = (
        db.query(Candle)
        .filter(Candle.stock_id == stock_id, Candle.resolution == resolution)
        .order_by(Candle.open_time.desc())
        .limit(limit)
        .all()
    )

    if db_candles:
        candles = list(reversed(db_candles))
        
        # Ensure active candle is represented
        current_open_time = CandleService._floor_to_resolution(now, resolution)
        latest_open_time = candles[-1].open_time
        if latest_open_time.tzinfo is None:
            latest_open_time = latest_open_time.replace(tzinfo=timezone.utc)

        if current_open_time > latest_open_time:
            last_price = round(float(stock.last_traded_price or stock.price or candles[-1].close), 2)
            candles.append({
                "id": 0,
                "stock_id": stock_id,
                "resolution": resolution,
                "open_time": current_open_time.isoformat(),
                "open": last_price,
                "high": last_price,
                "low": last_price,
                "close": last_price,
                "volume": 0,
            })

        return [
            {
                "id": c["id"] if isinstance(c, dict) else c.id,
                "stock_id": c["stock_id"] if isinstance(c, dict) else c.stock_id,
                "resolution": c["resolution"] if isinstance(c, dict) else c.resolution,
                "open_time": c["open_time"] if isinstance(c, dict) else c.open_time.isoformat(),
                "open": round(float(c["open"] if isinstance(c, dict) else c.open), 2),
                "high": round(float(c["high"] if isinstance(c, dict) else c.high), 2),
                "low": round(float(c["low"] if isinstance(c, dict) else c.low), 2),
                "close": round(float(c["close"] if isinstance(c, dict) else c.close), 2),
                "volume": int(c["volume"] if isinstance(c, dict) else c.volume),
            }
            for c in candles[-limit:]
        ]

    # 2. If stock has no candles yet, generate a clean historical baseline up to current price
    base_price = round(float(stock.last_traded_price or stock.price or 100.0), 2)
    num_bars = min(limit, 35)
    simulated_candles = []
    current_bucket = CandleService._floor_to_resolution(now, resolution)
    curr_close = base_price

    random.seed(stock_id + 42)
    # Generate past bars leading up to current price
    for i in range(num_bars):
        bar_time = current_bucket - timedelta(seconds=(num_bars - 1 - i) * step_seconds)
        pct = random.uniform(-0.003, 0.003)
        bar_open = round(curr_close, 2)
        bar_close = round(bar_open * (1 + pct), 2)
        spread = abs(bar_close - bar_open)
        bar_high = round(max(bar_open, bar_close) + random.uniform(0.1, max(0.5, spread)), 2)
        bar_low = round(min(bar_open, bar_close) - random.uniform(0.1, max(0.5, spread)), 2)
        vol = random.randint(15, 80)
        curr_close = bar_close

        simulated_candles.append({
            "id": i + 1,
            "stock_id": stock_id,
            "resolution": resolution,
            "open_time": bar_time.isoformat(),
            "open": bar_open,
            "high": bar_high,
            "low": bar_low,
            "close": bar_close,
            "volume": vol,
        })

    # Ensure last bar's close matches actual stock price
    if simulated_candles:
        simulated_candles[-1]["close"] = base_price
        simulated_candles[-1]["high"] = max(simulated_candles[-1]["high"], base_price)
        simulated_candles[-1]["low"] = min(simulated_candles[-1]["low"], base_price)

    return simulated_candles
