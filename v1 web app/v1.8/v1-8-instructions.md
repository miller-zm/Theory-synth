Update the web emulator from V1.7 to V1.8 with the following functional, audio, and layout changes. **Preserve the realistic light-colored hardware aesthetic (frosted/opaque white keybed, brushed aluminum dials, recessed OLED screen) and keep all section dimensions fixed.**

---

### 1. Header, Versioning & Built-in Help Page

* Update the top-left version label from `V1.7` to `V1.8`.
* **Add a `Help` button/link on the top bar:** Clicking it opens a clean, well-organized overlay/modal (or dedicated view with a clear Close/Back button) explaining **every section of the synth and all of its capabilities**:
  * Scale section (Root dial, Scale Type Rolodex, `Find` scale detector)
  * Chords section (`Auto`, `M`, `m`, `°`, `7`, `9`, `sus4`, `Inversion`, seamless switching)
  * Progression push-encoder (spin to select, press to lock/advance, `(blank)` to end loop, up to 10 chords)
  * Metronome (BPM, Tap Tempo, style dial, `4/4` / `3/4`, dedicated volume)
  * Tone selector (including `Drum Kit` mode)
  * Record / Loop bay (count-in, overdubbing, Undo last layer, Clear, snapped stop, dedicated volume)
  * Keyboard bar (`Chord Guide`, `Key Lock`, `White-Key Map`, `- / + Oct`, `Block / Strum / Arp`)
  * Laptop keyboard mapping (`A`–`'` lower octave, `Q` upper octave) and Web MIDI support.

---

### 2. Progression Section Cleanup

* **Delete the `"PROGRESSION"` text label.**
* **Delete the blue text** that displays the active slot number.
* **Remove the bounding box / panel border** around the Progression section so the controls sit cleanly directly on the chassis.
* **Move the push-encoder knob and the play/stop button (`▶` / `■`) flush to the left side** of that area.

---

### 3. Knob Controls & New Rolodex Knobs (Tone & Metronome)

* **Reverse scroll/drag direction on ALL knobs:** Invert the mouse wheel / click-and-drag polarity on every rotary knob (Scale Root, Scale Type, Progression, Tone, and Metronome Style) so spinning/scrolling feels natural in the opposite direction.
* **Rename `"DRUM BEAT"` to `"METRONOME"`.**
* **Replace both dropdowns (`Tone` and `Metronome` style) with two side-by-side unlabeled rotary knobs:**
  * Remove all text labels on/around the two knobs themselves.
  * When either knob is turned, display a **smooth vertical Rolodex readout** on the recessed **OLED output screen** (bright centered active selection, smaller dimmed neighbors above and below).

---

### 4. Key Lighting Color Update

* **Change the white light-up color** (used for `"Other"` / non-chord-tone notes that aren't Root, 3rd, 5th, 7th, or 9th) to a **new, distinct color** that stands out clearly against the white keybed (e.g., vibrant **magenta / coral pink** or **gold / teal**—distinct from the existing Root, 3rd, 5th, and 7/9 colors).
* Update the **color legend on the OLED output screen** to match this new color.

---

### 5. Record / Loop Section & Volume Slider

* **Shrink the Record / Loop section:** Reduce its footprint significantly so it only takes up the space it actually needs, keeping **all existing functionality** (1-measure / 4-beat count-in, overdubbing layers, Stop/Play from start, Delete Last Layer, Delete All, measure-snapped stop) completely intact.
* **Add a dedicated Recording Playback Volume slider:** Control the volume of the looped recording independently of live keyboard play and the metronome.
  * When adjusted, show a **temporary centered volume readout** inside the OLED output screen matching the exact style and centering of the main `VOL`, `BPM`, and Metronome volume readouts.

---

### 6. Tuning Standard Verification

* **Ensure `A4` is tuned strictly to `440 Hz`** across all oscillators, synth tones, chord calculations, and MIDI-to-frequency conversions (equal temperament: $f = 440 \times 2^{(n - 69)/12}$).