# Dashboard globe, header dropdown and calmer charts

Status: approved by the owner (2026-12-10). Replaces the map layout in `2026-12-09-client-map-design.md`, including its
"no pan or zoom" and "no new runtime dependency" rules, and the scope bar in `2026-12-09-dashboard-all-destinations-design.md`.

## Decisions
1. **Header.** No "Last booking from Insightly". One dropdown beside the title: ALL DESTINATIONS, then the seven.
   A destination switches the whole app, as before; ALL DESTINATIONS changes the dashboard only. The map's own destination select goes.
2. **Globe.** Drawn in SVG with `d3-geo`. Drag, arrow keys and buttons spin and zoom. UK, Camino, ALPS and Italy share
   one "Europe" pin until zoomed in, because they overlap at world scale. A pin or table row opens that destination's client list in a pop-up.
   Only the fields shown are sent to the browser, never traveller notes. The table stays, for the far side and for screen readers.
   "All Clients": WON trips not yet finished. "On route this month": WON trips whose start date is in the current Sydney month.
3. **Charts.** One blue; the current month is at full strength. Orange means urgent, red means cancelled.
   Muted destination colours appear on the map and its pop-up only.
4. **Add-ons** sit under Customer service.

## Approaches considered
- **Drawn globe (chosen):** sharp, themeable, real focusable pins; one small maths package.
- **WebGL globe:** more striking, but heavy and harder to use by keyboard.
- **Better flat map:** least work, but no spin.

Land outline: Natural Earth 1:50m (public domain) through `world-atlas`, simplified into `src/lib/world-land.json`.
