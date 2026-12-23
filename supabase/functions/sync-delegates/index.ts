// ============================================================================
// supabase/functions/sync-delegates/index.ts
// Server-side read-only registration sync engine.
// Supports: (1) Read-only PostgreSQL source, (2) Restricted Read-only API,
// (3) Admin-uploaded controlled export payload (when direct DB is isolated).
// Never writes to the existing KRITI registration database.
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface SourceDelegateRecord {
  external_record_id: string;
  kriti_delegate_id: string;
  full_name: string;
  institution?: string;
  registration_status?: string;
  payment_status?: string;
  is_food_eligible?: boolean;
  registered_events?: Array<{ id?: string; name: string; category?: string } | string>;
  gender?: string;
  avatar_style?: string;
  // Strictly isolated admin-only fields (optional)
  email?: string;
  phone?: string;
}

function deriveAvatarStyle(rec: SourceDelegateRecord): 'male' | 'female' | undefined {
  const explicit = (rec.avatar_style ?? '').trim().toLowerCase();
  if (explicit === 'male' || explicit === 'm') return 'male';
  if (explicit === 'female' || explicit === 'f') return 'female';
  const g = (rec.gender ?? '').trim().toLowerCase();
  if (g === 'female' || g === 'f' || g === 'woman' || g === 'girl') return 'female';
  if (g === 'male' || g === 'm' || g === 'man' || g === 'boy') return 'male';
  return undefined;
}

