# Design Polish — Walkthrough

## Time Machine Fixes

### Cards Stack Upward Only
[TimeMachine.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/components/TimeMachine.tsx) — Rewrote stacking logic: max 10 visible cards stacking upward via `translateY(-offset)` + `translateZ(-depth)` + `scale`. Cards below the active index are hidden (no trail). Scroll-wheel navigates forward/backward through the full list.

### Fisheye Tick-Bar Timeline
Added a sliding inner wrapper (`tm-timeline-inner`) that `translateY` animates to center the active tick. Each tick has a horizontal bar (`tm-tick-bar`) + date label, with size/opacity scaled by distance from the active index (fisheye effect).

````carousel
![Home Screen — no dot, avatar image, mix-blend-mode icons](/Users/sofianedelloue/.gemini/antigravity/brain/79bad39b-a728-4cc9-8e89-17d2f857f9ff/home_screen_idle_1771354285299.png)
<!-- slide -->
![Time Machine — initial state, tick bars visible on right](/Users/sofianedelloue/.gemini/antigravity/brain/79bad39b-a728-4cc9-8e89-17d2f857f9ff/time_machine_initial_check_1771354547082.png)
<!-- slide -->
![Time Machine — after scrolling, timeline slides to center active tick](/Users/sofianedelloue/.gemini/antigravity/brain/79bad39b-a728-4cc9-8e89-17d2f857f9ff/time_machine_scrolled_check_1771354553184.png)
````

## App-Wide Design Changes

| Change | File | Details |
|--------|------|---------|
| Remove dot from logo | [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx#L416-L420) | Replaced `<div>` + status-dot with clickable `<a>` tag |
| Mix-blend-mode | [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css#L102-L117) | Wordmark + persistent buttons use `mix-blend-mode: difference` |
| Fonts | [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css#L6-L55) | Only Newfoundation Whyte (UI) + ABC Viafont (terminal) |
| Terminal spacing | [index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css#L371-L373) | Replaced `border-right: 1px solid` with `margin-right: 2rem` |
| Profile avatar | [App.tsx](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/App.tsx#L447-L450) | `<img src="/avatar.png">` instead of SVG placeholder |

![Recording of all changes](/Users/sofianedelloue/.gemini/antigravity/brain/79bad39b-a728-4cc9-8e89-17d2f857f9ff/final_timeline_check_1771354535011.webp)
