from sqlalchemy import Column, Integer, BigInteger, String, Float, DateTime, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base


class CashLedgerEntry(Base):
    __tablename__ = "cash_ledger_entries"

    entry_id = Column(BigInteger, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    transaction_type = Column(String(32), nullable=False)  # FAUCET_DEPOSIT, ORDER_ESCROW_LOCK, ESCROW_RELEASE, TRADE_SETTLEMENT, SHORT_MARGIN_LOCK, SHORT_MARGIN_RELEASE, FORCED_LIQUIDATION
    amount = Column(Float, nullable=False)                # positive for credit, negative for debit
    balance_after = Column(Float, nullable=False)
    reference_id = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
