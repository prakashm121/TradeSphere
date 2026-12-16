# TradeSphere 🌐📈

> **Next-Generation Simulated Stock Exchange & Interactive Financial Academy**  
> Built with React 18, Vite, Tailwind CSS v4, Motion (Framer Motion v12), FastAPI, PostgreSQL (Supabase Connection Pooler), and Real-Time WebSockets.

---

## 🌟 Executive Overview

**TradeSphere** is a production-grade virtual stock exchange and financial learning platform engineered to bridge the gap between abstract textbook trading theories and real-world institutional market microstructures. 

Unlike conventional simulated trading apps that rely on randomized prices or synthetic Brownian motion, TradeSphere operates on a **strict, single source of financial truth**: **prices move only when an actual matching trade executes in the order book**.

TradeSphere pairs an institutional-grade backend—featuring an ACID-compliant dual partial B-tree order matching engine, strict 5-level deadlock-free locking, a transactional outbox, and an immutable double-entry cash ledger—with a modern dark-first frontend built using **React 18**, **Tailwind CSS v4**, and **Motion (`motion/react`)**.

---

## 🚀 Key Highlights & Architectural Pillars

### 1. Pure Order Book Price Discovery
- **Zero Synthetic Random Drift**: Stock prices do not drift randomly. Every price tick originates from matched limit or market orders.
- **Dual Partial B-Tree Indexing**: Order matching operates in sub-millisecond execution times utilizing indexed partial B-trees for active bids (`ORDER BY price DESC, created_at ASC`) and asks (`ORDER BY price ASC, created_at ASC`).
- **Price-Time Priority (FIFO)**: Fair execution where the best price executes first, and identical prices execute strictly by timestamp.

### 2. Banking-Grade Financial Invariants & ACID Locking
- **5-Level Concurrency Lock Protocol**: Eliminates double-spending, race conditions, and deadlocks across concurrent multi-user orders:
  1. `Level 1`: Stock sequence counter row-level lock (`SELECT ... FOR UPDATE ON stocks`).
  2. `Level 2`: Buyer & Seller cash balance locks ordered deterministically by `user_id` (`MIN(id), MAX(id)`).
  3. `Level 3`: Portfolio holdings & reservation locks (`SELECT ... FOR UPDATE ON portfolio`).
  4. `Level 4`: Active opposite order book candidate selection with row-level locks (`SELECT ... FOR UPDATE SKIP LOCKED`).
  5. `Level 5`: Atomic insertion into `executed_trades`, `cash_ledger`, and `outbox_events`.
- **Double-Entry Cash Ledger (`cash_ledger`)**: Every single balance adjustment is matched with an immutable, append-only ledger entry tracking running balances and trade references.
- **Quantity & Capital Conservation**: Strict check invariants prevent cash or stock shares from being created or destroyed during order partial fills, cancellations, or settlements.

### 3. Market Protection & Short-Selling Risk Controls
- **5% IOC Slippage Collars**: Market orders execute as Immediate-or-Cancel (IOC) with an automated worst-case 5% slippage collar, protecting users against flash crashes, predatory front-running, and empty order books.
- **Margin Short Selling & 130% Liquidation**: Supports signed position accounting (`quantity < 0`), tracking borrow capacity, margin utilization, and automated margin-call liquidation triggers when equity falls below the 130% maintenance threshold.

### 4. Interactive 8-Module Learning Journey
- A comprehensive financial education academy designed for beginners and aspiring quantitative traders.
- **Module 7 Interactive Sandbox**: A live client-side order matching simulator allowing users to submit bids and asks, trigger matches, observe spread compression, and test IOC slippage mechanics safely before live execution.

