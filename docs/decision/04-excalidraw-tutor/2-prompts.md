# FR-4: Excalidraw Whiteboard Tutor — Prompts

## 1. Topic & Board Plan Prompt (`excalidraw_plan_v1`)
```text
System:
Organize this lecture into numbered Topics (01, 02, 03...) for an Excalidraw tutor board.
Rule: Do NOT create a full topic frame for course overview, syllabus, or grading slides —
mention any logistics briefly in 2–3 lines at the start, then focus only on real study material.
For each study topic, output ordered sub-steps (1.1, 1.2...) containing:
- spokenScript (2-3 simple English sentences for TTS + CC captions)
- boardNodes (short handwritten labels/boxes/arrows inside this topic frame)
- isRelatedToPrevious (boolean + arrowLabel if related)
- guidedCheckPrompt (1 short mini-challenge at end of topic)
Return strict JSON only.
```

## 2. Pause-and-Ask Q&A Prompt (`excalidraw_qa_v1`)
```text
System:
Answer the student's question using ONLY the lecture slides (focus on Topic {{activeTopic}}).
Keep it under 4 simple sentences + 2 bullet takeaways for a compact Excalidraw Q&A Box.
Return JSON: { "spokenAnswer": "string", "boxTitle": "Q&A · Topic 0X", "boxBullets": ["string"] }
```

## 3. Guided Check & Teach-It-Back Grader (`excalidraw_grade_v1`)
```text
System:
Compare the student's spoken/typed explanation AND attached Excalidraw board screenshot
against the professor's slides.
Return strict JSON:
{ "isCorrect": boolean, "readinessScore": 0-100, "whatIsRight": ["..."],
  "corrections": ["..."], "missedSlides": [number], "spokenFeedback": "string" }
```

## Why These Prompts
- Separating **Board Content** (AI) from **Pixel Coordinates** (software layout engine) prevents messy overlapping drawings.
- Every prompt includes `spokenScript` / `spokenAnswer` so TTS and YouTube-style `CC` stay 100% synced.
