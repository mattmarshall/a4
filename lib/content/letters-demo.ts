/**
 * The Letters demo's sample repository, `sample-service`: an AGENTS.md and
 * four handoff letters from one agent workstream, adding rate limits to an
 * API, written on the Handoff form. Plain strings: `lib/demo` names, writes,
 * seals, and breaks them (`seedLettersDemo`). Each body says `{date}` where
 * its date goes. Every letter stays within the A4 page's 60 rows (a test
 * checks).
 */

/** The sample repository's name, shown as the open folder. */
export const DEMO_FOLDER_NAME = "sample-service";

/** What each letter is about: its name is `<UTC YYYY-MM-DD-HHMM>-<topic>.md`. */
export const DEMO_TOPIC = "rate-limits";

/** Who reviewed the sample's letters. */
export const DEMO_SIGNER = "Dana";

/** Why the first letter was returned. */
export const DEMO_RETURN_REASON = "Missing the rollback plan";

/** What someone added to the second letter after it was accepted, which breaks its seal. */
export const DEMO_TAMPER = "\nUpdate: raised the burst to 200 after the load test. Not reviewed.\n";

export const DEMO_AGENTS = `# sample-service

The public API for sample-service: a small HTTP service in TypeScript that
serves account and usage data to customers' integrations.

## Working here

- Run \`npm test\` before every commit; \`npm run load\` for the load test.
- Feature flags live in \`config/flags.ts\`. Ship risky changes behind one.
- Handoffs between agent sessions are letters in \`.agents/letters/\`. Read
  the newest accepted letter first; a person seals each one.
`;

/** Returned: the first session's letter, with no way back if the limiter misbehaves. */
const DEMO_RETURNED = `HANDOFF · Rate limits for the public API · {date}

Purpose: let the next agent or engineer continue this work without asking me
anything.

Where it stands. Customers' batch jobs can flood the API, so we're adding
per-key rate limits. The limiter is written and tested on its own. It isn't
wired into the request path yet, and nothing has shipped.

What I changed.
- src/limits/bucket.ts: a token bucket per API key, 100 requests a minute
  with a burst of 50, held in memory on each instance.
- src/limits/bucket.test.ts: refill, burst, and the 429 response.

In flight. Nothing running.

Gotchas.
- Instances don't share buckets, so the real limit is 100 a minute times
  the number of instances. Fine for a first version; say so in the docs.

Next steps.
1. Add the middleware in src/http/middleware.ts. Done looks like: a
   request over the limit gets 429 with a Retry-After header.
2. Turn it on for everyone. Done looks like: the limit holds in production.

Who to ask. Priya owns the API gateway and knows which customers burst.
`;

/** Accepted, then edited by someone else: its seal breaks. */
const DEMO_BROKEN = `HANDOFF · Rate limits for the public API · {date}

Purpose: let the next agent or engineer continue this work without asking me
anything.

Where it stands. The limiter now runs in the request path behind the flag
rate_limits.enabled, off by default. The last letter was returned for having
no rollback plan; this one has one. Verified with the unit tests and one
local load test; not yet in production.

What I changed.
- src/http/middleware.ts: checks the bucket before routing, and answers
  429 with Retry-After when it's empty.
- config/flags.ts: rate_limits.enabled, default false.
- docs/limits.md: the limit, and that it's per instance for now.

Rollback plan. Turn rate_limits.enabled off. The middleware then passes
every request through; no deploy needed. Takes effect within 30 seconds.

In flight. Nothing running.

Gotchas.
- The load test reuses one API key, so it hits the limit at once. Use
  \`npm run load -- --keys 20\` to spread requests over 20 keys.

Next steps.
1. Turn the flag on for 10% of keys. Done looks like: 429s stay under 1%
   of those keys' requests for a day.

Who to ask. Priya, for which customers to leave out of the first 10%.
`;

/** Accepted: the latest letter the next session receives, until the draft is sealed. */
const DEMO_ACCEPTED = `HANDOFF · Rate limits for the public API · {date}

Purpose: let the next agent or engineer continue this work without asking me
anything.

Where it stands. rate_limits.enabled has been on for 10% of API keys for a
day. 429s were 0.4% of those keys' requests, all from two batch customers.
Latency didn't change. The rollback plan from the last letter still holds:
turn the flag off.

What I changed.
- config/flags.ts: rate_limits.enabled is on for 10% of keys, chosen by a
  hash of the key, so a key stays in or out.
- dashboards/limits.json: 429s by key, and requests over the limit.

In flight. The 10% rollout, running.

Gotchas.
- Someone edited the previous letter after it was accepted (the burst
  line). Its seal is broken, so it isn't delivered; the burst is still 50.

Next steps.
1. Raise the rollout to 50%. Done looks like: 429s under 1% for a day.
2. Tell the two batch customers before 100%. Done looks like: both have
   moved to the batch endpoint, or asked for a higher limit.

Who to ask. Priya, for the two customers' contacts.
`;

/** The draft: waiting for a person to read it and seal it. */
const DEMO_DRAFT = `HANDOFF · Rate limits for the public API · {date}

Purpose: let the next agent or engineer continue this work without asking me
anything.

Where it stands. rate_limits.enabled is on for 50% of API keys. 429s are
0.6% of those keys' requests. One problem: retries from the official SDK
ignore Retry-After, so a limited client retries at once and stays limited.
Rollback is unchanged: turn the flag off.

What I changed.
- config/flags.ts: rate_limits.enabled is on for 50% of keys.
- sdk/retry.ts: waits for Retry-After before retrying a 429. Not released;
  it needs a new SDK version.

In flight. The 50% rollout, running. The SDK change, waiting for review.

Gotchas.
- Older SDK versions will keep retrying at once. 100% is safe only once
  most traffic is on the new version: the dashboard shows SDK versions.

Next steps.
1. Release the SDK with the retry fix. Done looks like: a published version
   that waits for Retry-After, with a test.
2. Hold the rollout at 50% until 80% of requests use that version.
3. Then 100%. Done looks like: 429s under 1% for a week.

Who to ask. Priya, for the SDK release; the two batch customers have moved.
`;

/** The four letters, oldest first. */
export const DEMO_LETTERS = [DEMO_RETURNED, DEMO_BROKEN, DEMO_ACCEPTED, DEMO_DRAFT] as const;
