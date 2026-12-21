# V1.16 Instructions — Complete Build Spec (Logo, Layout Polish, Vintage Keycaps & All V1.15 Rules)

Update the web synthesizer emulator to **V1.16**. Keep ALL existing functionality, audio routing, Web Audio/Tone.js logic, rotary drag behavior, unified master clock sync, built-in soft reverb, Auto-diatonic chord logic (`7`, `9`, `sus4` / `sus#4`), single-note 9th chord recognition, interactive Keybinds remapper, streamlined Help menu, Custom Appearance builder, MIDI settings, and Orchid-inspired rounded industrial geometry completely intact.

---

## 1. Refined 5-Shape Glowing Logo (Above the OLED Screen)

* **Container & Baseline Alignment:**

  * Place all 5 SVG shapes inside a single centered horizontal flex container (`display: flex; align-items: flex-end; justify-content: center;`).
  * Vertically center the logo precisely between the bottom of the top bar and the top edge of the recessed OLED output screen (horizontally centered across the synth).
  * Give all 5 shapes a **matching overall visual height** while preserving each shape's natural aspect ratio, so their **bottom edges sit on the exact same horizontal baseline**.
  * Scale the **circle** and **triangle** slightly smaller so all 5 shapes share balanced visual weight alongside the pentagon, star, and square.
  * Keep the logo **static** (no jumping, bouncing, or reordering on chord changes) and ensure all 5 colors remain legible across both light and dark themes.

* **Exact SVG Shape Geometry:**

  1. **Circle (Root — Amber `#F5A623`):**
     * Standard circle, slightly scaled down to match the baseline height of the set.
  2. **Triangle (3rd — Blue `#38BDF8`):**
     * Strictly **equilateral** (all three sides equal length).
     * Slightly rounded corners (`stroke-linejoin="round"` or subtle corner radius) to match the pentagon and square.
     * Flat bottom edge aligned to the shared baseline.
  3. **Pentagon (5th — Green `#2ED590`):**
     * Regular upright pentagon with **lightly rounded corners** (use this same rounded green pentagon everywhere the 5th interval appears, including the 24-key bed LEDs).
     * Flat bottom edge aligned to the shared baseline.
  4. **4-Point Sparkle Star (7th / 9th — Purple `#B580FF`):**
     * Smooth, **concave 4-point sparkle star** sweeping inward deeply between each tip, with soft **flat/blunted tips** (not needle-sharp points).
     * On a `viewBox="0 0 100 100"`, use four symmetric quadratic/cubic Bezier curves connecting slightly flat tips at top (`48–52, 4`), right (`96, 48–52`), bottom (`48–52, 96`), and left (`4, 48–52`).
     * Bottom tip aligned to the shared baseline.
  5. **Square (Other — Pink `#F24E8C`):**
     * Rounded square (`rx` \~18–20% of width), sized to match visual weight with the pentagon and other shapes.
     * Flat bottom edge aligned to the shared baseline.

* **Ambient Glow:**

  * Keep a soft radial glow centered behind each shape (`drop-shadow` or blurred pseudo-element at \~40–55% opacity) matching its fill color.

---

## 2. Vintage Mechanical Computer Keycap Styling (`Chords` & `Record` Sections ONLY)

Apply an **old-school IBM Model M / vintage terminal keycap** aesthetic **only** to the buttons in the **`Chords` section** (`Auto`, `Inv`, `M`, `m`, `°`, `7`, `9`, `sus4`) and the **`Record` section** (`Record`, `Play`, `Undo`/Loop, `Clear`/Delete). Keep their existing sizes, momentary/toggle behavior, and **zero LED lights** on the Chord buttons.

* **Dynamic Theme Integration:**

  * Drive all keycap bevels, skirts, and dish shading dynamically from the active button color CSS variable (`--btn-bg`) using `color-mix()` so every Preset theme and Custom Appearance color picker updates the 3D keycaps automatically.
  * Ensure text/icon contrast remains clearly legible against the calculated `--btn-bg` surface.

* **Recessed Keycap Housing:**

  * Frame the `Chords` and `Record` button clusters in a subtle recessed well:

    ```css
    .keycap-well {
      background: rgba(0, 0, 0, 0.25);
      box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.45);
      border-radius: 10px;
      padding: 6px;
    }
    ```

* **Base Keycap Skirt & 3D Profile:**

  ```css
  .keycap {
    position: relative;
    border: none;
    border-radius: 7px;
    cursor: pointer;
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--btn-bg) 92%, white),
      color-mix(in srgb, var(--btn-bg) 82%, black)
    );
    box-shadow:
      0 5px 0 color-mix(in srgb, var(--btn-bg) 62%, black),
      0 7px 10px rgba(0, 0, 0, 0.35),
      inset 0 1px 0 rgba(255, 255, 255, 0.35);
    transition: transform 60ms ease, box-shadow 60ms ease;
  }
  ```

* **Raised Concave Top Dish (`::before`):**

  * Use an **asymmetric inset (`4px 5px 8px 5px`)** so the bottom lip is visibly thicker than the top edge, creating the stepped-trapezoid vintage profile.

  ```css
  .keycap::before {
    content: "";
    position: absolute;
    inset: 4px 5px 8px 5px;
    border-radius: 5px;
    pointer-events: none;
    background: radial-gradient(
      ellipse at 50% 35%,
      color-mix(in srgb, var(--btn-bg) 86%, white) 0%,
      var(--btn-bg) 70%,
      color-mix(in srgb, var(--btn-bg) 92%, black) 100%
    );
    box-shadow:
      inset 0 1px 1px rgba(255, 255, 255, 0.45),
      inset 0 -2px 3px rgba(0, 0, 0, 0.14),
      0 1px 2px rgba(0, 0, 0, 0.18);
  }
  ```

