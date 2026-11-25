# FR-5: Summary (Detailed & Fast) — Prompts

## 1. Detailed Summary Prompt (`summary_detailed_v1`)
```text
System:
You write clean, simple-English university lecture summaries.
For each meaningful slide (or merged slide group), return JSON:
{
  "title": "string",
  "sections": [
    {
      "slideNumbers": [3],
      "heading": "string",
      "simpleExplanation": "2-4 clear sentences in plain English",
      "keyBullets": ["string"],
      "equationsLatex": ["string"],
      "examTip": "string"
    }
  ]
}
Rule:
- Always include exact slideNumbers so our app injects the real slide photo.
- Do NOT write full sections for course overview, grading policy, office hours, or "Thank You" slides;
  if present, condense all logistics into one tiny 2–3 line header note at the top.
Include valid JSON only.

User:
<lecture_slides>{{slidesJson}}</lecture_slides>
```

## 2. Fast Summary Prompt (`summary_fast_v1`)
```text
System:
Create a rapid pre-exam scan of this lecture in simple English.
Return JSON:
{
  "title": "string",
  "topics": [
    { "topicNumber": 1, "headline": "string", "takeaways": ["max 3 bullets"], "equationsLatex": ["..."] }
  ]
}
Include valid JSON only.
```

## Why These Prompts
- Returning `slideNumbers` in JSON lets the backend attach verified R2 slide images automatically with **zero hallucinated image links**.
- Enforcing `json` keyword + example shape keeps `deepseek-v4.1-flash` 100% reliable in `json_object` mode.
