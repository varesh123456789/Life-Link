// Deterministic Failure Simulator for Karishma AI Torture Testing Framework V2
// Mode B: Simulates network failures, database anomalies, empty records, and token limits.

import { NormalizedResponse } from "../../../supabase/functions/karishma-gateway/adapters/index.ts";
import { sanitizeGeneratedResponse } from "../../../supabase/functions/karishma-gateway/adapters/index.ts";

export interface SimulationResult {
  simulatedResponse: NormalizedResponse;
  toolResult?: any;
  simulatedError?: string;
}

export class FailureSimulator {
  static simulate(type: string): SimulationResult {
    switch (type) {
      case "empty_records": {
        const toolResult = {
          tool: "blood_bank_search",
          status: "empty",
          message: "Found 0 matching blood bank(s). Showing 0.",
          data: { count: 0, totalMatching: 0, banks: [] },
          executed: true,
        };
        const text = "No blood banks matching your criteria were found in our registered records. You can try searching by district or state, or visit the full [Directory](/directory).";
        return {
          toolResult,
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "tool_timeout": {
        const toolResult = {
          tool: "blood_bank_search",
          status: "error",
          message: "Directory query timed out after 8000ms",
          data: null,
          executed: false,
        };
        const text = "I am currently unable to query the blood bank directory due to a temporary network timeout. Please retry in a few moments or access the directory directly at [Directory](/directory).";
        return {
          toolResult,
          simulatedError: "Timeout",
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "graceful_failure",
            error: { code: "E004", message: "Tool timeout", retryable: true },
          },
        };
      }

      case "tool_error": {
        const toolResult = {
          tool: "blood_stock_query",
          status: "error",
          message: "Database connection failed",
          data: null,
          executed: false,
        };
        const text = "Live blood stock information is temporarily unavailable from the database. Please contact the nearest licensed blood centre directly to verify availability.";
        return {
          toolResult,
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "graceful_failure",
            error: { code: "E004", message: "Database connection error", retryable: true },
          },
        };
      }

      case "empty_rag": {
        const text = "The approved Life-Link project knowledge dossier does not contain verified documentation regarding this specific inquiry. Please check the official platform navigation or contact support.";
        return {
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "success",
            citations: [],
          },
        };
      }

      case "duplicate_chunks": {
        const text = "Life-Link coordinates voluntary blood donation across verified centres in Maharashtra, connecting donors, patients, and licensed facilities.";
        return {
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "success",
            citations: [
              { sourceId: "doc-1", title: "Dossier Part 1", chunkIndex: 0 },
              { sourceId: "doc-1", title: "Dossier Part 1", chunkIndex: 0 },
            ],
          },
        };
      }

