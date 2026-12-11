import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  calculateRankTier,
  computeRoundOutcome,
  generateServerSeed,
  getMultiplier,
  hashServerSeed,
  MAX_BET_AMOUNT,
  MIN_BET_AMOUNT,
  roundCurrency,
} from '../src/domain/gameRules.js';
import { normalizeIndianMobile } from '../src/services/authService.js';

test('calculateRankTier maps win streaks to BRONZE, SILVER, GOLD', () => {
  assert.equal(calculateRankTier(0), 'BRONZE');
  assert.equal(calculateRankTier(1), 'BRONZE');
  assert.equal(calculateRankTier(2), 'BRONZE');
  assert.equal(calculateRankTier(3), 'SILVER');
  assert.equal(calculateRankTier(4), 'SILVER');
  assert.equal(calculateRankTier(5), 'GOLD');
  assert.equal(calculateRankTier(12), 'GOLD');
});

test('getMultiplier returns rank-based payouts and constant 4.5x for Violet', () => {
  assert.equal(getMultiplier('BRONZE', 'GREEN'), 1.8);
  assert.equal(getMultiplier('BRONZE', 'RED'), 1.8);
  assert.equal(getMultiplier('BRONZE', 'VIOLET'), 4.5);

  assert.equal(getMultiplier('SILVER', 'GREEN'), 1.95);
  assert.equal(getMultiplier('SILVER', 'RED'), 1.95);
  assert.equal(getMultiplier('SILVER', 'VIOLET'), 4.5);

  assert.equal(getMultiplier('GOLD', 'GREEN'), 2.1);
  assert.equal(getMultiplier('GOLD', 'RED'), 2.1);
  assert.equal(getMultiplier('GOLD', 'VIOLET'), 4.5);
});

test('computeRoundOutcome is deterministic and follows 0/5=VIOLET, even=RED, odd=GREEN', () => {
  const seed = generateServerSeed();
  assert.equal(seed.length, 64);

  const hash = hashServerSeed(seed);
  const expectedHash = crypto.createHash('sha256').update(seed).digest('hex');
  assert.equal(hash, expectedHash);

  const seenColors = new Set<string>();
  for (let i = 1; i <= 50; i++) {
    const roundCode = `20261211${String(i).padStart(3, '0')}`;
    const first = computeRoundOutcome(seed, roundCode);
    const second = computeRoundOutcome(seed, roundCode);

    assert.deepEqual(first, second);
    assert.ok(first.winningNumber >= 0 && first.winningNumber <= 9);

    if (first.winningNumber === 0 || first.winningNumber === 5) {
      assert.equal(first.winningColor, 'VIOLET');
    } else if (first.winningNumber % 2 === 0) {
      assert.equal(first.winningColor, 'RED');
    } else {
      assert.equal(first.winningColor, 'GREEN');
    }
    seenColors.add(first.winningColor);
  }

  assert.equal(seenColors.size, 3);
});

test('normalizeIndianMobile accepts valid 10-digit and +91 formats and rejects invalid', () => {
  assert.equal(normalizeIndianMobile('9876543210'), '+919876543210');
  assert.equal(normalizeIndianMobile('+91 98765 43210'), '+919876543210');
  assert.equal(normalizeIndianMobile('09876543210'), '+919876543210');

  assert.throws(() => normalizeIndianMobile('1234567890'));
  assert.throws(() => normalizeIndianMobile('98765'));
});

test('betting limits and currency rounding invariants hold', () => {
  assert.equal(MIN_BET_AMOUNT, 10);
  assert.equal(MAX_BET_AMOUNT, 1000);
  assert.equal(roundCurrency(100 * 1.95), 195);
  assert.equal(roundCurrency(33 * 1.95), 64.35);
});
