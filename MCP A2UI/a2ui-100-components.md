# A2UI Component Library — 100 General-Purpose Components on MCP

> Universal daily-life components rendered via A2UI (JSON Patch over SSE), each backed by an MCP server endpoint. Components are designed to be composable, voice-invocable, and filesystem-canonical.

---

## 1 — TIME & CALENDAR

### 1. World Clock Dashboard
**Look:** Horizontal strip of analog/digital clock faces with city labels, draggable to reorder. Dark mode with luminous hands. Tapping a clock expands a mini timezone converter.
**MCP:** `mcp://time.newos/clocks` — `tools/getTime`, `tools/convertTimezone`, `resources/worldClocks`

### 2. Calendar Month View
**Look:** Clean grid calendar with color-coded event dots. Swipe between months. Events peek on hover as pill-shaped summaries. Week starts configurable (Mon/Sun).
**MCP:** `mcp://calendar.newos/events` — `tools/listEvents`, `tools/createEvent`, `tools/deleteEvent`, `resources/calendars`

### 3. Calendar Week Planner
**Look:** 7-column layout with hourly rows. Events as colored blocks with drag-to-resize handles. Current-time red line. Ghost blocks for tentative items.
**MCP:** `mcp://calendar.newos/week` — `tools/listEvents{range}`, `tools/moveEvent`, `tools/resizeEvent`

### 4. Daily Agenda
**Look:** Vertical timeline with time markers on the left, event cards on the right. Cards show title, location icon, attendee avatars. Gaps highlighted as "free time."
**MCP:** `mcp://calendar.newos/today` — `tools/getTodayAgenda`, `tools/quickAdd`, `resources/todayEvents`

### 5. Countdown Timer
**Look:** Large centered digits (HH:MM:SS) with a circular progress ring. Preset buttons (5m, 15m, 25m, 1h). Pulsing glow when <10s remaining.
**MCP:** `mcp://time.newos/timer` — `tools/startTimer`, `tools/pauseTimer`, `tools/resetTimer`, `resources/activeTimers`

### 6. Stopwatch
**Look:** Minimal centered display with lap times listed below in a scrollable column. Start/Lap/Reset buttons as large touch targets.
**MCP:** `mcp://time.newos/stopwatch` — `tools/start`, `tools/lap`, `tools/reset`, `resources/laps`

### 7. Pomodoro Focus Session
**Look:** Tomato-red circular timer with session count dots below (●●●○). Work/break toggle. Ambient sound selector in corner. Session history drawer.
**MCP:** `mcp://focus.newos/pomodoro` — `tools/startSession`, `tools/skipBreak`, `tools/getStats`, `resources/sessionHistory`

---

## 2 — TASKS & PRODUCTIVITY

### 8. Todo List
**Look:** Single-column list with checkboxes, inline editing, drag-to-reorder handles. Completed items strike through and fade. Quick-add bar pinned at top.
**MCP:** `mcp://tasks.newos/todos` — `tools/addTodo`, `tools/toggleTodo`, `tools/reorderTodos`, `resources/todos`

### 9. Kanban Board
**Look:** Horizontal columns (Backlog → In Progress → Done) with draggable cards. Cards show title, assignee avatar, priority dot. Column count badges.
**MCP:** `mcp://tasks.newos/kanban` — `tools/moveCard`, `tools/addCard`, `tools/archiveCard`, `resources/boards`

### 10. Checklist (one-off)
**Look:** Simple numbered or bulleted checklist with checkboxes. Progress bar at top. "Copy unchecked to new list" button at bottom.
**MCP:** `mcp://tasks.newos/checklist` — `tools/createChecklist`, `tools/toggleItem`, `tools/getProgress`

### 11. Habit Tracker
**Look:** Grid of habits (rows) × days (columns) with filled/empty circles. Streak count badges. Weekly/monthly toggle. Heatmap color intensity for consistency.
**MCP:** `mcp://habits.newos/tracker` — `tools/logHabit`, `tools/getStreaks`, `tools/addHabit`, `resources/habits`

### 12. Eisenhower Matrix
**Look:** 2×2 grid labeled Urgent/Not Urgent × Important/Not Important. Tasks as draggable chips in each quadrant. Color-coded quadrants (red/yellow/blue/gray).
**MCP:** `mcp://tasks.newos/matrix` — `tools/categorizeTask`, `tools/moveTask`, `resources/matrixView`

### 13. Weekly Review Dashboard
**Look:** Split view: left shows completed items with checkmarks, right shows upcoming week preview. Stats strip (tasks done, streak days, focus hours).
**MCP:** `mcp://tasks.newos/review` — `tools/getWeeklySummary`, `tools/planNextWeek`, `resources/weeklyStats`

