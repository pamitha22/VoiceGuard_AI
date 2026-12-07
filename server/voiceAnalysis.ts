export type VoiceFeatures = {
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

export type VoiceSource = "live" | "upload" | "demo";

export type VoiceReport = {
  id: string;
  createdAt: string;
  source: VoiceSource;
  fileName?: string;
  authenticity: string;
  aiProbability: number;
  humanProbability: number;
  confidence: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  scamRisk: "CLEAR" | "WATCH" | "HIGH";
  scamIndicators: string[];
  suspicious: string[];
  explanation: string;
  safetyAction: string;
  transcript?: string;
  features: VoiceFeatures;
  modelMode: "heuristic-fallback";
};

const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 10) / 10;

function detectScamIndicators(transcript = "") {
  const text = transcript.toLowerCase();
  const checks: Array<[RegExp, string]> = [
    [/\b(otp|one[- ]time password|verification code)\b/, "OTP or verification-code request"],
    [/\b(upi\s*(pin|password)|mpin)\b/, "UPI PIN or banking credential request"],
    [/(urgent|immediately|right now|within \d+ minutes).{0,80}(transfer|send|pay|deposit|money)/, "Urgent money-transfer pressure"],
    [/(bank|reserve bank|police|income tax|customs).{0,90}(call|speaking|officer|account)/, "Possible institution impersonation"],
    [/(arrest|legal action|account.{0,20}(freeze|blocked)|police.{0,20}(case|complaint))/, "Threat or fear-based manipulation"],
  ];
  return checks.filter(([pattern]) => pattern.test(text)).map(([, label]) => label);
}

export function analyzeVoiceFeatures(input: {
  source: VoiceSource;
  fileName?: string;
  features: VoiceFeatures;
  transcript?: string;
  id?: string;
  demoLabel?: string;
}): VoiceReport {
  const features = input.features;
  const suspicious: string[] = [];

  const cleanSignal = clamp((0.14 - features.spectralFlatness) * 150, 0, 20);
  const compressedSignal = clamp((11 - features.dynamicRangeDb) * 2.2, 0, 22);
  const continuousSignal = clamp((0.08 - features.silenceRatio) * 120, 0, 11);
  const extremeSpectrumSignal = clamp(Math.abs(features.spectralCentroid - 1850) / 1850 * 22, 0, 22);
  const highFrequencySignal = clamp((features.highFreqRatio - 0.38) * 28, 0, 10);
  const clippingSignal = clamp(features.clippedRatio * 300, 0, 8);
  const shortSampleSignal = features.durationMs < 1600 ? 5 : 0;

  const aiProbability = Math.round(clamp(
    25 + cleanSignal + compressedSignal + continuousSignal + extremeSpectrumSignal + highFrequencySignal + clippingSignal + shortSampleSignal,
    8,
    94,
  ));
  const humanProbability = 100 - aiProbability;
  const confidence = Math.max(aiProbability, humanProbability);
  const indicators = detectScamIndicators(input.transcript);

  if (features.spectralFlatness < 0.06) suspicious.push("Very clean spectral texture; limited background variation");
  if (features.dynamicRangeDb < 8) suspicious.push("Low loudness dynamics; possible compression or generated delivery");
  if (features.silenceRatio < 0.04) suspicious.push("Continuous speech bed with few natural pauses");
  if (features.highFreqRatio > 0.45) suspicious.push("Elevated high-frequency energy or encoding artifacts");
  if (features.clippedRatio > 0.02) suspicious.push("Clipping detected; recording quality may affect interpretation");
  if (features.durationMs < 1600) suspicious.push("Short sample; confidence is limited by available evidence");
  if (!suspicious.length) suspicious.push("No strong acoustic anomaly surfaced in the available sample");

  let authenticity = "Inconclusive / needs review";
  if (aiProbability >= 68) authenticity = "Likely AI-generated or manipulated";
  if (aiProbability <= 35) authenticity = "Likely human voice";
  if (aiProbability >= 78 && features.dynamicRangeDb < 9) authenticity = "High synthetic-signal pattern";

  const voiceRisk = aiProbability >= 68 ? "HIGH" : aiProbability >= 48 ? "MEDIUM" : "LOW";
  const scamRisk = indicators.length >= 2 ? "HIGH" : indicators.length === 1 ? "WATCH" : "CLEAR";
  const riskLevel = scamRisk === "HIGH" || voiceRisk === "HIGH" ? "HIGH" : scamRisk === "WATCH" || voiceRisk === "MEDIUM" ? "MEDIUM" : "LOW";

  let explanation = `The heuristic fallback reviewed ${Math.max(1, Math.round(features.durationMs / 1000))} seconds of audio using acoustic signals including spectral shape, loudness dynamics, pauses, and clipping. `;
  if (aiProbability >= 68) explanation += "The combination of unusually clean or compressed characteristics is more consistent with synthetic or heavily processed audio than with a typical natural recording.";
  else if (aiProbability <= 35) explanation += "The recording contains enough variation and natural pause behavior to lean human, although an audio-only heuristic cannot prove provenance.";
  else explanation += "The signals are mixed or the sample is short, so the result remains inconclusive rather than claiming a confident origin.";
  if (indicators.length) explanation += ` Separately, the supplied transcript contains ${indicators.length} scam-related indicator${indicators.length === 1 ? "" : "s"}.`;

  let safetyAction = "No immediate scam-content indicator was supplied. Continue normal verification and do not rely on voice alone.";
  if (riskLevel === "HIGH") safetyAction = "Pause the conversation. Do not share OTPs, UPI PINs, passwords, or money. Call the institution back using a trusted official number.";
  else if (riskLevel === "MEDIUM") safetyAction = "Treat the caller as unverified. Independently confirm identity and request details through a second channel before acting.";

  return {
    id: input.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    source: input.source,
    fileName: input.fileName,
    authenticity,
    aiProbability,
    humanProbability,
    confidence,
    riskLevel,
    scamRisk,
    scamIndicators: indicators,
    suspicious,
    explanation,
    safetyAction,
    transcript: input.transcript,
    features,
    modelMode: "heuristic-fallback",
  };
}
