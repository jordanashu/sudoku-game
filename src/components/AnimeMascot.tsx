import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRive, useStateMachineInput } from '@rive-app/react-canvas';
import {
  computeLookTarget,
  dampFactor,
  getRiveInputValues,
  lerp,
  type LookVector,
  type MascotMood,
} from '../lib/mascot.ts';

export type { MascotMood };

interface AnimeMascotProps {
  mood?: MascotMood;
  message?: string;
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
  /** Optional custom Rive (.riv) animation file path for state-machine playback */
  rivSrc?: string;
  stateMachine?: string;
  /** Optional cell/target coordinates (viewport px) for touch-device gaze fallback */
  focusPoint?: { x: number; y: number } | null;
  className?: string;
}

const MOOD_DEFAULT_MESSAGES: Record<MascotMood, string> = {
  idle: 'Watching your every move—let’s solve this!',
  waiting: 'Ready when your teacher starts!',
  encouraging: 'You’ve got this! Trust your logic!',
  correct: 'Yay! Awesome move!',
  line_clear: 'Whoa, full line cleared!',
  mistake: 'Huh? Wait—take another peek!',
  worried: 'Hurry! Time is running low!',
  victory: 'Amazing! Puzzle Champion!',
};

const MOOD_RING: Record<MascotMood, string> = {
  idle: 'from-violet-300/85 via-indigo-300/80 to-cyan-300/85',
  waiting: 'from-indigo-300/85 via-purple-300/80 to-sky-300/85',
  encouraging: 'from-violet-300 via-sky-300 to-cyan-300',
  correct: 'from-cyan-300 via-emerald-300 to-violet-300',
  line_clear: 'from-amber-200 via-cyan-300 to-violet-400',
  mistake: 'from-rose-300 via-fuchsia-300 to-violet-300',
  worried: 'from-amber-300 via-rose-400 to-orange-300',
  victory: 'from-amber-300 via-pink-300 to-cyan-300',
};

const MOOD_LABEL: Record<MascotMood, string> = {
  idle: 'Sora · Watching',
  waiting: 'Sora · Ready',
  encouraging: 'Sora · Cheering You On',
  correct: 'Sora · Happy',
  line_clear: 'Sora · Line Clear',
  mistake: 'Sora · Confused',
  worried: 'Sora · Hurry Up!',
  victory: 'Sora · Victory!',
};

/**
 * Official Rive React runtime renderer used when a custom .riv file is provided.
 * Streams smoothly interpolated pointer gaze (lookX/lookY in -100..100) and mood
 * states directly into the Rive state machine inputs.
 */
function RiveMascotCanvas({
  src,
  stateMachine = 'MascotStateMachine',
  mood,
  lookRef,
}: {
  src: string;
  stateMachine?: string;
  mood: MascotMood;
  lookRef: React.MutableRefObject<LookVector>;
}) {
  const { rive, RiveComponent } = useRive({
    src,
    stateMachines: stateMachine,
    autoplay: true,
  });

  const lookXInput = useStateMachineInput(rive, stateMachine, 'lookX');
  const lookYInput = useStateMachineInput(rive, stateMachine, 'lookY');
  const pointerXInput = useStateMachineInput(rive, stateMachine, 'pointerX');
  const pointerYInput = useStateMachineInput(rive, stateMachine, 'pointerY');
  const correctTrigger = useStateMachineInput(rive, stateMachine, 'correct');
  const mistakeTrigger = useStateMachineInput(rive, stateMachine, 'mistake');
  const victoryTrigger = useStateMachineInput(rive, stateMachine, 'victory');
  const worriedBool = useStateMachineInput(rive, stateMachine, 'isWorried');
  const encouragingBool = useStateMachineInput(rive, stateMachine, 'isEncouraging');

  useEffect(() => {
    let rafId = 0;
    const sync = () => {
      const vals = getRiveInputValues(mood, lookRef.current);
      if (lookXInput) lookXInput.value = vals.lookX;
      if (lookYInput) lookYInput.value = vals.lookY;
      if (pointerXInput) pointerXInput.value = (vals.lookX + 100) / 2;
      if (pointerYInput) pointerYInput.value = (vals.lookY + 100) / 2;
      rafId = window.requestAnimationFrame(sync);
    };
    rafId = window.requestAnimationFrame(sync);
    return () => window.cancelAnimationFrame(rafId);
  }, [mood, lookRef, lookXInput, lookYInput, pointerXInput, pointerYInput]);

  useEffect(() => {
    const vals = getRiveInputValues(mood, lookRef.current);
    if (worriedBool) worriedBool.value = vals.isWorried;
    if (encouragingBool) encouragingBool.value = vals.isEncouraging;
    if (vals.isCorrect) correctTrigger?.fire();
    else if (vals.isMistake) mistakeTrigger?.fire();
    else if (vals.isVictory) victoryTrigger?.fire();
  }, [mood, lookRef, worriedBool, encouragingBool, correctTrigger, mistakeTrigger, victoryTrigger]);

  return <RiveComponent className="w-full h-full" />;
}

