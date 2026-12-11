import type { ColorChoice } from '../types';

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyRoundCryptographically(params: {
  serverSeed: string;
  serverSeedHash: string;
  roundCode: string;
  expectedColor: ColorChoice;
  expectedNumber: number;
}): Promise<{
  computedSeedHash: string;
  seedHashMatches: boolean;
  computedHmac: string;
  computedNumber: number;
  computedColor: ColorChoice;
  outcomeMatches: boolean;
}> {
  const encoder = new TextEncoder();

  // 1. Verify SHA-256(serverSeed) === serverSeedHash
  const seedDigest = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(params.serverSeed),
  );
  const computedSeedHash = toHex(seedDigest);
  const seedHashMatches =
    computedSeedHash.toLowerCase() === params.serverSeedHash.toLowerCase();

  // 2. Verify HMAC-SHA256(serverSeed, roundCode) -> digit 0..9 -> color
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(params.serverSeed),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    hmacKey,
    encoder.encode(params.roundCode),
  );
  const computedHmac = toHex(signature);
  const sample = parseInt(computedHmac.slice(0, 8), 16);
  const computedNumber = sample % 10;

  let computedColor: ColorChoice;
  if (computedNumber === 0 || computedNumber === 5) {
    computedColor = 'VIOLET';
  } else if (computedNumber % 2 === 0) {
    computedColor = 'RED';
  } else {
    computedColor = 'GREEN';
  }

  const outcomeMatches =
    seedHashMatches &&
    computedNumber === params.expectedNumber &&
    computedColor === params.expectedColor;

  return {
    computedSeedHash,
    seedHashMatches,
    computedHmac,
    computedNumber,
    computedColor,
    outcomeMatches,
  };
}
