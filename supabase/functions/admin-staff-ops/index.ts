// ============================================================================
// supabase/functions/admin-staff-ops/index.ts
// Server-side staff provisioning, role/permission updates, and instant
// revocation (DB is_active=false + Auth session termination + Audit Log).
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await callerClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: actorStaff } = await adminClient
      .from('staff_accounts')
      .select('display_name, role, is_active')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!actorStaff || !actorStaff.is_active || actorStaff.role !== 'admin') {
      return new Response(JSON.stringify({ error: 'Forbidden: admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'create_staff') {
      const { email, password, display_name, role, permissions } = body;
      if (!email || !display_name || !role) {
        return new Response(JSON.stringify({ error: 'Email, display name, and role are required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const rawPassword = password !== undefined && password !== null ? String(password) : '';
      const hasPasswordInput = rawPassword.trim().length > 0;
      let createdUserId: string | null = null;

      if (hasPasswordInput && rawPassword.length < 6) {
        return new Response(
          JSON.stringify({
            error: 'Backup password must be at least 6 characters (or leave blank for Google OAuth only).',
          }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        );
      }

      if (hasPasswordInput) {
        const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
          email: normalizedEmail,
          password: rawPassword,
          email_confirm: true,
        });
        if (createErr || !createdAuth.user) {
          return new Response(JSON.stringify({ error: createErr?.message ?? 'User creation failed' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        createdUserId = createdAuth.user.id;
      }

      const { data: staffRow, error: staffErr } = await adminClient
        .from('staff_accounts')
        .insert({
          user_id: createdUserId,
          email: normalizedEmail,
          display_name: String(display_name).trim(),
          role,
          permissions: permissions ?? {},
          is_active: true,
        })
        .select()
        .single();

      if (staffErr) {
        if (createdUserId) {
          await adminClient.auth.admin.deleteUser(createdUserId);
        }
        return new Response(JSON.stringify({ error: staffErr.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await adminClient.from('audit_logs').insert({
        actor_user_id: user.id,
        actor_display_name: actorStaff.display_name,
        action_type: 'STAFF_CREATE',
        entity_type: 'staff_account',
        entity_id: staffRow.id,
        payload: { display_name: staffRow.display_name, role: staffRow.role },
      });

      return new Response(JSON.stringify({ ok: true, staff: staffRow }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update_staff') {
      const { staff_id, display_name, role, permissions, is_active } = body;
      const { data: updated, error: updErr } = await adminClient
        .from('staff_accounts')
        .update({
          ...(display_name !== undefined ? { display_name: String(display_name).trim() } : {}),
          ...(role !== undefined ? { role } : {}),
          ...(permissions !== undefined ? { permissions } : {}),
          ...(is_active !== undefined ? { is_active: Boolean(is_active) } : {}),
        })
        .eq('id', staff_id)
        .select()
        .single();

      if (updErr || !updated) {
        return new Response(JSON.stringify({ error: updErr?.message ?? 'Staff not found' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Immediately revoke active JWT sessions if deactivated
      if (is_active === false) {
        await adminClient.auth.admin.signOut(updated.user_id);
      }

      await adminClient.from('audit_logs').insert({
        actor_user_id: user.id,
        actor_display_name: actorStaff.display_name,
        action_type: is_active === false ? 'STAFF_REVOKE' : 'STAFF_UPDATE',
        entity_type: 'staff_account',
        entity_id: updated.id,
        payload: { display_name: updated.display_name, role: updated.role, is_active: updated.is_active },
      });

      return new Response(JSON.stringify({ ok: true, staff: updated }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

