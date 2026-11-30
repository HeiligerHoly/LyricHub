// The YouTube Shorts trailer: 1080x1920, one voice-over sentence per beat. The voice-over comes
// from ElevenLabs (scripts/short-vo.ts) with per-character times; the beats and the captions
// follow those times (src/data/short-timing.json). Plain data only, so Node can import it.

export const SHORT_FPS = 60;
export const SHORT_WIDTH = 1080;
export const SHORT_HEIGHT = 1920;

/**
 * One sentence each; the visuals of beat i run while sentence i is spoken. Words in square
 * brackets are ElevenLabs audio tags (v3 and v4): they set the delivery and are not spoken, so
 * captions and word counts leave them out (`spoken`).
 */
export const SHORT_BEATS = [
  { id: "hook", vo: "[excited] Gaming with Spotify on? Get the lyrics right on top of your game!" },
  { id: "karaoke", vo: "[enthusiastic] LyricHub is a karaoke overlay: synced lyrics that fill in as they're sung." },
  { id: "click-through", vo: "[confident] It stays on top, and every click goes straight through to your game." },
  { id: "align", vo: "[impressed] Add the free Align plugin, and every word lights up with the voice." },
  { id: "scripts", vo: "[curious] Japanese, Korean, Chinese or Russian? [excited] One hotkey turns them into Latin letters." },
  { id: "extras", vo: "[playful] Plus a spot per game, gamepad buttons, and an OBS source for your stream." },
  { id: "outro", vo: "[cheerfully] LyricHub. Free for Windows, on GitHub!" },
] as const;

/** The spoken words of a sentence, without its audio tags. */
export const spoken = (vo: string): string[] => vo.replace(/\[[^\]]*\]/g, " ").split(/\s+/).filter(Boolean);

export const SHORT_AUDIO = "short/voiceover.mp3";
/** Seconds of picture after the last word: the logo stays a moment. */
export const SHORT_TAIL_SEC = 1.8;
/**
 * Background music, from `public/` (ignored by git), starting `fromSec` into the file: where the
 * track plays in full. The levels are without and with the voice speaking (linear gain). The
 * ElevenLabs voice sits at about -24 dBFS RMS, both tracks in full at about -12: under the voice
 * the music needs about 0.07 to stay 10 dB below it, and alone about 0.25 to match the speech.
 * - "BIG SHOT" (Toby Fox, DELTARUNE Chapter 2 soundtrack), the user's file, from its drop. Not
 *   licensed for this use: expect a Content ID claim on YouTube.
 * - "Under the Streetlights" (Pixabay), as in the long promo: { file:
 *   "music/01-under-the-streetlights-melodyayresgriffiths.mp3", fromSec: 36, volume: 0.28, underVo: 0.08 }
 */
export const SHORT_MUSIC = { file: "short/bigshot.mp3", fromSec: 13.72, volume: 0.25, underVo: 0.07 };

export type ShortTiming = {
  durationSec: number;
  words: { text: string; start: number; end: number }[];
  /** Start and end of each sentence of SHORT_BEATS, in seconds of the voice-over. */
  beats: { start: number; end: number }[];
};
