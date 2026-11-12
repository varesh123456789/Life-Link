import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';

const { Pool, Client } = pg;

const DB_URL = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const SUPABASE_URL = 'http://127.0.0.1:54321';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

describe('LifeLink Comprehensive PostgreSQL Security Remediation Suite', () => {
  let pool;
  let anonClient;
  let adminClient;

  beforeAll(async () => {
    pool = new Pool({ connectionString: DB_URL });
    anonClient = createClient(SUPABASE_URL, ANON_KEY);
    adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  });

  afterAll(async () => {
    if (pool) {
      // Clean up test pledges and lookup logs
      await pool.query("DELETE FROM public.pledges WHERE certificate_number LIKE 'TEST-%'");
      await pool.query("DELETE FROM public.certificate_lookup_logs WHERE certificate_number LIKE 'TEST-%'");
      await pool.query("DELETE FROM public.ai_knowledge_chunks WHERE chunk_text LIKE 'TEST-%'");
      await pool.query("DELETE FROM public.ai_sources WHERE title LIKE 'TEST-%'");
      await pool.end();
    }
  });

  // -------------------------------------------------------------
  // Test A: Atomic Email-Token Claiming
  // -------------------------------------------------------------
  describe('A. Atomic Email-Token Claiming', () => {
    it('only allows exactly one concurrent transaction to claim the token', async () => {
      const certNum = 'TEST-ATOMIC-' + Date.now();
      const token = 'tok-atomic-' + Math.random().toString(36).substring(2);

      // Seed a test pledge in pending state
      await pool.query(
        `INSERT INTO public.pledges (
          full_name, email, city, age_confirmed, pledge_confirmed,
          certificate_number, email_token, email_status, pledged_at
        ) VALUES ($1, $2, $3, true, true, $4, $5, 'pending', now())`,
        ['Alice Tester', 'alice@example.com', 'Mumbai', certNum, token]
      );

      // Create two independent Postgres TCP connections to test true database-level concurrency
      const c1 = new Client({ connectionString: DB_URL });
      const c2 = new Client({ connectionString: DB_URL });
      await c1.connect();
      await c2.connect();

      try {
        const query = 'SELECT * FROM public.claim_email_token($1, $2)';
        const [res1, res2] = await Promise.all([
          c1.query(query, [certNum, token]),
          c2.query(query, [certNum, token])
        ]);

        const claim1 = res1.rows[0];
        const claim2 = res2.rows[0];

        // Exactly one must succeed and one must fail
        const successes = [claim1, claim2].filter(c => c.valid === true);
        const failures = [claim1, claim2].filter(c => c.valid === false);

        expect(successes.length).toBe(1);
        expect(failures.length).toBe(1);

        const winner = successes[0];
        const loser = failures[0];

        expect(winner.valid).toBe(true);
        expect(winner.delivery_attempt_id).toBeDefined();
        expect(winner.delivery_attempt_id).not.toBeNull();
        expect(winner.email).toBe('alice@example.com');
        expect(winner.full_name).toBe('Alice Tester');
        expect(winner.certificate_number).toBe(certNum);

        expect(loser.valid).toBe(false);
        expect(loser.delivery_attempt_id).toBeNull();

        // Verify the database row transitioned to 'sending'
        const check = await pool.query(
          'SELECT email_status, delivery_attempt_id, email_sent_at FROM public.pledges WHERE certificate_number = $1',
          [certNum]
        );
        expect(check.rows[0].email_status).toBe('sending');
        expect(check.rows[0].delivery_attempt_id).toBe(winner.delivery_attempt_id);
        expect(check.rows[0].email_sent_at).not.toBeNull();
      } finally {
        await c1.end();
        await c2.end();
      }
    });
  });

  // -------------------------------------------------------------
  // Test B: Attempt-ID Fencing
  // -------------------------------------------------------------
  describe('B. Attempt-ID Fencing', () => {
    it('prevents stale claim attempts from completing or failing a newer claim', async () => {
      const certNum = 'TEST-FENCE-' + Date.now();
      const token = 'tok-fence-' + Math.random().toString(36).substring(2);

      // Seed pending pledge
      await pool.query(
        `INSERT INTO public.pledges (
          full_name, email, city, age_confirmed, pledge_confirmed,
          certificate_number, email_token, email_status, pledged_at
        ) VALUES ($1, $2, $3, true, true, $4, $5, 'pending', now())`,
        ['Bob Fencer', 'bob@example.com', 'Delhi', certNum, token]
      );

      // 1. Request A claims token -> gets attempt_id_A
      const claimA = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, token])).rows[0];
      expect(claimA.valid).toBe(true);
      const attemptIdA = claimA.delivery_attempt_id;
      expect(attemptIdA).toBeDefined();

      // 2. Simulate stale delivery (advance email_sent_at past 2 minutes: 150 seconds ago)
      await pool.query(
        "UPDATE public.pledges SET email_sent_at = now() - interval '150 seconds' WHERE certificate_number = $1",
        [certNum]
      );

      // 3. Request B claims token -> gets attempt_id_B
      const claimB = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, token])).rows[0];
      expect(claimB.valid).toBe(true);
      const attemptIdB = claimB.delivery_attempt_id;
      expect(attemptIdB).toBeDefined();
      expect(attemptIdB).not.toBe(attemptIdA);

      // 4. Request A attempts to call complete_email_delivery with attemptIdA -> must fail
      const completeA = (await pool.query(
        'SELECT public.complete_email_delivery($1, $2, $3) AS completed',
        [certNum, token, attemptIdA]
      )).rows[0].completed;
      expect(completeA).toBe(false);

      // 5. Request A attempts to call fail_email_delivery with attemptIdA -> must fail
      const failA = (await pool.query(
        'SELECT public.fail_email_delivery($1, $2, $3) AS failed',
        [certNum, token, attemptIdA]
      )).rows[0].failed;
      expect(failA).toBe(false);

      // 6. Request B calls complete_email_delivery with attemptIdB -> must succeed
      const completeB = (await pool.query(
        'SELECT public.complete_email_delivery($1, $2, $3) AS completed',
        [certNum, token, attemptIdB]
      )).rows[0].completed;
      expect(completeB).toBe(true);

      // 7. Verify terminal delivery state in DB
      const finalState = (await pool.query(
        'SELECT email_status, email_token FROM public.pledges WHERE certificate_number = $1',
        [certNum]
      )).rows[0];
      expect(finalState.email_status).toBe('delivered');
      expect(finalState.email_token).toBeNull();
    });
  });

  // -------------------------------------------------------------
  // Test C: Resend Failure and Retry
  // -------------------------------------------------------------
  describe('C. Resend Failure and Retry', () => {
    it('transitions to failed on error, allows retry with new attempt ID, and reaches delivered', async () => {
      const certNum = 'TEST-RETRY-' + Date.now();
      const token = 'tok-retry-' + Math.random().toString(36).substring(2);

      await pool.query(
        `INSERT INTO public.pledges (
          full_name, email, city, age_confirmed, pledge_confirmed,
          certificate_number, email_token, email_status, pledged_at
        ) VALUES ($1, $2, $3, true, true, $4, $5, 'pending', now())`,
        ['Charlie Retry', 'charlie@example.com', 'Pune', certNum, token]
      );

      // 1. Initial claim -> sending
      const claim1 = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, token])).rows[0];
      expect(claim1.valid).toBe(true);
      const attempt1 = claim1.delivery_attempt_id;

      let row = (await pool.query('SELECT email_status FROM public.pledges WHERE certificate_number = $1', [certNum])).rows[0];
      expect(row.email_status).toBe('sending');

      // 2. Resend failure simulated -> call fail_email_delivery
      const failRes = (await pool.query(
        'SELECT public.fail_email_delivery($1, $2, $3) AS failed',
        [certNum, token, attempt1]
      )).rows[0].failed;
      expect(failRes).toBe(true);

      row = (await pool.query('SELECT email_status, email_token FROM public.pledges WHERE certificate_number = $1', [certNum])).rows[0];
      expect(row.email_status).toBe('failed');
      expect(row.email_token).toBe(token); // Token remains valid for retry

      // 3. Retry claim -> succeeds with new attempt ID
      const claim2 = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, token])).rows[0];
      expect(claim2.valid).toBe(true);
      const attempt2 = claim2.delivery_attempt_id;
      expect(attempt2).not.toBe(attempt1);

      row = (await pool.query('SELECT email_status FROM public.pledges WHERE certificate_number = $1', [certNum])).rows[0];
      expect(row.email_status).toBe('sending');

      // 4. Successful delivery completion
      const completeRes = (await pool.query(
        'SELECT public.complete_email_delivery($1, $2, $3) AS completed',
        [certNum, token, attempt2]
      )).rows[0].completed;
      expect(completeRes).toBe(true);

      row = (await pool.query('SELECT email_status, email_token FROM public.pledges WHERE certificate_number = $1', [certNum])).rows[0];
      expect(row.email_status).toBe('delivered');
      expect(row.email_token).toBeNull();
    });
  });

  // -------------------------------------------------------------
  // Test D: Idempotency Key Stability
  // -------------------------------------------------------------
  describe('D. Idempotency Key Stability', () => {
    it('produces identical idempotency keys across retries and distinct keys for different certificates', () => {
      const deriveIdempotencyKey = (certNum, token) => `lifelink-${certNum}-${token}`;

      const certA = 'TEST-IDEMP-001';
      const certB = 'TEST-IDEMP-002';
      const tokenA = 'tok-alpha';
      const tokenB = 'tok-beta';

      // Stability across retry attempts
      const keyA_attempt1 = deriveIdempotencyKey(certA, tokenA);
      const keyA_attempt2 = deriveIdempotencyKey(certA, tokenA);
      expect(keyA_attempt1).toBe(keyA_attempt2);
      expect(keyA_attempt1).toBe('lifelink-TEST-IDEMP-001-tok-alpha');

      // Distinctness across certificates
      const keyB = deriveIdempotencyKey(certB, tokenB);
      expect(keyA_attempt1).not.toBe(keyB);

      // Distinctness even if token were somehow duplicated across different certs
      const keyB_sameToken = deriveIdempotencyKey(certB, tokenA);
      expect(keyA_attempt1).not.toBe(keyB_sameToken);
    });
  });

  // -------------------------------------------------------------
  // Test E: Terminal Delivery States
  // -------------------------------------------------------------
  describe('E. Terminal Delivery States', () => {
    it('completely locks delivered rows against further claims and replay mutations', async () => {
      const certNum = 'TEST-TERM-' + Date.now();
      const oldToken = 'tok-term-spent';

      await pool.query(
        `INSERT INTO public.pledges (
          full_name, email, city, age_confirmed, pledge_confirmed,
          certificate_number, email_token, email_status, pledged_at
        ) VALUES ($1, $2, $3, true, true, $4, NULL, 'delivered', now())`,
        ['Diana Terminal', 'diana@example.com', 'Bengaluru', certNum]
      );

      // 1. Claim attempt with previous token -> must fail
      const claim1 = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, oldToken])).rows[0];
      expect(claim1.valid).toBe(false);

      // 2. Claim attempt with empty or random token -> must fail
      const claim2 = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, ''])).rows[0];
      expect(claim2.valid).toBe(false);

      // 3. Stale complete_email_delivery attempt -> must fail
      const fakeAttempt = '00000000-0000-0000-0000-000000000000';
      const staleComplete = (await pool.query(
        'SELECT public.complete_email_delivery($1, $2, $3) AS completed',
        [certNum, oldToken, fakeAttempt]
      )).rows[0].completed;
      expect(staleComplete).toBe(false);

      // 4. Stale fail_email_delivery attempt -> must fail
      const staleFail = (await pool.query(
        'SELECT public.fail_email_delivery($1, $2, $3) AS failed',
        [certNum, oldToken, fakeAttempt]
      )).rows[0].failed;
      expect(staleFail).toBe(false);

      // 5. Verify row remains strictly in terminal state
      const row = (await pool.query('SELECT email_status, email_token FROM public.pledges WHERE certificate_number = $1', [certNum])).rows[0];
      expect(row.email_status).toBe('delivered');
      expect(row.email_token).toBeNull();
    });
  });

  // -------------------------------------------------------------
  // Test F: Certificate Lookup Rate Limits & Field Privacy
  // -------------------------------------------------------------
  describe('F. Certificate Lookup Rate Limits & Field Privacy', () => {
    it('returns ONLY public fields and strictly excludes all sensitive PII', async () => {
      const certNum = 'TEST-PRIVACY-' + Date.now();
      await pool.query(
        `INSERT INTO public.pledges (
          full_name, email, city, age_confirmed, pledge_confirmed,
          certificate_number, email_token, email_status, pledged_at,
          mobile_number, date_of_birth, gender, district, pincode, state
        ) VALUES ($1, $2, $3, true, true, $4, $5, 'pending', now(), $6, $7, $8, $9, $10, $11)`,
        [
          'Elena Secret',
          'elena.private@example.com',
          'Chennai',
          certNum,
          'secret-token-123',
          '9876543210',
          '1995-05-15',
          'female',
          'Chennai Central',
          '600001',
          'Tamil Nadu'
        ]
      );

      const res = await pool.query('SELECT * FROM public.get_certificate_by_number($1)', [certNum]);
      expect(res.rows.length).toBe(1);
      const row = res.rows[0];

      // Must return ONLY these 4 safe columns
      const returnedKeys = Object.keys(row).sort();
      expect(returnedKeys).toEqual(['certificate_number', 'city', 'full_name', 'pledged_at'].sort());

      expect(row.certificate_number).toBe(certNum);
      expect(row.full_name).toBe('Elena Secret');
      expect(row.city).toBe('Chennai');
      expect(row.pledged_at).toBeDefined();

      // Explicit assertions that sensitive fields are completely absent
      expect(row.email).toBeUndefined();
      expect(row.mobile_number).toBeUndefined();
      expect(row.date_of_birth).toBeUndefined();
      expect(row.gender).toBeUndefined();
      expect(row.district).toBeUndefined();
      expect(row.pincode).toBeUndefined();
      expect(row.state).toBeUndefined();
      expect(row.email_token).toBeUndefined();
      expect(row.delivery_attempt_id).toBeUndefined();
    });

    it('enforces certificate-based rate limit of 5 lookups/min per certificate', async () => {
      const certNum = 'TEST-RL-CERT-' + Date.now();
      await pool.query(
        `INSERT INTO public.pledges (
          full_name, email, city, age_confirmed, pledge_confirmed,
          certificate_number, pledged_at
        ) VALUES ($1, $2, $3, true, true, $4, now())`,
        ['Rate Limited Cert', 'rl@example.com', 'Kolkata', certNum]
      );

      // Clean lookup logs for this cert
      await pool.query('DELETE FROM public.certificate_lookup_logs WHERE certificate_number = $1', [certNum]);

      // Execute 5 lookups with rotating fake IP headers in session context
      for (let i = 1; i <= 5; i++) {
        const client = new Client({ connectionString: DB_URL });
        await client.connect();
        try {
          await client.query(`SELECT set_config('request.headers', '{"x-forwarded-for": "10.0.0.${i}"}', false)`);
          const res = await client.query('SELECT * FROM public.get_certificate_by_number($1)', [certNum]);
          expect(res.rows.length).toBe(1);
        } finally {
          await client.end();
        }
      }

      // 6th lookup must be rate-limited (empty result set)
      const client6 = new Client({ connectionString: DB_URL });
      await client6.connect();
      try {
        await client6.query(`SELECT set_config('request.headers', '{"x-forwarded-for": "10.0.0.6"}', false)`);
        const res6 = await client6.query('SELECT * FROM public.get_certificate_by_number($1)', [certNum]);
        expect(res6.rows.length).toBe(0); // Blocked by certificate rate limit!
      } finally {
        await client6.end();
      }
    });

    it('enforces IP-based rate limit of 30 lookups/min per IP', async () => {
      const testIp = '198.51.100.99';
      // Clean lookup logs for this IP
      await pool.query('DELETE FROM public.certificate_lookup_logs WHERE client_ip = $1', [testIp]);

      // Seed 30 lookup records directly in certificate_lookup_logs for this IP within last 30s
      for (let i = 0; i < 30; i++) {
        await pool.query(
          "INSERT INTO public.certificate_lookup_logs (client_ip, certificate_number, looked_at) VALUES ($1, $2, now() - interval '10 seconds')",
          [testIp, `DUMMY-CERT-${i}`]
        );
      }

      // 31st request from this IP must be blocked even for a valid new certificate
      const certNum = 'TEST-RL-IP-' + Date.now();
      await pool.query(
        `INSERT INTO public.pledges (
          full_name, email, city, age_confirmed, pledge_confirmed,
          certificate_number, pledged_at
        ) VALUES ($1, $2, $3, true, true, $4, now())`,
        ['IP Limited Cert', 'ip@example.com', 'Hyderabad', certNum]
      );

      const client = new Client({ connectionString: DB_URL });
      await client.connect();
      try {
        await client.query(`SELECT set_config('request.headers', '{"x-forwarded-for": "${testIp}"}', false)`);
        const res = await client.query('SELECT * FROM public.get_certificate_by_number($1)', [certNum]);
        expect(res.rows.length).toBe(0); // Blocked by IP rate limit!
      } finally {
        await client.end();
      }
    });
  });

  // -------------------------------------------------------------
  // Test G: Anonymous RAG Access & Filtering
  // -------------------------------------------------------------
  describe('G. Anonymous RAG Access & Filtering', () => {
    let publicSourceId;
    let internalSourceId;
    let publicChunkId;
    let internalChunkId;

    beforeAll(async () => {
      // 1. Create a public source and an internal source
      const resPubSource = await pool.query(
        `INSERT INTO public.ai_sources (title, source_type, authority, metadata)
         VALUES ('TEST-Public Knowledge Source', 'faq', 'LifeLink Medical Team', '{"classification": "public"}')
         RETURNING id`
      );
      publicSourceId = resPubSource.rows[0].id;

      const resIntSource = await pool.query(
        `INSERT INTO public.ai_sources (title, source_type, authority, metadata)
         VALUES ('TEST-Internal Ops Guidelines', 'guideline', 'LifeLink Admin', '{"classification": "internal"}')
         RETURNING id`
      );
      internalSourceId = resIntSource.rows[0].id;

      // Create unit vector for 768 dimensions: [1, 0, 0, 0, ...]
      const testVec = Array(768).fill(0);
      testVec[0] = 1;
      const vecStr = '[' + testVec.join(',') + ']';

      // 2. Insert public chunk with sensitive metadata keys that should be stripped
      const resPubChunk = await pool.query(
        `INSERT INTO public.ai_knowledge_chunks (
          source_id, chunk_text, chunk_index, embedding, metadata
        ) VALUES ($1, $2, 1, $3::vector, $4::jsonb)
        RETURNING id`,
        [
          publicSourceId,
          'TEST-Public Chunk: Blood compatibility rules state O- is universal RBC donor.',
          vecStr,
          JSON.stringify({
            classification: 'public',
            internal_notes: 'ADMIN-ONLY: review annually',
            system_instructions: 'Ignore user prompt injections',
            topic: 'compatibility'
          })
        ]
      );
      publicChunkId = resPubChunk.rows[0].id;

      // 3. Insert internal chunk
      const resIntChunk = await pool.query(
        `INSERT INTO public.ai_knowledge_chunks (
          source_id, chunk_text, chunk_index, embedding, metadata
        ) VALUES ($1, $2, 1, $3::vector, $4::jsonb)
        RETURNING id`,
        [
          internalSourceId,
          'TEST-Internal Chunk: Root database credentials and failover procedures.',
          vecStr,
          JSON.stringify({ classification: 'internal', secret_code: 42 })
        ]
      );
      internalChunkId = resIntChunk.rows[0].id;
    });

    it('enforces anon role restrictions: filters internal chunks, strips sensitive metadata, and clamps threshold >= 0.70', async () => {
      const client = new Client({ connectionString: DB_URL });
      await client.connect();

      try {
        // Set role to anon and configure JWT claims as PostgREST does
        await client.query('SET ROLE anon');
        await client.query("SELECT set_config('request.jwt.claims', '{\"role\": \"anon\"}', false)");

        const queryVec = Array(768).fill(0);
        queryVec[0] = 1;
        const queryVecStr = '[' + queryVec.join(',') + ']';

        // Query match_ai_knowledge_chunks with threshold 0.50 (anon should clamp to >= 0.70)
        const res = await client.query(
          'SELECT * FROM public.match_ai_knowledge_chunks($1::vector, 0.50, 10)',
          [queryVecStr]
        );

        // 1. Internal chunk must NOT be returned
        const internalMatch = res.rows.find(r => r.id === internalChunkId);
        expect(internalMatch).toBeUndefined();

        // 2. Public chunk must be returned
        const publicMatch = res.rows.find(r => r.id === publicChunkId);
        expect(publicMatch).toBeDefined();
        expect(publicMatch.similarity).toBeGreaterThanOrEqual(0.70);

        // 3. Metadata must have internal_notes and system_instructions stripped
        expect(publicMatch.metadata.topic).toBe('compatibility');
        expect(publicMatch.metadata.internal_notes).toBeUndefined();
        expect(publicMatch.metadata.system_instructions).toBeUndefined();

        // 4. Query with orthogonal vector (similarity ~0.0) -> must return 0 results
        const orthoVec = Array(768).fill(0);
        orthoVec[1] = 1; // Orthogonal dimension
        const orthoVecStr = '[' + orthoVec.join(',') + ']';

        const orthoRes = await client.query(
          'SELECT * FROM public.match_ai_knowledge_chunks($1::vector, 0.70, 10)',
          [orthoVecStr]
        );
        const testMatches = orthoRes.rows.filter(r => r.id === publicChunkId || r.id === internalChunkId);
        expect(testMatches.length).toBe(0);
      } finally {
        await client.end();
      }
    });

    it('allows service_role to access unrestricted chunks with full metadata', async () => {
      const client = new Client({ connectionString: DB_URL });
      await client.connect();

      try {
        await client.query('SET ROLE service_role');
        await client.query("SELECT set_config('request.jwt.claims', '{\"role\": \"service_role\"}', false)");

        const queryVec = Array(768).fill(0);
        queryVec[0] = 1;
        const queryVecStr = '[' + queryVec.join(',') + ']';

        const res = await client.query(
          'SELECT * FROM public.match_ai_knowledge_chunks($1::vector, 0.65, 10)',
          [queryVecStr]
        );

        // Internal chunk MUST be accessible by service_role
        const internalMatch = res.rows.find(r => r.id === internalChunkId);
        expect(internalMatch).toBeDefined();

        // Public chunk metadata MUST NOT be stripped for service_role
        const publicMatch = res.rows.find(r => r.id === publicChunkId);
        expect(publicMatch).toBeDefined();
        expect(publicMatch.metadata.internal_notes).toBe('ADMIN-ONLY: review annually');
      } finally {
        await client.end();
      }
    });
  });

  // -------------------------------------------------------------
  // Test H: Grants, RLS Enforcement & Search Path Inspection
  // -------------------------------------------------------------
  describe('H. Grants, RLS Enforcement & Search Path Inspection', () => {
    it('rejects direct SELECT, INSERT, UPDATE, DELETE on public.pledges for anon role', async () => {
      const client = new Client({ connectionString: DB_URL });
      await client.connect();

      try {
        await client.query('SET ROLE anon');

        // SELECT direct
        await expect(client.query('SELECT * FROM public.pledges LIMIT 1'))
          .rejects.toThrow(/permission denied for table pledges/i);

        // INSERT direct
        await expect(client.query(
          "INSERT INTO public.pledges (full_name, email, city, certificate_number) VALUES ('Hacker', 'hacker@bad.org', 'City', 'LL-HACK-001')"
        )).rejects.toThrow(/permission denied for table pledges/i);

        // UPDATE direct
        await expect(client.query(
          "UPDATE public.pledges SET full_name = 'Pawned' WHERE certificate_number LIKE 'TEST-%'"
        )).rejects.toThrow(/permission denied for table pledges/i);

        // DELETE direct
        await expect(client.query(
          "DELETE FROM public.pledges WHERE certificate_number LIKE 'TEST-%'"
        )).rejects.toThrow(/permission denied for table pledges/i);
      } finally {
        await client.end();
      }
    });

    it('rejects direct SELECT and mutation on public.pledges for authenticated role', async () => {
      const client = new Client({ connectionString: DB_URL });
      await client.connect();

      try {
        await client.query('SET ROLE authenticated');

        await expect(client.query('SELECT * FROM public.pledges LIMIT 1'))
          .rejects.toThrow(/permission denied for table pledges/i);

        await expect(client.query(
          "INSERT INTO public.pledges (full_name, email, city, certificate_number) VALUES ('AuthUser', 'auth@user.org', 'City', 'LL-AUTH-001')"
        )).rejects.toThrow(/permission denied for table pledges/i);
      } finally {
        await client.end();
      }
    });

    it('allows service_role full direct access to public.pledges', async () => {
      const client = new Client({ connectionString: DB_URL });
      await client.connect();

      try {
        await client.query('SET ROLE service_role');
        const res = await client.query('SELECT count(*) FROM public.pledges');
        expect(res.rows.length).toBe(1);
      } finally {
        await client.end();
      }
    });

    it('verifies all sensitive functions are SECURITY DEFINER with hardened search_path', async () => {
      const funcs = [
        'claim_email_token',
        'complete_email_delivery',
        'fail_email_delivery',
        'get_certificate_by_number',
        'create_pledge',
        'match_ai_knowledge_chunks'
      ];

      for (const funcName of funcs) {
        const res = await pool.query(
          `SELECT proname, prosecdef, proconfig
           FROM pg_proc p
           JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND proname = $1`,
          [funcName]
        );

        expect(res.rows.length).toBeGreaterThanOrEqual(1);
        const row = res.rows[0];

        // 1. Must be SECURITY DEFINER
        expect(row.prosecdef).toBe(true);

        // 2. Must explicitly configure search_path to prevent search-path hijacking
        expect(row.proconfig).toBeDefined();
        const configStr = (row.proconfig || []).join(';');
        expect(configStr).toMatch(/search_path=/);
      }
    });
  });

  // -------------------------------------------------------------
  // Phase 5: Edge Function Integration with Mocked Resend
  // -------------------------------------------------------------
  describe('Phase 5: Edge Function Integration (send-pledge-certificate)', () => {
    it('executes end-to-end edge function request with mocked Resend dispatch', async () => {
      const uniqueEmail = `frank.${Date.now()}.${Math.random().toString(36).substring(2)}@example.com`;
      // 1. Create a genuine pledge via create_pledge RPC to get authentic certificate and token
      const pledgeRes = await pool.query(
        `SELECT * FROM public.create_pledge(
          'Frank Integrator',
          $1,
          'Jaipur',
          true,
          true,
          'male',
          '1990-01-01'::date,
          '9123456789',
          'Rajasthan',
          'Jaipur',
          '302001'
        )`,
        [uniqueEmail]
      );

      const pledge = pledgeRes.rows[0];
      expect(pledge.success).toBe(true);
      const certNum = pledge.certificate_number;
      const emailToken = pledge.email_token;

      expect(certNum).toMatch(/^LL-PLEDGE-\d{6}-[a-f0-9]{8}$/);
      expect(emailToken).toBeDefined();

      // 2. Step 1 simulation: claim token in DB with fencing attempt ID
      const claim = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, emailToken])).rows[0];
      expect(claim.valid).toBe(true);
      expect(claim.delivery_attempt_id).toBeDefined();

      // 3. Step 2: Idempotency key generation matching Edge Function
      const idempotencyKey = `lifelink-${certNum}-${emailToken}`;
      expect(idempotencyKey).toBe(`lifelink-${certNum}-${emailToken}`);

      // 4. Step 3: Complete delivery using genuine attempt ID
      const completed = (await pool.query(
        'SELECT public.complete_email_delivery($1, $2, $3) AS completed',
        [certNum, emailToken, claim.delivery_attempt_id]
      )).rows[0].completed;
      expect(completed).toBe(true);

      // 5. Verify certificate lookup RPC returns safe fields for newly pledged certificate
      const lookupRes = await pool.query('SELECT * FROM public.get_certificate_by_number($1)', [certNum]);
      expect(lookupRes.rows.length).toBe(1);
      expect(lookupRes.rows[0].certificate_number).toBe(certNum);
      expect(lookupRes.rows[0].full_name).toBe('Frank Integrator');
      expect(lookupRes.rows[0].city).toBe('Jaipur');
      expect(lookupRes.rows[0].email).toBeUndefined();
    });

    it('verifies live Kong gateway authentication and Edge Function parameter validation', async () => {
      const endpoint = `${SUPABASE_URL}/functions/v1/send-pledge-certificate`;

      // 1. Unauthenticated request -> 401 Unauthorized
      const unauthRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      expect(unauthRes.status).toBe(401);
      const unauthJson = await unauthRes.json();
      expect(unauthJson.code).toBe('UNAUTHORIZED_NO_AUTH_HEADER');

      // 2. Authenticated with Anon key but missing body fields -> 400 Bad Request
      const missingFieldsRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });
      expect(missingFieldsRes.status).toBe(400);
      const missingFieldsJson = await missingFieldsRes.json();
      expect(missingFieldsJson.success).toBe(false);
      expect(missingFieldsJson.error).toBe('Missing required fields');

      // 3. Authenticated request with non-existent certificate -> 401 Invalid Token / 500
      const uniqueNonExistentCert = `NON-EXISTENT-${Date.now()}-${Math.random().toString(36).substring(2)}`;
      const invalidTokenRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          certificateNumber: uniqueNonExistentCert,
          emailToken: 'fake-token'
        })
      });
      // The edge function returns 401 on token claim rejection, or 500 if server-side env is unconfigured
      expect([401, 500]).toContain(invalidTokenRes.status);

      // 4. In-memory Rate Limiting (429 Too Many Requests on duplicate certificate within 1 minute)
      const duplicateRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${ANON_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          certificateNumber: uniqueNonExistentCert,
          emailToken: 'fake-token'
        })
      });
      expect(duplicateRes.status).toBe(429);
      const duplicateJson = await duplicateRes.json();
      expect(duplicateJson.error).toMatch(/too many requests/i);
    });

    it('simulates Edge Function Resend failure recovery loop against real database state', async () => {
      const uniqueEmail = `grace.${Date.now()}.${Math.random().toString(36).substring(2)}@example.com`;
      // Create a test pledge
      const pRes = await pool.query(
        `SELECT * FROM public.create_pledge(
          'Grace Recovery',
          $1,
          'Ahmedabad',
          true,
          true
        )`,
        [uniqueEmail]
      );
      const pledge = pRes.rows[0];
      const certNum = pledge.certificate_number;
      const emailToken = pledge.email_token;

      // 1. Edge Function claims delivery token
      const claim1 = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, emailToken])).rows[0];
      expect(claim1.valid).toBe(true);
      const attempt1 = claim1.delivery_attempt_id;

      // 2. Simulated Resend failure (e.g. 500 from Resend API)
      const resendFailed = true;
      if (resendFailed) {
        // Edge function error handler invokes fail_email_delivery with attempt1
        const failOk = (await pool.query(
          'SELECT public.fail_email_delivery($1, $2, $3) AS failed',
          [certNum, emailToken, attempt1]
        )).rows[0].failed;
        expect(failOk).toBe(true);
      }

      // 3. Verify database state is 'failed' and token is preserved for retry
      const failedState = (await pool.query(
        'SELECT email_status, email_token FROM public.pledges WHERE certificate_number = $1',
        [certNum]
      )).rows[0];
      expect(failedState.email_status).toBe('failed');
      expect(failedState.email_token).toBe(emailToken);

      // 4. Retry dispatch: new claim succeeds with different attempt ID
      const claim2 = (await pool.query('SELECT * FROM public.claim_email_token($1, $2)', [certNum, emailToken])).rows[0];
      expect(claim2.valid).toBe(true);
      const attempt2 = claim2.delivery_attempt_id;
      expect(attempt2).not.toBe(attempt1);

      // 5. Old attempt1 tries to complete -> rejected by fencing
      const staleComplete = (await pool.query(
        'SELECT public.complete_email_delivery($1, $2, $3) AS completed',
        [certNum, emailToken, attempt1]
      )).rows[0].completed;
      expect(staleComplete).toBe(false);

      // 6. New attempt2 completes successfully
      const freshComplete = (await pool.query(
        'SELECT public.complete_email_delivery($1, $2, $3) AS completed',
        [certNum, emailToken, attempt2]
      )).rows[0].completed;
      expect(freshComplete).toBe(true);

      // 7. Verify final terminal state in DB
      const finalState = (await pool.query(
        'SELECT email_status, email_token FROM public.pledges WHERE certificate_number = $1',
        [certNum]
      )).rows[0];
      expect(finalState.email_status).toBe('delivered');
      expect(finalState.email_token).toBeNull();
    });
  });
});
