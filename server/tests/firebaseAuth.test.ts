import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config.js';
import { resolveFirebaseServiceAccount } from '../src/lib/firebaseAdmin.js';
import { SlidingWindowLimiter } from '../src/middleware/rateLimit.js';

test('SlidingWindowLimiter enforces max requests per window and resets after expiry', () => {
  const limiter = new SlidingWindowLimiter(15 * 60 * 1000, 5);
  const start = 1_700_000_000_000;

  for (let i = 0; i < 5; i++) {
    const res = limiter.consume('127.0.0.1', start + i * 1000);
    assert.equal(res.allowed, true);
  }

  const blocked = limiter.consume('127.0.0.1', start + 6000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);

  const afterWindow = limiter.consume(
    '127.0.0.1',
    start + 15 * 60 * 1000 + 1,
  );
  assert.equal(afterWindow.allowed, true);
});

test('resolveFirebaseServiceAccount parses JSON env or individual credentials', () => {
  const original = { ...config.firebase };
  try {
    config.firebase.serviceAccountJson = '';
    config.firebase.projectId = '';
    config.firebase.clientEmail = '';
    config.firebase.privateKey = '';
    assert.equal(resolveFirebaseServiceAccount(), null);

    config.firebase.serviceAccountJson = JSON.stringify({
      project_id: 'color2win-test',
      client_email: 'firebase@color2win-test.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n',
    });

    const fromJson = resolveFirebaseServiceAccount();
    assert.equal(fromJson?.projectId, 'color2win-test');
    assert.equal(
      fromJson?.clientEmail,
      'firebase@color2win-test.iam.gserviceaccount.com',
    );
    assert.ok(fromJson?.privateKey?.includes('\nABC\n'));
  } finally {
    Object.assign(config.firebase, original);
  }
});
