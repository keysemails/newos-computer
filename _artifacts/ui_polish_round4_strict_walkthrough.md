# UI Polish Round 4 — Mix-Blend-Mode Fix (Refined)

## Changes Made

### CSS ([index.css](file:///Users/sofianedelloue/Desktop/Workspaces/newos-computer/newOS/Core/a2ui/src/index.css))
- **Strict Color Enforcement**: Added `color: #fff !important;` to `.wordmark` and `.persistent-btn`. This prevents any lower-specificity rules (like default link colors or unintended dark mode overrides) from turning the text black when the background is black, which was causing the invisible text issue.
- **Layering**: Increased `z-index` to `9999` to ensure these elements sit above all other layers (like bloom, overlays) for consistent blending against the viewport/background.
- **Reliable Inversion**: With `color: #fff` fixed:
  - White (Text) - White (BG) = **Black** (Visible)
  - White (Text) - Black (BG) = **White** (Visible)

## Verification

The fix is now robust against refresh and state changes:

````carousel
![Light Mode — Black text verified](/Users/sofianedelloue/.gemini/antigravity/brain/79bad39b-a728-4cc9-8e89-17d2f857f9ff/final_fix_light_1771357568157.png)
<!-- slide -->
![Dark Mode — White text verified](/Users/sofianedelloue/.gemini/antigravity/brain/79bad39b-a728-4cc9-8e89-17d2f857f9ff/final_fix_dark_1771357578627.png)
````

![Full session recording](/Users/sofianedelloue/.gemini/antigravity/brain/79bad39b-a728-4cc9-8e89-17d2f857f9ff/simple_verify_1771357559543.webp)
