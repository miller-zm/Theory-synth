# V1.10 Instructions — Orchid-Inspired Light Hardware Overhaul

Redesign the V1.9 web synthesizer emulator into V1.10 with an exact, industrial-grade visual overhaul inspired by the **Telepathic Instruments Orchid** synthesizer (reference image attached), translated into a **LIGHT Warm Studio palette**.

**CRITICAL RULE:** Do NOT alter any existing V1.9 functionality, audio routing, Web Audio/Tone.js logic, rotary drag behavior, or state management. Only apply the layout adjustments, new Progression Volume knob, expanded Help manual, and the strict CSS/SVG aesthetic specification below.

---

## PART 1: Exact Material, Color & Lighting System (Non-Negotiable)

Establish a single global light source from **top-left (approx. 135° / -45°)**: every raised surface catches a crisp specular highlight on its top-left edge and casts a soft, directional shadow toward the bottom-right.

### 1. Exact Color Tokens (`:root` variables)

```css
:root {
  --chassis-hood-top: #EBE3D2;    /* Warm sand/cream upper speaker deck */
  --chassis-hood-bottom: #D7CCB5;
  --chassis-face-top: #F4F1EB;    /* Matte pearl/putty main faceplate */
  --chassis-face-bottom: #E4DFD5;
  --chassis-lip-accent: #C86D4B;  /* Muted terracotta/burnt-sienna recessed base trim */
  --oled-bg: #0A0B0D;             /* Deep obsidian glass */
  --key-ivory-top: #FAF8F3;       /* Frosted white lower keys */
  --key-ivory-bottom: #EBE7DE;
  --key-acc-top: #F2EFE9;         /* Frosted white upper accidental keys */
  --key-acc-bottom: #E1DCD2;
  --key-locked: #B9B5AC;          /* Distinctly darker matte gray for locked keys */
  --ink-primary: #2F2E2B;         /* Silk-screened charcoal ink */
  --ink-muted: #6C6961;
  --knob-metal-light: #F7F5F0;
  --knob-metal-mid: #DCD8CE;
  --knob-metal-dark: #B5B0A4;
  --accent-amber: #E5A038;        /* Orchid-inspired mustard/amber indicator */
  --accent-coral: #D9534F;        /* Muted matte coral-red for Record button */
}
```

### 2. Inline SVG Surface Grain Overlay

* Layer a subtle, non-interactive `feTurbulence` SVG noise texture (`baseFrequency="0.85"`, `numOctaves="3"`, `opacity: 0.032`, `mix-blend-mode: multiply`) across the entire chassis hood and faceplate so surfaces read as bead-blasted anodized aluminum / matte molded PBT rather than flat digital CSS gradients.

### 3. Sculpted Two-Tone Outer Enclosure

* Shape the entire instrument with deep physical rounding: `border-radius: 38px`.
* **Upper Hood / Speaker Deck:** Raised band curving cleanly across the top of the unit:
  * `background: linear-gradient(180deg, var(--chassis-hood-top) 0%, var(--chassis-hood-bottom) 100%);`
  * Top specular rim: `inset 0 2px 1px rgba(255,255,255,0.85)`
  * Deep physical crease separating the hood from the faceplate: `border-bottom: 1px solid rgba(0,0,0,0.22); box-shadow: 0 3px 6px rgba(0,0,0,0.12), inset 0 -1px 0 rgba(255,255,255,0.25);`
* **Main Lower Faceplate:** Seamlessly joined below the hood with **NO bounding boxes** around any internal section (`Scale`, `Chords`, `Progression`, `Record/Loop`, `Metronome`, `Tone`) and **NO horizontal line** dividing the top bar.
* **Orchid-Style Bottom Accent Rim:** A crisp `4px` recessed bottom lip/edge in `--chassis-lip-accent` curving along the bottom corners: `border-radius: 0 0 38px 38px; box-shadow: inset 0 -2px 3px rgba(0,0,0,0.35);`
* **Grounded Desk Shadow Stack (on the outer synth container):**

  ```css
  box-shadow:
    0 2px 4px rgba(0,0,0,0.12),
    0 12px 24px rgba(0,0,0,0.14),
    0 32px 60px rgba(0,0,0,0.18),
    inset 0 2px 2px rgba(255,255,255,0.9),
    inset 0 -3px 6px rgba(0,0,0,0.14);
  ```

---

## PART 2: Aesthetic Hardware Details

### 1. Dual Decorative Top Speaker Grilles

* Inside the raised warm-sand upper hood, place **two symmetrical arrays of 8 vertical milled pill slots** (left and right flanking the centered area).
* Each slot: `width: 6px; height: 42px; border-radius: 99px;`
* Deep dark interior cavity:

  ```css
  background:
    repeating-radial-gradient(circle at 50% 50%, #0D0E10 0px, #0D0E10 1px, #1D1E21 1.5px, #1D1E21 2.2px);
  box-shadow:
    inset 0 3px 6px rgba(0,0,0,0.92),
    inset 0 -1px 2px rgba(0,0,0,0.5),
    0 1px 0 rgba(255,255,255,0.65);
  ```

