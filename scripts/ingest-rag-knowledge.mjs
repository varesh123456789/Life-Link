/**
 * Standalone Ingestion Script for Karishma Text-RAG MVP
 * Source: docs/LifeLink_Project_Knowledge_Dossier.md
 * 
 * Rules:
 * - Deterministic chunking preserving Markdown section context
 * - ~300-600 tokens per chunk (~1200-2400 chars) with small overlap
 * - Metadata: section, heading, chunk_index, source/version information
 * - Embeddings: gemini-embedding-001 (768 dimensions)
 * - Target: ai_sources, ai_knowledge_chunks in Supabase
 * - Secrets from environment variables ONLY (never hard-coded, never logged)
 * - Safe dry-run support via --dry-run flag
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const SOURCE_FILE_REL = "docs/LifeLink_Project_Knowledge_Dossier.md";
const SOURCE_FILE_ABS = path.join(REPO_ROOT, SOURCE_FILE_REL);
const SOURCE_TITLE = "Life-Link Project Knowledge Dossier";
const SOURCE_SLUG = "lifelink_project_dossier";
const SOURCE_VERSION = "1.0";
const SOURCE_AUTHORITY = "official_dossier";
const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSION = 768;
const EXPECTED_PROJECT_REF = "mnyogjtdcmjeslbnvbsg";
const LOCK_FILE_PATH = path.join(REPO_ROOT, ".rag-ingestion.lock");

/**
 * Checks whether a given process PID is currently alive on the OS.
 */
export function isProcessAlive(pid) {
  if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (err.code === "ESRCH") {
      return false; // Process confirmed not running
    }
    if (err.code === "EPERM") {
      return true; // Process exists but different user/permissions
    }
    return true; // Conservative fallback: assume alive
  }
}

/**
 * Acquires a local process lock using atomic file creation (wx flag).
 * Prevents concurrent runs on the same machine/CI runner.
 * 
 * Rules:
 * - A lock is NEVER considered stale solely because of age (even > 30 minutes).
 * - Fails closed on malformed, empty or unparseable lockfiles: stops ingestion and requires manual inspection.
 * - Only reclaims when owning PID is confirmed dead (!isProcessAlive).
 * - Records processInstanceId and processStartTime to safeguard against PID reuse and subsequent run releases.
 */
export function acquireLocalLock(lockPath = LOCK_FILE_PATH, options = {}) {
  const pid = options.pid || process.pid;
  const runId = options.runId || null;
  const processInstanceId = options.processInstanceId || crypto.randomUUID();
  const processStartTime = options.processStartTime || (Date.now() - Math.round(process.uptime() * 1000));

  const lockPayload = JSON.stringify({
    pid,
    runId,
    processInstanceId,
    processStartTime,
    timestamp: Date.now(),
    createdAt: new Date().toISOString(),
  });

  try {
    const fd = fs.openSync(lockPath, "wx");
    fs.writeFileSync(fd, lockPayload, "utf8");
    fs.closeSync(fd);
    return true;
  } catch (err) {
    if (err.code === "EEXIST") {
      let lockInfo = null;
      try {
        const content = fs.readFileSync(lockPath, "utf8");
        lockInfo = JSON.parse(content);
      } catch (_) {
        // FAIL CLOSED: Never automatically reclaim malformed, empty or unparseable lockfiles
        throw new Error(
          `[CONCURRENCY GUARD] Ingestion aborted: Corrupted, empty, or unparseable lockfile detected at ${lockPath}. Automatic reclamation is prohibited to prevent data races. Manual lock inspection is required.`
        );
      }

      if (!lockInfo || typeof lockInfo !== "object" || typeof lockInfo.pid !== "number" || lockInfo.pid <= 0) {
        // FAIL CLOSED on malformed payload structure
        throw new Error(
          `[CONCURRENCY GUARD] Ingestion aborted: Malformed lockfile payload detected at ${lockPath}. Automatic reclamation is prohibited to prevent data races. Manual lock inspection is required.`
        );
      }

      const alive = isProcessAlive(lockInfo.pid);
      const ageMs = Date.now() - (lockInfo.timestamp || 0);
      const ageSec = Math.round(ageMs / 1000);

      if (!alive) {
        console.warn(
          `[CONCURRENCY GUARD] Dead process lock detected (PID: ${lockInfo.pid}, active for ${ageSec}s). Reclaiming dead lock.`
        );
        try { fs.unlinkSync(lockPath); } catch (_) {}
        return acquireLocalLock(lockPath, options);
      }

      // Owning process is alive: lock is valid and MUST NOT be reclaimed, regardless of age
      throw new Error(
        `[CONCURRENCY GUARD] Ingestion aborted: Another RAG ingestion process is currently active (PID: ${lockInfo.pid}, runId: ${lockInfo.runId || "unknown"}, active for ${ageSec}s, lockfile present at ${lockPath}). Simultaneous runs are disallowed.`
      );
    }
    throw err;
  }
}

