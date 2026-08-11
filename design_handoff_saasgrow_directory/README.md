# Handoff: saasgrow.ai — SaaS Tool Directory

## Overview
saasgrow.ai is a curated directory where founders discover SaaS tools and makers submit their own products. This package covers the full public site: a marketing home, a browse/discover experience over 20 categories × 20 products, a category index, a weekly launch board, a multi-step submit flow with badge verification, plus Sign in, Blog, About, and Contact pages. Visual direction: light, editorial, cream canvas with a single green accent — clean and confident, not "AI slop".

## About the Design Files
The files in `design_files/` are **design references authored in HTML** (a component prototype system). They are **not production code to copy directly**. Each `*.dc.html` is a prototype showing the intended look, layout, and behavior. Your task is to **recreate these designs in the target codebase's environment** using its established patterns and libraries. If no codebase exists yet, choose an appropriate stack — **Next.js + React + Tailwind (or CSS Modules)** is a natural fit for this design — and implement there.

The prototypes use inline styles and a small runtime; treat the markup as a spec for structure and the values below as the source of truth for tokens. `saas-data.js` is genuinely reusable — it's a plain `window.SAASGROW = {…}` catalog you can convert to JSON/an API seed as-is.

## Fidelity
**High-fidelity.** Final colors, typography, spacing, radii, and interactions are all specified. Recreate the UI closely, then swap the mock catalog for real data and wire the forms to real endpoints.

## Design Tokens

### Color
| Role | Value |
|---|---|
| Canvas background | `#f6f5f1` |
| Surface / card | `#ffffff` |
| Ink (primary text) | `#14140f` |
| Body text | `#55554f` |
| Muted text | `#6a6a60` |
| Faint text / meta | `#8a8a80` |
| Faintest / disabled | `#a0a096`, `#b6b6ae` |
| Borders | `#e7e5dd` (card), `#e4e2da` (chip), `#e0ded6` (input), `#eceae3` / `#f0efe9` (hairline) |
| Neutral chip bg | `#eae9e2`, `#f0efe9`, `#f2f1ec` |
| **Accent green** | `#0f9d58` (hover `#0b7a44`; dark-on-tint text `#0f7a44`) |
| Accent tint bg | `#e8f6ee` |
| Success banner | bg `#eef8f1`, border `#cfe9d9`, text `#0f7a44` |
| Dark panel | bg `#14140f`; on-dark text `#ffffff` / `#c8c8bf` / `#a8a89f` / `#8f8f86`; divider `#2a2a22`; active row `#1e1e18` |
| Dark green gradient (sign-in panel) | `radial-gradient(120% 120% at 100% 0%, #1e3a2a 0%, #14140f 60%)` |

**Logo/product tile palette** — tint (bg) / fg (letter) pairs, assigned per item:
`#e8f6ee/#0f9d58`, `#eef1ff/#4f46e5`, `#fdeef2/#db2777`, `#fff2e6/#d97316`, `#e9f6fb/#0e93c4`, `#f3ecfb/#7c3aed`, `#fef6e0/#b8860b`, `#eafaf1/#059669`, `#feeceb/#dc2626`, `#eef4ea/#4d7c22`, `#e7f0fe/#2563eb`, `#fdf0e7/#c2410c`.

**Pricing chip** tint/fg: Free `#e8f6ee/#0f9d58` · Freemium `#eef1ff/#4f46e5` · Paid `#f0efe9/#5b5b52` · Free trial `#fff2e6/#c2410c`.

### Typography
- **Display & headings:** `Space Grotesk`, 400–700. Negative tracking: hero `-0.035em`, titles `-0.02em to -0.03em`.
- **Body & UI:** `Plus Jakarta Sans`, 400–800.
- **Mono (meta, badge labels, code, "built with"):** `JetBrains Mono`, 400–600.
- **Scale:** hero 76px/0.98 · page title 44–46px · section 28–30px · card title 17–19px · body 14–16px · meta 13px · micro 11–12px.

### Radii
Pill/button `999px` · cards `16–22px` · inputs `11–12px` · logo tiles `10–14px` · small chips/tags `6–9px`.

### Shadows
- Card hover lift: `0 18px 42px -28px rgba(0,0,0,.5)` + `translateY(-2px to -3px)`, transition `.18s`.
- Hero search bar: `0 14px 34px -22px rgba(0,0,0,.4)`.
- Verify/selected pill glow (Launches vote box): `0 0 0 3px rgba(15,157,88,.08)`.

### Layout
- Page content max-width `1200px` (Discover `1320px`, Submit/Sign-in `860–1080px`); horizontal padding `48px`.
- Common gaps `14–24px`. Product grids: Discover `repeat(4,1fr)`, Home/Categories/Blog `repeat(3,1fr)`.

