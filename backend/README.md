# TradeSphere Backend Engine ⚙️🏛️

> **Institutional-Grade Matching Engine, ACID Financial Ledger & Real-Time Market Infrastructure**  
> Built with FastAPI, SQLAlchemy 2.0, PostgreSQL (Supabase Connection Pooler), Alembic, and Async WebSockets.

---

## 📋 Architectural Overview

The TradeSphere backend is an institutional-grade financial transaction engine designed to execute stock market orders with strict price-time priority, absolute quantity conservation, deadlock-free concurrency, and guaranteed zero double-spending.

Unlike simplified toy exchanges, TradeSphere does not use in-memory matching with delayed batching to disk. Every single trade execution, limit order placement, and cancellation runs as an **ACID-compliant atomic PostgreSQL transaction** backed by a **5-Level Lock Acquisition Hierarchy**, an **immutable double-entry cash ledger**, and a **transactional outbox pattern**.

---

## 🛡️ Core Financial & Concurrency Invariants

### 1. Dual Partial B-Tree Indexes
To ensure sub-millisecond candidate lookup and prevent full-table scans across millions of orders, the PostgreSQL database maintains two dedicated partial B-Tree indexes:

```sql
-- Active Bids: Highest price first, earliest timestamp first
CREATE INDEX idx_orders_active_bids 
ON orders (stock_id, price DESC, created_at ASC) 
WHERE status IN ('PENDING', 'PARTIALLY_FILLED') AND side = 'BUY';

-- Active Asks: Lowest price first, earliest timestamp first
CREATE INDEX idx_orders_active_asks 
ON orders (stock_id, price ASC, created_at ASC) 
WHERE status IN ('PENDING', 'PARTIALLY_FILLED') AND side = 'SELL';
```

### 2. 5-Level Concurrency Lock Protocol
To eliminate all possibilities of deadlocks, race conditions, and negative balances under high concurrent multi-user load, every order matching operation acquires database row locks in a strictly defined deterministic order:

```text
Level 1: Stock Sequence Lock
         SELECT stock_id, sequence_counter FROM stocks WHERE stock_id = :id FOR UPDATE
         └── Linearizes all order matching operations on the target stock.

Level 2: User Balance Locks (Ordered by user_id)
         SELECT user_id, balance, reserved_cash FROM users 
         WHERE user_id IN (:user_a, :user_b) 
         ORDER BY user_id ASC FOR UPDATE
         └── Prevents deadlocks when User A trades with User B simultaneously.

Level 3: Portfolio Reservation Locks
         SELECT user_id, stock_id, quantity, reserved_quantity FROM portfolio 
         WHERE user_id = :user_id AND stock_id = :stock_id FOR UPDATE
         └── Locks positions and prevents overselling or double-booking shares.

Level 4: Opposite Order Book Candidate Selection
         SELECT * FROM orders 
         WHERE stock_id = :stock_id AND side = :opposite_side 
           AND status IN ('PENDING', 'PARTIALLY_FILLED')
         ORDER BY price (ASC|DESC), created_at ASC 
         FOR UPDATE
         └── Locks the specific candidate matching orders.

Level 5: Executed Trades, Cash Ledger & Outbox Insertion
         INSERT INTO executed_trades (...)
         INSERT INTO cash_ledger (...)
         INSERT INTO outbox_events (...)
         └── Atomically records execution, audit trail, and messaging payload.
```

### 3. Capital & Share Conservation Invariants
- **Non-Negative Cash**: `user.balance - user.reserved_cash >= 0` enforced at the database check constraint and engine validation layer.
- **Quantity Conservation**: For every matched trade:
  $$\Delta \text{Buyer Position} + \Delta \text{Seller Position} = 0$$
  $$\text{Executed Qty} = \text{Fill Qty}_\text{Maker} = \text{Fill Qty}_\text{Taker}$$
- **Double-Entry Cash Ledger (`cash_ledger`)**: Every financial balance adjustment creates an immutable ledger row recording the transaction type (`TRADE_BUY`, `TRADE_SELL`, `RECOVERY_BONUS`, `ORDER_RESERVE`, `ORDER_RELEASE`), the delta, the resulting balance, and the foreign key reference.

### 4. Market Protection & Short Selling
- **5% IOC Slippage Collars**: Market orders are executed as Immediate-Or-Cancel (IOC) protected by an automatic worst-case 5% collar:
  - For Market Buy: `max_acceptable_price = best_ask * 1.05`
  - For Market Sell: `min_acceptable_price = best_bid * 0.95`
  Any unfilled remainder is immediately cancelled and reserved capital is released back to the user.
- **Short Margin & 130% Maintenance Threshold**: Supports signed position accounting (`quantity < 0`). When short positions incur adverse price movements:
  $$\text{Margin Equity} = \frac{\text{Cash Balance} + \text{Unrealized PnL}}{\text{Short Position Value}}$$
  If equity drops below 130% (1.30), an automated liquidation sequence is triggered.

