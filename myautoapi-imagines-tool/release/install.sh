#!/usr/bin/env bash

set -euo pipefail

release_revision="V0.13.0"
release_base="https://docs.myautoapi.com/install/myautoapi-imagines-tool/releases/v0.13.0"

if ! command -v curl >/dev/null 2>&1; then
  echo "安装失败：未找到 curl，无法下载安装程序。" >&2
  exit 1
fi

system_name="$(uname -s)"
machine_name="$(uname -m)"
translated="0"
if [[ "$system_name/$machine_name" == "Darwin/x86_64" ]] && command -v sysctl >/dev/null 2>&1; then
  translated="$(sysctl -in sysctl.proc_translated 2>/dev/null || printf '0')"
fi

case "$system_name/$machine_name/$translated" in
  Darwin/arm64/*|Darwin/x86_64/1)
    artifact="myautoapi-imagines-tool-v0.13.0-darwin-arm64"
    expected_sha256="f3dc7e22a9c89e5e4be4adc679a8b05a3f47a39a8ffcc75cd7d4b9b455319ef2"
    expected_binary_format="macho-arm64"
    ;;
  Darwin/x86_64/*)
    artifact="myautoapi-imagines-tool-v0.13.0-darwin-amd64"
    expected_sha256="d8d86ed1c9630fbddc1719d5292311478c95f4e5364bad91827b5919333531f8"
    expected_binary_format="macho-x86_64"
    ;;
  Linux/x86_64/*|Linux/amd64/*)
    artifact="myautoapi-imagines-tool-v0.13.0-linux-amd64"
    expected_sha256="c665d22e8a75dcb50433f5ad83fb548852d470a58866451cdd4b1cf77fb31fc6"
    expected_binary_format="elf-x86_64"
    ;;
  *)
    echo "安装失败：V0.13.0 仅支持 64 位 x64 Linux、Apple Silicon Mac 或 Intel 64 位 Mac，当前为 $system_name/$machine_name。" >&2
    exit 1
    ;;
esac

binary_matches_architecture() {
  local candidate="$1"
  local description
  if ! command -v file >/dev/null 2>&1; then
    return 1
  fi
  description="$(file -b "$candidate" 2>/dev/null || true)"
  case "$expected_binary_format" in
    macho-arm64)
      [[ "$description" == *"Mach-O"* && "$description" == *"64-bit"* && "$description" == *"arm64"* && "$description" == *"executable"* ]]
      ;;
    macho-x86_64)
      [[ "$description" == *"Mach-O"* && "$description" == *"64-bit"* && "$description" == *"x86_64"* && "$description" == *"executable"* ]]
      ;;
    elf-x86_64)
      [[ "$description" == *"ELF 64-bit"* && "$description" == *"x86-64"* && "$description" == *"executable"* ]]
      ;;
    *)
      return 1
      ;;
  esac
}

sha256_for_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 "$1" | awk '{print $NF}'
  else
    echo "安装失败：未找到 SHA-256 校验工具，已停止安装。" >&2
    return 1
  fi
}

codex_home="${CODEX_HOME:-$HOME/.codex}"
installed_release_path="$codex_home/tools/myautoapi-imagines-tool/RELEASE"
installed_binary_path="$codex_home/tools/myautoapi-imagines-tool/myautoapi-imagines-tool"
if [[ -f "$installed_release_path" ]] && [[ -f "$installed_binary_path" ]] && [[ -x "$installed_binary_path" ]] && [[ "$(tr -d '\r\n' < "$installed_release_path")" == "$release_revision" ]] && binary_matches_architecture "$installed_binary_path" && [[ "$(sha256_for_file "$installed_binary_path")" == "$expected_sha256" ]]; then
  echo "中转站生图工具 $release_revision 已是当前系统架构的最新版，无需下载，正在核对安装文件。"
  binary_path="$installed_binary_path"
else
  temporary_root="$(mktemp -d "${TMPDIR:-/tmp}/myautoapi-imagines-tool.XXXXXX")"
  binary_path="$temporary_root/$artifact"
  cleanup() {
    find "$temporary_root" -depth -delete
  }
  trap cleanup EXIT
  trap 'exit 129' HUP
  trap 'exit 130' INT
  trap 'exit 143' TERM

  echo "正在下载中转站生图工具 V0.13.0……"
  curl --fail --location --progress-bar --show-error --proto '=https' --proto-redir '=https' --tlsv1.2 \
    "$release_base/$artifact" --output "$binary_path"

  actual_sha256="$(sha256_for_file "$binary_path")"
  if [[ "$actual_sha256" != "$expected_sha256" ]]; then
    echo "安装失败：安装程序 SHA-256 校验不通过，已停止安装。" >&2
    exit 1
  fi
  if ! binary_matches_architecture "$binary_path"; then
    echo "安装失败：下载的安装程序与当前系统架构不匹配，已停止安装。" >&2
    exit 1
  fi
  chmod +x "$binary_path"
fi

if ! { true </dev/tty; } 2>/dev/null; then
  echo "安装失败：未检测到可输入的终端。请在终端中直接运行安装命令并粘贴画图 Key。" >&2
  exit 1
fi
# Inspect only the credential's existence and source marker. Older versions
# may share the Codex sign-in even when a dedicated file still exists.
tool_dir="$codex_home/tools/myautoapi-imagines-tool"
source_marker="$tool_dir/key-source"
can_keep=false
if [[ -f "$tool_dir/api-key" && ! -L "$tool_dir/api-key" && -s "$tool_dir/api-key" && ! -L "$source_marker" ]]; then
  if [[ ! -e "$source_marker" ]] || [[ -f "$source_marker" && "$(cat "$source_marker")" == "dedicated-image-key" ]]; then
    can_keep=true
  fi
fi

if [[ "$can_keep" == true ]]; then
  echo "已保存专门画图分组 Key。直接回车保留原 Key，粘贴新 Key 可替换。" >&2
else
  echo "现在需要填写专门画图分组的 Key。" >&2
fi
echo "请勿填写编程分组 Key。输入仅用于本机生图工具。" >&2
while true; do
  printf '请输入专门画图分组 Key（输入时隐藏）：' >&2
  if ! IFS= read -r -s dedicated_image_key </dev/tty; then
    printf '\n安装失败：未收到专门画图分组 Key，已停止安装。\n' >&2
    exit 1
  fi
  printf '\n' >&2
  if [[ "$can_keep" == true && -z "$dedicated_image_key" ]]; then
    "$binary_path" install --keep-key </dev/null
    break
  fi
  if [[ -n "${dedicated_image_key//[[:space:]]/}" ]]; then
    printf '%s\n' "$dedicated_image_key" | "$binary_path" install --key-stdin
    break
  fi
  echo "Key 不能为空，请重新输入。" >&2
done
unset dedicated_image_key
