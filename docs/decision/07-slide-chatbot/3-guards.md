# FR-7: Slide Chatbot — Guards & Edge Cases

## 1. Input & Context Hygiene Guards
- **Valid `activeSlide` Clamp:** Backend clamps `activeSlide` to `1..totalSlides` (handles Slide 1 having no `N-1` and last slide having no `N+1`).
- **XML Injection Sandbox:** Wraps slide text, highlighted quotes, and user questions in XML data tags.
- **History Window Guard:** Sends only the last **6 turns** (with `slideNumber` tags) so 50-message study sessions stay fast and clean.
- **Length & Rate Limit Guard:** Caps single student message at `1,500 chars` and max `20 messages/minute` per user.

## 2. Output & Rendering Guards
- **XSS & KaTeX Sanitizer:** Markdown rendered with safe sanitization (no raw HTML/script execution) + KaTeX `try/catch` fallback.
- **Citation Clamp:** Clickable `"Slide X"` citation pills are only turned into jump-links if `1 <= X <= totalSlides`.

## 3. Real-World Edge Cases Handled
| Edge Case | Guard Behavior |
| :--- | :--- |
| **Student scrolls fast while AI is still streaming** | Lock `activeSlide` at the moment the message was sent (displayed on the message badge, e.g. `Asked on Slide 14`) so scrolling mid-stream never confuses context. |
| **Student highlights a messy broken equation or 1,000-word block** | Trim `highlightedText` to `500 chars` cleanly and still attach `slide_{{activeSlide}}.png` so the AI reads the crisp visual formula directly. |
| **Student asks "Explain this" with no other words** | Prompt automatically uses `activeSlide` + `highlightedText` so short lazy queries (*"explain this"*, *"why?"*) work effortlessly! |
| **Student asks about a different slide while standing on Slide 14** | Backend detects explicit `"slide 5"` reference in the student message and dynamically attaches Slide 5's text alongside Slide 14! |
| **Stream disconnects mid-reply or hits 429** | Harness catches stream failure, switches seamlessly to `gemini-3.5-flash-lite` (Gemini Free), and never leaves a half-broken message saved in DB. |
| **Empty / whitespace message** | Blocked on frontend & backend before touching any AI route. |