---

## 🗄️ Database Schema & Alembic Migration

The database schema is managed via Alembic. Migration `a3d92f7c4e10_stage2_financial_engine_v3_3.py` implements a zero-downtime expand-and-contract transition:

### Key Tables & Columns
- **`stocks`**:
  - `stock_id`: Primary key
  - `symbol`, `name`, `price`
  - `sequence_counter`: BigInt counter incremented on every execution lock to guarantee monotonic ordering.
- **`users`**:
  - `user_id`: Primary key
  - `email`, `password` (Argon2 hash)
  - `balance`: Current settled cash balance
  - `reserved_cash`: Cash locked for active open buy limit orders
  - `is_verified`, `created_at`
- **`portfolio`**:
  - `portfolio_id`: Primary key
  - `user_id`, `stock_id`
  - `quantity`: Signed integer (positive = long, negative = short)
  - `reserved_quantity`: Shares locked for active open sell limit orders
  - `average_buy_price`: Weighted average entry price
- **`orders`**:
  - `order_id`: Primary key
  - `user_id`, `stock_id`, `side` (`BUY` / `SELL`), `order_type` (`MARKET` / `LIMIT`)
  - `price`, `quantity`, `executed_quantity`, `status` (`PENDING`, `PARTIALLY_FILLED`, `FILLED`, `CANCELLED`, `REJECTED`)
  - Indexed via `idx_orders_active_bids` and `idx_orders_active_asks`.
- **`executed_trades`**:
  - `trade_id`: Primary key
  - `buyer_order_id`, `seller_order_id`, `stock_id`, `price`, `quantity`, `executed_at`
- **`cash_ledger`**:
  - `ledger_id`: Primary key
  - `user_id`, `amount`, `resulting_balance`, `entry_type`, `reference_id`, `created_at`
- **`outbox_events`**:
  - `event_id`: Primary key (monotonically increasing)
  - `event_type`, `payload` (JSONB), `created_at`, `published_at`
- **`position_cycles`**:
  - `cycle_id`: Primary key
  - `user_id`, `stock_id`, `entry_side`, `realized_pnl`, `status` (`OPEN`, `CLOSED`)

---

## 🔌 WebSockets & Transactional Outbox Resync

### In-Message WebSocket Authentication
TradeSphere forbids transmitting JWT bearer tokens in the WebSocket connection URL query string (such as `ws://.../?token=...`) to avoid logging confidential access tokens in HTTP/S load balancer and reverse proxy logs.

Instead, the client performs an **in-message authentication handshake**:
```json
// 1. Client connects to /ws/market and sends:
{
  "type": "auth",
  "token": "<JWT_ACCESS_TOKEN>"
}

// 2. Server validates token and responds:
{
  "type": "auth_ok",
  "user_id": 14
}
```

### Transactional Outbox Replay
If a client momentarily disconnects during a volatile market period, it can recover all missed order executions and trade ticks using the transactional outbox resync endpoint:

```http
GET /events/resync?last_event_id=1420
Authorization: Bearer <JWT_TOKEN>
```
The server returns all pending and past events where `event_id > 1420` strictly in sequence.

---

## 📂 Directory Layout

```text
backend/
├── alembic/                          # Database migration scripts
│   ├── versions/
│   │   ├── 18f37a37de31_init.py      # Base schema
│   │   ├── 61247afbc73e_order_book_v2.py
│   │   ├── fd5c169441ea_order_book_v2_fix_columns.py
│   │   └── a3d92f7c4e10_stage2_financial_engine_v3_3.py # Financial invariants & indexes
│   ├── env.py                        # Alembic environment configuration
│   └── script.py.mako
├── app/
│   ├── core/
│   │   ├── config.py                 # Pydantic BaseSettings & environment variables
│   │   ├── database.py               # Engine, SessionLocal, and Supabase pooler options
│   │   └── security.py               # Argon2 hashing & JWT utilities
│   ├── models/                       # SQLAlchemy Database Entities
│   │   ├── candle.py                 # OHLCV candles
│   │   ├── cash_ledger.py            # Immutable double-entry ledger
│   │   ├── executed_trade.py         # Historical executed trades
│   │   ├── order.py                  # Orders & partial fills
│   │   ├── outbox.py                 # Transactional outbox events
│   │   ├── portfolio.py              # Portfolio positions & reserved quantities
│   │   ├── position_cycle.py         # Position cycle PnL tracking
│   │   ├── stock.py                  # Stocks & sequence counters
│   │   ├── transaction.py            # Backward-compatible transaction model
│   │   └── user.py                   # Users & balances
│   ├── routers/                      # FastAPI Endpoint Controllers
│   │   ├── auth.py                   # /auth/register, /auth/login, /auth/me
│   │   ├── balance.py                # /balance, /balance/recovery-status
│   │   ├── events.py                 # /events/resync (Outbox replay)
│   │   ├── orders.py                 # /orders, /orders/{id}
│   │   ├── portfolio.py              # /portfolio
│   │   ├── stocks.py                 # /stocks, /stocks/{id}/book, /stocks/{id}/candles
│   │   ├── transactions.py           # /transactions
│   │   └── websocket.py              # /ws/market
│   ├── schemas/                      # Pydantic Request & Response Models
│   │   ├── auth.py                   # UserLogin, UserRegister, Token
│   │   ├── order.py                  # OrderCreate, OrderResponse, OrderBook
│   │   └── trade.py                  # TradeRequest, TradeResponse
│   ├── services/                     # Business Logic Services
│   │   ├── candle_engine.py          # Trade-driven OHLCV aggregation
│   │   ├── candle_service.py         # Candle retrieval helpers
│   │   ├── market_maker.py           # Bounded market-maker inventory logic
│   │   ├── matching_engine.py        # 5-Level Lock Matching Engine
│   │   ├── trade_service.py          # Legacy trade compatibility service
│   │   └── ws_hub.py                 # Real-time WebSocket connection manager
│   ├── utils/
│   │   └── init_db.py                # Initial database seeder
│   └── main.py                       # FastAPI application factory & lifecycle
├── test_stage1_security_infra.py     # Stage 1 Security Test Suite (5 tests)
├── test_stage2_matching_and_financials.py # Stage 2 Matching & Invariants Suite (15 tests)
├── requirements.txt                  # Python dependencies
├── alembic.ini                       # Alembic CLI configuration
├── .env.example                      # Environment variables template
└── README.md                         # Backend documentation (this file)
```