### 14. Project Timeline (Gantt-lite)
**Look:** Horizontal bars on a time axis. Dependencies shown as thin connector arrows. Milestones as diamonds. Today marker. Zoom in/out on time scale.
**MCP:** `mcp://projects.newos/timeline` — `tools/addMilestone`, `tools/setDependency`, `tools/shiftDates`, `resources/projectTimeline`

---

## 3 — NOTES & WRITING

### 15. Quick Note
**Look:** Single plain text area with auto-save. Character/word count in footer. Monospaced or serif toggle. Timestamps auto-appended on each edit session.
**MCP:** `mcp://notes.newos/quick` — `tools/saveNote`, `tools/appendNote`, `resources/recentNotes`

### 16. Markdown Editor
**Look:** Split-pane: left is raw markdown with syntax highlighting, right is live rendered preview. Toolbar with formatting shortcuts. File tree sidebar.
**MCP:** `mcp://notes.newos/editor` — `tools/saveDocument`, `tools/renderMarkdown`, `resources/documents`

### 17. Scratch Pad (Ephemeral)
**Look:** Blank canvas with a faint grid. Text typed anywhere on click. Color-coded sticky note zones. "Clear all" button with confirmation. Nothing saved to disk unless pinned.
**MCP:** `mcp://notes.newos/scratch` — `tools/addBlock`, `tools/pinToNote`, `tools/clearPad`

### 18. Journal Entry
**Look:** Lined paper aesthetic with date header auto-filled. Mood selector (5 emoji faces) at top. Prompt suggestion in light gray. Word count and entry streak in footer.
**MCP:** `mcp://journal.newos/entry` — `tools/writeEntry`, `tools/setMood`, `tools/getPrompt`, `resources/entries`

### 19. Voice Memo Transcription Card
**Look:** Waveform visualization at top with play/pause. Transcribed text below in editable block. Speaker labels if multi-voice. Timestamp markers clickable to jump in audio.
**MCP:** `mcp://voice.newos/memo` — `tools/transcribe`, `tools/editTranscript`, `tools/summarize`, `resources/memos`

### 20. Meeting Notes Template
**Look:** Structured card: Attendees (avatar chips), Agenda (numbered), Discussion (free text), Action Items (checkboxes with assignee tags), Follow-ups (date-tagged).
**MCP:** `mcp://notes.newos/meeting` — `tools/createMeetingNote`, `tools/extractActions`, `tools/shareNote`, `resources/meetingNotes`

### 21. Bookmark/Read-Later Card
**Look:** Card with page thumbnail, title, source favicon, saved date. Tags as colored pills. "Summarize" button generates AI summary inline. Archive/Delete actions.
**MCP:** `mcp://bookmarks.newos/readlater` — `tools/saveBookmark`, `tools/summarizeBookmark`, `tools/tagBookmark`, `resources/bookmarks`

---

## 4 — COMMUNICATION

### 22. Email Composer
**Look:** To/CC/BCC fields with contact auto-complete. Subject line. Rich text body with formatting toolbar. Attachment tray. "AI Rewrite" toggle for tone adjustment.
**MCP:** `mcp://email.newos/compose` — `tools/sendEmail`, `tools/saveDraft`, `tools/suggestRewrite`, `resources/drafts`

### 23. Email Inbox List
**Look:** Single-column message list with sender avatar, subject, preview snippet, timestamp. Unread items bold with blue dot. Swipe actions (archive, snooze, delete).
**MCP:** `mcp://email.newos/inbox` — `tools/listEmails`, `tools/archiveEmail`, `tools/snoozeEmail`, `resources/inbox`

### 24. Chat Message Thread
**Look:** Bubbles layout (left=them, right=you). Timestamps between message groups. Typing indicator dots. Reply-to with quoted block. Emoji reactions below bubbles.
**MCP:** `mcp://chat.newos/thread` — `tools/sendMessage`, `tools/reactToMessage`, `tools/getThread`, `resources/conversations`

### 25. Contact Card
**Look:** Rounded card with avatar, name, role/company. Quick-action row: call, message, email, video icons. Recent interactions timeline below. Editable fields.
**MCP:** `mcp://contacts.newos/card` — `tools/getContact`, `tools/updateContact`, `tools/logInteraction`, `resources/contacts`

### 26. Quick Reply Suggestions
**Look:** Horizontal scrollable pill buttons below a received message, each containing a short AI-suggested reply. Tap to send or tap-hold to edit before sending.
**MCP:** `mcp://chat.newos/suggestions` — `tools/generateReplies`, `tools/sendReply`, `resources/context`

