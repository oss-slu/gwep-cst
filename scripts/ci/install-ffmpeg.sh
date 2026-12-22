#!/usr/bin/env bash
# Installs Ubuntu's FFmpeg package on a CI runner (#71).
#
# A slow Ubuntu mirror once made this take 15 to 18 minutes instead of under
# one. The network part (package lists and download) gets a time limit and is
# tried again; the install itself runs only from the downloaded files, so it
# is never stopped halfway through. The versions used are logged at the end.
set -euo pipefail

readonly ATTEMPTS=3
readonly SECONDS_PER_ATTEMPT=180
readonly APT_OPTIONS=(-o Acquire::Retries=3 -o Acquire::http::Timeout=30)

download() {
  sudo timeout --kill-after=10 "$SECONDS_PER_ATTEMPT" \
    apt-get "${APT_OPTIONS[@]}" update &&
    sudo timeout --kill-after=10 "$SECONDS_PER_ATTEMPT" \
      apt-get "${APT_OPTIONS[@]}" install --yes --no-install-recommends \
      --download-only ffmpeg
}

for attempt in $(seq 1 "$ATTEMPTS"); do
  if download; then
    break
  fi
  if [ "$attempt" -eq "$ATTEMPTS" ]; then
    echo "FFmpeg download failed after $ATTEMPTS attempts. Rerun the job." >&2
    exit 1
  fi
  echo "FFmpeg download attempt $attempt of $ATTEMPTS failed or timed out; trying again." >&2
done

sudo apt-get install --yes --no-install-recommends --no-download ffmpeg
ffmpeg -hide_banner -version | head -n 1
ffprobe -hide_banner -version | head -n 1