/**
 * Releases the local process lock.
 * Ensures a process cannot accidentally delete another process's or a subsequent run's lock.
 */
export function releaseLocalLock(lockPath = LOCK_FILE_PATH, options = {}) {
  const expectedPid = options.pid || process.pid;
  const expectedRunId = options.runId || null;
  const expectedInstanceId = options.processInstanceId || null;

  try {
    if (!fs.existsSync(lockPath)) {
      return;
    }

    let lockInfo = null;
    try {
      const content = fs.readFileSync(lockPath, "utf8");
      lockInfo = JSON.parse(content);
    } catch (_) {
      // If unparseable, fail closed: do not blindly delete an unknown lockfile
      console.warn(
        `[CONCURRENCY GUARD] Warning: Refusing to delete unparseable lockfile ${lockPath} during release. Manual inspection required.`
      );
      return;
    }

    // Guard 1: Never release a lockfile owned by another OS process PID
    if (lockInfo && typeof lockInfo.pid === "number" && lockInfo.pid !== expectedPid) {
      console.warn(
        `[CONCURRENCY GUARD] Warning: Refusing to release lockfile ${lockPath} owned by another process (PID: ${lockInfo.pid}, expected: ${expectedPid}).`
      );
      return;
    }

    // Guard 2: Never release a lockfile belonging to a subsequent run
    if (expectedRunId && lockInfo && lockInfo.runId && lockInfo.runId !== expectedRunId) {
      console.warn(
        `[CONCURRENCY GUARD] Warning: Refusing to release lockfile ${lockPath} with mismatched runId (${lockInfo.runId} !== ${expectedRunId}). Lock belongs to a subsequent run.`
      );
      return;
    }

    // Guard 3: Never release a lockfile belonging to a different process instance
    if (expectedInstanceId && lockInfo && lockInfo.processInstanceId && lockInfo.processInstanceId !== expectedInstanceId) {
      console.warn(
        `[CONCURRENCY GUARD] Warning: Refusing to release lockfile ${lockPath} with mismatched processInstanceId (${lockInfo.processInstanceId} !== ${expectedInstanceId}). Lock belongs to another instance.`
      );
      return;
    }

    fs.unlinkSync(lockPath);
  } catch (err) {
    console.warn(`[CONCURRENCY GUARD] Warning: Failed to release lockfile ${lockPath}: ${err.message}`);
  }
}

/**
 * Approximate token count (~4 characters per token for English markdown text)
 */
function estimateTokens(text) {
  return Math.ceil((text || "").trim().length / 4);
}

/**
 * Deterministically chunks the Life-Link Knowledge Dossier into structured chunks.
 * Preserves section headers and context for each chunk.
 */