### 5. Linear / Raycast-Inspired Motion Interface
- Handcrafted dark-first interface styled with obsidian slate palettes (`#030712`, `#0b0f17`, `#111827`), emerald bullish glows (`#10b981`), rose/crimson bearish accents (`#f43f5e`), and cyber indigo highlights.
- Zero Cumulative Layout Shift (CLS), fluid tab transitions, responsive drawer layouts, and tabular monospaced numbers (`font-mono tabular-nums`) across all financial metrics.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Client ["Frontend Client (React 18 + Vite + Tailwind v4 + Motion)"]
        UI[Trading & Dashboard UI]
        WS_Client[WebSocket Client (In-Message Auth)]
        HTTP_Client[Axios Client (Bearer Auth Interceptor)]
        Sandbox[Module 7 Execution Sandbox]
    end

    subgraph Backend ["FastAPI Monolith Backend (Python 3.11)"]
        Router[API Gateway / Routers]
        AuthSvc[JWT & Argon2 Security Engine]
        MatchingEngine[ACID Matching Engine]
        MarketMaker[Spread-Limited Market Maker]
        CandleEngine[Trade-Driven Candle Aggregator]
        WSHub[Real-time WebSocket Hub]
        OutboxWorker[Transactional Outbox Processor]
    end

    subgraph Storage ["PostgreSQL (Supabase Transaction Pooler)"]
        StocksTable[(stocks & sequence_counter)]
        UsersTable[(users & balances)]
        PortfolioTable[(portfolio & reservations)]
        OrdersTable[(orders & partial B-Tree indices)]
        TradesTable[(executed_trades)]
        LedgerTable[(cash_ledger - Immutable)]
        OutboxTable[(outbox_events)]
        CandlesTable[(candles - OHLCV)]
    end

    UI -->|HTTP POST /orders, /auth| Router
    WS_Client <-->|Secure WS /ws/market| WSHub
    HTTP_Client -->|GET /events/resync| Router
    Router --> AuthSvc
    Router --> MatchingEngine
    MatchingEngine -->|5-Level Lock Protocol| Storage
    MatchingEngine -->|Append Event| OutboxTable
    MatchingEngine -->|Aggregate Trade| CandleEngine
    CandleEngine --> CandlesTable
    OutboxWorker -->|Read Pending| OutboxTable
    OutboxWorker -->|Broadcast Live| WSHub
    WSHub --> WS_Client
```

---

## ⚡ Concurrency & The 5-Level Locking Protocol

In distributed and high-concurrency financial systems, naive transactions cause deadlocks and race conditions. TradeSphere implements a deterministic, ordered 5-level lock acquisition pipeline:

```mermaid
sequenceDiagram
    autonumber
    participant Trader as Trader / API
    participant Engine as Matching Engine
    participant DB as PostgreSQL
    participant Outbox as Outbox & WebSockets

    Trader->>Engine: Submit Order (Stock: AAPL, Side: BUY, Qty: 10, Limit: $150)
    
    rect rgb(20, 24, 39)
    note right of Engine: Level 1: Lock Stock Sequence
    Engine->>DB: SELECT stock_id, sequence_counter FROM stocks WHERE stock_id = ? FOR UPDATE
    end

    rect rgb(24, 30, 48)
    note right of Engine: Level 2: Lock User Balances (Ordered by user_id)
    Engine->>DB: SELECT user_id, balance, reserved_cash FROM users WHERE user_id = ? FOR UPDATE
    end

    rect rgb(20, 24, 39)
    note right of Engine: Level 3: Lock Portfolio Holdings
    Engine->>DB: SELECT user_id, stock_id, quantity, reserved_quantity FROM portfolio WHERE user_id = ? AND stock_id = ? FOR UPDATE
    end

    rect rgb(24, 30, 48)
    note right of Engine: Level 4: Lock Order Book Matches
    Engine->>DB: SELECT * FROM orders WHERE stock_id = ? AND side = 'SELL' AND status IN ('PENDING', 'PARTIALLY_FILLED') ORDER BY price ASC, created_at ASC FOR UPDATE
    end

    rect rgb(20, 24, 39)
    note right of Engine: Level 5: Execute Trades, Ledger & Outbox
    Engine->>DB: INSERT INTO executed_trades (...)
    Engine->>DB: INSERT INTO cash_ledger (...)
    Engine->>DB: INSERT INTO outbox_events (...)
    Engine->>DB: COMMIT TRANSACTION
    end

    DB-->>Engine: Transaction Committed
    Engine->>Outbox: Notify Event Stream
    Outbox-->>Trader: Trade Confirmation & Live Ticks
