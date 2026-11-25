# FR-5: Summary (Detailed & Fast) — How It Works

## Flow Diagram

```mermaid
flowchart LR
    S["Parsed Slides<br/>(Text + R2 Slide PNG URLs)"] --> M{"User Picks Mode"}
    M -->|"Detailed"| D["AI Generates Slide-by-Slide<br/>Simple-English JSON"]
    M -->|"Fast"| F["AI Generates Headlines,<br/>Takeaways and Equations JSON"]
    D --> I["Software Injects Real R2 Slide PNGs<br/>Inline Next to Each Slide Section"]
    I --> V["On-Screen Reader + Print HTML Template"]
    F --> V
    V --> PDF["Download Clean PDF<br/>(PDF Export Only)"]
```

## Why It Works Like This
- **Software injects real slide images (AI only outputs `slideNumber`):** Because AI never invents image URLs, every slide photo in **Detailed Mode** is guaranteed to be the professor's **exact real slide PNG** from Cloudflare R2!
- **Two clear study speeds:** *Detailed Mode* for deep understanding with original slides right beside the explanation; *Fast Mode* for 5-minute pre-exam review.
- **Per-PDF isolation:** Selecting PDFs `1, 2, 3` generates 3 separate cached summaries in order (`1 → 2 → 3`), never mixed together.
- **PDF-only export:** Matches students' real print/tablet revision workflow without cluttering MVP with extra export formats.