### 27. Video Call Controls
**Look:** Floating bottom bar with mic, camera, screenshare, hand-raise, chat, leave icons. Participant grid above. Self-view in corner pip. Background blur toggle.
**MCP:** `mcp://video.newos/call` — `tools/toggleMic`, `tools/toggleCamera`, `tools/shareScreen`, `tools/endCall`, `resources/participants`

---

## 5 — FINANCE & MONEY

### 28. Expense Logger
**Look:** Large amount input with numpad, category selector (food, transport, etc. as icons), date picker, note field. Recent expenses list below with daily totals.
**MCP:** `mcp://finance.newos/expenses` — `tools/logExpense`, `tools/categorize`, `tools/getExpenses`, `resources/expenses`

### 29. Budget Overview
**Look:** Horizontal stacked bars per category showing spent vs. budget. Overall progress ring at top. Over-budget categories pulse red. Month selector.
**MCP:** `mcp://finance.newos/budget` — `tools/setBudget`, `tools/getBudgetStatus`, `tools/adjustCategory`, `resources/budgets`

### 30. Bill Reminder
**Look:** List of upcoming bills as cards: company logo, amount, due date, auto-pay badge. Overdue items red-bordered. "Mark Paid" button. Monthly total summary header.
**MCP:** `mcp://finance.newos/bills` — `tools/addBill`, `tools/markPaid`, `tools/getBills`, `resources/bills`

### 31. Currency Converter
**Look:** Two large amount fields with currency flag dropdowns. Swap button between them. Live rate display and "last updated" timestamp. Favorite pairs pinned.
**MCP:** `mcp://finance.newos/currency` — `tools/convert`, `tools/getRate`, `tools/getRateHistory`, `resources/rates`

### 32. Subscription Manager
**Look:** Card list of active subscriptions with logos, monthly cost, renewal date. Total monthly/annual spend at top. "Cancel" action. Cost trend mini-chart.
**MCP:** `mcp://finance.newos/subscriptions` — `tools/addSubscription`, `tools/cancelSubscription`, `tools/getTotalSpend`, `resources/subscriptions`

### 33. Tip Calculator
**Look:** Bill amount input, tip percentage slider (10-30%), party size stepper. Outputs: tip amount, total, per-person split. Large readable numbers. Round-up toggle.
**MCP:** `mcp://finance.newos/tip` — `tools/calculateTip`, `tools/splitBill`

### 34. Invoice Generator
**Look:** Professional template with logo upload area, client info, line items table (description, qty, rate, total), subtotal/tax/total section. "Send as PDF" button.
**MCP:** `mcp://finance.newos/invoice` — `tools/createInvoice`, `tools/addLineItem`, `tools/generatePDF`, `resources/invoices`

---

## 6 — HEALTH & WELLNESS

### 35. Water Intake Tracker
**Look:** Large water glass illustration that fills up as you log. Quick-add buttons (250ml, 500ml, custom). Daily goal ring. 7-day history bar chart below.
**MCP:** `mcp://health.newos/water` — `tools/logWater`, `tools/setGoal`, `tools/getHistory`, `resources/waterLog`

### 36. Medication Reminder
**Look:** Time-grouped cards (Morning, Afternoon, Evening) with pill name, dosage, taken/not-taken toggle. Refill countdown. "All taken" confirmation button per group.
**MCP:** `mcp://health.newos/meds` — `tools/addMedication`, `tools/markTaken`, `tools/setReminder`, `resources/medications`

### 37. Mood Logger
**Look:** 5-point emoji scale (😢😐😊😄🤩) with optional note field. Calendar heatmap below showing mood over time. Trends and common note keywords.
**MCP:** `mcp://health.newos/mood` — `tools/logMood`, `tools/getMoodHistory`, `tools/getTrends`, `resources/moodLog`

### 38. Sleep Log
**Look:** Bed/wake time selectors as draggable arcs on a circular 24h clock. Total sleep displayed center. Quality rating (1-5 stars). Weekly sleep chart below.
**MCP:** `mcp://health.newos/sleep` — `tools/logSleep`, `tools/getSleepStats`, `tools/setGoal`, `resources/sleepLog`

### 39. Workout Logger
**Look:** Exercise type selector (icons: run, bike, lift, swim, yoga). Duration/distance/reps inputs contextual to type. Intensity slider. Session summary card after save.
**MCP:** `mcp://health.newos/workout` — `tools/logWorkout`, `tools/getWorkoutHistory`, `tools/getStats`, `resources/workouts`