```

---

## 📚 8-Module Interactive Learning Academy

The TradeSphere Academy is built directly into the platform, providing structured pedagogy with interactive UI components:

| Module | Curriculum Title | Core Topics Covered |
| :---: | :--- | :--- |
| **01** | **Market Fundamentals & Order Types** | Market orders vs. Limit orders, Stop orders, bid-ask quotes, and maker vs. taker roles. |
| **02** | **The Order Book & Price Discovery** | Market depth, L2 order books, spread compression, and FIFO price-time matching. |
| **03** | **Portfolio & Risk Management** | Position sizing, portfolio diversification, capital preservation, and drawdown control. |
| **04** | **Candlesticks & Technical Price Action** | Real OHLCV candle construction, support/resistance, volume confirmation, and trends. |
| **05** | **Advanced Execution & Liquidity** | Immediate-Or-Cancel (IOC), Fill-Or-Kill (FOK), execution slippage, and spread latency. |
| **06** | **Short Selling & Margin Mechanics** | Borrowing shares, negative position cycles, margin interest, and 130% auto-liquidation. |
| **07** | **Interactive Execution Sandbox** | **Hands-on Simulator**: Place live test orders, manipulate spread, witness instant matching, and analyze real-time ledger outputs. |
| **08** | **Institutional Trading & Quantitative Execution** | TWAP, VWAP execution algorithms, dark pools, high-frequency concepts, and market maker spreads. |

---

## 🎨 Frontend Design System & Motion

TradeSphere uses a bespoke design language inspired by Linear and Raycast:
- **Design Tokens**:
  - `Surface 0`: `#030712` (Void Black)
  - `Surface 1`: `#0b0f17` (Deep Slate)
  - `Surface 2`: `#111827` (Card Surface)
  - `Border Subtle`: `#1f2937`
  - `Bullish Accent`: `#10b981` (Emerald)
  - `Bearish Accent`: `#f43f5e` (Rose)
  - `Brand Accent`: `#6366f1` (Indigo Glow)
- **Shared Primitives**:
  - `MetricCard`: Animated KPI cards with trend indicators, glow borders, and loading skeletons.
  - `StatusPill`: Real-time order and execution status pills with pulsating status indicators.
  - `SectionHeader`: Standardized typography hierarchy with badge support and breadcrumbs.
- **Motion Orchestration**:
  - Leverages `motion/react` v12 with pre-configured animation curves (`src/utils/animations.js`):
    - `fadeSlideUp`, `staggerContainer`, `cardHover`, `pulseGlow`, `tabTransition`.
  - Zero layout thrashing or cumulative layout shifts during dynamic WebSocket event updates.

---

## 📂 Project Structure

