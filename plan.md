# VOICEGUARD AI — MVP plan

## Implementation

VOICEGUARD AI is a managed React/Express/TypeScript web app. The browser handles microphone capture, upload validation, audio decoding, and deterministic feature extraction from the selected audio. The Express backend receives the extracted acoustic features, runs a clearly labeled heuristic fallback classifier, scans any optional transcript for scam indicators, and persists reports to the managed MySQL database when available. A local browser cache keeps the demo usable when a database is unavailable.

The authenticity result never claims a verified deepfake model is connected. Every report shows `Heuristic fallback` and the limitation that acoustic-only signals are not proof of origin. The classifier is deterministic for the same feature set, so tests can compare recordings without fabricated random scores.

## Project structure

- `client/src/pages/Home.tsx`: responsive dashboard shell, navigation, command center, live recorder, upload scanner, reports, history, and about views.
- `client/src/lib/audioAnalysis.ts`: Web Audio API decoding and acoustic feature extraction.
- `server/voiceAnalysis.ts`: backend-only classification, scam indicator detection, risk and safety recommendations.
- `server/_core/index.ts`: health, analysis, and history HTTP endpoints.
- `server/db.ts` and `drizzle/schema.ts`: persistence for analysis reports.
- `client/public/manus-routes.json`: published route manifest.

## Design

### Design movement

1. Cybersecurity operations console — 0.04 probability.
2. Editorial forensic lab — 0.06 probability.
3. Midnight signal intelligence — 0.08 probability.

Chosen: **midnight signal intelligence**.

### Core principles

- Make evidence legible before making it dramatic.
- Separate voice authenticity from scam-content risk.
- Treat uncertainty as a first-class result, not a failure state.
- Make the system feel active through restrained signal motion and precise status language.

### Color philosophy

Near-black navy surfaces create a controlled, forensic environment. Electric cyan marks trusted telemetry and system readiness; violet signals model interpretation; amber and coral are reserved for risk and intervention. High-contrast off-white text keeps analytical content readable rather than neon.

### Layout paradigm

A persistent left rail establishes the product's command-center identity while the content canvas uses offset, asymmetric evidence panels rather than a generic centered card grid. Mobile collapses the rail into a compact top bar and scrollable navigation.

### Signature elements

- A small cyan `LIVE SIGNAL` indicator and pulsing status dot in the header.
- Technical eyebrow labels with tracking and monospace metadata.
- Conic-gradient authenticity rings paired with a plain-language verdict and explicit model mode.

### Interaction philosophy

Every destructive or high-stakes interpretation is paired with a limitation note and a next action. Uploads and recordings show validation before analysis; results use distinct colors for evidence, uncertainty, and safety intervention. Demo cases are visibly marked as simulated.

### Animation

Use 600–900ms ease-out transitions for panels and score rings. The waveform uses low-amplitude CSS motion rather than looping spectacle. The live indicator pulses only while recording or while the app is processing. Avoid parallax and motion that competes with risk language.

### Typography system

Use a modern system sans stack for headings and body text with `ui-monospace` for timestamps, scores, labels, and technical metadata. Headlines are compact, semibold, and sentence case; body copy is 14–16px with generous line height.

### Brand essence

For teams and people who need to interrogate suspicious voice recordings, VOICEGUARD AI turns raw audio into a transparent risk briefing instead of a black-box verdict. Personality: forensic, calm, protective.

### Brand voice

Headlines are direct: “Know the voice before you trust the request.” CTAs are operational: “Scan recording” and “Open safety brief.” Avoid certainty when evidence is limited.

### Wordmark & logo

The wordmark uses a split-shield mark: two opposing waveform strokes form a narrow shield around a cyan centerline. The UI uses the mark as a small outlined square beside the VOICEGUARD wordmark.

### Signature brand color

Signal cyan `#67e8f9` is the ownable brand color: it reads as trustworthy telemetry on the midnight navy canvas and remains distinct from the violet interpretation accent.
