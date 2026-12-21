# V1.14 Instructions — Auto-Diatonic Extensions, Layout Polish, Logo Alignment & 9th Chord Recognition

Update the V1.13 web synthesizer emulator into V1.14. Keep ALL existing V1.13 functionality, unified font family, high-contrast menus, masculine & pastel appearance themes, interactive Keybinds remapper, full-scale default progressions, auto-starting metronome count-in, and Orchid-inspired rounded industrial geometry completely intact.

---

## 1. Auto-Diatonic Mode: Split Button Behavior & Fix

Fix and refine **`7`**, **`9`**, and **`sus4`** in **`Auto`** mode. When **`Auto`** mode is engaged in the `CHORDS` section, split the chord buttons into **Quality Buttons (locked)** and **Extension/Suspension Modifiers (unlocked)**:

* **Locked / Disabled (Controlled by Auto):**
  * **`M`**, **`m`**, and **`°`** stay disabled and visually dimmed while `Auto` is ON, because `Auto` automatically determines the diatonic triad quality for whichever in-scale key is pressed.
* **Unlocked / Active (Momentary Modifiers):**
  * **`7`**, **`9`**, and **`sus4`** remain **active and clickable/holdable** (via mouse/touch or their assigned laptop keybinds—default `q`, `2`, `w`).
  * Ensure holding **`7`**, **`9`**, or **`sus4`** in `Auto` mode actually triggers the correct diatonic notes and audio immediately (fix the bug where they failed to engage properly in Auto mode).
  * Holding any combination of these modifiers while pressing an in-scale key dynamically **layers the diatonic extension/suspension** strictly from the notes of the active scale.
  * When released, playback transitions seamlessly back to the basic diatonic triad without cutting out.

### Exact Diatonic Stacking Rules (7-Note Scales)

Apply strict in-scale chord construction across all four 7-note scales (**Major**, **Natural Minor**, **Harmonic Minor**, **Melodic Minor**):

1. **Base Triad (No modifier held):**
   * Stack degrees `1 – 3 – 5` relative to the pressed root inside the active scale.
2. **Holding `7`:**
   * Stack degrees `1 – 3 – 5 – 7` inside the active scale.
   * *Example in C Major:* `C` → `Cmaj7`, `D` → `Dm7`, `E` → `Em7`, `F` → `Fmaj7`, `G` → `G7`, `A` → `Am7`, `B` → `Bm7♭5`.
   * *OLED Display:* Show the **true resulting chord quality** (e.g., `Cmaj7`, `G7`, `Bm7♭5`, `Cm(maj7)`, `E♭maj7♯5`, `Bdim7`) so the user immediately sees how the same `7` button produces different chord types on different scale degrees.
3. **Holding `9`:**
   * Stack degrees `1 – 3 – 5 – 7 – 9` inside the active scale (preserving natural `♭9` tensions where diatonic, e.g., `iii` and `vii°` in Major).
   * *OLED Display:* Display the accurate resulting 9th chord name (e.g., `Cmaj9`, `Dm9`, `Em7♭9`, `G9`).
4. **Holding `sus4` (Accurate `sus#4` Readout):**
   * Replace the 3rd degree with the **diatonic 4th scale degree** above the pressed root (staying strictly inside the active scale).
   * **Accurate `sus#4` naming rule:** If the diatonic 4th is **6 semitones** above the root (an augmented 4th / tritone—for example, `F` in C Major yielding `F–B–C`, or `A♭` in C Natural Minor), **do NOT force a flat outside the scale** and **do NOT mislabel it as `sus4`**. Keep the notes strictly diatonic and display the chord name accurately on the OLED output screen as **`sus#4`** (e.g., **`Fsus#4`**).
   * When the diatonic 4th is a standard **5 semitones** (perfect 4th), display it normally as **`sus4`** (e.g., `Csus4`).

### Pentatonic & Blues Scale Fallback Mapping

Because 5- and 6-note scales (**Major Pentatonic**, **Minor Pentatonic**, **Blues Scale**) lack enough scale degrees to stack strict diatonic 3rds, 4ths, 7ths, and 9ths cleanly, map their `Auto` mode chord construction to their parent 7-note diatonic scale:

* **Major Pentatonic** → Borrow the underlying **Major** scale chord map (`1–3–5–7–9` and `sus4`/`sus#4` rules).
* **Minor Pentatonic** → Borrow the underlying **Natural Minor** scale chord map.
* **Blues Scale** → Borrow the underlying **Natural Minor** scale chord map.

---

## 2. Single-Note 9th Chord Recognition & LED Fix

* **Detect 9th chords from individual keys:** When a user plays a **9 chord** using single notes on the keyboard (or MIDI), fix the chord detector so it accurately **recognizes and displays it as a 9th chord** (e.g., `C9`, `Cmaj9`, `Cm9`, `Cadd9`) on the OLED output screen.
* **Correct 9th LED color & shape:** Ensure the **9th note key** illuminates with the **exact same color and closed four-pointed star shape (`✦`)** assigned to `7/9` chord tones whenever a 9th chord is played manually with single notes.

---

## 3. Logo & Shape Updates

* **Change green rhombus (`◆`) to a pentagon (`⬟`):** Replace the green rhombus/diamond symbol used for the **5th interval** with a **solid green pentagon** everywhere it appears (both in the centered logo above the OLED and on the 24-key bed LEDs), keeping the exact same green color.
* **Center the logo vertically:** Vertically center the glowing-shape logo **precisely between the bottom of the top bar and the top edge of the recessed OLED output screen** (while keeping it horizontally centered across the entire synth).

---

## 4. Non-Invasive Section Labels

Add **small, clean, non-invasive section labels** directly above each button/control section. Ensure the label text **always maintains strong contrast** against the active chassis color across **all appearance themes** (light pastel, beige, and dark masculine themes):

* **`Scale`**
* **`Metronome`**
* **`Progression`**
* **`Record`**
* **`Chords`**

---

## 5. Control Relocation & Hierarchy Polish

* **Move `Tone` knob to the top bar:** Remove the **`Tone`** knob from the Metronome area and move it into the **top bar right next to the Master `Vol` knob** (keeping its rotating single-word label and Rolodex readout on the OLED).
* **Center Metronome Play & Tap buttons:** Center the **`Play` (`▶`)** and **`Tap`** buttons horizontally directly underneath the new **`Metronome`** label.
* **Move Recording Playback `Vol` knob:** Move the Recording/Looper playback **`Vol`** knob **underneath the 2×2 recording buttons** (`Record`, `Play`, `Undo`, `Clear`).
* **Decrease the size of the `Scale` knob:** Slightly reduce the diameter of the **`Scale`** knob so the **`Root`** knob stands out as the primary/larger dial in the `Scale` section.
* **Center the three toggle buttons above the keyboard:** Horizontally center the three symbol-only toggle buttons (**`Chord Guide`**, **`Key Lock`**, and **`White-Key Map`**) precisely over the **24-key keyboard bed**.

---

## 6. OLED & Help Menu Sync

* **Visual clarity:** Dim only the locked `M`, `m`, and `°` buttons when `Auto` is ON so it is immediately clear at a glance that `7`, `9`, and `sus4` are still available to hold.
* **Help Menu:** Add a brief one-line note inside the `Chords / Auto` section of the streamlined Help menu explaining that `7`, `9`, and `sus4` stay active in `Auto` mode to build diatonic extensions (including `sus#4` where applicable).