### 2. Recessed Obsidian OLED Output Screen (Centered)

* Center the output screen horizontally across the **entire synth layout** (`border-radius: 20px`).
* Deep milled glass bezel cavity:

  ```css
  background: var(--oled-bg);
  box-shadow:
    inset 0 6px 18px rgba(0,0,0,0.95),
    inset 0 0 0 2.5px #1E1F22,
    0 1px 0 rgba(255,255,255,0.85),
    0 2px 4px rgba(0,0,0,0.08);
  ```
* Layer a faint diagonal glass reflection over the screen (`::after`, `pointer-events: none`): `background: linear-gradient(128deg, rgba(255,255,255,0.075) 0%, rgba(255,255,255,0.02) 28%, transparent 48%);`
* Add a whisper-faint pixel/scanline texture behind active text (`opacity: 0.04`).
* Give all OLED text, Circle of Fifths graphics, Rolodex menus, BPM/Vol/Time readouts, and active chord badges a subtle phosphor bloom (`text-shadow: 0 0 8px currentColor`).

### 3. Orchid-Style Sculpted Chord Buttons (No Lights, Momentary)

* Restyle `M`, `m`, `°`, `7`, `9`, `sus4`, `Auto`, and `Inv` to mimic the **Telepathic Instruments Orchid's iconic scalloped/domed chord switches** in matte light ceramic/stone:
  * Tightly gridded recessed well surrounding the chord cluster: `box-shadow: inset 0 2px 6px rgba(0,0,0,0.18), 0 1px 0 rgba(255,255,255,0.8); border-radius: 14px; padding: 6px; background: rgba(0,0,0,0.04);`
  * Each individual keycap:
    * Rounded square (`border-radius: 10px`)
    * Sculpted concave top thumb well using layered radial gradients: `background: radial-gradient(ellipse at 50% 30%, #FFFFFF 0%, #ECE8DF 55%, #DDD7CA 100%);`
    * Thick physical 3px skirt/drop shadow: `box-shadow: 0 4px 0 #C5BFB2, 0 6px 10px rgba(0,0,0,0.18), inset 0 1px 1px rgba(255,255,255,0.95);`
    * Pressed / active state (`:active` or held via keyboard): `transform: translateY(3px); box-shadow: 0 1px 0 #C5BFB2, 0 2px 3px rgba(0,0,0,0.22), inset 0 2px 4px rgba(0,0,0,0.12);`
* **Zero LED lights** on any button in the Chords section.
* Momentary hold behavior remains unchanged (`Auto` remains a toggle).

### 4. Brushed-Metal Knurled Rotary Knobs (With Rotating Cap Labels)

* Apply to all knobs (`Root`, `Scale`, `Prog.`, `Tone`, `Beat`, `Time`, `BPM`, `Vol`, `Loop Vol`, `Metro Vol`, `Prog Vol`):
  * **Outer knurled skirt:** `repeating-conic-gradient(from 0deg, #D8D4C9 0deg 4deg, #C4BFAF 4deg 8deg)`
  * **Machined brushed-metal cap:** `conic-gradient(from 45deg, #F8F6F2, #D8D3C8, #FBF9F5, #C7C2B6, #F8F6F2)` so specular highlights sweep realistically across the dial as it rotates.
  * **Directional cast shadow:** `box-shadow: 5px 8px 14px rgba(0,0,0,0.24), 2px 3px 5px rgba(0,0,0,0.18), inset 0 1px 2px rgba(255,255,255,0.95);`
  * **Rotating single-word label** printed crisply in recessed dark charcoal ink directly on top of the knob cap (`Prog.`, `Tone`, `Beat`, `Root`, `Scale`, `Vol`, `Time`, `BPM`, etc.) with a faint debossed highlight.
  * **Position notch:** Crisp recessed pill groove in `--accent-amber` (or dark charcoal for secondary knobs).

### 5. Silk-Screened Chassis Ink

* All static chassis lettering uses tight geometric sans-serif (`Inter`, `Helvetica Neue`, or monospace), `color: var(--ink-primary)`, subtle embossed ink feel (`text-shadow: 0 1px 0 rgba(255,255,255,0.85)`).

### 6. Frosted-White 24-Key Bed (Seamless, 100% Opaque)

