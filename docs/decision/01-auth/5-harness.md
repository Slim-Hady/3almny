# FR-1: Authentication & Access — Harness

`FR-1` does **not** call the AI Harness.

Its only connection to the harness is supplying a clean `userId` (or `guest`) token so the [AI Harness](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/4-caching-and-quotas.md) can enforce per-user rate limits and keep caches isolated per account.
