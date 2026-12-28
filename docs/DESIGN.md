# NANO website — design plan

## Direction

Charcoal canvas, warm white type, restrained ice-blue accents. An editorial product page with generous space and fine dividers, rather than a wall of cards. Use only the corrected official N symbol and actual public application screenshots. No generated imagery, video or animation dependency.

Cinematic layer (feature branch, see [CINEMA.md](CINEMA.md)): on capable desktops a procedural, unbranded laptop carries the product story in WebGL, with the real captures as crisp DOM layers on its display. It is progressive enhancement; every other context gets this page, plus a static still of the same laptop.

## Page sequence

1. Floating navigation; compact, keyboard-accessible mobile disclosure.
2. Split hero: headline, one plain sentence of what NANO does, release/download actions, the three requirements, dimensional official symbol. Small pointer response on fine pointers only.
3. Product introduction and interactive four-view screenshot showcase: Home, Thinking, Conversation, voice overlay (static laptop still above it).
4. LOCAL / AUTO / CLOUD: three editorial columns with local highlighted, explicit routing and voice/network caveats.
5. Brain: real three-node graph screenshot, explanatory notes about active memories and their actual relationships. (Moved after the modes for the cinematic story; its AUTO/CLOUD note now follows their explanation.)
6. Capabilities: numbered rows for conversation, Windows interaction and optional voice.
7. Privacy/security: clear data flows, scoped permissions, encrypted credentials, three short lists (what NANO does without asking, what it asks about first, what it never does), links to original documentation.
8. Creator: public repository handle in one configuration field, personal project story; no private biographical details.
9. Open development and Beta: current capabilities versus documented pending work, no dates or invented roadmap commitments.
10. Download: official release, checksum instructions, unsigned installer, manual updates and clean-Windows validation limitation.
11. Minimal footer with source/support links.

Nubi, the mascot, has her own section with the app's own drawing (`src/components/nubi-drawing.js`, an exact copy; never redraw it here) and her six faces, still. Until a release contains her, the section and the roadmap say she comes with the next Beta.

## Reading sizes, contrast and rhythm

- Outside titles there are three sizes, the same on every screen: 15px to read, 13px for notes and captions, 12px for mono labels (section introductions 17px, buttons 14px). Nothing between the menu and the footer goes under 12px (the small numbers in the menu are 10px).
- Text greys are `--muted` and `--quiet`. Both keep 4.5:1 over the lightest smoke the backdrop can draw (`#14203F`), which axe cannot see because it is a canvas; `npm run verify` checks the text of every section against it. Do not add other greys for text.
- Section padding: 118px from 1700px wide, 92px below, 72px up to 1000px, 56px up to 700px.

## Implementation

Next.js App Router, TypeScript, React, ordinary CSS. Static server-rendered sections with small client islands for navigation, tabs and pointer motion. Content and release constants separate. Local assets with Next Image, self-hosted font via Next Font. Reduced-motion and no-JavaScript defaults remain complete.

## Verification

Lint, typecheck, production build; Chromium at 1920/1440/1280/768/390/360 widths. Screenshot hero/full page/mobile/Brain/download, inspect images; test all tabs, mobile disclosure, Escape/focus, reduced motion, links, overflow and browser errors. Verify preview before any production deployment.