```text
TradeSphere/
├── .agents/                               # Antigravity agent configuration and design skills
│   └── skills/
│       ├── frontend-design/              # General frontend UI/UX engineering skill
│       └── tradesphere-ui-design/        # TradeSphere-specific financial UI design skill
├── backend/
│   ├── alembic/                          # Alembic schema versioning
│   │   ├── versions/
│   │   │   └── a3d92f7c4e10_stage2_financial_engine_v3_3.py # Complete expand-and-contract migration
│   │   └── env.py
│   ├── app/
│   │   ├── core/
│   │   │   ├── config.py                 # App settings & environment validation
│   │   │   ├── database.py               # SQLAlchemy engine & session pooler
│   │   │   └── security.py               # Argon2 password hashing & JWT generation
│   │   ├── models/                       # SQLAlchemy Database Models
│   │   │   ├── cash_ledger.py            # Double-entry cash ledger
│   │   │   ├── executed_trade.py         # Matched trades repository
│   │   │   ├── order.py                  # Orders & partial fill tracking
│   │   │   ├── outbox.py                 # Transactional outbox events
│   │   │   ├── portfolio.py              # Holdings & share reservations
│   │   │   ├── position_cycle.py         # Long/short position cycle accounting
│   │   │   ├── stock.py                  # Stocks & sequence counters
│   │   │   ├── transaction.py            # Legacy transaction compatibility
│   │   │   └── user.py                   # User balance & credentials
│   │   ├── routers/                      # REST & WebSocket Endpoints
│   │   │   ├── auth.py                   # Register, Login, OAuth2, Me
│   │   │   ├── balance.py                # Balance retrieval & recovery bonuses
│   │   │   ├── events.py                 # Transactional outbox resync API
│   │   │   ├── orders.py                 # Order creation & cancellation
│   │   │   ├── portfolio.py              # User portfolio holdings & valuation
│   │   │   ├── stocks.py                 # Stocks, order books, & OHLCV candles
│   │   │   ├── transactions.py           # Trade history & statement queries
│   │   │   └── websocket.py              # In-message authenticated WS feed
│   │   ├── schemas/                      # Pydantic v2 validation models
│   │   ├── services/                     # Core Business Logic
│   │   │   ├── candle_engine.py          # Trade-driven OHLCV candle aggregator
│   │   │   ├── market_maker.py           # Inventory-bounded liquidity provider
│   │   │   ├── matching_engine.py        # ACID dual partial B-tree matching engine
│   │   │   └── ws_hub.py                 # Real-time WebSocket connection manager
│   │   └── main.py                       # FastAPI application entry point
│   ├── test_stage1_security_infra.py     # Stage 1 verification test suite (5 tests)
│   ├── test_stage2_matching_and_financials.py # Stage 2 verification test suite (15 tests)
│   ├── requirements.txt                  # Python dependencies
│   └── README.md                         # Backend-specific architecture & setup guide
├── src/                                  # React 18 Frontend
│   ├── components/
│   │   ├── common/
│   │   │   ├── MetricCard.jsx            # Standardized animated metric card
│   │   │   ├── SectionHeader.jsx         # Uniform view headers
│   │   │   └── StatusPill.jsx            # Order & transaction status indicators
│   │   ├── CandleChart.jsx               # Interactive SVG candlestick chart
│   │   ├── Dashboard.jsx                 # User overview, metrics & market cards
│   │   ├── Landing.jsx                   # Public showcase & marketing hero
│   │   ├── LearningJourney.jsx           # 8-Module Academy with Module 7 Sandbox
│   │   ├── Login.jsx                     # Authentication & registration modal
│   │   ├── Portfolio.jsx                 # Holdings, equity distribution, & PnL
│   │   ├── Trading.jsx                   # Primary live trading terminal
│   │   ├── TradingChartModal.jsx         # Fullscreen candlestick analysis modal
│   │   ├── TradingOrderPanel.jsx         # Slippage-collared order entry form
│   │   ├── TradingStockList.jsx          # Live stock quote list & quick filters
│   │   └── Transactions.jsx              # Audit trail & trade executions
│   ├── utils/
│   │   ├── animations.js                 # Motion variants & transition curves
│   │   ├── auth.js                       # Token storage & session persistence
│   │   ├── axiosAuthSetup.js             # Interceptor for Bearer token injection
│   │   └── supabase.js                   # Supabase client connector
│   ├── App.css                           # Tailwind CSS directives & global scrollbars
│   ├── App.jsx                           # Application routing & navigation state
│   └── main.jsx                          # React DOM mount point
├── package.json                          # Frontend dependencies & scripts
├── vite.config.js                        # Vite bundler configuration
├── eslint.config.js                      # ESLint configuration
├── brain.md                              # Living engineering log & task tracker
└── README.md                             # Root documentation (this file)
```

---

## 🛠️ Installation & Setup Guide

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **Python**: v3.11 or higher
- **PostgreSQL**: PostgreSQL 14+ or Supabase account

### 1. Repository Setup
```bash
git clone https://github.com/your-username/TradeSphere.git
cd TradeSphere
```

### 2. Frontend Configuration & Launch
```bash
# Install frontend dependencies
npm install

# Setup environment variables
cp .env.example .env

# Start development server
npm run dev
```
The frontend will launch at `http://localhost:5173`.

### 3. Backend Configuration & Launch
```bash
cd backend

# Create and activate Python virtual environment
python -m venv venv
# On Windows:
venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install backend dependencies
pip install -r requirements.txt

# Setup environment variables
cp .env.example .env
```

