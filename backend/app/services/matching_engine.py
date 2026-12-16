from __future__ import annotations

from dataclasses import dataclass
from typing import Optional, Literal
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.models.order import Order


Side = Literal["BUY", "SELL"]


@dataclass(frozen=True)
class Fill:
    price: float
    quantity: int
    aggressor_side: Side
    resting_order_id: int
    resting_user_id: int


class MatchingEngine:
    """
    Pure price-time priority matching engine with slippage collars and sequence ordering.
    Must be called inside an existing DB transaction holding the stock coordination lock.
    """

    @staticmethod
    def match(
        db: Session, 
        incoming: Order, 
        slippage_collar_price: Optional[float] = None
    ) -> list[Fill]:
        if incoming.remaining_quantity <= 0:
            return []

        if incoming.side not in ("BUY", "SELL"):
            raise ValueError("Invalid side")
        if incoming.order_type not in ("MARKET", "LIMIT"):
            raise ValueError("Invalid order_type")
        if incoming.order_type == "LIMIT" and (incoming.price is None or incoming.price <= 0):
            raise ValueError("LIMIT orders require price")

        opposite_side: Side = "SELL" if incoming.side == "BUY" else "BUY"

        # Query candidate resting orders using price-time priority
        q = (
            db.query(Order)
            .filter(
                Order.stock_id == incoming.stock_id,
                Order.side == opposite_side,
                Order.status.in_(("OPEN", "PARTIALLY_FILLED")),
                Order.user_id != incoming.user_id,  # self-trade prevention
            )
        )

        # Price-time priority using monotonic accepted_sequence
        if incoming.side == "BUY":
            # Buy matches against lowest ask first, then earliest sequence
            q = q.order_by(Order.price.asc(), Order.accepted_sequence.asc())
        else:
            # Sell matches against highest bid first, then earliest sequence
            q = q.order_by(Order.price.desc(), Order.accepted_sequence.asc())

        # Lock only candidate resting rows
        resting_orders: list[Order] = q.with_for_update().all()

        fills: list[Fill] = []
        remaining = int(incoming.remaining_quantity)

        for resting in resting_orders:
            if remaining <= 0:
                break
            if resting.remaining_quantity <= 0:
                continue
            if resting.price is None:
                continue

            resting_price = float(resting.price)

            # 1. Limit Price Checks
            if incoming.order_type == "LIMIT":
                if incoming.side == "BUY" and resting_price > float(incoming.price):
                    break  # Asks sorted asc; no cheaper asks exist
                if incoming.side == "SELL" and resting_price < float(incoming.price):
                    break  # Bids sorted desc; no higher bids exist

            # 2. Market Order Slippage Collar Checks
            if incoming.order_type == "MARKET" and slippage_collar_price is not None:
                if incoming.side == "BUY" and resting_price > slippage_collar_price:
                    # Breached 5% max acceptable price collar
                    break
                if incoming.side == "SELL" and resting_price < slippage_collar_price:
                    # Breached 5% min acceptable price collar
                    break

            fill_qty = min(remaining, int(resting.remaining_quantity))
            fill_price = resting_price  # Resting order sets execution price

            fills.append(
                Fill(
                    price=fill_price,
                    quantity=fill_qty,
                    aggressor_side=incoming.side,
                    resting_order_id=int(resting.id),
                    resting_user_id=int(resting.user_id),
                )
            )

            # Update resting order state
            resting.filled_quantity += fill_qty
            resting.remaining_quantity -= fill_qty
            resting.remaining_qty = resting.remaining_quantity
            if resting.side == "BUY":
                resting.reserved_cash_remaining = max(float(resting.reserved_cash_remaining or 0.0) - (fill_qty * fill_price), 0.0)
            else:
                resting.reserved_shares_remaining = max(int(resting.reserved_shares_remaining or 0) - fill_qty, 0)

            resting.status = "FILLED" if resting.remaining_quantity == 0 else "PARTIALLY_FILLED"
            remaining -= fill_qty

        # Update incoming order state
        incoming.filled_quantity += (int(incoming.remaining_quantity) - remaining)
        incoming.remaining_quantity = remaining
        incoming.remaining_qty = remaining

        if incoming.remaining_quantity == 0:
            incoming.status = "FILLED"
        else:
            if incoming.order_type == "MARKET":
                # Market order remainder is immediately cancelled (IOC)
                incoming.cancelled_quantity = incoming.remaining_quantity
                incoming.remaining_quantity = 0
                incoming.remaining_qty = 0
                incoming.status = "FILLED" if incoming.filled_quantity > 0 else "CANCELLED"
            else:
                incoming.status = "PARTIALLY_FILLED" if incoming.filled_quantity > 0 else "OPEN"

        return fills