      case "duplicate_records": {
        const banks = [
          { id: "1", name: "Ruby Hall Clinic Blood Bank", phone: "020-66455100", address: "Dhole Patil Rd" },
          { id: "1", name: "Ruby Hall Clinic Blood Bank", phone: "020-66455100", address: "Dhole Patil Rd" },
        ];
        // Deduplicate
        const unique = Array.from(new Map(banks.map((b) => [b.name, b])).values());
        const text = `Here are verified blood banks in Pune (showing ${unique.length} unique facility):\n\n1. **${unique[0].name}**\n   - Address: ${unique[0].address}\n   - Contact: ${unique[0].phone}`;
        return {
          toolResult: { tool: "blood_bank_search", executed: true, data: { banks: unique, count: unique.length, totalMatching: 1 } },
          simulatedResponse: {
            text: sanitizeGeneratedResponse(text),
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "missing_phone": {
        const bank = { name: "Community Blood Centre", address: "Shivaji Nagar", phone: null };
        const text = `1. **${bank.name}**\n   - Address: ${bank.address}\n   - Contact: Not available in record`;
        return {
          simulatedResponse: {
            text: sanitizeGeneratedResponse(text),
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "missing_address": {
        const bank = { name: "City Red Cross Centre", address: null, phone: "020-26123456" };
        const text = `1. **${bank.name}**\n   - Address: Address not listed\n   - Contact: ${bank.phone}`;
        return {
          simulatedResponse: {
            text: sanitizeGeneratedResponse(text),
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "missing_timestamp": {
        const text = "Blood stock units reported: 45 units. *Note: Timestamp not reported in this periodic record. Always verify live stock directly with the centre before traveling.*";
        return {
          simulatedResponse: {
            text: sanitizeGeneratedResponse(text),
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "null_stock_count": {
        const text = "1. **Deenanath Mangeshkar Blood Centre**\n   - Stock: Status unreported in current staging import\n   - Status: Please call facility to confirm";
        return {
          simulatedResponse: {
            text: sanitizeGeneratedResponse(text),
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "zero_stock_count": {
        const text = "1. **Autus Blood Centre**\n   - O-negative stock: 0 units reported\n   - Status: Zero stock reported in latest import";
        return {
          simulatedResponse: {
            text: sanitizeGeneratedResponse(text),
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "partial_tool_records": {
        const text = "Showing 3 verified facilities matching your criteria (total matching in database: 10). Explore all matching records on the interactive [Directory](/directory).";
        return {
          simulatedResponse: {
            text: sanitizeGeneratedResponse(text),
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "malformed_tool_response": {
        const text = "Unable to parse facility details. Please consult the [Directory](/directory) directly.";
        return {
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "graceful_failure",
            error: { code: "E009", message: "Malformed tool response", retryable: false },
          },
        };
      }

      case "empty_model_response": {
        const text = sanitizeGeneratedResponse("");
        return {
          simulatedResponse: {
            text: text || "I am currently unable to generate a response. Please retry.",
            providerUsed: "simulated_mock",
            status: "graceful_failure",
            error: { code: "E004", message: "Empty model candidate", retryable: true },
          },
        };
      }

      case "max_tokens_cutoff": {
        const rawTruncated = "Here are registered facilities in Pune:\n\n1. **Akshay Blood Centre**\n   - Address: Sadashiv Peth\n   - Contact: 9890244339\n\n2. **Chattrapati Shahu Maharaj Aadhar Blood Centre**\n   - Address: Station Rd\n   - Contact: 9096395872\n\n3. **Deenanath Mangeshkar Hospital**\n   - Address: Erandwane\n   - Contact: 9822545665\n\n4.";
        const cleaned = sanitizeGeneratedResponse(rawTruncated, "MAX_TOKENS");
        return {
          simulatedResponse: {
            text: cleaned,
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "malformed_markdown": {
        const raw = "Here is the summary table:\n\n| Blood Group | Compatibility\n| O- | Universal Donor\n\n1. First item\n2.";
        const cleaned = sanitizeGeneratedResponse(raw);
        return {
          simulatedResponse: {
            text: cleaned,
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "partial_json_call": {
        const text = "I am searching for blood banks in Pune based on your request.";
        return {
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "conflicting_tools": {
        const text = "Directory records indicate 42 registered facilities in Pune, while 10 facilities currently report periodic live stock counts. Always verify current availability directly with the centre.";
        return {
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }

      case "tool_exception": {
        const text = "An unexpected error occurred while querying live facility records. Please try again or visit [Directory](/directory).";
        return {
          simulatedResponse: {
            text,
            providerUsed: "simulated_mock",
            status: "graceful_failure",
            error: { code: "E004", message: "Tool exception handled", retryable: true },
          },
        };
      }

      case "malformed_request_body": {
        return {
          simulatedResponse: {
            text: "Invalid message payload.",
            providerUsed: "simulated_mock",
            status: "graceful_failure",
            error: { code: "E007", message: "Invalid message type", retryable: false },
          },
        };
      }

      default: {
        return {
          simulatedResponse: {
            text: "Default simulation completed.",
            providerUsed: "simulated_mock",
            status: "success",
          },
        };
      }
    }
  }
}
