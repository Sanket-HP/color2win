-- Color2Win Initial Schema
-- Requires PostgreSQL 13+ (gen_random_uuid)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile_number VARCHAR(15) UNIQUE NOT NULL,
  display_name VARCHAR(50) NOT NULL,
  rank_tier VARCHAR(16) NOT NULL DEFAULT 'BRONZE' CHECK (rank_tier IN ('BRONZE', 'SILVER', 'GOLD')),
  win_streak INTEGER NOT NULL DEFAULT 0 CHECK (win_streak >= 0),
  balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
  withdrawable_balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (withdrawable_balance >= 0),
  total_won NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (total_won >= 0),
  sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  animations_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_leaderboard
  ON users (total_won DESC, win_streak DESC);

CREATE TABLE IF NOT EXISTS otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mobile_number VARCHAR(15) NOT NULL,
  code_hash VARCHAR(128) NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_mobile_created
  ON otp_codes (mobile_number, created_at DESC);

CREATE TABLE IF NOT EXISTS game_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_number BIGSERIAL UNIQUE NOT NULL,
  round_code VARCHAR(32) UNIQUE NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'LOCKED', 'SETTLED')),
  server_seed VARCHAR(128) NOT NULL,
  server_seed_hash VARCHAR(64) NOT NULL,
  hmac_digest VARCHAR(64),
  winning_number SMALLINT CHECK (winning_number BETWEEN 0 AND 9),
  winning_color VARCHAR(16) CHECK (winning_color IN ('GREEN', 'RED', 'VIOLET')),
  starts_at TIMESTAMPTZ NOT NULL,
  locks_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_game_rounds_status_created
  ON game_rounds (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_game_rounds_ends_at
  ON game_rounds (ends_at DESC);

CREATE TABLE IF NOT EXISTS bets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES game_rounds(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  color VARCHAR(16) NOT NULL CHECK (color IN ('GREEN', 'RED', 'VIOLET')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 10 AND amount <= 1000),
  rank_tier_at_bet VARCHAR(16) NOT NULL CHECK (rank_tier_at_bet IN ('BRONZE', 'SILVER', 'GOLD')),
  multiplier NUMERIC(5, 2) NOT NULL,
  potential_payout NUMERIC(14, 2) NOT NULL,
  actual_payout NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'WON', 'LOST')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_bets_round_id ON bets (round_id);
CREATE INDEX IF NOT EXISTS idx_bets_user_created ON bets (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  type VARCHAR(24) NOT NULL CHECK (type IN ('DEPOSIT', 'BET_PLACED', 'ROUND_WIN', 'WITHDRAWAL', 'WELCOME_BONUS')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  direction VARCHAR(10) NOT NULL CHECK (direction IN ('CREDIT', 'DEBIT')),
  balance_before NUMERIC(14, 2) NOT NULL,
  balance_after NUMERIC(14, 2) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'PENDING', 'FAILED')),
  reference_id VARCHAR(128),
  upi_id VARCHAR(100),
  description TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_user_created
  ON wallet_transactions (user_id, created_at DESC);

-- Enforce append-only immutability on wallet_transactions
CREATE OR REPLACE FUNCTION prevent_wallet_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'wallet_transactions is an immutable ledger and cannot be updated or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_wallet_transactions_immutable ON wallet_transactions;
CREATE TRIGGER trg_wallet_transactions_immutable
  BEFORE UPDATE OR DELETE ON wallet_transactions
  FOR EACH ROW
  EXECUTE FUNCTION prevent_wallet_ledger_mutation();