export function chunkDossier(rawMarkdown) {
  const lines = rawMarkdown.split(/\r?\n/);
  const sections = [];
  let currentHeading = null;
  let currentLines = [];
  let preamble = "";

  for (const line of lines) {
    if (line.startsWith("## ")) {
      if (currentHeading === null) {
        preamble = currentLines.join("\n").trim();
      } else {
        sections.push({
          heading: currentHeading,
          text: currentLines.join("\n").trim(),
        });
      }
      currentHeading = line.replace(/^##\s+/, "").trim();
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }

  if (currentHeading !== null && currentLines.length > 0) {
    sections.push({
      heading: currentHeading,
      text: currentLines.join("\n").trim(),
    });
  }

  // Prepend preamble to first section if present
  if (preamble && sections.length > 0) {
    sections[0].text = `${preamble}\n\n${sections[0].text}`.trim();
  }

  const chunks = [];
  let globalChunkIndex = 0;

  for (const sec of sections) {
    const heading = sec.heading;
    const body = sec.text;
    if (!body) continue;

    // Extract section number if present
    const secNumMatch = heading.match(/SECTION\s+(\d+)/i) || heading.match(/APPENDIX\s+([A-Z])/i);
    const sectionNum = secNumMatch ? secNumMatch[1] : null;

    // Check size in estimated tokens (~4 chars/token)
    // Target: 300 - 600 tokens (1200 - 2400 chars)
    const MAX_CHUNK_CHARS = 1800; // ~450 tokens
    const OVERLAP_CHARS = 200;    // ~50 tokens

    if (body.length <= MAX_CHUNK_CHARS) {
      // Small section fits in one chunk cleanly
      const chunkText = `## ${heading}\n\n${body}`;
      chunks.push({
        chunk_index: globalChunkIndex++,
        heading,
        section_number: sectionNum,
        chunk_text: chunkText,
        char_count: chunkText.length,
        token_estimate: estimateTokens(chunkText),
        metadata: {
          section: heading,
          section_number: sectionNum,
          heading,
          source_file: SOURCE_FILE_REL,
          source_title: SOURCE_TITLE,
          version: SOURCE_VERSION,
          authority: SOURCE_AUTHORITY,
        },
      });
    } else {
      // Split larger section cleanly by paragraphs or subheadings
      const paragraphs = body.split(/\n\n+/);
      let currentSubChunk = [];
      let currentLength = 0;
      let subIndex = 0;

      for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
        const p = paragraphs[pIdx].trim();
        if (!p) continue;

        if (currentLength + p.length > MAX_CHUNK_CHARS && currentSubChunk.length > 0) {
          const joinedBody = currentSubChunk.join("\n\n");
          const chunkText = `## ${heading} (Part ${subIndex + 1})\n\n${joinedBody}`;
          chunks.push({
            chunk_index: globalChunkIndex++,
            heading,
            section_number: sectionNum,
            sub_index: subIndex++,
            chunk_text: chunkText,
            char_count: chunkText.length,
            token_estimate: estimateTokens(chunkText),
            metadata: {
              section: heading,
              section_number: sectionNum,
              heading: `${heading} (Part ${subIndex})`,
              sub_index: subIndex - 1,
              source_file: SOURCE_FILE_REL,
              source_title: SOURCE_TITLE,
              version: SOURCE_VERSION,
              authority: SOURCE_AUTHORITY,
            },
          });

          // Small overlap: carry last paragraph if small or slice last chars
          const lastP = currentSubChunk[currentSubChunk.length - 1];
          if (lastP && lastP.length < OVERLAP_CHARS) {
            currentSubChunk = [lastP, p];
            currentLength = lastP.length + p.length;
          } else {
            currentSubChunk = [p];
            currentLength = p.length;
          }
        } else {
          currentSubChunk.push(p);
          currentLength += p.length;
        }
      }

      if (currentSubChunk.length > 0) {
        const joinedBody = currentSubChunk.join("\n\n");
        const chunkText = `## ${heading} (Part ${subIndex + 1})\n\n${joinedBody}`;
        chunks.push({
          chunk_index: globalChunkIndex++,
          heading,
          section_number: sectionNum,
          sub_index: subIndex++,
          chunk_text: chunkText,
          char_count: chunkText.length,
          token_estimate: estimateTokens(chunkText),
          metadata: {
            section: heading,
            section_number: sectionNum,
            heading: `${heading} (Part ${subIndex})`,
            sub_index: subIndex - 1,
            source_file: SOURCE_FILE_REL,
            source_title: SOURCE_TITLE,
            version: SOURCE_VERSION,
            authority: SOURCE_AUTHORITY,
          },
        });
      }
    }
  }

  return chunks;
}

/**
 * Generate embedding using Gemini REST API (gemini-embedding-001, 768 dimensions)
 */
export async function fetchGeminiEmbedding(text, apiKey, title = "") {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent`;
  
  const payload = {
    model: `models/${EMBEDDING_MODEL}`,
    content: {
      parts: [{ text }],
    },
    outputDimensionality: EMBEDDING_DIMENSION,
    taskType: "RETRIEVAL_DOCUMENT",
  };

  if (title) {
    payload.title = title;
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini Embedding API error HTTP ${response.status}: ${errText}`);
  }

  const json = await response.json();
  const values = json?.embedding?.values;
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSION) {
    throw new Error(`Invalid embedding vector returned: expected ${EMBEDDING_DIMENSION} dimensions, got ${values?.length}`);
  }

  return values;
}

