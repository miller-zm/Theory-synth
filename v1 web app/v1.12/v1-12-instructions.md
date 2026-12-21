# V1.12 Instructions — Settings & Appearance Menu, Unified Clock Sync & Audio Polish

Update the V1.11 web synthesizer emulator into V1.12. Keep ALL existing V1.11 functionality, rotary drag behavior, Orchid-inspired rounded industrial geometry, decorative speaker grilles, MacBook Pro 14" / Fullscreen scaling, and comprehensive Help manual intact.

---

## 1. Settings Menu & Appearance Themes (Top Bar)

* Add a **`Settings`** button on the top bar (matching the style of the `Help` and `Fullscreen` buttons). Clicking it opens a clean overlay modal with organized sections for miscellaneous preferences.
* Include an **`Appearance`** section inside Settings (purely visual — does not affect functionality):
  * **Chassis Color Themes** (updating `--chassis-hood-*`, `--chassis-face-*`, `--chassis-lip-accent`, and ink tokens while keeping the 24-key keyboard frosted white):
    * **Pastel Rainbow:** Pastel Red, Pastel Orange, Pastel Yellow, Pastel Green, Pastel Blue, Pastel Purple (V1.11 default), Pastel Pink
    * **Warm Studio Beige** (the V1.10 sand/pearl palette)
    * **Matte Obsidian / Black** (sleek dark hardware chassis with high-contrast silk-screened ink)
    * **Bonus Curated Combos:** e.g., Sage & Cream, Slate & Sand, Midnight Plum
  * **Accent Color Selector:** Allow changing the global orange accent color (used for knob position notches, Rolodex active text, and accent indicators) to a set of tasteful options (e.g., Orange, Coral, Amber Gold, Mint Teal, Electric Blue, Lavender, Soft Rose).

---

## 2. Unified Master Clock Sync (Metronome, Progression & Recording Loop)

* Establish **one single master clock** driven by the active **Metronome BPM** and **Time Signature**.
* **Shared Beat 1 Alignment:** Beat 1 of the master measure is always the start of the Recording Loop and the Progression Loop measure boundary.
* **Seamless Phase Locking:** Whenever **any one** of the three systems (`Metronome`, `Progression Loop`, `Recording Loop`) is already running and the user starts **either of the other two**, automatically quantize/lock the newly started system to the active master clock so all three stay strictly aligned in tempo and measure phase with zero drift.

---

## 3. Recording Loop Volume Fix

* Wire the **Recording / Loop `Vol` knob** directly to the actual gain node of the **loop playback audio output** so turning it smoothly scales the volume of recorded layers in real time (while still updating the centered numeric readout on the OLED screen).

---

## 4. Audio Polish: Built-In Soft Reverb

* Add a subtle, tasteful **reverb effect** (e.g., Web Audio `ConvolverNode` / algorithmic impulse response or Tone.js `Reverb` / `Freeverb`) routed to **all synth tones** so every patch sounds warmer, softer, and less dry/harsh. Keep the mix balanced so chords stay clear and never muddy.

---

## 5. Music Theory & OLED Readout Updates

* **Interval Label Fix:** Change the **`12th`** interval label to **`Octave`** wherever it appears.
* **`sus2` Chord Recognition:** Add **`sus2`** (`[0, 2, 7]`) detection to the chord readout engine so playing a `sus2` shape manually on the keyboard displays `sus2` cleanly on the OLED output screen. *(Do **not** add a `sus2` chord button to the Chords menu.)*
* **Inversion Readout to OLED:** Whenever the `Inv` button is pressed to cycle inversions (`Root` → `1st Inv` → `2nd Inv`, etc.), briefly display the active inversion state on the **OLED Output Screen**.

---

## 6. Hardware Control Consistency & Cleanup

* **Remove Lights from Toggles:** Remove the LED indicator lights from the **`Chord Guide`**, **`Key Lock`**, and **`White-Key Map`** buttons. Instead, show their active state cleanly by keeping them **visibly depressed** (`translateY` + recessed shadow state) when turned on.
* **Uniform Knob Accent Lines:** Audit **every rotary knob** on the synth (`Root`, `Scale`, `Prog`, `Tone`, `Beat`, `Time`, `BPM`, Master `Vol`, Metro `Vol`, Loop `Vol`, Prog `Vol`). Some knobs are currently missing their accented position line — make sure **all** knobs feature an identical, crisp accented indicator notch.
* **Matched Play Button Sizes:** Make the **two play/stop buttons on the right side** (Progression Play/Stop and Metronome Play/Stop) the **exact same width and height**.