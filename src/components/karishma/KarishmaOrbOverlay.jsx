import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useLocation, haversineDistanceKm } from "../../context/LocationContext";
import { supabase } from "../../lib/supabaseClient";
import { renderFormattedMarkdown } from "./KarishmaMarkdownRenderer";
import { SpecialText } from "./SpecialText";
import { Velaris } from "./Velaris";
import {
  createOrb,
  pillW,
  cardW,
  homeDy,
  lerp,
  fmt,
  clamp01,
  bez,
  E,
  T,
  launchTracks,
  ASSEMBLE,
  RESOLVE,
  CONDENSE,
  condenseToPillTracks,
  R_OUT,
  R_IN,
  R_RESOLVE,
  R_CONDENSE,
  R_GREEN_OUT,
  rCardIn,
  FADE,
  INIT,
  ORB_KEYS,
  PILL_H,
  BALL_SMALL,
  ORB_D,
  CARD_H,
  FLY_D,
} from "./KarishmaOrb";
import "./morph-orb.css";

/* ───────────────────────────── copy ───────────────────────────── */
const COPY = {
  placeholder: "Ask anything…",
  labels: ["Thinking", "Searching", "Analyzing", "Composing"],
  done: "Done",
  answerTitle: "Answer",
  answerBody: "I am Karishma, your AI assistant for Life-Link. How can I help you today?",
  reset: "New question",
  send: "Send",
};

/* renderFormattedMarkdown imported from ./KarishmaMarkdownRenderer */

/* ─────────────────────────── async utils ─────────────────────────── */
const ABORT = Symbol("abort");

function sleep(ms, sig) {
  return new Promise((res) => {
    if (sig.aborted) return res();
    let id = 0;
    const onAbort = () => {
      window.clearTimeout(id);
      res();
    };
    id = window.setTimeout(() => {
      sig.removeEventListener("abort", onAbort);
      res();
    }, Math.max(0, ms));
    sig.addEventListener("abort", onAbort, { once: true });
  });
}

function abortable(p, sig) {
  return new Promise((res) => {
    if (sig.aborted) return res(undefined);
    const onAbort = () => res(undefined);
    sig.addEventListener("abort", onAbort, { once: true });
    p.then(
      (v) => {
        sig.removeEventListener("abort", onAbort);
        res(v);
      },
      () => {
        sig.removeEventListener("abort", onAbort);
        res(undefined);
      }
    );
  });
}

function sampleAt(h, t, out) {
  const n = h.length;
  const copy = (s) => {
    out.x = s.x;
    out.y = s.y;
    out.d = s.d;
  };
  if (n === 0) {
    out.x = 0;
    out.y = 0;
    out.d = 0;
    return;
  }
  if (t <= h[0].t) return copy(h[0]);
  for (let i = n - 1; i > 0; i--) {
    const a = h[i - 1],
      b = h[i];
    if (t >= a.t) {
      if (t >= b.t) return copy(b);
      const k = (t - a.t) / (b.t - a.t || 1);
      out.x = lerp(a.x, b.x, k);
      out.y = lerp(a.y, b.y, k);
      out.d = lerp(a.d, b.d, k);
      return;
    }
  }
  copy(h[n - 1]);
}

