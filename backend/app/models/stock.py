from sqlalchemy import Column, Integer, BigInteger, String, Float
from sqlalchemy.orm import relationship
from app.core.database import Base


class Stock(Base):
    __tablename__ = "stocks"
    
    stock_id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    symbol = Column(String, unique=True, index=True, nullable=False)
    price = Column(Float, nullable=False)
    
    # V2 market fields (price moves only via executed trades)
    last_traded_price = Column(Float, nullable=True)
    bid_price = Column(Float, nullable=True)
    ask_price = Column(Float, nullable=True)
    
    # Monotonic sequences
    order_sequence = Column(BigInteger, default=0, nullable=False)
    execution_sequence = Column(BigInteger, default=0, nullable=False)
    
    # Relationships
    transactions = relationship("Transaction", back_populates="stock")
    portfolio_items = relationship("Portfolio", back_populates="stock")
