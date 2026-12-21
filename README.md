# Two-Octave Theory Instrument

A beginner-friendly musical instrument designed to lower the barrier to making music while genuinely teaching **how and why** music theory works—not just which buttons to press.

Most modern "instant-gratification" instruments hide harmony behind black-box chord buttons or falling-note games, leaving players unable to progress once the novelty wears off. This project bridges the gap between effortless day-one playability and real musical fluency using a **two-octave linear layout (25 keys, C3–C5)**, transparent real-time feedback, and removable training wheels.

---

## Project Vision & Problem Statement

Learning music theory and appreciating music deeply often sits behind hundreds of hours of demanding physical technique on traditional instruments. At the same time, newer chord synthesizers (such as the Telepathic Instruments Orchid, Nopia, and Pocket Audio HiChord) make playing chords effortless, but rarely explain *why* a chord works, *how* inversions stack, or *how* chords relate within a key.

**Goal:** Build a tactile, offline-first instrument (first validated as an interactive web emulator, then realized in physical hardware) that turns everyday playing into an intuitive music-theory education—without forcing learners through dry textbooks or mandatory subscriptions.

---

## Core Design Principles

1. **Audiation-First ("Sound Before Symbol"):** Grounded in music-learning frameworks (Gordon, Kodály, Orff), learners hear pulse, tension, resolution, and intervals before memorizing abstract labels or staff notation.
2. **Spatial & Linear Clarity:** A **two-octave linear keyboard (25 keys, C3–C5)** exposes how scale patterns repeat across registers and lets players literally watch inversions move left-to-right instead of cramping into a single octave.
3. **Progressive Scaffolding ("Removable Training Wheels"):** The same interface scales smoothly from one-finger chord exploration to fully manual chromatic play.
4. **Transparent Feedback:** Every chord modifier or inversion explains *what just changed* in plain English (e.g., *"Lowered the 3rd by one half-step → Major turned Minor"*).
5. **Accessible, Open & Offline-First:** Colorblind-safe geometric encoding on every key, standalone audio with zero cloud lock-in, durable hardware ergonomics, and class-compliant USB-C MIDI / MPE support.

---

## Full Project Roadmap

### Phase 1: Research & Concept Validation *(Complete)*

* Market landscape analysis of beginner-friendly instruments (HiChord, Orchid, Omnichord, Orba/Chorda, TheoryBoard, Exquis, LUMI/Piano M, PopuPiano, LiberLive C1, Specdrums, Boomwhackers).
* Synthesis of public reception, failure modes (black-box theory avoidance, hardware QC issues, cloud dependency), and pedagogical needs.
* Definition of the tiered theory curriculum (Pulse/Rhythm → Intervals/Scales/Chords → Functional Harmony/Expression → Optional Notation).

### Phase 2: v1 Interactive Web Emulator *(Current Phase)*

A single-page, offline-first browser app (built with React, Tailwind CSS, and Tone.js / Web Audio API) to test the layout, scaffolding modes, and live "Why" readout with real beginners before committing to hardware.

* **25-Key Linear Keyboard (C3–C5):** Playable via mouse/touch, computer keyboard, or external USB MIDI controller.
* **Circle of Fifths Key Selector:** Interactive dial for picking root key and scale (`Major`, `Natural Minor`, `Pentatonic`), animating which notes stay the same and which shift.
* **Key Lock Toggle (Independent of Key Selector):** Turn **ON** to mute/dim out-of-key notes, or **OFF** to play all 25 chromatic keys while keeping active-key highlights visible.
* **3 Scaffolding Modes:**
  1. `Play & Hear` — Lower-octave keys trigger full diatonic chords while lighting up individual chord tones across both octaves.
  2. `Reveal the Why` *(default)* — Shows chord-tone shapes, note names, Roman numerals / Nashville numbers, and the live readout.
  3. `Take Off the Wheels` — Disables one-finger chords and hides optional hint labels for independent two-octave playing.
* **Left-Hand Modifier Strip:** Toggleable/holdable `Minor`, `7th`, `sus4`, and `9th` modifiers plus an **Inversion Cycle** (`Root` → `1st Inv` → `2nd Inv`).
* **Live "Why" Readout:** Displays chord name + Roman numeral (`G7` / `V7`), formula (`Root – M3 – P5 – m7`), and a plain-English one-line delta.
* **Tactile Pulse / Metronome:** BPM slider (60–160), `4/4` / `3/4` switch, visual beat indicator, and `Strum / Arp` toggle.
* **4-Slot Chord Progression Ribbon:** Preloaded with `I – V – vi – IV`; transposes live when turning the Circle of Fifths.
* **"Hear & Find" Ear Check:** Temporarily hides labels, plays a short motif or tonic chord, and prompts the user to echo it or locate the "home" (tonic) note.

### Phase 3: Ergonomic & Hardware Prototyping

* Transition validated software layouts into a physical prototype (foam-core / 3D-printed enclosure).
* Integrate tactile switches, per-key RGB/shape-Diffused LEDs, rotary Circle of Fifths encoder, and onboard audio (speaker + headphone jack) driven by **ESP32** or **Raspberry Pi**.
* Validate key spacing, travel, physical fatigue, and spatial orientation without relying solely on a glass screen.

### Phase 4: Extended Curriculum & Musicality Features

* Velocity- and pressure-sensitive (**MPE**) expression to teach dynamics, phrasing, and articulation.
* Built-in micro-lessons and guided ear-training progressions across Tier 1–3 concepts.
* Optional parallel **standard 5-line staff notation** view for learners who want to transfer to traditional sheet music.
* On-device progression saving, lightweight looping, and expanded scale/mode libraries.

### Phase 5: Production Readiness & Open Ecosystem

* Standalone firmware with zero required apps, accounts, or subscriptions.
* Class-compliant **USB-C MIDI + Audio** so the hardware remains permanently useful with DAWs and third-party synths.
* Open documentation and repair-friendly modular hardware design to avoid ecosystem lock-in.

---

## Colorblind-Safe Key Encoding

Visual feedback never relies on color alone. Chord-tone roles are paired with distinct geometric badges:

* `●` **Filled circle** — Root
* `▲` **Triangle** — 3rd
* `◆` **Diamond** — 5th
* `○` **Ring** — 7th / Extension

---

## Curriculum Overview

| Tier | Core Concepts | How the Instrument Teaches It |
| :--- | :--- | :--- |
| **Tier 1: Foundation** | Pulse, Rhythm, Meter, Pitch, Octaves, Audiation | Tactile metronome, call-and-response prompts, spatial octave layout, "Hear & Find" ear check |
| **Tier 2: Grammar** | Intervals, Scales, Modes, Triads, Extensions, Inversions | Left-hand modifiers, shape-coded chord tones, two-octave inversion stacking, live formula readout |
| **Tier 3: Harmony & Transfer** | Functional Harmony (`I–IV–V–I`), Key Relationships, Expression | Roman numeral / Nashville dual labeling, Circle of Fifths dial, 4-slot progression ribbon, velocity/MPE |
| **Transfer Layer (Optional)** | Standard 5-Line Staff Notation | Optional parallel view added after concepts are heard and understood |

---

## Repository & Development Notes

* **Phase 2 Prototype:** Designed to be scaffolded and iterated in **Google Antigravity** (using **Gemini Helium**). Open the built app in a modern browser (Chrome or Edge recommended for **Web MIDI API** support).
* **User Testing Focus:** Watch non-musicians interact with the **Inversion Cycle**, **Circle of Fifths dial**, and **one-line "Why" readout**—refine whatever causes hesitation before moving to hardware fabrication.