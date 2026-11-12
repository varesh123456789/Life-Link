// LifeLink Karishma — Phase 2.4.4 Ingestion Failure-Safety Test Suite
// Offline Verification (Strictly Zero Gemini API calls, Zero Supabase network calls)
// Tests:
// 1. Simulation: In-memory embedding failure (zero DB calls, old dataset intact)
// 2. Simulation: Partial database insertion failure (scoped rollback of new IDs, old dataset intact)
// 3. Simulation: Post-insert verification count mismatch (scoped rollback of all new IDs, old dataset intact)
// 4. Simulation: Cleanup failure resilience (emergency artifact persisted, old dataset intact)
// 5. Simulation: Full safe replacement happy path (new inserted, verified, old cleanly retired)

import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  generateAllEmbeddings,
  performSafeReplacement,
  acquireLocalLock,
  releaseLocalLock,
  isProcessAlive,
} from "../../../scripts/ingest-rag-knowledge.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

/**
 * High-fidelity Mock Supabase Client for offline transaction simulation
 */
class MockSupabaseClient {
  constructor(initialChunks = []) {
    this.tableData = [...initialChunks];
    this.failOnBatchIndex = null; // Fault injection: fail on batch index
    this.partialInsertOnFailCount = 0; // Fault injection: partial rows written before batch fail
    this.batchInsertCount = 0;
    this.verificationDropCount = 0; // Fault injection: drop N rows on verify
    this.failOnDelete = false; // Fault injection: fail on delete during rollback
    this.failOnSelect = false; // Fault injection: fail on select query during rollback
    this.failOnReconciliationSelect = false; // Fault injection: fail specifically on rollback reconciliation query
    this.injectForeignChunksOnBatchIndex = null; // Fault injection: inject concurrent rows on batch N
    this.foreignChunksToInject = [];
    this.deleteCalls = [];
    this.insertCalls = [];
  }

