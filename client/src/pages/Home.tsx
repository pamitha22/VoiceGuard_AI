import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  AudioLines,
  BarChart3,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileAudio,
  FileCheck2,
  History,
  Info,
  LockKeyhole,
  Menu,
  Mic,
  Pause,
  Play,
  Radio,
  RefreshCw,
  ScanLine,
  Shield,
  ShieldCheck,
  Sparkles,
  Upload,
  Waves,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { createDemoFeatures, extractAudioFeatures, type AudioFeatures } from "@/lib/audioAnalysis";

type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
type ScamRisk = "CLEAR" | "WATCH" | "HIGH";

type Report = {
  id: string;
  createdAt: string;
  source: "live" | "upload" | "demo";
  fileName?: string;
  authenticity: string;
  aiProbability: number;
  humanProbability: number;
  confidence: number;
  riskLevel: RiskLevel;
  scamRisk: ScamRisk;
  scamIndicators: string[];
  suspicious: string[];
  explanation: string;
  safetyAction: string;
  transcript?: string;
  features: AudioFeatures;
  modelMode: string;
};

const CACHE_KEY = "voiceguard-history-v1";

function readCachedReports(): Report[] {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeCachedReports(reports: Report[]) {
  try { window.localStorage.setItem(CACHE_KEY, JSON.stringify(reports.slice(0, 50))); } catch { /* private mode */ }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function formatDuration(milliseconds: number) {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function RiskPill({ level }: { level: RiskLevel }) {
  return <span className={cn("risk-pill", level.toLowerCase())}><span className="risk-dot" />{level} RISK</span>;
}

function SourceLabel({ source }: { source: Report["source"] }) {
  return <span className="source-label"><span className="source-dot" />{source === "live" ? "LIVE CAPTURE" : source === "upload" ? "FILE UPLOAD" : "SIMULATED CASE"}</span>;
}

function BrandMark() {
  return <div className="brand-mark" aria-hidden="true"><ShieldCheck size={17} strokeWidth={2.2} /><span /></div>;
}

function Sidebar({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/", label: "Command center", icon: BarChart3 },
    { href: "/live", label: "Live detection", icon: Radio },
    { href: "/scanner", label: "Audio scanner", icon: ScanLine },
    { href: "/report", label: "Analysis report", icon: FileCheck2 },
    { href: "/history", label: "Detection history", icon: History },
  ];
  return <>
    <button className="mobile-menu" onClick={() => setOpen(value => !value)} aria-label="Toggle navigation"><Menu size={20} /></button>
    <aside className={cn("sidebar", open && "sidebar-open")}>
      <div className="brand-lockup"><BrandMark /><div><strong>VOICEGUARD</strong><small>AI SECURITY LAYER</small></div></div>
      <div className="rail-status"><span className="pulse-dot" />SYSTEM ONLINE<span className="status-signal">●</span></div>
      <nav className="side-nav" aria-label="Primary navigation">
        <p className="nav-kicker">OPERATIONS</p>
        {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} className={cn("nav-link", path === href && "active")}><Icon size={17} /><span>{label}</span>{path === href && <ChevronRight size={14} className="nav-chevron" />}</Link>)}
        <p className="nav-kicker nav-kicker-spaced">REFERENCE</p>
        <Link href="/about" onClick={() => setOpen(false)} className={cn("nav-link", path === "/about" && "active")}><CircleHelp size={17} /><span>About the model</span>{path === "/about" && <ChevronRight size={14} className="nav-chevron" />}</Link>
      </nav>
      <div className="sidebar-bottom">
        <div className="mini-protection"><LockKeyhole size={16} /><div><strong>Protected workspace</strong><span>Local-first analysis</span></div></div>
        <div className="version-row"><span>VG / 1.0.0-MVP</span><span>UTC+05:30</span></div>
      </div>
    </aside>
  </>;
}

function Topbar({ path, reports }: { path: string; reports: Report[] }) {
  const section = path === "/" ? "Command center" : path === "/live" ? "Live detection" : path === "/scanner" ? "Audio scanner" : path === "/report" ? "Analysis report" : path === "/history" ? "Detection history" : "About the model";
  return <header className="topbar"><div className="breadcrumb"><span>VOICEGUARD AI</span><ChevronRight size={13} /><strong>{section}</strong></div><div className="topbar-right"><div className="telemetry"><span className="pulse-dot" />TELEMETRY <b>STABLE</b></div><div className="topbar-divider" /><span className="topbar-count">{reports.length.toString().padStart(2, "0")} SCANS LOGGED</span></div></header>;
}

function Waveform({ active = false, muted = false }: { active?: boolean; muted?: boolean }) {
  return <div className={cn("waveform", active && "waveform-live", muted && "waveform-muted")} aria-label={active ? "Live waveform" : "Audio waveform"}>{Array.from({ length: 42 }, (_, index) => <i key={index} style={{ height: `${muted ? 12 + ((index * 13) % 12) : 18 + ((index * 37) % 48)}%`, animationDelay: `${(index % 8) * 80}ms` }} />)}</div>;
}

function StatCard({ label, value, detail, tone = "cyan", icon: Icon }: { label: string; value: string; detail: string; tone?: string; icon: typeof Activity }) {
  return <div className="stat-card"><div className={cn("stat-icon", tone)}><Icon size={17} /></div><div><p>{label}</p><strong>{value}</strong><span>{detail}</span></div></div>;
}

function CommandCenter({ reports, onDemo, onNavigate }: { reports: Report[]; onDemo: (kind: "human" | "synthetic") => void; onNavigate: (path: string) => void }) {
  const highRisk = reports.filter(report => report.riskLevel === "HIGH").length;
  const avgAuthenticity = reports.length ? Math.round(reports.reduce((sum, report) => sum + report.humanProbability, 0) / reports.length) : 0;
  return <>
    <section className="hero-panel">
      <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-mark" />LIVE SIGNAL / COMMAND CENTER</div><h1>Know the voice<br /><em>before you trust the request.</em></h1><p>Interrogate suspicious recordings with transparent acoustic evidence and a separate scam-content safety layer.</p><div className="hero-actions"><Button className="primary-cta" onClick={() => onNavigate("/live")}><Mic size={16} /> Start live detection <ArrowRight size={15} /></Button><button className="text-cta" onClick={() => onNavigate("/scanner")}><Upload size={15} /> Scan a recording</button></div></div>
      <div className="hero-signal"><div className="signal-ring"><div className="ring-core"><Shield size={24} /><span>READY</span></div></div><div className="signal-caption"><span className="pulse-dot" />AUDIO PIPELINE READY<span>v1.0.0 / FALLBACK MODE</span></div></div>
      <div className="hero-grid-lines" />
    </section>
    <section className="stats-grid"><StatCard label="ANALYSES LOGGED" value={String(reports.length).padStart(2, "0")} detail="Across this workspace" icon={Activity} /><StatCard label="HIGH-RISK FLAGS" value={String(highRisk).padStart(2, "0")} detail={highRisk ? "Review recommended" : "No active escalations"} tone="coral" icon={AlertOctagon} /><StatCard label="HUMAN SIGNAL" value={`${avgAuthenticity}%`} detail={reports.length ? "Average human probability" : "No samples yet"} tone="violet" icon={Waves} /><StatCard label="MODEL MODE" value="FALLBACK" detail="Heuristic / transparent" tone="amber" icon={Sparkles} /></section>
    <section className="content-grid dashboard-grid">
      <div className="panel panel-tall"><div className="panel-head"><div><p className="eyebrow">RECENT ANALYSIS LOG</p><h2>Latest signal reviews</h2></div><button className="panel-link" onClick={() => onNavigate("/history")}>View history <ArrowRight size={14} /></button></div>{reports.length === 0 ? <EmptyState icon={AudioLines} title="No signal reviews yet" copy="Record a voice or load a sample to create your first evidence brief." action="Open live detection" onClick={() => onNavigate("/live")} /> : <div className="recent-list">{reports.slice(0, 5).map(report => <button className="recent-row" key={report.id} onClick={() => onNavigate("/report")}><div className="recent-icon"><FileAudio size={16} /></div><div className="recent-main"><strong>{report.fileName || "Microphone capture"}</strong><span>{formatDate(report.createdAt)} <span className="row-separator">/</span> {report.authenticity}</span></div><div className="recent-meta"><RiskPill level={report.riskLevel} /><span>{report.aiProbability}% AI</span></div><ChevronRight size={15} className="recent-arrow" /></button>)}</div>}</div>
      <div className="panel demo-panel"><div className="panel-head"><div><p className="eyebrow">CONTROLLED TESTS</p><h2>Run a demo case</h2></div><Sparkles size={17} className="panel-head-icon" /></div><p className="panel-copy">Use these labeled fixtures to compare the report flow. They are simulated examples, not verified model predictions.</p><div className="demo-case human" onClick={() => onDemo("human")}><div className="demo-avatar"><AudioLines size={17} /></div><div><strong>Natural human sample</strong><span>Dynamic speech / simulated</span></div><Play size={15} /></div><div className="demo-case synthetic" onClick={() => onDemo("synthetic")}><div className="demo-avatar"><Zap size={17} /></div><div><strong>Synthetic voice sample</strong><span>Compressed signal / simulated</span></div><Play size={15} /></div><div className="demo-note"><Info size={14} /><span>Demo outputs always carry a SIMULATED CASE label in history.</span></div></div>
    </section>
  </>;
}

function EmptyState({ icon: Icon, title, copy, action, onClick }: { icon: typeof Activity; title: string; copy: string; action?: string; onClick?: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={22} /></div><h3>{title}</h3><p>{copy}</p>{action && <Button variant="outline" onClick={onClick}>{action}<ArrowRight size={14} /></Button>}</div>;
}

function ScannerPage({ mode, onComplete }: { mode: "live" | "upload"; onComplete: (report: Report) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingMs, setRecordingMs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [transcript, setTranscript] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  async function startRecording() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { setError("Microphone recording is not supported in this browser. Use Audio Scanner to upload a file instead."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => { setRecordedBlob(new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" })); stream.getTracks().forEach(track => track.stop()); };
      recorder.start(200);
      setRecording(true);
      setRecordingMs(0);
      timerRef.current = window.setInterval(() => setRecordingMs(value => value + 100), 100);
    } catch (cause) { setError(cause instanceof DOMException && cause.name === "NotAllowedError" ? "Microphone permission was denied. Allow access or use the upload scanner." : "We could not access the microphone. Check your input device and try again."); }
  }

  function stopRecording() {
    if (!recorderRef.current) return;
    recorderRef.current.stop();
    recorderRef.current = null;
    setRecording(false);
    if (timerRef.current) window.clearInterval(timerRef.current);
  }

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    if (selected.size > 50 * 1024 * 1024) { setError("That file is larger than 50 MB. Choose a shorter recording for this MVP."); return; }
    setError(""); setFile(selected); setRecordedBlob(null);
  }

  async function analyze() {
    const blob = recordedBlob || file;
    if (!blob) { setError(mode === "live" ? "Record a voice sample before starting analysis." : "Choose an audio file before starting analysis."); return; }
    setBusy(true); setError("");
    try {
      const features = await extractAudioFeatures(blob);
      const response = await fetch("/api/voice/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: mode, fileName: file?.name || (mode === "live" ? "Microphone capture" : "Audio recording"), features, transcript: transcript.trim() || undefined }) });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "The analysis service returned an error.");
      const payload = await response.json() as { report: Report };
      onComplete(payload.report);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to analyze this audio. Try another file."); }
    finally { setBusy(false); }
  }

  const hasAudio = Boolean(file || recordedBlob);
  return <section className="scanner-layout">
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-mark" />{mode === "live" ? "LIVE INPUT / MICROPHONE" : "FILE INPUT / AUDIO SCANNER"}</div><h1>{mode === "live" ? "Listen before you act." : "Interrogate a recording."}</h1><p>{mode === "live" ? "Capture a clean voice sample from your microphone. The acoustic review runs locally in your browser before the evidence packet is created." : "Drop in a WAV, MP3, M4A, OGG, WebM, or any browser-decodable voice recording for transparent feature review."}</p></div><div className="page-heading-badge"><ShieldCheck size={15} /> VALIDATION ACTIVE</div></div>
    <div className="scanner-card panel">
      {mode === "live" ? <div className={cn("record-stage", recording && "recording")}><div className="record-orbit"><div className="record-core"><Mic size={28} /></div></div><div className="record-status">{recording ? <><span className="pulse-dot coral-pulse" />CAPTURING SIGNAL</> : recordedBlob ? <><Check size={14} /> CAPTURE READY</> : <><Radio size={14} /> MICROPHONE STANDBY</>}</div><div className="record-time">{formatDuration(recordingMs)}</div><button className={cn("record-button", recording && "is-recording")} onClick={recording ? stopRecording : startRecording} aria-label={recording ? "Stop recording" : "Start recording"}>{recording ? <Pause size={22} /> : <Mic size={22} />}</button><p>{recording ? "Speak naturally, then stop when you have a clean sample." : recordedBlob ? "Your capture is staged. Run analysis when ready." : "Click to start a browser microphone capture."}</p></div> : <div className={cn("upload-zone", hasAudio && "has-file")} onClick={() => inputRef.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const dropped = event.dataTransfer.files?.[0]; if (dropped) { setFile(dropped); setRecordedBlob(null); setError(""); } }}><input ref={inputRef} type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm" onChange={onFileChange} hidden />{hasAudio ? <><div className="upload-icon success"><FileAudio size={25} /></div><strong>{file?.name || "Microphone capture"}</strong><span>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB / browser-decodable audio` : `${formatDuration(recordingMs)} / capture staged`}</span><button className="change-file" onClick={event => { event.stopPropagation(); setFile(null); setRecordedBlob(null); }}>Choose another</button></> : <><div className="upload-icon"><Upload size={25} /></div><strong>Drop an audio recording here</strong><span>or click to browse your device · max 50 MB</span><small>WAV · MP3 · M4A · OGG · WEBM</small></>}</div>}
      <div className="waveform-wrap"><div className="waveform-label"><span>{recording ? "INCOMING SIGNAL" : hasAudio ? "SAMPLE PREVIEW" : "SIGNAL PREVIEW"}</span><span>{hasAudio ? "READY FOR FEATURE EXTRACTION" : "AWAITING INPUT"}</span></div><Waveform active={recording} muted={!hasAudio && !recording} /></div>
      <div className="transcript-block"><div className="field-label"><span>OPTIONAL CONTENT LAYER</span><span>KEPT SEPARATE FROM VOICE AUTHENTICITY</span></div><label htmlFor="transcript">Paste a transcript or call notes to scan for scam language</label><textarea id="transcript" value={transcript} onChange={event => setTranscript(event.target.value)} placeholder="Example: The bank officer asks for your OTP and tells you to transfer money immediately..." rows={3} /></div>
      {error && <div className="error-banner"><AlertOctagon size={16} /><span>{error}</span><button onClick={() => setError("")}><X size={14} /></button></div>}
      <div className="scanner-footer"><div className="validation-copy"><ShieldCheck size={16} /><span>Audio stays in the current app flow.<br /><b>No authenticity claim is made without evidence.</b></span></div><Button className="primary-cta" onClick={analyze} disabled={!hasAudio || busy}>{busy ? <><RefreshCw size={16} className="spin" /> Extracting features...</> : <><ScanLine size={16} /> Run analysis <ArrowRight size={15} /></>}</Button></div>
    </div>
    <div className="signal-footnotes"><div><span className="footnote-num">01</span><div><strong>Decode & validate</strong><p>Browser audio decoding confirms the file can be inspected before analysis starts.</p></div></div><div><span className="footnote-num">02</span><div><strong>Measure the signal</strong><p>Spectral texture, pauses, loudness dynamics, and clipping become inspectable features.</p></div></div><div><span className="footnote-num">03</span><div><strong>Brief the risk</strong><p>Authenticity and scam-content findings remain separate in the final safety brief.</p></div></div></div>
  </section>;
}

function ScoreRing({ score }: { score: number }) {
  return <div className="score-ring" style={{ "--score": `${score * 3.6}deg` } as React.CSSProperties}><div className="score-ring-inner"><strong>{score}<small>%</small></strong><span>AI SIGNAL</span></div></div>;
}

function ReportView({ report, onNavigate }: { report?: Report; onNavigate: (path: string) => void }) {
  if (!report) return <div className="report-empty"><EmptyState icon={FileCheck2} title="No analysis brief selected" copy="Run an audio analysis to generate a report, or open a saved review from Detection History." action="Start a scan" onClick={() => onNavigate("/scanner")} /></div>;
  return <section className="report-page"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-mark" />EVIDENCE PACKET / {report.id.slice(-6).toUpperCase()}</div><h1>Analysis report.</h1><p>One recording, two distinct questions: does the acoustic signal look synthetic, and does the content pressure someone to act?</p></div><div className="report-actions"><SourceLabel source={report.source} /><RiskPill level={report.riskLevel} /></div></div><div className="report-hero panel"><div className="report-verdict"><div className={cn("verdict-orb", report.riskLevel.toLowerCase())}><ScoreRing score={report.aiProbability} /></div><div><p className="eyebrow">VOICE AUTHENTICITY</p><h2>{report.authenticity}</h2><p className="verdict-caption">{report.confidence}% directional confidence · {report.modelMode.replace("-", " ")}</p><div className="probability-bar"><span style={{ width: `${report.aiProbability}%` }} /><i style={{ left: `${report.aiProbability}%` }} /></div><div className="probability-labels"><span>0% HUMAN <b>{report.humanProbability}%</b></span><span>AI SIGNAL <b>{report.aiProbability}%</b></span></div></div></div><div className="report-meta"><div><span>REVIEWED</span><strong>{formatDate(report.createdAt)}</strong></div><div><span>SOURCE</span><strong>{report.fileName || "Microphone capture"}</strong></div><div><span>DURATION</span><strong>{formatDuration(report.features.durationMs)}</strong></div></div></div><div className="report-grid"><div className="panel finding-panel"><div className="panel-head"><div><p className="eyebrow">SIGNAL FINDINGS</p><h2>What stood out</h2></div><Activity size={17} className="panel-head-icon" /></div><div className="finding-list">{report.suspicious.map((finding, index) => <div className="finding-row" key={finding}><span>{String(index + 1).padStart(2, "0")}</span><p>{finding}</p><Check size={15} /></div>)}</div><div className="feature-strip"><div><span>SPECTRAL CENTROID</span><strong>{Math.round(report.features.spectralCentroid)} Hz</strong></div><div><span>DYNAMIC RANGE</span><strong>{report.features.dynamicRangeDb.toFixed(1)} dB</strong></div><div><span>PAUSE RATIO</span><strong>{Math.round(report.features.silenceRatio * 100)}%</strong></div></div></div><div className="panel scam-panel"><div className="panel-head"><div><p className="eyebrow">CONTENT SAFETY / SEPARATE LAYER</p><h2>Scam language</h2></div><AlertOctagon size={17} className={cn("panel-head-icon", report.scamRisk !== "CLEAR" && "coral-icon")} /></div><div className={cn("scam-state", report.scamRisk.toLowerCase())}><span>{report.scamRisk === "CLEAR" ? <ShieldCheck size={18} /> : <AlertOctagon size={18} />}</span><div><strong>{report.scamRisk === "CLEAR" ? "No indicator supplied" : report.scamRisk === "WATCH" ? "Review the content" : "High-pressure content detected"}</strong><p>{report.scamRisk === "CLEAR" ? "No transcript was supplied, or no scam phrase matched." : `${report.scamIndicators.length} separate content indicator${report.scamIndicators.length === 1 ? "" : "s"} matched.`}</p></div></div>{report.scamIndicators.length > 0 && <div className="indicator-list">{report.scamIndicators.map(indicator => <span key={indicator}>{indicator}</span>)}</div>}<div className="content-note"><Info size={14} /><span>Voice authenticity cannot tell you whether a caller is safe. Verify the request independently.</span></div></div></div><div className="report-bottom-grid"><div className="panel explanation-panel"><div className="panel-head"><div><p className="eyebrow">ANALYST NOTE</p><h2>Why this result?</h2></div><FileCheck2 size={17} className="panel-head-icon" /></div><p>{report.explanation}</p><div className="limitation"><Info size={15} /><span><b>Model limitation:</b> This MVP uses a deterministic acoustic heuristic fallback. It is not a forensic deepfake detector and should not be used as the only basis for a financial or identity decision.</span></div></div><div className="panel action-panel"><div className="panel-head"><div><p className="eyebrow">RECOMMENDED ACTION</p><h2>Protect the next move</h2></div><Shield size={17} className="panel-head-icon" /></div><p>{report.safetyAction}</p><Button variant="outline" onClick={() => onNavigate("/history")}>Back to history <ArrowRight size={14} /></Button></div></div></section>;
}

function HistoryView({ reports, onOpen }: { reports: Report[]; onOpen: (report: Report) => void }) {
  return <section className="history-page"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-mark" />AUDIT TRAIL / PERSISTED REVIEWS</div><h1>Detection history.</h1><p>Every review keeps its source, score, risk state, and evidence notes so you can compare recordings over time.</p></div><div className="page-heading-badge"><History size={15} /> {reports.length} RECORDS</div></div><div className="panel history-panel">{reports.length === 0 ? <EmptyState icon={History} title="Your audit trail is empty" copy="Completed scans will appear here with timestamps and safety states." /> : <div className="history-table"><div className="history-header"><span>RECORDING</span><span>AUTHENTICITY</span><span>RISK</span><span>TIME</span><span /></div>{reports.map(report => <button className="history-row" key={report.id} onClick={() => onOpen(report)}><div className="history-record"><div className="history-file-icon"><FileAudio size={16} /></div><div><strong>{report.fileName || "Microphone capture"}</strong><span><SourceLabel source={report.source} /></span></div></div><div className="history-auth"><strong>{report.aiProbability}% AI</strong><span>{report.authenticity}</span></div><RiskPill level={report.riskLevel} /><span className="history-time">{formatDate(report.createdAt)}</span><ChevronRight size={15} /></button>)}</div>}</div></section>;
}

function AboutView() {
  return <section className="about-page"><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-mark" />REFERENCE / TRANSPARENCY NOTE</div><h1>A calm layer for<br /><em>high-pressure voices.</em></h1><p>VOICEGUARD AI is designed to slow down the moment where a familiar voice asks you to take an unfamiliar risk.</p></div><div className="about-mark"><BrandMark /><span>VG / FIELD NOTE 01</span></div></div><div className="about-grid"><div className="panel about-main"><div className="about-number">01</div><h2>What this MVP actually does</h2><p>When you provide an audio recording, the browser decodes it and measures signal-level evidence: spectral centroid, spectral texture, loudness dynamics, pauses, high-frequency energy, and clipping. The server converts those deterministic measurements into a directional brief.</p><p>That brief is deliberately separate from scam-language analysis. If you paste a transcript or call notes, the content layer looks for requests for OTPs, UPI PINs, urgent transfers, institutional impersonation, and threats.</p><div className="principle-row"><div><ShieldCheck size={18} /><strong>Evidence first</strong><span>Inspectable features, not random scores.</span></div><div><AlertOctagon size={18} /><strong>Risk separate</strong><span>Voice origin is not caller intent.</span></div><div><Info size={18} /><strong>Uncertainty visible</strong><span>Fallback mode is always labeled.</span></div></div></div><div className="about-side"><div className="panel"><p className="eyebrow">CURRENT ENGINE</p><div className="engine-line"><span className="engine-status" /><strong>Heuristic fallback</strong></div><p className="panel-copy">No external paid API or verified pretrained detector is connected in this MVP. Results are useful for demonstration and triage, not proof.</p></div><div className="panel limitation-card"><p className="eyebrow">SAFETY RULE</p><h3>A voice can be cloned.<br />A score can be wrong.</h3><p>Never disclose credentials or move money because a caller sounds familiar. End the call and contact the organization through a trusted channel.</p></div></div></div></section>;
}

export default function Home() {
  const [location, navigate] = useLocation();
  const [reports, setReports] = useState<Report[]>([]);
  const [selected, setSelected] = useState<Report | undefined>();

  useEffect(() => {
    const cached = readCachedReports();
    setReports(cached);
    fetch("/api/voice/history").then(response => response.ok ? response.json() : null).then(payload => {
      if (payload?.reports?.length) { setReports(payload.reports); writeCachedReports(payload.reports); }
    }).catch(() => undefined);
  }, []);

  useEffect(() => { if (location === "/report" && !selected && reports[0]) setSelected(reports[0]); }, [location, reports, selected]);

  const handleComplete = (report: Report) => {
    const next = [report, ...reports.filter(item => item.id !== report.id)].slice(0, 50);
    setReports(next); setSelected(report); writeCachedReports(next); navigate("/report");
  };

  const runDemo = async (kind: "human" | "synthetic") => {
    try {
      const response = await fetch("/api/voice/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: "demo", fileName: `SIMULATED / ${kind.toUpperCase()} VOICE`, features: createDemoFeatures(kind) }) });
      if (!response.ok) throw new Error("Demo analysis unavailable");
      const payload = await response.json() as { report: Report };
      handleComplete(payload.report);
    } catch {
      // The command center remains usable even if a demo request is interrupted.
    }
  };

  const current = selected || reports[0];
  const page = useMemo(() => {
    if (location === "/live") return <ScannerPage mode="live" onComplete={handleComplete} />;
    if (location === "/scanner") return <ScannerPage mode="upload" onComplete={handleComplete} />;
    if (location === "/report") return <ReportView report={current} onNavigate={navigate} />;
    if (location === "/history") return <HistoryView reports={reports} onOpen={report => { setSelected(report); navigate("/report"); }} />;
    if (location === "/about") return <AboutView />;
    return <CommandCenter reports={reports} onDemo={runDemo} onNavigate={navigate} />;
  }, [current, location, navigate, reports]);

  return <div className="app-shell"><Sidebar path={location} /><div className="app-main"><Topbar path={location} reports={reports} /><main className="content-canvas">{page}</main><footer className="app-footer"><span><span className="pulse-dot" />VOICEGUARD AI / LOCAL-FIRST ANALYSIS LAYER</span><span>Do not use this MVP as sole evidence for financial or identity decisions.</span></footer></div></div>;
}
