---
name: ui-rework-plan
description: Plan for Crimson Nocturne greyscale dark mode UI rework
metadata:
  type: project
---

## Plan: UI Rework to Crimson Nocturne Greyscale Dark Mode

### Current State
- `main.blood`: Dark red theme (RED=0xE0122E, PANEL=0x160507, BLACK=0x070203, PALE=0xFF9AA5)
- `native_shim.blood`: Basic Color, Style, Env, View, Cmds types
- `notes/src/main.blood`: Notes app with beveled buttons (border_width: 3.0), dither/grain backgrounds, red-accented inputs
- Native module has drag animation support (drag.blood), SVG rendering, spring/animation system

### Visual Changes Required

#### 1. Color Palette Rewrite
- Replace RED (0xE0122E) with accent #e8605b
- Replace PANEL (0x160507) with surface #15191e  
- Replace BLACK (0x070203) with bg #080b0f
- Replace PALE (0xFF9AA5) with muted/text colors
- Add: subtle rgba(43,50,59,0.40), faint #73787f, link #93baed, ok #7ccd8e, warn #e0ae57, danger #fb9890

#### 2. Remove Dither/Bevel Clutter
- Remove `background: grain.png` dither from screen()
- Remove beveled borders (reduce border_width from 3.0 to 1.0 or 2.0 in HighContrast)
- Remove decorative blood effects from cards/headers/pills/dividers/icons/chrome
- KEEP: drag drip animation wiring (drip*.png / pool.png / goo.png)
- KEEP: particle explosion effect

#### 3. Button Rework
- Unified flat/hairline secondary buttons
- Subtle selected hover/active states
- Restrained accent primary (#e8605b) 
- Danger destructive (#fb9890)
- Consistent padding, radius, legible typography
- No heavy drop shadows or bevels

#### 4. New Components (native_shim.blood)
- Determinate progress_bar: clamped 0.0..=1.0, capsule track with subtle at 0.25 alpha, accent fill, optional muted label
- Animated skeleton placeholder: selected bg, 4.0 radius, 0.75 opacity, animate: true, decorative

#### 5. Audio & Mute
- Add splash and squish sound effects on interactions
- Reuse/extend res/raw/drip.wav or native audio hooks in shim/bridge
- Add mute toggle in app state, UI chrome, and persistence (Cmds / storage)
- Mute immediately silences all splash, squish, and drip audio

### Files to Modify
1. `main.blood` - Color scheme, button styles, remove dither/bevels, restyle UI
2. `native_shim.blood` - Add progress_bar and skeleton types/functions
3. `notes/src/main.blood` - Rewrite with new palette and components
4. Any resource/audio files as needed

### Verification
- `blood check --all-errors` must remain clean
- `blood lint` must pass (fix unused_local, redundant_self_copy, shim issues)
- `blood test` or minimal smoke test