# FR-7: Slide Chatbot (Split-Screen) — How It Works

## Flow Diagram

```mermaid
flowchart LR
    subgraph SplitScreen["Split-Screen Study Window"]
        L["Left: Original PDF Viewer (pdf.js)\nIntersectionObserver tracks active slideNumber"]
        R["Right: Slide Chatbot\nShows badge: 'Focused on Slide 14'"]
    end
    L -->|Auto-tracks activeSlide + highlightedText| API["/api/chat/[pdfId]"]
    R -->|Student Question| API
    API --> CTX["Context Builder:\nActive Slide PNG + Text\n+ Neighbor Slides (N-1, N+1)\n+ Lecture Outline + Last 6 Messages"]
    CTX --> AI["Streaming AI Reply\n(Simple English + Exact Slide Citations)"]
    AI --> R
    AI --> DB["Save Chat History per pdfId"]
```

## Why It Works Like This
- **Zero manual copy-pasting:** `IntersectionObserver` inside the PDF viewer watches which page is currently on screen and updates `activeSlide` automatically.
- **Smart context window (Active + Neighbor Slides + Outline):** Sending the current slide's **image + text**, the slides right before/after (`N-1`, `N+1`), and a tiny outline of the whole lecture keeps answers fast, cheap, and accurate—even when a slide has a confusing diagram!
- **Highlight-to-Ask:** Selecting any confusing sentence on the PDF pops up a tiny **"Ask 3almy"** pill that pre-fills the chatbot with that exact quote + slide number.
- **Saved per PDF:** Every PDF keeps its own chat thread in PostgreSQL so students can come back days later.
