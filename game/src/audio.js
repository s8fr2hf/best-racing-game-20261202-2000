// Synthesised sound only: a WebAudio engine hum that follows the car's speed, a
// skid hiss, countdown beeps and a finish fanfare. No audio files, no network.
// The context is created on the first gesture, so a silent screenshot never
// has to hear it, and every call is safe before that.
export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;
  let fanfarePlayed = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);

      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 82;
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();

      const noiseLength = context.sampleRate;
      const buffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 0.8;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function beep(frequency, seconds, when = 0, type = 'sine', volume = 0.35) {
    if (!ensure()) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      const start = context.currentTime + when;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + seconds + 0.05);
    } catch {
      // Sound is garnish: a failed beep never stops the race.
    }
  }

  return {
    ensure,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** The engine follows speed 0..1 and the throttle; silence when parked. */
    setEngine(speed01, throttle) {
      if (!context || !engineOsc) return;
      const target = throttle > 0 || speed01 > 0.02 ? 0.055 + speed01 * 0.075 : 0;
      const now = context.currentTime;
      engineGain.gain.setTargetAtTime(target, now, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + speed01 * 190 + throttle * 22, now, 0.06);
      engineOsc2.frequency.setTargetAtTime(78 + speed01 * 285 + throttle * 33, now, 0.06);
      engineFilter.frequency.setTargetAtTime(600 + speed01 * 1800, now, 0.1);
    },
    /** Skid hiss while the tyres slide; off-track rumble is a low throb. */
    setSkid(amount, offTrack) {
      if (!context || !skidGain) return;
      const target = Math.max(amount * 0.14, offTrack ? 0.05 : 0);
      skidGain.gain.setTargetAtTime(target, context.currentTime, 0.05);
      skidFilter.frequency.setTargetAtTime(offTrack ? 220 : 900, context.currentTime, 0.1);
    },
    countBeep(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 'sine', 0.4);
    },
    bump(strength) {
      beep(70 + strength * 40, 0.12, 0, 'triangle', 0.25);
    },
    lapBeep() {
      beep(660, 0.12);
      beep(990, 0.2, 0.12);
    },
    finishFanfare() {
      if (fanfarePlayed) return;
      fanfarePlayed = true;
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, i) => beep(note, 0.35, i * 0.13, 'triangle', 0.3));
    },
    resetFanfare() {
      fanfarePlayed = false;
    },
  };
}