/**
 * Rigged, interactive vector anime mascot (Sora) with smooth 60fps mouse/touch
 * eye & head tracking, natural randomized blinking, idle breathing, and vivid
 * facial expressions—zero static PNG swaps.
 */
function InteractiveSoraRig({
  mood,
  reduced,
  rootRef,
  lookRef,
}: {
  mood: MascotMood;
  reduced: boolean;
  rootRef: React.RefObject<HTMLDivElement | null>;
  lookRef: React.MutableRefObject<LookVector>;
}) {
  const uid = useId().replace(/:/g, '');
  const headRef = useRef<SVGGElement | null>(null);
  const earsRef = useRef<SVGGElement | null>(null);
  const faceRef = useRef<SVGGElement | null>(null);
  const hairFrontRef = useRef<SVGGElement | null>(null);
  const hairBackRef = useRef<SVGGElement | null>(null);
  const leftPupilRef = useRef<SVGGElement | null>(null);
  const rightPupilRef = useRef<SVGGElement | null>(null);
  const bodyRef = useRef<SVGGElement | null>(null);
  const leftArmRef = useRef<SVGGElement | null>(null);
  const rightArmRef = useRef<SVGGElement | null>(null);
  const [blinking, setBlinking] = useState(false);

  // Natural randomized blinking (with occasional adorable double-blink)
  useEffect(() => {
    if (reduced || mood === 'correct' || mood === 'victory' || mood === 'line_clear') {
      setBlinking(false);
      return;
    }
    let timeoutId = 0;
    let closeId = 0;
    let secondCloseId = 0;

    const scheduleBlink = () => {
      const waitMs = 2400 + Math.random() * 2800;
      timeoutId = window.setTimeout(() => {
        setBlinking(true);
        closeId = window.setTimeout(() => {
          setBlinking(false);
          if (Math.random() < 0.22) {
            secondCloseId = window.setTimeout(() => {
              setBlinking(true);
              closeId = window.setTimeout(() => {
                setBlinking(false);
                scheduleBlink();
              }, 115);
            }, 130);
          } else {
            scheduleBlink();
          }
        }, 125);
      }, waitMs);
    };
    scheduleBlink();

    return () => {
      window.clearTimeout(timeoutId);
      window.clearTimeout(closeId);
      window.clearTimeout(secondCloseId);
    };
  }, [reduced, mood]);

  // 60fps imperative SVG transform updates from interpolated gaze ref (zero React re-renders!)
  useEffect(() => {
    if (reduced) return;
    let rafId = 0;
    const startTime = performance.now();

    const animateRig = (now: number) => {
      const t = (now - startTime) / 1000;
      const lx = lookRef.current.x;
      const ly = lookRef.current.y;

      const breath = Math.sin(t * 2.15) * 1.4;
      const sway = Math.sin(t * 1.35) * 1.2;
      const isExcited = mood === 'victory' || mood === 'line_clear';
      const isWorried = mood === 'worried';
      const isMistake = mood === 'mistake';
      const isHappy = mood === 'correct';

      const jitterX = isWorried ? Math.sin(t * 28) * 0.65 : 0;
      const bounceY = isExcited
        ? -Math.abs(Math.sin(t * 6.2)) * 5.5
        : isHappy
          ? -Math.abs(Math.sin(t * 4.5)) * 2.5
          : breath;

      const headRot = isMistake
        ? -9 + lx * 4
        : isExcited
          ? Math.sin(t * 5.2) * 5 + lx * 3.5
          : lx * 6.5 + sway * 0.8;

      const headTx = lx * 4.2 + jitterX;
      const headTy = ly * 2.8 + bounceY * 0.65;

      // Eyes track significantly farther than head for super expressive anime gaze!
      const eyeTx = lx * 5.4 + jitterX * 0.8;
      const eyeTy = ly * 4.2;

      if (bodyRef.current) {
        bodyRef.current.setAttribute('transform', `translate(0, ${(bounceY * 0.45).toFixed(2)})`);
      }
      if (headRef.current) {
        headRef.current.setAttribute(
          'transform',
          `translate(${headTx.toFixed(2)}, ${headTy.toFixed(2)}) rotate(${headRot.toFixed(2)} 60 62)`,
        );
      }
      if (hairBackRef.current) {
        hairBackRef.current.setAttribute(
          'transform',
          `translate(${(-lx * 2.4).toFixed(2)}, ${(ly * 0.8 + sway * 0.5).toFixed(2)})`,
        );
      }
      if (earsRef.current) {
        const earBob = isWorried ? Math.sin(t * 16) * 0.8 : Math.sin(t * 2.4) * 0.9;
        earsRef.current.setAttribute(
          'transform',
          `translate(${(-lx * 0.9).toFixed(2)}, ${(earBob - ly * 0.6).toFixed(2)})`,
        );
      }
      if (faceRef.current) {
        faceRef.current.setAttribute(
          'transform',
          `translate(${(lx * 3.2).toFixed(2)}, ${(ly * 2.6).toFixed(2)})`,
        );
      }
      if (hairFrontRef.current) {
        hairFrontRef.current.setAttribute(
          'transform',
          `translate(${(lx * 1.4).toFixed(2)}, ${(ly * 0.9 + Math.sin(t * 1.9) * 0.4).toFixed(2)})`,
        );
      }
      if (leftPupilRef.current) {
        leftPupilRef.current.setAttribute(
          'transform',
          `translate(${eyeTx.toFixed(2)}, ${eyeTy.toFixed(2)})`,
        );
      }
      if (rightPupilRef.current) {
        rightPupilRef.current.setAttribute(
          'transform',
          `translate(${eyeTx.toFixed(2)}, ${eyeTy.toFixed(2)})`,
        );
      }
      if (leftArmRef.current) {
        const armRot = isExcited
          ? -38 + Math.sin(t * 10) * 14
          : isHappy
            ? -22 + Math.sin(t * 7) * 6
            : isWorried
              ? -12 + Math.sin(t * 14) * 4
              : 0;
        leftArmRef.current.setAttribute('transform', `rotate(${armRot.toFixed(2)} 28 96)`);
      }
      if (rightArmRef.current) {
        const armRot = isExcited
          ? 38 - Math.sin(t * 10) * 14
          : isHappy
            ? 22 - Math.sin(t * 7) * 6
            : isWorried
              ? 12 - Math.sin(t * 14) * 4
              : 0;
        rightArmRef.current.setAttribute('transform', `rotate(${armRot.toFixed(2)} 92 96)`);
      }

      if (rootRef.current) {
        rootRef.current.dataset.lookX = lx.toFixed(2);
        rootRef.current.dataset.lookY = ly.toFixed(2);
      }

      rafId = window.requestAnimationFrame(animateRig);
    };

    rafId = window.requestAnimationFrame(animateRig);
    return () => window.cancelAnimationFrame(rafId);
  }, [mood, reduced, lookRef, rootRef]);

  const bgGrad =
    mood === 'victory'
      ? ['#2a185e', '#4b2588', '#1f5a87']
      : mood === 'worried'
        ? ['#2d133b', '#521a3d', '#3b2459']
        : mood === 'mistake'
          ? ['#24174a', '#3f2269', '#1e3562']
          : ['#18123b', '#271e63', '#143259'];

  const eyeOpen = !blinking;

  return (
    <svg
      viewBox="0 0 120 120"
      className="w-full h-full block select-none"
      role="img"
      aria-label={MOOD_LABEL[mood]}
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={bgGrad[0]} />
          <stop offset="55%" stopColor={bgGrad[1]} />
          <stop offset="100%" stopColor={bgGrad[2]} />
        </linearGradient>
        <linearGradient id={`${uid}-hair`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e9d5ff" />
          <stop offset="52%" stopColor="#c4b5fd" />
          <stop offset="100%" stopColor="#7dd3fc" />
        </linearGradient>
        <linearGradient id={`${uid}-iris`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={mood === 'victory' ? '#f59e0b' : '#4c1d95'} />
          <stop offset="50%" stopColor={mood === 'victory' ? '#818cf8' : '#6366f1'} />
          <stop offset="100%" stopColor={mood === 'victory' ? '#67e8f9' : '#22d3ee'} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#67e8f9" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-hoodie`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fefce8" />
          <stop offset="100%" stopColor="#e9d5ff" />
        </linearGradient>
      </defs>

      {/* Background */}
      <rect width="120" height="120" fill={`url(#${uid}-bg)`} />
      <circle cx="60" cy="56" r="46" fill={`url(#${uid}-glow)`} />

      {/* Subtle ambient background sparkles */}
      <g opacity={mood === 'victory' || mood === 'line_clear' ? 0.95 : 0.45}>
        <path d="M16 24 L18 28 L22 30 L18 32 L16 36 L14 32 L10 30 L14 28 Z" fill="#67e8f9" />
        <path d="M104 20 L105.5 23.5 L109 25 L105.5 26.5 L104 30 L102.5 26.5 L99 25 L102.5 23.5 Z" fill="#fde68a" />
        <circle cx="22" cy="84" r="2.2" fill="#c4b5fd" />
        <circle cx="100" cy="82" r="2.4" fill="#67e8f9" />
      </g>

      {/* Body & Cozy Lavender Hoodie */}
      <g ref={bodyRef}>
        {/* Left & Right Waving Arms */}
        <g ref={leftArmRef}>
          <path
            d="M28 96 C20 100 18 110 21 118 L34 118 C34 110 34 102 35 96 Z"
            fill="#ddd6fe"
            stroke="#5b21b6"
            strokeWidth="1.6"
          />
          <circle cx="25" cy="112" r="5" fill="#ffe7d6" stroke="#5b21b6" strokeWidth="1.3" />
        </g>
        <g ref={rightArmRef}>
          <path
            d="M92 96 C100 100 102 110 99 118 L86 118 C86 110 86 102 85 96 Z"
            fill="#ddd6fe"
            stroke="#5b21b6"
            strokeWidth="1.6"
          />
          <circle cx="95" cy="112" r="5" fill="#ffe7d6" stroke="#5b21b6" strokeWidth="1.3" />
        </g>

        {/* Torso hoodie */}
        <path
          d="M28 120 C29 98 40 88 60 88 C80 88 91 98 92 120 Z"
          fill={`url(#${uid}-hoodie)`}
          stroke="#5b21b6"
          strokeWidth="2"
        />
        {/* Cyan hoodie piping & cute drawstrings */}
        <path
          d="M39 94 C44 102 52 104 60 104 C68 104 76 102 81 94"
          fill="none"
          stroke="#67e8f9"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path d="M51 102 L49 116 M69 102 L71 116" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" />
        <circle cx="49" cy="116" r="1.8" fill="#67e8f9" />
        <circle cx="71" cy="116" r="1.8" fill="#67e8f9" />
      </g>

      {/* Head Rig (smoothly tracks pointer!) */}
      <g ref={headRef}>
        {/* Back Hair Layer (parallax shift opposite to face!) */}
        <g ref={hairBackRef}>
          <path
            d="M24 58 C21 82 26 95 36 96 C39 90 42 84 44 76 L76 76 C78 84 81 90 84 96 C94 95 99 82 96 58 C95 32 82 20 60 20 C38 20 25 32 24 58 Z"
            fill={`url(#${uid}-hair)`}
            stroke="#5b21b6"
            strokeWidth="2"
          />
        </g>

        {/* Cat-Ear Headphones */}
        <g ref={earsRef}>
          {/* Headband */}
          <path
            d="M26 56 C27 28 42 18 60 18 C78 18 93 28 94 56"
            fill="none"
            stroke="#ede9fe"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d="M26 56 C27 28 42 18 60 18 C78 18 93 28 94 56"
            fill="none"
            stroke="#6d28d9"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Left cat ear */}
          <path
            d="M32 30 L34 11 L49 23 Z"
            fill="#ddd6fe"
            stroke="#5b21b6"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M36 27 L36.8 16.5 L45 23.5 Z" fill="#67e8f9" opacity="0.85" />
          {/* Right cat ear */}
          <path
            d="M88 30 L86 11 L71 23 Z"
            fill="#ddd6fe"
            stroke="#5b21b6"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M84 27 L83.2 16.5 L75 23.5 Z" fill="#67e8f9" opacity="0.85" />
          {/* Ear cups */}
          <rect x="20" y="51" width="9" height="19" rx="4.5" fill="#ddd6fe" stroke="#5b21b6" strokeWidth="1.6" />
          <rect x="91" y="51" width="9" height="19" rx="4.5" fill="#ddd6fe" stroke="#5b21b6" strokeWidth="1.6" />
          <rect x="22" y="55" width="3" height="11" rx="1.5" fill="#67e8f9" />
          <rect x="95" y="55" width="3" height="11" rx="1.5" fill="#67e8f9" />
        </g>

        {/* Neck */}
        <rect x="53" y="84" width="14" height="10" rx="5" fill="#ffe7d6" />

        {/* Face Shape */}
        <path
          d="M31 58 C31 39 44 30 60 30 C76 30 89 39 89 58 C89 77 77 89 60 89 C43 89 31 77 31 58 Z"
          fill="#fff1e6"
          stroke="#5b21b6"
          strokeWidth="2"
        />

        {/* Facial Features Group (eyes, brows, blush, mouth track forward!) */}
        <g ref={faceRef}>
          {/* Rosy Anime Cheeks */}
          <ellipse
            cx="40"
            cy="70"
            rx={mood === 'correct' || mood === 'victory' ? 7 : 5.5}
            ry={mood === 'correct' || mood === 'victory' ? 3.8 : 2.8}
            fill="#fda4af"
            opacity={mood === 'correct' || mood === 'victory' || mood === 'line_clear' ? 0.65 : 0.38}
          />
          <ellipse
            cx="80"
            cy="70"
            rx={mood === 'correct' || mood === 'victory' ? 7 : 5.5}
            ry={mood === 'correct' || mood === 'victory' ? 3.8 : 2.8}
            fill="#fda4af"
            opacity={mood === 'correct' || mood === 'victory' || mood === 'line_clear' ? 0.65 : 0.38}
          />

          {/* Eyebrows */}
          {mood === 'worried' ? (
            <g stroke="#5b21b6" strokeWidth="2.2" strokeLinecap="round" fill="none">
              <path d="M36 50 Q42 46 49 48" />
              <path d="M71 48 Q78 46 84 50" />
            </g>
          ) : mood === 'mistake' ? (
            <g stroke="#5b21b6" strokeWidth="2.2" strokeLinecap="round" fill="none">
              <path d="M36 47 Q42 44 48 48" />
              <path d="M72 49 Q78 46 84 46" />
            </g>
          ) : mood === 'encouraging' ? (
            <g stroke="#5b21b6" strokeWidth="2.2" strokeLinecap="round" fill="none">
              <path d="M36 48 Q43 44 49 47" />
              <path d="M71 47 Q77 44 84 48" />
            </g>
          ) : (
            <g stroke="#5b21b6" strokeWidth="1.9" strokeLinecap="round" fill="none" opacity="0.8">
              <path d="M37 49 Q43 46 48 48.5" />
              <path d="M72 48.5 Q77 46 83 49" />
            </g>
          )}

          {/* EYES: Expressive anime eyes per mood + blinking + live pupil tracking */}
          {mood === 'correct' ? (
            /* Happy beaming ^ ^ eyes */
            <g stroke="#3b0764" strokeWidth="3.2" strokeLinecap="round" fill="none">
              <path d="M36 62 Q43 52 50 62" />
              <path d="M70 62 Q77 52 84 62" />
              <path d="M38 66 L41 68 M79 68 L82 66" stroke="#f472b6" strokeWidth="1.8" />
            </g>
          ) : mood === 'victory' || mood === 'line_clear' ? (
            /* Sparkling starry victory eyes */
            <g>
              <g>
                <ellipse cx="43" cy="60" rx="8.5" ry="9" fill="#ffffff" stroke="#3b0764" strokeWidth="2" />
                <g ref={leftPupilRef}>
                  <ellipse cx="43" cy="60" rx="6.2" ry="6.8" fill={`url(#${uid}-iris)`} />
                  <path d="M43 54 L44.7 58.3 L49 60 L44.7 61.7 L43 66 L41.3 61.7 L37 60 L41.3 58.3 Z" fill="#fef08a" />
                </g>
              </g>
              <g>
                <ellipse cx="77" cy="60" rx="8.5" ry="9" fill="#ffffff" stroke="#3b0764" strokeWidth="2" />
                <g ref={rightPupilRef}>
                  <ellipse cx="77" cy="60" rx="6.2" ry="6.8" fill={`url(#${uid}-iris)`} />
                  <path d="M77 54 L78.7 58.3 L83 60 L78.7 61.7 L77 66 L75.3 61.7 L71 60 L75.3 58.3 Z" fill="#fef08a" />
                </g>
              </g>
            </g>
          ) : mood === 'mistake' ? (
            /* Funny confused eyes: one big surprised eye + one playful swirl @ eye */
            <g>
              <g>
                <ellipse cx="43" cy="60" rx="8.5" ry="9.2" fill="#ffffff" stroke="#3b0764" strokeWidth="2" />
                <g ref={leftPupilRef}>
                  <circle cx="43" cy="60" r="5" fill={`url(#${uid}-iris)`} />
                  <circle cx="43" cy="60" r="2.2" fill="#1e1b4b" />
                  <circle cx="40.8" cy="57.5" r="2" fill="#ffffff" />
                </g>
              </g>
              <g>
                <ellipse cx="77" cy="60" rx="8.2" ry="8.5" fill="#ffffff" stroke="#3b0764" strokeWidth="2" />
                <g ref={rightPupilRef}>
                  <path
                    d="M77 60 m-5 0 a5 5 0 1 1 10 0 a3.4 3.4 0 1 1 -6.8 0 a1.8 1.8 0 1 1 3.6 0"
                    fill="none"
                    stroke="#6d28d9"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                </g>
              </g>
            </g>
          ) : eyeOpen ? (
            /* Default / Waiting / Encouraging / Worried large tracking anime eyes */
            <g>
              {/* Left Eye */}
              <g>
                <ellipse
                  cx="43"
                  cy="60"
                  rx="8.6"
                  ry={mood === 'worried' ? 9.6 : 9}
                  fill="#ffffff"
                  stroke="#3b0764"
                  strokeWidth="2.1"
                />
                <g ref={leftPupilRef}>
                  <ellipse
                    cx="43"
                    cy="60"
                    rx={mood === 'worried' ? 4.4 : 6.2}
                    ry={mood === 'worried' ? 5.2 : 6.8}
                    fill={`url(#${uid}-iris)`}
                  />
                  <ellipse
                    cx="43"
                    cy="60.5"
                    rx={mood === 'worried' ? 2.2 : 3.2}
                    ry={mood === 'worried' ? 2.8 : 3.6}
                    fill="#1e1b4b"
                  />
                  {/* Big anime catchlights */}
                  <circle cx="40.4" cy="56.8" r="2.4" fill="#ffffff" />
                  <circle cx="45.8" cy="63" r="1.2" fill="#a5f3fc" />
                </g>
                {/* Upper lush lash arc */}
                <path d="M34 57 Q43 49 52 57" fill="none" stroke="#3b0764" strokeWidth="2.8" strokeLinecap="round" />
              </g>

              {/* Right Eye */}
              <g>
                <ellipse
                  cx="77"
                  cy="60"
                  rx="8.6"
                  ry={mood === 'worried' ? 9.6 : 9}
                  fill="#ffffff"
                  stroke="#3b0764"
                  strokeWidth="2.1"
                />
                <g ref={rightPupilRef}>
                  <ellipse
                    cx="77"
                    cy="60"
                    rx={mood === 'worried' ? 4.4 : 6.2}
                    ry={mood === 'worried' ? 5.2 : 6.8}
                    fill={`url(#${uid}-iris)`}
                  />
                  <ellipse
                    cx="77"
                    cy="60.5"
                    rx={mood === 'worried' ? 2.2 : 3.2}
                    ry={mood === 'worried' ? 2.8 : 3.6}
                    fill="#1e1b4b"
                  />
                  <circle cx="74.4" cy="56.8" r="2.4" fill="#ffffff" />
                  <circle cx="79.8" cy="63" r="1.2" fill="#a5f3fc" />
                </g>
                <path d="M68 57 Q77 49 86 57" fill="none" stroke="#3b0764" strokeWidth="2.8" strokeLinecap="round" />
              </g>
            </g>
          ) : (
            /* Natural closed blinking lashes */
            <g stroke="#3b0764" strokeWidth="2.8" strokeLinecap="round" fill="none">
              <path d="M35 61 Q43 65 51 61" />
              <path d="M69 61 Q77 65 85 61" />
            </g>
          )}

          {/* Tiny cute anime nose dot */}
          <circle cx="60" cy="68" r="0.9" fill="#c084fc" opacity="0.55" />

          {/* Expressive Mouth */}
          {mood === 'victory' || mood === 'line_clear' ? (
            <path d="M51 73 Q60 85 69 73 Z" fill="#fb7185" stroke="#5b21b6" strokeWidth="1.6" strokeLinejoin="round" />
          ) : mood === 'correct' || mood === 'encouraging' ? (
            <path d="M53 74 Q60 81 67 74" fill="none" stroke="#5b21b6" strokeWidth="2.2" strokeLinecap="round" />
          ) : mood === 'mistake' ? (
            <path d="M52 76 Q56 72 60 76 Q64 80 68 75" fill="none" stroke="#5b21b6" strokeWidth="2.1" strokeLinecap="round" />
          ) : mood === 'worried' ? (
            <ellipse cx="60" cy="76.5" rx="4.2" ry="3.2" fill="#fb7185" stroke="#5b21b6" strokeWidth="1.6" />
          ) : (
            <path d="M55 75 Q60 79 65 75" fill="none" stroke="#5b21b6" strokeWidth="2" strokeLinecap="round" />
          )}
        </g>

        {/* Front Bangs & Golden Star Hairpin */}
        <g ref={hairFrontRef}>
          <path
            d="M27 52 C29 31 44 23 60 23 C76 23 91 31 93 52 C88 45 84 41 79 42 C77 48 73 51 69 52 C70 45 68 38 64 35 C63 44 58 50 53 53 C53 45 50 38 46 37 C43 44 38 49 32 52 Z"
            fill={`url(#${uid}-hair)`}
            stroke="#5b21b6"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Glossy anime hair shine arc */}
          <path d="M40 33 Q56 26 74 32" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" opacity="0.65" />
          {/* Golden four-point star hairpin */}
          <g transform="translate(76, 36) rotate(14)">
            <rect x="-8" y="-1.5" width="10" height="3" rx="1.5" fill="#fbbf24" stroke="#92400e" strokeWidth="0.9" />
            <path
              d="M0 -8 L2.4 -2.4 L8 0 L2.4 2.4 L0 8 L-2.4 2.4 L-8 0 L-2.4 -2.4 Z"
              fill="#fde047"
              stroke="#92400e"
              strokeWidth="1"
            />
          </g>
        </g>

        {/* Mood FX Accessories */}
        {mood === 'mistake' && (
          <g>
            {/* Confused question mark + sweat drop */}
            <text
              x="91"
              y="34"
              fontSize="16"
              fontWeight="900"
              fill="#f472b6"
              stroke="#5b21b6"
              strokeWidth="0.7"
            >
              ?
            </text>
            <path
              d="M89 48 C93 53 93 59 89 59 C85 59 85 53 89 48 Z"
              fill="#7dd3fc"
              stroke="#0369a1"
              strokeWidth="1"
            />
          </g>
        )}

        {mood === 'worried' && (
          <g>
            <path
              d="M89 46 C93.5 52 93.5 59 89 59 C84.5 59 84.5 52 89 46 Z"
              fill="#38bdf8"
              stroke="#075985"
              strokeWidth="1.1"
            />
            <text x="88" y="34" fontSize="15" fontWeight="900" fill="#fbbf24" stroke="#7c2d12" strokeWidth="0.6">
              !
            </text>
          </g>
        )}

        {mood === 'victory' && (
          /* Floating golden victory crown! */
          <g transform="translate(60, 12)">
            <path
              d="M-12 6 L-10 -6 L-4 0 L0 -9 L4 0 L10 -6 L12 6 Z"
              fill="#fde047"
              stroke="#b45309"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="-1" r="1.8" fill="#38bdf8" />
          </g>
        )}

        {(mood === 'correct' || mood === 'line_clear' || mood === 'encouraging') && (
          <g fill="#67e8f9" opacity="0.9">
            <path d="M20 34 L21.8 38.2 L26 40 L21.8 41.8 L20 46 L18.2 41.8 L14 40 L18.2 38.2 Z" />
            <path d="M98 38 L99.4 41.4 L102.8 42.8 L99.4 44.2 L98 47.6 L96.6 44.2 L93.2 42.8 L96.6 41.4 Z" fill="#fde047" />
          </g>
        )}
      </g>
    </svg>
  );
}