### 40. Calorie Counter
**Look:** Donut chart showing macros (protein/carbs/fat) with calorie count center. Food search bar to add items. Meal sections (breakfast/lunch/dinner/snack). Daily total vs goal.
**MCP:** `mcp://health.newos/calories` — `tools/logFood`, `tools/searchFood`, `tools/getDailyTotal`, `resources/foodLog`

### 41. Breathing Exercise
**Look:** Expanding/contracting circle animation synced to breath pattern. Pattern selector (4-7-8, box breathing, calm). Session duration. Haptic pulse guidance text.
**MCP:** `mcp://health.newos/breathe` — `tools/startExercise`, `tools/setPattern`, `tools/logSession`, `resources/breathingSessions`

---

## 7 — WEATHER & ENVIRONMENT

### 42. Current Weather Card
**Look:** Location name header, large temperature digit, weather icon (sun/cloud/rain animated), feels-like, humidity, wind. Gradient background matching conditions (blue sky, gray overcast).
**MCP:** `mcp://weather.newos/current` — `tools/getCurrentWeather`, `resources/currentConditions`

### 43. 7-Day Forecast
**Look:** Horizontal scroll of day cards, each with day name, weather icon, high/low temps. Temperature trend line connecting the cards. Precipitation probability bars.
**MCP:** `mcp://weather.newos/forecast` — `tools/getForecast`, `tools/getAlerts`, `resources/forecast`

### 44. Hourly Forecast Timeline
**Look:** Horizontal timeline with hour markers. Temperature curve line chart, rain probability as blue bars below, wind speed as small arrows. Sun/moon rise markers.
**MCP:** `mcp://weather.newos/hourly` — `tools/getHourlyForecast`, `resources/hourlyData`

### 45. Air Quality Index
**Look:** Large AQI number in colored circle (green→red). Pollutant breakdown bars (PM2.5, O3, NO2). Health recommendation text. 24h trend mini-chart.
**MCP:** `mcp://weather.newos/aqi` — `tools/getAQI`, `tools/getAQIForecast`, `resources/airQuality`

---

## 8 — NAVIGATION & LOCATION

### 46. Directions Card
**Look:** Mini-map preview at top with route drawn. Below: step-by-step turn directions with icons. ETA, distance, travel mode tabs (drive/walk/transit/bike).
**MCP:** `mcp://maps.newos/directions` — `tools/getDirections`, `tools/setTravelMode`, `resources/route`

### 47. Nearby Places Finder
**Look:** Map view with category filter chips (food, coffee, gas, pharmacy, ATM). Place pins with rating stars. List view toggle below map with distance and open/closed status.
**MCP:** `mcp://maps.newos/nearby` — `tools/searchNearby`, `tools/getPlaceDetails`, `resources/nearbyPlaces`

### 48. Location Share Card
**Look:** Map pin on a small map with address text. "Share Live Location" toggle with duration selector (15m, 1h, 8h). Copy address button. QR code for address.
**MCP:** `mcp://maps.newos/share` — `tools/shareLocation`, `tools/generateQR`, `tools/stopSharing`, `resources/sharedLocations`

### 49. Commute Status
**Look:** Route summary bar with current conditions (green/yellow/red). Departure time recommendation. Alternative routes comparison. Alerts for delays/incidents.
**MCP:** `mcp://maps.newos/commute` — `tools/getCommuteStatus`, `tools/setHomeWork`, `tools/getAlternatives`, `resources/commuteRoutes`

---

## 9 — FILES & STORAGE

### 50. File Browser
**Look:** Grid/list toggle view. Breadcrumb path bar. Thumbnails for images, icons for file types. Sort by name/date/size. Multi-select with batch actions (move, delete, share).
**MCP:** `mcp://files.newos/browser` — `tools/listDirectory`, `tools/moveFile`, `tools/deleteFile`, `tools/renameFile`, `resources/filesystem`

### 51. File Preview Card
**Look:** Renders inline preview: images shown, PDFs paginated, code syntax-highlighted, audio with waveform player. File metadata strip (size, type, modified date). Share/Edit/Delete actions.
**MCP:** `mcp://files.newos/preview` — `tools/getPreview`, `tools/getMetadata`, `tools/shareFile`, `resources/fileContent`

### 52. Upload Zone
**Look:** Dashed-border drop target with cloud-upload icon. Drag files or click to browse. Upload progress bars per file. Success checkmarks. Destination folder selector.
**MCP:** `mcp://files.newos/upload` — `tools/uploadFile`, `tools/setDestination`, `tools/getUploadStatus`, `resources/uploads`

