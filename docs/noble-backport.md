# Foliate 3.3.0 — Ubuntu 24.04 native backport

An unofficial GPL fork of [John Factotum's Foliate](https://github.com/johnfactotum/foliate).
The original Git history, GPL license, app identity and contributor commits are preserved.
The `gtk4` branch is the untouched upstream snapshot; `noble-backport` is based on upstream release tag 3.3.0, commit 6846cf6, and the pinned foliate-js submodule. The later upstream development branch requires GJS 1.82 and libadwaita 1.8; this backport deliberately does not upgrade the desktop's shared dependencies.

## Cumulative default-branch release (kpm82)

The `noble-backport` default branch carries the cumulative reviewed Noble fixes (through kpm81) rather than the earlier kpm1 baseline. The pinned renderer is `c46a0bc6eada2edfc8379331a43c7b5cf905115b` from the Foliate-JS compatibility fork. See the upstream backlog and individual issue/PR ledgers for exact test status; source-reviewed and platform-dependent cases are not all fixed.

The normal package includes nine original theme names with their previously reviewed contrast refinements, the retained Rosepine and Graphite add-ons, and the editable OLED starter created on first launch. The other seven experimental add-ons were removed. Custom JSON files and selection remain user-owned; see [FAQ](faq.md#how-to-use-custom-themes). The [palette preview](reading-palettes.html) shows shipping colors, not the separate local live-design review.

Appearance obeys Adwaita's policy: Light and Dark force their modes; Follow System observes the actual preference. The Noble native test `tests/noble-system-appearance/run.sh PACKAGE.deb` exercises the system GSettings fallback with `GTK_THEME` unset, without claiming physical Wayland/Gentoo platform coverage ([#1524](https://github.com/johnfactotum/foliate/issues/1524)).

The kpm83 reader-sidebar fix keeps contents, bookmarks, search results and annotation-list surfaces in the active reading palette even if a native GTK theme paints an opaque list background. No global GTK override is required. The native `tests/noble-sidebar-palette/run.sh PACKAGE.deb` gate reproduces the opaque theme boundary and checks screenshot pixels, palette ink and selected-row contrast for the twelve shipping palettes in both appearances. Pass `mint` as the second argument on systems with the elementary Mint GTK theme to test that actual theme.

The kpm84 narration picker compacts the default engine list when a preferred engine is installed. Basic eSpeak, Open JTalk, the dummy backend and redundant generic MBROLA variants stay available under “Show all speech engines”; explicitly saved advanced choices and installations without preferred alternatives remain usable. Long voice lists use native GTK search with the original selected voice and language correctly preserved. No speech packages are removed.

The kpm85 voice filter matches every separate term anywhere in a voice label or language (for example `eng+york` or `eng york`), exposes the full filtered/total count, preserves the selected voice across filtering and clearing, and wraps long dropdown choices rather than truncating them. No catalogue cap is imposed.

The reader’s Behavior preferences include “Pause/Resume Narration with Space”, off by default. When enabled, unmodified Space pauses or resumes active TTS or recorded narration while preserving text entry and stopped page navigation. When disabled, the original GTK and page shortcuts are unchanged.

Optional offline narration supports local Heart/Eleni models, bounded four-thread Kokoro lookahead, truthful paragraph positions and an optional per-stream gain preference. The package now includes the provider source/examples at `/usr/share/doc/foliate/examples/local-neural/`. It does not install model weights, a Python environment, credentials, or enable audio without local opt-in. See the [provider setup](../contrib/local-neural/README.md).

GitHub Actions runs the complete native synthetic evidence pipeline on the default branch and attaches the `.deb`, checksums and test logs to the commit-specific artifact. Download that artifact to an Ubuntu Noble/elementary OS 8 machine, check `sha256sum -c SHA256SUMS`, and simulate `apt-get -s --no-remove install ./foliate_*_all.deb` before installing only Foliate. The installed package can be used without access to the build checkout.

## Build from source on Ubuntu Noble

Inspect the APT simulation before installing any build dependencies. It must not upgrade or remove runtime libraries.

```bash
git clone --branch noble-backport --recurse-submodules https://github.com/kalligator/foliate.git
cd foliate
apt-get -s --no-install-recommends --no-remove install \
  debhelper-compat=13 gettext meson pkg-config libglib2.0-dev libgjs-dev \
  libgtk-4-dev libadwaita-1-dev libwebkitgtk-6.0-dev desktop-file-utils appstream
sudo apt-get install --no-install-recommends --no-remove \
  debhelper-compat=13 gettext meson pkg-config libglib2.0-dev libgjs-dev \
  libgtk-4-dev libadwaita-1-dev libwebkitgtk-6.0-dev desktop-file-utils appstream
dpkg-checkbuilddeps
dpkg-buildpackage -us -uc -b
dpkg-deb -f ../foliate_4.~really3.3.0-1+kpm82~ubuntu24.04_all.deb Version Depends
apt-get -s --no-remove install ../foliate_4.~really3.3.0-1+kpm82~ubuntu24.04_all.deb
```

Only install after a disposable profile test confirms reader rendering and the final APT simulation changes Foliate only. Back up the current version's package, native Foliate data/config and DConf namespace before updating; preserve Flatpak data separately. Backport package version uses Ubuntu's existing version convention so this app replaces the distribution package rather than introducing a duplicate launcher. If needed, use the saved distribution .deb with `apt install --allow-downgrades /path/to/old.deb`; do not automatically restore an older profile over newer reading data.

## Verification so far

Built with GJS 1.80.2, GTK 4.14.5, libadwaita 1.5.0 and WebKitGTK 2.52.6.
Meson dependency checks are enabled. `dpkg-checkbuilddeps`, JavaScript syntax checks, strict schema dry run, and packaged installation succeeded. No shared GUI runtime packages were upgraded or removed.

An isolated Xvfb/D-Bus test at 120 DPI opened a synthetic four-chapter EPUB at 130% zoom and displayed each distinct chapter with consistent dark Solarized colors, font size 19 and publisher-font override enabled. The zoom remained 1.3 across the chapters; a manual zoom increase persisted across restart. A separate local EPUB rendered two distinct chapters at 130% with the same settings. The installed native desktop association also opened the book. Private books and screenshots are not included.

The code blocks patch is imported, but an exhaustive preformatted-block test, fixed-layout/PDF, TTS, touch, high-DPI, and live light/dark/invert matrix are still pending. Do not equate imported fixes with fully verified upstream issue resolution.

See [upstream backlog](upstream-backlog.md) for all original contributors and status. Original author metadata is retained on every imported commit; the backport's own corrections follow separately.


## Experimental development branch

The branch `review/noble-next` is separate from the installed stable backport. It adds several original contributor PRs and pins the MIT-licensed Foliate-JS compatibility fork. Build with the same dependencies after cloning this branch and initializing its submodule; the package version is `4.~really3.3.0-1+kpm2~rc1~ubuntu24.04`. Do not install it over the stable package before release-gate review.

Run the reproducible pagination smoke test from the matching source checkout after building:

```bash
tests/noble-pagination/run.sh ../foliate_4.~really3.3.0-1+kpm2~rc1~ubuntu24.04_all.deb
```

It requires Python 3, Xvfb, xdotool, ImageMagick, GJS, D-Bus, and the same resource/schema tools as the build. It extracts the supplied package and instruments only a temporary resource copy; never touches real settings, books or running windows. Set `KEEP_WORK=1` to retain local synthetic screenshots and metrics. The test checks complete settled spreads with original long text at three zoom levels, page and chapter navigation, 3→2 columns, viewport resizing, frame geometry and clipped text rectangles. It is not a substitute for reproducing rare live WebKit or input-device failures on actual hardware.

## Upstream integration candidate

`review/noble-upstream` merges the actual upstream gtk4 history through
`67b6676d3f936c5edea91d4d903385ef39dd25c0` into `review/noble-next`.
The corresponding renderer merge `465a77a0524db903901c35d211343e3e7f252a82`
includes upstream renderer pin `399248a67a8862ffb5e6463a33f9d52b317ca2eb`
and original contributor PR #165. The release-review and installed stable
branches remain unchanged. No upstream commit is represented by a fake merge.

Noble-specific adaptations: GTK 4 ShortcutsWindow/Section/Group/Shortcut
replace the Adwaita 1.8-only shortcut dialog classes; explicit transient
parent and native presentation preserve the keyboard shortcuts action.
The import summary uses array filtering instead of GJS 1.82's Map.groupBy,
which is absent on GJS 1.80.2. The existing actual-fraction reader progress
PR retains its fallback for older records. The earlier palette override stays
alongside upstream's multi-book reader initialization path. Build requirements
remain enforced (GJS >= 1.80, libadwaita >= 1.5, GTK >= 4.12).

Candidate package: `4.~really3.3.0-1+kpm3~rc1~ubuntu24.04`.
On Skafos, isolated generated-content testing passed:
- 57 settled spreads across 80%, 100%, 130% zoom with zero clipped lines.
- Two generated EPUBs imported successfully with an invalid file between
  them; both library URI records were persisted after the storage debounce.
- Updated PDF.js rendered both pages of a generated PDF, with actual page
  navigation. Ctrl+? opened the native shortcuts window.
- No shared runtime upgrade and no changes to the real profile.

The reported intermittent partial-column issue remains a release gate;
these tests did not reproduce it. This is a review candidate, not an
installed or comprehensively regression-tested release.
