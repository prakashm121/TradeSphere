"""stage2_financial_engine_v3_3

Revision ID: a3d92f7c4e10
Revises: fd5c169441ea
Create Date: 2026-11-24 13:10:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'a3d92f7c4e10'
down_revision: Union[str, Sequence[str], None] = 'fd5c169441ea'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # -------------------------------------------------------------
    # 1. EXPAND PHASE: Add columns to existing tables
    # -------------------------------------------------------------
    
    # Stocks table monotonic sequence counters
    op.add_column('stocks', sa.Column('order_sequence', sa.BigInteger(), server_default='0', nullable=False))
    op.add_column('stocks', sa.Column('execution_sequence', sa.BigInteger(), server_default='0', nullable=False))
    
    # Users table escrow reserves
    op.add_column('users', sa.Column('reserved_balance', sa.Numeric(14, 2), server_default='0.00', nullable=False))
    op.add_column('users', sa.Column('reserved_margin', sa.Numeric(14, 2), server_default='0.00', nullable=False))
    
    # Portfolio table share reservations
    op.add_column('portfolio', sa.Column('reserved_quantity', sa.Integer(), server_default='0', nullable=False))
    
    # Executed trades execution sequence
    op.add_column('executed_trades', sa.Column('execution_sequence', sa.BigInteger(), nullable=True))
    
    # Orders table comprehensive lifecycle & idempotency fields
    op.alter_column('orders', 'status', type_=sa.String(length=16))
    op.add_column('orders', sa.Column('original_quantity', sa.Integer(), nullable=True))
    op.add_column('orders', sa.Column('filled_quantity', sa.Integer(), server_default='0', nullable=True))
    op.add_column('orders', sa.Column('remaining_quantity', sa.Integer(), nullable=True))
    op.add_column('orders', sa.Column('cancelled_quantity', sa.Integer(), server_default='0', nullable=True))
    op.add_column('orders', sa.Column('rejected_quantity', sa.Integer(), server_default='0', nullable=True))
    op.add_column('orders', sa.Column('reserved_cash_remaining', sa.Numeric(14, 2), server_default='0.00', nullable=True))
    op.add_column('orders', sa.Column('reserved_shares_remaining', sa.Integer(), server_default='0', nullable=True))
    op.add_column('orders', sa.Column('accepted_sequence', sa.BigInteger(), nullable=True))
    op.add_column('orders', sa.Column('idempotency_key', postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column('orders', sa.Column('request_hash', sa.String(length=64), nullable=True))
    op.add_column('orders', sa.Column('rejection_reason', sa.String(length=255), nullable=True))

    # -------------------------------------------------------------
    # 2. CREATE NEW TABLES
    # -------------------------------------------------------------
    
    # Position Cycles (Tax Lots & Position Lifecycles)
    op.create_table(
        'position_cycles',
        sa.Column('cycle_id', sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.user_id', ondelete='CASCADE'), nullable=False),
        sa.Column('stock_id', sa.Integer(), sa.ForeignKey('stocks.stock_id', ondelete='CASCADE'), nullable=False),
        sa.Column('side', sa.String(length=5), nullable=False),
        sa.Column('status', sa.String(length=6), nullable=False),
        sa.Column('opened_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('closed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('realized_pnl', sa.Numeric(14, 2), server_default='0.00', nullable=False),
        sa.CheckConstraint("side IN ('LONG', 'SHORT')", name='chk_position_cycle_side'),
        sa.CheckConstraint("status IN ('OPEN', 'CLOSED')", name='chk_position_cycle_status'),
    )

    # Position Realizations (Partial & Full Closes)
    op.create_table(
        'position_realizations',
        sa.Column('realization_id', sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column('cycle_id', sa.BigInteger(), sa.ForeignKey('position_cycles.cycle_id', ondelete='CASCADE'), nullable=False),
        sa.Column('trade_id', sa.BigInteger(), sa.ForeignKey('executed_trades.id'), nullable=False),
        sa.Column('closed_quantity', sa.Integer(), nullable=False),
        sa.Column('entry_price', sa.Numeric(12, 2), nullable=False),
        sa.Column('exit_price', sa.Numeric(12, 2), nullable=False),
        sa.Column('realized_pnl', sa.Numeric(14, 2), nullable=False),
        sa.Column('occurred_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("closed_quantity > 0", name='chk_realization_quantity'),
    )

    # Transactional Outbox Events
    op.create_table(
        'outbox_events',
        sa.Column('id', sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column('event_type', sa.String(length=64), nullable=False),
        sa.Column('aggregate_type', sa.String(length=32), nullable=False),
        sa.Column('aggregate_id', sa.String(length=64), nullable=False),
        sa.Column('payload', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_outbox_events_id_type', 'outbox_events', ['id', 'event_type'])

    # Outbox Consumer Receipts
    op.create_table(
        'outbox_consumer_receipts',
        sa.Column('consumer_name', sa.String(length=64), primary_key=True),
        sa.Column('last_processed_outbox_id', sa.BigInteger(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # Immutable Cash Ledger
    op.create_table(
        'cash_ledger_entries',
        sa.Column('entry_id', sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.user_id', ondelete='CASCADE'), nullable=False),
        sa.Column('transaction_type', sa.String(length=32), nullable=False),
        sa.Column('amount', sa.Numeric(14, 2), nullable=False),
        sa.Column('balance_after', sa.Numeric(14, 2), nullable=False),
        sa.Column('reference_id', sa.String(length=64), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_cash_ledger_user_created', 'cash_ledger_entries', ['user_id', 'created_at'])

    # -------------------------------------------------------------
    # 3. DETERMINISTIC HISTORICAL BACKFILL (UNION ALL)
    # -------------------------------------------------------------
    
    # 3.1 Flush resting unescrowed legacy orders
    op.execute("""
        UPDATE orders 
        SET status = 'CANCELLED' 
        WHERE status IN ('OPEN', 'PARTIAL', 'PARTIALLY_FILLED');
    """)

    # 3.2 Aggregate exact fills via UNION ALL & backfill orders
    op.execute("""
        WITH matched_executions AS (
            SELECT buy_order_id AS order_id, quantity AS executed_qty
            FROM executed_trades
            WHERE buy_order_id IS NOT NULL

            UNION ALL

            SELECT sell_order_id AS order_id, quantity AS executed_qty
            FROM executed_trades
            WHERE sell_order_id IS NOT NULL
        ),
        order_fills AS (
            SELECT order_id, SUM(executed_qty) AS total_filled
            FROM matched_executions
            GROUP BY order_id
        )
        UPDATE orders o
        SET 
            original_quantity = o.quantity,
            filled_quantity = COALESCE(f.total_filled, 0),
            remaining_quantity = 0,
            cancelled_quantity = CASE 
                WHEN o.status = 'FILLED' THEN 0
                WHEN o.status = 'REJECTED' THEN 0
                ELSE GREATEST(o.quantity - COALESCE(f.total_filled, 0), 0)
            END,
            rejected_quantity = CASE 
                WHEN o.status = 'REJECTED' THEN o.quantity
                ELSE 0
            END,
            reserved_cash_remaining = 0.00,
            reserved_shares_remaining = 0,
            accepted_sequence = o.id,
            idempotency_key = gen_random_uuid(),
            request_hash = 'LEGACY_MIGRATION'
        FROM orders o2
        LEFT JOIN order_fills f ON o2.id = f.order_id
        WHERE o.id = o2.id;
    """)

    # 3.3 Backfill executed_trades execution_sequence
    op.execute("""
        WITH ranked_trades AS (
            SELECT id, stock_id, ROW_NUMBER() OVER (PARTITION BY stock_id ORDER BY timestamp ASC, id ASC) AS seq
            FROM executed_trades
        )
        UPDATE executed_trades t
        SET execution_sequence = r.seq
        FROM ranked_trades r
        WHERE t.id = r.id;
    """)

    # Default fallback for any trade without seq
    op.execute("""
        UPDATE executed_trades 
        SET execution_sequence = id 
        WHERE execution_sequence IS NULL;
    """)

    # 3.4 Initialize stocks sequence counters above historical maxima
    op.execute("""
        UPDATE stocks s
        SET 
            order_sequence = COALESCE((SELECT MAX(accepted_sequence) FROM orders WHERE stock_id = s.stock_id), 0),
            execution_sequence = COALESCE((SELECT MAX(execution_sequence) FROM executed_trades WHERE stock_id = s.stock_id), 0);
    """)

    # 3.5 Backfill position cycles for existing portfolio holdings
    op.execute("""
        INSERT INTO position_cycles (user_id, stock_id, side, status, opened_at, realized_pnl)
        SELECT 
            user_id, 
            stock_id, 
            CASE WHEN quantity >= 0 THEN 'LONG' ELSE 'SHORT' END, 
            'OPEN', 
            NOW(), 
            0.00
        FROM portfolio
        WHERE quantity != 0;
    """)

    # -------------------------------------------------------------
    # 4. CONTRACT PHASE: NOT NULL, CONSTRAINTS & INDEXES
    # -------------------------------------------------------------
    
    # Orders NOT NULL
    op.alter_column('orders', 'original_quantity', nullable=False)
    op.alter_column('orders', 'filled_quantity', nullable=False)
    op.alter_column('orders', 'remaining_quantity', nullable=False)
    op.alter_column('orders', 'cancelled_quantity', nullable=False)
    op.alter_column('orders', 'rejected_quantity', nullable=False)
    op.alter_column('orders', 'reserved_cash_remaining', nullable=False)
    op.alter_column('orders', 'reserved_shares_remaining', nullable=False)
    op.alter_column('orders', 'accepted_sequence', nullable=False)
    op.alter_column('orders', 'idempotency_key', nullable=False)
    op.alter_column('orders', 'request_hash', nullable=False)

    # Executed trades NOT NULL
    op.alter_column('executed_trades', 'execution_sequence', nullable=False)

    # Unique Constraints
    op.create_unique_constraint('uq_orders_stock_sequence', 'orders', ['stock_id', 'accepted_sequence'])
    op.create_unique_constraint('uq_orders_user_idempotency', 'orders', ['user_id', 'idempotency_key'])
    op.create_unique_constraint('uq_trades_stock_execution_seq', 'executed_trades', ['stock_id', 'execution_sequence'])

    # Check Constraints
    op.create_check_constraint(
        'chk_order_quantity_conservation',
        'orders',
        'original_quantity = filled_quantity + remaining_quantity + cancelled_quantity + rejected_quantity'
    )
    op.create_check_constraint(
        'chk_portfolio_reserved_shares',
        'portfolio',
        'quantity < 0 OR reserved_quantity <= quantity'
    )

    # Dual Partial B-Tree Indexes for Price-Time Matching
    op.create_index(
        'ix_orders_buy_matching',
        'orders',
        ['stock_id', sa.text('price DESC'), sa.text('accepted_sequence ASC')],
        postgresql_where=sa.text("side = 'BUY' AND status IN ('OPEN', 'PARTIALLY_FILLED')")
    )
    op.create_index(
        'ix_orders_sell_matching',
        'orders',
        ['stock_id', sa.text('price ASC'), sa.text('accepted_sequence ASC')],
        postgresql_where=sa.text("side = 'SELL' AND status IN ('OPEN', 'PARTIALLY_FILLED')")
    )


def downgrade() -> None:
    # Drop Indexes
    op.drop_index('ix_orders_sell_matching', table_name='orders')
    op.drop_index('ix_orders_buy_matching', table_name='orders')
    
    # Drop Constraints
    op.drop_constraint('chk_portfolio_reserved_shares', 'portfolio', type_='check')
    op.drop_constraint('chk_order_quantity_conservation', 'orders', type_='check')
    op.drop_constraint('uq_trades_stock_execution_seq', 'executed_trades', type_='unique')
    op.drop_constraint('uq_orders_user_idempotency', 'orders', type_='unique')
    op.drop_constraint('uq_orders_stock_sequence', 'orders', type_='unique')
    
    # Drop Tables
    op.drop_index('ix_cash_ledger_user_created', table_name='cash_ledger_entries')
    op.drop_table('cash_ledger_entries')
    op.drop_table('outbox_consumer_receipts')
    op.drop_index('ix_outbox_events_id_type', table_name='outbox_events')
    op.drop_table('outbox_events')
    op.drop_table('position_realizations')
    op.drop_table('position_cycles')
    
    # Drop Columns
    op.drop_column('orders', 'rejection_reason')
    op.drop_column('orders', 'request_hash')
    op.drop_column('orders', 'idempotency_key')
    op.drop_column('orders', 'accepted_sequence')
    op.drop_column('orders', 'reserved_shares_remaining')
    op.drop_column('orders', 'reserved_cash_remaining')
    op.drop_column('orders', 'rejected_quantity')
    op.drop_column('orders', 'cancelled_quantity')
    op.drop_column('orders', 'remaining_quantity')
    op.drop_column('orders', 'filled_quantity')
    op.drop_column('orders', 'original_quantity')
    
    op.drop_column('executed_trades', 'execution_sequence')
    op.drop_column('portfolio', 'reserved_quantity')
    op.drop_column('users', 'reserved_margin')
    op.drop_column('users', 'reserved_balance')
    op.drop_column('stocks', 'execution_sequence')
    op.drop_column('stocks', 'order_sequence')