/**
 * Phase 2.4.4: Pre-generates and validates all embeddings in memory.
 * Halts immediately on any failure with zero database modifications.
 */
export async function generateAllEmbeddings(
  chunks,
  apiKey,
  fetcherFn = fetchGeminiEmbedding,
  onProgress = null
) {
  const embeddedChunks = [];
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    if (onProgress) {
      onProgress(i, chunks.length, chunk.heading);
    }
    const embedding = await fetcherFn(chunk.chunk_text, apiKey, chunk.heading);
    if (!Array.isArray(embedding) || embedding.length !== EMBEDDING_DIMENSION) {
      throw new Error(
        `Embedding validation failed for chunk ${i}: expected ${EMBEDDING_DIMENSION} dimensions, got ${embedding?.length}`
      );
    }
    // Check that vector contains valid finite numbers
    if (embedding.some((v) => typeof v !== "number" || isNaN(v) || !isFinite(v))) {
      throw new Error(`Embedding vector contains invalid numbers in chunk ${i}`);
    }
    embeddedChunks.push({
      ...chunk,
      embedding,
    });
  }
  return embeddedChunks;
}

/**
 * Phase 2.4.4: Safe replacement strategy.
 * 1. Snapshots existing production chunk IDs for source.
 * 2. Assigns a unique ingestion_run_id and explicit UUIDs to all new chunks.
 * 3. Inserts all new chunks in batches, tracking successfully inserted IDs.
 * 4. Post-insert verification gate: confirms exact expected count and chunk indices.
 * 5. If insert or verification fails: rolls back only the newly inserted chunk IDs. Old chunks remain 100% active.
 * 6. Only after 100% verification success: deletes old chunks by their exact IDs.
 */
