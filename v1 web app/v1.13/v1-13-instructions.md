# V1.13 Instructions — Contrast & Font Unification, Logo Legend, Interactive Keybinds & Full Scale Progressions

Update the V1.12 web synthesizer emulator into V1.13. Keep ALL existing V1.12 functionality, unified master clock sync, built-in soft reverb, Orchid-inspired rounded industrial geometry, decorative speaker grilles, MacBook Pro 14" / Fullscreen scaling, and rotary drag behavior intact.

---

## 1. Typography, Contrast & Logo Legend

* **Uniform Font Family:** Apply the **exact same font used for the chord readout** uniformly across **all text** in the entire app (chassis labels, knobs, buttons, OLED screen, Help menu, Settings menu, and Keybinds menu).
* **High-Contrast Readability Fix:** Audit **every menu, modal, dropdown, and overlay**—especially the **Help menu**—to guarantee strong, crisp contrast between text and background colors across **all** appearance themes (never low-contrast or unreadable text on light or dark surfaces).
* **Move Glowing Shapes Out as a Centered Logo:**
  * Move the colorful glowing chord-tone shapes (`●` Root, `▲` 3rd, `◆` 5th, `✦` 7th/9th, and Other) **out of the OLED output screen** and place them **directly above the output screen**.
  * Scale them up slightly and keep them **fixed in place** (never shifting or jumping when chords change).
  * Center them horizontally across the **entire synth** so they act as a signature hardware logo/legend.

---

## 2. Appearance Menu: New Masculine Color Schemes

* Add several deeper, grounded, **masculine color schemes** inside `Settings → Appearance` (purely visual — does not affect functionality or the frosted white keyboard):
  * **Olive Drab / Military Field** (matte olive chassis, dark bronze/khaki hood, warm ink)
  * **Gunmetal / Brushed Steel** (cool dark-slate aluminum, charcoal hood, crisp silver ink)
  * **Navy & Brass** (deep midnight navy chassis, slate-blue hood, muted gold/amber trim)
  * **Espresso & Walnut** (rich dark coffee-brown chassis, warm taupe/walnut hood, cream ink)
  * **Carbon / Stealth Black** (ultra-matte graphite black, subtle charcoal accents)

---

## 3. Streamlined Help Menu & Interactive Keybinds Section

* **Trim Non-Essential Text in Help:** Cut out all fluff, overly technical jargon, and non-essential explanations from the **Help menu**. Keep only clear, concise, actionable information the player actually needs to use the synth.
* **New `Keybinds` Section (Interactive Mini Hardware Model):**
  * Add a dedicated **`Keybinds`** section/tab (accessible from the top bar or inside `Settings`).
  * Render a **mini interactive visual model** of the two keybound areas:
    1. The **Chords buttons** (`M`, `m`, `°`, `7`, `9`, `sus4`)
    2. The **24-key keyboard bed**
  * Clicking any button or key on the mini model puts it into a listening state (`Press any key...`) and lets the user **assign whatever laptop keybind they want**, updating the live mapping immediately and showing the bound key clearly on the mini model.

---

## 4. Progression Default: Full Diatonic Scale Chords

* Whenever a scale is loaded or switched, populate the **default Progression** with **all diatonic chords of that scale** so the player can immediately see and step through every chord in the key.
  * Example in **C Major** (7-chord default): `C – Dm – Em – F – G – Am – Bdim` (`I – ii – iii – IV – V – vi – vii°`).
  * Apply the same full-scale diatonic default dynamically across all 7 supported scales whenever the Root or Scale Type knob is changed.

---

## 5. Recording Auto-Starts Metronome Count-In

* When the user presses **`Record`** while the metronome is **off**, **automatically start the metronome** and play **one full measure** of count-in beats before Layer 1 recording begins (aligned cleanly with the master clock).

---

## 6. Geometry & Chassis Seam Polish

* **Concentric Top Keyboard Corners:** Adjust the `border-radius` of the **top-left and top-right corners of the 24-key keyboard** so they curve **concentrically** with the outer recessed well surrounding the keybed (uniform spacing/arc all the way around).
* **Remove Metronome / Progression Divider Line:** Delete the faint horizontal line separating the **Metronome** section from the **Progression** section so both areas flow cleanly on the continuous chassis faceplate.