## Screens / Views

### Global chrome
**Nav** (`Nav.dc.html`, ~76px tall, on canvas with `1px #e7e5dd` bottom border, **not** sticky): left = logo (green 32px rounded square with a white rotated 11px diamond, wordmark `saasgrow` in ink + `.ai` in green, Space Grotesk 19px) then links **Discover · Categories · Launches**. Right = **Sign in** (text link) and **Submit a tool** (dark pill `#14140f`, hover fills green). Active link is green + weight 700. **Pricing was intentionally removed from the nav.** Takes an `active` prop (the current page label).

**Footer** (`Footer.dc.html`, dark `#14140f`): 4 columns — brand + blurb, Explore (Discover/Categories/Launches), For makers (Submit/Sign in/Get featured), Company (About/Blog/Contact). Bottom bar: `© 2026 saasgrow.ai — 400 tools indexed & verified.` + `Privacy · Terms`. Link hover → white.

### 1. Home (`Home.dc.html`)
- **Hero, asymmetric 1.35fr / 1fr:** left = eyebrow pill (green dot + "400 tools · 20 categories · updated hourly"), 76px Space Grotesk headline "The shortcut to the **right** SaaS." (right = green), 19px subtext, a white search bar (icon + input + dark "Search" button linking to Discover), and a "Popular:" row of chip links. Right = **"Trending today"** dark card: top-3 products (rank, logo tile, name, category, ▲votes); rank 1 sits on `#1e1e18` with green accents; footer row "● New tools added daily" + "Vote now ↗".
- **Category rail:** draggable horizontal strip (see Interactions) — "All" dark pill + all 20 category pills.
- **Fresh this week:** 3-col grid of product cards (see card spec).
- **Submit CTA band:** dark rounded panel, headline + green pill CTA.

### 2. Discover (`Discover.dc.html`)
- Page title "Discover 400 tools", subtitle, a search bar + "Sort: Trending ↓" / "Pricing: All" faux-controls.
- **Draggable category strip** (sticky, `top:12px`): "All 400" + 20 category pills. Selecting one highlights it (dark pill, white text) and **filters the list to that one category**; "All" shows every category section. Selection also syncs to the URL hash.
- **Category sections:** for each shown category — header (40px logo tile with category initials, name, "N tools") then a `repeat(4,1fr)` grid of that category's 20 product cards.

### 3. Categories (`Categories.dc.html`)
- Title "Browse by category", 3-col grid of 20 cards. Each card: 52px category tile + count pill, name, blurb, 3 sample tool-name chips, and "Explore N tools →" in green. Whole card links to `Discover#cat-<id>`; hover lifts.

### 4. Launches (`Launches.dc.html`) — weekly launch board
- Header "Launchpad" + description (top 3 win a badge + dofollow backlink), "Launch yours →" dark pill, tab pills (This week / Past week / Past month), and a green "Voting closes in 5d 22h" pill.
- A single white rounded list container; each row: rank number (rank 1 green), 64×56 logo tile, name + NEW/pricing chips, tagline, a mono **"built with"** row of stack tags + "Added N days ago", and on the right a share icon, a **green-outlined vote box** (`▲` + count, tinted bg + soft glow), and a heart box (`♥` + count). Footer link "See all projects →".

### 5. Submit (`Submit.dc.html`) — multi-step
- Centered title "Submit your tool" + subtitle.
- **Stepper (3 steps):** 1 Launch type · 2 Tool information (active, dark circle) · 3 **Get your badge** ("Embed & verify", upcoming/grey). Circles 44px; step 1 green-filled, step 2 dark-filled, step 3 grey.
- **Card A "Basic information":** Website URL + green **AI Autofill** button (lightning icon); Tool name + Short title (with `0/100` counter); Description (`0/320`); Category `<select>` (populated from the 20 categories) + Pricing segmented (Free selected = green outline); Tags input with removable green chips; a two-up row of **Logo** dropzone (square) and **Website screenshot** dropzone (striped 1280×720 placeholder with mono label). Footer: "← Back" + dark "Continue to get your badge →".
- **Card B "Get your badge":** left = rendered badge preview ("FEATURED ON saasgrow.ai" dark chip), embed `<a><img></a>` code in a dark code box + "Copy code"; right = **"Verify badge by URL"** input + green **Verify badge** button, a green success banner ("Badge verified"), and a "Verified" chip preview. Footer: "← Back" + dark "Publish listing →".
- Below card: checklist row "✓ Free listing · ✓ Dofollow backlink · ✓ Cited by AI search · ✓ Verified badge".

