#!/usr/bin/env python3
"""
Generates Velvet Noir's seamless synthesized jazz loops (house set + torch ballad with a
sample-locked solo stem), casino floor ambience bed, and multi-variation foley SFX as MP3s
via numpy + ffmpeg.

Every MP3 this script writes is soft-limited and then verified (decoded, 4x oversampled via
ffmpeg ebur128) to sit at or below a -1.0 dBTP true-peak ceiling. Third-party SFX already in
public/audio/sfx (Kenney CC0 pack) are gain-trimmed only when they exceed that ceiling, so
their character is untouched.

The three CC-licensed jazz recordings in public/audio/music are not generated here; they are
only checked against the same ceiling (and left alone when compliant).

Usage: python3 apps/web/scripts/build-audio-assets.py
"""
import math
import os
import re
import subprocess
import tempfile
import wave
import numpy as np

try:  # scipy makes the one-pole filters ~100x faster; the pure-numpy loop is the fallback.
    from scipy.signal import lfilter as _lfilter
except Exception:  # pragma: no cover - optional dependency
    _lfilter = None

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MUSIC_DIR = os.path.join(ROOT, "public", "audio", "music")
SFX_DIR = os.path.join(ROOT, "public", "audio", "sfx")
os.makedirs(MUSIC_DIR, exist_ok=True)
os.makedirs(SFX_DIR, exist_ok=True)


def midi_to_hz(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


# -1.0 dBTP ceiling (0.891 linear). Spec: every exported file's true peak <= 0.89.
CEILING_DBTP = -1.0
CEILING_LINEAR = 0.89
# Pre-encode sample ceiling: leaves headroom for MP3 codec / inter-sample overshoot.
PRE_ENCODE_CEILING = 0.84
SOFT_KNEE = 0.62


def soft_limit(audio: np.ndarray, ceiling: float = PRE_ENCODE_CEILING, knee: float = SOFT_KNEE) -> np.ndarray:
    """Transparent below `knee`; above it, a tanh shoulder that never exceeds `ceiling`."""
    mag = np.abs(audio)
    over = mag > knee
    if not np.any(over):
        return audio
    span = ceiling - knee
    out = audio.copy()
    out[over] = np.sign(audio[over]) * (knee + span * np.tanh((mag[over] - knee) / span))
    return out


_TRUE_PEAK_RE = re.compile(r"True peak:\s*\n\s*Peak:\s*(-?inf|-?[\d.]+)\s*dBFS")


def measure_true_peak_db(path: str) -> float:
    """True peak (dBTP) of a file via ffmpeg's ebur128 4x-oversampled meter."""
    res = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    found = _TRUE_PEAK_RE.findall(res.stderr)
    if not found:
        raise RuntimeError(f"could not read true peak for {path}")
    val = found[-1]
    return float("-inf") if "inf" in val else float(val)


def _encode_wav(audio: np.ndarray, out_path: str, bitrate: str) -> None:
    pcm = np.clip(audio * 32767.0, -32768, 32767).astype(np.int16)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav_path = tmp.name
    try:
        with wave.open(wav_path, "wb") as wf:
            wf.setnchannels(audio.shape[1])
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm.tobytes())
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                wav_path,
                "-codec:a",
                "libmp3lame",
                "-b:a",
                bitrate,
                "-write_xing",
                "1",
                out_path,
            ],
            check=True,
        )
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)


def write_mp3(audio: np.ndarray, out_path: str, bitrate: str = "112k") -> None:
    """Soft-limits float audio (shape (N,) or (N, 2)), encodes to MP3, and proves <= -1.0 dBTP."""
    if audio.ndim == 1:
        audio = np.stack([audio, audio], axis=1)
    audio = soft_limit(np.asarray(audio, dtype=np.float64))
    for _ in range(5):
        _encode_wav(audio, out_path, bitrate)
        tp = measure_true_peak_db(out_path)
        if tp <= CEILING_DBTP - 0.05:
            return
        # Codec overshoot: trim by the excess (+0.3 dB margin) and re-encode.
        audio = audio * (10.0 ** ((CEILING_DBTP - 0.3 - tp) / 20.0))
    raise RuntimeError(f"{out_path} still above {CEILING_DBTP} dBTP after limiting")