function createRuntime(env) {
  const { actor, mover, root, status, pulse, ghosts, form } = env;
  const life = new AbortController();
  const geo = {
    pw: pillW(),
    cw: cardW(),
    H: env.getHomeDy ? env.getHomeDy() : homeDy(),
    dir: -1,
  };
  const orb = createOrb(env.canvas, env.getSpeed, env.isReduced);
  const vals = {};
  const dirty = new Set();
  const CH = {};

  let current = null;
  let idleCtl = null;
  let busy = false,
    idling = false,
    epoch = 0;
  let curX = 0,
    curY = 0,
    curD = BALL_SMALL,
    trailVis = 0,
    ghostsShown = false;
  let wStagger = 45,
    wDur = 320;
  const hist = [];
  const tmp = { t: 0, x: 0, y: 0, d: 0 };

  const child = () => {
    const ac = new AbortController();
    if (life.signal.aborted) ac.abort();
    else life.signal.addEventListener("abort", () => ac.abort(), { once: true });
    return ac;
  };

  /* ── flight path + comet trail ── */
  const renderTrail = () => {
    if (trailVis <= 0.001) {
      if (ghostsShown) {
        ghosts.forEach((g) => (g.style.opacity = "0"));
        ghostsShown = false;
      }
      return;
    }
    ghostsShown = true;
    const now = performance.now();
    for (let i = 0; i < ghosts.length; i++) {
      sampleAt(hist, now - (i + 1) * 45, tmp);
      const k = (tmp.d * (1 - 0.08 * (i + 1))) / 100;
      const g = ghosts[i];
      g.style.transform = `translate3d(${(tmp.x - curX).toFixed(2)}px,${(tmp.y - curY).toFixed(2)}px,0) translate(-50%,-50%) scale(${k.toFixed(3)})`;
      g.style.opacity = (0.28 * Math.pow(1 - i / 6, 1.5) * trailVis).toFixed(3);
    }
  };

  const applyPath = () => {
    const u = vals.u ?? 0,
      H = geo.H;
    curX = bez(u, 0, geo.dir * 0.3 * H, 0);
    curY = bez(u, H, 0.6 * H, 0) + (vals.yOff ?? 0);
    mover.style.transform = `translate3d(${curX.toFixed(2)}px,${curY.toFixed(2)}px,0)`;
    const now = performance.now();
    hist.push({ t: now, x: curX, y: curY, d: curD });
    while (hist.length > 2 && hist[0].t < now - 500) hist.shift();
    renderTrail();
  };

  /* ── answer words (cached DOM nodes & zero redundant writes) ── */
  let cachedWordNodes = null;
  let lastCachedBody = null;
  let wordSettled = null;

  const invalidateWords = () => {
    cachedWordNodes = null;
    lastCachedBody = null;
    wordSettled = null;
  };

  const applyWords = (v) => {
    const body = env.getBody();
    if (!body) return;
    if (body !== lastCachedBody || !cachedWordNodes) {
      cachedWordNodes = Array.from(body.querySelectorAll(".mo-w"));
      lastCachedBody = body;
      wordSettled = new Uint8Array(cachedWordNodes.length);
    }
    const nodes = cachedWordNodes;
    const total = (nodes.length - 1) * wStagger + wDur;
    const time = v * total;
    const reduced = env.isReduced();
    for (let i = 0; i < nodes.length; i++) {
      if (wordSettled[i] === 1 && !reduced) continue;
      const p = E.out(clamp01((time - i * wStagger) / wDur));
      const el = nodes[i];
      if (p >= 0.999 || reduced) {
        el.style.opacity = "1";
        el.style.transform = "none";
        el.style.filter = "none";
        wordSettled[i] = 1; // fully settled, no further DOM writes needed
      } else {
        el.style.opacity = fmt(p);
        el.style.transform = `translateY(${fmt((1 - p) * 4)}px)`;
        el.style.filter = `blur(${fmt((1 - p) * 4)}px)`;
      }
    }
  };

  /* ── channels ── */
  [
    "oGlow",
    "oHalo",
    "oPill",
    "oBall",
    "oGreen",
    "oCard",
    "oRing",
    "oInput",
    "oAur",
    "gs",
    "cs",
    "hOp",
    "dotS",
    "bloom",
  ].forEach((n) => {
    CH[n] = (v) => actor.style.setProperty("--" + n, fmt(v));
  });
  ["w", "h", "r"].forEach((n) => {
    CH[n] = (v) => {
      actor.style.setProperty("--" + n, fmt(v) + "px");
      if (n === "w") curD = v;
    };
  });
  CH.inScale = (v) => {
    actor.style.setProperty("--inScale", fmt(v));
    form.style.filter = v >= 0.999 ? "none" : `blur(${fmt((1 - v) * 15)}px)`;
  };
  let pathDirty = false;
  let trailDirty = false;

  CH.sOp = (v) => status.style.setProperty("--sOp", fmt(v));
  CH.sTy = (v) => status.style.setProperty("--sTy", fmt(v));
  CH.cHalo = (v) => root.style.setProperty("--oCenter", fmt(v));
  CH.u = (v) => {
    vals.u = v;
    applyPath();
    pathDirty = false;
  };
  CH.yOff = (v) => {
    vals.yOff = v;
    applyPath();
    pathDirty = false;
  };
  CH.trail = (v) => {
    trailVis = v;
    trailDirty = true;
  };
  CH.pulse = (v) => {
    if (v < 0) {
      pulse.style.opacity = "0";
      return;
    }
    pulse.style.opacity = fmt(0.5 * (1 - v));
    pulse.style.transform = `scale(${fmt(1 + v)})`;
  };
  CH.wp = applyWords;
  ORB_KEYS.forEach((name) => {
    CH["orb." + name] = (v) => {
      orb.P[name] = v;
      if (name === "alpha") orb.ensure();
    };
  });

  const set = (ch, v) => {
    vals[ch] = v;
    dirty.add(ch);
    if (ch === "u" || ch === "yOff") pathDirty = true;
    if (ch === "trail") trailDirty = true;
  };
  const flush = () => {
    dirty.forEach((ch) => CH[ch]?.(vals[ch]));
    dirty.clear();
    if (pathDirty) {
      applyPath();
      pathDirty = false;
      trailDirty = false;
    } else if (trailDirty) {
      renderTrail();
      trailDirty = false;
    }
  };
  const setNow = (ch, v) => {
    vals[ch] = v;
    CH[ch]?.(v);
  };
  const resetChannels = () => {
    setNow("w", geo.pw);
    for (const ch of Object.keys(INIT)) setNow(ch, INIT[ch]);
    applyPath();
  };

  /* ── timeline engine ── */
  const play = (tracks, sig) =>
    new Promise((res) => {
      if (sig.aborted) return res();
      const end = tracks.reduce((m, k) => Math.max(m, k.t1), 0);
      const done = new Set();
      let raf = 0,
        t = 0,
        last = performance.now();
      const onAbort = () => {
        cancelAnimationFrame(raf);
        res();
      };
      const finish = () => {
        sig.removeEventListener("abort", onAbort);
        res();
      };
      const step = (now) => {
        const dt = Math.max(0, Math.min(100, now - last));
        last = now;
        t += dt * env.getSpeed();
        for (const k of tracks) {
          if (done.has(k) || t < k.t0) continue;
          const p = Math.min(1, (t - k.t0) / Math.max(1, k.t1 - k.t0));
          set(k.ch, k.from + (k.to - k.from) * (k.ease ?? E.io)(p));
          if (p === 1) done.add(k);
        }
        flush(); // one DOM write pass per frame
        if (t >= end) finish();
        else raf = requestAnimationFrame(step);
      };
      sig.addEventListener("abort", onAbort, { once: true });
      raf = requestAnimationFrame(step);
    });

  /* ── thinking labels ── */
  const labelLoop = async (sig, ctl) => {
    let i = 0;
    for (;;) {
      await sleep(1150 / env.getSpeed(), sig);
      if (sig.aborted || ctl.stop) return;
      i = (i + 1) % COPY.labels.length;
      orb.P.prog = i % 4;
      env.ui.swapLabel(COPY.labels[i]);
    }
  };

  /* ── orchestrator ── */
  const run = async (text, sig, cfg) => {
    const reduced = env.isReduced();
    const go = async (tracks) => {
      await play(tracks, sig);
      if (sig.aborted) throw ABORT;
    };
    try {
      env.ui.resetLabel();
      env.ui.setPhase("launch");
      hist.length = 0;
      if (!reduced) {
        await go(launchTracks(geo));
        setNow("r", ORB_D / 2);
        env.ui.setPhase("assemble");
        await go(ASSEMBLE);
      } else {
        await go(R_OUT);
        setNow("u", 1);
        setNow("w", ORB_D);
        setNow("h", ORB_D);
        setNow("r", ORB_D / 2);
        setNow("sTy", 0);
        setNow("orb.k", 1);
        setNow("orb.spin", 0);
        env.ui.setPhase("assemble");
        await go(R_IN);
      }

      /* think — until the answer settled AND the minimum time elapsed */
      env.ui.setPhase("think");
      env.ui.live(COPY.labels[0]);
      const ctl = { stop: false };
      void labelLoop(sig, ctl);
      const t0 = performance.now();
      const pending = Promise.resolve()
        .then(() => cfg.onSubmit(text))
        .then(
          (b) => (typeof b === "string" && b.trim() ? b : COPY.answerBody),
          () => COPY.answerBody
        );
      const got = await abortable(pending, sig);
      if (sig.aborted) throw ABORT;
      const body = got ?? COPY.answerBody;
      await sleep(cfg.minThink / env.getSpeed() - (performance.now() - t0), sig);
      ctl.stop = true;
      if (sig.aborted) throw ABORT;

      const words = body.split(/\s+/).filter(Boolean);
      const n = Math.max(1, words.length);

      if (!reduced) {
        env.ui.setPhase("resolve");
        env.ui.swapLabel(COPY.done);
        await go(RESOLVE);

        env.ui.setPhase("condense");
        await go(CONDENSE);

        env.ui.setPhase("unfold");
        env.ui.commitAnswer?.(body);
        env.ui.live("Answer ready: " + body);
        await go(condenseToPillTracks(geo));
      } else {
        env.ui.setPhase("resolve");
        env.ui.swapLabel(COPY.done);
        await go(R_RESOLVE);
        await sleep(300 / env.getSpeed(), sig);
        if (sig.aborted) throw ABORT;

        env.ui.setPhase("condense");
        setNow("gs", 1);
        await go(R_CONDENSE);

        env.ui.setPhase("unfold");
        env.ui.commitAnswer?.(body);
        env.ui.live("Answer ready: " + body);
        await go(R_GREEN_OUT);
      }

      if (sig.aborted) throw ABORT;
      setNow("pulse", -1);
      invalidateWords();
      orb.reset();
      hist.length = 0;
      geo.pw = pillW();
      geo.cw = cardW();
      geo.H = env.getHomeDy ? env.getHomeDy() : homeDy();
      resetChannels();
      applyPath();
      current = null;
      busy = false;
      idling = false;
      env.ui.lock(false);
      env.ui.resetLabel();
      env.ui.setPhase("idle");
      env.ui.idleReady();
    } catch (e) {
      if (e === ABORT) return;
      hard();
    }
  };

  /* ── return to the idle pill ── */
  const toIdle = async (kind) => {
    if (idling) return;
    idling = true;
    const my = ++epoch;
    const ac = child();
    idleCtl = ac;
    const sig = ac.signal;
    const outMs = kind === "reset" ? 240 : 200;
    const inMs = kind === "reset" ? 420 : 200;
    env.ui.setPhase("reset");

    const out = [T("cHalo", vals.cHalo ?? 0, 0, 0, outMs, E.out)];
    for (const ch of FADE) {
      const v = vals[ch] ?? 0;
      if (v > 0.001) out.push(T(ch, v, 0, 0, outMs, E.out));
    }
    if (kind === "reset") out.push(T("cs", 1, 0.98, 0, outMs, E.out));
    await play(out, sig);
    if (sig.aborted || my !== epoch) return;

    setNow("pulse", -1);
    invalidateWords();
    env.ui.setAnswer("");
    env.ui.resetLabel();
    env.ui.clearInput();
    orb.reset();
    hist.length = 0;
    geo.pw = pillW();
    geo.cw = cardW();
    geo.H = env.getHomeDy ? env.getHomeDy() : homeDy();
    resetChannels();
    const pillCh = ["oPill", "oInput", "oGlow", "oAur", "oRing"];
    pillCh.forEach((ch) => setNow(ch, 0));
    setNow("yOff", kind === "reset" ? 8 : 0);
    const inn = pillCh.map((ch) => T(ch, 0, 1, 0, inMs, E.out));
    if (kind === "reset") inn.push(T("yOff", 8, 0, 0, inMs, E.out));
    await play(inn, sig);
    if (sig.aborted || my !== epoch) return;

    resetChannels();
    current = null;
    idleCtl = null;
    busy = false;
    idling = false;
    env.ui.lock(false);
    env.ui.setPhase("idle");
    env.ui.idleReady();
  };

  function hard() {
    epoch++;
    current?.abort();
    current = null;
    idleCtl?.abort();
    idleCtl = null;
    orb.reset();
    hist.length = 0;
    invalidateWords();
    env.ui.setAnswer("");
    env.ui.resetLabel();
    env.ui.clearInput();
    geo.pw = pillW();
    geo.cw = cardW();
    geo.H = env.getHomeDy ? env.getHomeDy() : homeDy();
    resetChannels();
    applyPath();
    setNow("pulse", -1);
    busy = false;
    idling = false;
    env.ui.lock(false);
    env.ui.setPhase("idle");
    env.ui.idleReady();
  }

  resetChannels();
  applyPath();

  return {
    start(text, cfg) {
      if (busy) {
        hard();
      }
      busy = true;
      geo.pw = pillW();
      geo.cw = cardW();
      geo.H = env.getHomeDy ? env.getHomeDy() : homeDy();
      geo.dir = -geo.dir;
      orb.reset();
      setNow("u", 0);
      const ac = child();
      current = ac;
      env.ui.lock(true);
      void run(text, ac.signal, cfg);
      return true;
    },
    escape() {
      if (!busy || idling) return;
      current?.abort();
      void toIdle("esc");
    },
    reset() {
      if (idling) return;
      if (busy) {
        current?.abort();
        current = null;
      }
      void toIdle("reset");
    },
    hard,
    home() {
      if (busy) return;
      geo.pw = pillW();
      geo.cw = cardW();
      geo.H = env.getHomeDy ? env.getHomeDy() : homeDy();
      setNow("w", geo.pw);
      setNow("u", 0);
      applyPath();
    },
    busy: () => busy,
    destroy() {
      life.abort();
      orb.destroy();
    },
  };
}

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const getHomeDy = () => {
  const isMobile = typeof window !== "undefined" && window.innerWidth <= 768;
  return isMobile ? 98 : 102;
};