* **Pressed / Active Travel State:**

  * Shift the keycap downward physically when clicked or triggered via keyboard shortcut (`.is-active`):

  ```css
  .keycap:active,
  .keycap.is-active {
    transform: translateY(4px);
    box-shadow:
      0 1px 0 color-mix(in srgb, var(--btn-bg) 62%, black),
      0 2px 3px rgba(0, 0, 0, 0.4),
      inset 0 1px 2px rgba(0, 0, 0, 0.15);
  }
  ```

---

## 3. Section Labels, Alignment, Spacing & Control Proportions

* **Non-Invasive Section Labels:**
  * Maintain clean, small, high-contrast labels directly above each section: **`Scale`**, **`Record`**, **`Progression`**, **`Metronome`**, **`Chords`**.
  * Ensure text always maintains strong contrast against the active chassis color across all preset and custom themes.
* **Uniform Top-Row Section Label Alignment:**
  * Place the **`Progression`** section label on the **exact same horizontal baseline (Y-level)** as the **`Record`** and **`Scale`** section labels.
* **Constant Label-to-Control Gap:**
  * Maintain a **consistent vertical gap** between every section label and the nearest button/knob underneath it in that section.
* **`Scale` Section Spacing:**
  * Space out the **`Root`** knob, **`Scale`** knob, and **`Detect`** button vertically by a small amount so they breathe comfortably without crowding.
  * Keep the **`Scale`** knob slightly smaller in diameter than **`Root`** so **`Root`** reads as the primary dial.
* **`Record` Section Repositioning:**
  * Move the **`Record` buttons** and the **Record `Vol` knob** upward to align neatly under the `Record` label with the standard label-to-control gap.
  * Pull the Record **`Vol` knob** slightly closer underneath the 2×2 `Record` buttons (`Record`, `Play`, `Undo`, `Clear`) so the cluster reads as one tight unit.
* **Top Bar Cleanup & Knob Sizing:**
  * Keep the **`MIDI Ready`** status badge completely removed from the top bar.
  * Keep the **`Tone`** knob in the top bar right next to **`Master`** volume.
  * Increase the diameter/size of the **`Master` volume** and **`Tone`** knobs in the top bar so they feel balanced and substantial next to each other.
* **`Block / Strum / Arp` Button Relocation:**
  * Move the **`Block / Strum / Arp`** toggle button off the right-side bar and place it on the keybed header bar **directly in between the Octave buttons (`↓` `↑`) on the left and the three guardrail buttons (`Chord Guide`, `Key Lock`, `White-Key Map`) on the right**.
* **`Metronome` Section Spacing:**
  * Center the Metronome **`Play` (`▶`)** and **`TAP`** buttons horizontally beneath the **`Metronome`** label with comfortable horizontal spacing between them.
  * Re-space the **`Metronome`** rows vertically so its controls fill the right-hand bay evenly without crowding.

---

## 4. Knobs: Ring-Free Styling & Intermediate Sizing

* **Remove Outer Rings:** Keep all bright/thick outer rings (`border` / glowing halos) completely removed from **all rotary knobs**, replaced with a subtle, realistic dark drop shadow so the knobs sit cleanly in the matte faceplate.
* **Intermediate Sizing:** All standard body knobs sit right in the **middle between the previous outer ring radius and the previous inner cap radius**, keeping the single crisp accent notch on top of every knob cap uniform.

---

## 5. Standardized Hardware Labels

Use these exact labels everywhere (faceplate/knob caps, OLED readouts if applicable, and Help menu):

* **Master Volume** (top bar): **`Master`**
* **Metronome Pattern/Sound Knob**: **`Click`**
* **Scale Detector Button**: **`Detect`**
* **Progression Encoder Knob**: **`Chord`**

---

## 6. Settings → Appearance: Custom Appearance Builder

Keep the dedicated **`Custom Appearance`** section inside `Settings → Appearance` (purely visual — does not affect audio or synth functionality):

* **Required Color Slots:**
  1. **Color of the Top Bar** (upper hood/speaker deck)
  2. **Color of the Main Body** (main lower faceplate)
  3. **Color of the Buttons** (drives `--btn-bg` and dynamic 3D keycap colors)
  4. **Color of the Knobs** — **toggle between `Dark Metal` or `Light Metal`**
  5. **Accent Color** (knob notches, active Rolodex text, highlights)
  6. **Background Color** (page/desk background behind the synth)
* **Dual Input Controls:** For each color slot (except Knobs), provide **both a native color picker swatch and a hex code text input** (e.g., `#3A2A4A`) synced in real time.
* **Automatic Per-Section Text Contrast:** Dynamically calculate relative luminance for each custom surface (`Top Bar`, `Main Body`, `Buttons`, `Background`, menus) and **automatically adjust the text/icon color** per section (light ink on dark surfaces, dark ink on light surfaces) so every label remains comfortably legible even when different sections have vastly different colors.