## Generating PDFs

The examples folder contains a CV and a quotation: 
- Execute python md2pdf.py convert examples/cv.md examples/cv.css to generate a PDF version of the CV.
- Execute python md2pdf.py convert examples/quotation.md examples/quotation.css to generate a PDF version of the quotation.

## Switching AI providers

Configure the API key in `.env`, then run:

```bash
./scripts/switch-ai-provider.sh
```

Non-interactive alternatives:

```bash
./scripts/switch-ai-provider.sh --provider gemini --gemini-model gemini-3.5-flash
./scripts/switch-ai-provider.sh --provider opencode
```

The Gemini default is `gemini-3.5-flash`. The script updates `AI_PROVIDER` and `GEMINI_MODEL`; the selected provider key must already be present in `.env`. Restart the running 3almny process after switching.
