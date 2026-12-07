export type AudioFeatures = {
  durationMs: number;
  sampleRate: number;
  sampleCount: number;
  rms: number;
  peak: number;
  zeroCrossingRate: number;
  spectralCentroid: number;
  spectralFlatness: number;
  dynamicRangeDb: number;
  silenceRatio: number;
  highFreqRatio: number;
  clippedRatio: number;
};

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function spectrumForFrame(frame: Float32Array, sampleRate: number) {
  const n = frame.length;
  const magnitudes = new Float32Array(n / 2);
  let weighted = 0;
  let total = 0;
  let geometric = 0;
  for (let k = 0; k < magnitudes.length; k += 1) {
    let real = 0;
    let imaginary = 0;
    for (let i = 0; i < n; i += 1) {
      const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
      const angle = (2 * Math.PI * k * i) / n;
      const sample = frame[i] * window;
      real += sample * Math.cos(angle);
      imaginary -= sample * Math.sin(angle);
    }
    const magnitude = Math.sqrt(real * real + imaginary * imaginary) + 1e-8;
    magnitudes[k] = magnitude;
    const frequency = (k * sampleRate) / n;
    total += magnitude;
    weighted += frequency * magnitude;
    geometric += Math.log(magnitude);
  }
  const arithmetic = total / magnitudes.length;
  const flatness = Math.exp(geometric / magnitudes.length) / Math.max(arithmetic, 1e-8);
  let high = 0;
  for (let k = Math.floor(magnitudes.length * 0.58); k < magnitudes.length; k += 1) high += magnitudes[k];
  return { centroid: weighted / Math.max(total, 1e-8), flatness: clamp(flatness), highRatio: high / Math.max(total, 1e-8) };
}

export async function extractAudioFeatures(blob: Blob): Promise<AudioFeatures> {
  const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) throw new Error("This browser does not support Web Audio analysis.");
  const context = new AudioContextCtor();
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    if (!buffer.length || !buffer.duration) throw new Error("The audio file appears to be empty.");
    const channelCount = buffer.numberOfChannels;
    const length = buffer.length;
    const channels = Array.from({ length: channelCount }, (_, channel) => buffer.getChannelData(channel));
    const mono = new Float32Array(length);
    for (let i = 0; i < length; i += 1) {
      let sum = 0;
      for (const channel of channels) sum += channel[i] ?? 0;
      mono[i] = sum / channelCount;
    }

    const frameSize = Math.max(256, Math.min(4096, 1 << Math.round(Math.log2(buffer.sampleRate / 18))));
    const hop = Math.max(128, Math.floor(frameSize / 2));
    const frames: Array<{ rms: number; peak: number; zero: number; spectrum: ReturnType<typeof spectrumForFrame> }> = [];
    let sumSquares = 0;
    let peak = 0;
    let crossings = 0;
    let clipped = 0;
    const frameRms: number[] = [];
    for (let start = 0; start + frameSize <= mono.length; start += hop) {
      const frame = mono.slice(start, start + frameSize);
      let squares = 0;
      let framePeak = 0;
      let frameCrossings = 0;
      for (let i = 0; i < frame.length; i += 1) {
        const value = frame[i];
        const abs = Math.abs(value);
        squares += value * value;
        framePeak = Math.max(framePeak, abs);
        if (abs > 0.985) clipped += 1;
        if (i > 0 && ((frame[i - 1] < 0 && value >= 0) || (frame[i - 1] >= 0 && value < 0))) frameCrossings += 1;
      }
      const frameRmsValue = Math.sqrt(squares / frame.length);
      frameRms.push(frameRmsValue);
      sumSquares += squares;
      peak = Math.max(peak, framePeak);
      crossings += frameCrossings;
      frames.push({ rms: frameRmsValue, peak: framePeak, zero: frameCrossings / frame.length, spectrum: spectrumForFrame(frame, buffer.sampleRate) });
    }
    if (!frames.length) throw new Error("The recording is too short to analyze. Use at least half a second of audio.");

    const rms = Math.sqrt(sumSquares / (frames.length * frameSize));
    const sortedRms = [...frameRms].sort((a, b) => a - b);
    const low = sortedRms[Math.floor(sortedRms.length * 0.1)] ?? 0.0001;
    const high = sortedRms[Math.floor(sortedRms.length * 0.9)] ?? rms;
    const dynamicRangeDb = 20 * Math.log10((high + 1e-5) / (low + 1e-5));
    const silenceRatio = frameRms.filter(value => value < Math.max(0.008, rms * 0.16)).length / frameRms.length;
    const centroid = frames.reduce((sum, frame) => sum + frame.spectrum.centroid, 0) / frames.length;
    const flatness = frames.reduce((sum, frame) => sum + frame.spectrum.flatness, 0) / frames.length;
    const highRatio = frames.reduce((sum, frame) => sum + frame.spectrum.highRatio, 0) / frames.length;
    const zeroCrossingRate = frames.reduce((sum, frame) => sum + frame.zero, 0) / frames.length;

    return {
      durationMs: Math.round(buffer.duration * 1000),
      sampleRate: buffer.sampleRate,
      sampleCount: length,
      rms,
      peak,
      zeroCrossingRate,
      spectralCentroid: centroid,
      spectralFlatness: flatness,
      dynamicRangeDb,
      silenceRatio,
      highFreqRatio: highRatio,
      clippedRatio: clipped / Math.max(1, frames.length * frameSize),
    };
  } finally {
    await context.close();
  }
}

export function createDemoFeatures(kind: "human" | "synthetic"): AudioFeatures {
  if (kind === "human") return {
    durationMs: 6400, sampleRate: 44100, sampleCount: 282240, rms: 0.12, peak: 0.72,
    zeroCrossingRate: 0.075, spectralCentroid: 1650, spectralFlatness: 0.19, dynamicRangeDb: 17.4,
    silenceRatio: 0.14, highFreqRatio: 0.24, clippedRatio: 0.001,
  };
  return {
    durationMs: 5200, sampleRate: 44100, sampleCount: 229320, rms: 0.15, peak: 0.44,
    zeroCrossingRate: 0.035, spectralCentroid: 3120, spectralFlatness: 0.025, dynamicRangeDb: 6.4,
    silenceRatio: 0.018, highFreqRatio: 0.52, clippedRatio: 0.004,
  };
}
