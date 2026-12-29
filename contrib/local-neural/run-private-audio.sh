#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
if [[ ${FOLIATE_PRIVATE_AUDIO:-} != 1 ]]; then
 r=$(mktemp -d /tmp/foliate-neural-audio.XXXXXX); chmod 700 "$r"; mkdir -m700 "$r/pulse" "$r/config" "$r/state"; export XDG_RUNTIME_DIR="$r" PIPEWIRE_RUNTIME_DIR="$r" PULSE_RUNTIME_PATH="$r/pulse" PULSE_SERVER="unix:$r/pulse/native" XDG_CONFIG_HOME="$r/config" XDG_STATE_HOME="$r/state" GIO_USE_VFS=local FOLIATE_PRIVATE_AUDIO=1; unset PIPEWIRE_REMOTE; echo "Private audio evidence: $r"; exec dbus-run-session -- bash "$0"
fi
pipewire > "$XDG_RUNTIME_DIR/pipewire.log" 2>&1 & p=$!; q=''; w=''; trap '[[ -z $w ]] || kill "$w" 2>/dev/null || true; [[ -z $q ]] || kill "$q" 2>/dev/null || true; kill "$p" 2>/dev/null || true' EXIT
for i in {1..30}; do [[ -S "$XDG_RUNTIME_DIR/pipewire-0" ]] && break; sleep .1; done; test -S "$XDG_RUNTIME_DIR/pipewire-0"
pipewire-pulse > "$XDG_RUNTIME_DIR/pulse.log" 2>&1 & q=$!; wireplumber -c policy.conf > "$XDG_RUNTIME_DIR/wireplumber.log" 2>&1 & w=$!
for i in {1..40}; do [[ -S "$XDG_RUNTIME_DIR/pulse/native" ]] && break; sleep .1; done; test -S "$XDG_RUNTIME_DIR/pulse/native"
pactl info | grep -E '^Server String:|^Server Name:'; pactl load-module module-null-sink sink_name=foliate_test sink_properties=device.description=FoliatePrivateTest; sleep .5; pactl list short sinks; pactl list short sources
case "${FOLIATE_NEURAL_AUDIO_TEST:-controls}" in
 controls) /usr/bin/python3 "$here/audio-test.py";;
 lookahead) /usr/bin/python3 "$here/lookahead-test.py";;
 pause) /usr/bin/python3 "$here/pause-stream-test.py";;
 *) echo 'Unknown private audio test' >&2; exit 2;;
esac
