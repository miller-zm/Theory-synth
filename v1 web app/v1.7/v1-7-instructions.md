Update the web emulator from V1.6 to V1.7 with the following functional, audio, and layout changes. **Preserve the realistic light-colored hardware aesthetic (frosted/opaque white keybed, brushed aluminum dials, recessed OLED screen) and keep all section dimensions fixed.**

---

### 1. Header & Versioning

* Update the top-left version label from `V1.6` to `V1.7`.

---

### 2. Chords Section (Seamless Switching & Full-Area Layout)

* **Remove `"CHORDS"` text label.**
* **Expand chord buttons to fill the entire `Chords` section** (clean, balanced padding, no wasted empty header space).
* **Seamless chord switching while holding keys:**
  * Currently, pressing/switching a chord button while holding a note or chord cuts the sound out.
  * **Fix:** Keep track of all currently held key pitches. When any chord button (`M`, `m`, `°`, `7`, `9`, `sus4`, `Auto`, or `Inversion`) is toggled while a key is held down, **immediately re-voice/transition** to the new chord seamlessly without cutting out to silence or getting stuck.
* **Drum Kit state fix:** When `Drum Kit` is selected in the Tone dropdown, automatically **deselect all active chord buttons** (`M`, `m`, `°`, `7`, `9`, `sus4`, `Auto`) in addition to blanking out the Scale, Chords, and Progression sections.

---

### 3. Single Push-Encoder Progression Knob (Up to 10 Chords)

Replace the 4 separate progression knobs with **one single clickable rotary knob (push-encoder)** to save space and allow variable-length progressions:

* **Spin to choose:** Spinning the knob smoothly cycles through **all available chords** in the current key/scale (fix the bug where spinning previously stopped after moving to the next chord) **plus a `(blank)` / no-chord option**.
* **Press/click knob to lock & advance:** Clicking/pressing down on the knob confirms the chord for the active progression slot and **advances to the next slot**.
  * Example: Spin to `C` → press → spin to `Em` → press → spin to `G` → press → spin to `(blank)` → press. This locks in a **3-measure loop** (`C – Em – G`).
* **Maximum length:** Support up to **10 chords** total in a progression. Selecting `(blank)` ends the progression immediately after the previous chord.
* **OLED Output Screen Highlight:** Highlight whichever progression position is currently being edited/selected in a **distinct accent color** on the output screen so the user always knows which slot they are dialing in.
* **Section cleanup:**
  * **Remove the `Reset` button** from the Progression section.
  * **Remove the `"Loop"` text** from the loop button — display **only the triangle (`▶`) / square (`■`) icon**.

---

### 4. Scale Section (`Find` Button Style)

* Restyle the **`Find`** button under the Scale menu so it matches the **exact same realistic hardware button style** (molded matte cap, subtle bevel, embossed text, press depth) as the rest of the buttons on the instrument.

---

### 5. Separate Metronome / Drum Beat Volume Slider

* Add a **separate volume slider** for the **Metronome / Drum Beat** channel.
* When adjusted, display a **temporary centered volume readout** inside the recessed OLED output screen (matching the exact vertical/horizontal centering and typography of the main `VOL` and `BPM` readouts).

---

### 6. Record / Looper Beat-Snapping Fixes

* **Smart start alignment & minimum 4-beat count-in:**
  * If the **Metronome / Drum Beat** or **Progression Loop** is already running when `Record` is pressed, wait and start recording cleanly on the **first beat (beat 1)** of the next measure—ensuring there are **at least 4 full beats** between pressing `Record` and the actual start of recording.
* **Snapped recording stop:**
  * When stopping recording while the **Metronome / Drum Beat** or **Progression Loop** is active, **snap the end of the recording** to the **end of the current measure** so the captured loop always stays tightly in sync.