def enforce_peak_ceiling(path: str, lift: bool = False, window: tuple[float, float] = (-2.0, -1.05)) -> bool:
    """Gain-only fit of an existing MP3 into `window` dBTP (one encode generation from the source).

    By default only files above -1.0 dBTP are touched (trimmed); `lift=True` also raises files
    quieter than the window's floor. Returns True if the file was rewritten.
    """
    lo, hi = window
    tp = measure_true_peak_db(path)
    if tp <= CEILING_DBTP and (not lift or tp >= lo):
        return False
    probe = subprocess.run(
        [
            "ffprobe", "-v", "error", "-select_streams", "a:0",
            "-show_entries", "stream=sample_rate,channels,bit_rate", "-of", "csv=p=0", path,
        ],
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip().split(",")
    sample_rate, channels = probe[0], probe[1]
    bit_rate = probe[2] if len(probe) > 2 and probe[2].isdigit() else "96000"
    kbps = f"{max(64, int(round(int(bit_rate) / 1000.0 / 8.0)) * 8)}k"
    aim = (lo + hi) / 2.0
    gain_db = aim - tp
    best: tuple[float, str] | None = None
    tmp_paths: list[str] = []
    try:
        for _ in range(6):
            with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False, dir=os.path.dirname(path)) as tmp:
                tmp_path = tmp.name
            tmp_paths.append(tmp_path)
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loglevel", "error", "-i", path,
                    "-af", f"volume={gain_db:.3f}dB",
                    "-ac", channels, "-ar", sample_rate,
                    "-codec:a", "libmp3lame", "-b:a", kbps, "-write_xing", "1",
                    tmp_path,
                ],
                check=True,
            )
            new_tp = measure_true_peak_db(tmp_path)
            if new_tp <= hi and (best is None or new_tp > best[0]):
                best = (new_tp, tmp_path)
            if lo <= new_tp <= hi:
                break
            # Decoded overs on clipped sources don't scale 1:1 through the encoder: correct and retry.
            gain_db += aim - new_tp
        if best is None:
            raise RuntimeError(f"could not bring {path} under {CEILING_DBTP} dBTP")
        os.replace(best[1], path)
        print(f"  fitted {os.path.basename(path)}: {tp:+.2f} -> {best[0]:+.2f} dBTP")
        return True
    finally:
        for tmp_path in tmp_paths:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)


def one_pole_lowpass(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * math.pi * max(20.0, cutoff_hz))
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    if _lfilter is not None:
        return _lfilter([alpha], [1.0, -(1.0 - alpha)], np.asarray(x, dtype=np.float64), axis=0)
    y = np.empty_like(x)
    acc = np.zeros(x.shape[1], dtype=np.float64) if x.ndim == 2 else 0.0
    for i in range(len(x)):
        acc = acc + alpha * (x[i] - acc)
        y[i] = acc
    return y


def schroeder_reverb_loop(audio: np.ndarray, mix: float = 0.22, rt60: float = 1.1) -> np.ndarray:
    """Applies stereo Schroeder-style early reflections + comb/allpass reverb wrapped circularly for seamless loops."""
    n = len(audio)
    wet = np.zeros_like(audio)
    # 4 prime-length stereo comb delays in samples
    delays = [(1557, 1617), (1491, 1551), (1356, 1422), (1277, 1341)]
    for dl, dr in delays:
        g_l = 10.0 ** (-3.0 * dl / (rt60 * SR))
        g_r = 10.0 ** (-3.0 * dr / (rt60 * SR))
        # Circular 2-pass comb approximation for exact loop boundary continuity
        buf_l = np.zeros(n, dtype=np.float64)
        buf_r = np.zeros(n, dtype=np.float64)
        for pass_idx in range(2):
            for k in range(1, 5):
                shift_l = (dl * k) % n
                shift_r = (dr * k) % n
                buf_l += np.roll(audio[:, 0], shift_l) * (g_l ** k) * (0.28 if pass_idx == 0 else 0.06)
                buf_r += np.roll(audio[:, 1], shift_r) * (g_r ** k) * (0.28 if pass_idx == 0 else 0.06)
        wet[:, 0] += buf_l
        wet[:, 1] += buf_r
    # Soften high frequencies in reverb tail like velvet drapes & wood panels
    wet = one_pole_lowpass(wet, 3200.0)
    return audio * (1.0 - mix * 0.4) + wet * mix


def add_stereo(buf: np.ndarray, start_s: float, sig: np.ndarray, pan: float = 0.0, wrap: bool = False) -> None:
    """Adds a mono or stereo signal into buf with constant-power stereo panning."""
    idx = int(round(start_s * SR))
    m = len(sig)
    pan = max(-1.0, min(1.0, pan))
    gl = math.cos((pan + 1.0) * math.pi / 4.0)
    gr = math.sin((pan + 1.0) * math.pi / 4.0)
    if sig.ndim == 1:
        st = np.stack([sig * gl, sig * gr], axis=1)
    else:
        st = sig
    n = len(buf)
    if wrap:
        indices = (np.arange(m) + idx) % n
        np.add.at(buf, indices, st)
    else:
        if idx < 0:
            st = st[-idx:]
            idx = 0
            m = len(st)
        end = min(n, idx + m)
        if end > idx:
            buf[idx:end] += st[: end - idx]