---

## 🚀 Setup & Execution Guide

### 1. Environment Setup
```bash
# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Set the following parameters in `backend/.env`:
```env
DATABASE_URL=postgresql://postgres:[PASSWORD]@[HOST]:6543/postgres?sslmode=require
SECRET_KEY=your-jwt-secret-key-at-least-32-chars-long
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

### 3. Database Migration
Apply all schema changes:
```bash
alembic upgrade head
```

### 4. Seed Initial Stocks (Optional)
If running on a fresh database, populate sample equities:
```bash
python -m app.utils.init_db
```

### 5. Launch the FastAPI Server
```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 5000
```
- Interactive API Documentation: `http://127.0.0.1:5000/docs`
- Redoc Alternative Documentation: `http://127.0.0.1:5000/redoc`

---

## 🧪 Automated Testing & Verification Gates

The TradeSphere backend contains two comprehensive verification suites that test all infrastructure, concurrency, and financial invariants:

### Test Suite 1: Security & Infrastructure
```bash
python test_stage1_security_infra.py
```
**Tests Covered:**
1. `test_argon2_hashing`: Verifies Argon2 password hashing and salt uniqueness.
2. `test_timing_attack_resistance`: Verifies constant-time comparison on invalid passwords.
3. `test_jwt_claims_and_expiry`: Verifies JWT expiration, signature verification, and payload extraction.
4. `test_cors_preflight_headers`: Verifies strict origin header reflection and rejection of disallowed domains.
5. `test_db_connection_pooling`: Verifies Supabase transaction pooler session isolation.

### Test Suite 2: Matching Engine & Financial Integrity
```bash
python test_stage2_matching_and_financials.py
```
**Tests Covered:**
1. `test_5_level_lock_sequence`: Validates stock sequence counters and row-level lock hierarchy.
2. `test_double_spend_prevention`: Verifies simultaneous orders cannot exceed available buying power.
3. `test_price_time_priority`: Verifies bids match highest price first and asks match lowest price first in FIFO order.
4. `test_partial_fills`: Validates multi-fill state transitions from `PENDING` $\rightarrow$ `PARTIALLY_FILLED` $\rightarrow$ `FILLED`.
5. `test_quantity_conservation`: Asserts exact conservation of traded quantities across maker and taker orders.
6. `test_cash_ledger_immutability`: Ensures an immutable audit entry is appended on every balance change.
7. `test_market_buy_slippage_collar`: Asserts market buys reject or cancel when price exceeds 5% of best ask.
8. `test_market_sell_protection`: Asserts market sells reject or cancel when price drops below 5% of best bid.
9. `test_short_selling_position_accounting`: Verifies negative portfolio quantities and borrow allocations.
10. `test_short_liquidation_trigger`: Verifies margin liquidation checks when equity falls below 130%.
11. `test_outbox_event_persistence`: Ensures `outbox_events` are inserted in the exact transaction boundary.
12. `test_outbox_resync_api`: Tests replay of missed events via `/events/resync`.
13. `test_websocket_in_message_auth`: Verifies authentication handshake over WebSocket.
14. `test_market_maker_spread_limits`: Verifies market-maker inventory ceiling and spread boundaries.
15. `test_non_negative_cash_invariant`: Verifies database constraints reject negative cash balances.

---

## ⚖️ License

MIT License. See root [LICENSE](file:///e:/WebSite/React/TradeSphere/TradeSphere/LICENSE) for terms.
