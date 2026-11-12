import { describe, it, expect, vi } from "vitest";

// MOCKED / IN-PROCESS TESTS
// These tests simulate the database state machine logic for pledges.
// They do NOT verify PostgreSQL atomicity, row-level locking, or transaction isolation.
// They verify only that the logic correctly implements the requested state transitions.

class MockDatabase {
  constructor() {
    this.pledges = new Map();
  }

  // Simulate claim_email_token
  claim_email_token(cert_number, email_token) {
    const pledge = this.pledges.get(cert_number);
    if (!pledge || pledge.email_token !== email_token) return [{ valid: false }];

    const now = new Date();
    const isSending = pledge.email_status === 'sending';
    const isStale = isSending && (now - pledge.email_sent_at > 120000); // 2 minutes

    if (pledge.email_status === 'pending' || pledge.email_status === 'failed' || isStale) {
      const attemptId = 'uuid-' + Math.random();
      pledge.email_status = 'sending';
      pledge.email_sent_at = now;
      pledge.delivery_attempt_id = attemptId;
      return [{ valid: true, email: pledge.email, full_name: pledge.full_name, certificate_number: cert_number, delivery_attempt_id: attemptId }];
    }
    return [{ valid: false }];
  }

  // Simulate complete_email_delivery
  complete_email_delivery(cert_number, email_token, attempt_id) {
    const pledge = this.pledges.get(cert_number);
    if (pledge && pledge.email_token === email_token &&
        pledge.delivery_attempt_id === attempt_id &&
        pledge.email_status === 'sending') {
      pledge.email_status = 'delivered';
      pledge.email_token = null;
      return true;
    }
    return false;
  }

  // Simulate fail_email_delivery
  fail_email_delivery(cert_number, email_token, attempt_id) {
    const pledge = this.pledges.get(cert_number);
    if (pledge && pledge.email_token === email_token &&
        pledge.delivery_attempt_id === attempt_id &&
        pledge.email_status === 'sending') {
      pledge.email_status = 'failed';
      return true;
    }
    return false;
  }
}

describe("Pledge Concurrency Logic (MOCKED / IN-PROCESS)", () => {
  it("only allows one concurrent claim to succeed", () => {
    const db = new MockDatabase();
    const cert = "LL-001";
    db.pledges.set(cert, { email: "a@a.com", email_token: "tok1", email_status: "pending", full_name: "A" });

    const attempt1 = db.claim_email_token(cert, "tok1");
    const attempt2 = db.claim_email_token(cert, "tok1");

    expect(attempt1[0].valid).toBe(true);
    expect(attempt2[0].valid).toBe(false); // Second one fails
  });

  it("prevents stale attempt from completing a newer claim", () => {
    const db = new MockDatabase();
    const cert = "LL-001";
    db.pledges.set(cert, { email: "a@a.com", email_token: "tok1", email_status: "pending", full_name: "A" });

    // 1. Claim A
    const attemptA = db.claim_email_token(cert, "tok1");
    const idA = attemptA[0].delivery_attempt_id;

    // 2. Simulate timeout/reclaim B
    // Need to advance time for claim_email_token to allow reclaim
    const pledge = db.pledges.get(cert);
    pledge.email_sent_at = new Date(Date.now() - 150000); // 2.5 mins ago

    const attemptB = db.claim_email_token(cert, "tok1");
    const idB = attemptB[0].delivery_attempt_id;

    // 3. Attempt A completes (should fail because it's fenced out)
    const successA = db.complete_email_delivery(cert, "tok1", idA);
    expect(successA).toBe(false);

    // 4. Attempt B completes (should succeed)
    const successB = db.complete_email_delivery(cert, "tok1", idB);
    expect(successB).toBe(true);
  });
});