### 6. Sign in (`SignIn.dc.html`)
- Split card (1fr/1fr). Left = "Welcome back", Google (correct multicolor "G" SVG) + GitHub SSO buttons, "or" divider, Email + Password (with "Forgot?") fields, green "Sign in" button, "Create an account" link. Right = dark green-gradient brand panel: logo, "Join 2,100+ founders…", 3 green-checked benefits, and a testimonial card.

### 7. Blog (`Blog.dc.html`)
- Title + topic filter pills. **Featured post** (2-col: striped cover + text with FEATURED badge, 30px title, excerpt, author avatar + date/read). **6-post grid** (3-col) with tinted striped covers, topic chip, title, excerpt, author·date·read. Dark **newsletter band** with email input + green Subscribe.

### 8. About (`About.dc.html`)
- Centered hero ("Since 2025" pill, 56px headline, intro). **4 stat cards** (400 tools / 20 categories / 2,100+ makers / Weekly Chart). **How it works** 3 steps (numbered green tiles). Dark **"What we believe"** panel with 3 values. **Team** 4 avatar cards. Closing CTA (Submit / Browse).

### 9. Contact (`Contact.dc.html`)
- Centered header. 1.3fr/1fr split: left = message form (Name/Email, Topic segmented pills, Message, dark "Send message"); right = 3 channel cards (Email / Live chat / Advertise, each an icon tile + copy) and a green "Avg. response: under 24h" note card.

## Interactions & Behavior
- **Draggable category rail (Home + Discover):** click-and-drag to pan horizontally (`mousedown/move/up/leave` adjusting `scrollLeft`), native scrollbar hidden, `cursor: grab → grabbing`. A movement > 4px marks the gesture as a drag and **suppresses the click** so a drag never selects/navigates. Implement as a controlled scroll container (or a headless drag-scroll hook) in the target framework.
- **Discover filtering:** clicking a category chip sets the selected category, applies the active (dark) style, filters visible sections to that category, and updates the URL hash (`#cat-<id>`). "All" clears the filter. On load, an incoming `#cat-<id>` hash preselects that category.
- **Card hover:** shadow lift + `translateY(-2/-3px)`, transition `.18s`; buttons/links transition color/background `.12–.15s`.
- **Nav:** `active` prop controls the highlighted item.
- Forms are visual only in the prototype — wire submit, validation (required fields, URL format, counters at 100/320), file uploads, badge verification, and auth to real services.

## State Management
- **Discover:** `selectedCategory` (default `'all'`, initialized from URL hash) and transient drag state (`down`, `moved`, startX, startScrollLeft). Selecting writes to state + hash.
- **Home:** transient drag state for the rail.
- **Submit:** step index (1–3), all field values, tag list, uploaded logo/screenshot, badge-verify URL + verification status.
- **Forms/auth:** field state + submission/loading/error states (not implemented in mock).
- **Data:** load the catalog once (see below) and derive trending (sort by votes), fresh (isNew), per-category lists, and launch board (newest/top).

## Data Model (`saas-data.js`)
`window.SAASGROW = { categories: Category[], total: number }` (20 categories, 400 products total). Convert to JSON or a DB seed.

```
Category { id: string, name: string, tint: string, fg: string, count: number, blurb: string, products: Product[] }
Product  { name, tagline, tags: string[], votes: number, initials: string,
           tint: string, fg: string, pricing: 'Free'|'Freemium'|'Paid'|'Free trial', isNew: boolean }
```
Products within a category are pre-sorted by votes (desc). `tint`/`fg` drive the logo tile colors; `initials` is the 1–2 char monogram. Replace with real logos/data when available.

## Assets
- **Fonts:** Space Grotesk, Plus Jakarta Sans, JetBrains Mono (Google Fonts).
- **Icons:** inline SVG (search, share, upload, checkmark, mail/chat/megaphone, lightning). Swap for your icon library (Lucide/Heroicons match the 2px stroke style).
- **Logo:** CSS-only mark (green rounded square + white rotated diamond) — no image asset.
- **Images:** product logos, blog covers, and product screenshots are **striped placeholders** in the prototype — supply real images. Recommended: logo 512×512, blog/website screenshots 1280×720.
- **Google "G"** on Sign in is an accurate multicolor SVG; keep or replace with the official brand asset.

## Files
All under `design_files/`:
- `Home.dc.html`, `Discover.dc.html`, `Categories.dc.html`, `Launches.dc.html`, `Submit.dc.html`, `SignIn.dc.html`, `Blog.dc.html`, `About.dc.html`, `Contact.dc.html`
- `Nav.dc.html`, `Footer.dc.html` (shared chrome; `Nav` takes an `active` label prop)
- `saas-data.js` (the `window.SAASGROW` catalog — directly reusable)

> Note: the `.dc.html` files are prototypes and rely on a design-component runtime, so they aren't standalone-runnable outside this project. Read them for structure and exact values; rebuild the UI natively in your stack.
