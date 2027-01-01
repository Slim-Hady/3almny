#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env"
provider=""
gemini_model=""

usage() {
  cat <<'EOF'
Usage:
  scripts/switch-ai-provider.sh --provider gemini [--gemini-model MODEL]
  scripts/switch-ai-provider.sh --provider opencode
  scripts/switch-ai-provider.sh

Options:
  --provider gemini|opencode
  --gemini-model MODEL          Default: gemini-3.5-flash
  -h, --help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --provider)
      provider="${2:-}"
      shift 2
      ;;
    --gemini-model)
      gemini_model="${2:-}"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi

if [[ -z "$provider" ]]; then
  echo "Choose an AI provider:"
  echo "  1) Gemini"
  echo "  2) OpenCode"
  read -r -p "Selection [1-2]: " selection
  case "$selection" in
    1) provider="gemini" ;;
    2) provider="opencode" ;;
    *) echo "Invalid selection." >&2; exit 2 ;;
  esac
fi

case "$provider" in
  gemini)
    provider="gemini"
    gemini_model="${gemini_model:-gemini-3.5-flash}"
    ;;
  opencode)
    provider="opencode"
    gemini_model="${gemini_model:-gemini-3.5-flash}"
    ;;
  *)
    echo "Provider must be either gemini or opencode." >&2
    exit 2
    ;;
esac

env_value() {
  local key="$1"
  local line
  line="$(grep -m1 "^${key}=" "$ENV_FILE" 2>/dev/null || true)"
  line="${line#*=}"
  line="${line%\"}"
  line="${line#\"}"
  printf '%s' "$line"
}

if [[ "$provider" == "gemini" ]]; then
  if [[ -z "$(env_value GEMINI_API_KEY)" ]]; then
    echo "GEMINI_API_KEY is missing or empty in $ENV_FILE." >&2
    exit 1
  fi
else
  if [[ -z "$(env_value OPENCODE_API_KEY)" ]]; then
    echo "OPENCODE_API_KEY is missing or empty in $ENV_FILE." >&2
    exit 1
  fi
fi

upsert_env() {
  local key="$1"
  local value="$2"
  local tmp_file="${ENV_FILE}.tmp.$$"

  awk -v key="$key" -v value="$value" '
    BEGIN { found = 0 }
    index($0, key "=") == 1 {
      print key "=" "\"" value "\""
      found = 1
      next
    }
    { print }
    END {
      if (!found) print key "=" "\"" value "\""
    }
  ' "$ENV_FILE" > "$tmp_file"

  mv "$tmp_file" "$ENV_FILE"
}

upsert_env "AI_PROVIDER" "$provider"
upsert_env "GEMINI_MODEL" "$gemini_model"

echo "Updated $ENV_FILE:"
echo "  AI_PROVIDER=$provider"
if [[ "$provider" == "gemini" ]]; then
  echo "  GEMINI_MODEL=$gemini_model"
fi
echo
echo "Restart 3almny so it reloads the environment."
