# Roundtrip

A procurement manager sees four requests asking for a delivery location. One employee supplied it after the question, another supplied it beforehand, a software license needed no delivery, and a fourth employee named two possible docks. Adding a required field to every purchase would treat all four alike. Roundtrip reconstructs those decisions from Jira Service Management and Confluence so a manager can change what the next employee or agent sees.

**Release status, 30 November 2026.** The source builds locally. Five completed fictional work items and two policy pages were exercised on Atlassian Cloud. Forge registration stopped at the Developer Space excess-usage agreement under the owner's ₹0 authorization. A Roundtrip app ID, deployment and judge installation link are pending. This repository is private.

## Use on an installed site

These instructions describe the implemented workflow. Independent installation and host verification are pending.

1. A site admin opens the Roundtrip production distribution link, selects their own site with Jira Service Management Cloud and Confluence Cloud, installs in Jira and connects Confluence on that same site. Both products are needed for a policy-backed workflow. The app uses Atlassian identity. Customers need no API key or developer checkout. [Forge app compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/) · [Sharing an app](https://developer.atlassian.com/platform/forge/distribute-your-apps/)
2. A manager opens **Roundtrip** inside the service project they administer. In **Setup**, select the history window, completed or all requests, and the request types to inspect. Name an information concept, enter question aliases on separate lines, select the types that require the information, and write the question the employee would see. Search for a published Confluence page by its exact title, select it and copy the applicable passage. Set a later effective date if the policy specifies one. A known Jira text field or native Forms field key is optional.
3. **Evidence** scans one page on demand. Open a group and a case, compare the public question with earlier events and the policy revision, then record the basis for confirming the agent role, original request type and intake sources. Mark a necessary clarification or dismiss an unrelated match. Split or merge aliases in Setup when the grouping needs correction. Saving changed setup invalidates earlier reviews.
4. **Improvement Studio** compares asking all selected types, asking required types, reusing a verified value for the agent, and suppressing the app prompt. Edit the wording and exclusions, save the draft, review each type’s preview and publish. Publication re-reads the evidence. One intervention serves a desk at a time.
5. A signed-in requester opens the selected type in the JSM portal. The app-owned control submits its optional answer and version with the request. The agent opens **Roundtrip context** on the resulting Jira issue. Open **Outcomes** and scan the relevant pages to inspect versioned markers, reviewed questions, channels and denominators. Rollback withdraws the first intervention or restores the prior wording and conditions under a new version.

The optional loader appears in Setup only for a dedicated desk named `Roundtrip … Lab`. Each button creates a fictional request and public comment(s) as the current admin/agent. Select **Open and completed requests** to inspect fresh examples or complete them in Jira. A pending creation receipt prevents accidental duplicate writes after an uncertain response. Ordinary service projects use their existing requests. [Judge walkthrough and recording script](docs/judging.md)

## Sources and access

| Surface                  | Who can use it                                                                       | What it can access                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Manager project page     | A project administrator with browse permission and access to the selected policies   | Service desk catalog, visible request history, policy revisions, editable setup and versioned interventions |
| Request creation         | Signed-in user with access to the request type, including supported portal customers | Approved question and display decision for this type, rule version and their own input                      |
| Agent issue panel        | A service agent who can browse the issue                                             | Its submitted property and, for a reuse rule, a verified current source in the same request                 |
| Optional sample creation | Both manager and service-agent permissions                                           | Selected example type on the dedicated lab desk                                                             |

Interactive REST reads use Forge `asUser()`. Each resolver checks its module and current account, discovers the desk from the execution context, and checks product access. The portal projection carries only approved customer-facing fields. Internal comment bodies are excluded from analysis. Revoked or deleted policy access gives the manager a recovery view to withdraw the rule and clear the affected desk configuration. Source permissions and the host environment still require real multi-account release tests. [Forge context security](https://developer.atlassian.com/platform/forge/app-context-security/) · [Customer access](https://developer.atlassian.com/platform/forge/access-to-forge-apps-for-unlicensed-users/)

Question detection uses normalized phrases and question/request wording. Historical evidence supports explicit public `label: value` statements by the requester and reversible changes to mapped Jira string fields. Policy evidence uses version timestamps and an exact passage in plain Confluence storage text. A current Forms answer can supply agent context. Incomplete history, an edited answer, conflicting values or an unconfirmed role can leave the result inconclusive. An editable Jira property is an observation when read, with limited provenance. Email and API channels have separate coverage. The app controls its own portal panel and cannot inspect other unsaved form controls. [JSM request API](https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-request/) · [Portal property panel](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-service-management-portal-request-create-property-panel/) · [Confluence pages](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/) · [Forms on issue](https://developer.atlassian.com/cloud/forms/rest/api-group-forms-on-issue/)

## Architecture and limits

- `src/platform.ts` reads JSM requests, Jira comments, change histories, issue properties, optional native Forms and Confluence revisions. `src/evidence.ts` reconstructs each question, orders groups by distinct requests then actionable cases, and evaluates alternatives. `src/model.ts` defines the typed rule and shared action used by preview, replay and the portal.
- `src/index.ts` authorizes requests, checks freshness, resolves conflicts and publishes. `src/store.ts` uses installation-scoped KVS with a conditional transaction for manager state and the small portal projection. Saved state includes configuration, up to five prior drafts, reviewed interpretations indexed by source hashes, current/prior approvals and counters. Raw conversations and full pages stay in Atlassian.
- `ui/` implements the manager, requester and agent Custom UI. `src/sample.ts` handles opt-in fictional examples. The app has no external model, egress, scheduled jobs, polling, SQL or object storage.
- Up to five concepts, sixteen aliases and sixteen request types per concept. History is bounded to 1–90 days by creation time. Each scan inspects up to four issues, fifty comments, one hundred change groups and four consecutive policy revisions per page source. Current Forms reuse checks up to three submitted, customer-visible forms. Coverage limits are surfaced as uncertainty.
- Replays and measurements report one page at a time. Counts distinguish distinct requests and question occurrences. New open requests can enter the follow-up cohort immediately. Source rechecks can change historical classifications. The manager can review up to 64 source fingerprints per desk. The monthly analysis cap is shared across the installation. [Cost model and operating limits](docs/cost.md)

## Development

Use Node 24.22.3 or a compatible runtime supported by Forge CLI 16.0.0. The checked-in lockfile installs the app toolchain. In a shell with that Node on its PATH, run:

```sh
npm ci
npm run check
npm audit
npm run cost
```

`check` runs lint, TypeScript, Vitest and the production Custom UI build. The integration suite dispatches actual Forge resolver definitions against in-process product and storage transports. `cost` runs an instrumented representative workflow. `dist/` and local diagnostic output are excluded from version control.

The owner must first establish an authorized Developer Space arrangement for this distinct app. The maintainer sequence is `forge whoami`, `forge register Roundtrip` in that space, then `forge lint`, `npm run build` and `forge deploy --environment production`. Generate the official production installation link in Developer Console once distribution is authorized. Never reuse another app’s ID. [Verification record](docs/verification.md) · [Forge getting started](https://developer.atlassian.com/platform/forge/getting-started/)
