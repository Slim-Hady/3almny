# FR-4: Excalidraw Whiteboard Tutor — Model

| Sub-Task | Primary Model | Fallback Model | Why |
| :--- | :--- | :--- | :--- |
| **Topic Planner (`01, 02, 03`)** | **`gemini-4-argon`** (OpenCode Go) | `deepseek-v4.1-flash` (OpenCode Go) | Strong structured planning over full 30–80 slide lectures (cached once per PDF). |
| **Live Pause & Ask Q&A** | **`deepseek-v4.1-flash`** (OpenCode Go) | `gemini-3.5-flash-lite` (Gemini Free) | Ultra-fast responses (<1.5s) + massive `$100/mo` Go quota for frequent student questions. |
| **Guided Check & Teach-It-Back Grading (Vision)** | **`gemini-4-argon`** (OpenCode Go) | `gemini-4-hydrogen` (Gemini Free) | Best multimodal accuracy for inspecting handwritten Excalidraw sketches + arrows! |
| **TTS & STT Voice** | **Browser Web Speech API** | Silent `CC` + Type Fallback | `$0` cost, zero latency, unlimited voice playback & mic dictation. |
