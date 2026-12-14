'use strict';
/* audio.js — fully synthesized WebAudio: soft aurora pad music + battle SFX.
   No audio files, no network. Starts on first user gesture; M mutes. */

let audioCtx = null, masterGain = null, musicTimer = null, soundOn = true, chordStep = 0;

function ensureAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = soundOn ? 0.5 : 0;
  masterGain.connect(audioCtx.destination);
  startAuroraMusic();
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + (delay || 0);
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol || 0.15, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(masterGain);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, vol, lowpass) {
  if (!audioCtx) return;
  const len = Math.floor(audioCtx.sampleRate * dur);
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = lowpass || 1200;
  const gain = audioCtx.createGain(); gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(masterGain);
  src.start();
}
function sfx(name) {
  if (!audioCtx || !soundOn) return;
  if (name === 'select') tone(660, 0.08, 'triangle', 0.1);
  else if (name === 'move') { tone(392, 0.1, 'triangle', 0.08); tone(523, 0.12, 'triangle', 0.08, null, 0.07); }
  else if (name === 'swing') noiseBurst(0.14, 0.16, 2600);
  else if (name === 'shoot') { tone(1180, 0.16, 'sawtooth', 0.05, 320); noiseBurst(0.08, 0.08, 4000); }
  else if (name === 'miss') tone(880, 0.18, 'sine', 0.09, 440);
  else if (name === 'heal') { tone(523, 0.25, 'sine', 0.1); tone(659, 0.3, 'sine', 0.1, null, 0.1); tone(784, 0.4, 'sine', 0.1, null, 0.2); }
  else if (name === 'boom') { noiseBurst(0.5, 0.4, 500); tone(90, 0.5, 'sine', 0.3, 40); }
  else if (name === 'defeat') { tone(330, 0.3, 'triangle', 0.14, 110); noiseBurst(0.25, 0.12, 900); }
  else if (name === 'undo') tone(523, 0.12, 'triangle', 0.09, 392);
  else if (name === 'victory') [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.45, 'triangle', 0.14, null, i * 0.14));
  else if (name === 'turn') tone(784, 0.09, 'triangle', 0.07);
}
const AURORA_CHORDS = [
  [261.6, 329.6, 392.0, 493.9],   // Cmaj7
  [220.0, 261.6, 329.6, 392.0],   // Am7
  [174.6, 220.0, 261.6, 329.6],   // Fmaj7
  [196.0, 246.9, 293.7, 392.0],   // G
];
function startAuroraMusic() {
  if (musicTimer) return;
  const playChord = () => {
    if (soundOn && audioCtx) {
      const chord = AURORA_CHORDS[chordStep % AURORA_CHORDS.length];
      chordStep += 1;
      chord.forEach((freq, i) => tone(freq, 3.6, 'sine', 0.028, null, i * 0.22));
      tone(chord[0] / 2, 3.6, 'triangle', 0.035);
    }
  };
  playChord();
  musicTimer = setInterval(playChord, 3600);
}
function soundIsOn() { return soundOn; }
function toggleSound() {
  soundOn = !soundOn;
  if (masterGain) masterGain.gain.value = soundOn ? 0.5 : 0;
  return soundOn;
}
