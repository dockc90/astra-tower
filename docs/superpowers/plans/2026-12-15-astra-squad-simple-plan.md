# Astra Tower Ultra-Simple 3-Party & Seal Online Gem Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform Track 1 (`index.html`) into a Slotbound-benchmarked single-screen 2-column dark-fantasy tactical board featuring a 3-hero class party, Method B hybrid enhancement (`3 individual class weapons + shared armor/ring` with `+2` Great Success jackpots), Seal Online 5-gem elemental enchants with automatic party combos, Gundam/Seal Online crisp vector VFX, and 3-card floor-boss relic drafts.

**Architecture:** Replace the 440px portrait drawer layout and cutout-sprite pipeline with a pure high-DPI Canvas 2D vector renderer (`vfxRenderer.ts`) and a `1440px` 2-column dashboard (`main.ts`, `styles.css`). Game state (`saveManager.ts`) migrates `v2` saves into `v3` (`3 party slots + 2 shared defensive slots + relics`), while `combatEngine.ts` runs 3-role auto-combat at `1x/2x/4x` speed with a single `Space` Awaken/Dodge active command.

**Tech Stack:** TypeScript 5.7 (strict), Vite 6 multi-page build (`index.html` + `slotbound.html`), HTML5 Canvas 2D, Web Audio API (`SoundEngine`).

**Spec:** `docs/superpowers/specs/2026-12-15-track2-party-rune-vfx-design.md`

## Global Constraints
- Preserve `slotbound.html` and `src/slotbound/*` untouched; `npm.cmd run build` must build both `index.html` and `slotbound.html`.
- Never use ASCII tilde (`0x7E`) or markdown strikethrough in any UI string, doc, or comment.
- Do not depend on white-background cutout PNGs or black-background additive PNGs (`vfx_wings.png`, `vfx_circle.png`).
- Keep Left UI strictly to 3 tabs (`강화·보석`, `파티 3인`, `층 선택`) and Right bottom controls to 1 active command (`파티 각성·긴급회피`).

## Review Focus
- Migrating an existing `astra_tower_topview_v2` save in `localStorage` must preserve `gold`, `stones`, `highestFloor`, `highestStage`, weapon level (into slot 0), armor level, and ring level without throwing on missing fields.
- Changing a party slot's `classId` must retain `weapon.level`, `weapon.bonusRate`, `weapon.pity`, `weapon.runeId`, and `weapon.runeLevel` 100%.
- Enhancing or gem-upgrading when `stones` are insufficient but `gold` covers `baseGold + missingStones * STONE_GOLD_PRICE` must deduct exact gold and remaining stones cleanly without negative balances.
- Defeating a floor's stage `05` boss for the first time must populate `pendingRelicChoices` (3 distinct unowned relics when available) without blocking combat loop rendering.
- Responsive screens narrower than `1100px` must stack the 2 columns cleanly without clipping the canvases.

---

### Task 1: Core Types, 5-Class/5-Gem Config, Relics & Save Migration (`v3`)
**Files:**
- Modify: `src/types.ts`
- Modify: `src/data/gameConfig.ts`
- Modify: `src/state/saveManager.ts`

- [x] Define `HeroClassId`, `RuneElementId`, `PartySlotConfig`, `CoreRelicDef`, `ElementalSynergyInfo`, and `SaveData` (`version: 3`).
- [x] Implement 5 classes, 5 Seal Online gems (`Lv.1-3`), automatic elemental synergies, 12 core relics, Method B stat/power formulas, and 50+ floor scaling in `src/data/gameConfig.ts`.
- [x] Implement `v2 -> v3` save migration, `+2` Great Success enhancement (`18%` base chance on success), gold auto-supplement for missing stones, gem socket/upgrade/swap, party unlock/class swap, and 3-relic draft helpers in `src/state/saveManager.ts`.

### Task 2: Crisp Vector Squad Showcase & Dark Stone Arena Renderer (Seal Online × Gundam VFX)
**Files:**
- Modify: `src/engine/assetLoader.ts`
- Modify: `src/engine/vfxRenderer.ts`

- [x] Make `preloadAllAssets()` instant and clean without runtime flood-fill cutouts.
- [x] Implement `drawSquadShowcaseCanvas()` for the 3-member pedestal preview with class weapons, Seal Online 4/8-point twinkling star sparkles, gem-specific micro-particles, slim Gundam V-binders (`+10` armor), and Fin-Funnel bits (`+16` weapon).
- [x] Implement `drawSquadArenaCanvas()` for the `860x500` dark stone tile arena, crisp squad & enemy/boss tokens, sharp Beam Saber arcs, Beam Arrows, holy heal pulses, micro-electric arcs, Vernier dash afterimages, and elemental combo shock rings.

### Task 3: 3-Party Tactical Auto-Combat Engine & Elemental Combos
**Files:**
- Modify: `src/engine/combatEngine.ts`

- [x] Implement `1x / 2x / 4x` simulation loop, 3-member tactical AI (`guardian` taunt/cleave, `ranger` piercing beam arrow, `priest` heal/party shield, `sorcerer` AoE beam orb, `assassin` flank twin-strike), and live damage/heal contribution tracking.
- [x] Implement 5-gem on-hit procs (`ruby` blast, `sapphire` chill slow, `topaz` chain lightning, `emerald` ally heal, `diamond` true holy damage) and automatic combos (`초전도`, `융해`, `성역`).
- [x] Implement single signature active `triggerPartyAwakenDodge()` (`Space`) and `05` floor-boss first-clear relic callback.

### Task 4: Wide 2-Column Ultra-Simple Dashboard UI & Verification
**Files:**
- Modify: `src/styles.css`
- Modify: `src/main.ts`

- [x] Build Track 2-styled dark-purple & gold `1440px` 2-column layout (`styles.css`), 3-tab left panel, live 3-party contribution meter, single `Space` active dock, and 3-card relic draft modal (`main.ts`).
- [x] Verify TypeScript & Vite production build (`npm.cmd run build`), inspect live UI & gameplay in `ego-browser`, and deploy via `npm.cmd run env:push`, Git commit/push, and `npm.cmd run deploy`.
