# V1.11 Instructions — Pastel Purple Palette, Layout Refinements & Smooth OLED Transitions

Update the V1.10 web synthesizer emulator into V1.11. Keep ALL existing V1.10 functionality, audio routing, Web Audio/Tone.js logic, rotary drag behavior, Orchid-inspired rounded industrial geometry, decorative speaker grilles, and comprehensive Help manual intact.

---

## 1. Pastel Purple Hardware Palette (Keyboard Unchanged)

* Shift the chassis enclosure, raised upper hood/speaker deck, recessed wells, and brushed-metal knob accents from warm sand/pearl into a cohesive **pastel purple / soft lavender** palette:
  * `--chassis-hood-top: #E6DFF2;` (Soft pastel lavender upper hood)
  * `--chassis-hood-bottom: #D3C6E6;`
  * `--chassis-face-top: #F2EEF8;` (Light pearl-lilac main faceplate)
  * `--chassis-face-bottom: #E2DAF0;`
  * `--chassis-lip-accent: #9E83C4;` (Muted plum/lavender recessed base trim)
  * `--ink-primary: #2D2638;` (Deep muted plum-charcoal silk-screened ink)
  * `--ink-muted: #6A5E7A;`
  * Keep the **24-key keyboard bed the exact same color** (frosted ivory-white keys with darker matte gray for locked/inaccessible keys under Key Lock).

---

## 2. Sizing for 14-Inch MacBook Pro (2023) & Fullscreen Toggle

* **Viewport Scaling:** Enlarge and proportion the entire synth chassis so it fits comfortably and fills the viewport cleanly on a **14-inch MacBook Pro (2023)** running **Google Chrome** (approx. `1512 × 982` logical resolution, accounting for browser chrome) without vertical or horizontal scrollbars.
* **Fullscreen Option:** Add a clean, minimal **Fullscreen toggle button** (icon-only, e.g., expand/compress arrows) using the Fullscreen API (`document.documentElement.requestFullscreen()`). Ensure the synth dynamically scales/centers to fit **perfectly** inside fullscreen mode as well.

---

## 3. Layout Rearrangement & Knob Label Cleanups

* **Move Progression Section:** Place the **Progression** section **directly above the Metronome** section.
* **Reposition Output Screen:** Move the recessed OLED **Output Screen** **down into the center of the area directly above the keyboard**.
* **Knob Cap Labels:**
  * Change `"Prog."` to **`Prog`** (remove the period).
  * Change `"Prog Vol"` to **`Vol`**.

---

## 4. Output Screen Readout Formatting & Recording Progress Bar

* **Centering:** Center **all volume readouts** (Master `Vol`, Metronome `Vol`, Loop `Vol`, Progression `Vol`) and the **Time Signature** readout both **horizontally and vertically** inside the OLED output screen.
* **Minimal Volume Numbers:** Remove the word `"volume"` and the `"%"` sign from all volume readouts — display the clean number only (e.g., `75` instead of `Volume 75%`).
* **Recording Progress Bar:** Move the **recording progress bar** inside the recessed OLED **Output Screen**. Make it appear **only while recording or during loop playback**, and hide it completely when idle/stopped.

---

## 5. Smooth Scrolling & Orange Rolodex Styling

* **Smooth Scrolling on ALL Knobs:** Eliminate abrupt jumping between selections when turning any rotary knob (`Root`, `Scale`, `Prog`, `Tone`, `Beat`, `Time`, `BPM`, and all `Vol` knobs). Interpolate transitions smoothly with CSS `transform`/spring easing so turning a knob feels like fluid physical scrolling on the OLED screen.
* **Rolodex Visual Redesign:**
  * Remove the **blue** accent color completely from all Rolodex readouts.
  * Remove the **horizontal lines** on the top and bottom of the active selection slot.
  * Change the active selected Rolodex text color to **orange** (`#F59E0B` or `--accent-amber` / `#FF8C24`) with subtle phosphor glow.

---

## 6. Symbol-Only Controls with OLED Feedback

* **Top/Keyboard Bar Toggles (`Chord Guide`, `Key Lock`, `White-Key Map`):**
  * Replace all text labels on these three buttons with **three clean, intuitive symbols/icons** that clearly communicate each function (e.g., a small grid/guide dot icon for Chord Guide, a padlock icon for Key Lock, and a white-keys icon for White-Key Map).
  * Whenever any of the three is pressed, briefly display its state change on the **OLED Output Screen** (e.g., `"Chord Guide On"`, `"Chord Guide Off"`, `"Key Lock On"`, `"Key Lock Off"`, `"White-Key Map On"`, `"White-Key Map Off"`).
* **Playback Feel Button (`Block` / `Strum` / `Arp`):**
  * Keep it as a **single button** displaying **one clear symbol/icon** representing the active playback mode (e.g., stacked bars for Block, diagonal staggered bars for Strum, ascending dots/notes for Arp).
  * Clicking it cycles through the modes and briefly displays the active mode name (`"Block"`, `"Strum"`, `"Arp"`) on the **OLED Output Screen**.