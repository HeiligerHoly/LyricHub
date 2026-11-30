// Voice-over for the Shorts trailer from ElevenLabs, with word times for the captions.
//   node scripts/short-vo.ts --env <path to .env> --voices
//       lists the account's character quota and its voices
//   node scripts/short-vo.ts --env <path to .env> --voice <voice id> [--model <model id>] [--out <name>]
//       writes public/short/voiceover.mp3 (or public/short/<name>.mp3 for a trial take) and, for
//       the real one, src/data/short-timing.json; then checks the take with speech-to-text
//   node scripts/short-vo.ts --env <path to .env> --check <mp3 in public/short/>
//       only the speech-to-text check of an existing take
// The key is read from ELEVENLABS_API_KEY in the given .env file (or the environment) and is
// never printed. Audio tags in square brackets (v3, v4) are sent along but left out of the words.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SHORT_AUDIO, SHORT_BEATS, spoken, type ShortTiming } from "../src/data/short.ts";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

function apiKey(): string {
  const envFile = opt("--env");
  if (envFile) {
    for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.*?)\s*$/);
      if (m && m[1]) return m[1].replace(/^["']|["']$/g, "");
    }
  }
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY not found");
  return key;
}

const API = "https://api.elevenlabs.io/v1";
const key = apiKey();
const headers = { "xi-api-key": key, "Content-Type": "application/json" };

async function get(path: string) {
  const r = await fetch(`${API}${path}`, { headers });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
const isTag = (w: string) => /^\[[^\]]*\][.,?!:]*$/.test(w);

/** Speech-to-text of a take, compared word by word with the script (tags left out). */
async function check(audio: Buffer): Promise<boolean> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: "audio/mpeg" }), "take.mp3");
  form.append("model_id", "scribe_v1");
  form.append("language_code", "en");
  const r = await fetch(`${API}/speech-to-text`, { method: "POST", headers: { "xi-api-key": key }, body: form });
  if (!r.ok) throw new Error(`speech-to-text: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  const res = await r.json();
  const heard = (res.words as { text: string; type: string }[]).filter((w) => w.type === "word").map((w) => norm(w.text)).filter(Boolean);
  const want = SHORT_BEATS.flatMap((b) => spoken(b.vo)).map(norm).filter(Boolean);
  // longest common subsequence, then list what is missing or extra
  const n = want.length;
  const m = heard.length;
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = want[i] === heard[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const diff: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && want[i] === heard[j]) {
      i++;
      j++;
    } else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) diff.push(`+${heard[j++]}`);
    else diff.push(`-${want[i++]}`);
  }
  const events = (res.words as { text: string; type: string }[]).filter((w) => w.type === "audio_event").map((w) => w.text);
  console.log(`speech-to-text: ${L[0][0]} of ${n} script words heard in order${diff.length ? `; differences: ${diff.join(" ")}` : ""}`);
  if (events.length) console.log(`  audio events heard: ${events.join(", ")}`);
  return diff.length === 0;
}

if (args.includes("--voices")) {
  const sub = await get("/user/subscription");
  console.log(`tier ${sub.tier}: ${sub.character_count} of ${sub.character_limit} characters used`);
  const { voices } = await get("/voices");
  for (const v of voices) {
    const l = v.labels ?? {};
    console.log([v.voice_id, v.name, v.category, l.gender, l.age, l.accent, l.use_case ?? l.description].filter(Boolean).join(" | "));
  }
  process.exit(0);
}

const checkOnly = opt("--check");
if (checkOnly) {
  process.exit((await check(readFileSync(join(here, "..", "public", "short", checkOnly)))) ? 0 : 1);
}

const voice = opt("--voice");
if (!voice) throw new Error("--voice <id> is missing");
const model = opt("--model") ?? "eleven_multilingual_v2";
const trial = opt("--out");
const text = SHORT_BEATS.map((b) => b.vo).join(" ");
// v3 and v4 read the audio tags; they take fewer settings than the older models
const expressive = /^eleven_v[34]/.test(model);
const voiceSettings = expressive
  ? { stability: 0.3, similarity_boost: 0.75, style: 0.6, use_speaker_boost: true }
  : { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 1.05 };

const r = await fetch(`${API}/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_128`, {
  method: "POST",
  headers,
  body: JSON.stringify({ text: expressive ? text : text.replace(/\[[^\]]*\]\s*/g, ""), model_id: model, voice_settings: voiceSettings }),
});
if (!r.ok) throw new Error(`text-to-speech: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
const res = await r.json();
const a = res.alignment as { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] };
const audio = Buffer.from(res.audio_base64, "base64");

// Characters to words: a word runs from its first to its last non-space character. Audio tags,
// if the alignment carries them at all, are dropped.
const words: ShortTiming["words"] = [];
let cur: { text: string; start: number; end: number } | null = null;
const push = () => {
  if (cur && !isTag(cur.text)) words.push(cur);
  cur = null;
};
a.characters.forEach((c, i) => {
  if (/\s/.test(c)) return push();
  const s = a.character_start_times_seconds[i];
  const e = a.character_end_times_seconds[i];
  if (cur) {
    cur.text += c;
    cur.end = e;
  } else cur = { text: c, start: s, end: e };
});
push();

// Sentences to beats, by counting the spoken words of each sentence.
const beats: ShortTiming["beats"] = [];
let w = 0;
for (const b of SHORT_BEATS) {
  const n = spoken(b.vo).length;
  const slice = words.slice(w, w + n);
  if (slice.length !== n) throw new Error(`alignment has fewer words than the script at "${b.id}"`);
  beats.push({ start: slice[0].start, end: slice[n - 1].end });
  w += n;
}
if (w !== words.length) throw new Error(`alignment has ${words.length} words, the script ${w}`);

const durationSec = a.character_end_times_seconds[a.character_end_times_seconds.length - 1];
const audioPath = join(here, "..", "public", trial ? `short/${trial}.mp3` : SHORT_AUDIO);
mkdirSync(dirname(audioPath), { recursive: true });
writeFileSync(audioPath, audio);
const timing: ShortTiming = { durationSec, words, beats };
writeFileSync(join(here, "..", trial ? `public/short/${trial}.json` : "src/data/short-timing.json"), JSON.stringify(timing, null, 1) + "\n");
console.log(`${model}: ${durationSec.toFixed(2)} s, ${words.length} words -> ${audioPath.split(/[\\/]/).slice(-2).join("/")}; beats:`);
SHORT_BEATS.forEach((b, i) => console.log(`  ${b.id.padEnd(14)} ${beats[i].start.toFixed(2)} – ${beats[i].end.toFixed(2)}`));
await check(audio);
