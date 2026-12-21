Update the web emulator from V1.4 to V1.5 with the following functional and layout changes. **Preserve the realistic light-colored hardware aesthetic (frosted white upper keys, opaque keybed, brushed aluminum dials, recessed OLED screen) and keep all section dimensions fixed.**

---

### 1. Header & Versioning

* Update the top-left version label from `V1.4` to `V1.5`.

---

### 2. Chords Section ("Auto" Mode & Orchid-Style Layout)

* **New `Auto` Mode Toggle:** Add an `Auto` button/toggle in the `CHORDS` section.
  * When `Auto` is **ON**:
    * Disable all manual chord type buttons (`M`, `m`, `°`, `7`, `9`, `sus4`).
    * Pressing any in-scale key automatically plays the **diatonic triad** rooted on that note using only notes from the currently selected scale.
    * Example in **Major**: `I` = Major, `ii` = Minor, `iii` = Minor, `IV` = Major, `V` = Major, `vi` = Minor, `vii°` = Diminished.
    * Apply the same diatonic stacking logic across **all 7 supported scales** (e.g., Natural Minor: `i, ii°, III, iv, v, VI, VII`, Harmonic Minor: `i, ii°, III+, iv, V, VI, vii°`, Melodic Minor, Pentatonic, Blues).
  * When `Auto` is **OFF**: Manual chord buttons operate normally.
* **Uncrowd & Restyle Chord Buttons:**
  * Give the `CHORDS` section more breathing room/padding so buttons don't feel cramped.
  * Style the chord buttons to look similar to the **Telepathic Instruments Orchid** chord buttons (sleek, tactile, well-spaced rectangular/square hardware keys with clean rounded corners and crisp embossed legends).
  * **Reduce the size** of the **Inversion** button so it stays compact and unobtrusive.

---

### 3. Scale Section (Dual Unlabeled Knobs & Rolodex Output)

* Replace the **Major/Minor switch** and **Pentatonic button** with a **second unlabeled rotary knob** (click-and-drag controllable just like the root knob).
* **7 Supported Scales** (in exact cycle order):
  1. `Major`
  2. `Major Pentatonic`
  3. `Natural Minor`
  4. `Harmonic Minor`
  5. `Melodic Minor`
  6. `Minor Pentatonic`
  7. `Blues Scale`
* **Scale Type Rolodex Pop-up (OLED Screen):**
  * When the scale type knob is turned, display the scales inside the output screen like a **vertical Rolodex**: the currently selected scale appears **bright and centered**, while adjacent scales appear **smaller and dimmer above and below** it. Not all 7 scales need to be visible at once.
* **Scale Root Knob Pop-up (OLED Screen):**
  * Keep the **circular Circle of Fifths** feel when turning the root selector knob—only a partial arc/subset of letters needs to be visible on the screen at once, with the active root **bright and centered** and neighboring keys dimmer along the curve.
* **Longer Pop-up Visibility:** Increase the timeout duration that **any** non-permanent overlay/pop-up (Scale Root, Scale Type, BPM) remains visible on the output screen before fading back.

---

### 4. Output Screen Restructuring & Permanent Readouts

* **Shrink Horizontal Width:** Reduce the horizontal width of the recessed OLED output screen so it is only as wide as needed for the active readouts—freeing up space for the new **Record / Looper** section.
* **Permanent Scale Readout:** Always display the currently selected scale (e.g., `C Major`, `A Blues Scale`) permanently on the output screen.
* **Permanent Progression Readout:** Show all 4 progression slots permanently on the output screen **aligned above the 4 progression knobs**, displaying **both Roman numeral notation and chord name** for each slot (e.g., `I C`, `ii Dm`, `IV F`, `V G`).
* **Temporary BPM Readout:** Move the live BPM number off the main chassis and onto the **output screen**, appearing only when the BPM slider is adjusted or Tap Tempo is pressed, then disappearing shortly after.

---

### 5. Progression Section Layout

* Comfortably **squash the 4 progression knobs closer together** toward the **left side** of the Progression section, and reduce the section width accordingly to eliminate unused space.
* **Remove the chord text readings from underneath** the 4 progression knobs (they now live permanently in the OLED output screen directly above the knobs).

---

### 6. Drum Beat / BPM Tap Tempo

* Add a **Tap Tempo (`Tap`) button** right next to the BPM slider. Tapping it repeatedly calculates and updates the BPM (clamped within the `30–200` BPM range) and triggers the temporary BPM readout on the output screen.

---

### 7. New Record / Looper Section (In the Freed-Up Space)

Place a dedicated **Record / Loop** hardware bay in the open space created by shrinking the output screen and progression section.

* **Keyboard-only capture:** Records **only** notes/chords played on the keyboard (and MIDI input)—do **not** record the drum beat/metronome.
* **Controls (4 tactile hardware buttons):**
  1. **Record (`●`):**
     * *Idle / Stopped:* Starts recording Layer 1.
     * *While recording:* Stops recording and immediately begins **looping** the captured performance.
     * *While looping:* Starts **overdubbing/recording a new layer** on top of the existing loop(s). Pressing again stops recording that layer and keeps looping all layers together.
  2. **Stop / Play (`■` / `▶`):**
     * Stops loop playback **without deleting any layers**.
     * Starting playback again always launches cleanly from the **beginning of the loop**.
  3. **Delete Last Layer (`Undo` / `Del`):** Removes **only the most recent** recorded layer while leaving earlier layers intact.
  4. **Delete All (`Clear`):** Deletes **all recorded layers** and stops loop playback immediately.
* Include a subtle LED indicator showing recording (red), looping/playing (amber/green), and layer count (e.g., `L1`, `L2`).