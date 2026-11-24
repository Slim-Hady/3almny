# FR-7: Slide Chatbot — Guards

## Input Guards
- **Valid `activeSlide` Guard:** Clamps `activeSlide` to `1..totalSlides` on the backend.
- **Anti-Injection:** Both slide text and user messages are strictly wrapped in XML data tags.
- **History Window Guard:** Passes only the last **6 turns** of chat history so long study sessions never blow up tokens or latency.
- **Rate Limit Guard:** Max 20 messages/minute per user to prevent spam or accidental double-sends.

## Output Guards
- **Streaming + Safe Rendering:** Markdown and KaTeX are sanitized (`rehype-sanitize` / no raw HTML execution) to prevent XSS.
- **No-Hallucination Citation Rule:** Prompt enforces referencing real slide numbers from the current PDF only.
- **Graceful Stream Fallback:** If primary streaming drops mid-reply, harness retries cleanly with Gemini Free and notifies the user softly instead of hanging.