### 53. Storage Usage Dashboard
**Look:** Donut chart of storage by type (photos, docs, apps, system, other). Total/used/free in header. Largest files list. "Clean up" suggestions with one-tap actions.
**MCP:** `mcp://files.newos/storage` — `tools/getUsage`, `tools/getLargestFiles`, `tools/suggestCleanup`, `resources/storageStats`

### 54. Recent Files List
**Look:** Chronological list of recently opened/modified files. File icon, name, app used, timestamp. Quick-open on tap. Pin frequently used files to top.
**MCP:** `mcp://files.newos/recent` — `tools/getRecentFiles`, `tools/pinFile`, `tools/openFile`, `resources/recentFiles`

---

## 10 — SEARCH & KNOWLEDGE

### 55. Universal Search Bar
**Look:** Centered search input with scope tabs (Files, Web, Contacts, Notes, Commands). Auto-complete dropdown with categorized results. Keyboard shortcut hint (⌘K).
**MCP:** `mcp://search.newos/universal` — `tools/search`, `tools/suggest`, `resources/searchIndex`

### 56. Web Search Results
**Look:** List of result cards: favicon + title + URL + snippet. "AI Summary" card pinned at top with cited answer. Image/video/news tab filters. Safe search indicator.
**MCP:** `mcp://search.newos/web` — `tools/webSearch`, `tools/summarizeResults`, `resources/searchResults`

### 57. Dictionary/Thesaurus Card
**Look:** Word in large type with pronunciation (IPA + speaker icon). Part of speech tabs. Definitions numbered. Synonyms as clickable pills. Example sentences italicized.
**MCP:** `mcp://knowledge.newos/dictionary` — `tools/define`, `tools/getSynonyms`, `tools/pronounce`, `resources/definitions`

### 58. Wikipedia Summary Card
**Look:** Article title, lead image, 2-3 sentence summary, key facts sidebar (born, known for, etc.). "Read more" link. Related topics as tag chips.
**MCP:** `mcp://knowledge.newos/wiki` — `tools/getSummary`, `tools/getInfobox`, `resources/articles`

### 59. Translation Card
**Look:** Two text areas stacked vertically with language selectors and swap button. Auto-detect source language. Alternative translations shown below. Copy and speak buttons.
**MCP:** `mcp://language.newos/translate` — `tools/translate`, `tools/detectLanguage`, `tools/getAlternatives`, `resources/languages`

---

## 11 — MEDIA & ENTERTAINMENT

### 60. Music Player Controls
**Look:** Album art centered, track title and artist below. Progress bar with elapsed/remaining. Play/pause, skip, shuffle, repeat buttons. Volume slider. Queue peek.
**MCP:** `mcp://media.newos/player` — `tools/play`, `tools/pause`, `tools/skip`, `tools/setVolume`, `resources/nowPlaying`

### 61. Podcast Episode Card
**Look:** Show artwork, episode title, duration, publish date. Play button with speed selector (1x, 1.5x, 2x). Progress bar if partially played. Download indicator. Show notes expandable.
**MCP:** `mcp://media.newos/podcast` — `tools/playEpisode`, `tools/setSpeed`, `tools/getShowNotes`, `resources/episodes`

### 62. Photo Gallery Grid
**Look:** Masonry grid of photo thumbnails. Tap to expand with swipe navigation. Multi-select for batch operations. Date-group headers. Search by content/date.
**MCP:** `mcp://media.newos/photos` — `tools/listPhotos`, `tools/getPhoto`, `tools/deletePhoto`, `tools/searchPhotos`, `resources/photoLibrary`

### 63. Screenshot Viewer
**Look:** Latest screenshot displayed large with crop handles. OCR-extracted text shown in sidebar. "Copy text" and "Share" buttons. Previous screenshots as filmstrip below.
**MCP:** `mcp://media.newos/screenshots` — `tools/getLatest`, `tools/extractText`, `tools/cropImage`, `resources/screenshots`

### 64. Video Player Card
**Look:** 16:9 video frame with standard controls (play, seek, volume, fullscreen, speed, subtitles). Chapter markers on timeline. Picture-in-picture button.
**MCP:** `mcp://media.newos/video` — `tools/play`, `tools/seek`, `tools/setSubtitles`, `tools/pip`, `resources/videoLibrary`

### 65. Reading Progress Tracker
**Look:** Book cover thumbnail, title, author. Progress bar with page/percentage. "Currently reading" badge. Reading speed estimate. Notes count. Start/finished dates.
**MCP:** `mcp://media.newos/reading` — `tools/updateProgress`, `tools/addNote`, `tools/markFinished`, `resources/readingList`

