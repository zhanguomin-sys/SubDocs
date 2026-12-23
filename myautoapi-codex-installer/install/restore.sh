#!/usr/bin/env bash
set -euo pipefail

CODEX_HOME="$HOME/.codex"
CONFIG_FILE="$CODEX_HOME/config.toml"
AUTH_FILE="$CODEX_HOME/auth.json"

say() {
  printf '%s\n' "$*"
}

backup_if_exists() {
  local path="$1"
  local private_backup="${2:-false}"
  if [ ! -f "$path" ]; then
    return
  fi

  local stamp backup suffix
  stamp="$(date +%Y%m%d%H%M%S)"
  backup="$path.bak.$stamp"
  suffix=1
  while [ -e "$backup" ]; do
    backup="$path.bak.$stamp.$suffix"
    suffix=$((suffix + 1))
  done

  cp "$path" "$backup"
  if [ "$private_backup" = "true" ]; then
    chmod 600 "$backup" 2>/dev/null || true
  fi
}

clean_config() {
  if [ ! -f "$CONFIG_FILE" ]; then
    return
  fi

  local config_temp=""
  backup_if_exists "$CONFIG_FILE"
  config_temp="$(mktemp "$CODEX_HOME/.config.toml.restore.XXXXXX")"
  trap 'rm -f "${config_temp:-}"' RETURN

  awk '
    # Track TOML multi-line strings so their contents are never read as tables or keys.
    function update_multiline(line,    rest, double_at, single_at, at) {
      rest = line
      while (1) {
        if (multiline == "") {
          double_at = index(rest, "\"\"\"")
          single_at = index(rest, "\047\047\047")
          if (double_at == 0 && single_at == 0) {
            return
          }
          if (double_at != 0 && (single_at == 0 || double_at < single_at)) {
            multiline = "\"\"\""
            at = double_at
          } else {
            multiline = "\047\047\047"
            at = single_at
          }
        } else {
          at = index(rest, multiline)
          if (at == 0) {
            return
          }
          multiline = ""
        }
        rest = substr(rest, at + 3)
      }
    }

    function managed_catalog(line) {
      if (!sub(/^[[:space:]]*model_catalog_json[[:space:]]*=[[:space:]]*/, "", line)) return 0
      if (!match(line, /^("([^"\\]|\\.)*"|\047[^\047]*\047)/)) return 0
      if (substr(line, RLENGTH+1) !~ /^[[:space:]]*(#.*)?$/) return 0
      return substr(line, 2, RLENGTH-2) ~ /^((.*\/)?\.codex\/)?myautoapi-(five|native)-models\.json$/
    }

    function emit(line) {
      if (removed_root && !emitted && line ~ /^[[:space:]]*$/) {
        return
      }
      print line
      emitted = 1
    }

    BEGIN {
      in_root = 1
      skip_provider = 0
      removed_root = 0
      emitted = 0
      multiline = ""
      skip_value = 0
    }

    {
      match_line = $0
      sub(/\r$/, "", match_line)

      in_string = multiline != ""
      update_multiline(match_line)
      if (in_string) {
        if (skip_provider || skip_value) {
          if (multiline == "") {
            skip_value = 0
          }
          next
        }
        emit($0)
        next
      }

      is_table = match_line ~ /^[[:space:]]*\[\[?[^]]+\]\]?[[:space:]]*(#.*)?$/
      is_provider = match_line ~ /^[[:space:]]*\[model_providers\.[^]]+\][[:space:]]*(#.*)?$/

      if (is_table) {
        in_root = 0
        if (is_provider) {
          skip_provider = 1
          next
        }
        skip_provider = 0
      }

      if (skip_provider) {
        next
      }

      if (in_root && (match_line ~ /^[[:space:]]*(model_provider|model|review_model)[[:space:]]*=/ || managed_catalog(match_line))) {
        removed_root = 1
        skip_value = multiline != ""
        next
      }

      emit($0)
    }
  ' "$CONFIG_FILE" > "$config_temp"

  mv -f "$config_temp" "$CONFIG_FILE"
  trap - RETURN
}

clear_auth() {
  if [ ! -f "$AUTH_FILE" ]; then
    return
  fi

  backup_if_exists "$AUTH_FILE" true
  : > "$AUTH_FILE"
  chmod 600 "$AUTH_FILE" 2>/dev/null || true
}

remove_model_check() {
  local dir="$CODEX_HOME/myautoapi-model-refresh" digest
  [ "$(uname -s)" = Darwin ] && [ -f "$dir/catalog-v2" ] && [ ! -L "$dir" ] || return 0
  digest="$(/usr/bin/shasum -a 256 < "$dir/catalog-v2")" || return 1
  case "$digest" in
    8faeb59d55e349a88b2a3bee13ecfe40d195eb3658e953347608562c70b4b09b\ *|67ef635f55523e6f25c62c50e9d0b30df48a9b2d59247f01de7274001ee1c529\ *)
      /usr/bin/env -i HOME="$HOME" PATH="/usr/bin:/bin" "$dir/catalog-v2" --home "$CODEX_HOME" --action disable </dev/null >/dev/null ;;
    *) return 1 ;;
  esac
}

main() {
  if [ ! -d "$CODEX_HOME" ]; then
    say "未找到 Codex 配置，无需还原。"
    return
  fi

  umask 077
  clean_config
  clear_auth
  remove_model_check || say "未能移除定时模型检查，请使用新版助手恢复官方登录。"

  say "Codex 自定义模型配置和登录凭据已清除。"
  say "请彻底退出 Codex，重新打开后使用官方账号登录。"
}

main "$@"
