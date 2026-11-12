// lib/cooldown.ts
// Distributed multi-instance cooldown & rate-limit state manager for Karishma AI
// Tier 1: In-memory L1 cache (instant sub-millisecond check)
// Tier 2: Supabase DB L2 cache (ai_provider_cooldowns table for multi-instance sync)

export interface CooldownRecord {
  provider: string;
  status: "operational" | "cooling_down" | "daily_quota_exhausted";
  cooldownUntil: string | null; // ISO string
  retryAfterSeconds: number | null;
  reason: string | null;
  lastErrorCode: string | null;
  updatedAt: string;
}

interface L1CacheEntry {
  record: CooldownRecord;
  cachedAt: number;
}

export class CooldownManager {
  private static l1Cache: Map<string, L1CacheEntry> = new Map();
  private static L1_TTL_MS = 10_000; // 10 seconds cache TTL for DB sync
  private supabaseClient: any;

  constructor(supabaseClient?: any) {
    this.supabaseClient = supabaseClient;
  }

  /**
   * Resets all in-memory cooldowns. Ideal for testing and manual resets.
   */
  static clearAllCooldowns(): void {
    CooldownManager.l1Cache.clear();
  }

  /**
   * Check if a provider is currently cooling down.
   * Returns true if provider is operational (available to call).
   */
  async isProviderAvailable(provider: string): Promise<boolean> {
    const cooldown = await this.getProviderCooldown(provider);
    if (!cooldown) return true;

    if (cooldown.status === "operational") {
      return true;
    }

    if (cooldown.cooldownUntil) {
      const expiresAt = new Date(cooldown.cooldownUntil).getTime();
      const now = Date.now();
      if (now >= expiresAt) {
        // Cooldown has elapsed! Reset provider
        await this.clearProviderCooldown(provider);
        return true;
      }
      return false; // Still within cooldown window
    }

    // If marked cooling_down or daily_quota_exhausted with no expiration date,
    // it remains unavailable until reset or explicit duration.
    return false;
  }

  /**
   * Retrieve cooldown record for a provider (checks L1, falls back to L2 DB).
   */
  async getProviderCooldown(provider: string): Promise<CooldownRecord | null> {
    const now = Date.now();
    const l1 = CooldownManager.l1Cache.get(provider);

    // If L1 is fresh (< 10s old), use it
    if (l1 && (now - l1.cachedAt < CooldownManager.L1_TTL_MS)) {
      return l1.record;
    }

    // Try L2 DB lookup if Supabase client is available
    if (this.supabaseClient) {
      try {
        const { data, error } = await this.supabaseClient
          .from("ai_provider_cooldowns")
          .select("provider, status, cooldown_until, retry_after_seconds, reason, last_error_code, updated_at")
          .eq("provider", provider)
          .maybeSingle();

        if (!error && data) {
          const record: CooldownRecord = {
            provider: data.provider,
            status: data.status,
            cooldownUntil: data.cooldown_until,
            retryAfterSeconds: data.retry_after_seconds,
            reason: data.reason,
            lastErrorCode: data.last_error_code,
            updatedAt: data.updated_at,
          };
          CooldownManager.l1Cache.set(provider, { record, cachedAt: now });
          return record;
        }
      } catch (err) {
        console.warn(`[CooldownManager] L2 DB lookup failed for ${provider}, relying on L1:`, err);
      }
    }

    // Return whatever L1 has, or null
    return l1 ? l1.record : null;
  }

  /**
   * Record cooldown for a provider across L1 and L2.
   */
  async setProviderCooldown(
    provider: string,
    retryAfterSeconds: number | null,
    reason: string,
    isDailyQuota: boolean = false,
    errorCode: string = "429"
  ): Promise<void> {
    const now = Date.now();
    const cooldownUntil = retryAfterSeconds && retryAfterSeconds > 0
      ? new Date(now + retryAfterSeconds * 1000).toISOString()
      : null;

    const status = isDailyQuota ? "daily_quota_exhausted" : "cooling_down";
    const updatedAt = new Date(now).toISOString();

    const record: CooldownRecord = {
      provider,
      status,
      cooldownUntil,
      retryAfterSeconds,
      reason,
      lastErrorCode: errorCode,
      updatedAt,
    };

    // Update L1
    CooldownManager.l1Cache.set(provider, { record, cachedAt: now });

    // Persist to L2 DB
    if (this.supabaseClient) {
      try {
        await this.supabaseClient
          .from("ai_provider_cooldowns")
          .upsert({
            provider,
            status,
            cooldown_until: cooldownUntil,
            retry_after_seconds: retryAfterSeconds,
            reason,
            last_error_code: errorCode,
            updated_at: updatedAt,
          }, { onConflict: "provider" });
      } catch (err) {
        console.warn(`[CooldownManager] Failed to persist cooldown to L2 DB for ${provider}:`, err);
      }
    }
  }

  /**
   * Reset a provider back to operational.
   */
  async clearProviderCooldown(provider: string): Promise<void> {
    const now = Date.now();
    const updatedAt = new Date(now).toISOString();
    const record: CooldownRecord = {
      provider,
      status: "operational",
      cooldownUntil: null,
      retryAfterSeconds: null,
      reason: null,
      lastErrorCode: null,
      updatedAt,
    };

    CooldownManager.l1Cache.set(provider, { record, cachedAt: now });

    if (this.supabaseClient) {
      try {
        await this.supabaseClient
          .from("ai_provider_cooldowns")
          .upsert({
            provider,
            status: "operational",
            cooldown_until: null,
            retry_after_seconds: null,
            reason: null,
            last_error_code: null,
            updated_at: updatedAt,
          }, { onConflict: "provider" });
      } catch (err) {
        console.warn(`[CooldownManager] Failed to clear cooldown in L2 DB for ${provider}:`, err);
      }
    }
  }

  /**
   * Find the earliest verified retry time among a list of cooling down providers.
   * Never returns an invented/fabricated time: returns null if unknown.
   */
  async getEarliestRetrySeconds(providers: string[]): Promise<number | null> {
    const records = await Promise.all(providers.map((p) => this.getProviderCooldown(p)));
    let minSeconds: number | null = null;
    const now = Date.now();

    for (const rec of records) {
      if (!rec || rec.status === "operational") continue;

      if (rec.cooldownUntil) {
        const remainingMs = new Date(rec.cooldownUntil).getTime() - now;
        if (remainingMs > 0) {
          const remainingSec = Math.ceil(remainingMs / 1000);
          if (minSeconds === null || remainingSec < minSeconds) {
            minSeconds = remainingSec;
          }
        }
      } else if (rec.retryAfterSeconds && rec.retryAfterSeconds > 0) {
        if (minSeconds === null || rec.retryAfterSeconds < minSeconds) {
          minSeconds = rec.retryAfterSeconds;
        }
      }
    }

    return minSeconds;
  }
}
