# Color2Win

Real-time, mobile-first color prediction gaming platform with rank-based multipliers, provably fair 60-second rounds, and ACID PostgreSQL wallet operations.

## Tech Stack
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Lucide Icons, Socket.io-client (`max-width: 480px` dark-mode UI)
- **Backend:** Node.js, Express, Socket.io, Zod, JWT
- **Database:** PostgreSQL (`pg`) with explicit ACID transactions (`BEGIN`/`COMMIT`/`ROLLBACK`) and row-level locking (`SELECT ... FOR UPDATE` / `FOR SHARE`) plus an append-only immutable `wallet_transactions` ledger

## Architecture (Strict 4 Screens)
1. **Unified Signup & Login Screen:** Mobile OTP (`+91`) with 6-digit auto-focus input, resend countdown, automatic account creation (`BRONZE` rank), and local console OTP logger.
2. **Main Game Screen (Home):** Live 60s countdown timer, 15s lockout overlay (`Calculating Result...`), SHA-256 `serverSeedHash`, Green/Violet/Red betting panel with bottom-sheet investment modal (`₹10–₹1,000`), Live Rankings, and Round History with browser WebCrypto Seed Verification.
3. **Wallet Screen:** Total Available Balance, Withdrawable Winnings, Total Won, Simulated UPI Deposit checkout, Pending UPI Withdrawal, and immutable Transaction Ledger.
4. **Settings Screen:** Profile & Rank progress bar, Rank Multiplier rules (`Bronze 1.8x`, `Silver 1.95x`, `Gold 2.1x`, `Violet 4.5x`), Sound/Animation toggles, Provably Fair Guide, Responsible Gaming modal, and Logout.

## Quick Start

1. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```

2. **Start PostgreSQL (via Docker Compose or your local Postgres instance):**
   ```bash
   docker compose up -d postgres
   ```

3. **Install dependencies and run database migrations:**
   ```bash
   npm install
   npm run db:migrate
   ```

4. **Start backend & frontend in development mode:**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API + Socket.io: `http://localhost:4000`

5. **Run build & unit tests:**
   ```bash
   npm run build
   npm test
   ```
