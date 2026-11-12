import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { supabase } from "../../lib/supabaseClient";
import { renderFormattedMarkdown } from "./KarishmaMarkdownRenderer";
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
  unfoldTracks,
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
        wDur = 320;
        wStagger = n > 1 ? Math.min(45, 280 / (n - 1)) : 0;
        invalidateWords();
        env.ui.setAnswer(body);
        await go(unfoldTracks(geo, (n - 1) * wStagger + wDur));
      } else {
        env.ui.setPhase("resolve");
        env.ui.swapLabel(COPY.done);
        await go(R_RESOLVE);
        await sleep(350 / env.getSpeed(), sig);
        if (sig.aborted) throw ABORT;

        env.ui.setPhase("condense");
        setNow("gs", 1);
        await go(R_CONDENSE);

        env.ui.setPhase("unfold");
        wDur = 250;
        wStagger = 0;
        env.ui.setAnswer(body);
        await go(R_GREEN_OUT);
        setNow("w", geo.cw);
        setNow("h", CARD_H);
        setNow("r", 20);
        setNow("dotS", 1);
        await go(rCardIn(wDur));
      }

      env.ui.setPhase("answered");
      env.ui.live("Answer ready: " + body);
      env.ui.focusAnswer();
      env.ui.commitAnswer?.(body);
      await sleep(200 / env.getSpeed(), sig);
      if (sig.aborted) throw ABORT;
      await toIdle("reset");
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
      if (busy) return false;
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
  return isMobile ? 64 : 69;
};

export default function KarishmaOrbOverlay({ open, onClose }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [phase, setPhaseState] = useState("idle");

  const handleOverlayNavigate = useCallback(
    (url) => {
      if (!url) return;
      onClose?.();
      navigate(url);
    },
    [onClose, navigate]
  );
  const [value, setValue] = useState("");
  const [lbl, setLbl] = useState({
    cur: COPY.labels[0],
    prev: null,
    n: 0,
  });
  const [answer, setAnswer] = useState("");

  // Modern AI Chat presentation state (Sidebar + Conversation Threads)
  const [conversations, setConversations] = useState([
    { id: "current", title: "New question", time: "Active", messages: [] },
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
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarOpenRef = useRef(sidebarOpen);
  sidebarOpenRef.current = sidebarOpen;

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

      // Verify active user session before invocation
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData?.session;

      if (!session || !session.access_token) {
        return "Please sign in to chat with Karishma. Click 'Sign In' at the top of the page to access emergency blood coordination.";
      }

      const res = await supabase.functions.invoke("karishma-gateway", {
        body: {
          message: text,
          history: recentHistory,
          thread_id: activeId !== "current" ? activeId : null,
          provenance_receipts: currentConv?.provenance_receipts || [],
        },
        headers: {
          Authorization: `Bearer ${session.access_token}`,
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
                        content: b,
                        timestamp: Date.now(),
                      },
                    ],
                  }
                : c
            )
          );
          setTimeout(() => {
            scrollToBottom("smooth");
          }, 40);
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
        if (sidebarOpenRef.current) {
          setSidebarOpen(false);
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

  const onFormSubmit = (e) => {
    e.preventDefault();
    const rt = rtRef.current;
    if (!rt || rt.busy() || phaseRef.current !== "idle") return;
    const text = value.trim();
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
  };

  const onReset = () => {
    handleNewQuestionClick();
  };

  // Sidebar actions: start a genuinely new empty thread without deleting previous threads
  const handleNewQuestionClick = () => {
    setProviderMeta(null);
    const currentActive = conversations.find((c) => c.id === activeConvId);
    if (currentActive && currentActive.messages.length === 0) {
      if (phaseRef.current !== "idle") {
        rtRef.current?.hard();
      }
      setValue("");
      setSidebarOpen(false);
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
      time: "Active",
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
    setSidebarOpen(false);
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
    setSidebarOpen(false);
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
        {/* Left Sidebar */}
        <aside
          className={`mo-sidebar ${sidebarOpen ? "mo-sidebar-open" : ""}`}
          aria-label="Karishma chat history"
        >
          <div className="mo-sidebar-header">
            <div className="mo-sidebar-brand">
              <div className="mo-brand-orb" aria-hidden="true">
                <span className="mo-brand-core" />
                <span className="mo-brand-ring" />
              </div>
              <div className="mo-brand-meta">
                <div className="mo-brand-title">
                  Karishma <span className="mo-brand-pill">AI</span>
                </div>
                <div className="mo-brand-subtitle">LifeLink Clinical Chat</div>
              </div>
            </div>

            <button
              type="button"
              className="mo-sidebar-close-mobile"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close conversation sidebar"
            >
              ×
            </button>
          </div>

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

          <div className="mo-sidebar-footer">
            <div className="mo-user-pill">
              <span className="mo-user-avatar" aria-hidden="true">
                {user?.email ? user.email.charAt(0).toUpperCase() : "U"}
              </span>
              <div className="mo-user-info">
                <span className="mo-user-email">
                  {user?.email || "Authenticated User"}
                </span>
                <span className="mo-user-status">Live Gemini Gateway</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Mobile sidebar drawer backdrop */}
        {sidebarOpen && (
          <div
            className="mo-sidebar-backdrop"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        <main
          className={`mo-stage ${activeConv.messages && activeConv.messages.length > 0 ? "mo-stage-has-messages" : ""}`}
          aria-label="Karishma chat area"
        >
          {/* Top Bar with Clear Karishma Title & Thread Indication */}
          <header className="mo-topbar">
            <div className="mo-topbar-left">
              <button
                type="button"
                className="mo-sidebar-toggle"
                onClick={() => setSidebarOpen((prev) => !prev)}
                aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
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
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>

              <div className="mo-topbar-brand">
                <span className="mo-topbar-status-dot" aria-hidden="true" />
                <h1 className="mo-topbar-name">Karishma</h1>
                <span className="mo-topbar-pill">Online</span>
              </div>
            </div>

            <div className="mo-topbar-thread" aria-live="polite">
              <span className="mo-thread-label">Thread:</span>
              <span className="mo-thread-name">{activeConv.title}</span>
            </div>

            <div className="mo-topbar-right">
              <button
                type="button"
                className="mo-overlay-close"
                onClick={onClose}
                aria-label="Close Karishma"
              >
                ×
              </button>
            </div>
          </header>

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
                      <div key={msg.id} className="mo-msg-row mo-msg-user">
                        <div className="mo-user-bubble">{msg.content}</div>
                      </div>
                    ) : (
                      <div key={msg.id} className="mo-msg-row mo-msg-assistant">
                        <div className="mo-history-card">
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
                        {providerMeta.fallback ? "🔄 Fallback: " : "⚡ "}
                        {providerMeta.provider === "gemini"
                          ? "Gemini"
                          : providerMeta.provider === "groq"
                          ? "Groq (Llama 3.3)"
                          : "OpenRouter"}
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

      <div className="mo-live" ref={liveRef} role="status" aria-live="polite" />
    </div>
  );
}