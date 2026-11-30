// The YouTube Shorts trailer (1080x1920, about 37 s). Seven beats, one per voice-over sentence
// (src/data/short.ts); each beat starts with its sentence, using the ElevenLabs word times in
// src/data/short-timing.json. Captions light up word by word like LyricHub's karaoke fill. All
// songs, lyrics and covers are the invented ones from src/data/demo.ts.
import React from "react";
import { AbsoluteFill, Audio, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { JP_LINE, SONG_A, SONG_B } from "../data/demo";
import { SHORT_AUDIO, SHORT_BEATS, SHORT_MUSIC, SHORT_TAIL_SEC, type ShortTiming } from "../data/short";
import timingJson from "../data/short-timing.json";
import { FontGate } from "../lib/fonts";
import { PROMO } from "../lib/theme";
import { EASE } from "../lib/time";
import { GameScene } from "../ui/GameScene";
import { KeyCombo } from "../ui/Kit";
import { lyricAt, schedule } from "../ui/lyrics";
import { Overlay } from "../ui/Overlay";

const timing = timingJson as ShortTiming;
export const SHORT_DURATION_SEC = timing.durationSec + SHORT_TAIL_SEC;

/** Each beat starts a moment before its sentence and runs until the next one starts. */
const LEAD = 0.25;
const STARTS = timing.beats.map((b, i) => (i === 0 ? 0 : b.start - LEAD));
const beat = (id: (typeof SHORT_BEATS)[number]["id"]) => {
  const i = SHORT_BEATS.findIndex((b) => b.id === id);
  return { i, start: STARTS[i], end: i + 1 < STARTS.length ? STARTS[i + 1] : SHORT_DURATION_SEC };
};

const bare = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
/** When a word of a beat's sentence is spoken (its start, in seconds). */
function said(beatId: (typeof SHORT_BEATS)[number]["id"], word: string): number {
  const b = timing.beats[beat(beatId).i];
  const w = timing.words.find((x) => x.start >= b.start - 0.01 && x.end <= b.end + 0.01 && bare(x.text) === word);
  if (!w) throw new Error(`"${word}" is not in beat ${beatId}`);
  return w.start;
}

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ramp = (t: number, a: number, b: number) => interpolate(t, [a, b], [0, 1], { ...clamp, easing: EASE });
/** 1 between a and b, with fades of `f` seconds at both ends. */
const win = (t: number, a: number, b: number, f = 0.25) => interpolate(t, [a - f, a, b, b + f], [0, 1, 1, 0], clamp);

const ACCENT = PROMO.accent;
const CJK = '"Yu Gothic UI", "Malgun Gothic", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';

// ---- Captions: the spoken words, a few at a time, filling like a karaoke line ----

type Chunk = { words: ShortTiming["words"]; start: number; end: number };

/** Phrases end at punctuation or a pause; each phrase is split into even chunks of at most
 *  three words and about 18 letters, so no word is left alone at a phrase end. */
function chunks(): Chunk[] {
  const phrases: ShortTiming["words"][] = [];
  let cur: ShortTiming["words"] = [];
  timing.words.forEach((w, i) => {
    const prev = timing.words[i - 1];
    if (cur.length && prev && w.start - prev.end > 0.3) {
      phrases.push(cur);
      cur = [];
    }
    cur.push(w);
    if (/[.,?!:]$/.test(w.text)) {
      phrases.push(cur);
      cur = [];
    }
  });
  if (cur.length) phrases.push(cur);
  const out: Chunk[] = [];
  for (const p of phrases) {
    const letters = p.reduce((n, w) => n + w.text.length + 1, 0);
    const n = Math.max(Math.ceil(p.length / 3), Math.ceil(letters / 19));
    for (let k = 0; k < n; k++) {
      const words = p.slice(Math.round((k * p.length) / n), Math.round(((k + 1) * p.length) / n));
      if (words.length) out.push({ words, start: words[0].start, end: words[words.length - 1].end });
    }
  }
  return out;
}
const CHUNKS = chunks();

const Captions: React.FC<{ t: number }> = ({ t }) => {
  const k = CHUNKS.findIndex((c, i) => t >= c.start - 0.06 && t < (CHUNKS[i + 1]?.start ?? c.end + 0.5) - 0.06);
  if (k < 0) return null;
  const c = CHUNKS[k];
  const pop = ramp(t, c.start - 0.06, c.start + 0.1);
  return (
    // Kept clear of the Shorts buttons on the right edge.
    <div style={{ position: "absolute", left: 110, right: 110, top: 1230, display: "flex", justifyContent: "center" }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "0 22px",
          fontSize: 92,
          fontWeight: 800,
          letterSpacing: -1.5,
          lineHeight: 1.12,
          textAlign: "center",
          transform: `scale(${0.9 + 0.1 * pop})`,
          opacity: pop,
          filter: "drop-shadow(0 6px 0 rgba(0,0,0,.55)) drop-shadow(0 0 18px rgba(0,0,0,.6))",
        }}
      >
        {c.words.map((w, j) => {
          const fill = Math.max(0, Math.min(1, (t - w.start) / Math.max(0.08, w.end - w.start)));
          return (
            <span
              key={j}
              style={{
                backgroundImage: `linear-gradient(90deg, ${ACCENT} ${fill * 100}%, #ffffff ${fill * 100}%)`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

// ---- Small parts ----

const Chip: React.FC<{ text: string; o: number; size?: number }> = ({ text, o, size = 40 }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 14,
      padding: "14px 26px",
      borderRadius: 18,
      background: "rgba(12,14,22,.86)",
      border: "2px solid rgba(255,211,110,.45)",
      fontSize: size,
      fontWeight: 700,
      whiteSpace: "nowrap",
      opacity: o,
      transform: `translateY(${(1 - o) * 18}px) scale(${0.94 + 0.06 * o})`,
    }}
  >
    <span style={{ width: 14, height: 14, borderRadius: "50%", background: ACCENT }} />
    {text}
  </div>
);

const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div
    style={{
      background: "rgba(14,16,26,.9)",
      border: `2px solid ${PROMO.line}`,
      borderRadius: 28,
      boxShadow: "0 24px 70px rgba(0,0,0,.5)",
      ...style,
    }}
  >
    {children}
  </div>
);

const CursorArrow: React.FC<{ x: number; y: number; down: boolean }> = ({ x, y, down }) => (
  <svg width={70} height={70} viewBox="0 0 36 36" style={{ position: "absolute", left: x - 8, top: y - 4, transform: `scale(${down ? 0.88 : 1})`, transformOrigin: "8px 4px" }}>
    <path d="M4 2 L4 28 L11 21 L16 32 L21 30 L16 19 L26 19 Z" fill="#fff" stroke="#000" strokeWidth={1.8} strokeLinejoin="round" />
  </svg>
);

const Gamepad: React.FC<{ press: number }> = ({ press }) => (
  <svg width={300} height={190} viewBox="0 0 300 190">
    <path d="M70 30 H230 C270 30 292 70 296 120 C300 165 272 182 250 170 C232 160 222 132 200 130 H100 C78 132 68 160 50 170 C28 182 0 165 4 120 C8 70 30 30 70 30 Z" fill="#1e2335" stroke="#3a4260" strokeWidth={3} />
    {/* d-pad */}
    <rect x={60} y={68} width={18} height={54} rx={4} fill="#3a4260" />
    <rect x={42} y={86} width={54} height={18} rx={4} fill="#3a4260" />
    {/* sticks */}
    <circle cx={112} cy={128} r={18} fill="#2b3148" stroke="#4a5378" strokeWidth={3} />
    <circle cx={188} cy={128} r={18} fill="#2b3148" stroke="#4a5378" strokeWidth={3} />
    {/* face buttons, Y lights up */}
    <circle cx={232} cy={70} r={13} fill={press > 0.5 ? ACCENT : "#3a4260"} />
    <circle cx={258} cy={95} r={13} fill="#3a4260" />
    <circle cx={206} cy={95} r={13} fill="#3a4260" />
    <circle cx={232} cy={120} r={13} fill="#3a4260" />
    <text x={232} y={75} fontSize={14} fontWeight={800} textAnchor="middle" fill={press > 0.5 ? "#1a1400" : "#9aa1b2"}>Y</text>
    {/* the held view button */}
    <rect x={138} y={62} width={24} height={12} rx={6} fill={press > 0.2 ? ACCENT : "#3a4260"} />
  </svg>
);

/** A small screen with a game and a lyrics plate in it. */
const MiniScreen: React.FC<{ hue: number; plateX: number; plateY: number; live?: boolean; children?: React.ReactNode }> = ({ hue, plateX, plateY, live, children }) => (
  <div style={{ width: 320, height: 180, borderRadius: 16, overflow: "hidden", position: "relative", border: "2px solid #2c3350", flexShrink: 0 }}>
    <div style={{ position: "absolute", inset: 0, filter: `hue-rotate(${hue}deg)`, background: "linear-gradient(180deg, #0b1030, #2a1846 62%, #0a0c16)" }} />
    <div style={{ position: "absolute", left: plateX, top: plateY, width: 150, height: 34, borderRadius: 8, background: "rgba(12,12,16,.7)", display: "grid", alignContent: "center", gap: 5, padding: "0 12px", boxSizing: "border-box" }}>
      <div style={{ height: 7, width: "88%", borderRadius: 4, background: `linear-gradient(90deg, ${ACCENT} 55%, #fff 55%)` }} />
      <div style={{ height: 5, width: "64%", borderRadius: 3, background: "rgba(255,255,255,.45)" }} />
    </div>
    {live ? (
      <div style={{ position: "absolute", left: 12, top: 12, padding: "3px 10px", borderRadius: 6, background: "#e5484d", fontSize: 16, fontWeight: 800, letterSpacing: 1 }}>LIVE</div>
    ) : null}
    {children}
  </div>
);

// ---- Beats ----

const OVERLAY_LINES = schedule(SONG_A.lines, 0.5, [2.6, 2.7, 2.7, 2.8, 3.2]);
const OUTRO_LINES = schedule(SONG_B.lines, 0, 2.4);

/** The overlay at the top during the first three beats, as LyricHub draws it. */
const TopOverlay: React.FC<{ t: number }> = ({ t }) => {
  const k = beat("karaoke");
  const c = beat("click-through");
  const pop = ramp(t, 0.1, 0.55);
  const zoom = 1.42 + 0.16 * (ramp(t, k.start, k.start + 0.5) - ramp(t, c.start, c.start + 0.5));
  const o = pop * (1 - ramp(t, c.end - 0.2, c.end + 0.2));
  if (o <= 0) return null;
  const ly = lyricAt(OVERLAY_LINES, t);
  return (
    <div style={{ position: "absolute", left: 540, top: 270, transform: `translateX(-50%) scale(${zoom * (0.9 + 0.1 * pop)})`, transformOrigin: "top center", opacity: o }}>
      <Overlay song={SONG_A} accent={SONG_A.accent} {...ly} />
    </div>
  );
};

const KaraokeBeat: React.FC<{ t: number }> = ({ t }) => {
  const b = beat("karaoke");
  const o = win(t, b.start, b.end - 0.2);
  return (
    <div style={{ position: "absolute", top: 690, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 20, opacity: o }}>
      <Chip text="Synced lyrics" o={ramp(t, said("karaoke", "synced") - 0.1, said("karaoke", "synced") + 0.25)} />
      <Chip text="Karaoke fill" o={ramp(t, said("karaoke", "fill") - 0.1, said("karaoke", "fill") + 0.25)} />
    </div>
  );
};

const ClickBeat: React.FC<{ t: number }> = ({ t }) => {
  const b = beat("click-through");
  const o = win(t, b.start, b.end - 0.2);
  const click = said("click-through", "click");
  const move = ramp(t, b.start, click);
  const x = 900 - 360 * move;
  const y = 1080 - 640 * move;
  const ring = ramp(t, click, click + 0.5);
  const beam = ramp(t, click + 0.05, click + 0.4);
  const hit = win(t, click + 0.4, click + 0.75, 0.12);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      {/* the click goes through the plate down to the game */}
      <div style={{ position: "absolute", left: 536, top: 440, width: 8, height: 500 * beam, borderRadius: 4, background: `linear-gradient(180deg, ${ACCENT}, rgba(255,211,110,0))`, opacity: 1 - ring * 0.6 }} />
      <div style={{ position: "absolute", left: 540 - 60 * ring, top: 440 - 60 * ring, width: 120 * ring, height: 120 * ring, borderRadius: "50%", border: `5px solid ${ACCENT}`, opacity: 1 - ring }} />
      <div style={{ position: "absolute", left: 540 - 70, top: 960 - 70, width: 140, height: 140, borderRadius: "50%", border: "6px solid rgba(255,255,255,.9)", transform: `scale(${0.6 + 0.4 * hit})`, opacity: hit }} />
      <CursorArrow x={x} y={y} down={t >= click && t < click + 0.15} />
      <div style={{ position: "absolute", top: 1060, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 20 }}>
        <Chip text="Always on top" o={ramp(t, said("click-through", "top") - 0.1, said("click-through", "top") + 0.25)} />
        <Chip text="Click-through" o={ramp(t, said("click-through", "through") - 0.1, said("click-through", "through") + 0.25)} />
      </div>
    </AbsoluteFill>
  );
};

const ALIGN_LINE = SONG_A.lines[3].split(" ");

const AlignBeat: React.FC<{ t: number }> = ({ t }) => {
  const b = beat("align");
  const o = win(t, b.start, b.end - 0.2);
  const a = b.start + 0.5;
  const z = b.end - 0.5;
  // word starts spread over the beat by word length, like sung words of a line
  const total = ALIGN_LINE.reduce((n, w) => n + w.length + 2, 0);
  let acc = 0;
  const starts = ALIGN_LINE.map((w) => {
    const s = a + ((z - a) * acc) / total;
    acc += w.length + 2;
    return s;
  });
  const lit = starts.filter((s) => t >= s).length;
  return (
    <div style={{ position: "absolute", top: 420, left: 60, right: 60, opacity: o, transform: `translateY(${(1 - o) * 24}px)` }}>
      <Card style={{ padding: "40px 44px", display: "grid", gap: 34, justifyItems: "center" }}>
        <Chip text="Align plugin · free" o={ramp(t, b.start, b.start + 0.35)} size={36} />
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 20px", fontSize: 70, fontWeight: 700, lineHeight: 1.2 }}>
          {ALIGN_LINE.map((w, i) => {
            const on = i < lit;
            const glow = on ? Math.max(0, 1 - (t - starts[i]) / 0.6) : 0;
            return (
              <span key={i} style={{ color: on ? ACCENT : "rgba(255,255,255,.55)", textShadow: on ? `0 0 ${10 + 26 * glow}px rgba(255,211,110,${0.35 + 0.5 * glow})` : "none", transform: `translateY(${-6 * glow}px)`, display: "inline-block" }}>
                {w}
              </span>
            );
          })}
        </div>
        {/* the voice as a waveform; bars near the sung word stand out */}
        <svg width={860} height={130} viewBox="0 0 860 130">
          {Array.from({ length: 54 }, (_, i) => {
            const x = 8 + i * 16;
            const phase = (t - a) / (z - a);
            const near = Math.max(0, 1 - Math.abs(i / 53 - phase) * 7);
            const h = 18 + 80 * Math.abs(Math.sin(i * 1.7 + t * 3.1)) * (0.35 + 0.65 * near);
            return <rect key={i} x={x} y={65 - h / 2} width={9} height={h} rx={4.5} fill={near > 0.2 ? ACCENT : "#3a4260"} />;
          })}
        </svg>
      </Card>
    </div>
  );
};

const SCRIPTS = [
  { word: "japanese", label: "Japanese", text: JP_LINE.text, latin: JP_LINE.romaji, font: CJK },
  { word: "korean", label: "Korean", text: "별빛 아래 노래해", latin: "byeolbit arae noraehae", font: CJK },
  { word: "chinese", label: "Chinese", text: "星光下唱歌", latin: "xīng guāng xià chàng gē", font: CJK },
  { word: "russian", label: "Russian", text: "Под звёздами поём", latin: "Pod zvyozdami poyom", font: PROMO.font },
];

const ScriptsBeat: React.FC<{ t: number }> = ({ t }) => {
  const b = beat("scripts");
  const o = win(t, b.start, b.end - 0.2);
  const key = said("scripts", "hotkey");
  const press = win(t, key, key + 0.3, 0.06);
  return (
    <div style={{ position: "absolute", top: 330, left: 60, right: 60, opacity: o, display: "grid", gap: 26, justifyItems: "center" }}>
      <div style={{ transform: "scale(1.25)", transformOrigin: "top center", marginBottom: 20, opacity: ramp(t, key - 0.6, key - 0.3) }}>
        <KeyCombo combo="Ctrl+Alt+R" pressed={press} />
      </div>
      {SCRIPTS.map((s, i) => {
        const appear = ramp(t, said("scripts", s.word) - 0.1, said("scripts", s.word) + 0.25);
        const flip = ramp(t, key + 0.12 + i * 0.09, key + 0.42 + i * 0.09);
        return (
          <Card key={s.word} style={{ width: "100%", boxSizing: "border-box", padding: "22px 30px", display: "grid", gap: 6, opacity: appear, transform: `translateX(${(1 - appear) * 60}px)` }}>
            <div style={{ fontSize: 26, fontWeight: 700, color: PROMO.muted, letterSpacing: 1, textTransform: "uppercase" }}>{s.label}</div>
            <div style={{ position: "relative", height: 66 }}>
              <div style={{ position: "absolute", inset: 0, fontFamily: s.font, fontSize: 52, fontWeight: 600, opacity: 1 - flip, transform: `translateY(${-24 * flip}px)` }}>{s.text}</div>
              <div style={{ position: "absolute", inset: 0, fontSize: 50, fontWeight: 700, color: ACCENT, opacity: flip, transform: `translateY(${24 * (1 - flip)}px)` }}>{s.latin}</div>
            </div>
          </Card>
        );
      })}
    </div>
  );
};

const ExtrasBeat: React.FC<{ t: number }> = ({ t }) => {
  const b = beat("extras");
  const o = win(t, b.start, b.end - 0.2);
  const spot = said("extras", "spot");
  const pad = said("extras", "gamepad");
  const obs = said("extras", "obs");
  // two games take turns; the plate slides to each game's own place
  const PLACES = [
    [85, 14],
    [14, 132],
  ];
  const cycle = Math.max(0, t - spot) / 0.9;
  const game = Math.floor(cycle) % 2;
  const slide = cycle < 1 ? 1 : EASE(Math.min(1, (cycle % 1) / 0.35));
  const [fx, fy] = PLACES[1 - game];
  const [tx, ty] = PLACES[game];
  const px = fx + (tx - fx) * slide;
  const py = fy + (ty - fy) * slide;
  const tile = (o2: number, visual: React.ReactNode, title: string, sub: string) => (
    <Card style={{ width: "100%", boxSizing: "border-box", padding: 26, display: "flex", alignItems: "center", gap: 30, opacity: o2, transform: `translateY(${(1 - o2) * 30}px)` }}>
      {visual}
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ fontSize: 46, fontWeight: 800, lineHeight: 1.1 }}>{title}</div>
        <div style={{ fontSize: 28, color: PROMO.muted }}>{sub}</div>
      </div>
    </Card>
  );
  return (
    <div style={{ position: "absolute", top: 300, left: 50, right: 50, opacity: o, display: "grid", gap: 24 }}>
      {tile(ramp(t, spot - 0.15, spot + 0.25), <MiniScreen hue={game ? 140 : 0} plateX={px} plateY={py} />, "A spot per game", "place, size, layout")}
      {tile(ramp(t, pad - 0.15, pad + 0.25), <div style={{ width: 320, display: "flex", justifyContent: "center", flexShrink: 0 }}><Gamepad press={win(t, pad + 0.3, pad + 0.8, 0.08)} /></div>, "Gamepad buttons", "show, hide, nudge")}
      {tile(ramp(t, obs - 0.15, obs + 0.25), <MiniScreen hue={320} plateX={85} plateY={14} live />, "OBS browser source", "lyrics as a stream layer")}
    </div>
  );
};

const OutroBeat: React.FC<{ t: number }> = ({ t }) => {
  const b = beat("outro");
  const o = ramp(t, b.start - 0.1, b.start + 0.35);
  const sub = ramp(t, said("outro", "free") - 0.1, said("outro", "free") + 0.25);
  const gh = ramp(t, said("outro", "github") - 0.1, said("outro", "github") + 0.25);
  const ly = lyricAt(OUTRO_LINES, t - b.start - 0.3);
  return (
    <AbsoluteFill style={{ opacity: o }}>
      <div style={{ position: "absolute", top: 330, left: 0, right: 0, display: "grid", justifyItems: "center", gap: 26, transform: `scale(${0.92 + 0.08 * o})` }}>
        <Img src={staticFile("lyrichub-icon.svg")} style={{ width: 210, height: 210 }} />
        <div style={{ fontSize: 128, fontWeight: 800, letterSpacing: -3 }}>LyricHub</div>
        <div style={{ fontSize: 50, fontWeight: 600, color: PROMO.muted, opacity: sub }}>Free · Windows · Spotify</div>
        <div style={{ marginTop: 10, padding: "16px 30px", borderRadius: 18, background: ACCENT, color: PROMO.accentInk, fontSize: 40, fontWeight: 800, opacity: gh, transform: `scale(${0.9 + 0.1 * gh})` }}>
          github.com/HeiligerHoly/LyricHub
        </div>
      </div>
      <div style={{ position: "absolute", left: 540, top: 1000, transform: "translateX(-50%) scale(1.3)", transformOrigin: "top center", opacity: ramp(t, b.start + 0.2, b.start + 0.6) }}>
        <Overlay song={SONG_B} accent={SONG_B.accent} {...ly} />
      </div>
    </AbsoluteFill>
  );
};

// ---- The whole short ----

export const Short: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const dim = 0.6 * ramp(t, beat("align").start - 0.2, beat("align").start + 0.3);
  const endSec = durationInFrames / fps;
  const music = (f: number) => {
    const s = f / fps;
    const underVo = interpolate(s, [timing.durationSec, timing.durationSec + 0.6], [SHORT_MUSIC.underVo, SHORT_MUSIC.volume], clamp);
    return underVo * interpolate(s, [0, 0.15], [0, 1], clamp) * interpolate(s, [endSec - 1.2, endSec], [1, 0], clamp);
  };
  return (
    <FontGate>
      <AbsoluteFill style={{ background: PROMO.bg, fontFamily: PROMO.font, color: PROMO.text, overflow: "hidden" }}>
        <GameScene dim={dim} />
        <TopOverlay t={t} />
        <KaraokeBeat t={t} />
        <ClickBeat t={t} />
        <AlignBeat t={t} />
        <ScriptsBeat t={t} />
        <ExtrasBeat t={t} />
        <OutroBeat t={t} />
        <Captions t={t} />
        <Audio src={staticFile(SHORT_AUDIO)} />
        <Audio src={staticFile(SHORT_MUSIC.file)} trimBefore={Math.round(SHORT_MUSIC.fromSec * fps)} volume={music} />
      </AbsoluteFill>
    </FontGate>
  );
};
