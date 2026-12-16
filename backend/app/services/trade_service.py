import asyncio
import json
import hashlib
import uuid
import logging
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional, List, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException, status

from app.models.user import User
from app.models.stock import Stock
from app.models.transaction import Transaction
from app.models.portfolio import Portfolio
from app.models.order import Order
from app.models.executed_trade import ExecutedTrade
from app.models.trade_history import TradeHistory
from app.models.outbox import OutboxEvent
from app.models.cash_ledger import CashLedgerEntry
from app.models.position_cycle import PositionCycle, PositionRealization
from app.schemas.trade import TradeRequest
from app.services.matching_engine import MatchingEngine, Fill
from app.routers.websocket import emit_price_update, emit_trade_tick, emit_book_snapshot, emit_order_update

logger = logging.getLogger(__name__)


def compute_request_hash(user_id: int, stock_id: int, side: str, order_type: str, quantity: int, price: Optional[float]) -> str:
    payload = {
        "user_id": int(user_id),
        "stock_id": int(stock_id),
        "side": str(side).upper(),
        "order_type": str(order_type).upper(),
        "quantity": int(quantity),
        "price": round(float(price), 2) if price is not None else None,
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class TradeService:
    """
    V3.3 Production-grade financial matching engine & trade settlement service.
    Implements 5-level lock hierarchy, IOC market order slippage collars,
    user-scoped idempotency recovery, atomic margin synchronization, and ledger outbox entries.
    """

    @staticmethod
    def _get_or_create_position(db: Session, user_id: int, stock_id: int) -> Portfolio:
        """
        Level 4: Atomic UPSERT ensures row existence without race conditions,
        followed by pessimistic row locking.
        """
        stmt = insert(Portfolio).values(
            user_id=user_id,
            stock_id=stock_id,
            quantity=0,
            avg_entry_price=0.0,
            reserved_quantity=0,
            margin_held=0.0
        ).on_conflict_do_nothing()
        db.execute(stmt)
        return (
            db.query(Portfolio)
            .filter(Portfolio.user_id == user_id, Portfolio.stock_id == stock_id)
            .with_for_update()
            .one()
        )

    @staticmethod
    def _lock_users(db: Session, user_ids: list[int]) -> list[User]:
        """
        Level 3: Lock user balance rows strictly in ascending user_id order to avoid deadlocks.
        """
        ids = sorted(set(int(x) for x in user_ids))
        return (
            db.query(User)
            .filter(User.user_id.in_(ids))
            .order_by(User.user_id.asc())
            .with_for_update()
            .all()
        )

    @staticmethod
    def _apply_fill(
        db: Session,
        stock: Stock,
        incoming_order: Order,
        fill: Fill,
    ) -> ExecutedTrade:
        if incoming_order.side == "BUY":
            buyer_id = incoming_order.user_id
            seller_id = fill.resting_user_id
            buy_order_id = incoming_order.id
            sell_order_id = fill.resting_order_id
        else:
            buyer_id = fill.resting_user_id
            seller_id = incoming_order.user_id
            buy_order_id = fill.resting_order_id
            sell_order_id = incoming_order.id

        # Lock users in ascending order
        users = TradeService._lock_users(db, [buyer_id, seller_id])
        user_map = {u.user_id: u for u in users}
        buyer = user_map[buyer_id]
        seller = user_map[seller_id]

        fill_qty = int(fill.quantity)
        fill_price = round(float(fill.price), 2)
        total_trade_amount = round(fill_price * fill_qty, 2)

        # Buyer financial settlement
        if incoming_order.side == "BUY":
            if incoming_order.order_type == "LIMIT":
                # Price improvement: release reserved cash escrow
                limit_price = round(float(incoming_order.price), 2)
                reserved_for_fill = round(limit_price * fill_qty, 2)
                buyer.reserved_balance = max(round(buyer.reserved_balance - reserved_for_fill, 2), 0.0)
                buyer.balance = round(buyer.balance - total_trade_amount, 2)
            else:
                # Market buy taker: worst_case_escrow was pre-validated prior to match
                if buyer.balance < total_trade_amount:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Insufficient balance to settle fill.",
                    )
                buyer.balance = round(buyer.balance - total_trade_amount, 2)
        else:
            # Resting buy order fill (taker is SELL):
            # The resting buyer ALREADY reserved the limit cash when placing the order!
            resting_buy = db.query(Order).filter(Order.id == buy_order_id).first()
            limit_price = round(float(resting_buy.price), 2) if (resting_buy and resting_buy.price) else fill_price
            reserved_for_fill = round(limit_price * fill_qty, 2)
            buyer.reserved_balance = max(round(buyer.reserved_balance - reserved_for_fill, 2), 0.0)
            buyer.balance = round(buyer.balance - total_trade_amount, 2)

        # Record ledger debit for buyer
        db.add(CashLedgerEntry(
            user_id=buyer_id,
            transaction_type="TRADE_SETTLEMENT_BUY",
            amount=-total_trade_amount,
            balance_after=buyer.balance,
            reference_id=str(incoming_order.id)
        ))

        # Seller financial settlement
        seller.balance = round(seller.balance + total_trade_amount, 2)
        db.add(CashLedgerEntry(
            user_id=seller_id,
            transaction_type="TRADE_SETTLEMENT_SELL",
            amount=total_trade_amount,
            balance_after=seller.balance,
            reference_id=str(incoming_order.id)
        ))

        # Atomic portfolio updates (Level 4)
        buyer_pos = TradeService._get_or_create_position(db, buyer_id, stock.stock_id)
        seller_pos = TradeService._get_or_create_position(db, seller_id, stock.stock_id)

        TradeService._adjust_position_for_trade(
            db=db,
            user=buyer,
            pos=buyer_pos,
            side="BUY",
            qty=fill_qty,
            price=fill_price,
            order_id=buy_order_id
        )

        TradeService._adjust_position_for_trade(
            db=db,
            user=seller,
            pos=seller_pos,
            side="SELL",
            qty=fill_qty,
            price=fill_price,
            order_id=sell_order_id
        )

        # Monotonic execution sequence increment per stock
        stock.execution_sequence = (stock.execution_sequence or 0) + 1
        now = datetime.utcnow()

        executed_trade = ExecutedTrade(
            stock_id=stock.stock_id,
            execution_sequence=stock.execution_sequence,
            buy_order_id=buy_order_id,
            sell_order_id=sell_order_id,
            buyer_id=buyer_id,
            seller_id=seller_id,
            price=fill_price,
            quantity=fill_qty,
            aggressor_side=incoming_order.side,
            timestamp=now
        )
        db.add(executed_trade)
        db.flush()  # populate executed_trade.id

        # Update stock price
        stock.last_traded_price = fill_price
        stock.price = fill_price

        # Record legacy transactions & trade history for UI
        db.add(Transaction(
            user_id=buyer_id,
            stock_id=stock.stock_id,
            type="BUY",
            quantity=fill_qty,
            price_at_transaction=fill_price,
            timestamp=now
        ))
        db.add(Transaction(
            user_id=seller_id,
            stock_id=stock.stock_id,
            type="SELL",
            quantity=fill_qty,
            price_at_transaction=fill_price,
            timestamp=now
        ))
        db.add(TradeHistory(
            stock_id=stock.stock_id,
            price=fill_price,
            quantity=fill_qty,
            timestamp=now
        ))

        # Transactional outbox event
        db.add(OutboxEvent(
            event_type="TRADE_EXECUTED",
            aggregate_type="STOCK",
            aggregate_id=str(stock.stock_id),
            payload={
                "trade_id": executed_trade.id,
                "stock_id": stock.stock_id,
                "execution_sequence": stock.execution_sequence,
                "price": fill_price,
                "quantity": fill_qty,
                "buyer_id": buyer_id,
                "seller_id": seller_id,
                "aggressor_side": incoming_order.side,
                "timestamp": now.isoformat()
            }
        ))

        return executed_trade

    @staticmethod
    def _adjust_position_for_trade(
        db: Session,
        user: User,
        pos: Portfolio,
        side: str,
        qty: int,
        price: float,
        order_id: int
    ) -> None:
        """
        Signed position accounting with strict margin synchronization:
        users.margin_held = SUM(portfolio.margin_held)
        """
        if qty <= 0:
            return

        if side == "BUY":
            if pos.quantity < 0:
                # Covering short position
                cover = min(qty, abs(pos.quantity))
                if abs(pos.quantity) > 0 and pos.margin_held > 0:
                    release = round((pos.margin_held / abs(pos.quantity)) * cover, 2)
                    pos.margin_held = max(round(pos.margin_held - release, 2), 0.0)
                    user.margin_held = max(round(user.margin_held - release, 2), 0.0)

                pos.quantity += cover
                qty -= cover
                if pos.quantity == 0:
                    pos.avg_entry_price = 0.0
                    pos.margin_held = 0.0

            if qty > 0:
                # Opening or increasing long position
                total_shares = pos.quantity + qty
                if total_shares > 0:
                    pos.avg_entry_price = round(((pos.avg_entry_price * pos.quantity) + (price * qty)) / total_shares, 2)
                pos.quantity += qty

        else:  # side == "SELL"
            if pos.quantity > 0:
                # Closing long position
                sell_long = min(qty, pos.quantity)
                pos.quantity -= sell_long
                pos.reserved_quantity = max(pos.reserved_quantity - sell_long, 0)
                qty -= sell_long
                if pos.quantity == 0:
                    pos.avg_entry_price = 0.0

            if qty > 0:
                # Opening or increasing short liability
                margin_required = round(price * qty, 2)
                current_short = abs(pos.quantity) if pos.quantity < 0 else 0
                total_short = current_short + qty
                if total_short > 0:
                    pos.avg_entry_price = round(((pos.avg_entry_price * current_short) + (price * qty)) / total_short, 2)
                pos.quantity -= qty

                pos.margin_held = round(pos.margin_held + margin_required, 2)
                user.margin_held = round(user.margin_held + margin_required, 2)

    @staticmethod
    def place_order(
        db: Session,
        user_id: int,
        stock_id: int,
        side: str,
        order_type: str,
        quantity: int,
        price: Optional[float],
        idempotency_key: Optional[uuid.UUID] = None
    ) -> Tuple[Order, List[Fill], User]:
        """
        Executes order placement under the 5-level strict lock protocol.
        Guarantees user-scoped idempotency rollback recovery.
        """
        if quantity <= 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Quantity must be positive.")
        if order_type == "LIMIT" and (price is None or price <= 0):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="LIMIT orders require a positive price.")

        if idempotency_key is None:
            idempotency_key = uuid.uuid4()

        req_hash = compute_request_hash(user_id, stock_id, side, order_type, quantity, price)

        # ------------------------------------------------------------------
        # LEVEL 1: Stock Coordination Lock & Sequence Generation
        # ------------------------------------------------------------------
        try:
            stock = db.query(Stock).filter(Stock.stock_id == stock_id).with_for_update().populate_existing().first()
            if not stock:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stock not found.")

            max_existing_seq = db.query(func.coalesce(func.max(Order.accepted_sequence), 0)).filter(
                Order.stock_id == stock_id
            ).scalar()
            stock.order_sequence = max((stock.order_sequence or 0), int(max_existing_seq)) + 1
            order_seq = stock.order_sequence

            # ------------------------------------------------------------------
            # LEVEL 2: Candidate Evaluation & Slippage Collar Pre-Flight Checks
            # ------------------------------------------------------------------
            user = db.query(User).filter(User.user_id == user_id).with_for_update().first()
            if not user:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

            pos = db.query(Portfolio).filter(Portfolio.user_id == user_id, Portfolio.stock_id == stock_id).first()
            owned_shares = max(pos.quantity - pos.reserved_quantity, 0) if pos else 0

            slippage_collar_price: Optional[float] = None
            worst_case_escrow = 0.0

            if order_type == "MARKET":
                if side == "BUY":
                    if stock.ask_price is None or stock.ask_price <= 0:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="No resting asks available for market buy. Place a Limit Buy order to specify your price, or wait for market liquidity."
                        )
                    slippage_collar_price = round(float(stock.ask_price) * 1.05, 2)
                    worst_case_escrow = round(quantity * slippage_collar_price, 2)
                    if user.available_cash < worst_case_escrow:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"Insufficient available cash. Need {worst_case_escrow:.2f} for 5% collar reservation."
                        )
                else:  # side == "SELL"
                    if stock.bid_price is None or stock.bid_price <= 0:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="No resting bids available for market sell. Place a Limit Sell order to specify your price, or wait for market liquidity."
                        )
                    slippage_collar_price = round(float(stock.bid_price) * 0.95, 2)
                    short_qty = max(quantity - owned_shares, 0)
                    if short_qty > 0:
                        worst_case_short_margin = round(short_qty * float(stock.bid_price), 2)
                        if user.available_cash < worst_case_short_margin:
                            raise HTTPException(
                                status_code=status.HTTP_400_BAD_REQUEST,
                                detail=f"Insufficient available cash. Need {worst_case_short_margin:.2f} for short margin reservation."
                            )

            elif order_type == "LIMIT":
                if side == "BUY":
                    limit_escrow = round(float(price) * quantity, 2)
                    if user.available_cash < limit_escrow:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail=f"Insufficient available cash. Need {limit_escrow:.2f} to place limit buy."
                        )
                    user.reserved_balance = round(user.reserved_balance + limit_escrow, 2)
                else:  # side == "SELL"
                    if quantity <= owned_shares:
                        # Fully covered long sell: lock share escrow
                        if pos:
                            pos.reserved_quantity += quantity
                    else:
                        # Short component present
                        short_qty = quantity - owned_shares
                        if owned_shares > 0 and pos:
                            pos.reserved_quantity += owned_shares
                        short_margin_escrow = round(float(price) * short_qty, 2)
                        if user.available_cash < short_margin_escrow:
                            raise HTTPException(
                                status_code=status.HTTP_400_BAD_REQUEST,
                                detail=f"Insufficient margin. Need {short_margin_escrow:.2f} to short {short_qty} shares."
                            )
                        user.reserved_margin = round(user.reserved_margin + short_margin_escrow, 2)

            # Insert incoming Order
            incoming = Order(
                user_id=user_id,
                stock_id=stock_id,
                side=side,
                order_type=order_type,
                quantity=quantity,
                remaining_qty=quantity,
                original_quantity=quantity,
                filled_quantity=0,
                remaining_quantity=quantity,
                cancelled_quantity=0,
                rejected_quantity=0,
                reserved_cash_remaining=round(float(price) * quantity, 2) if (order_type == "LIMIT" and side == "BUY") else 0.0,
                reserved_shares_remaining=min(quantity, owned_shares) if side == "SELL" else 0,
                price=float(price) if price is not None else None,
                status="OPEN",
                accepted_sequence=order_seq,
                idempotency_key=idempotency_key,
                request_hash=req_hash,
            )
            db.add(incoming)
            db.flush()

            # Execute matching
            fills = MatchingEngine.match(db, incoming, slippage_collar_price=slippage_collar_price)

            # Apply matched fills
            for f in fills:
                TradeService._apply_fill(db, stock, incoming, f)

            # Update book top levels
            TradeService._update_best_prices(db, stock_id=stock.stock_id, stock=stock)
            db.flush()

            # Outbox order accepted event
            db.add(OutboxEvent(
                event_type="ORDER_ACCEPTED",
                aggregate_type="ORDER",
                aggregate_id=str(incoming.id),
                payload={
                    "order_id": incoming.id,
                    "user_id": incoming.user_id,
                    "stock_id": incoming.stock_id,
                    "side": incoming.side,
                    "status": incoming.status,
                    "original_quantity": incoming.original_quantity,
                    "filled_quantity": incoming.filled_quantity,
                    "remaining_quantity": incoming.remaining_quantity,
                    "cancelled_quantity": incoming.cancelled_quantity,
                    "price": incoming.price,
                    "accepted_sequence": incoming.accepted_sequence,
                }
            ))

            db.commit()

            # Non-blocking WebSocket broadcast
            order_payload = {
                "order_id": int(incoming.id),
                "stock_id": int(incoming.stock_id),
                "status": incoming.status,
                "filled_qty": int(incoming.filled_quantity),
                "remaining_qty": int(incoming.remaining_quantity),
                "order_type": incoming.order_type,
                "side": incoming.side,
                "price": float(incoming.price) if incoming.price is not None else None,
            }
            TradeService._schedule_event_broadcast(stock.stock_id, fills, order_payload)

            db.refresh(user)
            db.refresh(incoming)
            return incoming, fills, user

        except IntegrityError as e:
            # Handle concurrent duplicate requests with same (user_id, idempotency_key)
            db.rollback()  # Clear aborted transaction state

            existing = db.query(Order).filter(
                Order.user_id == user_id,
                Order.idempotency_key == idempotency_key
            ).first()

            if not existing:
                raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Concurrency collision. Please retry.")

            if existing.request_hash != req_hash:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD"
                )

            # Clean replay of the original idempotent order
            current_user = db.query(User).filter(User.user_id == user_id).first()
            return existing, [], current_user

    @staticmethod
    def _schedule_event_broadcast(stock_id: int, fills: list[Fill], incoming_order: dict) -> None:
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return

        if fills:
            for fill in fills:
                loop.create_task(
                    emit_trade_tick(
                        stock_id=stock_id,
                        price=float(fill.price),
                        quantity=int(fill.quantity),
                        aggressor_side=fill.aggressor_side,
                    )
                )

        loop.create_task(emit_price_update(stock_id=stock_id))
        loop.create_task(emit_book_snapshot(stock_id=stock_id))
        loop.create_task(emit_order_update(incoming_order))

    @staticmethod
    def _update_best_prices(db: Session, stock_id: int, stock: Stock) -> None:
        best_bid = (
            db.query(Order.price)
            .filter(
                Order.stock_id == stock_id,
                Order.side == "BUY",
                Order.status.in_(("OPEN", "PARTIALLY_FILLED")),
                Order.remaining_quantity > 0,
            )
            .order_by(Order.price.desc(), Order.accepted_sequence.asc())
            .limit(1)
            .scalar()
        )
        best_ask = (
            db.query(Order.price)
            .filter(
                Order.stock_id == stock_id,
                Order.side == "SELL",
                Order.status.in_(("OPEN", "PARTIALLY_FILLED")),
                Order.remaining_quantity > 0,
            )
            .order_by(Order.price.asc(), Order.accepted_sequence.asc())
            .limit(1)
            .scalar()
        )
        stock.bid_price = float(best_bid) if best_bid is not None else None
        stock.ask_price = float(best_ask) if best_ask is not None else None

    @staticmethod
    def execute_trade(db: Session, user_id: int, trade_data: TradeRequest, trade_type: str):
        if trade_data.quantity <= 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Quantity must be positive")

        side = "BUY" if trade_type == "BUY" else "SELL"
        incoming, fills, user = TradeService.place_order(
            db=db,
            user_id=user_id,
            stock_id=trade_data.stock_id,
            side=side,
            order_type="MARKET",
            quantity=int(trade_data.quantity),
            price=None,
        )

        return {
            "success": True,
            "new_balance": float(user.balance),
            "available_cash": float(user.available_cash),
        }
