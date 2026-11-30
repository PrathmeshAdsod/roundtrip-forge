# Verification on 30 November 2026

## Native Cloud evidence

Two restricted service projects and two published Confluence policies were created for this exercise on the owner's personal development site. The requests below contain fictional purchases or repairs. Every row has a real portal submission, native public comment and Jira issue. Each was moved through the native workflow to **Done**. Jira returned a null resolution date for all five, so these histories support completion by status category and cannot support a resolution-time statistic.

The procurement policy was published at 11:05:30 UTC, before the four questions. It requires a location for physical purchases and exempts software licenses. The facilities policy was published at 11:39:02 UTC and requires a building identifier for on-site repairs. Both were revision 1. JSM request and comment records were checked against Jira comment creation/update times, changelog and native channel. The same signed-in account operated both interfaces. Its agent role and the original types were manually confirmed from the witnessed actions. Account equality was retained when the dated values were transcribed for the local evaluator.

| Request                       | Question or prior source                                                                             | Local conclusion from native evidence |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------- |
| RPL-2, physical cabinet       | Public question 10001 at 11:25:36 UTC. Requester supplied Fictional Dock Alder in 10005 at 11:28:18. | Missing at question time              |
| RPL-3, software license       | Public question 10002 asks for a delivery address. The selected policy exempts this type.            | Unnecessary                           |
| RPL-4, physical display stand | Public answer 10003 names Fictional Dock Cedar at 11:27:17. Question 10004 follows at 11:27:25.      | Already available                     |
| RPL-5, physical work surface  | Public comment 10006 names two possible docks. Question 10007 follows.                               | Inconclusive                          |
| RFL-1, on-site repair         | Public question 10008 asks which building identifier applies. The original intake had no identifier. | Missing at question time              |

An earlier procurement request used a different, generic type. It was excluded from the four-request cohort. The Facilities example used a different project, vocabulary, policy and type mapping on the same site. No app event or paid inference was used to create these outcomes.

### Historical replay

Four procurement requests, four detected question occurrences. The engine suggested reusing available information because one occurrence had a verified earlier answer, which tied the direct coverage of the other two scoped actions and added no employee prompts. The manager can choose differently. A targeted question would address the missing cabinet location while still prompting the employee who had already supplied the display stand's dock.

| Intervention                 | Missing potentially addressed | Prior answer reused | Irrelevant question left unprompted | Extra requester prompts | Unchanged occurrences | Inconclusive |
| ---------------------------- | ----------------------------: | ------------------: | ----------------------------------: | ----------------------: | --------------------: | -----------: |
| Ask every selected type      |                             1 |                   0 |                                   0 |                       3 |                     2 |            1 |
| Ask required types           |                             1 |                   0 |                                   1 |                       2 |                     1 |            1 |
| Show verified value to agent |                             0 |                   1 |                                   1 |                       0 |                     1 |            1 |
| Suppress app prompt          |                             0 |                   0 |                                   1 |                       0 |                     2 |            1 |

Extra prompts count distinct requests receiving a prompt without an evidenced missing case, including unknowns. Other outcome columns count occurrences. The four authored cases illustrate different decisions. Customer adoption, avoided questions, time saved and post-publication results are unmeasured.

## Local tests and browser checks

- A clean lockfile install, lint, strict TypeScript check, all 46 Vitest tests and production UI compilation passed. The npm dependency audit reported zero known vulnerabilities. Tests exercise real rule logic, source parsers, resolver dispatch and optimistic concurrency with in-process HTTP and KVS transports. They cover empty setup, application roles, duplicate operations, concurrent changes and quota reservations, portal projections, private notes, deleted or changed sources, scope isolation, dated policy, draft changes, rollback, subsequent markers, 429s, pagination and a paused installation.
- Chrome rendered the manager with read-only inputs from the four-request cohort. Evidence, a case drilldown and the Studio comparisons were exercised. At a 390 px viewport, the 375 px document fit without horizontal overflow. The comparison table scrolled within its 343 px container. Atlassian iframe styling, portal persistence, real user consent and browser-to-host bridge timing await a deployment.
- Native Cloud permissions confirmed project administration, issue browsing and service-agent access for the owner. Real JSM and Jira comments and the portal channel property were readable. Restricted-role and independent-installation negative tests have only run against controlled local transports.
- The deterministic workflow runs without keys or external requests. No inference service is configured, so model quota exhaustion does not affect it. The suite exercises a rate-limited Atlassian read. It does not simulate a successful model call.
- Forge CLI authenticated as the requested account. App registration required an additional billing commitment. `forge lint` was invoked and could not validate the unregistered app. A local UI build is available from `npm run build`.

### Held-out wording

Twelve author-written English strings were set aside after the matching rules were chosen. The detector found 5 of 8 genuine questions and correctly excluded 3 of 4 other statements or questions. Overall **8/12 correct**. It missed “Which site should receive this crate?”, “Send me the drop-off point.” and “Any idea which receiving bay to use?”. It incorrectly included “Did the delivery address field disappear from my screen?”. The cases and exact predictions are in `test/evidence.test.ts`. These results measure candidate detection only. In a separate correction test, three manager-added aliases recovered all three misses and a manual exclusion removed the false match. That correction used the answers and does not improve the held-out score. An independent author and site are still needed for the release assessment.

## Outstanding release evidence

| Check                                 | Evidence still required                                                                                                                                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Forge package, install and connection | Passing Forge lint with this app's identity, production deployment, private distribution authorization, real sharing link and connection to Confluence on a second authorized JSM site                                                                       |
| Empty-site setup                      | With samples disabled, use a different policy and type names. Retain request/comment IDs, timestamps, source revisions, expected outcomes and actual outputs for before, after, irrelevant and ambiguous cases and independent paraphrases.                  |
| Portal and agent                      | Submit physical and digital requests from a portal-only account. Inspect the saved property and channel on both resulting issues. Open the panel as a licensed agent. Include a reuse rule with a submitted native Forms value if that source is advertised. |
| Publish, outcomes and rollback        | Save edited wording, publish, collect the first follow-up cohort, then roll back and reload both request types. Verify the previous version and an idempotent retry. Capture actual Forge telemetry and duration.                                            |
| Isolation and degradation             | Compare portal-only, regular user, agent, project admin and isolated installations. Restrict a page and issue, change a question, deny a policy and repeat concurrent edits. Verify the private notes, counts, names and old evidence are inaccessible.      |
| Judging                               | Obtain site availability through 3 February 2027, finish the recording from genuine installed surfaces and obtain owner approval for external release.                                                                                                       |

The install, account and cost prerequisites are recorded in the [README](../README.md) and [cost analysis](cost.md).
