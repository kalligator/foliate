#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 && -x $1 && -f $2 ]] || { echo "Usage: $0 /path/to/sd_piper /path/to/native-piper-module.conf" >&2; exit 2; }
module=$(realpath "$1"); config=$(realpath "$2"); [[ $(basename "$module") == sd_piper ]]; grep -q '^ModelPath ' "$config"; ! grep -qi 'GenericExecuteSynth' "$config"
here=$(cd "$(dirname "$0")" && pwd)
if [[ ${PIPER_PRIVATE_DBUS:-} != 1 ]]; then
 h=$(mktemp -d /tmp/foliate-piper-acoustic.XXXXXX); chmod 700 "$h"; mkdir -m700 "$h/pulse" "$h/config" "$h/state" "$h/logs"
 export XDG_RUNTIME_DIR="$h" PIPEWIRE_RUNTIME_DIR="$h" PULSE_RUNTIME_PATH="$h/pulse" PULSE_SERVER="unix:$h/pulse/native" XDG_CONFIG_HOME="$h/config" XDG_STATE_HOME="$h/state" GIO_USE_VFS=local PIPER_PRIVATE_DBUS=1; unset PIPEWIRE_REMOTE; exec dbus-run-session -- bash "$0" "$module" "$config"
fi
h=$XDG_RUNTIME_DIR
p='';q='';w='';sp='';trap 'for proc in "$sp" "$w" "$q" "$p"; do [[ -z $proc ]] || kill "$proc" 2>/dev/null || true; done; echo "Evidence: $h"' EXIT
pipewire > "$h/pipewire.log" 2>&1 & p=$!; for i in {1..30}; do [[ -S "$h/pipewire-0" ]] && break; sleep .1; done; test -S "$h/pipewire-0"
pipewire-pulse > "$h/pulse.log" 2>&1 & q=$!; wireplumber -c policy.conf > "$h/wireplumber.log" 2>&1 & w=$!; for i in {1..40}; do [[ -S "$h/pulse/native" ]] && break; sleep .1; done; test -S "$h/pulse/native"; pactl load-module module-null-sink sink_name=foliate_test sink_properties=device.description=FoliatePrivateTest >/dev/null; sleep .5; [[ $(pactl list short sinks | wc -l) = 1 ]]; pactl list short sinks | grep foliate_test
mkdir -p "$h/speechcfg/modules"; cp "$config" "$h/speechcfg/modules/piper.conf"; chmod 600 "$h/speechcfg/modules/piper.conf"
test -x "$module"
cat > "$h/speechcfg/speechd.conf" <<EOF
LogLevel 1
DefaultVolume 100
DefaultLanguage en-US
AudioOutputMethod pulse
AudioPulseDevice "foliate_test"
AudioPulseMinLength 10
AddModule "piper-test" "$module" "$h/speechcfg/modules/piper.conf"
DefaultModule piper-test
EOF
/usr/bin/speech-dispatcher -s -C "$h/speechcfg" -S "$h/speech.sock" -P "$h/speech.pid" -L "$h/logs" -t 0 -l 1 > "$h/dispatcher.log" 2>&1 & sp=$!
for i in {1..100}; do [[ -S "$h/speech.sock" ]] && break; sleep .1; done; test -S "$h/speech.sock"; /usr/bin/python3 "$here/test.py" "$h"
