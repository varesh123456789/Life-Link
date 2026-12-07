import { useState, useEffect, useRef } from "react";
import { LiquidGlassLifeLinkReveal } from "./liquid-glass-logo-reveal";
import { useTheme } from "../../context/ThemeContext";

export function LifeLinkLoadingScreen({ onFinished, minDisplayTimeMs = 3300 }) {
  const [fadingOut, setFadingOut] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;
  const { theme } = useTheme();
  const isLight = theme === "light";

  useEffect(() => {
    // Balanced reveal duration: neither rushed nor lingering too long
    const timer = setTimeout(() => {
      setRevealed(true);
    }, minDisplayTimeMs);

    return () => clearTimeout(timer);
  }, [minDisplayTimeMs]);

  useEffect(() => {
    if (!revealed) return;
    setFadingOut(true);
    const fadeTimer = setTimeout(() => {
      onFinishedRef.current?.();
    }, 600); // 600ms smooth CSS transition

    return () => clearTimeout(fadeTimer);
  }, [revealed]);

  return (
    <div
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center transition-all duration-700 pointer-events-auto select-none ${
        isLight ? "bg-[#FAF9F6] text-[#111318]" : "bg-[#09090b] text-white"
      } ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="relative w-full max-w-[400px] h-[400px] flex items-center justify-center pointer-events-none">
        <LiquidGlassLifeLinkReveal
          className="w-full h-full"
          look={isLight ? "light" : "dark"}
          background={isLight ? "#FAF9F6" : "#09090b"}
          plateColor={isLight ? "#F0ECE1" : "#18181b"}
          logoColor={isLight ? "#DC2626" : "#EF4444"}
          loop={false}
          speed={0.98}
          onComplete={() => setRevealed(true)}
        />
      </div>

      {/* Subtle branding footer under reveal */}
      <div
        className={`flex flex-col items-center gap-1 transition-all duration-700 transform -mt-4 ${
          fadingOut ? "translate-y-2 opacity-0" : "translate-y-0 opacity-90"
        }`}
      >
        <span className={`text-xl font-semibold tracking-tight ${isLight ? "text-[#111318]" : "text-white"}`}>
          LifeLink
        </span>
        <span className={`text-[11px] font-medium tracking-widest uppercase ${isLight ? "text-neutral-500" : "text-neutral-400"}`}>
          National Blood Network
        </span>
      </div>
    </div>
  );
}
