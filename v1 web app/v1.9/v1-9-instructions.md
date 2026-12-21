Update the web emulator from V1.8 to V1.9 with the following functional, control, and layout changes. **Preserve the realistic light-colored hardware aesthetic (frosted/opaque white keybed, brushed aluminum dials, recessed OLED screen) and keep all section dimensions fixed.**

---

### 1. Header & Versioning

* Update the top-left version label from `V1.8` to `V1.9`.
* **Master Volume:** Convert the top-bar Master Volume slider into a **rotary knob** labeled **`Vol`** on the knob cap (rotating with the knob).

---

### 2. Global Chassis Cleanup (Remove Bounding Boxes & Lights)

* **Remove all outer bounding boxes / milled panel borders** around the following sections so every control sits cleanly directly on the main synth chassis:
  * `Scale` section (also remove the `"SCALE"` text label)
  * `Chords` section
  * `Metronome` section
  * `Tone` & `Metronome` knob pair
  * `Loop / Record` section
* **Remove LED indicator lights** from:
  * All buttons in the **Chords** section
  * The **`Find`** button in the Scale section
  * The **Metronome** section
  * The **layer number readout and adjacent light** in the Recording/Loop section

---

### 3. Rotating Single-Word Knob Labels

* Add a **single-word etched/printed label directly on top of each knob cap** that **rotates physically with the knob** as it turns:
  * Progression push-encoder: **`Prog.`**
  * Tone selector knob: **`Tone`**
  * Metronome style knob: **`Beat`**
  * Scale root knob: **`Root`**
  * Scale type knob: **`Scale`**
  * All volume knobs (Master, Metronome, Loop): **`Vol`**
  * Time signature knob: **`Time`**
  * BPM knob: **`BPM`**

---

### 4. Chords Section (Momentary Buttons & Laptop Key Remapping)

* **Momentary chord modifiers:** Make all manual chord buttons (`M`, `m`, `°`, `7`, `9`, `sus4`) **active ONLY while held down** (on pointer/touch press or laptop key hold). Releasing returns to single-note play (or switches seamlessly if another modifier is held).
  * Keep **`Auto`** as a **toggle button** (stays on/off when clicked).
  * Remove all indicator lights from every button in the Chords section.
* **Inversion button label:** Always display **`Inv`** as static text (keep the exact same inversion cycling functionality).
* **Laptop keyboard remapping:**
  * Call `preventDefault()` on `Tab` so it triggers the chord cleanly without jumping browser focus.
  * Chord modifier keys (momentary hold):
    * `` ` `` (backtick) → **`M`**
    * `Tab` → **`m`**
    * `1` → **`°`** (Diminished)
    * `q` → **`7`**
    * `2` → **`9`**
    * `w` → **`sus4`**
  * **Upper octave remap:** Start the upper octave at the **`e`** key and run continuously across to **`]`**.

---

### 5. Progression Section

* Replace the **`(blank)`** text option with **`-`** only.

---

### 6. Metronome, Sliders-to-Knobs & Time Signature

* **Convert all remaining sliders to rotary knobs:**
  * Replace the **Metronome BPM** slider with a rotary knob (`BPM`).
  * Replace the **Metronome Volume** slider with a rotary knob (`Vol`).
  * Replace the **Loop/Record Playback Volume** slider with a rotary knob (`Vol`), placed at the **top center** of the Loop/Record section.
  * Replace the **Master Volume** slider with a rotary knob (`Vol`).
* **Metronome Start button:** Make it smaller, **delete all text**, and leave only the **triangle (`▶`) / square (`■`) icon**.
* **Time Signature Knob:** Replace the `4/4` / `3/4` slider/switch with a rotary knob labeled **`Time`** that cycles through basic time signatures (e.g., `2/4`, `3/4`, `4/4`, `5/4`, `6/8`, `7/8`, `12/8`) and displays the active time signature temporarily on the **OLED output screen**.

---

### 7. Scale Section

* Remove the `"SCALE"` text label and bounding box.
* Move the **`Find`** button to the **bottom**, centered cleanly underneath the `Root` and `Scale` knobs.
* Remove the LED indicator light from the `Find` button.

---

### 8. Record / Loop Section

* Remove the bounding box around the section.
* Remove the layer count readout (`L1`, `L2`, etc.) and the light next to it.
* Place the new **`Vol`** (loop playback volume) rotary knob at the **top center** of the section.

---

### 9. Keyboard & 7/9 Shape Update

* **Remove the small gap** between the two octaves on the 24-key keyboard so all 24 keys form one seamless continuous keybed.
* **Octave shift buttons:**
  * Change `- Oct` and `+ Oct` to simple **down arrow (`↓`)** and **up arrow (`↑`)** icons.
  * **Remove the octave range readout** (e.g., `C3–B4`).
* **`7 / 9` shape update:** Change the `7/9` indicator shape (both on the keys and in the OLED legend) from an **open circle (`○`)** to a **closed four-pointed star (`✦`)**, keeping the **exact same color**.