async function computeSourceHash(rec: SourceDelegateRecord): Promise<string> {
  const derivedAvatar = deriveAvatarStyle(rec);
  const canonical = JSON.stringify({
    external_record_id: rec.external_record_id,
    kriti_delegate_id: rec.kriti_delegate_id,
    full_name: rec.full_name,
    institution: rec.institution ?? '',
    registration_status: rec.registration_status ?? 'pending',
    payment_status: rec.payment_status ?? 'pending',
    is_food_eligible: Boolean(rec.is_food_eligible),
    registered_events: rec.registered_events ?? [],
    ...(derivedAvatar ? { avatar_style: derivedAvatar } : {}),
  });
  const bytes = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function deriveFoodEligibility(rec: SourceDelegateRecord): boolean {
  if (typeof rec.is_food_eligible === 'boolean') return rec.is_food_eligible;
  const regOk = ['confirmed', 'approved', 'active', 'registered'].includes(
    (rec.registration_status ?? '').toLowerCase()
  );
  const payOk = ['paid', 'completed', 'confirmed', 'verified', 'exempt'].includes(
    (rec.payment_status ?? '').toLowerCase()
  );
  return regOk && payOk;
}

async function fetchFromSource(
  mode: string,
  manualRecords?: SourceDelegateRecord[]
): Promise<SourceDelegateRecord[]> {
  if (mode === 'manual_import') {
    if (!Array.isArray(manualRecords)) {
      throw new Error('manual_import requires a records array');
    }
    return manualRecords;
  }

  if (mode === 'api') {
    const apiUrl = Deno.env.get('REGISTRATION_API_URL');
    const apiToken = Deno.env.get('REGISTRATION_API_TOKEN');
    if (!apiUrl) throw new Error('REGISTRATION_API_URL is not configured');

    const res = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}),
      },
    });
    if (!res.ok) {
      throw new Error(`Registration API returned HTTP ${res.status}`);
    }
    const payload = await res.json();
    const list = Array.isArray(payload) ? payload : payload.delegates ?? payload.data ?? [];
    return list;
  }

  if (mode === 'postgres') {
    const dbUrl = Deno.env.get('REGISTRATION_DB_URL');
    const query = Deno.env.get('REGISTRATION_DB_QUERY');
    if (!dbUrl || !query) {
      throw new Error(
        'REGISTRATION_DB_URL and verified REGISTRATION_DB_QUERY must be configured after inspecting source schema'
      );
    }
    // Dynamic import of deno-postgres only when postgres mode is active
    const { Client } = await import('https://deno.land/x/postgres@v0.19.3/mod.ts');
    const client = new Client(dbUrl);
    await client.connect();
    try {
      // Strictly read-only transaction on the external registration database
      await client.queryArray('BEGIN READ ONLY');
      const result = await client.queryObject<SourceDelegateRecord>(query);
      await client.queryArray('COMMIT');
      return result.rows;
    } catch (err) {
      try {
        await client.queryArray('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    } finally {
      await client.end();
    }
  }

  throw new Error(`Unsupported REGISTRATION_SOURCE_MODE: ${mode}`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify caller identity & active admin status
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authError,
    } = await callerClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: staffRow } = await adminClient
      .from('staff_accounts')
      .select('display_name, role, is_active')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!staffRow || !staffRow.is_active || staffRow.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Forbidden: admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const mode = body.mode ?? Deno.env.get('REGISTRATION_SOURCE_MODE') ?? 'manual_import';

    // Acquire advisory lock to prevent concurrent sync runs
    const { data: lockAcquired } = await adminClient.rpc('acquire_registration_sync_lock');
    if (!lockAcquired) {
      return new Response(JSON.stringify({ error: 'Another registration sync is already running' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: syncRun, error: runErr } = await adminClient
      .from('sync_runs')
      .insert({
        initiated_by_user_id: user.id,
        initiated_by_display_name: staffRow.display_name,
        source_mode: mode,
        status: 'running',
      })
      .select()
      .single();

    if (runErr || !syncRun) {
      await adminClient.rpc('release_registration_sync_lock');
      throw runErr ?? new Error('Failed to create sync run');
    }

    let imported = 0;
    let updated = 0;
    let unchanged = 0;
    let failed = 0;
    let reconciliation = 0;
    const items: Array<Record<string, unknown>> = [];

    try {
      const sourceRows = await fetchFromSource(mode, body.records);
      const seenExternalIds = new Set<string>();

      const { data: existingDelegates } = await adminClient
        .from('delegates')
        .select('id, external_record_id, kriti_delegate_id, source_hash, reconciliation_status');

      const byExternalId = new Map(
        (existingDelegates ?? []).map((d) => [d.external_record_id, d])
      );
      const byKritiId = new Map(
        (existingDelegates ?? []).map((d) => [d.kriti_delegate_id, d])
      );

      for (const raw of sourceRows) {
        const extId = String(raw.external_record_id ?? '').trim();
        const kritiId = String(raw.kriti_delegate_id ?? '').trim();
        const fullName = String(raw.full_name ?? '').trim();

        if (!extId || !kritiId || !fullName) {
          failed++;
          items.push({
            sync_run_id: syncRun.id,
            external_record_id: extId || null,
            kriti_delegate_id: kritiId || null,
            outcome: 'failed',
            message: 'Missing external_record_id, kriti_delegate_id, or full_name',
          });
          continue;
        }

        seenExternalIds.add(extId);
        const newHash = await computeSourceHash(raw);
        const existing = byExternalId.get(extId);

        // Collision check: different external_record_id claiming an already-mapped kriti_delegate_id
        const kritiOwner = byKritiId.get(kritiId);
        if (kritiOwner && kritiOwner.external_record_id !== extId) {
          failed++;
          items.push({
            sync_run_id: syncRun.id,
            external_record_id: extId,
            kriti_delegate_id: kritiId,
            delegate_id: kritiOwner.id,
            outcome: 'failed',
            message: `KRITI Delegate ID ${kritiId} already mapped to external record ${kritiOwner.external_record_id}`,
          });
          continue;
        }

        const derivedAvatar = deriveAvatarStyle(raw);

        if (!existing) {
          const { data: inserted, error: insErr } = await adminClient
            .from('delegates')
            .insert({
              external_record_id: extId,
              kriti_delegate_id: kritiId,
              full_name: fullName,
              institution: String(raw.institution ?? '').trim(),
              registration_status: String(raw.registration_status ?? 'confirmed').trim(),
              payment_status: String(raw.payment_status ?? 'paid').trim(),
              is_food_eligible: deriveFoodEligibility(raw),
              registered_events: raw.registered_events ?? [],
              ...(derivedAvatar ? { avatar_style: derivedAvatar } : {}),
              reconciliation_status: 'ok',
              source_hash: newHash,
              last_synced_at: new Date().toISOString(),
            })
            .select('id')
            .single();

          if (insErr || !inserted) {
            failed++;
            items.push({
              sync_run_id: syncRun.id,
              external_record_id: extId,
              kriti_delegate_id: kritiId,
              outcome: 'failed',
              message: insErr?.message ?? 'Insert failed',
            });
            continue;
          }

          if (raw.email || raw.phone) {
            await adminClient.from('delegate_private_details').upsert({
              delegate_id: inserted.id,
              email: raw.email ?? null,
              phone: raw.phone ?? null,
              updated_at: new Date().toISOString(),
            });
          }

          imported++;
          items.push({
            sync_run_id: syncRun.id,
            external_record_id: extId,
            kriti_delegate_id: kritiId,
            delegate_id: inserted.id,
            outcome: 'imported',
            message: 'Imported new delegate',
          });
        } else if (existing.source_hash === newHash && existing.reconciliation_status === 'ok') {
          unchanged++;
          items.push({
            sync_run_id: syncRun.id,
            external_record_id: extId,
            kriti_delegate_id: kritiId,
            delegate_id: existing.id,
            outcome: 'unchanged',
            message: 'No source changes',
          });
        } else {
          // Update imported registration fields WITHOUT touching QR, food, attendance, or gamification
          const { error: updErr } = await adminClient
            .from('delegates')
            .update({
              kriti_delegate_id: kritiId,
              full_name: fullName,
              institution: String(raw.institution ?? '').trim(),
              registration_status: String(raw.registration_status ?? 'confirmed').trim(),
              payment_status: String(raw.payment_status ?? 'paid').trim(),
              is_food_eligible: deriveFoodEligibility(raw),
              registered_events: raw.registered_events ?? [],
              ...(derivedAvatar ? { avatar_style: derivedAvatar } : {}),
              reconciliation_status: 'ok',
              source_hash: newHash,
              last_synced_at: new Date().toISOString(),
            })
            .eq('id', existing.id);

          if (updErr) {
            failed++;
            items.push({
              sync_run_id: syncRun.id,
              external_record_id: extId,
              kriti_delegate_id: kritiId,
              delegate_id: existing.id,
              outcome: 'failed',
              message: updErr.message,
            });
            continue;
          }

          if (raw.email || raw.phone) {
            await adminClient.from('delegate_private_details').upsert({
              delegate_id: existing.id,
              email: raw.email ?? null,
              phone: raw.phone ?? null,
              updated_at: new Date().toISOString(),
            });
          }

          updated++;
          items.push({
            sync_run_id: syncRun.id,
            external_record_id: extId,
            kriti_delegate_id: kritiId,
            delegate_id: existing.id,
            outcome: 'updated',
            message: 'Updated registration metadata; operational history preserved',
          });
        }
      }

      // Flag delegates missing from full sync snapshot (never auto-delete)
      if (!body.partial) {
        for (const existing of existingDelegates ?? []) {
          if (!seenExternalIds.has(existing.external_record_id)) {
            if (existing.reconciliation_status !== 'missing_in_source') {
              await adminClient
                .from('delegates')
                .update({ reconciliation_status: 'missing_in_source' })
                .eq('id', existing.id);
            }
            reconciliation++;
            items.push({
              sync_run_id: syncRun.id,
              external_record_id: existing.external_record_id,
              kriti_delegate_id: existing.kriti_delegate_id,
              delegate_id: existing.id,
              outcome: 'reconciliation',
              message: 'Missing from source registration snapshot — flagged for reconciliation',
            });
          }
        }
      }

      for (let i = 0; i < items.length; i += 500) {
        const { error: itemsErr } = await adminClient
          .from('sync_run_items')
          .insert(items.slice(i, i + 500));
        if (itemsErr) throw itemsErr;
      }

      await adminClient
        .from('sync_runs')
        .update({
          status: 'completed',
          imported_count: imported,
          updated_count: updated,
          unchanged_count: unchanged,
          failed_count: failed,
          reconciliation_count: reconciliation,
          completed_at: new Date().toISOString(),
        })
        .eq('id', syncRun.id);

      await adminClient.from('audit_logs').insert({
        actor_user_id: user.id,
        actor_display_name: staffRow.display_name,
        action_type: 'DELEGATE_SYNC',
        entity_type: 'sync_run',
        entity_id: syncRun.id,
        payload: { mode, imported, updated, unchanged, failed, reconciliation },
      });

      return new Response(
        JSON.stringify({
          ok: true,
          sync_run_id: syncRun.id,
          imported,
          updated,
          unchanged,
          failed,
          reconciliation,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } catch (syncErr) {
      const msg = syncErr instanceof Error ? syncErr.message : String(syncErr);
      await adminClient
        .from('sync_runs')
        .update({
          status: 'failed',
          error_summary: msg,
          completed_at: new Date().toISOString(),
        })
        .eq('id', syncRun.id);

      return new Response(JSON.stringify({ ok: false, error: msg, sync_run_id: syncRun.id }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } finally {
      await adminClient.rpc('release_registration_sync_lock');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

