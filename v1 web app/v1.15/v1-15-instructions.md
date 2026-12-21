# V1.15 Instructions — Knob Redesign, Logo Precision, Label Clarity & Custom Appearance Builder

Update the V1.14 web synthesizer emulator into V1.15. Keep ALL existing V1.14 functionality, Auto-diatonic chord logic (`7`, `9`, `sus4` / `sus#4`), single-note 9th chord recognition, unified master clock sync, built-in soft reverb, interactive Keybinds remapper, streamlined Help menu, and Orchid-inspired rounded industrial geometry completely intact.

---

## 1. Knobs: Ring-Free Styling & Intermediate Sizing

* **Remove Outer Rings:** Completely remove the bright/thick outer rings (`border` / glowing halos) from **all rotary knobs** on the synth. Replace them with a subtle, realistic dark drop shadow so the knobs sit cleanly in the matte faceplate.
* **Resize All Knobs:** Set the diameter of every knob right in the **middle between the previous outer ring radius and the previous inner cap radius** (so they look substantial and tactile without the visual noise of the outer ring). Keep the single crisp accent notch on top of every knob cap uniform.

---

## 2. Label Updates (Clearer Hardware Language)

Update these four labels everywhere they appear (on the faceplate/knob caps, OLED readouts if applicable, and Help menu):

* **Master Volume** (top bar): Change `"Vol"` → **`Master`**
* **Metronome Pattern/Sound Knob**: Change `"Beat"` → **`Click`**
* **Scale Detector Button**: Change `"Find"` → **`Detect`**
* **Progression Encoder Knob**: Change `"Prog"` → **`Chord`**

---

## 3. Logo & Shape Precision (5-Color Legend Above OLED)

* **Rounded Pentagon Corners:** Slightly round the corners of the **green pentagon** (`5th` interval symbol) everywhere it appears (both in the centered logo above the OLED and on the 24-key bed LEDs).
* **Baseline Alignment in Logo:** Inside the centered 5-shape logo above the OLED screen, align the **bottom surface of the pentagon** strictly level with the **bottom surfaces of all other shapes** (amber circle, blue triangle, purple star, pink square).
* **Size Balance:** Slightly **decrease the size of the green pentagon and the pink square** so all 5 shapes carry equal visual weight in the logo.

---

## 4. Layout Spacing & Control Proportions

* **Remove `"MIDI Ready"` Pill:** Completely remove the `"MIDI ready"` status badge from the top bar.
* **Smaller Record Buttons:** Slightly decrease the width and height of the 4 buttons in the **`Record`** section (`Record`, `Play`, `Undo`, `Clear`) so they feel tighter and better proportioned next to the OLED screen.
* **Move `Scale` Knob & `Detect` Button Up:** Shift the **`Scale`** knob and the **`Detect`** button slightly upward to tighten the vertical grouping in the `Scale` section.
* **Uncrowd `Metronome` Section Vertically:** Add vertical breathing room between the rows inside the **`Metronome`** section so the controls don't feel cramped.
* **Space Out Metronome `Play` & `Tap`:** Add a bit more horizontal gap between the Metronome **`Play` (`▶`)** button and the **`TAP`** button.

---

## 5. Settings → Appearance: Custom Appearance Builder

Add a dedicated **`Custom Appearance`** section inside `Settings → Appearance` that lets users build and save their own color schemes (purely visual — does not affect audio or synth functionality):

* **Required Color Slots:**
  1. **Color of the Top Bar** (upper hood/speaker deck)
  2. **Color of the Main Body** (main lower faceplate)
  3. **Color of the Buttons**
  4. **Color of the Knobs** — **toggle between `Dark Metal` or `Light Metal`**
  5. **Accent Color** (knob notches, active Rolodex text, highlights)
  6. **Background Color** (page/desk background behind the synth)
* **Dual Input Controls:** For each color slot (except Knobs), provide **both a native color picker swatch and a hex code text input** (e.g., `#3A2A4A`) synced in real time.
* **Automatic Per-Section Text Contrast:** Dynamically calculate relative luminance for each custom surface (`Top Bar`, `Main Body`, `Buttons`, `Background`, menus) and **automatically adjust the text/icon color** per section (light ink on dark surfaces, dark ink on light surfaces) so every label remains comfortably legible even when different sections have vastly different colors.