from sqlalchemy import Column, Integer, BigInteger, String, Float, DateTime, ForeignKey, Index, CheckConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class PositionCycle(Base):
    __tablename__ = "position_cycles"

    cycle_id = Column(BigInteger, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    stock_id = Column(Integer, ForeignKey("stocks.stock_id", ondelete="CASCADE"), nullable=False, index=True)
    side = Column(String(5), nullable=False)    # LONG | SHORT
    status = Column(String(6), nullable=False)  # OPEN | CLOSED
    opened_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    closed_at = Column(DateTime(timezone=True), nullable=True)
    realized_pnl = Column(Float, default=0.0, nullable=False)

    user = relationship("User")
    stock = relationship("Stock")
    realizations = relationship("PositionRealization", back_populates="cycle")


class PositionRealization(Base):
    __tablename__ = "position_realizations"

    realization_id = Column(BigInteger, primary_key=True, autoincrement=True)
    cycle_id = Column(BigInteger, ForeignKey("position_cycles.cycle_id", ondelete="CASCADE"), nullable=False, index=True)
    trade_id = Column(BigInteger, ForeignKey("executed_trades.id"), nullable=False, index=True)
    closed_quantity = Column(Integer, nullable=False)
    entry_price = Column(Float, nullable=False)
    exit_price = Column(Float, nullable=False)
    realized_pnl = Column(Float, nullable=False)
    occurred_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    cycle = relationship("PositionCycle", back_populates="realizations")
    trade = relationship("ExecutedTrade")
