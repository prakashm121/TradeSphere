from fastapi import APIRouter, Depends, HTTPException, status, Header
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
import uuid

from app.core.database import get_db
from app.routers.auth import get_current_user
from app.models.user import User
from app.models.order import Order
from app.models.portfolio import Portfolio
from app.models.cash_ledger import CashLedgerEntry
from app.models.outbox import OutboxEvent
from app.schemas.order import OrderRequest, OrderResponse, PlaceOrderResult
from app.services.trade_service import TradeService


router = APIRouter(prefix="/orders", tags=["orders"])


@router.post("", response_model=PlaceOrderResult, status_code=status.HTTP_201_CREATED)
def place_order(
    req: OrderRequest,
    idempotency_key_header: Optional[str] = Header(None, alias="Idempotency-Key"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Place a new BUY or SELL order (MARKET or LIMIT type) with user-scoped idempotency."""
    if req.order_type == "LIMIT" and req.price is None:
        raise HTTPException(status_code=400, detail="LIMIT orders require price")

    # Extract or generate idempotency key
    key = None
    if idempotency_key_header:
        try:
            key = uuid.UUID(idempotency_key_header)
        except ValueError:
            pass
    if key is None and req.idempotency_key:
        key = req.idempotency_key
    if key is None:
        key = uuid.uuid4()

    incoming, fills, user = TradeService.place_order(
        db=db,
        user_id=current_user.user_id,
        stock_id=req.stock_id,
        side=req.side,
        order_type=req.order_type,
        quantity=req.quantity,
        price=req.price,
        idempotency_key=key,
    )

    avg_fill = None
    if fills:
        notional = sum(f.price * f.quantity for f in fills)
        qty = sum(f.quantity for f in fills)
        avg_fill = round(notional / qty, 2) if qty else None

    return {
        "order": OrderResponse.model_validate(incoming),
        "fills": len(fills),
        "filled_qty": incoming.filled_quantity,
        "avg_fill_price": avg_fill,
        "new_balance": float(user.balance),
        "available_cash": float(user.available_cash),
    }


@router.get("", response_model=List[OrderResponse])
def get_user_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get all orders for the current user."""
    orders = (
        db.query(Order)
        .filter(Order.user_id == current_user.user_id)
        .order_by(Order.created_at.desc())
        .limit(100)
        .all()
    )
    return [OrderResponse.model_validate(o) for o in orders]


@router.get("/{order_id}", response_model=OrderResponse)
def get_order(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get details of a specific order."""
    order = (
        db.query(Order)
        .filter(Order.id == order_id, Order.user_id == current_user.user_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    return OrderResponse.model_validate(order)


@router.delete("/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancel_order(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cancel a resting limit order and release all held escrows."""
    order = (
        db.query(Order)
        .filter(Order.id == order_id, Order.user_id == current_user.user_id)
        .with_for_update()
        .first()
    )
    
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    
    if order.status in ("FILLED", "CANCELLED", "REJECTED"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel order with status {order.status}",
        )

    user = db.query(User).filter(User.user_id == current_user.user_id).with_for_update().first()

    # Cancel remaining quantity
    unfilled = order.remaining_quantity
    order.cancelled_quantity += unfilled
    order.remaining_quantity = 0
    order.status = "CANCELLED"
    order.updated_at = datetime.utcnow()

    # Release escrow
    if order.side == "BUY":
        escrow_to_release = float(order.reserved_cash_remaining or 0.0)
        if escrow_to_release > 0:
            user.reserved_balance = max(round(user.reserved_balance - escrow_to_release, 2), 0.0)
            order.reserved_cash_remaining = 0.0
            db.add(CashLedgerEntry(
                user_id=user.user_id,
                transaction_type="ORDER_ESCROW_RELEASE",
                amount=0.0,
                balance_after=user.balance,
                reference_id=str(order.id)
            ))
    else:  # SELL
        shares_to_release = int(order.reserved_shares_remaining or 0)
        if shares_to_release > 0:
            pos = db.query(Portfolio).filter(
                Portfolio.user_id == user.user_id,
                Portfolio.stock_id == order.stock_id
            ).with_for_update().first()
            if pos:
                pos.reserved_quantity = max(pos.reserved_quantity - shares_to_release, 0)
            order.reserved_shares_remaining = 0

    db.add(OutboxEvent(
        event_type="ORDER_CANCELLED",
        aggregate_type="ORDER",
        aggregate_id=str(order.id),
        payload={
            "order_id": order.id,
            "user_id": user.user_id,
            "stock_id": order.stock_id,
            "status": "CANCELLED",
            "cancelled_quantity": order.cancelled_quantity,
        }
    ))

    db.commit()
    return None