export async function performSafeReplacement(supabaseClient, sourceId, embeddedChunks, options = {}) {
  const runId = options.runId || `run_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const batchSize = options.batchSize || 5;
  const onLog = options.onLog || console.log;

  // Step 1: Snapshot existing chunks
  onLog(`[SAFE-REPLACE] Querying existing active chunks for source ${sourceId}...`);
  const { data: existingRows, error: snapErr } = await supabaseClient
    .from("ai_knowledge_chunks")
    .select("id")
    .eq("source_id", sourceId);

  if (snapErr) {
    throw new Error(`Failed to snapshot existing chunks: ${snapErr.message}`);
  }

  const oldChunkIds = (existingRows || []).map((r) => r.id);
  onLog(`[SAFE-REPLACE] Found ${oldChunkIds.length} existing active chunks (preserved during insertion).`);

  // Step 2: Prepare new records with explicit UUIDs and ingestion_run_id
  const chunksToInsert = embeddedChunks.map((chunk) => {
    const chunkId = crypto.randomUUID();
    return {
      id: chunkId,
      source_id: sourceId,
      chunk_text: chunk.chunk_text,
      chunk_index: chunk.chunk_index,
      metadata: {
        ...chunk.metadata,
        ingestion_run_id: runId,
        ingested_at: new Date().toISOString(),
      },
      embedding: chunk.embedding,
    };
  });

  const newChunkIds = chunksToInsert.map((c) => c.id);
  const successfullyInsertedIds = [];

  // Step 3: Batch insertion with automatic rollback on error
  onLog(`[SAFE-REPLACE] Inserting ${chunksToInsert.length} replacement chunks in batches of ${batchSize} (run: ${runId})...`);

  try {
    for (let i = 0; i < chunksToInsert.length; i += batchSize) {
      const batch = chunksToInsert.slice(i, i + batchSize);
      const batchIds = batch.map((b) => b.id);

      const { error: insertErr } = await supabaseClient
        .from("ai_knowledge_chunks")
        .insert(batch);

      if (insertErr) {
        throw new Error(`Batch insertion failed at chunk ${i}..${i + batch.length - 1}: ${insertErr.message}`);
      }

      successfullyInsertedIds.push(...batchIds);
      onLog(`  - Inserted batch ${Math.floor(i / batchSize) + 1} (${successfullyInsertedIds.length}/${chunksToInsert.length})`);
    }

    // Step 4: Post-insert Verification Gate
    onLog(`[SAFE-REPLACE] Verifying replacement chunks in database...`);
    const { data: verifiedRows, error: verifyErr } = await supabaseClient
      .from("ai_knowledge_chunks")
      .select("id, chunk_index")
      .eq("source_id", sourceId)
      .in("id", newChunkIds);

    if (verifyErr) {
      throw new Error(`Verification query failed: ${verifyErr.message}`);
    }

    if (!verifiedRows || verifiedRows.length !== chunksToInsert.length) {
      throw new Error(
        `Verification count mismatch: expected ${chunksToInsert.length} rows, found ${verifiedRows?.length || 0}`
      );
    }

    // Check chunk_index coverage
    const verifiedIndices = new Set(verifiedRows.map((r) => r.chunk_index));
    for (let idx = 0; idx < chunksToInsert.length; idx++) {
      if (!verifiedIndices.has(idx)) {
        throw new Error(`Verification failed: missing expected chunk_index ${idx}`);
      }
    }

    onLog(`[SAFE-REPLACE] Verification PASSED: exactly ${verifiedRows.length} replacement chunks verified.`);

    // Step 5: Concurrency Guard — Pre-Retirement State Verification
    onLog(`[SAFE-REPLACE] Running pre-retirement concurrency verification...`);
    const { data: allCurrentRows, error: concurrencyErr } = await supabaseClient
      .from("ai_knowledge_chunks")
      .select("id, metadata")
      .eq("source_id", sourceId);

    if (concurrencyErr) {
      throw new Error(`Concurrency check query failed before retiring old chunks: ${concurrencyErr.message}`);
    }

    const oldIdSet = new Set(oldChunkIds);
    const foreignRows = (allCurrentRows || []).filter((r) => {
      const isOld = oldIdSet.has(r.id);
      const isCurrentRun = r.metadata?.ingestion_run_id === runId;
      return !isOld && !isCurrentRun;
    });

    if (foreignRows.length > 0) {
      throw new Error(
        `Concurrency collision detected: ${foreignRows.length} foreign chunk(s) from a concurrent run were found. Aborting retirement to prevent duplicate datasets.`
      );
    }

    // Check if original chunks are still present (detects if another run already retired them)
    const currentIdSet = new Set((allCurrentRows || []).map((r) => r.id));
    if (oldChunkIds.length > 0) {
      const remainingOldCount = oldChunkIds.filter((id) => currentIdSet.has(id)).length;
      if (remainingOldCount === 0) {
        throw new Error(
          `Concurrency collision detected: Original chunks were already removed by another concurrent run. Aborting to avoid leaving duplicate data.`
        );
      }
    }

    // Step 6: Safe Retirement of Old Chunks
    if (oldChunkIds.length > 0) {
      onLog(`[SAFE-REPLACE] Retiring ${oldChunkIds.length} prior chunks...`);
      for (let i = 0; i < oldChunkIds.length; i += 50) {
        const batchOldIds = oldChunkIds.slice(i, i + 50);
        const { error: delErr } = await supabaseClient
          .from("ai_knowledge_chunks")
          .delete()
          .in("id", batchOldIds);

        if (delErr) {
          console.warn(`[SAFE-REPLACE WARNING] Partial failure retiring old chunks batch: ${delErr.message}`);
        }
      }
      onLog(`[SAFE-REPLACE] Prior chunks retired.`);
    }

    return {
      success: true,
      runId,
      insertedCount: newChunkIds.length,
      retiredCount: oldChunkIds.length,
    };
  } catch (err) {
    onLog(`[SAFE-REPLACE FAILURE] Error during replacement: ${err.message}. Initiating rollback...`);

    // Step 1 of Rollback: Reconcile all IDs actually inserted by this run (never rely solely on in-memory tracked IDs)
    let reconciledChunkIds = [];
    let reconciliationFailed = false;
    let reconciliationError = null;

    try {
      onLog(`[SAFE-REPLACE ROLLBACK] Querying database for records inserted with ingestion_run_id: ${runId}...`);
      const { data: dbRows, error: queryErr } = await supabaseClient
        .from("ai_knowledge_chunks")
        .select("id")
        .eq("source_id", sourceId)
        .filter("metadata->>ingestion_run_id", "eq", runId);

      if (queryErr) {
        reconciliationFailed = true;
        reconciliationError = queryErr;
        onLog(`[SAFE-REPLACE ROLLBACK WARNING] Database query to reconcile inserted IDs failed: ${queryErr.message}`);
      } else if (dbRows) {
        reconciledChunkIds = dbRows.map((r) => r.id);
        onLog(`[SAFE-REPLACE ROLLBACK] Database query found ${reconciledChunkIds.length} inserted chunk(s) for run ${runId}.`);
      }
    } catch (qErr) {
      reconciliationFailed = true;
      reconciliationError = qErr;
      onLog(`[SAFE-REPLACE ROLLBACK WARNING] Reconciliation query threw exception: ${qErr.message}`);
    }

    // Combine database-reconciled IDs and in-memory tracked IDs
    const targetIdsToClean = Array.from(new Set([...reconciledChunkIds, ...successfullyInsertedIds]));

    if (reconciliationFailed) {
      // Cannot guarantee cleanup if the database query was unavailable
      onLog(`[SAFE-REPLACE ROLLBACK WARNING] Cannot guarantee complete cleanup because database reconciliation query failed.`);

      // Best-effort delete on any in-memory known IDs
      if (targetIdsToClean.length > 0) {
        try {
          for (let i = 0; i < targetIdsToClean.length; i += 50) {
            const batchIds = targetIdsToClean.slice(i, i + 50);
            await supabaseClient.from("ai_knowledge_chunks").delete().in("id", batchIds);
          }
        } catch (_) {}
      }

      const emergencyReport = {
        timestamp: new Date().toISOString(),
        runId,
        stage: "rollback_reconciliation_query_failed",
        guaranteedCleanup: false,
        originalError: err.message,
        reconciliationError: reconciliationError?.message || String(reconciliationError),
        knownAttemptedCleanIds: targetIdsToClean,
        oldChunkIdsPreserved: oldChunkIds,
      };
      const reportPath = path.resolve(REPO_ROOT, `reports/ingestion_cleanup_failure_${Date.now()}.json`);
      try {
        fs.mkdirSync(path.dirname(reportPath), { recursive: true });
        fs.writeFileSync(reportPath, JSON.stringify(emergencyReport, null, 2), "utf8");
        console.error(`[CRITICAL] Database reconciliation failed during rollback. Emergency artifact written to ${reportPath}`);
      } catch (_) {}

      throw new Error(`Rollback reconciliation query failed: ${reconciliationError?.message || reconciliationError} (Original error: ${err.message})`);
    }

    // Step 2 of Rollback: Scoped deletion of all reconciled orphan chunk IDs
    if (targetIdsToClean.length > 0) {
      try {
        onLog(`[SAFE-REPLACE ROLLBACK] Cleaning up ${targetIdsToClean.length} newly inserted chunks...`);
        for (let i = 0; i < targetIdsToClean.length; i += 50) {
          const batchIds = targetIdsToClean.slice(i, i + 50);
          const { error: cleanupErrResult } = await supabaseClient
            .from("ai_knowledge_chunks")
            .delete()
            .in("id", batchIds);
          if (cleanupErrResult) {
            throw new Error(cleanupErrResult.message);
          }
        }
        onLog(`[SAFE-REPLACE ROLLBACK] Rollback complete. All ${targetIdsToClean.length} orphan chunk(s) removed. Old dataset remains 100% active and untouched.`);
      } catch (cleanupErr) {
        // Cleanup deletion failure safeguard: record emergency artifact
        const emergencyReport = {
          timestamp: new Date().toISOString(),
          runId,
          stage: "rollback_delete_failed",
          guaranteedCleanup: false,
          originalError: err.message,
          cleanupError: cleanupErr.message,
          orphanChunkIds: targetIdsToClean,
          oldChunkIdsPreserved: oldChunkIds,
        };
        const reportPath = path.resolve(REPO_ROOT, `reports/ingestion_cleanup_failure_${Date.now()}.json`);
        try {
          fs.mkdirSync(path.dirname(reportPath), { recursive: true });
          fs.writeFileSync(reportPath, JSON.stringify(emergencyReport, null, 2), "utf8");
          console.error(`[CRITICAL] Rollback cleanup delete failed. Emergency artifact written to ${reportPath}`);
        } catch (_) {}
        throw new Error(`Rollback cleanup failed: ${cleanupErr.message} (Original error: ${err.message})`);
      }
    } else {
      onLog(`[SAFE-REPLACE ROLLBACK] No database rows were inserted. Original dataset 100% untouched.`);
    }

    throw err;
  }
}

/**
 * Main ingestion routine
 */
export async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes("--dry-run");

  console.log("=== Karishma Text-RAG Ingestion: Life-Link Knowledge Dossier ===");
  console.log(`Source path: ${SOURCE_FILE_REL}`);
  console.log(`Embedding model: ${EMBEDDING_MODEL} (${EMBEDDING_DIMENSION} dims)`);
  console.log(`Mode: ${isDryRun ? "DRY-RUN (no API calls, no DB writes)" : "LIVE"}`);

  if (!fs.existsSync(SOURCE_FILE_ABS)) {
    console.error(`Error: source file not found at ${SOURCE_FILE_ABS}`);
    process.exit(1);
  }

  const rawMarkdown = fs.readFileSync(SOURCE_FILE_ABS, "utf8");
  const chunks = chunkDossier(rawMarkdown);

  console.log(`\nDocument chunking complete:`);
  console.log(`- Total chunks generated: ${chunks.length}`);
  
  const tokenStats = chunks.map(c => c.token_estimate);
  const minTokens = Math.min(...tokenStats);
  const maxTokens = Math.max(...tokenStats);
  const avgTokens = Math.round(tokenStats.reduce((a, b) => a + b, 0) / chunks.length);
  console.log(`- Token estimate range: min=${minTokens}, max=${maxTokens}, avg=${avgTokens} (target: 300–600 tokens)`);

  if (isDryRun) {
    console.log("\nSample chunks (dry-run preview):");
    chunks.slice(0, 3).forEach((c) => {
      console.log(`\n[Chunk ${c.chunk_index}] ${c.heading}`);
      console.log(`Metadata: ${JSON.stringify(c.metadata)}`);
      console.log(`Tokens ~${c.token_estimate} | Chars ${c.char_count}`);
      console.log(`Preview: ${c.chunk_text.slice(0, 160).replace(/\n/g, " ")}...`);
    });
    console.log("\nDry-run completed successfully. Run without --dry-run with GEMINI_API_KEY, SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY to perform live ingestion.");
    return;
  }

  // Load local .env fallback if secrets are not already set in process.env
  const envPath = path.join(REPO_ROOT, ".env");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }

  // Live ingestion requires environment secrets
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!geminiApiKey) {
    console.error("Error: GEMINI_API_KEY environment variable is required for live ingestion.");
    process.exit(1);
  }

  if (!supabaseUrl || !supabaseKey) {
    console.error("Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables are required for live ingestion.");
    process.exit(1);
  }

  // Safety confirmation: Target project must match expected production project ref
  if (!supabaseUrl.includes(EXPECTED_PROJECT_REF)) {
    console.error(`[SAFETY CHECK FAILED] Expected Supabase project ref '${EXPECTED_PROJECT_REF}', got '${supabaseUrl}'. Aborting.`);
    process.exit(1);
  }

  console.log("\nEnvironment configuration verified (keys present, values masked).");

  const instanceId = crypto.randomUUID();
  const runId = `run_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  // Acquire local concurrency lock before starting live work
  acquireLocalLock(LOCK_FILE_PATH, { runId, processInstanceId: instanceId });

  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });

    // Step 1: In-Memory Embedding Pre-Generation (Zero DB writes if any embedding fails)
    console.log(`\n[Phase 1] Pre-generating and validating all ${chunks.length} embeddings in memory...`);
    const embeddedChunks = await generateAllEmbeddings(
      chunks,
      geminiApiKey,
      fetchGeminiEmbedding,
      (curr, total, heading) => {
        process.stdout.write(`  [${curr + 1}/${total}] Embedding: ${heading.slice(0, 35)}...\r`);
      }
    );
    console.log(`\n[Phase 1] Successfully pre-generated all ${embeddedChunks.length} embeddings in memory.`);

    // Step 2: Upsert source record into ai_sources
    console.log(`\n[Phase 2] Registering source in ai_sources...`);
    const { data: sourceData, error: sourceError } = await supabase
      .from("ai_sources")
      .upsert(
        {
          title: SOURCE_TITLE,
          source_type: "document",
          authority: SOURCE_AUTHORITY,
          url: SOURCE_FILE_REL,
          version: SOURCE_VERSION,
          metadata: {
            slug: SOURCE_SLUG,
            format: "markdown",
            source_file: SOURCE_FILE_REL,
            total_chunks: chunks.length,
            ingested_at: new Date().toISOString(),
          },
        },
        { onConflict: "title,version" }
      )
      .select("id")
      .single();

    if (sourceError || !sourceData) {
      console.error(`Failed to upsert ai_source:`, sourceError?.message || sourceError);
      process.exit(1);
    }

    const sourceId = sourceData.id;
    console.log(`Source registered with ID: ${sourceId}`);

    // Step 3: Safe Replacement (Insert new -> Verify count/chunks -> Retire old)
    console.log(`\n[Phase 3] Executing safe replacement strategy...`);
    const result = await performSafeReplacement(supabase, sourceId, embeddedChunks, {
      batchSize: 5,
      runId,
      onLog: (msg) => console.log(msg),
    });

    console.log(`\n=== Ingestion Completed Successfully ===`);
    console.log(`Run ID: ${result.runId}`);
    console.log(`Total new chunks verified and active: ${result.insertedCount}`);
    console.log(`Total previous chunks cleanly retired: ${result.retiredCount}`);
  } finally {
    releaseLocalLock(LOCK_FILE_PATH, { runId, processInstanceId: instanceId });
  }
}

// Execute if run directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("\nIngestion halted due to error:", err.message);
    process.exit(1);
  });
}