def synth_upright_bass(
    midi: float, dur_s: float, amp: float = 0.34, rng=None, harmonic: bool = False
) -> np.ndarray:
    """Plucked double bass: woody fundamental, fast-decaying pluck partials, optional
    natural harmonic (a light finger on the octave node: pure, bell-like, long)."""
    n = max(1, int(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)
    # Slight string-pluck pitch sag settling into tune
    freq = f0 * (1.0 + 0.012 * np.exp(-t * 45.0))
    phase = 2.0 * math.pi * np.cumsum(freq) / SR
    if harmonic:
        # Natural harmonic: the octave & twelfth ring, the fundamental is choked.
        body = (
            0.62 * np.sin(2.0 * phase) * np.exp(-t * 1.6)
            + 0.16 * np.sin(3.0 * phase) * np.exp(-t * 3.0)
            + 0.08 * np.sin(phase) * np.exp(-t * 14.0)
        )
    else:
        body = (
            0.72 * np.sin(phase)
            + 0.30 * np.sin(2.0 * phase) * np.exp(-t * 3.5)
            + 0.14 * np.sin(3.0 * phase) * np.exp(-t * 6.5)
            + 0.06 * np.sin(4.0 * phase) * np.exp(-t * 10.0)
        )
    # Plucked-string brightness: upper partials that bloom and die within ~80ms.
    pluck = np.zeros(n, dtype=np.float64)
    for k in range(5, 9):
        pluck += (0.11 / (k - 3.5)) * np.sin(k * phase) * np.exp(-t * (18.0 + k * 6.0))
    body = body + pluck
    # Woody fingerboard thump
    if rng is not None:
        thump = one_pole_lowpass(rng.standard_normal(n), 420.0) * np.exp(-t * 65.0) * 0.25
    else:
        thump = 0.0
    env = (1.0 - np.exp(-t * 160.0)) * np.exp(-t * (2.6 / max(0.25, dur_s)))
    # Smooth tail fade-out on last 25ms
    fade = min(n, int(0.025 * SR))
    if fade > 0:
        env[-fade:] *= np.linspace(1.0, 0.0, fade)
    return (body + thump) * env * amp


def _rhodes_voice(f0: float, t: np.ndarray) -> np.ndarray:
    # Tine-and-tonebar electric piano: 1:1 FM whose index blooms on the attack ("bark")
    # and relaxes into a round, nearly sinusoidal sustain.
    index = 1.25 * np.exp(-t * 7.5) + 0.22
    carrier = np.sin(2.0 * math.pi * f0 * t + index * np.sin(2.0 * math.pi * f0 * t))
    tonebar = 0.24 * np.sin(2.0 * math.pi * f0 * 2.0 * t) * np.exp(-t * 2.2)
    # Soft tine ping, kept low and short so it reads as glassy, not metallic.
    tine = 0.07 * np.sin(2.0 * math.pi * f0 * 7.0 * t) * np.exp(-t * 46.0)
    return carrier + tonebar + tine


def synth_rhodes_note(midi: float, dur_s: float, amp: float = 0.14) -> np.ndarray:
    n = max(1, int(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)
    # A hair of L/R detune (+/-2.5 cents) for a chorused, warm stereo image.
    det = 2.0 ** (2.5 / 1200.0)
    left = _rhodes_voice(f0 / det, t)
    right = _rhodes_voice(f0 * det, t)
    # Two-stage decay: quick tine fall, long warm hum.
    env = (1.0 - np.exp(-t * 180.0)) * (0.62 * np.exp(-t * 1.05) + 0.38 * np.exp(-t * 3.8))
    fade = min(n, int(0.035 * SR))
    if fade > 0:
        env[-fade:] *= np.linspace(1.0, 0.0, fade)
    # Suitcase-style stereo tremolo, gently out of phase.
    trem_l = 1.0 + 0.09 * np.sin(2.0 * math.pi * 4.2 * t)
    trem_r = 1.0 + 0.09 * np.sin(2.0 * math.pi * 4.2 * t + math.pi * 0.8)
    st = np.stack([left * env * trem_l, right * env * trem_r], axis=1) * amp * 0.82
    # Roll off the top like a speaker cabinet for warmth.
    return one_pole_lowpass(st, 3400.0)


def synth_horn(midi: float, dur_s: float, amp: float = 0.16, style: str = "trumpet") -> np.ndarray:
    n = max(1, int(dur_s * SR))
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)
    vib_delay = np.clip((t - 0.14) / 0.18, 0.0, 1.0)
    vib = 1.0 + 0.0055 * vib_delay * np.sin(2.0 * math.pi * 5.2 * t)
    glide = 1.0 - 0.018 * np.exp(-t * 32.0)
    phase = 2.0 * math.pi * np.cumsum(f0 * vib * glide) / SR
    if style == "sax":
        # Rich odd/even reed spectrum
        sig = (
            0.55 * np.sin(phase)
            + 0.34 * np.sin(2 * phase)
            + 0.24 * np.sin(3 * phase)
            + 0.14 * np.sin(4 * phase)
            + 0.08 * np.sin(5 * phase)
        )
        sig = one_pole_lowpass(sig, 2100.0)
    else:
        # Harmon-muted noir trumpet: focused midrange nasal warmth
        sig = (
            0.48 * np.sin(phase)
            + 0.42 * np.sin(2 * phase)
            + 0.28 * np.sin(3 * phase)
            + 0.15 * np.sin(4 * phase)
        )
        sig = one_pole_lowpass(sig, 1850.0)
    attack = 1.0 - np.exp(-t * 28.0)
    release = np.exp(-np.maximum(0.0, t - max(0.05, dur_s - 0.14)) * 16.0)
    fade = min(n, int(0.03 * SR))
    env = attack * release
    if fade > 0:
        env[-fade:] *= np.linspace(1.0, 0.0, fade)
    return sig * env * amp


def synth_brush_ride(kind: str, amp: float, rng) -> np.ndarray:
    if kind == "ride":
        dur = 0.28
        n = int(dur * SR)
        t = np.arange(n) / SR
        # Metallic cymbal partials + high filtered hiss
        ring = (
            np.sin(2 * math.pi * 3140 * t) * 0.22
            + np.sin(2 * math.pi * 4680 * t) * 0.18
            + np.sin(2 * math.pi * 6290 * t) * 0.14
        )
        noise = rng.standard_normal(n)
        noise = noise - one_pole_lowpass(noise, 5500.0)
        env = (1.0 - np.exp(-t * 600.0)) * np.exp(-t * 14.0)
        return (ring + noise * 0.65) * env * amp
    elif kind == "hat":
        dur = 0.06
        n = int(dur * SR)
        t = np.arange(n) / SR
        noise = rng.standard_normal(n)
        noise = noise - one_pole_lowpass(noise, 6200.0)
        env = np.exp(-t * 55.0)
        return noise * env * amp
    else:  # brush swish
        dur = 0.18
        n = int(dur * SR)
        t = np.arange(n) / SR
        noise = one_pole_lowpass(rng.standard_normal(n), 4800.0)
        noise = noise - one_pole_lowpass(noise, 1400.0)
        env = np.sin(math.pi * t / dur) ** 0.8
        return noise * env * amp


def vary_form(chords: list[tuple[list[int], list[int]]], cycles: int = 4) -> list[tuple[list[int], list[int]]]:
    """Extends an 8-bar form to `cycles` x 8 bars with real variation on each pass:
    pass 2 re-voices (lowest note up an octave), pass 3 walks chromatic approaches into
    each next root, pass 4 returns home so the loop seam stays seamless."""
    out: list[tuple[list[int], list[int]]] = []
    form = len(chords)
    for cyc in range(cycles):
        for i, (keys, walk) in enumerate(chords):
            k = list(keys)
            w = list(walk)
            if cyc == 1:
                k = sorted(k[1:] + [k[0] + 12])
            elif cyc == 2:
                next_root = chords[(i + 1) % form][1][0]
                w[3] = next_root + (1 if w[2] > next_root else -1)
            out.append((k, w))
    return out


def render_jazz_act(
    filename: str,
    solo_filename: str | None,
    bpm: float,
    chords: list[tuple[list[int], list[int]]],
    solo_style: str,
    feel: str,
    seed: int,
    bitrate: str = "112k",
):
    rng = np.random.default_rng(seed)
    beat_s = 60.0 / bpm
    bar_s = beat_s * 4.0
    bars = len(chords)
    total_s = bars * bar_s
    n = int(round(total_s * SR))
    rhythm_buf = np.zeros((n, 2), dtype=np.float64)
    solo_buf = np.zeros((n, 2), dtype=np.float64)

    swing = 0.65 if feel in ("swing", "lounge") else (0.58 if feel == "bop" else 0.54)

    for b_idx, (keys, walk) in enumerate(chords):
        bar_t = b_idx * bar_s
        cycle = b_idx // 8

        # 1. Walking upright bass on all 4 quarter notes (plus occasional ghost skip note)
        for q in range(4):
            note_t = bar_t + q * beat_s
            dur = beat_s * 0.92 if feel != "ballad" else beat_s * 1.45
            if feel == "ballad" and q in (1, 3):
                continue
            bass_sig = synth_upright_bass(walk[q], dur, amp=0.33, rng=rng)
            add_stereo(rhythm_buf, note_t, bass_sig, pan=-0.12, wrap=True)
            if feel in ("swing", "bop") and q in (1, 3) and rng.random() < 0.45:
                skip = synth_upright_bass(walk[q] - 2, beat_s * 0.28, amp=0.14, rng=rng)
                add_stereo(rhythm_buf, note_t + swing * beat_s, skip, pan=-0.12, wrap=True)
        # Plucked natural harmonic answering the phrase on every 4th bar (lounge / ballad).
        if feel in ("lounge", "ballad") and b_idx % 4 == 3:
            ping = synth_upright_bass(walk[0] + 12, beat_s * 1.6, amp=0.16, rng=rng, harmonic=True)
            add_stereo(rhythm_buf, bar_t + (3.0 + (swing - 0.5)) * beat_s, ping, pan=-0.18, wrap=True)

        # 2. Rhodes / Acoustic Piano comping voicings
        comp_beats = (
            [0.0, 1.0 + swing, 3.0]
            if feel == "swing"
            else ([0.0, 1.5, 2.0 + swing] if feel == "bop" else [0.0, 2.0 + swing])
        )
        if feel in ("lounge", "ballad") and cycle % 2 == 1:
            # Alternate passes push the "and of 2" and (lounge) anticipate the next bar.
            comp_beats = [0.0, 1.0 + swing, 3.0 + swing] if feel == "lounge" else [0.0, 1.0 + swing, 3.0]
        for cb in comp_beats:
            ct = bar_t + cb * beat_s
            dur = beat_s * (1.8 if feel == "ballad" else 1.1)
            for k_idx, midi in enumerate(keys):
                rh = synth_rhodes_note(midi, dur, amp=0.062)
                add_stereo(rhythm_buf, ct + k_idx * 0.014, rh, pan=0.22, wrap=True)

        # 3. Drums: Swing ride cymbal + 2&4 hi-hat chick + brush swish
        kit_amp = 0.12 if feel == "ballad" else (0.19 if feel == "lounge" else 0.22)
        for q in range(4):
            qt = bar_t + q * beat_s
            ride = synth_brush_ride("ride", kit_amp * (0.95 if q % 2 == 0 else 0.72), rng)
            add_stereo(rhythm_buf, qt, ride, pan=0.32, wrap=True)
            if q in (0, 2) and feel != "ballad":
                skip_ride = synth_brush_ride("ride", kit_amp * 0.58, rng)
                add_stereo(rhythm_buf, qt + swing * beat_s, skip_ride, pan=0.32, wrap=True)
            if q in (1, 3):
                hat = synth_brush_ride("hat", kit_amp * 0.85, rng)
                add_stereo(rhythm_buf, qt, hat, pan=0.28, wrap=True)
            swish = synth_brush_ride("brush", kit_amp * 0.42, rng)
            add_stereo(rhythm_buf, qt + 0.5 * beat_s, swish, pan=-0.22, wrap=True)

        # 4. Subtle ensemble horn pads on turnaround bars (bars 3, 7)
        if b_idx % 8 in (3, 7) and feel != "ballad":
            for midi in keys[-2:]:
                pad = synth_horn(midi + 12, beat_s * 1.4, amp=0.06, style="trumpet")
                add_stereo(rhythm_buf, bar_t + 2.0 * beat_s, pad, pan=-0.28, wrap=True)

        # 5. Featured Solo Stem (active in SOLO / ENCORE)
        if solo_filename:
            if solo_style == "bass":
                # Expressive melodic upright bass solo up an octave
                pattern = [0.0, swing, 1.5, 2.0 + swing, 3.0, 3.0 + swing]
                for step_i, sb in enumerate(pattern):
                    midi = keys[step_i % len(keys)] + (0 if step_i % 3 else 12) - 12
                    s_sig = synth_upright_bass(midi, beat_s * 0.55, amp=0.28, rng=rng)
                    add_stereo(solo_buf, bar_t + sb * beat_s, s_sig, pan=-0.05, wrap=True)
            elif solo_style == "piano":
                # Lyrical upper-register Rhodes/piano solo phrasing
                offsets = [0.0, swing, 1.0 + swing, 2.5, 3.0 + swing]
                for step_i, sb in enumerate(offsets):
                    if rng.random() < 0.18:
                        continue
                    lift = 12 if (step_i == 2) != (cycle == 2) else 0
                    midi = keys[(b_idx + step_i) % len(keys)] + 12 + lift
                    p_sig = synth_rhodes_note(midi, beat_s * 0.85, amp=0.115)
                    add_stereo(solo_buf, bar_t + sb * beat_s, p_sig, pan=0.08, wrap=True)
            else:
                # Tenor sax / muted brass solo
                offsets = [0.0, swing, 1.0 + swing, 2.0, 3.0 + swing]
                for step_i, sb in enumerate(offsets):
                    if (b_idx + step_i) % 5 == 4:
                        continue
                    midi = keys[(b_idx + step_i) % len(keys)] + 12
                    h_sig = synth_horn(midi, beat_s * 0.78, amp=0.145, style="sax")
                    add_stereo(solo_buf, bar_t + sb * beat_s, h_sig, pan=0.05, wrap=True)

    rhythm_wet = schroeder_reverb_loop(rhythm_buf, mix=0.22, rt60=1.05)
    write_mp3(rhythm_wet, os.path.join(MUSIC_DIR, filename), bitrate=bitrate)
    if solo_filename:
        solo_wet = schroeder_reverb_loop(solo_buf, mix=0.26, rt60=1.2)
        write_mp3(solo_wet, os.path.join(MUSIC_DIR, solo_filename), bitrate=bitrate)
    print(f"Rendered {filename} ({bars} bars @ {bpm} BPM = {total_s:.3f}s)")


def render_ambience_bed():
    """20s seamless casino floor lounge murmur + distant ice & soft chime shimmer."""
    rng = np.random.default_rng(777)
    dur = 20.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    # Brown/pink murmur shaped into warm muffled room chatter
    white = rng.standard_normal((n, 2))
    murmur = one_pole_lowpass(white, 520.0) * 0.08
    # Slow breathing amplitude swells so it feels like live crowd ebb
    swell_l = 0.72 + 0.28 * np.sin(2 * math.pi * 0.15 * t)
    swell_r = 0.72 + 0.28 * np.sin(2 * math.pi * 0.15 * t + 1.4)
    bed = np.stack([murmur[:, 0] * swell_l, murmur[:, 1] * swell_r], axis=1)
    # Distant faint glass clinks and muted mechanical sparkles
    for i in range(14):
        at = (i * 1.41 + 0.3) % (dur - 0.5)
        pan = math.sin(i * 1.9) * 0.7
        hz = 2100 + (i % 5) * 340
        nt = np.arange(int(0.45 * SR)) / SR
        clink = (np.sin(2 * math.pi * hz * nt) + 0.5 * np.sin(2 * math.pi * hz * 1.52 * nt)) * np.exp(-nt * 12.0) * 0.028
        add_stereo(bed, at, clink, pan=pan, wrap=True)
    bed = schroeder_reverb_loop(bed, mix=0.3, rt60=1.4)
    write_mp3(bed, os.path.join(SFX_DIR, "ambience-floor.mp3"), bitrate="96k")


def render_sfx():
    rng = np.random.default_rng(999)

    def make_buf(sec: float) -> tuple[np.ndarray, np.ndarray]:
        n = int(sec * SR)
        return np.zeros((n, 2), dtype=np.float64), np.arange(n) / SR

    # 1. win-1, win-2
    for v_idx, notes in enumerate([[60, 64, 67, 71, 74, 79], [62, 66, 69, 73, 76, 81]], 1):
        buf, _ = make_buf(1.5)
        for i, m in enumerate(notes):
            rh = synth_rhodes_note(m, 0.85, amp=0.18)
            add_stereo(buf, i * 0.075, rh, pan=(i - 2.5) * 0.12)
        buf = schroeder_reverb_loop(buf, mix=0.22, rt60=0.8)
        write_mp3(buf, os.path.join(SFX_DIR, f"win-{v_idx}.mp3"), bitrate="96k")

    # 2. jackpot
    buf, _ = make_buf(2.8)
    arp = [60, 64, 67, 72, 76, 79, 84, 88]
    for i, m in enumerate(arp):
        rh = synth_rhodes_note(m, 1.1, amp=0.17)
        add_stereo(buf, i * 0.065, rh, pan=(i - 3.5) * 0.16)
    for m in [60, 64, 67, 72]:
        horn = synth_horn(m, 1.6, amp=0.16, style="trumpet")
        add_stereo(buf, 0.55, horn, pan=0.0)
    buf = schroeder_reverb_loop(buf, mix=0.28, rt60=1.2)
    write_mp3(buf, os.path.join(SFX_DIR, "jackpot.mp3"), bitrate="96k")

    # 3. lose-1, lose-2 & bust
    for v_idx, pair in enumerate([(48, 43), (46, 41)], 1):
        buf, _ = make_buf(0.95)
        for i, m in enumerate(pair):
            b = synth_upright_bass(m, 0.45, amp=0.34, rng=rng)
            add_stereo(buf, i * 0.18, b, pan=-0.1)
        write_mp3(buf, os.path.join(SFX_DIR, f"lose-{v_idx}.mp3"), bitrate="96k")

    buf, _ = make_buf(0.85)
    for i, m in enumerate([50, 47, 43]):
        b = synth_upright_bass(m, 0.35, amp=0.32, rng=rng)
        add_stereo(buf, i * 0.11, b, pan=0.0)
    write_mp3(buf, os.path.join(SFX_DIR, "bust.mp3"), bitrate="96k")

    # 4. applause-1, applause-2
    for v_idx in (1, 2):
        buf, t = make_buf(2.2)
        for i in range(68):
            at = 0.04 + i * 0.025 + rng.uniform(-0.01, 0.01)
            swell = math.sin(math.pi * (i + 1) / 70.0) ** 0.85
            cn = int(0.055 * SR)
            ct = np.arange(cn) / SR
            clap = one_pole_lowpass(rng.standard_normal(cn), 2600 + rng.uniform(-600, 900))
            clap = clap - one_pole_lowpass(clap, 750.0)
            clap *= np.exp(-ct * 62.0) * (0.09 + 0.18 * swell)
            add_stereo(buf, at, clap, pan=rng.uniform(-0.75, 0.75))
        buf = schroeder_reverb_loop(buf, mix=0.25, rt60=0.9)
        write_mp3(buf, os.path.join(SFX_DIR, f"applause-{v_idx}.mp3"), bitrate="96k")

    # 5. wheel-spin & wheel-tick-1/2
    buf, t = make_buf(2.4)
    whir = one_pole_lowpass(rng.standard_normal(len(t)), 540.0) * np.sin(math.pi * t / 2.4) * 0.16
    buf += np.stack([whir, whir], axis=1)
    tick_t = 0.05
    step = 0.045
    while tick_t < 2.2:
        kn = int(0.03 * SR)
        kt = np.arange(kn) / SR
        peg = (np.sin(2 * math.pi * 840 * kt) * 0.2 + one_pole_lowpass(rng.standard_normal(kn), 2800) * 0.15) * np.exp(-kt * 95.0)
        add_stereo(buf, tick_t, peg, pan=0.0)
        tick_t += step
        step *= 1.08
    write_mp3(buf, os.path.join(SFX_DIR, "wheel-spin.mp3"), bitrate="96k")

    for v_idx, hz in enumerate([780.0, 860.0], 1):
        buf, _ = make_buf(0.08)
        kn = int(0.045 * SR)
        kt = np.arange(kn) / SR
        peg = (np.sin(2 * math.pi * hz * kt) * 0.25 + one_pole_lowpass(rng.standard_normal(kn), 3200) * 0.2) * np.exp(-kt * 88.0)
        add_stereo(buf, 0.0, peg, pan=0.0)
        write_mp3(buf, os.path.join(SFX_DIR, f"wheel-tick-{v_idx}.mp3"), bitrate="96k")

    # 6. slot-spin, slot-stop-1/2, slot-near-miss
    buf, t = make_buf(1.6)
    hum = (np.sin(2 * math.pi * 130 * t) * 0.06 + one_pole_lowpass(rng.standard_normal(len(t)), 900) * 0.12) * np.sin(math.pi * t / 1.6)
    buf += np.stack([hum, hum], axis=1)
    for i in range(18):
        kn = int(0.025 * SR)
        kt = np.arange(kn) / SR
        clk = np.sin(2 * math.pi * (420 + i * 18) * kt) * np.exp(-kt * 90.0) * 0.12
        add_stereo(buf, i * 0.075, clk, pan=0.0)
    write_mp3(buf, os.path.join(SFX_DIR, "slot-spin.mp3"), bitrate="96k")

    for v_idx, hz in enumerate([180.0, 210.0], 1):
        buf, _ = make_buf(0.14)
        kn = int(0.1 * SR)
        kt = np.arange(kn) / SR
        clack = (np.sin(2 * math.pi * hz * kt) * 0.4 + one_pole_lowpass(rng.standard_normal(kn), 1800) * 0.25) * np.exp(-kt * 38.0)
        add_stereo(buf, 0.0, clack, pan=0.0)
        write_mp3(buf, os.path.join(SFX_DIR, f"slot-stop-{v_idx}.mp3"), bitrate="96k")

    buf, t = make_buf(0.85)
    rise = np.sin(2 * math.pi * np.cumsum(np.linspace(520.0, 1040.0, len(t))) / SR) * np.sin(math.pi * t / 0.85) * 0.18
    buf += np.stack([rise, rise], axis=1)
    write_mp3(buf, os.path.join(SFX_DIR, "slot-near-miss.mp3"), bitrate="96k")

    # 7. drink-pour, glass-clink, sip
    buf, t = make_buf(0.95)
    pour = one_pole_lowpass(rng.standard_normal(len(t)), 1900.0)
    pour = (pour - one_pole_lowpass(pour, 500.0)) * np.sin(math.pi * t / 0.7) * 0.2
    buf += np.stack([pour, pour], axis=1)
    for i, hz in enumerate([2349.0, 3136.0]):
        kn = int(0.35 * SR)
        kt = np.arange(kn) / SR
        ice = np.sin(2 * math.pi * hz * kt) * np.exp(-kt * 16.0) * 0.14
        add_stereo(buf, 0.48 + i * 0.06, ice, pan=0.1)
    write_mp3(buf, os.path.join(SFX_DIR, "drink-pour.mp3"), bitrate="96k")

    buf, _ = make_buf(1.1)
    kn = int(1.0 * SR)
    kt = np.arange(kn) / SR
    crystal = (
        0.22 * np.sin(2 * math.pi * 2093 * kt)
        + 0.14 * np.sin(2 * math.pi * 3322 * kt)
        + 0.08 * np.sin(2 * math.pi * 4978 * kt)
    ) * np.exp(-kt * 5.2)
    add_stereo(buf, 0.0, crystal, pan=0.0)
    write_mp3(buf, os.path.join(SFX_DIR, "glass-clink.mp3"), bitrate="96k")

    buf, _ = make_buf(0.42)
    kn = int(0.35 * SR)
    kt = np.arange(kn) / SR
    sip_sig = (np.sin(2 * math.pi * 2637 * kt) * 0.14 * np.exp(-kt * 12.0)) + (
        one_pole_lowpass(rng.standard_normal(kn), 1500.0) * np.sin(math.pi * kt / 0.35) * 0.1
    )
    add_stereo(buf, 0.0, sip_sig, pan=0.0)
    write_mp3(buf, os.path.join(SFX_DIR, "sip.mp3"), bitrate="96k")

    # 8. step-1, step-2, card-flip, allin
    for v_idx, pitch in enumerate([88.0, 96.0], 1):
        buf, _ = make_buf(0.16)
        kn = int(0.12 * SR)
        kt = np.arange(kn) / SR
        heel = (np.sin(2 * math.pi * pitch * kt) * 0.25 + one_pole_lowpass(rng.standard_normal(kn), 520.0) * 0.22) * np.exp(-kt * 42.0)
        add_stereo(buf, 0.0, heel, pan=-0.05 if v_idx == 1 else 0.05)
        write_mp3(buf, os.path.join(SFX_DIR, f"step-{v_idx}.mp3"), bitrate="96k")

    buf, _ = make_buf(0.22)
    kn = int(0.16 * SR)
    kt = np.arange(kn) / SR
    snap = (one_pole_lowpass(rng.standard_normal(kn), 3800.0) * 0.34 + np.sin(2 * math.pi * 340 * kt) * 0.12) * np.exp(-kt * 32.0)
    add_stereo(buf, 0.0, snap, pan=0.0)
    write_mp3(buf, os.path.join(SFX_DIR, "card-flip.mp3"), bitrate="96k")

    buf, _ = make_buf(1.2)
    for m in [48, 55, 60, 64]:
        h = synth_horn(m, 0.95, amp=0.14, style="trumpet")
        add_stereo(buf, 0.04, h, pan=0.0)
    write_mp3(buf, os.path.join(SFX_DIR, "allin.mp3"), bitrate="96k")

    # 9. dice-tap-1, dice-tap-2: one resin die tapping felt over a wood rail.
    for v_idx, (body_hz, clack_hz, bounce) in enumerate([(250.0, 900.0, False), (236.0, 960.0, True)], 1):
        buf, _ = make_buf(0.3)
        render_dice_tap(buf, 0.004, body_hz, clack_hz, 1.0, rng)
        if bounce:
            # A small settle-bounce after the first hit.
            render_dice_tap(buf, 0.062, body_hz * 1.04, clack_hz * 1.03, 0.34, rng)
        write_mp3(buf, os.path.join(SFX_DIR, f"dice-tap-{v_idx}.mp3"), bitrate="96k")
    print("Rendered ambience + 22 foley SFX MP3s.")


def render_dice_tap(buf: np.ndarray, at: float, body_hz: float, clack_hz: float, gain: float, rng) -> None:
    """Crisp ~40ms resin click + ~250Hz felt body + ~900Hz resin clack. All partials are
    damped within tens of milliseconds, so there is no metallic (chip-like) ring."""
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    # Click transient: band-limited noise, ~3ms decay, carrying the 'crisp' edge (~40ms total).
    noise = rng.standard_normal(n)
    click = one_pole_lowpass(noise, 7000.0) - one_pole_lowpass(noise, 1800.0)
    click = click * np.exp(-t * 320.0) * 0.55
    # Felt body: a soft, quickly damped thump with a tiny downward pitch settle.
    body_phase = 2.0 * math.pi * np.cumsum(body_hz * (1.0 + 0.06 * np.exp(-t * 60.0))) / SR
    body = np.sin(body_phase) * (1.0 - np.exp(-t * 900.0)) * np.exp(-t * 48.0) * 0.42
    felt = one_pole_lowpass(rng.standard_normal(n), 420.0) * np.exp(-t * 70.0) * 0.5
    # Resin clack: hard plastic knock, two inharmonic modes damped in ~25ms (no ring).
    clack = (
        np.sin(2.0 * math.pi * clack_hz * t) * 0.3
        + np.sin(2.0 * math.pi * clack_hz * 1.71 * t) * 0.12
    ) * np.exp(-t * 95.0)
    sig = (click + body + felt + clack) * gain * 1.1
    add_stereo(buf, at, sig, pan=0.0)


def enforce_library_ceiling() -> None:
    """Every MP3 under public/audio must sit at or below -1.0 dBTP."""
    worst = []
    for folder in (SFX_DIR, MUSIC_DIR):
        for name in sorted(os.listdir(folder)):
            if not name.endswith(".mp3"):
                continue
            path = os.path.join(folder, name)
            enforce_peak_ceiling(path)
            worst.append((measure_true_peak_db(path), name))
    worst.sort(reverse=True)
    print(f"True-peak ceiling OK: loudest file {worst[0][1]} at {worst[0][0]:+.2f} dBTP (limit {CEILING_DBTP:+.1f}).")


if __name__ == "__main__":
    HOUSE_CHORDS = [
        ([53, 56, 60, 62], [38, 41, 44, 42]),
        ([53, 56, 59, 62], [43, 41, 38, 37]),
        ([51, 55, 58, 62], [36, 38, 39, 45]),
        ([51, 55, 60, 63], [44, 43, 41, 42]),
        ([53, 58, 61, 65], [43, 46, 49, 47]),
        ([52, 55, 58, 61], [36, 40, 43, 40]),
        ([51, 55, 56, 60], [41, 43, 44, 36]),
        ([53, 56, 59, 63], [43, 47, 41, 39]),
    ]
    BALLAD_CHORDS = [
        ([55, 58, 62, 65], [39, 43, 46, 43]),
        ([51, 55, 58, 62], [36, 39, 43, 39]),
        ([56, 60, 63, 67], [41, 44, 48, 44]),
        ([56, 60, 63, 67], [34, 41, 46, 38]),
        ([53, 58, 62, 65], [43, 46, 50, 46]),
        ([55, 58, 60, 63], [44, 48, 51, 48]),
        ([53, 56, 59, 63], [44, 47, 51, 47]),
        ([55, 58, 60, 65], [39, 46, 43, 39]),
    ]

    # Stage acts 1-3 play the CC-licensed recordings (bar-jazz / coffee-black / acoustic-jazz),
    # so only the house set and the torch ballad (+ its same-grid, same-key solo stem) are
    # synthesized here, each as a 32-bar varied form.
    render_jazz_act("house-lounge.mp3", None, 74.0, vary_form(HOUSE_CHORDS), "piano", "lounge", seed=101, bitrate="96k")
    render_jazz_act(
        "golden-ballad.mp3",
        "golden-ballad-solo.mp3",
        72.0,
        vary_form(BALLAD_CHORDS),
        "piano",
        "ballad",
        seed=505,
        bitrate="96k",
    )
    render_ambience_bed()
    render_sfx()
    enforce_library_ceiling()
