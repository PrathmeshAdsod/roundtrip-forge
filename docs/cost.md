# Usage, billing and release decision

**Incremental spending authorized across the portfolio is ₹0.** On 30 November 2026 the Forge CLI recognized the owner and the existing Developer Space. Creating a second app required agreeing to pay for usage above the free allowance for apps added to that space. Registration stopped at this prompt. Roundtrip has zero hosted invocations and no production usage sample. A public install cannot be approved from a local projection.

The Developer Console showed Revisit as the space's sole app, with USD 0 actual and USD 0 forecast. The recorded month-to-date usage was 53.06725 GB-seconds, 0.000028 GB of KVS reads, 0.000002 GB of KVS writes and 0.000004 GB of logs. Figures can lag by an hour. Each app has its own monthly allowance across all ordinary installations and environments. Overage charges flow to the developer's shared space invoice. Nonpayment can affect other apps in that space. Product subscriptions are billed separately. [Forge pricing](https://developer.atlassian.com/platform/forge/forge-platform-pricing/) · [Space billing](https://developer.atlassian.com/platform/forge/developer-space/billing-for-developer-spaces/) · [Usage dashboard](https://developer.atlassian.com/platform/forge/monitor-usage-metrics/)

The development site's subscription screen showed USD 0 next bill on 28 December for Jira, Confluence and Service Collection. It also warned of deactivation unless a payment method was supplied by that date. Continued site availability during January–February judging is unverified.

The separate billing account linked directly from the Developer Space cost dashboard showed **Forge App Hosting Revisit** renewing on **1 December 2026** with a USD 0.00 estimate. Its own subscription detail warned of deactivation without payment details by that date. The owner was listed as both billing admin and customer contact. This earlier warning affects the assessment of hosting availability even while the displayed charge and forecast are zero.

## Local measurement

Run `npm run cost`. One instrumented resolver workflow covers empty setup, configuration, discovery/replay, review, publication and retry, two portal types, agent read, outcomes, seeding and retry, rollback and retry. The 30 November sample produced:

| Quantity                                                                     |   Measured locally |
| ---------------------------------------------------------------------------- | -----------------: |
| Resolver dispatches                                                          |                 16 |
| Sum of handler wall-clock durations                                          |            36.0 ms |
| KVS data read / written                                                      | 18,007 B / 4,125 B |
| In-process Jira/JSM/Confluence adapter exchanges                             |                 96 |
| Adapter request path plus body / response JSON                               | 5,652 B / 12,376 B |
| App log writes / background events / external inference calls / model tokens |      0 / 0 / 0 / 0 |

The runtime configuration requests 256 MB. The fixture measures JSON data sizes and models an unsuccessful KVS read as 1 KB. It excludes transport headers, provider overhead and cold starts. Vite reports the static asset sizes during build. Real native browser traffic for lab creation was outside the app. Local timings cannot predict hosted latency. The script prints a per-action breakdown and allowance headroom for each scenario.

## Monthly model

Apply `max(0, usage − allowance) × unit price` independently to each capability. Prices reviewed 30 November 2026. Compute includes 200,000 GB-seconds then USD 0.000025 per GB-second. KVS includes 0.1 GB each of reads and writes then USD 0.055 and USD 1.090 per GB respectively. Logs include 1 GB then USD 1.005 per GB. The published standard tariff lists no separate charge for ordinary installation, static delivery, routine product REST calls or network transfer. KVS is costed by read/write volume. Product quotas and rate limits still apply. This architecture uses no SQL, Object Store, Forge LLM, containers or external paid providers. [Official pricing and estimator](https://developer.atlassian.com/platform/forge/forge-platform-pricing/)

| Scenario               | Workflows / additional portal loads / agent opens | Invocations | Compute GB-s | KVS read GB | KVS write GB |     Logs GB |          USD / INR |
| ---------------------- | ------------------------------------------------: | ----------: | -----------: | ----------: | -----------: | ----------: | -----------------: |
| Development and demo   |                                     12 / 100 / 20 |         312 |        118.5 | 0.000359444 |   0.00004950 | 0.000319488 |              0 / 0 |
| Ten judges             |                                     10 / 200 / 30 |         390 |          120 | 0.000446310 |   0.00004125 | 0.000399360 |              0 / 0 |
| 100 busy installations |                            800 / 500,000 / 50,000 |     562,800 |       93,900 | 0.628805600 |   0.00330000 | 0.576307200 | 0.029084308 / 2.62 |

Assumptions are decimal GB, 0.25 GB memory, two seconds for a general or agent invocation, half a second per portal load, 1 KB of modeled platform/error logs per invocation and INR 90 per USD. Extra portal loads are budgeted a 1 KB read and extra agent opens at least 2 KB. Real historic pages can cost more than the small fixture. The stress scenario exceeds the read allowance by 0.5288056 GB. The other three capabilities each contribute USD 0 in that scenario. Duplicate operation attempts are included in each workflow. The application has no event delivery or scheduled replays.

If the development and judging scenarios fall in one month, the model leaves 199,761.5 GB-s of compute, 0.099194246 GB of reads, 0.09990925 GB of writes and 0.999281152 GB of logs. An installing customer's license, Rovo allowance or sandbox eligibility cannot be assumed to offset the developer's costs. No Gemini key or separate cloud billing project is needed.

## Controls and response

- Each installation shares a 60-batch UTC monthly allowance across scans, fresh case timelines, reviews, publication checks and sample attempts. Server-side transactional reservation prevents parallel requests from exceeding it. A failed batch may consume a slot. Month counters expire after 40 days. No user action starts an unbounded history scan.
- Read only the selected project/page and bounded fields. Each scan has an exact UTC cutoff, Jira pagination, limited comments and policy versions, revalidation and source fingerprints. The workspace has a 48 KB limit. Idempotent operation keys and sample receipts handle retries. Portal/agent opens and ordinary reads still incur provider usage. Installation caps cannot impose a portfolio-wide spending ceiling.
- Before any authorized release, check **Developer Console → Developer Space → Usage and charges** for both apps and the current forecast. Check billing administrators and contributors actually receive usage notifications. Atlassian documents automatic notifications at 50%, 75%, 90% and 100% under its billing conditions. Native email delivery is untested, and the account showed no native monetary threshold setting. A guaranteed global cutoff at zero has not been established. [Usage alerts](https://developer.atlassian.com/platform/forge/usage-alerts/)
- On unexpected usage or any nonzero forecast, stop new sharing in Developer Console. Existing installs can still run. For an authorized deployed environment, set `forge variables set --environment production ROUNDTRIP_PAUSED 1`, redeploy that environment and verify a scan reports the pause. This stops costly batch paths. Ordinary portal opens, probe traffic and provider logging can still accrue. Contact the authorized installation admins to disable or uninstall if continuing usage threatens the budget. Recheck the dashboard after the reporting delay. [Forge variables](https://developer.atlassian.com/platform/forge/cli-reference/variables-set/) · [Distribution controls](https://developer.atlassian.com/platform/forge/distribute-your-apps/)

The owner also configured an hourly personal Codex monitor outside this app. It reads the shared Forge space dashboard and emails the owner once per billing month at the first positive actual charge, at approximately INR 100 and INR 200, and at the first positive forecast. The rupee thresholds use the latest published ECB reference cross-rate. The initial live reading was USD 0 for both values. Eight local calculation checks passed. Scheduled delivery requires the desktop runner, an authenticated billing session and connected email. Readings can lag and the dashboard rounds displayed amounts. Development-site product subscriptions are outside these Forge thresholds. [ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)

To release under the present authorization, the owner needs a verified Atlassian arrangement that permits registration and independent judging without accepting overage liability, and product access lasting through judging. The observed CLI prompt and both subscription warnings leave those conditions open.