---

## 12 — UTILITIES & TOOLS

### 66. Calculator
**Look:** Standard calculator layout with large display. History tape that scrolls up. Scientific mode toggle adds trig/log functions. Expression shown above result.
**MCP:** `mcp://tools.newos/calculator` — `tools/calculate`, `tools/getHistory`, `resources/calcHistory`

### 67. Unit Converter
**Look:** Two input fields with unit dropdowns. Category tabs (length, weight, volume, temperature, data, speed). Swap button. Common conversions pinned as quick cards.
**MCP:** `mcp://tools.newos/converter` — `tools/convert`, `tools/getUnits`, `resources/conversionCategories`

### 68. QR Code Generator
**Look:** Text/URL input field at top. Generated QR code displayed large and centered. Download (PNG/SVG) and share buttons. Color and logo customization options.
**MCP:** `mcp://tools.newos/qr` — `tools/generate`, `tools/customize`, `tools/download`

### 69. QR Code Scanner
**Look:** Camera viewfinder with corner brackets. Scanned content displayed below with action buttons (open URL, copy text, add contact). Scan history list.
**MCP:** `mcp://tools.newos/qr-scan` — `tools/scan`, `tools/parseContent`, `resources/scanHistory`

### 70. Color Picker
**Look:** Color wheel or spectrum with brightness slider. Hex, RGB, HSL value displays. Eyedropper tool. Saved palette swatches. Contrast checker for accessibility.
**MCP:** `mcp://tools.newos/color` — `tools/pickColor`, `tools/convertFormat`, `tools/checkContrast`, `resources/palettes`

### 71. Random Generator
**Look:** Mode selector (number, coin flip, dice, card draw, name picker, UUID). Large animated result display. Range/options configurator. History of results below.
**MCP:** `mcp://tools.newos/random` — `tools/generate`, `tools/setRange`, `tools/rollDice`, `tools/flipCoin`

### 72. Text Diff Viewer
**Look:** Side-by-side panels with red (removed) and green (added) highlighting. Line numbers. Unified/split view toggle. "Accept change" buttons per hunk.
**MCP:** `mcp://tools.newos/diff` — `tools/compare`, `tools/acceptChange`, `tools/rejectChange`, `resources/diffs`

### 73. Clipboard Manager
**Look:** Vertical stack of recent clipboard entries with content preview (text truncated, image thumbnails). Pin, delete, search. One-tap to re-copy. Type badges (text, image, link, code).
**MCP:** `mcp://tools.newos/clipboard` — `tools/getHistory`, `tools/pinItem`, `tools/clearHistory`, `resources/clipboardHistory`

---

## 13 — DEVELOPMENT & CODE

### 74. Code Snippet Card
**Look:** Syntax-highlighted code block with language badge. Copy button, "Run" button for supported languages. Line numbers. File name and path in header.
**MCP:** `mcp://code.newos/snippet` — `tools/runSnippet`, `tools/saveSnippet`, `tools/formatCode`, `resources/snippets`

### 75. Terminal Output Viewer
**Look:** Black background, monospaced green/white text. Scrollable output. Command input at bottom. Status indicators (running, success, error). Clear button.
**MCP:** `mcp://code.newos/terminal` — `tools/execute`, `tools/getOutput`, `tools/kill`, `resources/sessions`

### 76. Git Status Dashboard
**Look:** Repository name header. Changed files list with status icons (M/A/D/U). Staged vs unstaged sections. Branch name with ahead/behind count. Quick commit form.
**MCP:** `mcp://code.newos/git` — `tools/getStatus`, `tools/stageFile`, `tools/commit`, `tools/push`, `resources/repos`

### 77. API Response Viewer
**Look:** Status code badge (color-coded: green 2xx, yellow 3xx, red 4xx/5xx). Headers collapsible section. Body with JSON syntax highlighting and tree view. Response time.
**MCP:** `mcp://code.newos/api` — `tools/makeRequest`, `tools/formatResponse`, `tools/saveToCollection`, `resources/apiCollections`

### 78. JSON/YAML Viewer
**Look:** Collapsible tree view with type-colored values (strings=green, numbers=blue, booleans=orange, null=gray). Path breadcrumb. Search within. Copy path on click.
**MCP:** `mcp://code.newos/data-viewer` — `tools/parse`, `tools/query`, `tools/convert`, `resources/dataFiles`

### 79. Regex Tester
**Look:** Pattern input with flag checkboxes (g, i, m). Test string textarea with highlighted matches. Match groups listed below. Common patterns quick-insert.
**MCP:** `mcp://code.newos/regex` — `tools/test`, `tools/explain`, `tools/getCommonPatterns`, `resources/savedPatterns`

