import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma-client"

type UsageSubject =
  | { type: "api_key"; id: string; keyPrefix: string; limit: number; used: number; remaining: number }
  | { type: "anonymous"; id: string; limit: number; used: number; remaining: number }

type UsageCheck =
  | { allowed: true; subject: UsageSubject; headers: Record<string, string> }
  | { allowed: false; response: NextResponse }

type AnonymousUsageRecord = {
  count: number
  resetAt: number
}

const anonymousUsage = new Map<string, AnonymousUsageRecord>()
const dayMs = 24 * 60 * 60 * 1000

function getBooleanEnv(name: string, fallback = false): boolean {
  const value = process.env[name]
  if (!value) return fallback
  return ["1", "true", "yes", "on"].includes(value.toLowerCase())
}

function getNumberEnv(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] || "", 10)
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

function getRequestIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown"
  return request.headers.get("x-real-ip") || request.headers.get("cf-connecting-ip") || "unknown"
}

function getPresentedApiKey(request: NextRequest): string | null {
  const explicit = request.headers.get("x-api-key")
  if (explicit?.trim()) return explicit.trim()

  const authorization = request.headers.get("authorization")
  const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  return bearer?.trim() || null
}

function quotaHeaders(subject: UsageSubject): Record<string, string> {
  return {
    "X-Usage-Subject": subject.type,
    "X-RateLimit-Limit": String(subject.limit),
    "X-RateLimit-Remaining": String(Math.max(0, subject.remaining)),
    "X-RateLimit-Used": String(subject.used),
  }
}

function quotaResponse(status: number, body: object, headers: Record<string, string>) {
  return NextResponse.json(body, {
    status,
    headers: {
      ...corsHeaders,
      ...headers,
    },
  })
}

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key, X-User-Id",
}

export async function checkRecognitionUsage(request: NextRequest): Promise<UsageCheck> {
  const presentedKey = getPresentedApiKey(request)

  if (presentedKey) {
    const apiKey = await prisma.apiKey.findUnique({
      where: { key: presentedKey },
      select: { id: true, key: true, limit: true, requests: true },
    })

    if (!apiKey) {
      return {
        allowed: false,
        response: quotaResponse(401, {
          success: false,
          error: "Invalid API key.",
          method: "api-key-auth",
        }, {}),
      }
    }

    if (apiKey.requests >= apiKey.limit) {
      const subject: UsageSubject = {
        type: "api_key",
        id: apiKey.id,
        keyPrefix: apiKey.key.slice(0, 8),
        limit: apiKey.limit,
        used: apiKey.requests,
        remaining: 0,
      }

      return {
        allowed: false,
        response: quotaResponse(429, {
          success: false,
          error: "API key quota exceeded. Upgrade your plan or increase the key limit.",
          method: "quota-exceeded",
          upgradeRequired: true,
        }, quotaHeaders(subject)),
      }
    }

    const updated = await prisma.apiKey.update({
      where: { id: apiKey.id },
      data: {
        requests: { increment: 1 },
        lastUsed: new Date(),
      },
      select: { id: true, key: true, limit: true, requests: true },
    })

    const subject: UsageSubject = {
      type: "api_key",
      id: updated.id,
      keyPrefix: updated.key.slice(0, 8),
      limit: updated.limit,
      used: updated.requests,
      remaining: Math.max(0, updated.limit - updated.requests),
    }

    return { allowed: true, subject, headers: quotaHeaders(subject) }
  }

  const requireKey = getBooleanEnv("REQUIRE_API_KEY_FOR_RECOGNITION", false)
  if (requireKey) {
    return {
      allowed: false,
      response: quotaResponse(402, {
        success: false,
        error: "API key required for location recognition.",
        method: "payment-required",
        upgradeRequired: true,
      }, {}),
    }
  }

  const limit = getNumberEnv("ANONYMOUS_RECOGNITION_DAILY_LIMIT", 5)
  const ip = getRequestIp(request)
  const now = Date.now()
  const current = anonymousUsage.get(ip)
  const record = !current || current.resetAt <= now
    ? { count: 0, resetAt: now + dayMs }
    : current

  if (record.count >= limit) {
    const subject: UsageSubject = {
      type: "anonymous",
      id: ip,
      limit,
      used: record.count,
      remaining: 0,
    }

    return {
      allowed: false,
      response: quotaResponse(429, {
        success: false,
        error: "Free daily recognition limit reached. Create an API key or upgrade for more requests.",
        method: "free-quota-exceeded",
        upgradeRequired: true,
        resetAt: new Date(record.resetAt).toISOString(),
      }, {
        ...quotaHeaders(subject),
        "X-RateLimit-Reset": new Date(record.resetAt).toISOString(),
      }),
    }
  }

  record.count += 1
  anonymousUsage.set(ip, record)

  const subject: UsageSubject = {
    type: "anonymous",
    id: ip,
    limit,
    used: record.count,
    remaining: Math.max(0, limit - record.count),
  }

  return {
    allowed: true,
    subject,
    headers: {
      ...quotaHeaders(subject),
      "X-RateLimit-Reset": new Date(record.resetAt).toISOString(),
    },
  }
}
