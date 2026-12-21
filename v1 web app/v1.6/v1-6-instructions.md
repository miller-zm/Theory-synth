Update the web emulator from V1.5 to V1.6 with the following functional, audio, and layout changes. **Preserve the realistic light-colored hardware aesthetic (frosted/opaque keybed, brushed aluminum dials, recessed OLED screen) and keep all section dimensions fixed.**

---

### 1. Header & Versioning

* Update the top-left version label from `V1.5` to `V1.6`.

---

### 2. Record / Looper Fixes (Count-In & Held Notes)

* **One-measure count-in before Layer 1:**
  * Before recording the very first layer, play an **unrecorded 1-measure count-in** (using the active time signature, `4/4` or `3/4`) so the player has time to come in cleanly.
  * **Clock alignment:** If the **Drum Beat** or **Progression Looper** is already active, align both the count-in beats and the exact start of recording to the next measure/beat boundary so everything stays tightly in phase.
* **Capture held notes & progression audio across the recording boundary:**
  * If a key is pressed right **before** recording starts and is still being **held down** when recording begins, capture its sustained sound starting at beat 1 of the recording (injecting an initial note-on event at `t = 0` of the loop buffer).
  * Ensure all audio triggered by both the keyboard **and** the progression loop while recording is captured accurately—even if the initial press occurred slightly before the record window opened.

---

### 3. Tone Dropdown: Drum Kit Mode

* Add a **`Drum Kit`** option to the Tone selector dropdown.
* Map each of the **24 keys** to a distinct synthesized percussion/drum sound (e.g., kick, snare, clap, closed hat, open hat, toms, rim, cowbell, crash, ride, shaker, perc hits—all generated offline via Tone.js/Web Audio).
* **Drum Kit UI state:** When `Drum Kit` is selected:
  * Visually **blank out / dim** the **`Scale`**, **`Chords`**, and **`Progression`** sections (no active labels/lights).
  * **Disable** the **`Chord Guide`** and **`Key Lock`** toggles.

---

### 4. Output Screen Readouts (Volume & Tempo)

* **Volume readout:** Changing the `VOL` slider triggers a temporary readout inside the recessed OLED output screen.
* **Centering & matching typography:** Center **both** the **Volume** readout and the **Tempo (BPM)** readout **vertically and horizontally** inside the output screen using the exact same text style and size.

---

### 5. Keyboard Color & Greyed-Out State Unification

* **Identical white color for all unlit active keys:** Make both the lower row ("white keys") and the upper accidental row ("black keys") the **exact same white color** when unlit and accessible. *(Rely on elevation shadows and bevels—not hue differences—to distinguish the two rows.)*
* **Identical darker grey for all inaccessible keys:** When keys are greyed out (e.g., out-of-scale with `Key Lock` on), make both lower and upper greyed-out keys the **exact same darker grey shade**, noticeably darker than before so it is unmistakable which keys are disabled.

---

### 6. Chords Section Bug Fix & Button Layout

* **Fix stuck-key visual bug:** Fix the bug where holding down a single note and pressing any button in the `CHORDS` menu leaves the key appearing visually held down after release. Clear active visual key states cleanly whenever chord modifiers change.
* **Move & match `Inversion` and `Auto`:**
  * Move the **`Inversion`** button up directly next to the **`Auto`** button.
  * Style **`Auto`** in the **exact same hardware button style** as the rest of the chord buttons.
  * Make **`Inversion`** and **`Auto`** the **exact same size**.

---

### 7. New Feature: `Find` Scale Detector (Scale Section)

* Add a **`Find`** button in the `Scale` section.
* When clicked:
  * Automatically turn **`Key Lock` OFF** and **disable/deselect all chord buttons** (single-note mode).
  * Start tracking the unique pitch classes of every single note the user plays.
  * Display matching scale(s) and key root(s) live on the **output screen** as notes accumulate (e.g., narrowing down candidates as more notes are played), making it easy to find the key and scale of a song by ear.
* Clicking `Find` again exits scale-finding mode and restores normal play.

---

### 8. Bar Above Keyboard & Playback Feel Toggle

* Move the **`Chord Guide`**, **`Key Lock`**, and **`White-Key Map`** toggles from the top bar down to the **bar directly above the keyboard** and **center them** horizontally.
* Replace the **`Block` / `Strum` / `Arp`** segmented slider with a **single compact button** that cycles between `Block` → `Strum` → `Arp` on each click.

---

### 9. Laptop Keyboard Mapping Expansion

* Extend the first-row laptop keyboard mapping **all the way across to the `'` (apostrophe) key** (covering the lower octave and leading straight into the next notes continuously).
* Keep the **`Q` key** mapped as the start of the **second octave**.

---

### 10. Smooth-Spinning Dials & Menus

* Make all rotary dials (**Scale Root**, **Scale Type**, and the **4 Progression dials**) and their associated OLED pop-up menus (**Circle of Fifths arc** and **Scale Type Rolodex**) **animate smoothly** with interpolated rotation/scroll transitions rather than snapping abruptly between discrete steps.