### 80. Dependency Checker
**Look:** Package list with current vs latest version. Red/yellow/green badges for outdated severity. "Update all" and individual update buttons. Changelog preview on hover.
**MCP:** `mcp://code.newos/deps` — `tools/checkOutdated`, `tools/update`, `tools/getChangelog`, `resources/dependencies`

---

## 14 — SOCIAL & SHARING

### 81. Link Share Card
**Look:** Rich preview card: page title, description, OG image, favicon + domain. Share target selector (copy link, message, email, AirDrop). Short URL toggle.
**MCP:** `mcp://share.newos/link` — `tools/generatePreview`, `tools/shortenURL`, `tools/shareTo`, `resources/sharedLinks`

### 82. Poll Creator
**Look:** Question input, option fields (2-6 with add/remove). Settings: anonymous, multiple choice, deadline. Preview of how poll looks. Share button generates link.
**MCP:** `mcp://social.newos/poll` — `tools/createPoll`, `tools/vote`, `tools/getResults`, `resources/polls`

### 83. Event RSVP Card
**Look:** Event banner image, title, date/time, location with map pin. "Going / Maybe / Can't go" buttons. Attendee avatar list. Add to calendar action.
**MCP:** `mcp://social.newos/rsvp` — `tools/respond`, `tools/getEvent`, `tools/addToCalendar`, `resources/events`

### 84. Profile Card
**Look:** Avatar, display name, bio, location. Stats row (posts, followers, following or custom metrics). Action buttons (follow, message, share). Social links as icons.
**MCP:** `mcp://social.newos/profile` — `tools/getProfile`, `tools/updateProfile`, `tools/follow`, `resources/profiles`

---

## 15 — SHOPPING & LISTS

### 85. Grocery List
**Look:** Categorized sections (Produce, Dairy, Meat, Pantry, etc.) with items as checkable rows. Quantity stepper. Voice-add input. Checked items move to bottom grayed.
**MCP:** `mcp://lists.newos/grocery` — `tools/addItem`, `tools/checkItem`, `tools/categorize`, `tools/shareList`, `resources/groceryLists`

### 86. Price Comparison Card
**Look:** Product image with name. Table of stores/sources with prices, ratings, shipping cost/time. Lowest price highlighted green. Price history sparkline chart.
**MCP:** `mcp://shopping.newos/compare` — `tools/searchProduct`, `tools/comparePrice`, `tools/getPriceHistory`, `resources/products`

### 87. Wishlist
**Look:** Grid of product cards with image, name, price, source. Priority stars. "Price drop alert" toggle. Total estimated cost header. Share list button.
**MCP:** `mcp://shopping.newos/wishlist` — `tools/addItem`, `tools/removeItem`, `tools/setPriceAlert`, `resources/wishlists`

### 88. Packing Checklist
**Look:** Categorized sections (Clothes, Toiletries, Electronics, Documents). Pre-filled templates by trip type (business, beach, camping). Check-off items. Weather-based suggestions.
**MCP:** `mcp://lists.newos/packing` — `tools/createFromTemplate`, `tools/addItem`, `tools/togglePacked`, `tools/getWeatherSuggestions`, `resources/packingLists`

---

## 16 — LEARNING & REFERENCE

### 89. Flashcard Deck
**Look:** Card showing question face, tap/swipe to reveal answer. Confidence buttons (Again, Hard, Good, Easy) for spaced repetition. Progress bar. Deck selector.
**MCP:** `mcp://learn.newos/flashcards` — `tools/getNextCard`, `tools/rateCard`, `tools/addCard`, `tools/getDeckStats`, `resources/decks`

### 90. Formula Reference Card
**Look:** Beautifully rendered LaTeX formula with labeled variables. Category tabs (physics, math, finance, statistics). Variable solver: input knowns, solve for unknown.
**MCP:** `mcp://learn.newos/formulas` — `tools/renderFormula`, `tools/solve`, `tools/searchFormulas`, `resources/formulaLibrary`

### 91. Language Practice Card
**Look:** Word/phrase in target language (large), translation below (hidden until tap). Audio pronunciation button. Example sentence. "Know it" / "Still learning" buttons.
**MCP:** `mcp://learn.newos/language` — `tools/getWord`, `tools/pronounce`, `tools/markKnown`, `tools/getExamples`, `resources/vocabulary`

