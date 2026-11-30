# Usage, billing and release decision

**Incremental spending authorized across the portfolio is ₹0.** On 30 November 2026 the Forge CLI recognized the owner and the existing Developer Space. Creating a second app required agreeing to pay for usage above the free allowance for apps added to that space. Registration stopped at this prompt. Roundtrip has zero hosted invocations and no production usage sample. A public install cannot be approved from a local projection.

The Developer Console showed Revisit as the space's sole app, with USD 0 actual and USD 0 forecast. The recorded month-to-date usage was 53.06725 GB-seconds, 0.000028 GB of KVS reads, 0.000002 GB of KVS writes and 0.000004 GB of logs. Figures can lag by an hour. Each app has its own monthly allowance across all ordinary installations and environments. Overage charges flow to the developer's shared space invoice. Nonpayment can affect other apps in that space. Product subscriptions are billed separately. [Forge pricing](https://developer.atlassian.com/platform/forge/forge-platform-pricing/) · [Space billing](https://developer.atlassian.com/platform/forge/developer-space/billing-for-developer-spaces/) · [Usage dashboard](https://developer.atlassian.com/platform/forge/monitor-usage-metrics/)

The personal site's subscription screen showed a USD 0 next bill estimate on 28 December for Jira, Confluence and Service Collection, with a payment-method warning. The separate Codegeist demo site was active in the authenticated Forge CLI and expires on 28 February 2027, after judging. Its organization showed “Create your first sandbox”. The demo site can host both projects. Atlassian separately exempts Forge usage on up to the first five qualifying sandboxes attached to each production site with the app installed. The estimates below assume ordinary metered installations. [Demo site lifecycle](https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/) · [Forge pricing](https://developer.atlassian.com/platform/forge/forge-platform-pricing/)

The **Forge App Hosting Revisit** subscription showed a payment-method banner and a **1 December 2026** next bill estimate of **USD 0.00**. On 30 November the Developer Space showed USD 0 actual and forecast, the app had used 54.2035 of 200,000 GB-seconds, and both billing accounts showed empty invoice histories. Atlassian bills the prior month's usage on the first. Its policy permits card-free operation within the free allowances with no outstanding balance. A developer-community answer addresses this same banner. Overages remain payable and unpaid overages can eventually affect the whole space. [Developer Space billing](https://developer.atlassian.com/platform/forge/developer-space/billing-for-developer-spaces/#what-happens-if-you-don-t-add-a-payment-method-) · [Answer about the zero-dollar banner](https://community.developer.atlassian.com/t/forge-app-hosting-shows-payment-details-needed-before-nov-1-with-a-0-estimate-will-free-tier-apps-be-deactivated/103557)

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

### Judging with 10, 20 or 30 active users

Assume one ordinary site per user, ten walkthroughs per app per user in a 30-day month, and no sandbox exemption. Each Roundtrip walkthrough adds 20 portal views and three agent opens to the measured workflow. Each Revisit site also processes 50 unrelated Confluence edits per day. Revisit uses the five-invocation walkthrough in its verification record, 19 reads and three writes of 2 KB each, plus one 1 KB read per unrelated edit. Each app receives its own monthly 200,000 GB-s compute, 100 MB reads, 100 MB writes and 1,000 MB logs allowance. MB here is decimal.

| Monthly users | Revisit compute GB-s | Revisit read / write / log MB | Roundtrip compute GB-s | Roundtrip read / write / log MB | Total estimated Forge overage |
| ------------: | -------------------: | ----------------------------: | ---------------------: | ------------------------------: | ----------------------------: |
|            10 |                4,375 |            18.8 / 0.60 / 15.5 |                  1,200 |              4.46 / 0.41 / 3.99 |                            ₹0 |
|            20 |                8,750 |            37.6 / 1.20 / 31.0 |                  2,400 |              8.93 / 0.83 / 7.99 |                            ₹0 |
|            30 |               13,125 |            56.4 / 1.80 / 46.5 |                  3,600 |            13.39 / 1.24 / 11.98 |                            ₹0 |

The projection covers developer-paid hosting. Customer subscriptions depend on each site's plan and seats. Both workflows use zero model tokens. The same number of users can generate different charges. At 30 separate sites with 200 unrelated edits per site per day, Revisit would read 191.4 MB. At USD 0.055 per additional GB this gives roughly USD 0.005 of modeled overage before tax and invoice rounding. [Meter rates](https://developer.atlassian.com/platform/forge/forge-platform-pricing/)

## Controls and response

- Each installation shares a 60-batch UTC monthly allowance across scans, fresh case timelines, reviews, publication checks and sample attempts. Server-side transactional reservation prevents parallel requests from exceeding it. A failed batch may consume a slot. Month counters expire after 40 days. No user action starts an unbounded history scan.
- Read only the selected project/page and bounded fields. Each scan has an exact UTC cutoff, Jira pagination, limited comments and policy versions, revalidation and source fingerprints. The workspace has a 48 KB limit. Idempotent operation keys and sample receipts handle retries. Portal/agent opens and ordinary reads still incur provider usage. Installation caps cannot impose a portfolio-wide spending ceiling.
- Before any authorized release, check **Developer Console → Developer Space → Usage and charges** for both apps and the current forecast. Check billing administrators and contributors actually receive usage notifications. Atlassian documents automatic notifications at 50%, 75%, 90% and 100% under its billing conditions. Native email delivery is untested, and the account showed no native monetary threshold setting. A guaranteed global cutoff at zero has not been established. [Usage alerts](https://developer.atlassian.com/platform/forge/usage-alerts/)
- On unexpected usage or any nonzero forecast, stop new sharing in Developer Console. Existing installs can still run. For an authorized deployed environment, set `forge variables set --environment production ROUNDTRIP_PAUSED 1`, redeploy that environment and verify a scan reports the pause. This stops costly batch paths. Ordinary portal opens, probe traffic and provider logging can still accrue. Contact the authorized installation admins to disable or uninstall if continuing usage threatens the budget. Recheck the dashboard after the reporting delay. [Forge variables](https://developer.atlassian.com/platform/forge/cli-reference/variables-set/) · [Distribution controls](https://developer.atlassian.com/platform/forge/distribute-your-apps/)

The demo site's verified lifetime covers judging and the zero-dollar Forge banner alone does not put hosting at risk. Registering Roundtrip still requires accepting liability for usage above the free allowances. A hard spending ceiling at ₹0 has not been established.
