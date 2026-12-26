// Check one finished film, from the file itself plus the take's own frame list.
//   checkClip(file, { play: seconds of play, takes: [take dirs' frames as {hashes}], ... }) → { ok, fails, ... }
import { execFileSync, spawnSync } from "node:child_process";
export function probe(file) {
  const j = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }));
  const v = j.streams.find(s => s.codec_type === "video"), a = j.streams.find(s => s.codec_type === "audio");
  return { w: v.width, h: v.height, codec: v.codec_name, rate: v.r_frame_rate, frames: +v.nb_read_frames, dur: +(+j.format.duration).toFixed(3), mbps: +(j.format.bit_rate / 1e6).toFixed(2), bytes: +j.format.size, audio: !!a };
}
/* different frames per whole second of play, from the lossless pictures' hashes (exact) */
export function perSecond(hashes) {
  const per = [];
  hashes.forEach((h, k) => { const s = Math.floor(k / 60); per[s] ??= new Set(); per[s].add(h); });
  return per.map(s => s.size).slice(0, Math.floor(hashes.length / 60));
}
/* the same count from the finished mp4: a frame is new when some pixel moved by `diff` or more */
export function perSecondMp4(file, playFrames, diff = 40) {
  const o = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-map", "0:v:0", "-vf", "tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 28 });
  const isNew = [true, ...[...o.matchAll(/YMAX=(\d+)/g)].map(m => +m[1] >= diff)], per = [];
  for (let k = 0; k < Math.floor(playFrames / 60) * 60; k++) per[Math.floor(k / 60)] = (per[Math.floor(k / 60)] || 0) + (isNew[k] ? 1 : 0);
  return per;
}
/* sharpness: mean |Laplacian| of the grey picture at 1080×1920, to compare with the laptop's film of the same frame */
export function sharpness(file, t) {
  const w = 1080, h = 1920, g = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 24 });
  let s = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; s += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]); }
  return +(s / ((w - 2) * (h - 2))).toFixed(2);
}
export function checkClip(file, { hashes, frames, eventsOK, eventsNote }) {
  const p = probe(file), fails = [];
  if (p.w !== 1080 || p.h !== 1920) fails.push(`size ${p.w}x${p.h}`);
  if (p.rate !== "60/1") fails.push(`frame rate ${p.rate}`);
  if (p.codec !== "h264") fails.push(`codec ${p.codec}`);
  if (p.frames !== frames) fails.push(`${p.frames} frames, planned ${frames}`);
  if (!p.audio) fails.push("no sound");
  else {
    const m = String(spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "volumedetect", "-vn", "-f", "null", "-"], { encoding: "utf8" }).stderr).match(/mean_volume:\s*(-?[\d.]+)/);
    p.meanDb = m ? +m[1] : null; if (p.meanDb === null || p.meanDb <= -40) fails.push(`silent (${p.meanDb} dB)`);
  }
  const src = perSecond(hashes), mp4 = perSecondMp4(file, hashes.length);
  if (src.some(n => n !== 60)) fails.push(`source pictures: a second of play has ${Math.min(...src)} different frames of 60`);
  if (mp4.some(n => n < 58)) fails.push(`mp4: a second of play has only ${Math.min(...mp4)} visibly new frames of 60`);
  if (!eventsOK) fails.push(`events: ${eventsNote || "differ from the script"}`);
  return { ok: !fails.length, fails, ...p, differentPerSecond: src, newPerSecondInMp4: mp4, events: eventsOK ? "exact" : "DIFFERENT", sharpness: [0.5, 2.5, 5].map(t => sharpness(file, t)) };
}
