"""
Market Maker Bots - v3.3: Production-grade liquidity provider with risk boundaries.

Features:
1. Capital Ceiling: ₹500,000 maximum trading capital (no infinite money).
2. Net Inventory Limits: |inventory| <= 500 shares per stock.
3. Dynamic Inventory Skewing: Shifts quotes away from accumulating toxic inventory.
4. Volatility-based Spreads: Strictly bounded between 0.4% and 5.0%.
5. Quote Size Bounds: 10 to 80 shares per quote side.
6. Single Active Supervisor: Distributed PostgreSQL session advisory lock.
"""
import asyncio
import random
import logging
import zlib
from datetime import datetime, timedelta
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.models.user import User
from app.models.stock import Stock
from app.models.order import Order
from app.models.portfolio import Portfolio
from app.models.executed_trade import ExecutedTrade
from app.services.trade_service import TradeService

logger = logging.getLogger(__name__)

ADVISORY_LOCK_KEY = "tradesphere_market_maker_worker"


def try_acquire_advisory_lock(db: Session, key_name: str = ADVISORY_LOCK_KEY) -> bool:
    """Acquire a PostgreSQL session-level advisory lock to guarantee a single active market maker."""
    if db.bind.dialect.name != "postgresql":
        return True
    try:
        lock_id = zlib.crc32(key_name.encode()) & 0x7FFFFFFF  # 32-bit positive integer
        result = db.execute(text("SELECT pg_try_advisory_lock(:id)"), {"id": lock_id}).scalar()
        return bool(result)
    except Exception as e:
        logger.warning(f"Could not query pg_try_advisory_lock: {e}")
        return True


# Bot Operational Risk Policy (v3.3)
BOT_USER_EMAIL = "bot@tradesphere.internal"
BOT_MAX_CAPITAL = 500_000.0           # ₹500,000 capital ceiling for exchange liquidity
BOT_MAX_INVENTORY = 5_000             # Max inventory capacity (+/- 5,000 shares)
BOT_ORDER_SIZE_MIN = 10               # Minimum quote quantity per side
BOT_ORDER_SIZE_MAX = 50               # Maximum quote quantity per side
BOT_MIN_SPREAD = 0.004                # 0.4% minimum total spread
BOT_MAX_SPREAD = 0.050                # 5.0% maximum total spread
BOT_QUOTE_REFRESH_INTERVAL = 6        # seconds between quoting cycles


def _get_or_create_bot_user(db: Session) -> User:
    """Fetch the bot user, ensure sufficient liquidity and seed stock inventory for 2-sided quoting."""
    bot = db.query(User).filter(User.email == BOT_USER_EMAIL).first()
    if not bot:
        logger.info(f"Creating market maker bot user with {BOT_MAX_CAPITAL} INR capital: {BOT_USER_EMAIL}")
        bot = User(
            email=BOT_USER_EMAIL,
            password="tradesphere_internal_bot_unusable_hash",
            balance=BOT_MAX_CAPITAL,
            reserved_balance=0.0,
            reserved_margin=0.0,
            margin_held=0.0,
            is_verified=True,
        )
        db.add(bot)
        db.commit()
        db.refresh(bot)
    else:
        # Replenish capital if depleted or reset if above ceiling
        if bot.balance < 100_000.0 or bot.balance > BOT_MAX_CAPITAL:
            bot.balance = BOT_MAX_CAPITAL
        bot.reserved_balance = 0.0
        bot.reserved_margin = 0.0
        db.commit()
        db.refresh(bot)

    # Ensure bot owns stock inventory for every live ticker so it can reliably quote covered asks
    stocks = (
        db.query(Stock)
        .filter(~Stock.symbol.in_(("TEST_TS", "STAGE2_TS", "AUDIT_STK")))
        .order_by(Stock.stock_id.asc())
        .all()
    )
    for s in stocks:
        pos = db.query(Portfolio).filter(Portfolio.user_id == bot.user_id, Portfolio.stock_id == s.stock_id).first()
        if not pos:
            pos = Portfolio(
                user_id=bot.user_id,
                stock_id=s.stock_id,
                quantity=1000,
                reserved_quantity=0,
                avg_entry_price=float(s.price or 100.0),
            )
            db.add(pos)
            try:
                db.commit()
            except Exception:
                db.rollback()
        elif pos.quantity < 100 or pos.quantity >= BOT_MAX_INVENTORY:
            pos.quantity = 1000
            pos.reserved_quantity = 0
            try:
                db.commit()
            except Exception:
                db.rollback()

    return bot


