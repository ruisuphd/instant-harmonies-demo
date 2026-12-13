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

The thesis makes five headline contributions (Table 1.1). This page is the
runnable evidence for those that are observable at the keyboard:

| # | Contribution | Observable here |
|---|---|---|
| 1 | Hybrid reactive and predictive architecture with harmonic-context tuning | Partly — reactive mode and chord-aware tuning; predictive mode needs the backend |
| 2 | Real-time, low-latency just intonation deployment in the browser | Yes — this page *is* the claim |
| 3 | Pre-registered AI key-detection study for symbolic MIDI | No — offline study; see thesis Ch. 6 |
| 4 | An evaluation of the system as it runs | No — see thesis Ch. 6 |
| 5 | Reproducibility-first evaluation framework | This repository is part of it |

### Please read this before judging what you hear

**Which detector is running.** In the browser the tonal centre comes from the
**classical three-profile ensemble** (Krumhansl–Kessler, Temperley,
Albrecht–Shanahan, weighted 0.20 / 0.35 / 0.45) implemented in JavaScript. The
neural detector evaluated in Chapter 6 — Model 3, 0.670 MIREX per note on the
ATEPP-41 test split (mean of five training runs; the deployed run scored 0.679)
— is a PyTorch model that runs **server-side** and is reached over Socket.IO.
It tunes your playing only when the backend is connected: under the default
key-source policy the browser uses the neural key while its latest key is less
than 1.5 seconds old, and otherwise the ensemble (Chapter 4).

This distinction matters: without the backend this page runs the ensemble
only, so nothing heard here should be taken as evidence for the neural
detector's Chapter 6 accuracy figures, or the reverse.

**Tuning is only as good as the key.** Every retuning is relative to a detected
key, so when the detector is wrong or still settling, the tuning follows it. Use
**Manual** key-source mode to judge the tuning independently of detector error.

### Requirements

- A **Chromium-based browser** — Chrome, Edge, or Opera. Safari does not
  support the Web MIDI API, and Firefox needs a site-permission add-on for it
  (Chapter 4), so live input is disabled there; **File Tuning** still works in
  any browser.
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

### Chord-aware tuning (part of Contribution 1) — and its scope limit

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

- Chord-aware tuning and comma-drift correction apply to **per-note output
  only**: MPE pitch bend, the MTS single-note message, and the internal
  synthesiser. They are never written into the bulk MTS Scale/Octave table,
  which has one entry
  per pitch class, so it cannot express a tuning that depends on harmonic
  function (F is −29 c as a chord seventh but −2 c as a scale degree) or on
  position in time. Forcing either into that table would retune notes already
  sounding — the artefact the note-boundary gate exists to prevent.
- The detector here is a **real-time chord-template matcher** over sounding
  pitch classes. It is **not** Roman-numeral analysis, and it is not the BACHI
  corpus work discussed in the thesis. The thesis's corpus-derived chord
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

Two protocols are used live, and MIDI 2.0 is written only to a file:

1. **MTS** (MIDI Tuning Standard, SysEx), when System Exclusive permission is
   granted — a single-note tuning message before each Note On, plus a
   Scale/Octave table for the twelve pitch classes when the key changes, held
   back until no notes are sounding.
2. **Precision-optimised MPE**, when permission is not granted or MPE is
   chosen — per-note pitch bend on separate channels, ±2 semitone range.
3. **MIDI 2.0** — file export only (**File Tuning**), because browsers cannot
   yet send Universal MIDI Packets.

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
