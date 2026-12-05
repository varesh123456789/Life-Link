import React from "react";
import { BloodBankLocationsMap } from "./widgets/BloodBankLocationsMap";

const KNOWN_INTERNAL_ROUTE_RE = /^\/(?:directory|blood-camps|pledge(?:\/certificate\/[A-Za-z0-9_:-]+)?|login|register|privacy|terms|dashboard(?:\/[a-z0-9_-]+)?)$/i;
const INLINE_ROUTE_FINDER_RE = /(^|[\s(['"])(\/(?:directory|blood-camps|pledge(?:\/certificate\/[A-Za-z0-9_:-]+)?|login|register|privacy|terms|dashboard(?:\/[a-z0-9_-]+)?))(?=['")]*(?:[.,;:!?)\s]|$))/gi;

const ROUTE_DISPLAY_LABELS = {
  "/": "Homepage",
  "/directory": "Blood Bank Directory",
  "/blood-camps": "Blood Donation Camps",
  "/pledge": "Blood Donation Pledge",
  "/login": "Sign In",
  "/register": "Register",
  "/privacy": "Privacy Policy",
  "/terms": "Terms & Conditions",
  "/dashboard/donor": "Donor Dashboard",
  "/dashboard/requester": "Requester Dashboard",
  "/dashboard/organizer": "Organizer Dashboard",
  "/dashboard/admin": "Admin Dashboard",
  "/dashboard/super-admin": "Admin Dashboard",
};

function getFriendlyRouteLabel(routePath, customLabel) {
  const cleanedCustom = String(customLabel || "")
    .replace(/[*_`~]+/g, "")
    .trim();
  if (cleanedCustom && !cleanedCustom.startsWith("/")) {
    return cleanedCustom;
  }
  const cleanPath = String(routePath || "").trim().replace(/[.,;:!?)]+$/, "");
  const lower = cleanPath.toLowerCase();
  if (ROUTE_DISPLAY_LABELS[lower]) {
    return ROUTE_DISPLAY_LABELS[lower];
  }
  if (lower.startsWith("/pledge/certificate/")) {
    return "Pledge Certificate";
  }
  return (
    cleanPath
      .replace(/^\/+/, "")
      .split(/[-_/]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ") || "LifeLink Page"
  );
}

const FACILITY_DETAIL_KEY_RE =
  /^(?:available\s*(?:units|stock)(?:\s*\([^)]+\))?|units?\s*available(?:\s*\([^)]+\))?|confirmed\s*available\s*units(?:\s*\([^)]+\))?|stock(?:\s*\([^)]+\))?|inventory|status|phone|contact(?:\s*(?:details|no\.?|number))?|tel(?:ephone)?(?:\s*(?:no\.?|number))?|mobile|helpline|call|address|location|organizer|date|time)$/i;

const COMPONENT_LINE_KEY_RE =
  /^(?:packed\s*red\s*blood\s*cells(?:\s*\(prbc\))?|prbc|fresh\s*frozen\s*plasma(?:\s*\/\s*plasma)?(?:\s*\(ffp\))?|ffp|plasma|single\s*donor\s*platelets(?:\s*\(sdp\))?|sdp|random\s*donor\s*platelets(?:\s*\(rdp\))?|rdp|platelet\s*concentrate|platelets?(?:\s*\([^)]+\))?|cryoprecipitate|cryo|whole\s*blood)$/i;

function normalizeUnicodeSpaces(s) {
  return String(s || "")
    .replace(/[\u00a0\u202f\u2009]+/g, " ")
    .replace(/[\u2010\u2011]/g, "-");
}

function stripMarkdownWrappers(s) {
  return normalizeUnicodeSpaces(s)
    .replace(/\*\*|__/g, "")
    .replace(/\*+/g, "")
    .trim();
}

function cleanPhoneNumbers(raw) {
  if (!raw) return [];
  const cleaned = stripMarkdownWrappers(raw)
    .replace(/^\(|\)$/g, "")
    .trim();
  if (/not\s+(?:listed|available)|available\s+in\s+directory|unreported|none\b/i.test(cleaned)) {
    return [];
  }
  return cleaned
    .split(/[,;/|]+/)
    .map((part) => part.replace(/^[\s,;:/|-]+|[\s,;:/|-]+$/g, "").trim())
    .filter((part) => {
      const digits = part.replace(/\D/g, "");
      return digits.length >= 6;
    });
}

function parseComponentTokens(str, currentFac) {
  if (!str) return;
  let inner = stripMarkdownWrappers(str)
    .replace(/\*?\(Total:\s*[0-9,]+\)\*?/gi, "")
    .replace(/Confirmed\s+Available\s+Units:\s*[0-9,]+\s*/gi, "")
    .replace(/^[0-9,]+\s*units?\s*(?:total|available)?\s*(?:(?=[,|;])|$)/i, "")
    .trim();

  // Only expand (...) when parentheses wrap inner Key:Count pairs (e.g. "(PRBC: 6, FFP: 17)")
  // OR trailing component label after count (e.g. "8 units (Random Donor Platelets)")
  inner = inner.replace(/\(([^)]+)\)/g, (full, groupText, offset, whole) => {
    if (/[A-Za-z][^:()]{1,35}:\s*[0-9,]+/.test(groupText)) {
      return ` | ${groupText} | `;
    }
    const before = whole.slice(0, offset).trim();
    if (/\d+\s*units?$/i.test(before)) {
      return ` | ${groupText}`;
    }
    return full;
  });

  const parts = inner.split(/\s*[|,;]\s*/).map((t) => t.trim()).filter(Boolean);
  for (const token of parts) {
    const cleanToken = token.replace(/^[0-9,]+\s*units?\b\s*/i, (m) => {
      // Only strip leading "8 units" when a trailing component label exists
      return parts.length > 1 ? "" : m;
    }).trim();

    const kv = token.match(/^([A-Za-z][A-Za-z\s()/.-]{1,48}?)\s*:\s*([0-9,]+)\s*(?:units?\b)?\.?$/i);
    if (kv) {
      const name = kv[1].replace(/^[\s(]+|[\s)]+$/g, "").trim();
      const count = kv[2].trim();
      if (!/^(?:total|units|available\s*units|available\s*stock|status)$/i.test(name)) {
        if (!currentFac.components.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          currentFac.components.push({ name, count });
        }
      }
      continue;
    }

    // Case like "8 units (Random Donor Platelets)" -> paren alone has component name
    const labelTarget = cleanToken || token;
    if (/^[A-Za-z][A-Za-z\s/-]{3,38}$/.test(labelTarget) && !/^(?:total|units|daily sync|not listed|reported)$/i.test(labelTarget)) {
      if (currentFac.total && currentFac.components.length === 0) {
        currentFac.components.push({ name: labelTarget.trim(), count: currentFac.total });
      }
    }
  }
}

function applyFacilityDetailLine(fac, rawLine) {
  const deBulleted = normalizeUnicodeSpaces(rawLine).replace(/^(?:\s*[-*•]\s*)+/, "").trim();
  const normalized = stripMarkdownWrappers(deBulleted);
  if (!normalized) return false;

  const kvMatch = normalized.match(/^([A-Za-z][A-Za-z0-9\s/()'.,-]{1,44}?)\s*:\s*(.*)$/);
  if (kvMatch) {
    const keyRaw = kvMatch[1].trim();
    const val = kvMatch[2].trim();

    if (/^(?:available\s*(?:units|stock)(?:\s*\([^)]+\))?|units?\s*available(?:\s*\([^)]+\))?|confirmed\s*available\s*units(?:\s*\([^)]+\))?|stock(?:\s*\([^)]+\))?|inventory|status)$/i.test(keyRaw)) {
      if (!val) return true;
      if (/^unmapped$|^unreported$|no\s+current\s+stock/i.test(val)) {
        fac.zeroOrStatus = "Unreported";
        return true;
      }
      if (/^(?:0\s*units?(?:\s*(?:reported|available|total))?|confirmed\s*0\s*units?|zero\s*stock)\.?$/i.test(val)) {
        fac.zeroOrStatus = "0 units";
        return true;
      }

      const totalMatch =
        val.match(/\(Total:\s*([0-9,]+)\)/i) ||
        val.match(/^([0-9,]+)\s*(?:units?\b)?(?:\s*total)?(?=$|\s*\(|[,|;])/i) ||
        val.match(/Confirmed\s+Available\s+Units:\s*([0-9,]+)/i);
      if (totalMatch && totalMatch[1]) {
        fac.total = totalMatch[1].trim();
      }
      parseComponentTokens(val, fac);
      if (fac.components.length === 0 && !fac.total && /\b0\s*units?\b/i.test(val)) {
        fac.zeroOrStatus = "0 units";
      }
      return true;
    }

    if (COMPONENT_LINE_KEY_RE.test(keyRaw)) {
      const countMatch = val.match(/^([0-9,]+)/);
      if (countMatch) {
        if (!fac.components.some((c) => c.name.toLowerCase() === keyRaw.toLowerCase())) {
          fac.components.push({ name: keyRaw, count: countMatch[1] });
        }
        return true;
      }
    }

    if (/^(?:phone|contact(?:\s*(?:details|no\.?|number))?|tel(?:ephone)?(?:\s*(?:no\.?|number))?|mobile|helpline|call)$/i.test(keyRaw)) {
      const nums = cleanPhoneNumbers(val);
      if (nums.length > 0) {
        fac.phones.push(...nums);
      } else {
        fac.phoneNote = "Contact available in directory";
      }
      return true;
    }

    if (/^(?:address|location)$/i.test(keyRaw)) {
      if (val && !/not\s+available/i.test(val)) {
        fac.address = val;
      }
      return true;
    }

    if (/^(?:distance|proximity)$/i.test(keyRaw) && val) {
      fac.distance = val;
      return true;
    }

    if (/^(?:organizer|date|time|type|category)$/i.test(keyRaw) && val) {
      fac.extraNotes.push(`${keyRaw}: ${val}`);
      return true;
    }
  }

  // Handle nested lines that don't fit a clean key: value format without losing data
  if (normalized) {
    fac.extraNotes.push(normalized);
    return true;
  }
  return false;
}

function finalizeFacility(fac) {
  fac.phones = Array.from(new Set(fac.phones));
  if (fac.components.length > 0) {
    const sum = fac.components.reduce((acc, c) => acc + (parseInt(c.count.replace(/,/g, ""), 10) || 0), 0);
    if (sum > 0) {
      if (!fac.total || fac.total === "0") {
        fac.total = String(sum);
      }
      fac.zeroOrStatus = "";
    } else if (!fac.total) {
      fac.zeroOrStatus = "0 units";
    }
  }
  return fac;
}

function parseFacilityHeader(headerText) {
  let clean = stripMarkdownWrappers(headerText);
  let city = "";
  const cityMatch = clean.match(/\(([^)]+)\)\s*$/);
  if (cityMatch) {
    const cand = cityMatch[1].trim();
    // Avoid confusing facility acronyms at end like (AIIMS) if very short all-caps, though cities like (Pune), (Mumbai), (New Delhi) apply
    if (!/^[A-Z]{2,5}$/.test(cand)) {
      city = cand;
      clean = clean.replace(/\s*\([^)]+\)\s*$/, "").trim();
    }
  }
  return { name: clean, city };
}

function isAdvisoryInstructionLine(title) {
  const t = String(title || "").trim();
  if (
    /^(?:always\s+)?(?:call|contact|verify|confirm|carry|bring|check|ask|ensure|sign\s+in|post|visit|open|explore|submit|receive|complete|register|note|important|step\s+\d)\b/i.test(
      t
    )
  ) {
    return true;
  }
  return /call before|requisition|alert voluntary|step\s+\d|check back|host a camp|submit the pledge|receive your certificate|before traveling|before heading|physically confirm|crossmatching/i.test(
    t
  );
}

function isLikelyFacilityTitle(title) {
  if (isAdvisoryInstructionLine(title)) {
    return false;
  }
  return /blood\s*(?:bank|centre|center)|hospital|medical\s*(?:college|centre|center|trust|foundation|institute)|clinic|red\s*cross|charitable|trust\b|sahyadri|jehangir|deenanath|apollo|hinduja|kem\b|sassoon|aiims|ram\s*manohar/i.test(
    title
  );
}

/**
 * Shared accessible safe markdown renderer supporting structured clinical alerts,
 * component stock overview grids, facility cards with dialable phone links, tables,
 * and clickable internal LifeLink routes while preserving `.mo-w` spans for stagger animation.
 */
export function renderFormattedMarkdown(text, options = {}) {
  if (!text) return null;
  const { onNavigate } = options;

  // 1. Pre-normalize line endings, strip stray LLM control tokens & leaked reasoning preambles
  let sanitized = String(text)
    .replace(/\r\n?/g, "\n")
    .replace(/<\|tool_call_start\|>[\s\S]*?(?:<\|tool_call_end\|>|$)/gi, "")
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, "")
    .replace(/<\|[^|>]+\|>/g, "")
    .trim();

  if (/^(?:here(?:'|’)s a thinking process|thinking process|internal reasoning|chain of thought)\s*:/i.test(sanitized)) {
    const finalMatch =
      sanitized.match(/\n(?:Final (?:Answer|Response)|Response|Answer)\s*:\s*\n/i) ||
      sanitized.match(/\n(?=(?:Hello!\s*I am Karishma|Here are the (?:latest|top|verified)|###\s*⚠️\s*Important Clinical|###\s*Important Clinical|⚠️\s*\*?\*?Important Clinical))/i);
    if (finalMatch && finalMatch.index !== undefined) {
      sanitized = sanitized
        .slice(finalMatch.index + (finalMatch[0].includes(":") ? finalMatch[0].length : 0))
        .trim();
    }
  }

  sanitized = sanitized
    .replace(
      /(?:[ \t]*\n)*[ \t]*`{3,}[a-z0-9_-]*[ \t]*\n[ \t]*(\/(?:directory|blood-camps|pledge|login|register|dashboard\/(?:donor|requester|organizer|super-admin)|privacy|terms)[^\s`\n]*)[ \t]*\n[ \t]*`{3,}[ \t]*/gi,
      " `$1`"
    )
    .replace(/`{2,}([^`\n]+?)`{2,}/g, "`$1`")
    // Collapse redundant "<Page Title> [page] at /route" phrases into clean markdown links so no duplicate text or raw "/" appears
    .replace(
      /(?:\*\*|__)?(Blood\s+Donation\s+Camps(?:\s+page)?|Blood\s+Bank\s+(?:&\s+Stock\s+)?Directory(?:\s+page)?|User\s+Registration(?:\s+page)?|Registration(?:\s+page)?|Donor\s+Dashboard|Requester\s+Dashboard|Organizer\s+Dashboard|Privacy\s+Policy|Terms\s+(?:&|and)\s+Conditions)(?:\*\*|__)?(?:\s+page)?\s*(?:at|on|via|:)\s*`?(\/(?:blood-camps|directory|pledge|login|register|privacy|terms|dashboard\/[a-z0-9_-]+))`?/gi,
      (_, label, url) => `[${label.replace(/\s+page$/i, "").trim()}](${url})`
    )
    .replace(
      /\b((?:interactive|complete|full)\s+directory|directory)\s+at\s+`?(\/directory)`?/gi,
      (_, label, url) => `[${label.trim()}](${url})`
    )
    // Trim extra whitespace between an inline route path/code token/markdown link and trailing punctuation
    .replace(
      /(\[[^\]]+\]\(\/(?:directory|blood-camps|pledge(?:\/certificate\/[A-Za-z0-9_:-]+)?|login|register|privacy|terms|dashboard(?:\/[a-z0-9_-]+)?)\)|`?\/(?:directory|blood-camps|pledge(?:\/certificate\/[A-Za-z0-9_:-]+)?|login|register|privacy|terms|dashboard(?:\/[a-z0-9_-]+)?)`?)[ \t]+([.,;:!?)])/gi,
      "$1$2"
    )
    .replace(/\n+\s*\d+[\.)]?\s*$/, "")
    .replace(/\n\s*\d+[\.)]?\s*(?=\n)/g, "\n");

  // Deduplicate repeated Directory footers
  sanitized = sanitized.replace(
    /(\*?\*?\(Showing top results[^\n]+\*?\*?\n*){2,}/gi,
    "*(Showing top results. You can explore all registered facilities on the interactive [Directory](/directory) or specify an area.)*\n"
  );

  // Isolate headings (### ...) and HRs (---) onto standalone paragraphs so headings never mash into alerts/prose
  sanitized = sanitized
    .replace(/^[ \t]*(#{1,4}[ \t]+[^\n]+)$/gm, "\n\n$1\n\n")
    .replace(/^[ \t]*([-*_]{3,})[ \t]*$/gm, "\n\n$1\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const rawBlocks = sanitized.split(/\n{2,}/);
  const blocks = [];

  for (let bIdx = 0; bIdx < rawBlocks.length; bIdx++) {
    const raw = rawBlocks[bIdx].trim();
    if (!raw) continue;

    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    // Filter out block if it's only a lone number
    if (lines.length === 1 && /^\d+[\.)]?$/.test(lines[0])) {
      continue;
    }

    // 1. Horizontal Rule
    if (lines.length === 1 && /^[-*_]{3,}$/.test(lines[0])) {
      blocks.push({ type: "hr" });
      continue;
    }

    // 2. Standalone Heading (### Heading) — check look-ahead for clinical alert or stock overview fusion
    if (lines.length === 1 && /^#{1,4}\s+/.test(lines[0])) {
      const headingText = lines[0].replace(/^#{1,4}\s*/, "").replace(/^⚠️\s*/, "").replace(/:\s*$/, "").trim();
      const nextRaw = rawBlocks[bIdx + 1]?.trim();

      if (
        nextRaw &&
        /(?:clinical|medical|component).*(?:safety|notice|note|warning|directive)/i.test(headingText) &&
        /(?:interchangeable|distinct (?:clinical|medical)|treating (?:doctor|physician)|crossmatching)/i.test(nextRaw)
      ) {
        bIdx++;
        const nextLines = nextRaw.split("\n").map((l) => l.trim()).filter(Boolean);
        blocks.push({
          type: "clinical_alert",
          title: headingText,
          content: nextLines.map((l) => l.replace(/^>\s*/, "").replace(/^#{1,4}\s*/, "")).join(" "),
        });
        continue;
      }

      blocks.push({ type: "h", text: headingText });
      continue;
    }

    // 3. Clinical Safety Alert Banner (single-block alert or blockquote warning)
    const blockJoined = lines.join(" ");
    const hasInterchangeableWarning =
      /never\s+(?:medically\s+|clinically\s+)?interchangeable|not\s+(?:medically\s+|clinically\s+)?interchangeable/i.test(blockJoined);
    const hasSafetyBannerCue = lines.some((l) => /⚠️|important clinical|clinical safety|clinical notice/i.test(l));

    if (hasInterchangeableWarning || (hasSafetyBannerCue && /crossmatch|treating (?:doctor|physician)|requisition/i.test(blockJoined))) {
      let title = "Important Clinical Safety Note";
      const contentLines = [];
      for (const l of lines) {
        const cleanLine = l.replace(/^>\s*/, "").replace(/^#{1,4}\s*/, "").replace(/^⚠️\s*/, "").trim();
        if (!cleanLine) continue;
        if (
          title === "Important Clinical Safety Note" &&
          /^(?:\*\*|__)?(?:important\s+)?(?:clinical|medical|component)\s+(?:safety|notice|note|warning|directive)[^.:\n]{0,40}:?(?:\*\*|__)?$/i.test(
            cleanLine
          )
        ) {
          title = stripMarkdownWrappers(cleanLine).replace(/:\s*$/, "");
          continue;
        }
        const inlineHeader = cleanLine.match(
          /^(?:\*\*|__)?((?:important\s+)?(?:clinical|medical|component)\s+(?:safety|notice|note|warning|directive)[^:\n]{0,35})\s*:\s*(?:\*\*|__)?\s*(.+)$/i
        );
        if (inlineHeader && title === "Important Clinical Safety Note") {
          title = stripMarkdownWrappers(inlineHeader[1]).trim();
          if (inlineHeader[2].trim()) contentLines.push(inlineHeader[2].trim());
          continue;
        }
        contentLines.push(cleanLine);
      }

      // Absorb immediately preceding clinical heading if we just added one
      const prevBlock = blocks[blocks.length - 1];
      if (
        prevBlock &&
        prevBlock.type === "h" &&
        /(?:clinical|medical|component).*(?:safety|notice|note|warning)/i.test(prevBlock.text)
      ) {
        title = prevBlock.text;
        blocks.pop();
      }

      blocks.push({
        type: "clinical_alert",
        title,
        content: contentLines.join(" "),
      });
      continue;
    }

    // 4. Stock Overview Component Grid Block (only when block is NOT a numbered/detailed facility entry)
    const blockHasFacilityMarkers =
      /^(?:\*\*|__|#{1,4}\s*)?\d+[\.)]\s+/.test(lines[0]) ||
      lines.some((l) => {
        const cleanL = stripMarkdownWrappers(l.replace(/^(?:\s*[-*•]\s*)+/, ""));
        const k = cleanL.split(":")[0]?.trim() || "";
        return /^(?:available\s*(?:units|stock)(?:\s*\([^)]+\))?|units?\s*available(?:\s*\([^)]+\))?|confirmed\s*available\s*units(?:\s*\([^)]+\))?|phone|contact(?:\s*(?:details|no\.?|number))?|tel(?:ephone)?(?:\s*(?:no\.?|number))?|mobile|helpline|address)$/i.test(k);
      }) ||
      isLikelyFacilityTitle(stripMarkdownWrappers(lines[0].replace(/^[-*•]\s+/, "")));

    if (!blockHasFacilityMarkers) {
      const overviewItems = [];
      const overviewNotes = [];
      let overviewTitle = "";
      for (const line of lines) {
        if (/^[-*•]\s+/.test(line)) {
          const cleanedLine = stripMarkdownWrappers(line.replace(/^[-*•]\s+/, ""));
          const match = cleanedLine.match(/^([^:]{2,55}?)\s*:\s*([0-9,]+)\s*(?:units?\b)?/i);
          if (match && COMPONENT_LINE_KEY_RE.test(match[1].replace(/\s*\([^)]*\)\s*$/g, "").trim())) {
            overviewItems.push({ label: match[1].trim(), count: match[2].trim() });
            continue;
          }
        }
        if (/overview of|component.*summary|component breakdown|available stock overview|gross total|across all/i.test(line)) {
          if (!overviewTitle && /^#{1,4}|overview|breakdown|summary/i.test(line)) {
            overviewTitle = stripMarkdownWrappers(line).replace(/^#{1,4}\s*/, "").replace(/:\s*$/, "");
          } else {
            overviewNotes.push(stripMarkdownWrappers(line));
          }
        } else if (/^\*?\s*Note:|reporting facilities|total facilities/i.test(line)) {
          overviewNotes.push(stripMarkdownWrappers(line));
        }
      }

      if (overviewItems.length >= 2) {
        const prevBlock = blocks[blocks.length - 1];
        if (
          !overviewTitle &&
          prevBlock &&
          prevBlock.type === "h" &&
          /overview|component|inventory|breakdown|stock/i.test(prevBlock.text)
        ) {
          overviewTitle = prevBlock.text;
          blocks.pop();
        }
        blocks.push({
          type: "stock_overview",
          title: overviewTitle || "Component-Wise Stock Overview",
          items: overviewItems,
          note: overviewNotes.join(" "),
        });
        continue;
      }
    }

    // 5. Orphan Facility Sub-lines following an earlier facility card OR numbered/facility heading
    if (
      lines.every((l) => /^[-*•]\s+/.test(l)) &&
      lines.some((l) => {
        const k = stripMarkdownWrappers(l.replace(/^[-*•]\s+/, "")).split(":")[0]?.trim();
        return FACILITY_DETAIL_KEY_RE.test(k) || COMPONENT_LINE_KEY_RE.test(k);
      })
    ) {
      const prevBlock = blocks[blocks.length - 1];
      if (prevBlock?.type === "facility_cards") {
        const lastFac = prevBlock.facilities[prevBlock.facilities.length - 1];
        if (lastFac) {
          for (const l of lines) applyFacilityDetailLine(lastFac, l);
          finalizeFacility(lastFac);
          continue;
        }
      } else if (
        prevBlock?.type === "h" &&
        (/^\d+[\.)]\s+/.test(prevBlock.text) || isLikelyFacilityTitle(prevBlock.text))
      ) {
        const numHead = prevBlock.text.match(/^(\d+)[\.)]\s+(.+)$/);
        const idxNum = numHead ? parseInt(numHead[1], 10) : 1;
        const hdr = parseFacilityHeader(numHead ? numHead[2] : prevBlock.text);
        const newFac = {
          index: idxNum,
          name: hdr.name,
          city: hdr.city,
          components: [],
          total: "",
          zeroOrStatus: "",
          phones: [],
          phoneNote: "",
          address: "",
          extraNotes: [],
        };
        for (const l of lines) applyFacilityDetailLine(newFac, l);
        blocks.pop();
        blocks.push({ type: "facility_cards", facilities: [finalizeFacility(newFac)] });
        continue;
      }
    }

    // 6. Facility Cards (Numbered items, bold-numbered items, OR unnumbered/bulleted facilities with detail lines)
    const cleanFirstLineNum = lines[0].replace(/^(?:\*\*|__|#{1,4}\s*)(?=\d+[\.)]\s+)/, "");
    const isNumberedBlock = /^\d+[\.)]\s+/.test(cleanFirstLineNum);
    const hasDetailSubline = lines.slice(1).some((l) => {
      const k = stripMarkdownWrappers(l.replace(/^(?:\s*[-*•]\s*)+/, "")).split(":")[0]?.trim();
      return FACILITY_DETAIL_KEY_RE.test(k) || COMPONENT_LINE_KEY_RE.test(k);
    });
    const isSingleUnnumberedFacility =
      lines.length >= 2 &&
      hasDetailSubline &&
      (
        /^(?:\*\*|__)[^*]+(?:\*\*|__)(?:\s*\([^)]+\))?$/.test(lines[0]) ||
        (
          /^[-*•]\s+(?:\*\*|__)[^*]+(?:\*\*|__)/.test(lines[0]) &&
          isLikelyFacilityTitle(stripMarkdownWrappers(lines[0].replace(/^[-*•]\s+/, "")))
        )
      );

    if (isNumberedBlock || isSingleUnnumberedFacility) {
      const candidateFacilities = [];
      let currentFac = null;

      if (isSingleUnnumberedFacility) {
        const hdr = parseFacilityHeader(lines[0].replace(/^[-*•]\s+/, ""));
        currentFac = {
          index: 1,
          name: hdr.name,
          city: hdr.city,
          components: [],
          total: "",
          zeroOrStatus: "",
          phones: [],
          phoneNote: "",
          address: "",
          extraNotes: [],
        };
        for (let idx = 1; idx < lines.length; idx++) {
          applyFacilityDetailLine(currentFac, lines[idx]);
        }
        candidateFacilities.push(finalizeFacility(currentFac));
      } else {
        for (const line of lines) {
          const cleanLineForNum = line.replace(/^(?:\*\*|__|#{1,4}\s*)(?=\d+[\.)]\s+)/, "");
          const numMatch = cleanLineForNum.match(/^(\d+)[\.)]\s+(.+)$/);
          if (numMatch) {
            if (currentFac) candidateFacilities.push(finalizeFacility(currentFac));
            const hdr = parseFacilityHeader(numMatch[2]);
            currentFac = {
              index: parseInt(numMatch[1], 10),
              name: hdr.name,
              city: hdr.city,
              components: [],
              total: "",
              zeroOrStatus: "",
              phones: [],
              phoneNote: "",
              address: "",
              extraNotes: [],
            };
          } else if (currentFac) {
            applyFacilityDetailLine(currentFac, line);
          }
        }
        if (currentFac) candidateFacilities.push(finalizeFacility(currentFac));
      }

      const prevBlockBeforeList = blocks[blocks.length - 1];
      const isPrecededByAdvisoryHeading =
        prevBlockBeforeList?.type === "h" &&
        /next\s*step|verification|important|precaution|advisory|guideline|reminder|safety|checklist/i.test(
          prevBlockBeforeList.text
        );

      const hasExplicitFacilityMetrics = candidateFacilities.some(
        (f) =>
          f.components.length > 0 ||
          f.total !== "" ||
          f.zeroOrStatus !== "" ||
          f.phones.length > 0 ||
          f.phoneNote !== "" ||
          f.address !== ""
      );

      const validFacilityCards = candidateFacilities.filter((f) => {
        if (isAdvisoryInstructionLine(f.name) && f.components.length === 0 && !f.total && !f.phones.length) {
          return false;
        }
        return true;
      });

      const hasStructuredFacilityData =
        validFacilityCards.length > 0 &&
        !isPrecededByAdvisoryHeading &&
        (hasExplicitFacilityMetrics ||
          (validFacilityCards.length >= 2 && validFacilityCards.every((f) => isLikelyFacilityTitle(f.name))) ||
          validFacilityCards.some((f) => f.extraNotes.length > 0 && isLikelyFacilityTitle(f.name)));

      if (hasStructuredFacilityData) {
        blocks.push({
          type: "facility_cards",
          facilities: validFacilityCards,
        });
        continue;
      }
    }

    // 7. Interactive Directory CTA Banner (deduplicated later if repeated)
    if (
      lines.length === 1 &&
      (/showing top results.*\[Directory\]\(\/directory\)/i.test(lines[0]) || /interactive \[Directory\]\(\/directory\)/i.test(lines[0]))
    ) {
      if (!blocks.some((b) => b.type === "directory_cta")) {
        blocks.push({ type: "directory_cta", text: lines[0] });
      }
      continue;
    }

    // 8. Markdown Table (promote Blood Bank directory tables to structured Facility Cards)
    if (lines.length >= 2 && lines[0].startsWith("|") && lines.some((l) => /^\|?\s*[-:]+[-| :]*\|?$/.test(l))) {
      const headerLine = lines[0];
      const dataLines = lines.slice(1).filter((l) => !/^\|?\s*[-:]+[-| :]*\|?$/.test(l));
      const headers = headerLine.split("|").map((h) => h.trim()).filter(Boolean);
      const rows = dataLines.map((row) => row.split("|").map((c) => c.trim()).filter(Boolean));

      const hasFacilityCol = headers.some((h) => /\b(?:blood\s*bank|facility|hospital|centre|center|name)\b/i.test(stripMarkdownWrappers(h)));
      const hasStockOrPhoneCol = headers.some((h) => /\b(?:stock|units?|available|prbc|ffp|whole|platelet|cryo|phone|contact)\b/i.test(stripMarkdownWrappers(h)));
      const hasCriteriaCol = headers.some((h) => /\b(?:interval|eligibility|criteria|requirement|weight|age)\b/i.test(stripMarkdownWrappers(h)));

      if (hasFacilityCol && hasStockOrPhoneCol && !hasCriteriaCol && rows.length > 0) {
        const tableFacilities = rows
          .map((row, rIdx) => {
            const fac = {
              index: rIdx + 1,
              name: "",
              city: "",
              components: [],
              total: "",
              zeroOrStatus: "",
              phones: [],
              phoneNote: "",
              address: "",
              extraNotes: [],
            };
            headers.forEach((h, colIdx) => {
              const headerClean = stripMarkdownWrappers(h);
              const cell = stripMarkdownWrappers(row[colIdx] || "");
              if (!cell) return;
              if (/\b(?:blood\s*bank|facility|hospital|centre|center|name)\b/i.test(headerClean) && !fac.name) {
                const hdr = parseFacilityHeader(cell.replace(/^\d+[\.)]\s+/, ""));
                fac.name = hdr.name;
                fac.city = hdr.city;
              } else if (/^(?:city|location|district|address)$/i.test(headerClean)) {
                if (!fac.city && headerClean.toLowerCase() === "city") fac.city = cell;
                else fac.address = cell;
              } else if (COMPONENT_LINE_KEY_RE.test(headerClean) && /^[0-9,]+/.test(cell)) {
                fac.components.push({ name: headerClean, count: cell.match(/^([0-9,]+)/)[1] });
              } else if (/\b(?:total)\b/i.test(headerClean) && /^[0-9,]+/.test(cell)) {
                fac.total = cell.match(/^([0-9,]+)/)[1];
              } else if (/\b(?:phone|contact|tel|mobile|helpline)\b/i.test(headerClean)) {
                const nums = cleanPhoneNumbers(cell);
                if (nums.length > 0) fac.phones.push(...nums);
                else fac.phoneNote = "Contact available in directory";
              } else {
                applyFacilityDetailLine(fac, `${headerClean}: ${cell}`);
              }
            });
            return finalizeFacility(fac);
          })
          .filter((f) => f.name);

        if (tableFacilities.length > 0) {
          blocks.push({ type: "facility_cards", facilities: tableFacilities });
          continue;
        }
      }

      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // 9. Blockquote
    if (lines.every((l) => /^>\s*/.test(l))) {
      blocks.push({
        type: "blockquote",
        text: lines.map((l) => l.replace(/^>\s*/, "")).join(" "),
      });
      continue;
    }

    // 10. Bullet List
    if (lines.every((l) => /^[-*•]\s+/.test(l))) {
      const items = lines.map((l) => l.replace(/^[-*•]\s+/, "")).filter((item) => item.trim().length > 0);
      if (items.length > 0) blocks.push({ type: "ul", items });
      continue;
    }

    // 11. Ordered / Numbered List (supports continuation lines and nested sub-bullets inside steps)
    if (/^\d+[\.)]\s+/.test(lines[0])) {
      const olItems = [];
      let curItem = null;
      let validOrdered = true;

      for (const line of lines) {
        const numMatch = line.match(/^(\d+)[\.)]\s+(.+)$/);
        if (numMatch) {
          curItem = {
            num: parseInt(numMatch[1], 10),
            text: numMatch[2].trim(),
            subBullets: [],
          };
          olItems.push(curItem);
        } else if (/^[-*•]\s+/.test(line)) {
          if (!curItem) {
            validOrdered = false;
            break;
          }
          const subText = line.replace(/^[-*•]\s+/, "").trim();
          if (subText) curItem.subBullets.push(subText);
        } else if (curItem) {
          if (curItem.subBullets.length > 0) {
            curItem.subBullets[curItem.subBullets.length - 1] += ` ${line.trim()}`;
          } else {
            curItem.text += ` ${line.trim()}`;
          }
        }
      }

      if (validOrdered && olItems.length > 0) {
        blocks.push({ type: "ol", items: olItems });
        continue;
      }
    }

    // 12. Mixed paragraph + bullet list
    if (lines.some((l) => /^[-*•]\s+/.test(l))) {
      const subItems = [];
      let currentP = [];
      for (const line of lines) {
        if (/^[-*•]\s+/.test(line)) {
          if (currentP.length > 0) {
            subItems.push({ type: "p", text: currentP.join(" ") });
            currentP = [];
          }
          const cleanLi = line.replace(/^[-*•]\s+/, "").trim();
          if (cleanLi) subItems.push({ type: "li", text: cleanLi });
        } else {
          currentP.push(line);
        }
      }
      if (currentP.length > 0) subItems.push({ type: "p", text: currentP.join(" ") });

      let curUl = [];
      for (const item of subItems) {
        if (item.type === "li") {
          curUl.push(item.text);
        } else {
          if (curUl.length > 0) {
            blocks.push({ type: "ul", items: curUl });
            curUl = [];
          }
          if (item.text.trim()) blocks.push({ type: "p", text: item.text });
        }
      }
      if (curUl.length > 0) blocks.push({ type: "ul", items: curUl });
      continue;
    }

    const pText = lines.join(" ").trim();

    // Attach doctor component question directly into preceding clinical_alert box
    if (/which specific blood component.*treating (?:doctor|physician|medical)/i.test(pText)) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "clinical_alert" && !prev.question) {
        prev.question = pText;
        continue;
      }
    }

    if (pText && !/^\d+[\.)]?$/.test(pText)) {
      blocks.push({ type: "p", text: pText });
    }
  }

  // Merge consecutive facility_cards blocks and sequential ol step blocks into single containers
  const mergedBlocks = [];
  for (const b of blocks) {
    const prev = mergedBlocks[mergedBlocks.length - 1];
    if (b.type === "facility_cards" && prev && prev.type === "facility_cards") {
      prev.facilities.push(...b.facilities);
      continue;
    }
    if (
      b.type === "ol" &&
      prev &&
      prev.type === "ol" &&
      prev.items.length > 0 &&
      b.items.length > 0 &&
      b.items[0].num > prev.items[prev.items.length - 1].num
    ) {
      prev.items.push(...b.items);
      continue;
    }
    mergedBlocks.push(b);
  }

  const handleLinkClick = (e, url) => {
    if (!url) return;
    if ((url.startsWith("/") || url.startsWith("action:")) && onNavigate) {
      e.preventDefault();
      onNavigate(url);
    }
  };

  const renderWords = (rawStr, keyBase) =>
    rawStr.split(/(\s+)/).map((w, wIdx) => {
      if (!w) return null;
      if (/^\s+$/.test(w)) return " ";
      return (
        <span key={`${keyBase}-w${wIdx}`} className="mo-w">
          {w}
        </span>
      );
    });

  const renderTextWithInlineRoutes = (segment, keyBase, wrapperTag = null) => {
    if (!segment) return null;
    const subParts = [];
    let segLast = 0;
    let rMatch;
    INLINE_ROUTE_FINDER_RE.lastIndex = 0;
    while ((rMatch = INLINE_ROUTE_FINDER_RE.exec(segment)) !== null) {
      const leading = rMatch[1];
      const routePath = rMatch[2];
      const routeStart = rMatch.index + leading.length;
      if (routeStart > segLast) {
        subParts.push({ type: "plain", text: segment.slice(segLast, routeStart) });
      }
      subParts.push({ type: "route_pill", text: routePath, url: routePath });
      segLast = routeStart + routePath.length;
    }
    if (segLast < segment.length) {
      subParts.push({ type: "plain", text: segment.slice(segLast) });
    }

    const inner = subParts.map((sp, sIdx) => {
      if (sp.type === "route_pill") {
        const displayLabel = getFriendlyRouteLabel(sp.url, sp.text);
        const spans = renderWords(displayLabel, `${keyBase}-s${sIdx}`);
        return (
          <a
            key={`${keyBase}-s${sIdx}`}
            href={sp.url}
            onClick={(e) => handleLinkClick(e, sp.url)}
            className="mo-link mo-route-pill"
          >
            {spans}
            <span className="mo-route-arrow" aria-hidden="true">↗</span>
          </a>
        );
      }
      const spans = renderWords(sp.text, `${keyBase}-s${sIdx}`);
      return <React.Fragment key={`${keyBase}-s${sIdx}`}>{spans}</React.Fragment>;
    });

    if (wrapperTag === "bold") return <strong key={keyBase} className="mo-bold">{inner}</strong>;
    if (wrapperTag === "italic") return <em key={keyBase} className="mo-em">{inner}</em>;
    return <React.Fragment key={keyBase}>{inner}</React.Fragment>;
  };

  // Parse inline markdown: ![img](url), [link](url), **bold**, *italic*, `code`, AND bare internal paths (/directory)
  const parseInlineWords = (str, prefix) => {
    if (!str) return null;
    const parts = [];
    const regex = /(!\[([^\]]*)\]\(([^)]+)\))|(\[([^\]]+)\]\(([^)]+)\))|(\*\*|__)(.*?)\7|(`)(.*?)\9|(\*|_)(.*?)\11/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(str)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: "text", text: str.slice(lastIndex, match.index) });
      }
      if (match[1]) {
        parts.push({ type: "image", alt: match[2], url: match[3] });
      } else if (match[4]) {
        parts.push({ type: "link", text: match[5], url: match[6] });
      } else if (match[7]) {
        parts.push({ type: "bold", text: match[8] });
      } else if (match[9]) {
        const codeText = match[10].trim();
        if (KNOWN_INTERNAL_ROUTE_RE.test(codeText)) {
          parts.push({ type: "route_pill", text: codeText, url: codeText });
        } else {
          parts.push({ type: "code", text: match[10] });
        }
      } else if (match[11]) {
        parts.push({ type: "italic", text: match[12] });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < str.length) {
      parts.push({ type: "text", text: str.slice(lastIndex) });
    }

    return parts.map((part, pIdx) => {
      if (part.type === "image") {
        return (
          <span
            key={`${prefix}-img-${pIdx}`}
            className="mo-inline-img-wrap"
            style={{
              display: "block",
              margin: "12px 0",
              textAlign: "center",
            }}
          >
            <img
              src={part.url}
              alt={part.alt || "image"}
              style={{
                maxWidth: "100%",
                maxHeight: "360px",
                borderRadius: "14px",
                border: "1px solid rgba(255, 255, 255, 0.16)",
                boxShadow: "0 8px 30px rgba(0, 0, 0, 0.45)",
                display: "inline-block",
                objectFit: "contain",
              }}
              loading="lazy"
            />
          </span>
        );
      }
      if (part.type === "link" || part.type === "route_pill") {
        if (part.url && part.url.startsWith("action:")) {
          return (
            <button
              key={`${prefix}-p${pIdx}`}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                onNavigate?.(part.url);
              }}
              className="mo-action-btn cursor-pointer"
            >
              {part.text}
            </button>
          );
        }
        const isInternalRouteLink =
          part.type === "route_pill" || (part.url && part.url.startsWith("/"));
        const displayLabel = isInternalRouteLink
          ? getFriendlyRouteLabel(part.url, part.text)
          : part.text;
        const spans = renderWords(displayLabel, `${prefix}-p${pIdx}`);
        const isExternal = /^https?:\/\//i.test(part.url);
        return (
          <a
            key={`${prefix}-p${pIdx}`}
            href={part.url}
            onClick={(e) => handleLinkClick(e, part.url)}
            className={isInternalRouteLink ? "mo-link mo-route-pill" : "mo-link"}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
          >
            {spans}
            {isInternalRouteLink && (
              <span className="mo-route-arrow" aria-hidden="true">↗</span>
            )}
          </a>
        );
      }
      if (part.type === "bold") {
        return (
          <strong key={`${prefix}-p${pIdx}`} className="mo-bold">
            {parseInlineWords(part.text, `${prefix}-p${pIdx}`)}
          </strong>
        );
      }
      if (part.type === "italic") {
        return (
          <em key={`${prefix}-p${pIdx}`} className="mo-em">
            {parseInlineWords(part.text, `${prefix}-p${pIdx}`)}
          </em>
        );
      }
      if (part.type === "code") {
        if (!part.text.trim()) return null;
        const spans = renderWords(part.text, `${prefix}-p${pIdx}`);
        return (
          <code key={`${prefix}-p${pIdx}`} className="mo-code">
            {spans}
          </code>
        );
      }
      return renderTextWithInlineRoutes(part.text, `${prefix}-p${pIdx}`, null);
    });
  };

  return mergedBlocks.map((block, bIdx) => {
    if (block.type === "hr") {
      return <hr key={`b-${bIdx}`} className="mo-divider" />;
    }

    if (block.type === "clinical_alert") {
      return (
        <div key={`b-${bIdx}`} className="mo-clinical-banner" role="alert">
          <div className="mo-clinical-header">
            <span className="mo-clinical-icon" aria-hidden="true">⚠️</span>
            <span className="mo-clinical-tag">Clinical Safety Directive</span>
          </div>
          <div className="mo-clinical-body">
            <div className="mo-clinical-highlight">
              {parseInlineWords(block.title, `b${bIdx}-title`)}
            </div>
            {block.content && (
              <div className="mo-clinical-content">
                {parseInlineWords(block.content, `b${bIdx}-cnt`)}
              </div>
            )}
            {block.question && (
              <div className="mo-clinical-question-box">
                <span className="mo-clinical-q-badge">Doctor's Component Requisition Required</span>
                <p>{parseInlineWords(block.question, `b${bIdx}-q`)}</p>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (block.type === "stock_overview") {
      return (
        <div key={`b-${bIdx}`} className="mo-stock-overview">
          <div className="mo-stock-header">
            <svg className="mo-stock-icon" viewBox="0 0 20 20" fill="currentColor">
              <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
            </svg>
            <span className="mo-stock-title">{block.title}</span>
          </div>
          <div className="mo-stock-grid">
            {block.items.map((item, idx) => (
              <div key={idx} className="mo-stock-card">
                <span className="mo-stock-card-label" title={item.label}>{item.label}</span>
                <span className="mo-stock-card-val">
                  {item.count} <small>units</small>
                </span>
              </div>
            ))}
          </div>
          {block.note && (
            <div className="mo-stock-note">{parseInlineWords(block.note, `b${bIdx}-note`)}</div>
          )}
        </div>
      );
    }

    if (block.type === "facility_cards") {
      return (
        <div key={`b-${bIdx}`} className="mo-facilities-wrap">
          {block.facilities.map((fac, fIdx) => (
            <div key={`${fac.index}-${fIdx}`} className="mo-facility-card">
              <div className="mo-facility-head">
                <div className="mo-facility-index">{fac.index}</div>
                <div className="mo-facility-info">
                  <div className="mo-facility-name">{fac.name}</div>
                  {fac.city && <span className="mo-facility-city">{fac.city}</span>}
                  {fac.address && <div className="mo-facility-address">{fac.address}</div>}
                </div>
                {fac.total ? (
                  <div className="mo-facility-total-badge">
                    <span className="mo-facility-total-num">{fac.total}</span>
                    <span className="mo-facility-total-lbl">Total Units</span>
                  </div>
                ) : fac.distance ? (
                  <div className="mo-facility-distance-badge flex items-center gap-1">
                    <svg className="w-3 h-3 text-[#ef4444] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                    <span>{fac.distance}</span>
                  </div>
                ) : fac.zeroOrStatus ? (
                  <div className="mo-facility-zero-badge">
                    <span>{fac.zeroOrStatus}</span>
                  </div>
                ) : null}
              </div>

              {fac.components.length > 0 && (
                <div className="mo-facility-chips">
                  {fac.components.map((c, cIdx) => (
                    <span key={cIdx} className="mo-component-chip">
                      <span className="mo-chip-name">{c.name}:</span>
                      <strong className="mo-chip-val">{c.count}</strong>
                    </span>
                  ))}
                </div>
              )}

              {fac.extraNotes.length > 0 && (
                <div className="mo-facility-extra">
                  {fac.extraNotes.map((note, nIdx) => (
                    <div key={nIdx}>{parseInlineWords(note, `b${bIdx}-f${fIdx}-n${nIdx}`)}</div>
                  ))}
                </div>
              )}

              <div className="mo-facility-actions">
                {fac.phones.map((num, pIdx) => (
                  <a
                    key={pIdx}
                    href={`tel:${num.replace(/[^0-9+]/g, "")}`}
                    className="mo-facility-call-btn"
                    title={`Call ${fac.name} (${num})`}
                  >
                    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 4V3z" />
                    </svg>
                    <span>Call {num}</span>
                  </a>
                ))}
                {fac.phones.length === 0 && fac.phoneNote && (
                  <span className="mo-facility-phone-note">{fac.phoneNote}</span>
                )}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    [
                      fac.name,
                      fac.address && !fac.address.toLowerCase().includes(fac.name.toLowerCase()) ? fac.address : null,
                      fac.city,
                      "India",
                    ]
                      .filter(Boolean)
                      .join(", ")
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mo-facility-directions-btn"
                  title={`Get directions to ${fac.name} in Google Maps`}
                >
                  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="3 11 22 2 13 21 11 13 3 11" />
                  </svg>
                  <span>Directions</span>
                </a>
              </div>
            </div>
          ))}
          <BloodBankLocationsMap
            facilities={block.facilities}
            targetCity={block.facilities.find((f) => f.city)?.city || ""}
          />
        </div>
      );
    }

    if (block.type === "directory_cta") {
      return (
        <div key={`b-${bIdx}`} className="mo-directory-banner">
          <div className="mo-dir-banner-left">
            <span className="mo-dir-dot" />
            <div>
              <div className="mo-dir-title">Explore Complete National Directory</div>
              <div className="mo-dir-desc">Browse, filter, and verify all accredited blood banks with full inventory records across India.</div>
            </div>
          </div>
          <a
            href="/directory"
            onClick={(e) => handleLinkClick(e, "/directory")}
            className="mo-dir-action-btn"
          >
            <span>Open Directory</span>
            <span>→</span>
          </a>
        </div>
      );
    }

    if (block.type === "table") {
      return (
        <div key={`b-${bIdx}`} className="mo-table-wrap">
          <table className="mo-table">
            {block.headers.length > 0 && (
              <thead>
                <tr>
                  {block.headers.map((h, hIdx) => (
                    <th key={`th-${bIdx}-${hIdx}`}>
                      {parseInlineWords(h, `b${bIdx}-th${hIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`tr-${bIdx}-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td key={`td-${bIdx}-${rIdx}-${cIdx}`}>
                      {parseInlineWords(cell, `b${bIdx}-r${rIdx}-c${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (block.type === "h") {
      return (
        <h4 key={`b-${bIdx}`} className="mo-subhead">
          {parseInlineWords(block.text, `b${bIdx}`)}
        </h4>
      );
    }
    if (block.type === "blockquote") {
      return (
        <blockquote key={`b-${bIdx}`} className="mo-quote">
          {parseInlineWords(block.text, `b${bIdx}`)}
        </blockquote>
      );
    }
    if (block.type === "ul") {
      return (
        <ul key={`b-${bIdx}`} className="mo-ul">
          {block.items.map((item, iIdx) => (
            <li key={`li-${bIdx}-${iIdx}`} className="mo-li">
              {parseInlineWords(item, `b${bIdx}-i${iIdx}`)}
            </li>
          ))}
        </ul>
      );
    }
    if (block.type === "ol") {
      const startNum = block.items[0]?.num || 1;
      return (
        <ol key={`b-${bIdx}`} start={startNum} className="mo-ol">
          {block.items.map((item, iIdx) => {
            const stepText = typeof item === "string" ? item : item.text;
            const stepNum = typeof item === "string" ? startNum + iIdx : item.num;
            const subBullets = typeof item === "string" ? [] : item.subBullets || [];
            return (
              <li key={`oli-${bIdx}-${iIdx}`} value={stepNum} className="mo-li">
                {parseInlineWords(stepText, `b${bIdx}-i${iIdx}`)}
                {subBullets.length > 0 && (
                  <ul className="mo-ul mo-ul-nested">
                    {subBullets.map((sub, sIdx) => (
                      <li key={`sub-${bIdx}-${iIdx}-${sIdx}`} className="mo-li">
                        {parseInlineWords(sub, `b${bIdx}-i${iIdx}-s${sIdx}`)}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      );
    }

    return (
      <p key={`b-${bIdx}`} className="mo-p">
        {parseInlineWords(block.text, `b${bIdx}`)}
      </p>
    );
  });
}
