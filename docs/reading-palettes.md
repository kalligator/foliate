# Reading palette release workflow

The live Elyx review project is the authoring source. The released application
does not run Elyx or access its local project. On every owner-approved palette
promotion, resolve the exact saved edited token file and freeze that snapshot:

```sh
python3 contrib/promote-reading-palettes.py /path/to/elyx/tokens/revised.elyx
```

The developer tool resolves colors directly with the local Elyx CLI (override
`--elyx-cli` if needed), rejects incomplete/nonopaque colors and changes during
resolution, and updates all 66 built-in color roles in `src/themes.js`,
`docs/reading-palettes.elyx`, `docs/reading-palettes.json`, and the
[HTML preview](reading-palettes.html) together. No stale baseline colors should
be substituted and no manual HSL adjustment should occur during promotion.
The editable OLED starter is separate and not overwritten.

Run the package build and native tests; the evidence suite verifies every
frozen role against actual compiled resources and actual WebKit computed
colors, in addition to the 36 native contrast states and sidebar pixels.
Review the contrast report with the owner if a token is below the basic
4.5:1 threshold before changing a palette. Preserve the editable authoring
source and the opt-in live review bridge. Deploy the same approved snapshot
to each regular installation; do not overwrite user theme files.
