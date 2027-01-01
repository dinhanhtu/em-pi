#!/bin/sh
# Builds tinyasr-cli and fetches the English and Vietnamese models, so the message box's mic can use tinyasr.
# Safe to re-run: what is already there is kept. Needs git, curl, gzip, cargo and a C compiler.
#   EM_PI_TINYASR_DIR  models and source checkout (default ~/.cache/tinyasr)
#   EM_PI_TINYASR      where the binary goes (default ~/.local/bin/tinyasr-cli)
set -eu

here=$(cd "$(dirname "$0")" && pwd)
dir=${EM_PI_TINYASR_DIR:-$HOME/.cache/tinyasr}
bin=${EM_PI_TINYASR:-$HOME/.local/bin/tinyasr-cli}
src=$dir/src
hf=https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models

mkdir -p "$dir" "$(dirname "$bin")"

# The repo holds every model (over 3 GB), so only the library sources are checked out; models come from HuggingFace below.
if [ ! -d "$src/.git" ]; then
  git clone --depth 1 --filter=blob:none --sparse https://github.com/dinhanhtu/tinyasr "$src"
  git -C "$src" sparse-checkout set src include
fi
(cd "$src" && nice cargo build --release --features c-api)

# en-ru-uk is the English model (it also knows Russian and Ukrainian, which are never asked for).
for f in en-ru-uk.tzf vi.tzf tinylid.bin silero_vad.onnx; do
  [ -s "$dir/$f" ] && continue
  case "$f" in *.tzf) name=${f%.tzf}.tzf.gz ;; *) name=$f.gz ;; esac
  curl -fsSL --retry 3 -o "$dir/$f.gz.part" "$hf/$name"
  gzip -dc "$dir/$f.gz.part" > "$dir/$f.part"
  rm -f "$dir/$f.gz.part"
  mv "$dir/$f.part" "$dir/$f"
done

# Compile beside the target, then rename: a running em-pi would otherwise hit "text file busy".
cc -O2 -o "$bin.new" "$here/tinyasr-cli.c" -I"$src/include" "$src/target/release/libtinyasr.a" -lm -lpthread -ldl
mv -f "$bin.new" "$bin"
echo "installed $bin; models in $dir"
