import { useEffect, useRef, useState } from "react";

const RANDOM_CHARS = "_!X$0-+*#";

function getRandomChar(prevChar) {
  let char;
  do {
    char = RANDOM_CHARS[Math.floor(Math.random() * RANDOM_CHARS.length)];
  } while (char === prevChar);
  return char;
}

/**
 * Two-phase monospace scramble-and-reveal text component (adapted from tom_ui/special-text).
 * Uses IntersectionObserver when `inView` is enabled and honors prefers-reduced-motion.
 * Supports optional `repeatInterval` (in seconds) to replay the decode animation periodically.
 */
export function SpecialText({
  children,
  speed = 20,
  delay = 0,
  repeatInterval = 0,
  className = "",
  inView = false,
  once = true,
}) {
  const text = typeof children === "string" ? children : String(children ?? "");
  const containerRef = useRef(null);
  const [isVisible, setIsVisible] = useState(!inView);
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const shouldAnimate = inView ? isVisible : true;
  const [hasStarted, setHasStarted] = useState(
    () => (!inView && delay <= 0) || prefersReduced
  );
  const [displayText, setDisplayText] = useState(() =>
    prefersReduced ? text : " ".repeat(text.length)
  );
  const [currentPhase, setCurrentPhase] = useState("phase1");
  const [animationStep, setAnimationStep] = useState(0);
  const intervalRef = useRef(null);
  const startTimeoutRef = useRef(null);
  const repeatTimeoutRef = useRef(null);

  useEffect(() => {
    if (!inView || typeof IntersectionObserver === "undefined") return;
    const node = containerRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setIsVisible(false);
        }
      },
      { rootMargin: "-100px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [inView, once]);

  function clearStartTimeout() {
    if (startTimeoutRef.current === null) return;
    window.clearTimeout(startTimeoutRef.current);
    startTimeoutRef.current = null;
  }

  function clearRepeatTimeout() {
    if (repeatTimeoutRef.current === null) return;
    window.clearTimeout(repeatTimeoutRef.current);
    repeatTimeoutRef.current = null;
  }

  function startAnimation() {
    clearRepeatTimeout();
    setHasStarted(true);
    setDisplayText(prefersReduced ? text : " ".repeat(text.length));
    setCurrentPhase("phase1");
    setAnimationStep(0);
  }

  useEffect(() => {
    if (shouldAnimate && !hasStarted) {
      clearStartTimeout();
      if (delay <= 0) {
        startAnimation();
        return;
      }
      startTimeoutRef.current = window.setTimeout(() => {
        startTimeoutRef.current = null;
        startAnimation();
      }, delay * 1000);
    }
    return () => clearStartTimeout();
  }, [shouldAnimate, hasStarted, delay, text.length]);

  useEffect(() => {
    if (!hasStarted || prefersReduced) {
      if (prefersReduced) setDisplayText(text);
      return;
    }

    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
    }

    const runPhase1 = () => {
      const maxSteps = text.length * 2;
      const currentLength = Math.min(animationStep + 1, text.length);

      const chars = [];
      for (let i = 0; i < currentLength; i++) {
        const prevChar = i > 0 ? chars[i - 1] : undefined;
        chars.push(getRandomChar(prevChar));
      }

      for (let i = currentLength; i < text.length; i++) {
        chars.push("\u00A0");
      }

      setDisplayText(chars.join(""));

      if (animationStep < maxSteps - 1) {
        setAnimationStep((prev) => prev + 1);
      } else {
        setCurrentPhase("phase2");
        setAnimationStep(0);
      }
    };

    const runPhase2 = () => {
      const revealedCount = Math.floor(animationStep / 2);
      const chars = [];

      for (let i = 0; i < revealedCount && i < text.length; i++) {
        chars.push(text[i]);
      }

      if (revealedCount < text.length) {
        chars.push(animationStep % 2 === 0 ? "_" : getRandomChar());
      }

      for (let i = chars.length; i < text.length; i++) {
        chars.push(getRandomChar());
      }

      setDisplayText(chars.join(""));

      if (animationStep < text.length * 2 - 1) {
        setAnimationStep((prev) => prev + 1);
      } else {
        setDisplayText(text);
        if (intervalRef.current) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        if (repeatInterval > 0) {
          clearRepeatTimeout();
          repeatTimeoutRef.current = window.setTimeout(() => {
            repeatTimeoutRef.current = null;
            startAnimation();
          }, repeatInterval * 1000);
        }
      }
    };

    intervalRef.current = window.setInterval(() => {
      if (currentPhase === "phase1") {
        runPhase1();
      } else {
        runPhase2();
      }
    }, speed);

    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
      }
    };
  }, [currentPhase, animationStep, text, speed, hasStarted, prefersReduced, repeatInterval]);

  useEffect(() => {
    if (hasStarted && !prefersReduced) {
      setDisplayText(" ".repeat(text.length));
      setCurrentPhase("phase1");
      setAnimationStep(0);
    }

    return () => {
      clearStartTimeout();
      clearRepeatTimeout();
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
      }
    };
  }, [text, hasStarted, prefersReduced, repeatInterval]);

  return (
    <span
      ref={containerRef}
      className={`h-4.5 leading-5 inline-flex font-mono font-medium ${className}`}
    >
      {displayText}
    </span>
  );
}
