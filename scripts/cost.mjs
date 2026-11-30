import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const profiling = spawnSync(
  process.execPath,
  [
    "node_modules/vitest/vitest.mjs",
    "run",
    "--root",
    ".",
    "test/resolvers.test.ts",
    "-t",
    "runs empty install",
  ],
  { stdio: "inherit", env: { ...process.env, ROUNDTRIP_PROFILE: "1" } },
);
if (profiling.status !== 0) process.exit(profiling.status ?? 1);
const p = JSON.parse(readFileSync(".scratch/profile.json", "utf8"));
// Decimal GB for planning. Reconcile with provider metering before distribution.
const gb = 1e9,
  memory = 0.25,
  inrPerUsd = 90;
const allowances = { compute: 200000, reads: 0.1, writes: 0.1, logs: 1 };
const rates = { compute: 0.000025, reads: 0.055, writes: 1.09, logs: 1.005 };
const scenarios = [
  ["Development and demo", 12, 100, 20],
  ["Ten judges", 10, 200, 30],
  ...[10, 20, 30].map((users) => {
    const workflows = users * 10;
    return [
      `${users} monthly active users`,
      workflows,
      workflows * 20,
      workflows * 3,
    ];
  }),
  ["100 busy installations", 800, 500000, 50000],
];
const result = scenarios.map(([scenario, loops, portal, agent]) => {
  const n = p.calls * loops + portal + agent;
  // Two seconds per general call, half a second per portal load. Include
  // 1 KB per invocation of provider/error logs even though app code logs nothing.
  const usage = {
    compute: memory * ((loops * p.calls + agent) * 2 + portal * 0.5),
    reads:
      (p.reads * loops +
        portal * 1024 +
        agent * Math.max(2048, p.byAction.agent.reads)) /
      gb,
    writes: (p.writes * loops) / gb,
    logs: (n * 1024) / gb,
  };
  const charges = Object.fromEntries(
    Object.keys(rates).map((k) => [
      k,
      Math.max(0, usage[k] - allowances[k]) * rates[k],
    ]),
  );
  const usd = Object.values(charges).reduce((a, b) => a + b, 0);
  return {
    scenario,
    loops,
    portal,
    agent,
    invocations: n,
    usage,
    allowanceRemaining: Object.fromEntries(
      Object.keys(rates).map((k) => [k, allowances[k] - usage[k]]),
    ),
    charges,
    usd,
    inr: usd * inrPerUsd,
  };
});
console.log(
  JSON.stringify(
    { localFixture: p, forgeMemoryMB: 256, inrPerUsd, scenarios: result },
    null,
    2,
  ),
);
