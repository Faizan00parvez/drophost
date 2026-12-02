# DropHost Design System (DESIGN.md)

## Palette
- Ground (Paper): `#F7F6F2` with 2.8% fractalNoise grain overlay
- Elevated Surface: `#FFFFFF`
- Primary Ink: `#111110`
- Secondary Graphite: `#5C5B57`
- Hairline Border: `#E3E1DA`
- Single Locked Accent (Signal Vermilion): `#C83610` (hover `#A82B0B`, WCAG 2.2 AA 4.5:1+)
- Semantic Live Green: `#15803D` (strictly for live status indicators)

## Typography
- Display / Headings: `Space Grotesk` (600–700, tight tracking)
- UI Body: `Plus Jakarta Sans` (400–700)
- Technical / Code / Endpoints / Slugs: `JetBrains Mono` (`tabular-nums` for counters)

## House Rules
- Zero purple/indigo gradients, zero neon glows, zero icons inside tinted squares.
- Zero em-dashes in UI copy; use sentence-case labels rather than tracked all-caps.
- Flatten nested cards with hairline dividers (`border-l`, `border-t`) instead of card-in-card borders.
- Maintain `2px solid #E5481F` `:focus-visible` keyboard rings on every interactive control.
- Respect `prefers-reduced-motion` and keep transitions on `cubic-bezier(0.22, 1, 0.36, 1)`.