### 92. Quick Reference Cheatsheet
**Look:** Dense two-column layout of keyboard shortcuts, commands, or syntax. Category headers. Search filter. Print-friendly. Pinnable favorites. Context: current active app.
**MCP:** `mcp://learn.newos/cheatsheet` — `tools/getCheatsheet`, `tools/searchCommand`, `tools/addCustom`, `resources/cheatsheets`

---

## 17 — HOME & PERSONAL

### 93. Home Dashboard
**Look:** Widget grid with weather, calendar, tasks, and news cards. Greeting with time-of-day awareness. Customizable layout with drag-to-arrange. Quick actions row.
**MCP:** `mcp://home.newos/dashboard` — `tools/getWidgets`, `tools/rearrangeLayout`, `tools/setGreeting`, `resources/dashboardConfig`

### 94. Recipe Card
**Look:** Food photo hero image. Ingredients list with serving-size scaler. Step-by-step instructions with timer buttons. Nutrition info collapsible. "Add ingredients to grocery list" button.
**MCP:** `mcp://home.newos/recipes` — `tools/getRecipe`, `tools/scaleServings`, `tools/addToGroceryList`, `tools/saveRecipe`, `resources/recipes`

### 95. Plant Care Tracker
**Look:** Plant photo, name, species. Care schedule icons (water droplet, sun, fertilizer) with next-due dates. Health log entries. Watering streaks. Seasonal care tips.
**MCP:** `mcp://home.newos/plants` — `tools/logCare`, `tools/setSchedule`, `tools/getCareTips`, `resources/plants`

### 96. Pet Care Tracker
**Look:** Pet photo and name. Tabs: feeding schedule, medication, vet visits, activity. Weight chart over time. Next vet appointment card. Emergency vet contact.
**MCP:** `mcp://home.newos/pets` — `tools/logFeeding`, `tools/addVetVisit`, `tools/logWeight`, `tools/setReminder`, `resources/pets`

---

## 18 — SYSTEM & SETTINGS

### 97. System Status Panel
**Look:** CPU/RAM/disk/network gauges as semicircular meters. Active processes list with kill buttons. Uptime counter. Temperature readings. Battery with time remaining.
**MCP:** `mcp://system.newos/status` — `tools/getSystemInfo`, `tools/killProcess`, `tools/getProcessList`, `resources/systemMetrics`

### 98. Notification Center
**Look:** Chronological card stack grouped by app. Each card: app icon, title, message preview, timestamp. Swipe to dismiss, tap to open. "Clear all" and "Do Not Disturb" toggle.
**MCP:** `mcp://system.newos/notifications` — `tools/getNotifications`, `tools/dismiss`, `tools/setDND`, `tools/configureApp`, `resources/notifications`

### 99. Settings Toggle Grid
**Look:** Grid of icon+label tiles with toggle switches: WiFi, Bluetooth, Dark Mode, Do Not Disturb, Location, Airplane, Hotspot, VPN. Long-press opens detailed settings.
**MCP:** `mcp://system.newos/settings` — `tools/toggleSetting`, `tools/getSetting`, `tools/getAll`, `resources/settings`

### 100. Keyboard Shortcut Palette
**Look:** Command palette (⌘K style) with fuzzy search input. Results as rows: action name, keyboard shortcut badge, category tag. Recent commands pinned. Navigable with arrow keys.
**MCP:** `mcp://system.newos/commands` — `tools/search`, `tools/execute`, `tools/getRecent`, `tools/registerShortcut`, `resources/commands`

---

## Design Principles Applied

| Principle | Implementation |
|---|---|
| **Voice-first** | Every component is invocable by name ("show me my budget", "start a pomodoro") |
| **Filesystem-canonical** | State persists as files in `~/.newos/{component}/` — calendar events are `.ics`, notes are `.md`, configs are `.toml` |
| **JSON Patch over SSE** | UI updates are diffs, not full re-renders — a timer tick patches only the seconds digit |
| **MCP-native** | Every component exposes `tools/` (actions), `resources/` (read state), and `prompts/` (AI templates) |
| **Composable** | Components can embed each other — the Daily Agenda (#4) can inline a Weather Card (#42) and Commute Status (#49) |
| **Progressive disclosure** | Default view is minimal; details expand on interaction or voice request |

## MCP URL Convention

```
mcp://{domain}.newos/{resource-path}
  │       │              │
  │       │              └─ Specific resource namespace
  │       └─ Service domain (maps to a local MCP server)
  └─ Protocol identifier
```

Each MCP server runs as a local process managed by the Cognitive Control Plane, exposing stdio or SSE transport. The Gateway routes voice/text intents to the correct `tools/` endpoint, and the A2UI Renderer subscribes to `resources/` for live state updates.
