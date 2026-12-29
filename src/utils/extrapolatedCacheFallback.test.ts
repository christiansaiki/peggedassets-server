// Run with: npx ts-node --transpile-only src/utils/extrapolatedCacheFallback.test.ts
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getClosestSnapshotForChain } from './extrapolatedCacheFallback';

function mockCache(t: TestContext, data: unknown) {
  t.mock.method(fs, 'existsSync', () => true);
  t.mock.method(fs, 'readFileSync', () => JSON.stringify(data));
}

const balance = (amount: number) => ({ tokens: [{ date: 100, circulating: { peggedUSD: amount } }] });
const chainBalances = {
  Avalanche: balance(1),
  Gnosis: balance(2),
  'OP Mainnet': balance(3),
  Ethereum: balance(4),
};

for (const [chain, label] of [
  ['avax', 'Avalanche'],
  ['xdai', 'Gnosis'],
  ['optimism', 'OP Mainnet'],
  ['ethereum', 'Ethereum'],
] as const) {
  test(`${chain} recovers only its own ${label} snapshot`, async (t) => {
    mockCache(t, { chainBalances });
    assert.deepEqual(await getClosestSnapshotForChain('1', chain, 100, 10), {
      snapshot: chainBalances[label].tokens[0], timestamp: 100,
    });
  });
}

test('normalized adapter keys take priority over display labels', async (t) => {
  mockCache(t, { chainBalances: { ...chainBalances, 'AV-AX': balance(5) } });
  const result = await getClosestSnapshotForChain('1', 'avax');
  assert.deepEqual(result?.snapshot, balance(5).tokens[0]);
});

test('unknown chains and non-exact display labels do not match', async (t) => {
  mockCache(t, { chainBalances: { Ethereum: balance(1), 'OP-Mainnet': balance(2) } });
  assert.equal(await getClosestSnapshotForChain('1', 'unknown'), null);
  assert.equal(await getClosestSnapshotForChain('1', 'optimism'), null);
});

test('display labels respect the inclusive lookback limit', async (t) => {
  mockCache(t, { chainBalances });
  assert.equal((await getClosestSnapshotForChain('1', 'avax', 110, 10))?.timestamp, 100);
  assert.equal(await getClosestSnapshotForChain('1', 'avax', 111, 10), null);
});
