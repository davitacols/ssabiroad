# API Monetization and Quotas

Pic2Nav location recognition now has a quota gate before expensive recognition work runs.

## Current Policy

- Anonymous camera/API calls get a small daily free allowance.
- Requests with `X-API-Key` or `Authorization: Bearer <key>` use the persistent `ApiKey` quota.
- API-key usage increments before recognition starts, so failed attempts still count as billable usage.
- Quota responses include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Used`.

## Environment Flags

```env
REQUIRE_API_KEY_FOR_RECOGNITION=false
ANONYMOUS_RECOGNITION_DAILY_LIMIT=5
```

Set `REQUIRE_API_KEY_FOR_RECOGNITION=true` when recognition should require API-key access. The endpoint will return HTTP `402` for requests without a key.

## Payment Path

The existing `ApiKey.limit` column is the first billing control. A paid checkout flow can map plans to key limits:

- Free: anonymous daily quota only
- Starter: 1,000 API recognitions
- Pro: 10,000 API recognitions
- Enterprise: manually configured limit

When Stripe or another processor is added, the webhook should update the user's active key limits after checkout/subscription events.
