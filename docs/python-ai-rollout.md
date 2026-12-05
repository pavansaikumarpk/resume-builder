# Python AI migration (staged)
React and Express remain the public interface; FastAPI implements tailoring, bullet variations, skill grouping, and AI-assisted import structuring. The existing Node PDF extraction/normalization and MongoDB authentication/usage persistence remain. Legacy JS AI is retained as a temporary rollback path. It is not a fallback on individual Python errors (avoids duplicate provider calls). Provider model output is advisory and must be reviewed; factual accuracy cannot be guaranteed by prompts.

## Setup
Deploy ai-service/Dockerfile on a Python/container-capable host. Do not expose it without HTTPS/private networking. Configure GROQ_API_KEY and a shared AI_SERVICE_TOKEN of at least 32 random characters in hosting secrets, not source. The Node gateway accepts HTTPS or HTTP loopback only. Set AI_SERVICE_URL (origin of the service), AI_SERVICE_TOKEN (same value), AI_ENGINE=python on the Node host only after staging passes. No MongoDB URI or JWT signing key is required in Python. Keep the original Groq configuration for rollback. Do not add a CORS policy to the private service. The existing Hostinger Node plan may require a separate runtime; no hosting changes have been made.

## Test and release
- Run Python tests and existing Node/frontend CI; review dependency audit and resolve findings before promotion.
- Verify real provider outputs on fictional resumes including summary, custom sections, all decision types, PDF fallback, authentication, usage counts and error states.
- Benchmark p50/p95 login and tailoring with representative loads and connection regions. No zero-latency claim.
- Verify routes, accessibility and mobile layout in browser. Confirm login works with existing passwords and Google accounts.
- Roll back by unsetting AI_ENGINE and redeploying Node; no DB schema changes.
- Existing users remain on JS until explicitly configured. No production data or credentials needed for mock tests.

## Known limitations
The new provider uses JSON-object mode with explicit index validation, not the previous strict provider JSON schemas. Full parity must be verified before cutover; missing/duplicate decisions cause failure rather than applying partial updates. PDF extraction itself is still Node. Python uses Groq only, including import. Authentication security improvements are targeted, not a full penetration test. Dependency audit reports findings but does not automatically update lockfiles. No live latency measurements.

## Additional security review
Public profiles now return only rendered fields. Hidden import metadata and owner identifiers are excluded; existing public contact email remains visible by design. Autosave no longer writes visibility/slug metadata, preventing an old save from undoing a privacy toggle. Resume payloads have shape, depth and key restrictions. AI and import results are rejected if their source resume changed. Google sign-in now binds the provider subject; no automatic linking to local-password accounts. Existing Google accounts without a subject can bind only through Google's authoritative email verification (Gmail or hosted domain); other legacy accounts need a support/recovery path. Verify this with existing users in staging. New Google-only users do not incur an unnecessary password hash. Existing bearer tokens remain stored in browser localStorage; a same-origin HttpOnly-cookie migration, token revocation and distributed throttling are follow-up security work. Do not weaken password hashing for speed.

Dependency remediation: committed registry-generated lockfile updates rather than hand-edited integrity hashes. React Router 7 is a major-version upgrade; test navigation and deep links in staging. Moderate findings may remain; retain the high/critical npm audit gate and separately review moderate advisories. Node 20 is the existing hosting target; verify a supported Node LTS runtime with the host before migrating runtime versions.