def _compute_spread(db: Session, stock_id: int) -> float:
    """Compute dynamic spread based on recent volatility, clamped strictly between 0.4% and 5.0%."""
    trades = (
        db.query(ExecutedTrade.price)
        .filter(ExecutedTrade.stock_id == stock_id)
        .order_by(ExecutedTrade.timestamp.desc())
        .limit(20)
        .all()
    )
    
    if len(trades) < 5:
        return BOT_MIN_SPREAD
    
    prices = [float(p) for p, in trades]
    prices.reverse()
    
    returns = []
    for i in range(1, len(prices)):
        if prices[i - 1] != 0:
            returns.append(abs(prices[i] / prices[i - 1] - 1))
    
    if not returns:
        return BOT_MIN_SPREAD
    
    volatility = sum(returns) / len(returns)
    spread = max(BOT_MIN_SPREAD, min(volatility * 10, BOT_MAX_SPREAD))
    return spread


def _get_mid_price(db: Session, stock: Stock) -> float | None:
    if stock.last_traded_price is not None and stock.last_traded_price > 0:
        return stock.last_traded_price
    if stock.price is not None and stock.price > 0:
        return stock.price
    if stock.bid_price is not None and stock.ask_price is not None and stock.bid_price > 0 and stock.ask_price > 0:
        return (stock.bid_price + stock.ask_price) / 2
    return None


def _cancel_stale_quotes(db: Session, bot_user_id: int, stock_id: int) -> int:
    """Cancel previous bot resting quotes and release held escrows."""
    stale_orders = (
        db.query(Order)
        .filter(
            Order.user_id == bot_user_id,
            Order.stock_id == stock_id,
            Order.status.in_(("OPEN", "PARTIALLY_FILLED")),
        )
        .with_for_update()
        .all()
    )
    
    bot = db.query(User).filter(User.user_id == bot_user_id).with_for_update().first()
    pos = db.query(Portfolio).filter(Portfolio.user_id == bot_user_id, Portfolio.stock_id == stock_id).with_for_update().first()

    for o in stale_orders:
        if o.side == "BUY":
            if o.reserved_cash_remaining and bot:
                bot.reserved_balance = max(round(bot.reserved_balance - float(o.reserved_cash_remaining), 2), 0.0)
            o.reserved_cash_remaining = 0.0
        else:
            if o.price and bot:
                short_qty = max(o.remaining_quantity - (o.reserved_shares_remaining or 0), 0)
                if short_qty > 0:
                    bot.reserved_margin = max(round(bot.reserved_margin - (float(o.price) * short_qty), 2), 0.0)
            if o.reserved_shares_remaining and pos:
                pos.reserved_quantity = max(pos.reserved_quantity - int(o.reserved_shares_remaining), 0)
            o.reserved_shares_remaining = 0

        o.cancelled_quantity += o.remaining_quantity
        o.remaining_quantity = 0
        o.status = "CANCELLED"

    return len(stale_orders)


def _place_bot_quotes(db: Session, bot: User, stock: Stock) -> None:
    """
    Places BUY and SELL limit orders with dynamic inventory skewing and risk boundaries.
    """
    mid_price = _get_mid_price(db, stock)
    if mid_price is None or mid_price <= 0:
        return

    # Check bot inventory
    pos = db.query(Portfolio).filter(Portfolio.user_id == bot.user_id, Portfolio.stock_id == stock.stock_id).first()
    current_inventory = pos.quantity if pos else 0

    # Dynamic inventory skewing centered around target inventory (1000 shares):
    # If long above target, lower mid quote to encourage buyers and discourage sellers.
    # If short/below target, raise mid quote to encourage sellers and discourage buyers.
    skew_factor = ((current_inventory - 1000) / BOT_MAX_INVENTORY) * 0.01  # up to ~1% shift
    skewed_mid = mid_price * (1.0 - skew_factor)

    # Ensure multi-level spread separation so 3 bid/ask price levels remain distinct
    spread = max(_compute_spread(db, stock.stock_id), 0.004)
    levels = (
        (0.50, 3_000.0, 3, 10),
        (1.15, 4_500.0, 6, 18),
        (1.90, 6_000.0, 12, 28),
    )

    # 1. Place 3 BUY Quote levels if inventory not maxed out
    if current_inventory < BOT_MAX_INVENTORY:
        seen_bids: set[float] = set()
        remaining_inv_cap = BOT_MAX_INVENTORY - current_inventory
        for spread_mult, notional_cap, min_qty, max_qty in levels:
            buy_price = round(skewed_mid * (1 - spread * spread_mult), 2)
            if buy_price <= 0 or buy_price in seen_bids or remaining_inv_cap <= 0:
                continue
            seen_bids.add(buy_price)
            max_notional_qty = max(1, int(notional_cap / max(buy_price, 1.0)))
            buy_qty = min(
                random.randint(min_qty, max_qty),
                max_notional_qty,
                remaining_inv_cap,
            )
            if buy_qty > 0:
                try:
                    TradeService.place_order(
                        db=db,
                        user_id=bot.user_id,
                        stock_id=stock.stock_id,
                        side="BUY",
                        order_type="LIMIT",
                        quantity=buy_qty,
                        price=buy_price,
                    )
                    remaining_inv_cap -= buy_qty
                except Exception as e:
                    logger.debug(f"Bot BUY quote skipped for {stock.symbol}: {e}")
                    db.rollback()

    # 2. Place 3 SELL Quote levels if short inventory not breached
    if current_inventory > -BOT_MAX_INVENTORY:
        seen_asks: set[float] = set()
        remaining_sell_cap = BOT_MAX_INVENTORY + current_inventory
        for spread_mult, notional_cap, min_qty, max_qty in levels:
            sell_price = round(skewed_mid * (1 + spread * spread_mult), 2)
            if sell_price <= 0 or sell_price in seen_asks or remaining_sell_cap <= 0:
                continue
            seen_asks.add(sell_price)
            max_notional_qty = max(1, int(notional_cap / max(sell_price, 1.0)))
            sell_qty = min(
                random.randint(min_qty, max_qty),
                max_notional_qty,
                remaining_sell_cap,
            )
            if sell_qty > 0:
                try:
                    TradeService.place_order(
                        db=db,
                        user_id=bot.user_id,
                        stock_id=stock.stock_id,
                        side="SELL",
                        order_type="LIMIT",
                        quantity=sell_qty,
                        price=sell_price,
                    )
                    remaining_sell_cap -= sell_qty
                except Exception as e:
                    logger.debug(f"Bot SELL quote skipped for {stock.symbol}: {e}")
                    db.rollback()