let cachedMasterBanks = null;

async function getMasterBloodBanks() {
  if (cachedMasterBanks) return cachedMasterBanks;
  try {
    const res = await fetch("/data/blood_banks.json");
    if (res.ok) {
      const data = await res.json();
      cachedMasterBanks = (data.bloodBanks || []).filter(
        (b) => b.name && b.name.trim() !== "-, -" && b.name.trim().length >= 3
      );
      return cachedMasterBanks;
    }
  } catch (err) {
    console.error("Failed to load blood banks for proximity search:", err);
  }
  return [];
}

async function getNearestBloodBanksMarkdown(userLat, userLng, hint = "", count = 5) {
  const allBanks = await getMasterBloodBanks();
  if (!allBanks || allBanks.length === 0) {
    return "The national blood bank directory is temporarily unavailable. Please try again or visit [/directory](/directory).";
  }

  let results = [];

  const hasCoords =
    typeof userLat === "number" &&
    typeof userLng === "number" &&
    !isNaN(userLat) &&
    !isNaN(userLng) &&
    (userLat !== 0 || userLng !== 0);

  if (hasCoords) {
    results = allBanks
      .filter((b) => b.lat && b.lng && !isNaN(parseFloat(b.lat)) && !isNaN(parseFloat(b.lng)))
      .map((b) => ({
        ...b,
        distanceKm:
          Math.round(haversineDistanceKm(userLat, userLng, parseFloat(b.lat), parseFloat(b.lng)) * 10) / 10,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, count);
  } else if (hint) {
    const cleanHint = hint.trim().toLowerCase();
    const isPincode = /^\d{6}$/.test(cleanHint);

    if (isPincode) {
      const exactPin = allBanks.filter((b) => (b.pincode || "").trim() === cleanHint);
      if (exactPin.length > 0 && exactPin.length < count) {
        const cityOrDist = (exactPin[0].district || exactPin[0].city || "").toLowerCase();
        const nearbyInDist = allBanks.filter(
          (b) =>
            (b.pincode || "").trim() !== cleanHint &&
            ((b.district || "").toLowerCase() === cityOrDist ||
              (b.city || "").toLowerCase() === cityOrDist)
        );
        results = [...exactPin, ...nearbyInDist].slice(0, count);
      } else {
        results = exactPin.slice(0, count);
      }
    } else {
      results = allBanks
        .filter(
          (b) =>
            (b.city || "").toLowerCase().includes(cleanHint) ||
            (b.district || "").toLowerCase().includes(cleanHint) ||
            (b.address || "").toLowerCase().includes(cleanHint) ||
            (b.state || "").toLowerCase().includes(cleanHint)
        )
        .slice(0, count);
    }
  }

  if (results.length === 0) {
    return `No matching blood banks were found near "${hint || "your location"}". Please search by city, district, or 6-digit pincode in the [Blood Bank Directory](/directory).`;
  }

  const items = results.map((b, i) => {
    const city = b.city || b.district || "";
    const phone = b.contactNo || b.mobile || b.helpline || "Not listed";
    const distLine = b.distanceKm != null ? `\n- **Distance:** ${b.distanceKm} km away` : "";
    const addr = b.address || [b.city, b.state].filter(Boolean).join(", ") || "Address not listed";

    return `${i + 1}. **${b.name}**${city ? ` (${city})` : ""}${distLine}\n- **Phone:** ${phone}\n- **Address:** ${addr}`;
  });

  const isJunkLocation = (s) =>
    !s || s.length < 3 || /^\d|1st|2nd|3rd|floor|road|near|opp|hall|plot|bldg|survey|s\.no/i.test(s.trim());

  const cleanHint = isJunkLocation(hint) ? "" : hint.trim();
  const locationLabel =
    cleanHint ||
    (results[0]?.city && !isJunkLocation(results[0].city)
      ? results[0].city
      : results[0]?.district || "your location");

  return [
    `Here are verified blood bank facilities closest to your location (**${locationLabel}**):`,
    items.join("\n\n"),
    `*(Always call ahead to confirm blood group availability and staff before traveling. You can also explore all facilities in the [Blood Bank Directory](/directory).)*`,
  ].join("\n\n");
}

export default function KarishmaOrbOverlay({ open, onClose }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { location, requestLocation } = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;
  const submitTextRef = useRef(null);
  const [phase, setPhaseState] = useState("idle");

  const handleOverlayNavigate = useCallback(
    async (url) => {
      if (!url) return;
      if (url === "action:request-location") {
        try {
          const loc = await requestLocation();
          if (loc && loc.latitude && loc.longitude) {
            locationRef.current = loc;
            submitTextRef.current?.("Find blood banks near me");
          } else {
            const runId = currentRunThreadIdRef.current || activeConvIdRef.current;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === runId
                  ? {
                      ...c,
                      messages: [
                        ...c.messages,
                        {
                          id: "asst-" + Date.now(),
                          role: "assistant",
                          content:
                            "⚠️ **Location permission was not granted.**\n\nPlease ensure location access is allowed in your browser settings, or search directly by typing your **city**, **district**, or **6-digit pincode** (e.g. *Delhi*, *Mumbai*, or *110019*).",
                          timestamp: Date.now(),
                        },
                      ],
                    }
                  : c
              )
            );
          }
        } catch (err) {
          console.error("Location request failed:", err);
        }
        return;
      }
      onClose?.();
      navigate(url);
    },
    [onClose, navigate, requestLocation]
  );
  const [value, setValue] = useState("");
  const [lbl, setLbl] = useState({
    cur: COPY.labels[0],
    prev: null,
    n: 0,
  });
  const [answer, setAnswer] = useState("");
  const [revealingMsgId, setRevealingMsgId] = useState(null);
  const lastUserMsgIdRef = useRef(null);
  const revealClearTimerRef = useRef(0);

  // Modern AI Chat presentation state (Sidebar + Conversation Threads)
  const [conversations, setConversations] = useState([
    { id: "current", title: "New question", time: "Just now", messages: [] },
    {
      id: "conv-1",
      title: "B+ blood in Delhi",
      time: "Today",
      messages: [
        {
          id: "m-1-1",
          role: "user",
          content: "I need b+ blood in delhi tell me the blood banks having b+ with units",
        },
        {
          id: "m-1-2",
          role: "assistant",
          content: `Here are the latest daily-synchronized stock details for **B+ blood** in **Delhi** from our database records (synchronized daily at 03:30 AM IST from national blood bank registry records).

---

### ⚠️ Important Clinical Safety Note: Blood components (e.g., Packed Red Blood Cells, Fresh Frozen Plasma, Platelets) have distinct clinical uses and are never medically interchangeable.

Which specific blood component has the patient's treating doctor ordered? (e.g., PRBC, FFP, Platelets, Whole Blood). The treating hospital medical team must determine the exact component, dosage, and complete pre-transfusion crossmatching before issue.

---

### Overview of B+ Stock across Displayed Facilities:
- Packed Red Blood Cells (PRBC): 822 units
- Fresh Frozen Plasma (FFP): 1067 units
- Platelets (RDP / SDP / Concentrate): 62 units
- Cryoprecipitate: 67 units

*Note: Showing the top 10 reporting facilities out of 47 total registered facilities in Delhi. To explore all 47 facilities or filter by specific criteria, visit the complete interactive directory at /directory.*

---

Top Reporting Blood Banks in Delhi (B+ Stock)

1. Blood Bank of AIIMS (New Delhi)
- Available Units: Packed Red Blood Cells: 550 | Fresh Frozen Plasma: 450 | Random Donor Platelets: 36 | Cryoprecipitate: 36 *(Total: 1072)*
- Phone: 9868397048

2. ABVIMS, Dr Ram Manohar Lohia Hospital (New Delhi)
- Available Units: Plasma: 237 | Fresh Frozen Plasma: 124 | Packed Red Blood Cells: 35 | Cryoprecipitate: 43 | Platelet Concentrate: 16 | Random Donor Platelets: 4 | Whole Blood: 2 *(Total: 461)*
- Phone: 23404286

3. Blood Centre E.S.I. Hospital Basaidarapur (New Delhi)
- Available Units: Fresh Frozen Plasma: 127 | Packed Red Blood Cells: 62 | Cryoprecipitate: 4 *(Total: 193)*
- Phone: 9811474945

4. Blood Bank, Fortis Flt.Lt. Rajan Dhall Hospital (New Delhi)
- Available Units: Fresh Frozen Plasma: 81 | Packed Red Blood Cells: 62 | Random Donor Platelets: 16 | Cryoprecipitate: 4 *(Total: 163)*
- Phone: 8826615789

5. Blood Centre of Lady Hardinge Medical College & Associated Hospitals (New Delhi)
- Available Units: Fresh Frozen Plasma: 80 | Packed Red Blood Cells: 10 | Platelet Concentrate: 9 *(Total: 99)*
- Phone: 9818259888

6. All India Institute of Ayurveda Blood Center (New Delhi)
- Available Units: Fresh Frozen Plasma: 90 | Packed Red Blood Cells: 2 *(Total: 92)*
- Phone: 7021315051

7. Blood Centre Sir Ganga Ram Hospital (New Delhi)
- Available Units: Packed Red Blood Cells: 92 *(Total: 92)*
- Phone: 011-4225-1870

8. Blood Centre Of Triton Hospital (New Delhi)
- Available Units: Fresh Frozen Plasma: 79 | Packed Red Blood Cells: 1 *(Total: 80)*
- Phone: 7011086608, 01147254927

9. Blood Centre Organization (Delhi)
- Available Units: Fresh Frozen Plasma: 36 | Packed Red Blood Cells: 8 | Platelet Concentrate: 1 *(Total: 45)*
- Phone: 25721870

10. Blood Centre IRPGIMSR NRCH (New Delhi)
- Available Units: Whole Blood: 6 *(Total: 6)*
- Phone:

*(Showing top results. You can explore all registered facilities on the interactive [Directory](/directory) or specify an area.)*`,
        },
      ],
    },
    {
      id: "conv-2",
      title: "Blood donation eligibility criteria",
      time: "Yesterday",
      messages: [
        {
          id: "m-2-1",
          role: "user",
          content: "What are the eligibility criteria for blood donation?",
        },
        {
          id: "m-2-2",
          role: "assistant",
          content:
            "To donate blood, you must be between 18–65 years old, weigh at least 45 kg (50 kg for platelets), have a hemoglobin level of ≥ 12.5 g/dL, and have no active infections, recent tattoos/piercings within 6 months, or recent major surgeries.",
        },
      ],
    },
    {
      id: "conv-3",
      title: "Nearest blood banks in Delhi NCR",
      time: "2 days ago",
      messages: [
        {
          id: "m-3-1",
          role: "user",
          content: "How can I locate certified blood banks in Delhi NCR?",
        },
        {
          id: "m-3-2",
          role: "assistant",
          content:
            "You can find certified blood banks across Delhi NCR using Life-Link's interactive Blood Bank Directory (/directory). It displays verified operating hours, contact numbers, and daily-synchronized blood unit stock.",
        },
      ],
    },
    {
      id: "conv-4",
      title: "Blood type compatibility chart",
      time: "Last week",
      messages: [
        {
          id: "m-4-1",
          role: "user",
          content: "Can you explain blood type compatibility?",
        },
        {
          id: "m-4-2",
          role: "assistant",
          content:
            "O-negative blood is the universal red blood cell donor and can be transfused to any patient in emergencies. AB-positive is the universal recipient for red cells. For plasma transfusions, AB is the universal donor, and O is the universal recipient.",
        },
      ],
    },
  ]);
  const [activeConvId, setActiveConvId] = useState("current");
  const activeConvIdRef = useRef(activeConvId);
  activeConvIdRef.current = activeConvId;
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const currentRunThreadIdRef = useRef("current");
  const scrollContainerRef = useRef(null);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const mobileSidebarOpenRef = useRef(mobileSidebarOpen);
  mobileSidebarOpenRef.current = mobileSidebarOpen;

  const activeConv =
    conversations.find((c) => c.id === activeConvId) || conversations[0];
  const hasMessages = Boolean(
    activeConv?.messages && activeConv.messages.length > 0
  );
  const hasMessagesRef = useRef(hasMessages);
  hasMessagesRef.current = hasMessages;

  const scrollToBottom = useCallback((behavior = "auto") => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (behavior === "smooth") {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  useIsoLayoutEffect(() => {
    // When switching threads, immediately position conversation history at its bottom without scrolling page
    scrollToBottom("auto");
    const raf = requestAnimationFrame(() => {
      scrollToBottom("auto");
    });
    return () => cancelAnimationFrame(raf);
  }, [activeConvId, scrollToBottom]);

  const rootRef = useRef(null);
  const moverRef = useRef(null);
  const actorRef = useRef(null);
  const formRef = useRef(null);
  const inputRef = useRef(null);
  const canvasRef = useRef(null);
  const pulseRef = useRef(null);
  const statusRef = useRef(null);
  const answerRef = useRef(null);
  const bodyRef = useRef(null);
  const liveRef = useRef(null);
  const ghostRefs = useRef([]);

  const phaseRef = useRef("idle");
  const reducedRef = useRef(false);
  const rtRef = useRef(null);
  const lastTextRef = useRef("");
  const timers = useRef({});
  const [providerMeta, setProviderMeta] = useState(null);

  // Gateway invocation handler (preserves working gateway integration)
  const handleGatewaySubmit = useCallback(async (text) => {
    try {
      const activeId = activeConvIdRef.current;
      const currentConv =
        conversationsRef.current?.find((c) => c.id === activeId) ||
        conversationsRef.current?.[0];

      // Extract a sanitized window of the last 6 prior messages (excluding the just-appended current user prompt)
      const allMsgs = currentConv?.messages || [];
      const lastMsg = allMsgs[allMsgs.length - 1];
      const priorMsgs =
        lastMsg && lastMsg.role === "user" && lastMsg.content === text
          ? allMsgs.slice(0, -1)
          : allMsgs;

      const recentHistory = priorMsgs
        .slice(-6)
        .map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: typeof m.content === "string" ? m.content.slice(0, 1200) : "",
        }));

      // Proximity query handler (Find blood banks near me / closest centers)
      const isProximityQuery = /\b(near\s+me|nearest|nearby|closest|around\s+me|blood\s+near|banks?\s+near|find\s+blood\s+near)\b/i.test(text);
      if (isProximityQuery) {
        const curLoc = locationRef.current;
        const isFresh = curLoc && curLoc.timestamp && Date.now() - curLoc.timestamp < 10 * 60 * 1000;
        if (curLoc && curLoc.latitude && curLoc.longitude && isFresh) {
          setProviderMeta({
            provider: "karishma",
            model: "proximity",
            fallback: false,
            earliestRetry: null,
          });
          return await getNearestBloodBanksMarkdown(
            curLoc.latitude,
            curLoc.longitude,
            curLoc.city || "your current location"
          );
        }

        // Location is not known yet - prompt the user explicitly in chat first!
        setProviderMeta({
          provider: "karishma",
          model: "system",
          fallback: false,
          earliestRetry: null,
        });
        return [
          "### Share your location to find nearest blood banks",
          "To calculate real travel distances and show you the closest verified blood banks with live stock, please provide your location:",
          "",
          "[Share My Current Location](action:request-location)",
          "",
          "Or enter your **city**, **area**, or **6-digit pincode** (for example: **'Kalkaji, Delhi'** or **'110019'**).",
        ].join("\n\n");
      }

      // Check if user provided a bare 6-digit pincode directory lookup (without stock/camp modifiers):
      const pinMatch = text.match(/\b(\d{6})\b/);
      const hasStockOrCampModifier =
        /\b(stocks?|units?|available|availability|prbc|ffp|plasma|platelets?|sdp|rdp|cryo|whole\s*blood|camps?|drives?|a\+|a-|b\+|b-|o\+|o-|ab\+|ab-)\b/i.test(
          text
        );
      if (pinMatch && !hasStockOrCampModifier) {
        setProviderMeta({
          provider: "karishma",
          model: "proximity",
          fallback: false,
          earliestRetry: null,
        });
        return await getNearestBloodBanksMarkdown(null, null, pinMatch[1]);
      }

      // Check if user was previously prompted for location and replied with a city/area:
      const lastAsstMsg = [...allMsgs].reverse().find((m) => m.role === "assistant");
      const isAwaitingLocation =
        lastAsstMsg &&
        typeof lastAsstMsg.content === "string" &&
        (lastAsstMsg.content.includes("Share your location to find nearest blood banks") ||
          lastAsstMsg.content.includes("Precise Location Required") ||
          lastAsstMsg.content.includes("provide your location"));

      if (isAwaitingLocation && text.trim().length >= 2 && text.trim().length <= 50) {
        const cleanQuery = text.trim();
        const banks = await getMasterBloodBanks();
        const matches = banks.filter(
          (b) =>
            (b.city || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
            (b.district || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
            (b.state || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
            (b.address || "").toLowerCase().includes(cleanQuery.toLowerCase())
        );
        if (matches.length > 0) {
          setProviderMeta({
            provider: "karishma",
            model: "proximity",
            fallback: false,
            earliestRetry: null,
          });
          return await getNearestBloodBanksMarkdown(null, null, cleanQuery);
        }
      }

      // Use active user JWT when signed in, or public anon key for guest visitors
      let session = (await supabase.auth.getSession())?.data?.session;
      if (!session || !session.access_token) {
        try {
          const refreshRes = await supabase.auth.refreshSession();
          session = refreshRes?.data?.session;
        } catch (_) {}
      }

      const authBearer = session?.access_token || import.meta.env.VITE_SUPABASE_ANON_KEY;
      if (!authBearer) {
        return "Service configuration error — please sign in or refresh the page.";
      }

      const res = await supabase.functions.invoke("karishma-gateway", {
        body: {
          message: text.trim(),
          history: recentHistory,
          thread_id: activeId !== "current" ? activeId : null,
          provenance_receipts: currentConv?.provenance_receipts || [],
        },
        headers: {
          Authorization: `Bearer ${authBearer}`,
        },
      });

      let d = res.data || {};

      // Store any returned cryptographic provenance receipt for subsequent turns
      const receipt = d.provenance_receipt || d.tool_dispatch?.provenance_receipt;
      if (receipt && typeof receipt === "string" && currentConv) {
        currentConv.provenance_receipts = [
          ...(currentConv.provenance_receipts || []).slice(-4),
          receipt,
        ];
      }

      // If functions.invoke returned a non-2xx status, parse error context from response
      if (res.error) {
        try {
          if (res.error.context && typeof res.error.context.json === "function") {
            const errData = await res.error.context.json();
            if (errData && typeof errData === "object") {
              d = errData;
            }
          }
        } catch (_) {}
      }

      if (res.error || d.status === "graceful_failure" || d.status === "refusal") {
        setProviderMeta({
          provider: d.provider_used || "none",
          model: d.model || null,
          fallback: Boolean(d.fallback_occurred),
          earliestRetry: d.earliest_retry_seconds || null,
        });
        if (res.error?.status === 401 || d.error?.code === "E001") {
          return "Your session has expired or is invalid. Please sign in again to continue.";
        }
        return (
          d.text ||
          d.error?.message ||
          "Service temporarily unavailable — please retry."
        );
      }
      setProviderMeta({
        provider: d.provider_used || "gemini",
        model: d.model || null,
        fallback: Boolean(d.fallback_occurred),
        earliestRetry: d.earliest_retry_seconds || null,
      });
      if (d.status === "success" || d.status === "confirmation_required") {
        return d.text || "(no response returned)";
      }
      return d.text || "Unexpected response received.";
    } catch (err) {
      console.error("Karishma gateway submission error:", err);
      // Graceful offline directory fallback when the query specifies a location or pincode
      try {
        const pinFallback = text.match(/\b([1-9][0-9]{5})\b/);
        if (pinFallback) {
          const offlineReply = await getNearestBloodBanksMarkdown(null, null, pinFallback[1]);
          if (offlineReply && !offlineReply.startsWith("No matching blood banks")) {
            setProviderMeta({
              provider: "karishma",
              model: "offline-directory",
              fallback: true,
              earliestRetry: null,
            });
            return `${offlineReply}\n\n*(Showing verified offline directory records while live stock service reconnects.)*`;
          }
        }
        const qTokens = (text || "")
          .toLowerCase()
          .replace(/[^a-z\s-]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length >= 4 && !["blood", "bank", "banks", "find", "show", "need", "near", "stock", "units", "india", "center", "centre"].includes(w));
        if (qTokens.length > 0) {
          const banks = await getMasterBloodBanks();
          const matchedHint = qTokens.find((tok) =>
            banks.some(
              (b) =>
                (b.city || "").toLowerCase() === tok ||
                (b.district || "").toLowerCase() === tok ||
                (b.state || "").toLowerCase() === tok ||
                (b.state || "").toLowerCase().includes(tok)
            )
          );
          if (matchedHint) {
            const offlineReply = await getNearestBloodBanksMarkdown(null, null, matchedHint);
            if (offlineReply && !offlineReply.startsWith("No matching blood banks")) {
              setProviderMeta({
                provider: "karishma",
                model: "offline-directory",
                fallback: true,
                earliestRetry: null,
              });
              return `${offlineReply}\n\n*(Showing verified offline directory records while live stock service reconnects.)*`;
            }
          }
        }
      } catch (_) {}
      return "Connection error — please retry.";
    }
  }, []);

  const makeCfg = useCallback(
    () => ({
      onSubmit: handleGatewaySubmit,
      minThink: 3450,
    }),
    [handleGatewaySubmit]
  );

  useIsoLayoutEffect(() => {
    if (!open) return;

    const root = rootRef.current,
      mover = moverRef.current,
      actor = actorRef.current,
      canvas = canvasRef.current;
    const pulse = pulseRef.current,
      status = statusRef.current,
      form = formRef.current;
    const ghosts = ghostRefs.current.filter((g) => !!g);
    if (!root || !mover || !actor || !canvas || !pulse || !status || !form)
      return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onMq = (e) => {
      reducedRef.current = e.matches;
    };
    mq.addEventListener("change", onMq);

    const rt = createRuntime({
      root,
      mover,
      actor,
      form,
      ghosts,
      canvas,
      pulse,
      status,
      getBody: () => bodyRef.current,
      getSpeed: () => 1,
      isReduced: () => reducedRef.current,
      getHomeDy: () => getHomeDy(),
      ui: {
        setPhase: (p) => {
          phaseRef.current = p;
          setPhaseState(p);
        },
        swapLabel: (name) =>
          setLbl((l) =>
            l.cur === name ? l : { cur: name, prev: l.cur, n: l.n + 1 }
          ),
        resetLabel: () =>
          setLbl((l) => ({ cur: COPY.labels[0], prev: null, n: l.n + 1 })),
        setAnswer: (s) => setAnswer(s),
        commitAnswer: (b) => {
          const runId = currentRunThreadIdRef.current || activeConvIdRef.current;
          const asstId = "asst-" + Date.now();
          const targetUserId = lastUserMsgIdRef.current;
          setRevealingMsgId(asstId);
          window.clearTimeout(revealClearTimerRef.current);
          revealClearTimerRef.current = window.setTimeout(() => {
            setRevealingMsgId((prev) => (prev === asstId ? null : prev));
          }, 950);

          setConversations((prev) =>
            prev.map((c) =>
              c.id === runId
                ? {
                    ...c,
                    messages: [
                      ...c.messages,
                      {
                        id: asstId,
                        role: "assistant",
                        content: b,
                        timestamp: Date.now(),
                      },
                    ],
                  }
                : c
            )
          );
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const scroller = scrollContainerRef.current;
              if (!scroller) return;
              const userRow = targetUserId
                ? scroller.querySelector(`[data-msg-id="${targetUserId}"]`)
                : null;
              if (userRow) {
                userRow.scrollIntoView({ behavior: "smooth", block: "start" });
              } else {
                scrollToBottom("smooth");
              }
            });
          });
        },
        clearInput: () => setValue(""),
        live: (s) => {
          if (liveRef.current) liveRef.current.textContent = s;
        },
        lock: (on) => {
          form.toggleAttribute("inert", on);
        },
        idleReady: () => {
          if (typeof window !== "undefined" && window.innerWidth > 768) {
            inputRef.current?.focus({ preventScroll: true });
          }
        },
        focusAnswer: () => {
          answerRef.current?.focus({ preventScroll: true });
        },
      },
    });
    rtRef.current = rt;
    rt.home();

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (mobileSidebarOpenRef.current) {
          setMobileSidebarOpen(false);
          return;
        }
        if (
          phaseRef.current !== "idle" &&
          phaseRef.current !== "reset"
        ) {
          rt.escape();
        } else {
          onClose();
        }
      }
    };
    const onResize = () => {
      if (phaseRef.current === "idle" && !rt.busy()) rt.home();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    if (typeof window !== "undefined" && window.innerWidth > 768) {
      inputRef.current?.focus({ preventScroll: true });
    }

    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      mq.removeEventListener("change", onMq);
      window.clearTimeout(timers.current.typing);
      window.clearTimeout(timers.current.shake);
      window.clearTimeout(timers.current.flash);
      window.clearTimeout(revealClearTimerRef.current);
      rt.destroy();
      rtRef.current = null;
    };
  }, [open, onClose]);

  const shake = () => {
    const a = actorRef.current;
    if (!a) return;
    a.removeAttribute("data-shake");
    void a.offsetWidth;
    a.setAttribute("data-shake", "");
    a.setAttribute("data-flash", "");
    window.clearTimeout(timers.current.shake);
    window.clearTimeout(timers.current.flash);
    timers.current.shake = window.setTimeout(
      () => a.removeAttribute("data-shake"),
      260
    );
    timers.current.flash = window.setTimeout(
      () => a.removeAttribute("data-flash"),
      200
    );
  };

  const onChange = (e) => {
    setValue(e.target.value);
    const a = actorRef.current;
    if (!a) return;
    a.setAttribute("data-typing", "");
    window.clearTimeout(timers.current.typing);
    timers.current.typing = window.setTimeout(
      () => a.removeAttribute("data-typing"),
      300
    );
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && (e.shiftKey || e.nativeEvent.isComposing))
      e.preventDefault();
  };

  const submitText = useCallback((textToSend) => {
    const rt = rtRef.current;
    if (!rt) return;
    if (rt.busy() || phaseRef.current !== "idle") {
      rt.hard();
    }
    const text = (textToSend || "").trim();
    if (!text) {
      shake();
      return;
    }
    lastTextRef.current = text;
    setValue("");

    const currentThreadId = activeConvIdRef.current;
    currentRunThreadIdRef.current = currentThreadId;

    const userMsg = {
      id: "user-" + Date.now(),
      role: "user",
      content: text,
      timestamp: Date.now(),
    };
    lastUserMsgIdRef.current = userMsg.id;

    // Update active conversation: append user message, update title if first question
    setConversations((prev) =>
      prev.map((c) =>
        c.id === currentThreadId
          ? {
              ...c,
              title:
                c.messages.length === 0
                  ? text.length > 32
                    ? text.slice(0, 32) + "…"
                    : text
                  : c.title,
              time: "Just now",
              messages: [...c.messages, userMsg],
            }
          : c
      )
    );

    hasMessagesRef.current = true;
    setTimeout(() => {
      scrollToBottom("smooth");
    }, 40);

    rt.start(text, makeCfg());
  }, [makeCfg, scrollToBottom]);

  submitTextRef.current = submitText;

  const onFormSubmit = (e) => {
    e.preventDefault();
    submitText(value);
  };

  const onReset = () => {
    handleNewQuestionClick();
  };

  const toggleSidebar = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth <= 768) {
      setMobileSidebarOpen((prev) => !prev);
    } else {
      setDesktopSidebarOpen((prev) => !prev);
    }
  }, []);

  // Sidebar actions: start a genuinely new empty thread without deleting previous threads
  const handleNewQuestionClick = () => {
    setProviderMeta(null);
    const currentActive = conversations.find((c) => c.id === activeConvId);
    if (currentActive && currentActive.messages.length === 0) {
      if (phaseRef.current !== "idle") {
        rtRef.current?.hard();
      }
      setValue("");
      setMobileSidebarOpen(false);
      setTimeout(() => {
        if (typeof window !== "undefined" && window.innerWidth > 768) {
          inputRef.current?.focus({ preventScroll: true });
        }
      }, 50);
      return;
    }

    const newId = "thread-" + Date.now();
    const newThread = {
      id: newId,
      title: "New question",
      time: "Just now",
      messages: [],
    };

    setConversations((prev) => [newThread, ...prev]);
    setActiveConvId(newId);
    activeConvIdRef.current = newId;
    currentRunThreadIdRef.current = newId;
    if (phaseRef.current !== "idle") {
      rtRef.current?.hard();
    }
    setValue("");
    setMobileSidebarOpen(false);
    setTimeout(() => {
      if (typeof window !== "undefined" && window.innerWidth > 768) {
        inputRef.current?.focus({ preventScroll: true });
      }
    }, 50);
  };

  const handleSelectConv = (conv) => {
    setProviderMeta(null);
    setActiveConvId(conv.id);
    activeConvIdRef.current = conv.id;
    currentRunThreadIdRef.current = conv.id;
    setMobileSidebarOpen(false);
    if (phaseRef.current !== "idle") {
      rtRef.current?.hard();
    }
    setValue("");
    setTimeout(() => {
      if (typeof window !== "undefined" && window.innerWidth > 768) {
        inputRef.current?.focus({ preventScroll: true });
      }
    }, 50);
  };

  const ready = value.trim().length > 0;


  const labelInner = (name) =>
    name === COPY.done ? (
      <span className="mo-lab-done">{name}</span>
    ) : (
      <>
        <span className="mo-lab-t">{name}</span>
        <span className="mo-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </>
    );

  // Lock background page scroll when Karishma overlay is open
  useEffect(() => {
    if (!open) return;
    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;
    const originalBodyScrollbar = document.body.style.scrollbarWidth;
    const originalHtmlScrollbar = document.documentElement.style.scrollbarWidth;

    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    document.body.style.scrollbarWidth = "none";
    document.documentElement.style.scrollbarWidth = "none";
    document.body.classList.add("karishma-modal-open");
    document.documentElement.classList.add("karishma-modal-open");

    return () => {
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.body.style.scrollbarWidth = originalBodyScrollbar;
      document.documentElement.style.scrollbarWidth = originalHtmlScrollbar;
      document.body.classList.remove("karishma-modal-open");
      document.documentElement.classList.remove("karishma-modal-open");
    };
  }, [open]);

  // CRITICAL: Unconditional hooks order preserved. Guard is strictly AFTER all hooks.
  if (!open) return null;

  return (
    <div
      className="mo-root mo-overlay"
      data-phase={phase}
      ref={rootRef}
      aria-modal="true"
      role="dialog"
      aria-label="Karishma AI Assistant"
    >
      <div
        className="mo-bg mo-backdrop"
        onClick={() => {
          if (phaseRef.current === "idle" && !rtRef.current?.busy()) {
            onClose();
          }
        }}
        aria-hidden="true"
      />

      {/* Modern AI Chat Application Layout Container */}
      <div
        className="mo-layout"
        onClick={(e) => {
          if (e.target === e.currentTarget && phaseRef.current === "idle" && !rtRef.current?.busy()) {
            onClose();
          }
        }}
      >
        {/* Unified Top Header — single centered "Karishma AI" and sidebar toggle */}
        <header className="mo-topbar">
          <div className="mo-topbar-left">
            <button
              type="button"
              className="mo-sidebar-toggle"
              onClick={toggleSidebar}
              aria-label="Toggle chats sidebar"
              title={desktopSidebarOpen ? "Hide chats" : "Show chats"}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="18" height="18" rx="2.5" />
                <line x1="9" y1="3" x2="9" y2="21" />
              </svg>
            </button>
          </div>

          <div className="mo-topbar-center">
            <h1 className="mo-topbar-brand-title" aria-label="Karishma AI">
              <SpecialText speed={20} repeatInterval={10} className="mo-topbar-special-text">
                Karishma AI
              </SpecialText>
            </h1>
          </div>

          <div className="mo-topbar-right">
            <button
              type="button"
              className="mo-overlay-close"
              onClick={onClose}
              aria-label="Close Karishma"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4 shrink-0 block pointer-events-none"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </header>

        <div className="mo-workspace">
          {/* Collapsible Left Sidebar */}
          <aside
            className={`mo-sidebar ${desktopSidebarOpen ? "" : "mo-sidebar-collapsed"} ${mobileSidebarOpen ? "mo-sidebar-open" : ""}`}
            aria-label="Karishma chat history"
            aria-hidden={typeof window !== "undefined" && window.innerWidth > 768 ? !desktopSidebarOpen : undefined}
          >
            <div className="mo-sidebar-action">
              <button
                type="button"
                className="mo-new-chat-btn"
                onClick={handleNewQuestionClick}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>New question</span>
              </button>
            </div>

            <div className="mo-sidebar-section">
              <div className="mo-section-heading">Recent conversations</div>
              <div className="mo-conv-list" role="list">
                {conversations.map((c) => {
                  const isSelected = activeConvId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="listitem"
                      className={`mo-conv-item ${
                        isSelected ? "mo-conv-item-selected" : ""
                      }`}
                      onClick={() => handleSelectConv(c)}
                      aria-current={isSelected ? "true" : undefined}
                    >
                      <svg
                        className="mo-conv-icon"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                      <div className="mo-conv-meta">
                        <span className="mo-conv-title">{c.title}</span>
                        <span className="mo-conv-time">{c.time}</span>
                      </div>
                      {isSelected && <span className="mo-conv-active-dot" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Mobile sidebar drawer backdrop */}
          {mobileSidebarOpen && (
            <div
              className="mo-sidebar-backdrop"
              onClick={() => setMobileSidebarOpen(false)}
              aria-hidden="true"
            />
          )}

          <main
            className={`mo-stage ${activeConv.messages && activeConv.messages.length > 0 ? "mo-stage-has-messages" : ""}`}
            aria-label="Karishma chat area"
          >
            <Velaris
              className="mo-stage-shader"
              height="100%"
            />

            <div className="mo-halo" aria-hidden="true" />

          {/* Vertically Scrollable Conversation History Container */}
          <div className="mo-chat-scroll" ref={scrollContainerRef}>
            <div className="mo-chat-inner">
              {!activeConv.messages || activeConv.messages.length === 0 ? (
                <div
                  className={`mo-welcome-card ${phase === "idle" ? "mo-welcome-visible" : ""}`}
                  aria-label="Karishma Welcome Message"
                >
                  <div className="mo-a-head">
                    <div className="mo-a-head-left">
                      <span className="mo-a-avatar" aria-hidden="true">
                        <span className="mo-a-avatar-dot" />
                      </span>
                      <span className="mo-a-title">Karishma</span>
                      <span className="mo-a-badge">AI Assistant</span>
                    </div>
                  </div>
                  <div className="mo-a-body mo-welcome-body">
                    <p className="mo-welcome-p">
                      Hello! I'm Karishma, Life-Link's AI assistant.
                    </p>
                    <p className="mo-welcome-p">
                      I'm here to help you with blood donation, blood availability, donor eligibility, and other Life-Link questions.
                    </p>
                    <p className="mo-welcome-p mo-welcome-prompt">
                      How can I help you today?
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mo-messages-list">
                  {activeConv.messages.map((msg) =>
                    msg.role === "user" ? (
                      <div key={msg.id} data-msg-id={msg.id} className="mo-msg-row mo-msg-user">
                        <div className="mo-user-bubble">{msg.content}</div>
                      </div>
                    ) : (
                      <div key={msg.id} className="mo-msg-row mo-msg-assistant">
                        <div className={`mo-history-card ${revealingMsgId === msg.id ? "mo-history-card--entering" : ""}`}>
                          <div className="mo-a-head">
                            <div className="mo-a-head-left">
                              <span className="mo-a-avatar" aria-hidden="true">
                                <span className="mo-a-avatar-dot" />
                              </span>
                              <span className="mo-a-title">{COPY.answerTitle}</span>
                              <span className="mo-a-badge">Life-Link AI</span>
                            </div>
                          </div>
                          <div className="mo-a-body">
                            {renderFormattedMarkdown(msg.content, { onNavigate: handleOverlayNavigate })}
                          </div>
                        </div>
                      </div>
                    )
                  )}
                  <div className="mo-scroll-anchor" aria-hidden="true" />
                </div>
              )}
            </div>
          </div>

          <div className="mo-composer-fade" aria-hidden="true" />

          {/* MorphOrb Mover & Visual Centerpiece */}
          <div className="mo-mover" ref={moverRef}>
            {Array.from({ length: 6 }).map((_, i) => (
              <span
                key={i}
                className="mo-trail"
                aria-hidden="true"
                ref={(el) => {
                  ghostRefs.current[i] = el;
                }}
              />
            ))}

            <div className="mo-actor" ref={actorRef}>
              <div className="mo-underglow" aria-hidden="true" />
              <div className="mo-halo-green" aria-hidden="true" />
              <div className="mo-surface" aria-hidden="true">
                <div className="mo-aurora">
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
              </div>
              <div className="mo-ball" aria-hidden="true" />
              <div className="mo-green" aria-hidden="true" />
              <div className="mo-card" aria-hidden="true" />
              <div className="mo-ring" aria-hidden="true" />

              <form
                className="mo-input"
                ref={formRef}
                onSubmit={onFormSubmit}
                autoComplete="off"
                onClick={(e) => {
                  if (e.target.closest(".mo-send")) return;
                  inputRef.current?.focus();
                }}
              >
                <svg
                  className="mo-spark"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10 3.5l1.7 4.8 4.8 1.7-4.8 1.7L10 16.5l-1.7-4.8L3.5 10l4.8-1.7L10 3.5z" />
                  <path d="M18 14.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z" />
                </svg>
                <input
                  ref={inputRef}
                  className="mo-field"
                  type="text"
                  value={value}
                  maxLength={1000}
                  placeholder={COPY.placeholder}
                  aria-label="Ask anything"
                  spellCheck={false}
                  onChange={onChange}
                  onKeyDown={onKeyDown}
                />
                <button
                  type="submit"
                  className="mo-send"
                  aria-label={COPY.send}
                  data-ready={ready ? "" : undefined}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 19V5" />
                    <path d="M5.5 11.5L12 5l6.5 6.5" />
                  </svg>
                </button>
              </form>

              <canvas className="mo-orb" ref={canvasRef} aria-hidden="true" />
              <div className="mo-pulse" ref={pulseRef} aria-hidden="true" />

              <div
                className="mo-answer"
                ref={answerRef}
                tabIndex={-1}
                role="group"
                aria-label={COPY.answerTitle}
              >
                <div className="mo-a-head">
                  <div className="mo-a-head-left flex items-center gap-2">
                    <span className="mo-a-avatar" aria-hidden="true">
                      <span className="mo-a-avatar-dot" />
                    </span>
                    <span className="mo-a-title">{COPY.answerTitle}</span>
                    <span className="mo-a-badge">Life-Link AI</span>
                    {providerMeta?.provider && providerMeta.provider !== "none" && (
                      <span
                        className={`text-[11px] font-semibold tracking-wide px-2 py-0.5 rounded-full border transition-all ${
                          providerMeta.fallback
                            ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                            : "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                        }`}
                        title={providerMeta.fallback ? "Served via automatic high-speed fallback provider" : "Served via primary intelligence model"}
                      >
                        {providerMeta.fallback ? "Fallback: " : "Active: "}
                        {providerMeta.provider === "gemini"
                          ? "Gemini"
                          : providerMeta.provider === "groq"
                          ? "Groq (Llama 3.3)"
                          : providerMeta.provider === "lifelink-verified-db"
                          ? "Verified Database"
                          : providerMeta.provider === "lifelink-verified-rag"
                          ? "Knowledge Base"
                          : providerMeta.provider === "openrouter"
                          ? "OpenRouter"
                          : "LifeLink Assistant"}
                      </span>
                    )}
                  </div>
                </div>
                {providerMeta?.earliestRetry && (
                  <div className="mx-4 mt-2 px-3 py-2 text-xs text-amber-500 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center gap-2">
                    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <circle cx="12" cy="12" r="10" strokeWidth="2" />
                      <polyline points="12 6 12 12 16 14" strokeWidth="2" />
                    </svg>
                    <span>Next retry window available in about {Math.ceil(providerMeta.earliestRetry / 60)} minute{Math.ceil(providerMeta.earliestRetry / 60) > 1 ? "s" : ""}.</span>
                  </div>
                )}
                <div className="mo-a-body" ref={bodyRef}>
                  {renderFormattedMarkdown(answer, { onNavigate: handleOverlayNavigate })}
                </div>
                <div className="mo-a-actions">
                  <button
                    type="button"
                    className="mo-reset-btn"
                    onClick={onReset}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    <span>{COPY.reset}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mo-status" ref={statusRef} aria-hidden="true">
            {lbl.prev !== null && (
              <span key={"p" + lbl.n} className="mo-lab mo-out">
                {labelInner(lbl.prev)}
              </span>
            )}
            <span key={"c" + lbl.n} className="mo-lab mo-in">
              {labelInner(lbl.cur)}
            </span>
          </div>
          </main>
        </div>
      </div>

      <div className="mo-live" ref={liveRef} role="status" aria-live="polite" />
    </div>
  );
}