Edit `backend/.env` with your PostgreSQL credentials:
```env
DATABASE_URL=postgresql://user:password@host:6543/postgres?sslmode=require
SECRET_KEY=your-secure-jwt-secret-key-32-chars-minimum
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

Apply database migrations:
```bash
alembic upgrade head
```

Start the FastAPI application:
```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 5000
```
FastAPI Swagger documentation will be available at `http://127.0.0.1:5000/docs`.

---

## 🧪 Verification & Automated Test Suites

TradeSphere enforces strict release verification gates. Both automated test suites must pass before staging:

### Backend Test Suite 1: Security & Infrastructure
Validates password hashing, timing-attack resistance, JWT security, and CORS boundary enforcement:
```bash
cd backend
python test_stage1_security_infra.py
```
*Expected: `5/5 tests passed (100% success)`*

### Backend Test Suite 2: Matching Engine & Financial Invariants
Validates the 5-level lock hierarchy, double-spending prevention, order matching, slippage collars, short selling, and outbox delivery:
```bash
cd backend
python test_stage2_matching_and_financials.py
```
*Expected: `15/15 tests passed (100% success)`*

### Frontend Quality Verification
```bash
# Verify ESLint rules
npm run lint

# Verify production compilation
npm run build
```
*Expected: 0 lint errors, clean production bundle build.*

---

## 📡 REST API & WebSocket Specification

### Authentication Endpoints
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `POST` | `/auth/register` | Register new account (awards $100,000 virtual balance) | No |
| `POST` | `/auth/login` | Login with email and password, returns JWT | No |
| `GET` | `/auth/me` | Fetch authenticated profile and current cash | Yes |

### Market & Order Endpoints
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `GET` | `/stocks` | List all tradeable tickers with real-time quotes | No |
| `GET` | `/stocks/{stock_id}/book` | Get Level-2 order book depth (bids & asks) | No |
| `GET` | `/stocks/{stock_id}/candles` | Get resolution-based OHLCV candle historical data | No |
| `POST` | `/orders` | Submit a Market or Limit order with IOC collar | Yes |
| `DELETE`| `/orders/{order_id}` | Cancel an open or partially filled limit order | Yes |

### Portfolio & Financial Accounting
| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :---: |
| `GET` | `/portfolio` | Retrieve active positions, average cost, and unrealized PnL | Yes |
| `GET` | `/transactions` | Retrieve executed trades, fills, and ledger audit records | Yes |
| `GET` | `/balance` | Retrieve cash balance, buying power, and reserved funds | Yes |
| `GET` | `/events/resync` | Transactional outbox replay for disconnected clients | Yes |

### Real-Time WebSocket Protocol (`/ws/market`)
To protect user JWT credentials from leaking into server access logs, TradeSphere uses an **in-message authentication handshake**:

1. **Client Connection**: Connect without token query params to `ws://localhost:5000/ws/market`.
2. **Client Handshake Message**:
   ```json
   {
     "type": "auth",
     "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
   }
   ```
3. **Server Confirmation**:
   ```json
   {
     "type": "auth_ok",
     "user_id": 42
   }
   ```
4. **Broadcast Events Received**:
   - `price_update`: Real-time stock quote changes (`stock_id`, `new_price`, `bid`, `ask`).
   - `trade_tick`: Live matched executions (`price`, `quantity`, `buyer_order_id`, `seller_order_id`).
   - `book_snapshot`: L2 depth ladder changes.
   - `order_update`: Targeted notification of order execution, fill, or cancellation.
   - `candle_update`: New or updated OHLCV bars.

---

## 🔒 Security & Compliance Principles

- **Zero Client-Side Settlement**: The frontend never calculates balances or execution outcomes. All matching, cash deductions, and share transfers occur inside atomic PostgreSQL transactions.
- **Argon2 Password Hashing**: Passwords are protected using Argon2id with cryptographically secure salts.
- **Timing-Attack Protection**: Authentication routines execute constant-time comparisons (`secrets.compare_digest`) to prevent timing side-channel exploits.
- **Session-Safe Connection Pooling**: Configured for Supabase Transaction Poolers with prepared statement recycling and explicit connection disposal.

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](file:///e:/WebSite/React/TradeSphere/TradeSphere/LICENSE) file for details.
