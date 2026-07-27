// chord-detection.js — real-time chord-function detection for chord-aware JI tuning.
//
// Added 2026-07-27 to close the F1 gap identified in the viva-readiness audit:
// `calculateJICentsWithFunction` and `CHORD_JI_RATIOS` existed in tuning-core.js,
// were unit-tested, and were never reached at runtime because nothing produced a
// `chordInfo` object. This module is that producer.
//
// Design constraints, in priority order:
//
//  1. CAUSAL. Only pitch classes already sounding are used. No lookahead, so the
//     detector is deployable inside the real-time tuning path.
//  2. CHEAP. Template matching over at most 9 qualities x 12 roots on a 12-bit
//     pitch-class mask. No allocation in the hot path beyond one small result
//     object. Runs inside the per-note budget alongside key detection.
//  3. CONSERVATIVE. Returning `null` is always safe: the caller falls back to
//     key-based tuning, which is the pre-2026-07-27 behaviour. A wrong chord is
//     worse than no chord, because it retunes by up to ~31 cents (7/4 vs 12-TET
//     minor seventh). The thresholds below are chosen to under-trigger.
//
// The qualities and their interval sets are taken from CHORD_JI_RATIOS in
// tuning-core.js and must stay in sync with it: a quality named here that does
// not exist there yields no chord-relative tuning (calculateJICentsWithFunction
// falls back to the key path), which is safe but silently inert.

import { CHORD_JI_RATIOS } from './tuning-core.js';

// Minimum distinct pitch classes before any chord is considered. Two notes are
// an interval, not a chord: a bare C+E could be C major, A minor, F major7 or a
// passing dyad, and guessing wrong retunes the third by 13.7 cents.
export const MIN_PCS_FOR_CHORD = 3;

// A chord is only accepted if every one of its template's intervals is present.
// Partial matches (e.g. a dominant 7th missing its fifth) are deliberately NOT
// accepted: the septimal 7/4 is the largest retuning the system applies, so it
// requires the strongest evidence.
//
// Templates are derived from CHORD_JI_RATIOS so the two cannot drift apart.
// Ordered longest-first so that a four-note dominant 7th wins over the major
// triad contained within it.
const TEMPLATES = Object.entries(CHORD_JI_RATIOS)
    .map(([quality, ratios]) => ({
        quality,
        intervals: Object.keys(ratios).map(Number).sort((a, b) => a - b),
    }))
    .sort((a, b) => b.intervals.length - a.intervals.length);

/**
 * Build a 12-bit pitch-class mask from MIDI note numbers.
 * @param {Iterable<number>} midiNotes
 * @returns {number} bit i set iff pitch class i is present
 */
export function pcMask(midiNotes) {
    let mask = 0;
    for (const n of midiNotes) {
        if (typeof n !== 'number' || !Number.isFinite(n)) continue;
        mask |= 1 << (((n % 12) + 12) % 12);
    }
    return mask;
}

function popcount(mask) {
    let c = 0;
    while (mask) { mask &= mask - 1; c++; }
    return c;
}

/**
 * Detect chord root and quality from the currently sounding pitch classes.
 *
 * @param {Iterable<number>} soundingMidiNotes - held keys and pedal-ringing notes
 * @param {object} [opts]
 * @param {number} [opts.bassPc] - pitch class of the lowest sounding note. When
 *   supplied it breaks ties in favour of the root-position reading, which is the
 *   musically correct disambiguation for the symmetrical qualities (augmented
 *   and fully-diminished 7th map onto themselves under transposition).
 * @returns {{chordRootPc: number, chordQuality: string, exact: boolean}|null}
 *   Shaped to be passed straight to calculateJICentsWithFunction as `chordInfo`.
 */
export function detectChord(soundingMidiNotes, opts = {}) {
    const mask = pcMask(soundingMidiNotes);
    const n = popcount(mask);
    if (n < MIN_PCS_FOR_CHORD) return null;

    const { bassPc } = opts;
    let best = null;

    for (const { quality, intervals } of TEMPLATES) {
        // A template can only explain the texture if it has at least as many
        // notes as are sounding; otherwise sounding notes are left unexplained
        // and we would be tuning a chord that is not the one being played.
        if (intervals.length !== n) continue;

        for (let root = 0; root < 12; root++) {
            let templateMask = 0;
            for (const iv of intervals) templateMask |= 1 << ((root + iv) % 12);
            if (templateMask !== mask) continue;

            const isRootInBass = bassPc !== undefined && ((bassPc % 12) + 12) % 12 === root;
            // First exact match wins, except that a later root-position reading
            // displaces an earlier inverted one of the same quality.
            if (best === null || (isRootInBass && !best.rootInBass)) {
                best = { chordRootPc: root, chordQuality: quality, rootInBass: isRootInBass };
                if (isRootInBass) break;
            }
        }
        if (best) break;   // templates are longest-first; stop at the richest match
    }

    if (!best) return null;
    return { chordRootPc: best.chordRootPc, chordQuality: best.chordQuality, exact: true };
}

/**
 * Hysteresis wrapper. Chord identity flips far more readily than key identity
 * during passing tones and pedal blur, and every flip is an audible retune of
 * the sounding texture — the same failure mode diagnosed for the key detector on
 * 2026-07-12 (TUNING_FIXES_AND_FINDINGS_2026-07-13.md §1), where the ensemble
 * flip-flopped Am<->C six times in 17.5 s and stepped sounding pitch classes by
 * up to 25.4 cents.
 *
 * A new chord must therefore be observed on `confirmations` consecutive
 * detections before it is adopted. Losing the chord entirely (null) clears
 * immediately, because falling back to key-based tuning is always safe.
 */
export class ChordTracker {
    constructor(confirmations = 2) {
        this.confirmations = confirmations;
        this.current = null;
        this._candidate = null;
        this._count = 0;
        this.adoptCount = 0;
    }

    static _same(a, b) {
        if (a === null || b === null) return a === b;
        return a.chordRootPc === b.chordRootPc && a.chordQuality === b.chordQuality;
    }

    /**
     * @param {Iterable<number>} soundingMidiNotes
     * @param {object} [opts] - forwarded to detectChord
     * @returns {{chordRootPc: number, chordQuality: string}|null} the ADOPTED chord
     */
    update(soundingMidiNotes, opts = {}) {
        const observed = detectChord(soundingMidiNotes, opts);

        if (observed === null) {
            this.current = null;
            this._candidate = null;
            this._count = 0;
            return null;
        }
        if (ChordTracker._same(observed, this.current)) {
            this._candidate = null;
            this._count = 0;
            return this.current;
        }
        if (ChordTracker._same(observed, this._candidate)) {
            this._count++;
        } else {
            this._candidate = observed;
            this._count = 1;
        }
        if (this._count >= this.confirmations) {
            this.current = this._candidate;
            this._candidate = null;
            this._count = 0;
            this.adoptCount++;
        }
        return this.current;
    }

    reset() {
        this.current = null;
        this._candidate = null;
        this._count = 0;
        this.adoptCount = 0;
    }
}
