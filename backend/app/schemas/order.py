from pydantic import BaseModel, Field
from typing import Literal, Optional
from datetime import datetime
import uuid


Side = Literal["BUY", "SELL"]
OrderType = Literal["MARKET", "LIMIT"]
OrderStatus = Literal["OPEN", "PARTIALLY_FILLED", "FILLED", "CANCELLED", "REJECTED", "PARTIAL"]


class OrderRequest(BaseModel):
    stock_id: int = Field(..., gt=0)
    side: Side
    order_type: OrderType
    quantity: int = Field(..., gt=0)
    price: Optional[float] = Field(default=None, gt=0)
    idempotency_key: Optional[uuid.UUID] = None


class OrderResponse(BaseModel):
    id: int
    stock_id: int
    side: Side
    order_type: OrderType
    original_quantity: int
    filled_quantity: int
    remaining_quantity: int
    cancelled_quantity: int = 0
    rejected_quantity: int = 0
    quantity: int  # legacy alias for original_quantity
    remaining_qty: int  # legacy alias for remaining_quantity
    price: Optional[float] = None
    status: str
    rejection_reason: Optional[str] = None
    accepted_sequence: Optional[int] = None
    idempotency_key: Optional[uuid.UUID] = None
    created_at: datetime

    class Config:
        from_attributes = True


class PlaceOrderResult(BaseModel):
    order: OrderResponse
    fills: int
    filled_qty: int
    avg_fill_price: Optional[float] = None
    new_balance: float
    available_cash: float


class BookLevel(BaseModel):
    price: float
    quantity: int


class BookSnapshot(BaseModel):
    stock_id: int
    bids: list[BookLevel]
    asks: list[BookLevel]