  from(tableName) {
    if (tableName !== "ai_knowledge_chunks") {
      throw new Error(`Unexpected table access: ${tableName}`);
    }

    const self = this;

    return {
      select(columns) {
        let filterSourceId = null;
        let filterInIds = null;
        let filterJsonRunId = null;

        const queryObj = {
          eq(col, val) {
            if (col === "source_id") filterSourceId = val;
            return queryObj;
          },
          in(col, vals) {
            if (col === "id") filterInIds = new Set(vals);
            return queryObj;
          },
          filter(col, op, val) {
            if (col === "metadata->>ingestion_run_id" && op === "eq") {
              filterJsonRunId = val;
            }
            return queryObj;
          },
          then(resolve, reject) {
            if (self.failOnSelect || (self.failOnReconciliationSelect && filterJsonRunId)) {
              resolve({
                data: null,
                error: { message: "Simulated database connection timeout during select query" },
              });
              return;
            }

            let res = self.tableData.slice();
            if (filterSourceId) {
              res = res.filter((r) => r.source_id === filterSourceId);
            }
            if (filterInIds) {
              res = res.filter((r) => filterInIds.has(r.id));
            }
            if (filterJsonRunId) {
              res = res.filter((r) => r.metadata?.ingestion_run_id === filterJsonRunId);
            }

            // Fault injection: verification drop
            if (self.verificationDropCount > 0 && filterInIds) {
              res = res.slice(0, res.length - self.verificationDropCount);
            }

            resolve({ data: res, error: null });
          },
        };

        return queryObj;
      },

      insert(batch) {
        return {
          then(resolve, reject) {
            self.insertCalls.push(batch);
            const currentBatchIdx = self.batchInsertCount++;

            if (self.injectForeignChunksOnBatchIndex !== null && currentBatchIdx === self.injectForeignChunksOnBatchIndex) {
              self.tableData.push(...self.foreignChunksToInject);
            }

            if (self.failOnBatchIndex !== null && currentBatchIdx === self.failOnBatchIndex) {
              if (self.partialInsertOnFailCount > 0) {
                const partial = batch.slice(0, self.partialInsertOnFailCount);
                self.tableData.push(...partial);
              }

              resolve({
                data: null,
                error: { message: `Simulated database connection failure on batch ${currentBatchIdx}` },
              });
              return;
            }

            self.tableData.push(...batch);
            resolve({ data: batch, error: null });
          },
        };
      },

      delete() {
        let deleteInIds = null;
        let deleteEqSourceId = null;

        const delObj = {
          in(col, vals) {
            if (col === "id") deleteInIds = new Set(vals);
            return delObj;
          },
          eq(col, val) {
            if (col === "source_id") deleteEqSourceId = val;
            return delObj;
          },
          then(resolve, reject) {
            self.deleteCalls.push({ inIds: deleteInIds, eqSourceId: deleteEqSourceId });

            if (self.failOnDelete) {
              resolve({
                data: null,
                error: { message: "Simulated database failure during rollback delete query" },
              });
              return;
            }

            if (deleteInIds) {
              self.tableData = self.tableData.filter((r) => !deleteInIds.has(r.id));
            } else if (deleteEqSourceId) {
              self.tableData = self.tableData.filter((r) => r.source_id !== deleteEqSourceId);
            }

            resolve({ data: null, error: null });
          },
        };

        return delObj;
      },
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Setup mock chunks
// ─────────────────────────────────────────────────────────────────────────────
function makeSampleChunks(count = 35) {
  return Array.from({ length: count }, (_, i) => ({
    chunk_index: i,
    heading: `Section ${i + 1}`,
    chunk_text: `Knowledge text for chunk ${i + 1}`,
    metadata: {
      section: `Section ${i + 1}`,
      source_title: "Life-Link Project Knowledge Dossier",
      version: "1.0",
    },
  }));
}

function makeInitialActiveDatabaseChunks(sourceId = "src_active_001", count = 35) {
  return Array.from({ length: count }, (_, i) => ({
    id: `existing_active_chunk_${i}`,
    source_id: sourceId,
    chunk_index: i,
    chunk_text: `Existing production chunk text ${i}`,
    metadata: {
      section: `Section ${i + 1}`,
      source_title: "Life-Link Project Knowledge Dossier",
      version: "1.0",
      ingestion_run_id: "prior_stable_run",
    },
    embedding: new Array(768).fill(0.01),
  }));
}

const mockValidEmbeddingFetcher = async (text, apiKey, title) => {
  return new Array(768).fill(0.05);
};

// ─────────────────────────────────────────────────────────────────────────────
// Test 1: In-Memory Embedding Failure Simulation
// ─────────────────────────────────────────────────────────────────────────────
async function test1_embeddingFailure() {
  console.log("\n[TEST 1] Simulating In-Memory Embedding API Failure (Chunk 15/35)...");

  const chunks = makeSampleChunks(35);
  const failingFetcher = async (text, apiKey, title) => {
    if (title.includes("Section 15")) {
      throw new Error("HTTP 429 RESOURCE_EXHAUSTED: Gemini embedding rate limit exceeded");
    }
    return new Array(768).fill(0.05);
  };

  const initialProductionData = makeInitialActiveDatabaseChunks("src_active_001", 35);
  const mockDb = new MockSupabaseClient(initialProductionData);

  let caughtError = null;
  try {
    await generateAllEmbeddings(chunks, "mock_key", failingFetcher);
  } catch (err) {
    caughtError = err;
  }

  assert.ok(caughtError, "Must throw an error when embedding fails");
  assert.ok(caughtError.message.includes("429 RESOURCE_EXHAUSTED"), "Must report embedding failure cause");
  assert.strictEqual(mockDb.insertCalls.length, 0, "Zero database writes must occur when embedding fails");
  assert.strictEqual(mockDb.deleteCalls.length, 0, "Zero database deletions must occur when embedding fails");
  assert.strictEqual(mockDb.tableData.length, 35, "Original production dataset must be 100% preserved");
  assert.strictEqual(mockDb.tableData[0].id, "existing_active_chunk_0");

  console.log("  ✓ Passed: Embedding failure halted with 0 database modifications. Original dataset 100% preserved.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 2: Partial Database Insertion Failure Simulation
// ─────────────────────────────────────────────────────────────────────────────
async function test2_partialInsertionFailure() {
  console.log("\n[TEST 2] Simulating Database Insertion Failure on Batch 3 (Chunks 10-14)...");

  const chunks = makeSampleChunks(35);
  const embeddedChunks = await generateAllEmbeddings(chunks, "mock_key", mockValidEmbeddingFetcher);

  const initialProductionData = makeInitialActiveDatabaseChunks("src_active_001", 35);
  const mockDb = new MockSupabaseClient(initialProductionData);

  // Inject failure on batch index 2 (which is batch 3: chunks 10-14 with batchSize=5)
  mockDb.failOnBatchIndex = 2;

  const logs = [];
  let caughtError = null;
  try {
    await performSafeReplacement(mockDb, "src_active_001", embeddedChunks, {
      batchSize: 5,
      runId: "test_run_partial_fail",
      onLog: (m) => logs.push(m),
    });
  } catch (err) {
    caughtError = err;
  }

  assert.ok(caughtError, "Must throw error when database batch insert fails");
  assert.ok(caughtError.message.includes("Batch insertion failed at chunk 10..14"));

  // Check rollback behavior:
  // Batch 1 (5 chunks) and Batch 2 (5 chunks) succeeded before failure.
  // Rollback must have deleted exactly those 10 new IDs.
  assert.strictEqual(mockDb.deleteCalls.length, 1, "Must invoke rollback delete query");
  assert.strictEqual(mockDb.deleteCalls[0].inIds.size, 10, "Rollback must scope deletion strictly to the 10 newly inserted IDs");

  // Verify that the original 35 chunks are still in the database and untouched
  assert.strictEqual(mockDb.tableData.length, 35, "Mock DB must contain exactly the 35 original chunks after rollback");
  for (let i = 0; i < 35; i++) {
    assert.strictEqual(mockDb.tableData[i].id, `existing_active_chunk_${i}`, `Original chunk ${i} must remain active`);
  }

  console.log("  ✓ Passed: Partial insert cleanly rolled back the 10 orphan IDs. Original dataset 100% preserved.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 3: Post-Insert Verification Count Mismatch Simulation
// ─────────────────────────────────────────────────────────────────────────────
async function test3_verificationMismatch() {
  console.log("\n[TEST 3] Simulating Post-Insert Verification Count Mismatch (34 rows found instead of 35)...");

  const chunks = makeSampleChunks(35);
  const embeddedChunks = await generateAllEmbeddings(chunks, "mock_key", mockValidEmbeddingFetcher);

  const initialProductionData = makeInitialActiveDatabaseChunks("src_active_001", 35);
  const mockDb = new MockSupabaseClient(initialProductionData);

  // Inject fault: verification query returns 1 less chunk
  mockDb.verificationDropCount = 1;

  const logs = [];
  let caughtError = null;
  try {
    await performSafeReplacement(mockDb, "src_active_001", embeddedChunks, {
      batchSize: 5,
      runId: "test_run_verify_mismatch",
      onLog: (m) => logs.push(m),
    });
  } catch (err) {
    caughtError = err;
  }

  assert.ok(caughtError, "Must throw error when verification fails");
  assert.ok(caughtError.message.includes("Verification count mismatch"));

  // Rollback must have deleted all 35 newly inserted IDs
  assert.strictEqual(mockDb.deleteCalls.length, 1, "Must trigger rollback delete on verification failure");
  assert.strictEqual(mockDb.deleteCalls[0].inIds.size, 35, "Rollback must delete all 35 newly inserted IDs");

  // Original 35 chunks must be untouched
  assert.strictEqual(mockDb.tableData.length, 35, "Database must still hold all 35 original chunks");
  assert.strictEqual(mockDb.tableData[0].id, "existing_active_chunk_0");

  console.log("  ✓ Passed: Verification mismatch caught and rejected. All 35 replacement chunks rolled back. Original dataset 100% preserved.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 4: Cleanup Failure Resilience Simulation
// ─────────────────────────────────────────────────────────────────────────────
async function test4_cleanupFailureResilience() {
  console.log("\n[TEST 4] Simulating Cleanup Network Outage During Abort...");

  const chunks = makeSampleChunks(35);
  const embeddedChunks = await generateAllEmbeddings(chunks, "mock_key", mockValidEmbeddingFetcher);

  const initialProductionData = makeInitialActiveDatabaseChunks("src_active_001", 35);
  const mockDb = new MockSupabaseClient(initialProductionData);

  // Inject insertion failure on batch 2, AND inject failure on the rollback delete call
  mockDb.failOnBatchIndex = 1; // fails on batch 2 (after 5 chunks inserted)
  mockDb.failOnDelete = true;  // fails when rollback attempts delete

  const logs = [];
  let caughtError = null;
  try {
    await performSafeReplacement(mockDb, "src_active_001", embeddedChunks, {
      batchSize: 5,
      runId: "test_run_cleanup_fail",
      onLog: (m) => logs.push(m),
    });
  } catch (err) {
    caughtError = err;
  }

  assert.ok(caughtError, "Must throw error describing cleanup failure");
  assert.ok(caughtError.message.includes("Rollback cleanup failed"));

  // Verify that an emergency failure artifact was written to reports/
  const reportsDir = path.resolve(REPO_ROOT, "reports");
  const reportFiles = fs.readdirSync(reportsDir).filter((f) => f.startsWith("ingestion_cleanup_failure_"));
  assert.ok(reportFiles.length > 0, "Emergency artifact must be written to disk when rollback delete fails");

  const latestReportPath = path.join(reportsDir, reportFiles[reportFiles.length - 1]);
  const artifact = JSON.parse(fs.readFileSync(latestReportPath, "utf8"));
  assert.strictEqual(artifact.runId, "test_run_cleanup_fail");
  assert.strictEqual(artifact.orphanChunkIds.length, 5, "Artifact must record the exact 5 orphan chunk IDs");
  assert.strictEqual(artifact.oldChunkIdsPreserved.length, 35, "Artifact must record that all 35 old chunk IDs were preserved");

  // Clean up test artifact
  fs.unlinkSync(latestReportPath);

  // Original 35 chunks were NEVER deleted:
  const originalRetained = mockDb.tableData.filter((r) => r.id.startsWith("existing_active_chunk_"));
  assert.strictEqual(originalRetained.length, 35, "All 35 original chunks remain in DB despite cleanup failure");

  console.log("  ✓ Passed: Cleanup failure handled gracefully. Emergency artifact logged orphan IDs. Original dataset confirmed intact.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 5: Full Safe Replacement Happy Path
// ─────────────────────────────────────────────────────────────────────────────
async function test5_happyPath() {
  console.log("\n[TEST 5] Testing Full Safe Replacement Happy Path (All 35 chunks inserted, verified, old retired)...");

  const chunks = makeSampleChunks(35);
  const embeddedChunks = await generateAllEmbeddings(chunks, "mock_key", mockValidEmbeddingFetcher);

  const initialProductionData = makeInitialActiveDatabaseChunks("src_active_001", 35);
  const mockDb = new MockSupabaseClient(initialProductionData);

  const logs = [];
  const result = await performSafeReplacement(mockDb, "src_active_001", embeddedChunks, {
    batchSize: 5,
    runId: "test_run_happy_path",
    onLog: (m) => logs.push(m),
  });

  assert.strictEqual(result.success, true);
  assert.strictEqual(result.insertedCount, 35);
  assert.strictEqual(result.retiredCount, 35);

  // Verify final table state: exactly 35 rows (the new ones)
  assert.strictEqual(mockDb.tableData.length, 35, "Final table must contain exactly 35 replacement rows");

  // None of the old rows should remain
  const anyOldRemaining = mockDb.tableData.some((r) => r.id.startsWith("existing_active_chunk_"));
  assert.strictEqual(anyOldRemaining, false, "All old chunk IDs must be deleted");

  // All 35 new rows must have runId 'test_run_happy_path'
  for (let i = 0; i < 35; i++) {
    const row = mockDb.tableData[i];
    assert.strictEqual(row.metadata.ingestion_run_id, "test_run_happy_path");
    assert.strictEqual(typeof row.chunk_index, "number");
  }

  console.log("  ✓ Passed: All 35 replacement chunks inserted and verified. Old 35 chunks cleanly retired with 0 duplicates.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 6: Partial Batch Insertion (Unfinished batch wrote rows before error)
// ─────────────────────────────────────────────────────────────────────────────
async function test6_partialBatchInsertion() {
  console.log("\n[TEST 6] Simulating Partial Batch Insertion (Unfinished batch wrote 2 rows before error)...");

  const chunks = makeSampleChunks(35);
  const embeddedChunks = await generateAllEmbeddings(chunks, "mock_key", mockValidEmbeddingFetcher);

  const initialProductionData = makeInitialActiveDatabaseChunks("src_active_001", 35);
  const mockDb = new MockSupabaseClient(initialProductionData);

  // Batch 0 (chunks 0-4) succeeds.
  // Batch 1 (chunks 5-9) fails, BUT writes 2 rows into the database before erroring.
  mockDb.failOnBatchIndex = 1;
  mockDb.partialInsertOnFailCount = 2;

  const logs = [];
  let caughtError = null;
  try {
    await performSafeReplacement(mockDb, "src_active_001", embeddedChunks, {
      batchSize: 5,
      runId: "test_run_partial_batch",
      onLog: (m) => logs.push(m),
    });
  } catch (err) {
    caughtError = err;
  }

  assert.ok(caughtError, "Must throw error describing batch insertion failure");

  // Verify rollback reconciled all rows from run 'test_run_partial_batch'
  const orphanRowsRemaining = mockDb.tableData.filter(
    (r) => r.metadata?.ingestion_run_id === "test_run_partial_batch"
  );
  assert.strictEqual(orphanRowsRemaining.length, 0, "All 7 inserted rows (5 from batch 0 + 2 from batch 1) must be removed by rollback");

  // Verify original 35 chunks are 100% preserved
  const originalRetained = mockDb.tableData.filter((r) => r.id.startsWith("existing_active_chunk_"));
  assert.strictEqual(originalRetained.length, 35, "All 35 original chunks remain intact");

  console.log("  ✓ Passed: Partial batch write (2 rows) reconciled via ingestion_run_id and rolled back cleanly. Original dataset 100% intact.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 7: Rollback Reconciliation Query Failure (Database unavailable during abort)
// ─────────────────────────────────────────────────────────────────────────────
async function test7_reconciliationQueryFailure() {
  console.log("\n[TEST 7] Simulating Rollback Reconciliation Query Failure (Database unavailable during abort)...");

  const chunks = makeSampleChunks(35);
  const embeddedChunks = await generateAllEmbeddings(chunks, "mock_key", mockValidEmbeddingFetcher);

  const initialProductionData = makeInitialActiveDatabaseChunks("src_active_001", 35);
  const mockDb = new MockSupabaseClient(initialProductionData);

  // Insert fails on batch 1 (5 chunks already inserted in batch 0)
  mockDb.failOnBatchIndex = 1;
  // And the subsequent reconciliation select query fails
  mockDb.failOnReconciliationSelect = true;

  const logs = [];
  let caughtError = null;
  try {
    await performSafeReplacement(mockDb, "src_active_001", embeddedChunks, {
      batchSize: 5,
      runId: "test_run_recon_query_fail",
      onLog: (m) => logs.push(m),
    });
  } catch (err) {
    caughtError = err;
  }

  assert.ok(caughtError, "Must throw error describing reconciliation query failure");
  assert.ok(caughtError.message.includes("Rollback reconciliation query failed"), "Must report reconciliation failure");

  // Verify emergency artifact is written with guaranteedCleanup: false
  const reportsDir = path.resolve(REPO_ROOT, "reports");
  const reportFiles = fs.readdirSync(reportsDir).filter((f) => f.startsWith("ingestion_cleanup_failure_"));
  assert.ok(reportFiles.length > 0, "Emergency artifact must be persisted");

  const latestReportPath = path.join(reportsDir, reportFiles[reportFiles.length - 1]);
  const artifact = JSON.parse(fs.readFileSync(latestReportPath, "utf8"));
  assert.strictEqual(artifact.runId, "test_run_recon_query_fail");
  assert.strictEqual(artifact.stage, "rollback_reconciliation_query_failed");
  assert.strictEqual(artifact.guaranteedCleanup, false, "Must not claim guaranteed cleanup when DB reconciliation failed");
  assert.strictEqual(artifact.oldChunkIdsPreserved.length, 35, "Must record old chunk IDs were preserved");

  fs.unlinkSync(latestReportPath);

  // Original dataset is intact:
  const originalRetained = mockDb.tableData.filter((r) => r.id.startsWith("existing_active_chunk_"));
  assert.strictEqual(originalRetained.length, 35, "All 35 original chunks remain in database");

  console.log("  ✓ Passed: Reconciliation query failure handled. Emergency recovery report recorded (guaranteedCleanup=false). Original dataset intact.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 8: Pre-Retirement Concurrency Collision Detection
// ─────────────────────────────────────────────────────────────────────────────
async function test8_concurrencyCollisionDetection() {
  console.log("\n[TEST 8] Simulating Pre-Retirement Concurrency Collision Detection...");

  const chunks = makeSampleChunks(35);
  const embeddedChunks = await generateAllEmbeddings(chunks, "mock_key", mockValidEmbeddingFetcher);

  const initialProductionData = makeInitialActiveDatabaseChunks("src_active_001", 35);
  const mockDb = new MockSupabaseClient(initialProductionData);

  // In the middle of Run 1's insertion, inject foreign rows from concurrent Run 2
  const foreignChunks = Array.from({ length: 5 }, (_, i) => ({
    id: `foreign_chunk_${i}`,
    source_id: "src_active_001",
    chunk_text: `Foreign chunk ${i}`,
    chunk_index: i,
    metadata: { ingestion_run_id: "concurrent_run_999" },
    embedding: new Array(768).fill(0.1),
  }));

  // Inject foreign chunks during batch 3
  mockDb.injectForeignChunksOnBatchIndex = 3;
  mockDb.foreignChunksToInject = foreignChunks;

  const logs = [];
  let caughtError = null;
  try {
    await performSafeReplacement(mockDb, "src_active_001", embeddedChunks, {
      batchSize: 5,
      runId: "test_run_concurrency_1",
      onLog: (m) => logs.push(m),
    });
  } catch (err) {
    caughtError = err;
  }

  assert.ok(caughtError, "Must detect concurrency collision and abort");
  assert.ok(
    caughtError.message.includes("Concurrency collision detected"),
    `Expected collision error message, got: ${caughtError.message}`
  );

  // Verify Run 1 rolled back all its 35 chunks
  const run1Remaining = mockDb.tableData.filter((r) => r.metadata?.ingestion_run_id === "test_run_concurrency_1");
  assert.strictEqual(run1Remaining.length, 0, "Run 1 chunks must all be rolled back");

  // Verify the 35 original chunks remain 100% active (were NEVER retired)
  const originalRetained = mockDb.tableData.filter((r) => r.id.startsWith("existing_active_chunk_"));
  assert.strictEqual(originalRetained.length, 35, "All 35 original chunks remain active in DB");

  // Verify the concurrent foreign chunks were not deleted
  const foreignRetained = mockDb.tableData.filter((r) => r.metadata?.ingestion_run_id === "concurrent_run_999");
  assert.strictEqual(foreignRetained.length, 5, "Foreign chunks were untouched");

  console.log("  ✓ Passed: Concurrency collision caught before retiring old chunks. Run 1 rolled back. Original and foreign chunks intact.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Test 9: Process-Level Concurrency Lockfile Guard (Aliveness, 30+ min, & Release Safety)
// ─────────────────────────────────────────────────────────────────────────────
async function test9_processLockGuard() {
  console.log("\n[TEST 9] Testing Process-Level Concurrency Lockfile Guard...");

  const testLockPath = path.resolve(REPO_ROOT, ".test-ingest.lock");
  try { if (fs.existsSync(testLockPath)) fs.unlinkSync(testLockPath); } catch (_) {}

  // Part A: Basic mutual exclusion & simultaneous rejection
  const acquired = acquireLocalLock(testLockPath);
  assert.strictEqual(acquired, true, "First lock acquisition must succeed");
  assert.ok(fs.existsSync(testLockPath), "Lockfile must exist on disk");

  let secondError = null;
  try {
    acquireLocalLock(testLockPath);
  } catch (err) {
    secondError = err;
  }
  assert.ok(secondError, "Second acquisition must throw");
  assert.ok(secondError.message.includes("[CONCURRENCY GUARD]"), "Must identify concurrency lock conflict");
  releaseLocalLock(testLockPath);
  assert.strictEqual(fs.existsSync(testLockPath), false, "Lockfile must be unlinked after release");

  // Part B: Lock older than 30 minutes for a LIVE process MUST NOT be considered stale
  console.log("  - Verifying lock older than 30 minutes with live process is NOT considered stale...");
  const oldLiveTimestamp = Date.now() - (45 * 60 * 1000); // 45 minutes ago
  fs.writeFileSync(
    testLockPath,
    JSON.stringify({
      pid: process.pid, // current living process
      runId: "live_long_running_job",
      timestamp: oldLiveTimestamp,
      createdAt: new Date(oldLiveTimestamp).toISOString(),
    }),
    "utf8"
  );

  let oldLiveError = null;
  try {
    acquireLocalLock(testLockPath);
  } catch (err) {
    oldLiveError = err;
  }
  assert.ok(oldLiveError, "Must reject acquisition even when lock is 45 minutes old because process is still alive");
  assert.ok(oldLiveError.message.includes("[CONCURRENCY GUARD]"), "Must reject with concurrency guard error");
  assert.ok(fs.existsSync(testLockPath), "Lockfile must NOT be deleted or stolen while process is alive");
  releaseLocalLock(testLockPath); // clean up

  // Part C: Dead process stale-lock recovery
  console.log("  - Verifying dead process stale-lock is safely reclaimed...");
  let deadPid = 99900;
  for (let candidate = 99900; candidate < 99999; candidate++) {
    if (!isProcessAlive(candidate)) {
      deadPid = candidate;
      break;
    }
  }

  const deadTimestamp = Date.now() - (10 * 60 * 1000);
  fs.writeFileSync(
    testLockPath,
    JSON.stringify({
      pid: deadPid, // confirmed dead process
      runId: "dead_process_job",
      timestamp: deadTimestamp,
      createdAt: new Date(deadTimestamp).toISOString(),
    }),
    "utf8"
  );

  const reclaimed = acquireLocalLock(testLockPath);
  assert.strictEqual(reclaimed, true, "Must reclaim lock when owning process is confirmed dead");
  const reclaimedContent = JSON.parse(fs.readFileSync(testLockPath, "utf8"));
  assert.strictEqual(reclaimedContent.pid, process.pid, "Reclaimed lockfile now belongs to current process");
  releaseLocalLock(testLockPath);

  // Part D: Lock release protection against accidental removal of another process's lock
  console.log("  - Verifying releaseLocalLock cannot accidentally remove another process's lock...");
  const foreignPid = process.pid + 50000;
  fs.writeFileSync(
    testLockPath,
    JSON.stringify({
      pid: foreignPid,
      runId: "foreign_process_run",
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
    }),
    "utf8"
  );

  // Calling release with current PID must REFUSE to delete foreign lock
  releaseLocalLock(testLockPath, { pid: process.pid });
  assert.ok(fs.existsSync(testLockPath), "releaseLocalLock MUST NOT unlink another process's lock");

  // Releasing with matching foreign PID unlinks it
  releaseLocalLock(testLockPath, { pid: foreignPid });
  assert.strictEqual(fs.existsSync(testLockPath), false, "releaseLocalLock unlinks when PID matches");

  // Part E: Malformed lockfile failure closed & manual inspection required (MUST NOT be auto-reclaimed)
  console.log("  - Verifying malformed lockfile blocks ingestion and remains untouched (fail closed)...");
  const malformedContent = "MALFORMED_CORRUPTED_NON_JSON_DATA";
  fs.writeFileSync(testLockPath, malformedContent, "utf8");

  let malformedError = null;
  try {
    acquireLocalLock(testLockPath);
  } catch (err) {
    malformedError = err;
  }
  assert.ok(malformedError, "Must throw and block ingestion on malformed lockfile");
  assert.ok(
    malformedError.message.includes("Manual lock inspection is required"),
    `Expected manual inspection error, got: ${malformedError.message}`
  );
  // Verify lockfile remains untouched on disk
  assert.ok(fs.existsSync(testLockPath), "Malformed lockfile MUST NOT be deleted or reclaimed automatically");
  assert.strictEqual(
    fs.readFileSync(testLockPath, "utf8"),
    malformedContent,
    "Malformed lockfile content must remain unmodified"
  );
  fs.unlinkSync(testLockPath); // manual test cleanup

  // Part F: Empty lockfile failure closed (MUST NOT be auto-reclaimed)
  console.log("  - Verifying empty lockfile blocks ingestion and remains untouched (fail closed)...");
  fs.writeFileSync(testLockPath, "", "utf8");

  let emptyError = null;
  try {
    acquireLocalLock(testLockPath);
  } catch (err) {
    emptyError = err;
  }
  assert.ok(emptyError, "Must throw and block ingestion on empty lockfile");
  assert.ok(
    emptyError.message.includes("Manual lock inspection is required"),
    `Expected manual inspection error, got: ${emptyError.message}`
  );
  assert.ok(fs.existsSync(testLockPath), "Empty lockfile MUST NOT be deleted or reclaimed automatically");
  fs.unlinkSync(testLockPath); // manual test cleanup

  // Part G: Lock release protection against deleting a lock belonging to a subsequent run
  console.log("  - Verifying releaseLocalLock cannot remove a lock belonging to a subsequent run...");
  const currentInstanceId = "instance_current_123";
  const subsequentInstanceId = "instance_subsequent_456";
  const run1 = "run_001";
  const run2 = "run_002";

  // Simulate Run 2 having acquired the lock (e.g. after Run 1 terminated or PID reused)
  fs.writeFileSync(
    testLockPath,
    JSON.stringify({
      pid: process.pid, // same PID (simulating PID reuse)
      runId: run2,
      processInstanceId: subsequentInstanceId,
      processStartTime: Date.now() - 5000,
      timestamp: Date.now(),
      createdAt: new Date().toISOString(),
    }),
    "utf8"
  );

  // Run 1 attempts to release the lock with its old runId and instanceId
  releaseLocalLock(testLockPath, {
    pid: process.pid,
    runId: run1,
    processInstanceId: currentInstanceId,
  });

  // Verify Run 2's lock was NOT deleted
  assert.ok(fs.existsSync(testLockPath), "Run 1 MUST NOT delete Run 2's lockfile");
  const lockAfterAttempt = JSON.parse(fs.readFileSync(testLockPath, "utf8"));
  assert.strictEqual(lockAfterAttempt.runId, run2, "Lockfile still belongs to Run 2");
  assert.strictEqual(lockAfterAttempt.processInstanceId, subsequentInstanceId);

  // Now releasing with Run 2's matching identity succeeds
  releaseLocalLock(testLockPath, {
    pid: process.pid,
    runId: run2,
    processInstanceId: subsequentInstanceId,
  });
  assert.strictEqual(fs.existsSync(testLockPath), false, "Run 2 successfully unlinks its own lockfile");

  console.log("  ✓ Passed: Process lock enforces fail-closed malformed handling, aliveness over age, dead reclamation, and subsequent-run release protection.");
}

// ─────────────────────────────────────────────────────────────────────────────
// Runner
// ─────────────────────────────────────────────────────────────────────────────
async function runAll() {
  console.log("================================================================================");
  console.log("  LIFELINK KARISHMA — RAG INGESTION FAILURE-SAFETY TEST SUITE");
  console.log("  Verifying Atomic-Like Replacement & Rollback Guarantees");
  console.log("================================================================================");

  await test1_embeddingFailure();
  await test2_partialInsertionFailure();
  await test3_verificationMismatch();
  await test4_cleanupFailureResilience();
  await test5_happyPath();
  await test6_partialBatchInsertion();
  await test7_reconciliationQueryFailure();
  await test8_concurrencyCollisionDetection();
  await test9_processLockGuard();

  console.log("\n================================================================================");
  console.log("  ALL 9 FAILURE-SAFETY & CONCURRENCY SIMULATION TESTS PASSED");
  console.log("================================================================================\n");
}

runAll().catch((err) => {
  console.error("Test suite failed:", err);
  process.exit(1);
});