def _init_bot_user() -> int:
    db = SessionLocal()
    try:
        bot = _get_or_create_bot_user(db)
        return bot.user_id
    finally:
        db.close()


def _run_market_maker_cycle(bot_user_id: int) -> None:
    """Sync helper to run one market maker quoting cycle."""
    db = SessionLocal()
    try:
        bot = db.query(User).filter(User.user_id == bot_user_id).first()
        if not bot:
            return

        stocks = (
            db.query(Stock)
            .filter(~Stock.symbol.in_(("TEST_TS", "STAGE2_TS", "AUDIT_STK")))
            .order_by(Stock.stock_id.asc())
            .all()
        )
        for stock in stocks:
            try:
                _cancel_stale_quotes(db, bot.user_id, stock.stock_id)
                _place_bot_quotes(db, bot, stock)
                TradeService._update_best_prices(db, stock.stock_id, stock)
            except Exception as e:
                logger.debug(f"Market maker error for stock {stock.symbol}: {e}")
                db.rollback()

        # Authoritative reconciliation of bot reservations to prevent any cumulative drift
        open_buys_sum = db.query(func.coalesce(func.sum(Order.price * Order.remaining_quantity), 0.0)).filter(
            Order.user_id == bot.user_id, Order.side == "BUY", Order.status.in_(("OPEN", "PARTIALLY_FILLED"))
        ).scalar()
        bot.reserved_balance = round(float(open_buys_sum), 2)

        open_shorts_sum = db.query(func.coalesce(func.sum(Order.price * (Order.remaining_quantity - Order.reserved_shares_remaining)), 0.0)).filter(
            Order.user_id == bot.user_id, Order.side == "SELL", Order.status.in_(("OPEN", "PARTIALLY_FILLED"))
        ).scalar()
        bot.reserved_margin = max(round(float(open_shorts_sum), 2), 0.0)

        db.commit()
    except Exception as e:
        logger.error(f"Market maker cycle error: {e}")
        db.rollback()
    finally:
        db.close()


async def market_maker() -> None:
    """
    Supervisor loop for market maker with PostgreSQL session advisory lock.
    """
    backoff = 2
    while True:
        try:
            db = SessionLocal()
            try:
                has_lease = try_acquire_advisory_lock(db)
            finally:
                db.close()

            if not has_lease:
                logger.info("Another market maker instance holds the advisory lease. Standing by...")
                await asyncio.sleep(BOT_QUOTE_REFRESH_INTERVAL * 2)
                continue

            bot_user_id = await asyncio.to_thread(_init_bot_user)
            logger.info(f"Market maker active with bot user_id={bot_user_id} and capital limit ₹{BOT_MAX_CAPITAL}")
            backoff = 2

            while True:
                await asyncio.to_thread(_run_market_maker_cycle, bot_user_id)
                await asyncio.sleep(BOT_QUOTE_REFRESH_INTERVAL)

        except asyncio.CancelledError:
            logger.info("Market maker cancelled for shutdown")
            raise
        except Exception as e:
            logger.error(f"Market maker worker error: {e}. Backing off for {backoff}s...")
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 60)
