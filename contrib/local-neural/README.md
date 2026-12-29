# Optional offline neural narration provider

This user-local provider is optional. Foliate's Speech Dispatcher support and every other installed voice work as before. No model, Python environment, third-party binary, credentials, or audio is bundled in Foliate. The application never creates this configuration automatically. No default provider or system audio setting is changed.

## Registry and setup

Copy this directory (available in the source checkout or packaged examples at `/usr/share/doc/foliate/examples/local-neural/`) into an isolated local trial workspace as `provider-prototype/`, retaining its neighboring `.venv/` and `pocket-greek/` model directory. Install dependencies only in that virtual environment, not the global environment. The trial used Python 3.12, CPU Torch 2.8.0, `kokoro==0.9.4`, `pocket-tts==4.0.1`, `transformers==4.57.6` and the selected local model caches. Provide the licensed assets independently; no model download is performed by the worker. Example registry lists Kokoro Heart (en-US, `af_heart`) and Pocket Greek Eleni (el-GR). It describes voices and capabilities, rather than hardcoding languages into Foliate. Other compatible model/voice entries can be configured through the same protocol; do not assume acoustic quality or capabilities for untested models.

- Kokoro 82M v1.0: [model and license](https://huggingface.co/hexgrad/Kokoro-82M), Apache 2.0 weights; reference cached model revision `f3ff3571791e39611d31c381e3a41a3af07b4987`.
- Pocket TTS: [MIT runtime](https://github.com/kyutai-labs/pocket-tts); [Pocket Greek student](https://huggingface.co/myned-ai/pocket-tts-greek) CC BY 4.0 weights, revision `36607e4c41841942cae57369f3fa17f4ba620f86`; the bundled Eleni sample has Mozilla Common Voice CC0 provenance per the model's `voices.md`. Obtain or retain the license/provenance of each voice; do not clone a private person's voice.

For a second Ubuntu Noble machine, the previously tested optional CPU trial can be reconstructed as follows. Run this only if you want to enable these models; the downloads are substantial, and this is not required for normal Foliate installation.

1. Copy the packaged `local-neural` examples into a personal trial directory as `provider-prototype/`. Create a Python 3.12 virtual environment `.venv/` in its parent. With `uv` installed, use the tested CPU dependencies (not a platform-independent lockfile):

   ```sh
   uv pip install --python .venv/bin/python --torch-backend cpu 'torch==2.8.0+cpu' 'pocket-tts==4.0.1' 'kokoro==0.9.4' 'transformers==4.57.6' 'soundfile==0.14.0'
   uv pip install --python .venv/bin/python https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl
   ```

2. Fetch only the licensed assets at the exact revisions, using the local `hf download` CLI. Kokoro files must be cached under the `hfHome` directory configured in `voices.json`; Pocket Greek files must be in `pocket-greek/` alongside `provider-prototype/`.

   ```sh
   HF_HOME="$HOME/.cache/huggingface" .venv/bin/hf download hexgrad/Kokoro-82M --revision f3ff3571791e39611d31c381e3a41a3af07b4987 config.json kokoro-v1_0.pth voices/af_heart.pt
   .venv/bin/hf download myned-ai/pocket-tts-greek --revision 36607e4c41841942cae57369f3fa17f4ba620f86 --local-dir pocket-greek greek.yaml model.safetensors tokenizer.model voices/eleni.wav voices.md README.md
   cp pocket-greek/voices/eleni.wav pocket-greek/eleni.wav
   ```

   Check the Greek `model.safetensors` SHA256 `58d3acbcdf8f7ec2a407010e418175afabc1c9a2684e048f27108e07da77d1ec`, `tokenizer.model` SHA256 `33f5bc407cab4d5277fee30cd880bb637f5d59a2e699938864e166caca95a361`, and `eleni.wav` SHA256 `583c41ed2503f11427ab3a747f87395d442a9ca99fe328e635cd23d2fa85cf74`. Kokoro weights SHA256 `496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4`. Retain each model's license and voice provenance.

3. Save a separate `pocket-greek/greek-local.yaml` from the pinned `greek.yaml`. Replace just the `hf://myned-ai/pocket-tts-greek/model.safetensors` and `hf://myned-ai/pocket-tts-greek/tokenizer.model` paths with the actual absolute local asset paths. No other Greek model settings need alteration. Use `provider-prototype/voices.json` as a starting registry. To reproduce the tested performance preference, set `threads: 4` on the `kokoro-heart` provider only (JSON integer). To reproduce the optional personal stream gain, set top-level `outputVolumePercent` to `125` (JSON integer); otherwise omit it.

4. Run `python3 provider-prototype/prepare-neural-config.py` for dry-run validation. Only after choosing to enable the provider, run it again with `--enable`, then reopen Foliate normally and select the chosen voice. If a local registry already exists, preserve and reconcile it; do not overwrite user preferences.

The local Greek config must point at the local pinned checkpoint/tokenizer paths rather than remote URLs. The registry's `hfHome` points at the already cached Kokoro model. The script runs offline; no API/network inference.

`prepare-neural-config.py` is dry-run unless explicitly called with `--enable`, then creates `$XDG_CONFIG_HOME/com.github.johnfactotum.Foliate/neural-voices.json` (or `~/.config/...`) with mode 0600, refuses to overwrite an existing registration, and points to the local executable/worker/registry and the owner's local default PulseAudio/PipeWire socket. Run it only after choosing to enable a neural-capable build. It never installs or changes Speech Dispatcher. To disable, set `enabled: false` in the local config while Foliate is not running. Reopen normally and select a local engine/voice in Narration. No automatic playback on selection. Foliate does not ship a registry or auto-enable this provider.

## Contract

Local worker receives bounded JSON lines over standard input, with `speak` (id, SSML, rate, pitch), `pause` / `resume` (utterance id, when READY advertises pause), `stop`, and `shutdown`; stdout has JSON events `READY`, `BEGIN`, `END`, `CANCEL`, `PAUSED`, `RESUMED`, `STOPPED`, `CLOSED`, or a generic failure. Local configuration is opt-in and trusted as a user-owned executable registration; no command is constructed from book content. The worker accepts only a private test socket/null sink by default, or explicit opt-in to the owner's `/run/user/<uid>/pulse/native` socket and default sink. No network sound destination. Source SSML is parsed safely, strips markup without losing text and punctuation, refuses unsupported explicit language and fabricated word marks, and retains truthful fallback utterance/paragraph positions. Heart supports rate; Eleni's unverified rate and both unverified pitch controls are disabled. Existing engines retain their controls and precise marks when supplied. One resident neural model per Foliate process, lazy activation and 180-second idle eviction, canceled playback terminates promptly; no spoken text logging or disk sound cache.

## Kokoro lookahead and CPU budget

Kokoro synthesis and Pulse playback use independent threads with a one-chunk queue. While the current paragraph plays, the worker can prepare only the first sentence of the following paragraph; actual native navigation still advances only after successful current playback. The cache matches the complete normalized next text and rate, is RAM-only, and is invalidated on cancel/stop, explicit navigation, voice changes and mismatches. No audio or text is played speculatively, no false word timing is created, and no chapter is loaded ahead of time. Pocket keeps its existing streaming path. A provider may specify an optional integer `threads` from 1 to 4, with two as default; a faster local CPU may opt in to four only after measuring. Cold model loading and the first sentence still require computation. No background preloading is enabled by default.

For synthetic private-monitor latency and stop checks, run `FOLIATE_NEURAL_AUDIO_TEST=lookahead REQUIRE_LOOKAHEAD=1 ./run-private-audio.sh` from the prepared trial directory. `lookahead-unit.py` checks exact cache/rate matching, cancellation and error isolation silently. `NEURAL_TEST_MODE=lookahead tests/noble-local-neural/run.sh <package.deb> kokoro-heart <trial-directory>` verifies the native reading marker, ordinary automatic paragraph advance, private PCM and resume. Existing `controls` mode remains the default.

When system Python can import GStreamer and create fdsrc, rawaudioparse and pulsesink, the companion `pulse-player.py` retains the active PCM stream and corks only that stream while paused. The model venv needs no GUI bindings. Unpause uncorks the same stream without repeating the paragraph, including audio already buffered. Stop, manual navigation, changing voices/rate or closing the book releases the stream. Old workers, unavailable GStreamer, cold starts and ordinary Speech Dispatcher modules retain paragraph-level fallback; reopening a book restores its saved paragraph, not a fictional exact word mark or on-disk audio. No persistent audio cache. Run `FOLIATE_NEURAL_AUDIO_TEST=pause ./run-private-audio.sh` for the standalone private monitor test.

An optional top-level registry setting `outputVolumePercent` accepts integers 0–150. When present it sets the volume of each Foliate neural playback stream only; e.g., `125` requests 125%. Omitting it leaves audio-server behavior unchanged; no system, device or master volume is touched. Use this personal preference only after listening at a comfortable level. Amplification over 100% can clip dynamic speech peaks; it is not guaranteed distortion-free.

## Private native tests

`run-private-audio.sh` starts a private PipeWire/PulseAudio server with policy-only WirePlumber and a single null sink; `audio-test.py` uses original synthetic `corpus.json` in the local trial directory (supply your own original `en`/`el` sentence arrays), observes actual monitor samples and exercises active/queued cancellation, skip and replacement. `tests/noble-local-neural/run.sh <package.deb> <kokoro-heart|pocket-eleni> <trial-directory>` tests actual native controls on original synthetic English/Greek EPUBs. These are native private virtual-audio tests, not claims about physical speakers, universal text fidelity, low-clock hardware, or exact word resume. Enabling or installation is a separate, optional user action.
