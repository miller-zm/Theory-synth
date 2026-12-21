Update the web emulator from V1.3 to V1.4 with the following functional and aesthetic changes. **Keep all existing V1.3 audio routing, chord logic, and fixed section dimensions intact.**

---

### Part 1: Functional Changes

1. **Versioning**

   * Update the top-left version label from `V1.3` to `V1.4`.

2. **Tone Selector Dropdown**

   * Replace the current Tone Selector buttons/area with a **dropdown menu** containing a rich variety of built-in offline synth tones (no external samples required), such as:
     * `Warm Rhodes`, `Soft Sine`, `Glass Bell`, `Analog Saw`, `Plucked Key`, `Electric Organ`, `Mellow Pad`, `Toy Piano`, `Retro Square`, `Sub Bass`, `Marimba`.
   * *(Note for future layout: this will eventually live inside the main output screen, so keep the dropdown compact.)*

3. **Drum Beat Styles Dropdown**

   * Add a **dropdown menu** in the Drum Beat section to switch between distinct built-in rhythmic patterns (e.g., `Metronome Click`, `Basic 4/4 Rock`, `Lo-Fi Chill`, `Bossa / Syncopated`, `Waltz 3/4`, `Four-on-the-Floor`, `Half-Time`).

4. **Controllable Click-and-Drag Rotary Dials (Scale & Progression)**

   * **Remove click-to-cycle behavior** on the Scale dial.
   * Make the **Scale dial** behave like a real physical rotary knob: **click and drag** (vertically or radially) to spin it smoothly and controllably through all 12 keys, with the Circle of Fifths popping up on the output screen while turning.
   * **Progression section:** Replace the 4 chord slot controls with **4 individual controllable rotary dials** (click-and-drag to spin smoothly just like the Scale dial).
     * When any progression dial is spun, temporarily display that slot's selected **chord directly above that dial** inside the output screen.
     * Keep all 4 dials synced to the active key so changing the Scale dial transposes the progression live.

5. **Top Bar Toggles**

   * Delete all **`ON` / `OFF` text labels** from the toggles on the top bar. Rely strictly on the lit LED/glow state to indicate whether each toggle is active or inactive.

6. **Arpeggio Speed**

   * **Increase the speed** of the `Arp` playback style so it feels snappier and more musical when holding down a chord.

7. **Notation Cleanup (Roman Numerals Only)**

   * Remove the duplicate `1 / 5 / 4` (Nashville number) notation wherever both notations appear simultaneously.
   * Display **Roman numerals only** (`I`, `ii`, `iii`, `IV`, `V`, `vi`, `vii°`, etc.) across the app. *(A menu to toggle between Roman numerals and Nashville numbers will be added in a future version.)*

---

### Part 2: Aesthetic Changes (Visual Only — Do Not Alter Functionality)

Design the entire app to look and feel like a **real, physical, light-colored hardware synthesizer** sitting on a studio desk (inspired by Dieter Rams / Braun, Teenage Engineering, and boutique matte hardware):

1. **Synth Body / Chassis**

   * Switch from a dark theme to a **lighter-colored matte body** (e.g., warm light gray / anodized aluminum / putty `#E8E5DF` to `#D8D4CC`) with subtle surface texture, chamfered outer edges, tiny corner screws, and soft drop shadows so it looks like a solid physical object.
   * Keep every panel recessed or framed cleanly with thin hardware divider lines and etched/silk-screened dark-gray chassis labels.

2. **Light Metallic Dials & Switches**

   * Style the **Scale dial**, the **4 Progression dials**, and all **toggle switches** with realistic **brushed light-metallic aluminum/silver finishes** (`radial-gradient` / `conic-gradient` sheen, subtle knurled edges, soft cast shadows, and a crisp machined indicator notch).
   * Toggles should look like real physical switches or recessed buttons with tiny lit status LEDs.

3. **Realistic Buttons with Embossed Text**

   * Make all buttons (especially the square `CHORDS` buttons, transport controls, and modifiers) look thick, tactile, and pressable with **embossed/debossed text**, top edge highlights, side depth shadows, and a clear depressed state (`translateY`) when clicked.

4. **Realistic Output Screen**

   * Style the output readout like a **real embedded hardware screen**—a recessed, dark-tinted glass bezel (`#121417`) with subtle inner shadow, faint glass sheen/reflection, and crisp high-contrast vector typography/graphics.

5. **Realistic Opaque Keys & Illuminated White "Black" Keys**

   * Make the 24-key keyboard look like a **real physical keybed** recessed slightly into the synth body with realistic bevels and soft shadows between keys.
   * **Always opaque:** All keys must remain **100% opaque at all times**, regardless of whether the `Key Lock` toggle is on or off (never turn keys semi-transparent/faded out).
   * **White-colored accidentals ("black keys"):** Style the upper row of keys (the sharp/flat keys that are traditionally black) as **white / frosted translucent-looking matte white** instead of black—so that the under-key LED lights shine brightly and clearly through every key on both rows. Give them subtle height/shadow elevation so they are still unmistakably distinguished as the upper accidental row.