/**
 * Interactive Rive-ready original anime mascot companion (Sora).
 * Continuously tracks the player's mouse pointer (and tapped Sudoku cells on touch devices)
 * with smooth interpolation, natural blinking, idle breathing, and expressive game reactions.
 */
export function AnimeMascot({
  mood = 'idle',
  message,
  size = 'md',
  compact = false,
  rivSrc,
  stateMachine,
  focusPoint = null,
  className = '',
}: AnimeMascotProps) {
  const reduced = Boolean(useReducedMotion());
  const rootRef = useRef<HTMLDivElement | null>(null);
  const avatarRef = useRef<HTMLDivElement | null>(null);
  const targetLookRef = useRef<LookVector>({ x: 0, y: 0 });
  const currentLookRef = useRef<LookVector>({ x: 0, y: 0 });
  const lastTouchTimeRef = useRef(0);

  const displayMessage = message || MOOD_DEFAULT_MESSAGES[mood];

  const avatarDim =
    size === 'sm'
      ? 'w-14 h-14'
      : size === 'lg'
        ? 'w-32 h-32 sm:w-36 sm:h-36'
        : 'w-24 h-24 sm:w-28 sm:h-28';

  // Touch-device gaze fallback: look smoothly toward the last tapped/selected Sudoku cell
  useEffect(() => {
    if (!focusPoint || !avatarRef.current) return;
    const rect = avatarRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    targetLookRef.current = computeLookTarget(focusPoint.x, focusPoint.y, cx, cy, 260);
    lastTouchTimeRef.current = Date.now();
  }, [focusPoint]);

  // Global lightweight pointer & touch tracking + smooth damped interpolation loop
  useEffect(() => {
    if (reduced) {
      targetLookRef.current = { x: 0, y: 0 };
      currentLookRef.current = { x: 0, y: 0 };
      return;
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (!avatarRef.current) return;
      const rect = avatarRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      targetLookRef.current = computeLookTarget(e.clientX, e.clientY, cx, cy, 260);
      lastTouchTimeRef.current = Date.now();
    };

    const handleMouseLeave = () => {
      targetLookRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      // Gently relax gaze toward center after 6s of inactivity
      if (Date.now() - lastTouchTimeRef.current > 6000 && mood === 'idle') {
        targetLookRef.current = { x: 0, y: 0 };
      }
      const alpha = dampFactor(11, dt);
      currentLookRef.current.x = lerp(currentLookRef.current.x, targetLookRef.current.x, alpha);
      currentLookRef.current.y = lerp(currentLookRef.current.y, targetLookRef.current.y, alpha);
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      window.cancelAnimationFrame(rafId);
    };
  }, [reduced, mood]);

  const avatarFrame = (
    <div
      ref={avatarRef}
      className={`relative shrink-0 ${avatarDim} ${compact ? 'rounded-2xl p-[2.5px]' : 'rounded-3xl p-[3px]'} bg-gradient-to-br ${MOOD_RING[mood]} shadow-[0_12px_28px_-10px_rgba(124,58,237,0.6)]`}
    >
      <div className={`w-full h-full ${compact ? 'rounded-[13px]' : 'rounded-[21px]'} overflow-hidden bg-[#18123b]`}>
        {rivSrc ? (
          <RiveMascotCanvas
            src={rivSrc}
            stateMachine={stateMachine}
            mood={mood}
            lookRef={currentLookRef}
          />
        ) : (
          <InteractiveSoraRig
            mood={mood}
            reduced={reduced}
            rootRef={rootRef}
            lookRef={currentLookRef}
          />
        )}
      </div>
    </div>
  );

  if (compact) {
    return (
      <div
        ref={rootRef}
        data-testid="anime-mascot"
        data-mood={mood}
        data-tracking="pointer"
        className={`flex items-center gap-3.5 rounded-2xl border border-violet-200/80 dark:border-violet-300/20 bg-white/82 dark:bg-[#17123a]/78 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_10px_28px_-14px_rgba(124,58,237,0.35)] ${className}`}
      >
        {avatarFrame}
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold text-violet-600 dark:text-cyan-300 tracking-wide">
            {MOOD_LABEL[mood]}
          </div>
          <AnimatePresence mode="wait">
            <motion.p
              key={displayMessage}
              initial={reduced ? false : { opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -3 }}
              transition={{ duration: 0.18 }}
              className="text-sm font-semibold text-slate-800 dark:text-indigo-50 leading-snug line-clamp-2"
            >
              {displayMessage}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      data-testid="anime-mascot"
      data-mood={mood}
      data-tracking="pointer"
      className={`relative gaming-card p-5 flex flex-col items-center text-center gap-3.5 overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-40 h-40 rounded-full blur-2xl opacity-45 dark:opacity-55 bg-gradient-to-br ${MOOD_RING[mood]}`}
      />

      {avatarFrame}

      <div className="relative space-y-1.5 w-full">
        <div className="text-xs font-bold text-violet-600 dark:text-cyan-300 tracking-wide">
          {MOOD_LABEL[mood]}
        </div>
        <div className="rounded-2xl border border-violet-200/80 dark:border-white/[0.12] bg-violet-50/75 dark:bg-white/[0.06] px-3.5 py-2.5 min-h-[46px] flex items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.p
              key={displayMessage}
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="text-sm font-semibold text-slate-800 dark:text-indigo-50 leading-snug"
            >
              {displayMessage}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
