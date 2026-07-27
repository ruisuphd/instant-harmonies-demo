# Instant Harmonies — Live Demo

**Live:** https://ruisuphd.github.io/instant-harmonies-demo/

Companion artefact to the PhD thesis *Instant Harmonies: Enhancing Music with
Web-Based Just Intonation Tuning Algorithms* — Rui Su, Maynooth University.
Supervisor: Dr Joseph Timoney, in collaboration with Dr Damián Keller.

This repository contains the **frontend only**, mirrored from the private
research repository. It carries no thesis text, datasets, model checkpoints or
analysis code.

---

## For examiners

### What this artefact is

An adaptive just-intonation tuning system that runs entirely in a web browser.
As you play, it infers the current key and retunes each note from equal
temperament to just-intonation ratios relative to that key — with no native
installation, no desktop audio routing, and no plugin host.

The thesis makes six headline contributions. This page is the runnable evidence
for those that are observable at the keyboard:

| # | Contribution | Observable here |
|---|---|---|
| 1 | Hybrid reactive–predictive tuning architecture | Yes — reactive mode; predictive mode needs the backend |
| 2 | Real-time, low-latency JI deployment in the browser | Yes — this page *is* the claim |
| 3 | Pre-registered neural key-detection study | No — offline study; see thesis Ch. 6 |
| 4 | Deployment-validity closure for the deployed detector | No — statistical analysis; see thesis Ch. 6 |
| 5 | Chord-aware tuning | Partly — see "Chord-aware tuning" below, and its scope limit |
| 6 | Reproducibility-first framework and open-source release | This repository is part of it |

### Please read this before judging what you hear

**Which detector is running.** In the browser the tonal centre comes from the
**classical three-profile ensemble** (Krumhansl–Kessler, Temperley,
Albrecht–Shanahan, weighted 0.20 / 0.35 / 0.45) implemented in JavaScript. The
neural detector evaluated in Chapter 6 — the T6_T1 cell, 0.6707 frame-weighted
MIREX on the frozen ATEPP-41 split — is a PyTorch model that runs **server-side**
and is reached over Socket.IO. It is not what tunes your playing unless the
backend is connected and the key-source policy is set to GRU.

This distinction matters, and the thesis states it: the headline detector result
and the headline system demonstration describe different configurations. Nothing
heard on this page should be taken as evidence for the Chapter 6 accuracy
figures, or the reverse.

**Tuning is only as good as the key.** Every retuning is relative to a detected
key, so when the detector is wrong or still settling, the tuning follows it. Use
**Manual** key-source mode to judge the tuning independently of detector error.

### Requirements

- A **Chromium-based browser** — Chrome, Edge, or Opera. Safari and Firefox do
  not implement the Web MIDI API, so live input is disabled there; **File
  Tuning** still works in any browser.
- A USB MIDI keyboard, or any virtual MIDI device.
- For sound without an external instrument, choose **Internal Sound**.

### Suggested five-minute walkthrough

1. Select your MIDI input, choose **Internal Sound**, press **Start**.
2. Play a C major triad slowly and hold it. The displayed key settles on C. The
   major third is tuned to 5/4 — about **13.7 cents flatter** than 12-TET — and
   the beating between third and root drops away.
3. Play I–IV–V–I in C, then modulate to G and repeat. On the key change the
   tuning table is re-anchored so that pitch classes **still sounding** move as
   little as possible, placing the syntonic comma on notes nobody is holding.
   (Chapter 4; added July 2026 after a diagnosis that earlier builds stepped
   sounding pitch classes by up to 25 cents on relative-key flips.)
4. Hold **G–B–D**, then add **F**. See the next section.
5. Compare **Use MTS** and **Use MPE**. They should sound indistinguishable —
   the difference is the transport protocol, not the tuning.

### Chord-aware tuning (Contribution 5) — and its scope limit

With three or more notes sounding and an exact match to a chord template, notes
are tuned by their **function in the chord** rather than by key alone. The
audible case: in C major, the F of a G7 chord is tuned to the **septimal 7/4** at
roughly **−29 cents**, against **−2 cents** for the same F taken as the fourth
degree of C. That ~27 cent difference is far above the 3–5 cents at which
listeners reliably discriminate pitch.

To verify it rather than take our word for it, open the browser console and run:

```js
window.tuningTraceClear();
[55, 59, 62].forEach(n => handleNoteOn(n, 90, 0));   // hold G B D
handleNoteOn(65, 90, 0);                              // strike F
console.table(window.tuningTrace());
```

Each row reports the note, the cents applied, the reason (`chord`,
`drift-corrected`, or `key-anchored`) and the chord that was detected.

**Two honest limits.**

- Chord-aware tuning and comma-drift correction apply to the **internal
  synthesiser and MPE output only**. A bulk MTS Scale/Octave table has one entry
  per pitch class, so it cannot express a tuning that depends on harmonic
  function (F is −29 c as a chord seventh but −2 c as a scale degree) or on
  position in time. Forcing either into that table would retune notes already
  sounding — the artefact the note-boundary gate exists to prevent.
- The detector here is a **real-time chord-template matcher** over sounding
  pitch classes. It is **not** Roman-numeral analysis, and it is not the BACHI
  corpus work discussed in the thesis. Contribution 5's corpus-derived
  statistics rest on separate offline artefacts and are not evidenced by this
  page.

### Comma-drift correction

Sequential just intervals accumulate pitch drift. The system tracks the running
sum of applied deviations; when it exceeds **35 cents** the correction is spread
over the next **3 notes** rather than snapped back to equal temperament, and the
running total resets on a key change. It is audible on long stepwise passages
within one key. Both this and chord-aware tuning can be switched off under
**Harmonic-context tuning** to hear the difference directly.

### Output tiers

Three protocols are tried in order of precision, falling back when a tier is
unavailable in the host environment:

1. **MTS** (MIDI Tuning Standard, SysEx) — one message carries the 12 pitch-class
   detune for the current key.
2. **Precision-optimised MPE** — per-note pitch bend on separate channels.
3. **MIDI 2.0** where the host supports it.

Chapter 4 gives the per-tier comparison and the reasoning behind the ordering.

### What is not on this page

Piece identification and score following — the *predictive* half of Contribution
1 — require the backend. Without it the app runs in reactive mode, which is the
correct default for unknown repertoire. Point at a backend by appending
`?backend=<url>` to the URL, or by setting
`window.INSTANT_HARMONIES_BACKEND_URL` before connecting.

### Provenance

Synced from the private research repository `ruisuphd/Instant_Harmonies`, `main`
@ `c668e16d6f`. The frontend here is byte-identical to the version under test in
that repository, whose JavaScript suite (101 tests) covers the anchoring
mathematics, chord detection, the MPE sustain-pedal lifecycle, and byte-level
round trips through the recorder and writer.

---

## Run locally

```bash
git clone https://github.com/ruisuphd/instant-harmonies-demo
cd instant-harmonies-demo
python3 -m http.server 8000   # → http://localhost:8000
```

Serving over HTTP is required: the app is built from ES modules, which browsers
refuse to load over `file://`.

## License

MIT — see [`LICENSE`](LICENSE).