* Recessed dark inner keybed cavity: `box-shadow: inset 0 6px 12px rgba(0,0,0,0.28), inset 0 0 0 2px rgba(0,0,0,0.12); border-radius: 16px;`
* **24 keys, zero gap between octaves**, all **100% opaque** regardless of Key Lock.
* **Lower keys:** Satin ivory gradient (`--key-ivory-top` to `--key-ivory-bottom`), crisp `1px` vertical seam shadow, rounded front lip thickness, realistic `translateY(2px)` tilt on press.
* **Upper frosted accidental keys:** Physically elevated with a visible **bottom front bevel** (`4px` height edge in `#CFCAC0`) and a **directional soft cast shadow** onto the lower white keys beneath and to the right: `box-shadow: 4px 7px 10px rgba(0,0,0,0.22), 1px 2px 3px rgba(0,0,0,0.18), inset 0 1px 1px rgba(255,255,255,0.9);` so the groups of 2 and 3 read unmistakably at a glance.
* **Greyed-out keys (Key Lock):** Darker matte gray (`--key-locked`) so inaccessible notes are immediately obvious.
* **Diffused Under-Key LEDs:** Soft internal `radial-gradient` + `inset` glow bleeding outward from beneath the frosted surface (keeping `7/9` as a closed four-pointed star `✦`, non-white color for "other" tones, bright for played, dimmer for unplayed chord tones).

---

## PART 3: Layout Rearrangement, New Knob & Comprehensive Help Manual

### 1. Header & Centering

* Completely **remove the version number** from the top-left corner.
* **Remove the horizontal line** separating the top bar from the body.
* **Center the recessed OLED output screen** horizontally across the **entire synth layout**.
* **Move the compact Record / Loop section** directly **to the left of the centered output screen**, balanced symmetrically against the right-side controls.

### 2. New Progression Loop Volume Knob (`Prog Vol`)

* Add a dedicated rotary **`Prog Vol`** knob (matching the brushed-metal aesthetic and rotating single-word cap label) that controls the playback level of the **Progression Loop** independently from Master Volume, Metronome Volume, and Recording Loop Volume.
* Turning it displays a **centered temporary readout** on the OLED output screen in the exact same style and centering as BPM and Master Volume.
* Uses the exact same smooth drag/scroll direction as all other knobs.

### 3. Comprehensive Scrollable / Multi-Page Help Manual

Expand the top-bar **`Help`** button into a clean, well-organized, **scrollable (or tabbed multi-page) overlay manual** styled to match the light Orchid hardware aesthetic. Include **every relevant user detail** without worrying about length:

1. **Overview & Hardware Layout:** What each section does (Output Screen, Scale/Root/Find, Chords & Auto Mode, Progression, Record/Loop, Metronome & Tone, 24-Key Bed, Controls Bar).
2. **Complete Laptop Keyboard Keybinds Table:**
   * **Momentary Chord Keys:**
     * `` ` `` (backtick) = **M** (Major)
     * `Tab` = **m** (Minor)
     * `1` = **°** (Diminished)
     * `q` = **7** (Dominant 7; stacks with `M` for Major 7, `m` for Minor 7)
     * `2` = **9** (9th)
     * `w` = **sus4** (Suspended 4th)
   * **Keyboard Notes:**
     * Lower octave row starting across the home/bottom keys through `'`
     * Upper octave starting at **`e`** running continuously through **`]`**
   * Explain how holding chord keys together with a note key plays chords momentarily, and releasing the key releases the modifier.
3. **Scales, Root & `Find` Mode:** All 7 scales (`Major`, `Major Pentatonic`, `Natural Minor`, `Harmonic Minor`, `Melodic Minor`, `Minor Pentatonic`, `Blues Scale`), how the Circle of Fifths and Rolodex pop-ups work, and how `Find` detects scales from played single notes.
4. **Chords, `Auto` Mode, Inversions & LED Legend:** Diatonic `Auto` mode behavior, Chord Guide root highlighting, Two-Tier LED brightness (bright = played, dim = chord tones across both octaves), shape/color legend (Root `●`, 3rd `▲`, 5th `◆`, 7th/9th `✦`, Other non-white distinct shape), and `Inv` button cycling.
5. **Progression Push-Encoder:** How to spin to choose a chord (including `-` to terminate the loop), press down to lock and advance (up to 10 chords), play/stop coupling rules with the Metronome, and the new **`Prog Vol`** knob.
6. **Multi-Layer Record / Looper:** 1-measure count-in (aligned to Metronome/Progression beat 1 with at least 4 beats before recording starts), held-note capture across the barline, snapping stop to the end of the measure, Undo last layer, Stop/Restart from beginning, Clear All, and **`Loop Vol`** knob.
7. **Metronome, Time Signature, Tone & `Drum Kit` Mode:** BPM & Tap Tempo, `Time` signature knob, `Drum Kit` mapping (and how it disables/blanks Scale, Chords, Progression, Chord Guide, and Key Lock), `Block / Strum / Arp` playback feel, `Key Lock`, `White-Key Map`, Octave Up/Down arrows, and `A4 = 440 Hz` tuning.
8. **Audio & Mobile Tips:** Unlocking audio on first tap, iPhone Silent Mode switch warning, and landscape orientation tip.