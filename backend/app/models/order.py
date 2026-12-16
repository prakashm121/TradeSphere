from sqlalchemy import Column, Integer, BigInteger, String, Float, DateTime, ForeignKey, Index, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.core.database import Base


class Order(Base):
    __tablename__ = "orders"

    id = Column(BigInteger, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.user_id"), nullable=False, index=True)
    stock_id = Column(Integer, ForeignKey("stocks.stock_id"), nullable=False, index=True)

    side = Column(String(4), nullable=False)  # BUY | SELL
    order_type = Column(String(6), nullable=False)  # MARKET | LIMIT

    price = Column(Float, nullable=True)  # null for market orders
    
    # Dual mapping for legacy and v3.3 specification
    quantity = Column(Integer, nullable=False)
    remaining_qty = Column(Integer, nullable=False)
    original_quantity = Column(Integer, nullable=False)
    filled_quantity = Column(Integer, default=0, nullable=False)
    remaining_quantity = Column(Integer, nullable=False)
    cancelled_quantity = Column(Integer, default=0, nullable=False)
    rejected_quantity = Column(Integer, default=0, nullable=False)

    reserved_cash_remaining = Column(Float, default=0.0, nullable=False)
    reserved_shares_remaining = Column(Integer, default=0, nullable=False)

    status = Column(String(16), nullable=False, default="OPEN")  # OPEN | PARTIALLY_FILLED | FILLED | CANCELLED | REJECTED
    rejection_reason = Column(String(255), nullable=True)

    accepted_sequence = Column(BigInteger, nullable=False)
    idempotency_key = Column(UUID(as_uuid=True), nullable=False)
    request_hash = Column(String(64), nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("User", backref="orders")
    stock = relationship("Stock", backref="orders")


# Partial matching indexes matching Alembic migration
Index(
    "ix_orders_buy_matching",
    Order.stock_id,
    Order.price.desc(),
    Order.accepted_sequence.asc(),
    postgresql_where=text("side = 'BUY' AND status IN ('OPEN', 'PARTIALLY_FILLED')")
)
Index(
    "ix_orders_sell_matching",
    Order.stock_id,
    Order.price.asc(),
    Order.accepted_sequence.asc(),
    postgresql_where=text("side = 'SELL' AND status IN ('OPEN', 'PARTIALLY_FILLED')")
)
