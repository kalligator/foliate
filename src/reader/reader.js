import { makeBook, NotFoundError, UnsupportedTypeError } from '../foliate-js/view.js'
import { Overlayer } from '../foliate-js/overlayer.js'
import { FootnoteHandler } from '../foliate-js/footnotes.js'
import { toPangoMarkup } from './markup.js'

const format = {}

const emit = x => globalThis.webkit.messageHandlers.viewer
    .postMessage(JSON.stringify(x))

const formatLanguageMap = x => {
    if (!x) return ''
    if (typeof x === 'string') return x
    const keys = Object.keys(x)
    return x[keys[0]]
}

const getSelectionRange = sel => {
    if (!sel.rangeCount) return
    const range = sel.getRangeAt(0)
    if (range.collapsed) return
    return range
}

const selectWordAtPoint = (doc, x, y) => {
    const range = doc.caretRangeFromPoint?.(x, y)
    if (!range) return
    const sel = doc.getSelection()
    sel.removeAllRanges()
    sel.addRange(range)
    sel.modify('move', 'backward', 'word')
    sel.modify('extend', 'forward', 'word')
    return getSelectionRange(sel)?.cloneRange()
}

const selectWordRange = (anchor, focus) => {
    const range = anchor.startContainer.ownerDocument.createRange()
    if (anchor.compareBoundaryPoints(Range.START_TO_START, focus) <= 0) {
        range.setStart(anchor.startContainer, anchor.startOffset)
        range.setEnd(focus.endContainer, focus.endOffset)
    }
    else {
        range.setStart(focus.startContainer, focus.startOffset)
        range.setEnd(anchor.endContainer, anchor.endOffset)
    }
    const sel = range.startContainer.ownerDocument.getSelection()
    sel.removeAllRanges()
    sel.addRange(range)
    return range
}

const getLang = el => {
    const lang = el.lang || el?.getAttributeNS?.('http://www.w3.org/XML/1998/namespace', 'lang')
    if (lang) return lang
    if (el.parentElement) return getLang(el.parentElement)
}

const blobToBase64 = blob => new Promise(resolve => {
    const reader = new FileReader()
    reader.readAsDataURL(blob)
    reader.onloadend = () => resolve(reader.result.split(',')[1])
})

const embedImages = async doc => {
    for (const el of doc.querySelectorAll('img[src]')) {
        const res = await fetch(el.src)
        const blob = await res.blob()
        el.src = `data:${blob.type};base64,${await blobToBase64(blob)}`
    }
}

const getHTML = async range => {
    const fragment = range.cloneContents()
    await embedImages(fragment)
    return new XMLSerializer().serializeToString(fragment)
}

// WebKitGTK reports prefers-color-scheme as the opposite of Adwaita's
// color scheme. When the app passes the scheme it is actually using,
// apply that palette directly.
const whenScheme = (forced, scheme, body) => forced == null
    ? `@media screen and (prefers-color-scheme: ${scheme}) {${body}}`
    : forced === scheme ? body : ''
const whenDark = (forced, body) => forced == null
    ? `@media (prefers-color-scheme: dark) {${body}}`
    : forced === 'dark' ? body : ''

// Image-backed artwork sometimes carries a transparent, absolutely
// positioned OCR layer. A universal paper/ink override would cover the image
// and make its invisible text visible. Identify this composite before adding
// our user stylesheet, while computed styles still come from the publisher.
const imageCompositeAttribute = 'data-foliate-image-composite'
const imageCompositeSelector = `[${imageCompositeAttribute}]`
const outsideImageComposite = `:not(${imageCompositeSelector}, ${imageCompositeSelector} *)`
const markImageComposites = doc => {
    if (!doc.body || !doc.defaultView) return
    // Do not trust an attribute that might have been supplied by the book.
    for (const el of doc.querySelectorAll(imageCompositeSelector))
        el.removeAttribute(imageCompositeAttribute)
    const style = el => doc.defaultView.getComputedStyle(el)
    const transparent = color => color === 'transparent'
        || /^rgba\(.*,[ ]*0(?:\.0+)?\)$/.test(color)
    for (const el of doc.body.querySelectorAll('div, section, figure, article')) {
        const { position, backgroundImage } = style(el)
        // EPUB image resources are resolved to in-book Blob URLs. Do not
        // exempt unrelated external images, gradients, or plain prose.
        if (!['relative', 'absolute'].includes(position)
            || !backgroundImage.startsWith('url("blob:')) continue
        for (const child of el.querySelectorAll('span, a, div')) {
            if (!child.textContent.trim()) continue
            const css = style(child)
            if (css.position !== 'absolute' || !transparent(css.color)) continue
            el.setAttribute(imageCompositeAttribute, '')
            break
        }
    }
}

// Do not invent opaque paint boxes behind originally transparent text runs.
// A following inline box can cover the lower glyphs on a compact prior line.
const transparentInlineAttribute = 'data-foliate-transparent-inline'
const transparentInlineSelector = `[${transparentInlineAttribute}]`
const transparentInlines = new WeakMap()
const transparentColor = color => color === 'transparent'
    || /^rgba\(.*,[ ]*0(?:\.0+)?\)$/.test(color)
const hasDynamicInlineStyles = doc => {
    // If author media/container/state rules can change backgrounds later, keep
    // the existing conservative palette override rather than a stale mark.
    const check = (rules, conditional = false) => {
        for (const rule of rules) {
            if (rule.type === 3) return true // @import is not inspected here.
            const dynamic = conditional || Boolean(rule.conditionText)
                || rule.type === 7 || rule.constructor?.name === 'CSSStartingStyleRule'
                || /:(?:hover|focus|active|target|checked|visited)\b/.test(rule.selectorText ?? '')
            if (dynamic && rule.style) for (const name of Array.from(rule.style))
                if (name.startsWith('background') || name.startsWith('--')
                    || ['display', 'opacity', 'mix-blend-mode', 'all'].includes(name)) return true
            if (rule.cssRules && check(rule.cssRules, dynamic)) return true
        }
        return false
    }
    try {
        return Array.from(doc.styleSheets).some(sheet => check(sheet.cssRules, Boolean(sheet.media?.mediaText && sheet.media.mediaText !== 'all')))
    } catch { return true }
}
const markTransparentInlines = doc => {
    if (!doc.body || !doc.defaultView) return
    transparentInlines.delete(doc)
    for (const el of doc.querySelectorAll(transparentInlineSelector))
        el.removeAttribute(transparentInlineAttribute)
    if (hasDynamicInlineStyles(doc)) return
    const elements = doc.body.querySelectorAll('span, em, strong, i, b, small, sup, sub, q, cite, abbr, s, u, time')
    if (elements.length > 20000) return
    const entries = []
    const win = doc.defaultView
    for (const el of elements) {
        if (!el.textContent.trim() || el.closest(`${imageCompositeSelector}, pre, code, a, [contenteditable], [role="button"]`)
            || el.querySelector('img, svg, math, video, audio, object, iframe, canvas, input, button')) continue
        const css = win.getComputedStyle(el)
        if (css.display !== 'inline' || !transparentColor(css.backgroundColor)
            || css.backgroundImage !== 'none' || css.visibility !== 'visible'
            || Number(css.opacity) !== 1 || css.mixBlendMode !== 'normal') continue
        entries.push(el)
    }
    transparentInlines.set(doc, { entries, key: null })
}
const applyTransparentInlines = (doc, style) => {
    const state = transparentInlines.get(doc)
    if (!state || !doc.defaultView) return
    const scheme = (style.dark ?? doc.defaultView.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'
    const palette = style.theme?.[scheme]
    const forced = palette && (scheme === 'dark' ? !style.invert : palette.bg !== '#ffffff')
    const key = [scheme, forced, palette?.bg, style.userStylesheet]
    if (state.key?.every((value, i) => value === key[i])) return
    state.key = key
    const rgb = parseRGB(palette?.bg)
    const styles = new Map()
    const css = el => {
        if (!styles.has(el)) styles.set(el, doc.defaultView.getComputedStyle(el))
        return styles.get(el)
    }
    const matchesPaper = value => Boolean(rgb && parseRGB(value)?.every((v, i) => v === rgb[i]))
    const safeBackdrop = el => {
        for (let parent = el.parentElement; parent; parent = parent.parentElement) {
            const s = css(parent)
            if (s.backgroundImage !== 'none' || Number(s.opacity) !== 1 || s.mixBlendMode !== 'normal') return false
            if (transparentColor(s.backgroundColor)) continue
            return matchesPaper(s.backgroundColor)
        }
        return false
    }
    // Be conservative in the presence of a user stylesheet; it can introduce
    // different background rules and should retain its prior cascade behavior.
    const updates = state.entries.map(el => {
        if (!forced || !rgb || style.userStylesheet?.trim()) return [el, false]
        const s = css(el)
        return [el, s.display === 'inline' && s.backgroundImage === 'none'
            && (matchesPaper(s.backgroundColor) || transparentColor(s.backgroundColor)) && safeBackdrop(el)]
    })
    // Batch style reads before writes; a private marker avoids inherited CSS
    // custom properties making an unsafe child transparent.
    for (const [el, safe] of updates) el.toggleAttribute(transparentInlineAttribute, safe)
}
const inlinePaper = media => `
    body ${transparentInlineSelector}${outsideImageComposite}:not(.${CSS.escape(media)}, .${CSS.escape(media)} *) {
        background-color: transparent !important;
    }`

// Preserve syntax emphasis only in explicit preformatted code, adapting
// authored opaque token colors to the active reader paper contrast.
const syntaxAttribute = 'data-foliate-syntax-token'
const syntaxSelector = `[${syntaxAttribute}]`
const syntaxTokens = new WeakMap()
const parseRGB = color => {
    if (typeof color !== 'string') return null
    const hex = /^#([0-9a-f]{6})$/i.exec(color)
    if (hex) return hex[1].match(/../g).map(value => parseInt(value, 16))
    const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(color)
    return rgb ? rgb.slice(1).map(Number) : null
}
const luminance = rgb => rgb.map(x => x / 255).map(x => x <= .04045
    ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
    .reduce((sum, x, i) => sum + x * [.2126, .7152, .0722][i], 0)
const colorContrast = (a, b) => {
    const x = luminance(a), y = luminance(b)
    return (Math.max(x, y) + .05) / (Math.min(x, y) + .05)
}
const adaptSyntaxColor = (rgb, palette) => {
    const bg = parseRGB(palette?.bg)
    if (!bg) return null
    const target = 4.5
    // Keep an already-readable authored color. If it needs adaptation, mix
    // toward black or white (not the theme ink, which can wash out hue).
    const black = [0, 0, 0], white = [255, 255, 255]
    const pole = colorContrast(black, bg) >= colorContrast(white, bg) ? black : white
    for (let i = 0; i <= 100; i++) {
        const mixed = rgb.map((value, j) => Math.round(value + (pole[j] - value) * i / 100))
        if (colorContrast(mixed, bg) >= target) return `rgb(${mixed.join(', ')})`
    }
    return null
}
const applySyntaxPalette = (doc, style) => {
    const state = syntaxTokens.get(doc)
    if (!state || !doc.defaultView) return
    const scheme = (style.dark ?? doc.defaultView.matchMedia('(prefers-color-scheme: dark)').matches)
        ? 'dark' : 'light'
    const palette = style.theme?.[scheme]
    const forced = palette && (scheme === 'dark' ? !style.invert : palette.bg !== '#ffffff')
    const key = [scheme, forced, palette?.bg, style.userStylesheet]
    if (state.key?.every((value, i) => value === key[i])) return
    state.key = key
    const bg = parseRGB(palette?.bg)
    const cache = new Map()
    // Check the actual post-override background; a more specific authored
    // important background must not be paired with an assumed theme paper.
    const updates = state.entries.map(([el, rgb]) => {
        if (!forced || !bg) return [el, null]
        const css = doc.defaultView.getComputedStyle(el)
        const actual = parseRGB(css.backgroundColor)
        if (!actual?.every((value, i) => value === bg[i]) || css.backgroundImage !== 'none'
            || css.visibility !== 'visible' || Number(css.opacity) !== 1) return [el, null]
        const token = rgb.join(',')
        if (!cache.has(token)) cache.set(token, adaptSyntaxColor(rgb, palette))
        return [el, cache.get(token)]
    })
    for (const [el, color] of updates) {
        if (color) el.style.setProperty('--foliate-syntax-ink', color, 'important')
        else el.style.removeProperty('--foliate-syntax-ink')
    }
}
const markSyntaxTokens = doc => {
    if (!doc.body || !doc.defaultView) return
    syntaxTokens.delete(doc)
    for (const el of doc.querySelectorAll(syntaxSelector)) {
        el.removeAttribute(syntaxAttribute)
        el.style.removeProperty('--foliate-syntax-ink')
    }
    const elements = doc.querySelectorAll('pre code span, pre > span, pre > span span')
    // Extremely large generated chapters retain the existing safe uniform ink.
    if (elements.length > 20000) return
    const entries = []
    const win = doc.defaultView
    for (const el of elements) {
        if (!el.textContent.trim() || el.closest(`${imageCompositeSelector}, a, [contenteditable="true"]`)) continue
        const css = win.getComputedStyle(el)
        const rgb = parseRGB(css.color)
        if (!rgb || css.color === win.getComputedStyle(el.parentElement).color
            || css.visibility !== 'visible' || Number(css.opacity) !== 1) continue
        entries.push([el, rgb])
    }
    // All style reads precede writes, avoiding a forced layout per token.
    for (const [el] of entries) el.setAttribute(syntaxAttribute, '')
    syntaxTokens.set(doc, { entries })
}
const syntaxInk = media => `
    body pre span${syntaxSelector}${outsideImageComposite}:not(.${CSS.escape(media)}, .${CSS.escape(media)} *) {
        color: var(--foliate-syntax-ink, inherit) !important;
    }`

const getCSS = ({
    lineHeight, justify, hyphenate, invert, theme, overrideFont, fontWeight, userStylesheet,
    mediaActiveClass, dark, defaultMonospace,
}) => {
    const forced = dark === true ? 'dark' : dark === false ? 'light' : null
    return [`
    @namespace epub "http://www.idpf.org/2007/ops";
    @media print {
        html {
            column-width: auto !important;
            height: auto !important;
            width: auto !important;
        }
    }
    @media screen {
        html {
            color-scheme: ${invert ? 'only light' : forced === 'dark' ? 'only dark' : forced === 'light' ? 'only light' : 'light dark'};
            color: ${theme.light.fg};
        }
        a:any-link {
            color: ${theme.light.link};
            text-decoration-color: currentColor;
            text-decoration-line: underline;
            text-underline-offset: .1em;
            &:hover {
                text-decoration-color: unset;
            }
        }
        ${whenDark(forced, `
            html {
                color: ${invert ? theme.inverted.fg : theme.dark.fg};
                ${invert ? '-webkit-font-smoothing: antialiased;' : ''}
            }
            a:any-link {
                color: ${invert ? theme.inverted.link : theme.dark.link};
            }
        `)}
        /* A selected span keeps the palette's text/surface contrast, and
           the explicit underline distinguishes links without color alone. */
        ::selection {
            color: ${theme.light.bg} !important;
            background-color: ${theme.light.fg} !important;
        }
        ${whenDark(forced, `
            ::selection {
                color: ${invert ? theme.inverted.bg : theme.dark.bg} !important;
                background-color: ${invert ? theme.inverted.fg : theme.dark.fg} !important;
            }
        `)}
        aside[epub|type~="footnote"] {
            display: none;
        }
    }
    /* The standard-family WebKit setting does not reliably establish the
       CSS monospace generic. Keep this default before publisher styles. */
    ${Number.isFinite(defaultMonospace) ? `:where(html) { font-family: monospace; font-size: ${defaultMonospace}px; }` : ''}
    html {
        line-height: ${lineHeight};
        /* Inherited fallback also covers prose in divs and other containers. */
        hyphens: ${hyphenate ? 'auto' : 'none'};
        hanging-punctuation: allow-end last;
        orphans: 2;
        widows: 2;
    }
    [align="left"] { text-align: left; }
    [align="right"] { text-align: right; }
    [align="center"] { text-align: center; }
    [align="justify"] { text-align: justify; }
    :is(hgroup, header) p {
        text-align: unset;
        hyphens: manual;
    }
    :where(h1, h2, h3, h4, h5, h6, hgroup, header, th, pre, code, kbd, samp, tt) {
        hyphens: manual;
    }
    h1, h2, h3, h4, h5, h6, hgroup, th {
        text-wrap: balance;
    }
    pre, pre * {
        white-space: pre-wrap !important;
        overflow-x: visible !important;
        tab-size: 2;
    }
`, `
    ${whenScheme(forced, 'light', `
        html, body {
            background-color: ${theme.light.bg} !important;
        }
        ${theme.light.bg !== '#ffffff' ? `
        html, body {
            color: ${theme.light.fg} !important;
        }
        body *${outsideImageComposite} {
            color: inherit !important;
            border-color: currentColor !important;
            background-color: ${theme.light.bg} !important;
        }
        a:any-link${outsideImageComposite} {
            color: ${theme.light.link} !important;
        }
        ${inlinePaper(mediaActiveClass)}
        ${syntaxInk(mediaActiveClass)}
        svg${outsideImageComposite}, img${outsideImageComposite} {
            background-color: transparent !important;
            mix-blend-mode: multiply;
        }
        .${CSS.escape(mediaActiveClass)}, .${CSS.escape(mediaActiveClass)} * {
            color: ${theme.light.fg} !important;
            background: color-mix(in hsl, ${theme.light.fg}, #fff 50%) !important;
            background: color-mix(in hsl, ${theme.light.fg}, ${theme.light.bg} 85%) !important;
        }` : ''}
    `)}
    ${whenScheme(forced, 'dark', `
        ${invert ? '' : `
        html, body {
            color: ${theme.dark.fg} !important;
            background-color: ${theme.dark.bg} !important;
        }
        body *${outsideImageComposite} {
            color: inherit !important;
            border-color: currentColor !important;
            background-color: ${theme.dark.bg} !important;
        }
        a:any-link${outsideImageComposite} {
            color: ${theme.dark.link} !important;
        }
        ${inlinePaper(mediaActiveClass)}
        ${syntaxInk(mediaActiveClass)}
        .${CSS.escape(mediaActiveClass)}, .${CSS.escape(mediaActiveClass)} * {
            color: ${theme.dark.fg} !important;
            background: color-mix(in hsl, ${theme.dark.fg}, #000 50%) !important;
            background: color-mix(in hsl, ${theme.dark.fg}, ${theme.dark.bg} 75%) !important;
        }`}
    `)}
    p, li, blockquote, dd {
        line-height: ${lineHeight};
        text-align: ${justify ? 'justify' : 'start'};
        hyphens: ${hyphenate ? 'auto' : 'none'};
    }
    /* Explicit reader alignment applies to prose, not headings, captions,
       tables, code or intentionally aligned HTML blocks. */
    body :is(p, li, blockquote, dd):not(:is(header, hgroup, figure, table, pre) *, [align="left" i], [align="right" i], [align="center" i]) {
        text-align: ${justify ? 'justify' : 'start'} !important;
    }
    ${overrideFont ? `
        * { font-family: revert !important }
        ${Number.isFinite(defaultMonospace) ? `html, body { font-family: monospace !important }` : ''}
        body :is(p, li, blockquote, dd):not(:is(header, hgroup, figure, table, pre) *) {
            line-height: ${lineHeight} !important;
        }
        body :is(p, li, blockquote, dd):not(:is(header, hgroup, figure, table, pre) *) :is(span, a, em, strong, b, i, small, mark):not(:is(ruby, sub, sup, code) *) {
            line-height: inherit !important;
        }
    ` : ''}
    ${fontWeight ? `html, body { font-weight: ${fontWeight} !important }` : ''}
    ${fontWeight && overrideFont ? 'body * { font-weight: revert !important }' : ''}
` + userStylesheet]
}

const frameRect = (frame, rect, sx = 1, sy = 1) => {
    const left = sx * rect.left + frame.left
    const right = sx * rect.right + frame.left
    const top = sy * rect.top + frame.top
    const bottom = sy * rect.bottom + frame.top
    return { left, right, top, bottom }
}

const pointIsInView = ({ x, y }) =>
    x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight

const getPosition = target => {
    // TODO: vertical text
    const frameElement = (target.getRootNode?.() ?? target?.endContainer?.getRootNode?.())
        ?.defaultView?.frameElement

    const transform = frameElement ? getComputedStyle(frameElement).transform : ''
    const match = transform.match(/matrix\((.+)\)/)
    const [sx, , , sy] = match?.[1]?.split(/\s*,\s*/)?.map(x => parseFloat(x)) ?? []

    const frame = frameElement?.getBoundingClientRect() ?? { top: 0, left: 0 }
    const rects = Array.from(target.getClientRects())
    const first = frameRect(frame, rects[0], sx, sy)
    const last = frameRect(frame, rects.at(-1), sx, sy)
    const start = {
        point: { x: (first.left + first.right) / 2, y: first.top },
        dir: 'up',
    }
    const end = {
        point: { x: (last.left + last.right) / 2, y: last.bottom },
        dir: 'down',
    }
    const startInView = pointIsInView(start.point)
    const endInView = pointIsInView(end.point)
    if (!startInView && !endInView) return { point: { x: 0, y: 0 } }
    if (!startInView) return end
    if (!endInView) return start
    return start.point.y > window.innerHeight - end.point.y ? start : end
}

// the marker drawn in the margin beside the column being read,
// pointing at the text, to help finding the position again after switching away
// unlike a bookmark it is not meant to be listed or jumped to, but since it is
// remembered in the book's storage, it is still there when the book is opened again
const markerSize = { width: 12, height: 18, gap: 3 }
const readingMarker = document.getElementById('reading-marker')
// how far the pointer may move for a press-release to still count as a click
const maxDrag = 10

const footnoteDialog = document.getElementById('footnote-dialog')
footnoteDialog.addEventListener('close', () => {
    emit({ type: 'dialog-close' })
    const view = footnoteDialog.querySelector('foliate-view')
    view.close()
    view.remove()
    if (footnoteDialog.returnValue === 'go')
        globalThis.reader.view.goTo(footnoteDialog.querySelector('[name="href"]').value)
    footnoteDialog.returnValue = null
})
footnoteDialog.addEventListener('click', e =>
    e.target === footnoteDialog ? footnoteDialog.close() : null)

class Reader {
    #footnoteHandler = new FootnoteHandler()
    #pressPoint = null
    // whether the marker is drawn at all, from the "Show Reading Marker" preference
    // when off, an existing marker is only hidden, not forgotten,
    // so turning the setting back on brings it right back
    #showReadingMarker = false
    // the marker currently shown, as `{ column, ratio, section }`, or `null`
    #marker = null
    #selectionNarrationGeneration = 0
    #narrationEpoch = 0
    #narrationMoveDepth = 0
    #narrationMarkerDirty = false
    // where the reader was at the last relocation
    // a marker is only made obsolete when the position actually moved,
    // which is how turning pages is told apart from a mere re-render
    #lastCFI = null
    #lastSection = null
    style = {
        spacing: 1.4,
        justify: true,
        hyphenate: true,
        invert: false,
    }
    startNarration(saved) {
        const tts = this.view.tts
        if (!tts) return
        const range = this.view.lastLocation?.range
        if (saved?.cfi) try {
            const { index, anchor } = this.view.resolveCFI(saved.cfi) ?? {}
            const content = this.view.renderer.getContents().find(x => x.doc === tts.doc)
            if (content?.index === index && index === saved.index && typeof anchor === 'function') {
                const target = anchor(tts.doc)
                // Resume only from the same reading viewport, or a target still
                // visible after reflow. Never navigate back to an old chapter.
                if (target?.startContainer && (saved.viewport === this.view.lastLocation?.cfi
                    || (range?.startContainer?.ownerDocument === tts.doc
                        && range.isPointInRange(target.startContainer, target.startOffset)))) {
                    const ssml = tts.from(target)
                    if (ssml) return ssml
                }
            }
        } catch (e) { console.debug('Narration anchor no longer resolves', e) }
        return range?.startContainer?.ownerDocument === tts.doc
            ? tts.from(range) : tts.start()
    }
    async seekNarrationParagraph([direction, fresh, saved, paused]) {
        if (direction !== 'backward' && direction !== 'forward') return
        const backwards = direction === 'backward'
        const renderer = this.view.renderer
        const indexOf = () => renderer.index ?? renderer.getContents()[0]?.index
        await this.view.initTTS()
        let tts = this.view.tts
        if (!tts) return
        if (fresh || !tts.getSpeechRange())
            if (!this.startNarration(saved)) tts.start()
        const originalIndex = indexOf()
        const originalRange = tts.getSpeechRange()
        const originalCFI = originalRange && originalIndex != null
            ? this.view.getCFI(originalIndex, originalRange) : null
        let ssml = backwards ? tts.prev() : tts.next()
        // The current spoken block list is exhausted. Navigate by section,
        // not an arbitrary number of pages, and select the adjacent spoken
        // block. Skip a bounded run of empty sections without starting audio.
        for (let i = 0; !ssml && i < 16; i++) {
            const before = indexOf()
            if (before == null) break
            const adjacent = backwards ? renderer.prevSection : renderer.nextSection
            await this.#duringNarrationMove(() => adjacent
                ? adjacent.call(renderer)
                : renderer.goTo({ index: before + (backwards ? -1 : 1) }))
            const after = indexOf()
            if (after == null || before === after) break
            await this.view.initTTS()
            tts = this.view.tts
            ssml = backwards ? tts?.last() : tts?.start()
        }
        if (!ssml) {
            // At a book boundary do not discard the current marked word.
            // If empty sections were traversed, restore the actual old range.
            if (originalCFI && indexOf() !== originalIndex) {
                await this.#duringNarrationMove(() => this.view.goTo(originalCFI))
                await this.view.initTTS()
                tts = this.view.tts
                return this.startNarration({
                    cfi: originalCFI, index: originalIndex,
                    viewport: this.view.lastLocation?.cfi,
                })
            }
            return tts?.resume()
        }
        const range = tts?.getSpeechRange(null)
        if (!range) return ssml
        const epoch = ++this.#narrationEpoch
        // A skip is an explicit choice, independent of a later SSIP BEGIN.
        // Scroll first so the saved CFI and viewport describe the same place.
        await this.#duringNarrationMove(() => renderer.scrollToAnchor?.(range, true))
        if (epoch !== this.#narrationEpoch) return ssml
        this.#rememberNarration(range, 'paragraph')
        this.#markNarrationRange(range, epoch)
        if (paused) this.stopNarrationTracking()
        return ssml
    }
    #rememberNarration(range, precision) {
        if (!range) return
        const doc = range.startContainer.ownerDocument
        const content = this.view.renderer.getContents().find(x => x.doc === doc)
        if (!content) return
        try {
            const anchor = range.cloneRange()
            anchor.collapse(true)
            const cfi = this.view.getCFI(content.index, anchor)
            emit({ type: 'narration-position', position: {
                cfi, index: content.index, precision, viewport: this.view.lastLocation?.cfi ?? null,
            } })
        } catch (e) { console.debug('Could not anchor narration', e) }
    }
    async #duringNarrationMove(move) {
        this.#narrationMoveDepth++
        try { return await move() }
        finally { this.#narrationMoveDepth-- }
    }
    async followNarrationStart() {
        const tts = this.view.tts
        const range = tts?.getSpeechRange()
        if (!range) return
        // The engine has actually started this unit. Even without word marks,
        // its start is meaningful, unlike an estimated speaking position.
        this.#rememberNarration(range, 'utterance')
        // Page following is independent of the optional visual margin mark.
        const epoch = ++this.#narrationEpoch
        // BEGIN corresponds to a real utterance. Engines without word marks
        // can still follow its source block, rather than estimating words.
        await this.#duringNarrationMove(() => this.view.renderer.scrollToAnchor?.(range, true))
        this.#markNarrationRange(range, epoch)
    }
    async setNarrationMark(mark) {
        const tts = this.view.tts
        const range = tts?.getSpeechRange(mark)
        if (!range) return
        this.#rememberNarration(range, 'mark')
        const epoch = ++this.#narrationEpoch
        // Preserve the established word-mark scrolling behavior even when the
        // optional margin marker is disabled.
        await this.#duringNarrationMove(() => tts.setMark(mark))
        this.#markNarrationRange(range, epoch)
    }
    stopNarrationTracking() {
        ++this.#narrationEpoch
        // Persist the last actual spoken position only at pause/stop. Avoid
        // rewriting the book's JSON on every word notification.
        if (this.#narrationMarkerDirty && this.#marker)
            emit({ type: 'reading-marker-set', marker: this.#marker })
        this.#narrationMarkerDirty = false
    }
    #markNarrationRange(range, epoch) {
        if (!this.#showReadingMarker || epoch !== this.#narrationEpoch) return
        const doc = range.startContainer.ownerDocument
        if (!this.view.renderer.getContents().some(x => x.doc === doc)) return
        const frame = doc.defaultView?.frameElement
        if (!frame) return
        const frameBounds = frame.getBoundingClientRect()
        const sx = frame.offsetWidth ? frameBounds.width / frame.offsetWidth : 1
        const sy = frame.offsetHeight ? frameBounds.height / frame.offsetHeight : 1
        // A block may span pages. Use its first visible text rectangle, not
        // the union of all columns or an off-screen coordinate.
        for (const rect of range.getClientRects()) {
            if (!(rect.width > 0 && rect.height > 0)) continue
            const r = frameRect(frameBounds, rect, sx, sy)
            const point = { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }
            if (!pointIsInView(point)) continue
            this.#setMarker(point.x, point.y, false)
            break
        }
    }
    async advanceNarrationSection() {
        const renderer = this.view.renderer
        const before = renderer.index ?? renderer.getContents()[0]?.index
        if (before == null || typeof renderer.nextSection !== 'function') return false
        await this.#duringNarrationMove(() => renderer.nextSection())
        const after = renderer.index ?? renderer.getContents()[0]?.index
        return after != null && before !== after
    }
    constructor(book) {
        this.book = book
        if (book.metadata?.description)
            book.metadata.description = toPangoMarkup(book.metadata.description)
        this.pageTotal = book.pageList
            ?.findLast(x => !isNaN(parseInt(x.label)))?.label
        this.style.mediaActiveClass = book.media?.activeClass

        this.book.transformTarget?.addEventListener('data', ({ detail }) => {
            detail.data = Promise.resolve(detail.data).catch(e => {
                console.error(new Error(`Failed to load ${detail.name}`, { cause: e }))
                return ''
            })
        })

        this.#footnoteHandler.addEventListener('before-render', e => {
            const { view } = e.detail
            view.addEventListener('link', e => {
                e.preventDefault()
                const { href } = e.detail
                this.view.goTo(href)
                footnoteDialog.close()
            })
            view.addEventListener('external-link', e => {
                e.preventDefault()
                emit({ type: 'external-link', ...e.detail })
            })
            footnoteDialog.querySelector('main').replaceChildren(view)

            const { renderer } = view
            renderer.setAttribute('flow', 'scrolled')
            renderer.setAttribute('margin', '12px')
            renderer.setAttribute('gap', '5%')
            renderer.setStyles(getCSS(this.style))
        })
        this.#footnoteHandler.addEventListener('render', e => {
            const { href, hidden, type } = e.detail

            footnoteDialog.querySelector('[name="href"]').value = href
            footnoteDialog.querySelector('[value="go"]').style.display =
                hidden ? 'none' : 'block'

            const { uiText } = globalThis
            footnoteDialog.querySelector('header').innerText =
                uiText.references[type] ?? uiText.references.footnote
            footnoteDialog.querySelector('[value="go"]').innerText =
                uiText.references[type + '-go'] ?? uiText.references['footnote-go']

            footnoteDialog.showModal()
            emit({ type: 'dialog-open' })
        })
    }
    async init() {
        this.view = document.createElement('foliate-view')
        this.#handleEvents()
        await this.view.open(this.book)
        this.view.mediaOverlay?.addEventListener('state-change', e =>
            emit({ type: 'media-overlay-state', state: e.detail }))
        this.view.renderer.addEventListener('before-style', e => {
            markImageComposites(e.detail.doc)
            markSyntaxTokens(e.detail.doc)
            markTransparentInlines(e.detail.doc)
            queueMicrotask(() => {
                applySyntaxPalette(e.detail.doc, this.style)
                applyTransparentInlines(e.detail.doc, this.style)
            })
        })
        document.body.append(this.view)
        this.sectionFractions = this.view.getSectionFractions()
    }
    setFixedZoom(ratio) {
        if (!this.view?.isFixedLayout || !Number.isFinite(ratio)) return
        const renderer = this.view.renderer, value = String(ratio)
        if (renderer.getAttribute('fit-zoom') !== value) renderer.setAttribute('fit-zoom', value)
    }
    setAppearance({ style, layout, autohideCursor, showReadingMarker, fixedZoom }) {
        Object.assign(this.style, style)
        const { theme } = style
        const $style = document.documentElement.style
        $style.setProperty('--light-bg', theme.light.bg)
        $style.setProperty('--light-fg', theme.light.fg)
        $style.setProperty('--dark-bg', theme.dark.bg)
        $style.setProperty('--dark-fg', theme.dark.fg)
        // The page surface used to follow prefers-color-scheme, which WebKitGTK
        // reports backwards. Paint it from the scheme the app is actually using.
        if (style.dark === true || style.dark === false) {
            const dark = style.dark === true
            const palette = dark ? theme.dark : theme.light
            $style.setProperty('--bg', palette.bg)
            $style.setProperty('--fg', palette.fg)
            $style.setProperty('--marker', palette.marker ?? 'red')
            document.documentElement.classList.toggle('scheme-dark', dark)
            document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
        }
        const renderer = this.view?.renderer
        if (renderer) {
            renderer.setAttribute('flow', layout.flow)
            renderer.setAttribute('gap', layout.gap * 100 + '%')
            renderer.setAttribute('max-inline-size', layout.maxInlineSize + 'px')
            renderer.setAttribute('max-block-size', layout.maxBlockSize + 'px')
            renderer.setAttribute('max-column-count', layout.maxColumnCount)
            this.setFixedZoom(fixedZoom)
            if (layout.animated) renderer.setAttribute('animated', '')
            else renderer.removeAttribute('animated')
            renderer.setStyles?.(getCSS(this.style))
            for (const { doc } of renderer.getContents()) {
                applySyntaxPalette(doc, this.style)
                applyTransparentInlines(doc, this.style)
            }
        }
        document.body.classList.toggle('invert', this.style.invert)
        if (autohideCursor) this.view?.setAttribute('autohide-cursor', '')
        else this.view?.removeAttribute('autohide-cursor')
        this.#showReadingMarker = showReadingMarker ?? false
        this.#showMarker()
    }
    // the columns on screen, in the CSS pixels of this document
    // `left` is the left edge of the first one, `pitch` the distance between two,
    // `gap` the space between two columns, and `count` how many are shown side by side
    // `null` when it cannot be determined, e.g. before anything is loaded
    get #columns() {
        const { renderer } = this.view ?? {}
        if (!renderer) return null
        const { width } = renderer.getBoundingClientRect()
        // `size` is the width of a page, which holds all of its columns
        // (or the height, when the book is written vertically)
        const { size } = renderer
        const doc = renderer.getContents?.()[0]?.doc
        const style = doc?.defaultView?.getComputedStyle(doc.documentElement)
        // in paginated mode the paginator centres the content,
        // so the outer margins are simply the leftover space
        if (!renderer.scrolled && isFinite(size) && size > 0 && size <= width
            && (style?.writingMode ?? 'horizontal-tb').startsWith('horizontal')) {
            // the columns fill the page exactly, so this recovers how many there are
            const columnWidth = parseFloat(style?.columnWidth)
            const gap = parseFloat(style?.columnGap)
            const count = isFinite(columnWidth) && isFinite(gap)
                ? Math.round(size / (columnWidth + gap))
                : 1
            if (count > 0)
                return { left: (width - size) / 2, pitch: size / count, count, gap: gap || 0 }
        }
        // in scrolled mode, and for vertical and fixed-layout books, the content fills
        // the frame and is centred within it, so ask the document itself instead
        const frame = doc?.defaultView?.frameElement
        const body = doc?.body
        if (!frame || !body) return null
        return {
            left: frame.getBoundingClientRect().left + body.getBoundingClientRect().left,
            pitch: width,
            count: 1,
            gap: 0,
        }
    }
    // place the marker at a given position: `column` is the index of the column
    // it points at, `ratio` is where it sits vertically, as a fraction of the height
    // the space between two columns being split evenly between them
    // returns `false` when it cannot be placed, e.g. before anything is loaded
    #placeMarker({ column, ratio }) {
        const columns = this.#columns
        if (!columns) return false
        const { left, pitch, count, gap } = columns
        const index = Math.max(0, Math.min(count - 1, column))
        // The text starts half a gap inside each paginated column. Move the
        // pointer modestly into that empty space, never up against the text.
        // Leave scrolled/vertical/fixed geometry (gap=0) unchanged.
        const inset = Math.min(32, Math.max(0, gap / 4))
        const tip = left + index * pitch + inset - markerSize.gap
        if (tip < 1) return false
        const start = Math.max(0, tip - markerSize.width)
        const top = Math.max(0, Math.min(innerHeight - markerSize.height,
            ratio * innerHeight - markerSize.height / 2))
        Object.assign(readingMarker.style, {
            left: start + 'px',
            top: top + 'px',
            width: tip - start + 'px',
            height: markerSize.height + 'px',
        })
        return true
    }
    // draw the marker that is being remembered, if there is one and there is room for it
    // the position is relative, so this also brings it along when the layout changes
    #showMarker() {
        readingMarker.style.display =
            this.#showReadingMarker && this.#marker && this.#placeMarker(this.#marker)
                ? 'block' : 'none'
    }
    // mark the column nearest to the point that was clicked
    // any previous marker is simply replaced by this one
    #setMarker(x, y, save = true) {
        // when hidden, clicking marks nothing
        if (!this.#showReadingMarker) return
        const columns = this.#columns
        if (!columns) return
        const { left, pitch, gap } = columns
        const marker = {
            column: Math.max(0, Math.floor((x - left + gap / 2) / pitch)),
            ratio: Math.max(0, Math.min(1, y / innerHeight)),
            section: this.#lastSection,
        }
        if (!this.#placeMarker(marker)) return
        this.#marker = marker
        readingMarker.style.display = 'block'
        // it is meant to outlive this session, so have it saved at once
        this.#narrationMarkerDirty = !save
        if (save) emit({ type: 'reading-marker-set', marker })
    }
    #clearMarker() {
        if (!this.#marker) return
        this.#marker = null
        this.#narrationMarkerDirty = false
        readingMarker.style.display = 'none'
        emit({ type: 'reading-marker-clear' })
    }
    // show a marker saved in an earlier session,
    // unless it was left on another page, in which case it is no good any more
    restoreMarker(saved) {
        const { column, ratio, section } = saved ?? {}
        const isUsable = isFinite(column) && column >= 0
            && isFinite(ratio) && ratio >= 0 && ratio <= 1
            && (section == null || this.#lastSection == null
                || section === this.#lastSection)
        if (!isUsable) return emit({ type: 'reading-marker-clear' })
        this.#marker = { column, ratio, section: section ?? this.#lastSection }
        this.#showMarker()
    }
    #handleEvents() {
        this.view.addEventListener('relocate', e => {
            const { cfi, section, reason } = e.detail
            // Handle renderer-native page/touch turns and scrolling, not the
            // selection-anchor relocations issued by speech itself.
            if (!this.#narrationMoveDepth && this.#lastCFI !== null && cfi !== this.#lastCFI
                && ['page', 'snap', 'scroll'].includes(reason)) {
                ++this.#selectionNarrationGeneration
                emit({ type: 'manual-navigation' })
            }
            // the reader also relocates without going anywhere, e.g. when re-rendering
            // after a resize, so only a change of position — turning pages —
            // is what makes the marker point at the wrong place
            if (this.#marker && this.#lastCFI !== null && cfi !== this.#lastCFI)
                this.#clearMarker()
            else
                this.#showMarker()
            this.#lastCFI = cfi
            this.#lastSection = section?.current ?? null
            const { heads, feet } = this.view.renderer
            if (heads) {
                const { tocItem } = e.detail
                heads.at(-1).innerText = tocItem?.label ?? ''
                if (heads.length > 1)
                    heads[0].innerText = formatLanguageMap(this.book.metadata.title)
            }
            if (feet) {
                const { pageItem, location: { current, next, total } } = e.detail
                if (pageItem) {
                    // only show page number at the end
                    // because we only have visible range for the spread,
                    // not each column
                    feet.at(-1).innerText = format.page(pageItem.label, this.pageTotal)
                    if (feet.length > 1)
                        feet[0].innerText = format.loc(current + 1, total)
                }
                else {
                    feet[0].innerText = format.loc(current + 1, total)
                    if (feet.length > 1) {
                        const r = 1 - 1 / feet.length
                        const end = Math.floor((1 - r) * current + r * next)
                        feet.at(-1).innerText = format.loc(end + 1, total)
                    }
                }
            }
            emit({ type: 'relocate', ...e.detail })
        })
        this.view.addEventListener('create-overlay', e =>
            emit({ type: 'create-overlay', ...e.detail }))
        this.view.addEventListener('show-annotation', e => {
            const { value, index, range } = e.detail
            const pos = getPosition(range)
            this.#showAnnotation({ index, range, value, pos })
        })
        this.view.addEventListener('draw-annotation', e => {
            const { draw, annotation, doc, range } = e.detail
            const { color } = annotation
            if (['underline', 'squiggly', 'strikethrough'].includes(color)) {
                const { defaultView } = doc
                const node = range.startContainer
                const el = node.nodeType === 1 ? node : node.parentElement
                const { writingMode } = defaultView.getComputedStyle(el)
                draw(Overlayer[color], { writingMode })
            }
            else draw(Overlayer.highlight, { color })
        })
        this.view.addEventListener('external-link', e => {
            e.preventDefault()
            emit({ type: 'external-link', ...e.detail })
        })
        this.view.addEventListener('link', e => {
            ++this.#selectionNarrationGeneration
            emit({ type: 'manual-navigation' })
            this.#footnoteHandler.handle(this.book, e)?.catch(err => {
                console.warn(err)
                this.view.goTo(e.detail.href)
            })
        })
        this.view.addEventListener('load', e => this.#onLoad(e))
        this.view.history.addEventListener('index-change', e => {
            const { canGoBack, canGoForward } = e.target
            emit({ type: 'history-index-change', canGoBack, canGoForward })
        })

        // clicks on the content are handled by the frame itself,
        // so anything reaching this document landed on one of the margins
        this.view.addEventListener('pointerdown', e =>
            (this.#pressPoint = { x: e.clientX, y: e.clientY }))
        document.addEventListener('click', e => {
            if (e.button !== 0 || e.target !== this.view) return
            const { clientX: x, clientY: y } = e
            // don't count the end of a drag, e.g. when selecting text ends in the margin
            const press = this.#pressPoint
            if (!press || Math.hypot(press.x - x, press.y - y) > maxDrag) return
            this.#setMarker(x, y)
        })

        // and clicking the marker itself takes it away
        readingMarker.addEventListener('pointerdown', e =>
            (this.#pressPoint = { x: e.clientX, y: e.clientY }))
        readingMarker.addEventListener('click', e => {
            if (e.button !== 0) return
            // it sits over the margin, so don't let this become a new mark
            e.stopPropagation()
            const press = this.#pressPoint
            if (press && Math.hypot(press.x - e.clientX, press.y - e.clientY) > maxDrag) return
            this.#clearMarker()
        })
    }
    #onLoad(e) {
        const { doc, index } = e.detail
        // the frame was replaced, so the marker has to be drawn again,
        // unless it was left on another page, which can only mean the pages were turned
        if (this.#marker?.section != null && this.#marker.section !== index)
            this.#clearMarker()
        else
            this.#showMarker()
        // clicking the text marks the column it was clicked in as well,
        // but since the click happens in the frame, the coordinates have to be
        // converted to those of this document first
        const toPage = e => {
            const frame = doc.defaultView.frameElement
            if (!frame) return null
            const { left, top } = frame.getBoundingClientRect()
            return { x: left + e.clientX, y: top + e.clientY }
        }
        // NOTE: they have to be in the capture phase, since the selection handler below
        // registers a listener that stops the click from propagating any further
        doc.addEventListener('pointerdown', e => (this.#pressPoint = toPage(e)), true)
        doc.addEventListener('click', e => {
            const point = toPage(e)
            const press = this.#pressPoint
            if (point && press && !getSelectionRange(doc.getSelection())
                && Math.hypot(press.x - point.x, press.y - point.y) <= maxDrag)
                this.#setMarker(point.x, point.y)
        }, true)
        for (const img of doc.querySelectorAll('img'))
            img.addEventListener('dblclick', () => fetch(img.src)
                .then(res => res.blob())
                .then(blob => Promise.all([blobToBase64(blob), blob.type]))
                .then(([base64, mimetype]) =>
                    emit({ type: 'show-image', base64, mimetype }))
                .catch(e => console.error(e)))

        const showSelectedText = () => {
            const sel = doc.getSelection()
            const range = getSelectionRange(sel)
            if (!range) return false
            const pos = getPosition(range)
            const value = this.view.getCFI(index, range)
            const lang = getLang(range.commonAncestorContainer)
            const text = sel.toString()
            this.#showSelection({ index, range, lang, value, pos, text })
            return true
        }
        // A primary touch/pen hold selects a word, then extends to whole
        // words while dragging. Cancel before selection on ordinary swipes,
        // multi-touch or pointer cancellation; do not capture mouse drags.
        let touchSelection
        const cancelTouchSelection = (clear = false) => {
            if (touchSelection?.timeout) clearTimeout(touchSelection.timeout)
            if (clear && touchSelection?.active) doc.getSelection()?.removeAllRanges()
            touchSelection = null
        }
        doc.addEventListener('pointerdown', e => {
            if (!['touch', 'pen'].includes(e.pointerType)) return
            if (e.isPrimary === false) {
                cancelTouchSelection(true)
                return
            }
            cancelTouchSelection()
            if (e.button !== 0 || e.target.closest?.('input, textarea, select, button, [contenteditable="true"]')) return
            const { clientX, clientY, pointerId } = e
            const state = { clientX, clientY, pointerId }
            state.timeout = setTimeout(() => {
                if (touchSelection !== state || !doc.defaultView) return
                const range = selectWordAtPoint(doc, clientX, clientY)
                if (!range) return cancelTouchSelection()
                state.timeout = null
                state.active = true
                state.anchor = range
            }, 500)
            touchSelection = state
        }, { passive: true })
        doc.addEventListener('pointermove', e => {
            if (e.pointerId !== touchSelection?.pointerId) return
            const distance = Math.hypot(e.clientX - touchSelection.clientX,
                e.clientY - touchSelection.clientY)
            if (!touchSelection.active && distance > 8) return cancelTouchSelection()
            if (!touchSelection.active) return
            const range = selectWordAtPoint(doc, e.clientX, e.clientY)
            if (range) selectWordRange(touchSelection.anchor, range)
            else {
                const sel = doc.getSelection()
                sel.removeAllRanges()
                sel.addRange(touchSelection.anchor)
            }
            e.preventDefault()
        }, { passive: false })
        doc.addEventListener('pointercancel', e => {
            if (e.pointerId === touchSelection?.pointerId) cancelTouchSelection(true)
        })
        doc.defaultView?.addEventListener('pagehide', () => cancelTouchSelection())
        // Keep desktop right-click and keyboard context-menu behavior. While
        // a touch hold is underway, let pointerup own the popup exactly once.
        doc.addEventListener('contextmenu', e => {
            if (touchSelection) { e.preventDefault(); return }
            if (!getSelectionRange(doc.getSelection())) return
            e.preventDefault()
            showSelectedText()
        })
        doc.addEventListener('pointerup', e => {
            if (!['touch', 'pen'].includes(e.pointerType)) return
            const wasActive = e.pointerId === touchSelection?.pointerId && touchSelection.active
            if (e.pointerId === touchSelection?.pointerId) cancelTouchSelection()
            if (e.button !== 0 || !getSelectionRange(doc.getSelection())) return
            if (wasActive) e.preventDefault()
            // Suppress only the immediately following compatibility click.
            // Avoid stopImmediatePropagation on pointerup: the paginator
            // also has selection-state bookkeeping attached to that event.
            const suppress = e => { e.preventDefault(); e.stopPropagation() }
            doc.addEventListener('click', suppress, { capture: true, once: true })
            setTimeout(() => doc.removeEventListener('click', suppress, true), 0)
            showSelectedText()
        })
    }
    async copySelection() {
        const docs = this.view.renderer.getContents().map(({ doc }) => doc)
        const focused = docs.find(doc => doc.hasFocus())
        const candidates = focused ? [focused, ...docs.filter(doc => doc !== focused)] : docs
        for (const doc of candidates) {
            const sel = doc.getSelection()
            const range = getSelectionRange(sel)?.cloneRange()
            if (!range) continue
            const text = sel.toString()
            if (!text) continue
            let html
            try { html = await getHTML(range) }
            catch { html = new XMLSerializer().serializeToString(range.cloneContents()) }
            emit({ type: 'selection', action: 'copy', text, html })
            return true
        }
        // Editable inputs in a book do not expose their text via DOM Selection.
        if (focused && /^(INPUT|TEXTAREA)$/.test(focused.activeElement?.tagName))
            return focused.execCommand('copy')
        return false
    }
    #showAnnotation({ index, range, value, pos }) {
        globalThis.showSelection({ type: 'annotation', value, pos })
            .then(action => {
                if (action === 'select')
                    this.#showSelection({ index, range, value, pos })
            })
    }
    async #speakFromSelection(index, range) {
        const generation = ++this.#selectionNarrationGeneration
        const view = this.view
        const renderer = view.renderer
        const owner = range?.startContainer?.ownerDocument
        const selected = renderer.getContents().find(item => item.doc === owner && item.index === index)
        if (!selected || range.endContainer?.ownerDocument !== owner) return
        const cfi = view.getCFI(index, range)
        // Use the same embedded-audio mode as the native narration toolbar.
        // Do not start the hidden synthesizer in a recorded-narration book.
        if (view.mediaOverlay) {
            emit({ type: 'selection', action: 'media-overlay-from-here', cfi })
            return
        }
        // The native speech box initializes TTS again before playback and
        // resume. Select the actual page in a spread first so that following
        // initialization cannot silently switch to the other visible page.
        if (view.isFixedLayout && renderer.index !== index)
            await this.#duringNarrationMove(() => view.goTo(index))
        if (generation !== this.#selectionNarrationGeneration
            || view !== this.view || renderer !== view.renderer
            || (view.isFixedLayout && renderer.index !== index)) return
        const doc = renderer.getContents().find(item => item.index === index)?.doc
        if (!doc) return
        const target = doc === owner ? range : view.resolveCFI(cfi)?.anchor?.(doc)
        if (!target || !await view.initTTS('word', undefined, target)
            || generation !== this.#selectionNarrationGeneration
            || view.tts?.doc !== doc
            || (view.isFixedLayout && renderer.index !== index)
            || !renderer.getContents().some(item => item.doc === doc)) return
        const ssml = view.tts.from(target)
        if (ssml) emit({ type: 'selection', action: 'speak-from-here', ssml })
    }
    #showSelection({ index, range, lang, value, pos, text }) {
        if (!text) {
            const sel = range.startContainer.ownerDocument.getSelection()
            sel.removeAllRanges()
            sel.addRange(range)
            text = sel.toString()
        }
        const content = range.toString()
        const node = range.startContainer
        const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement
        const fontSize = element ? parseFloat(element.ownerDocument.defaultView?.getComputedStyle(element).fontSize) : null
        globalThis.showSelection({ type: 'selection', text, content, lang, value, pos, fontSize }).then(action => {
            switch (action) {
                case 'copy': getHTML(range).then(html =>
                    emit({ type: 'selection', action, text, html }))
                    break
                case 'copy-citation':
                    emit({ type: 'selection', action, text, value,
                        ...this.view.getProgressOf(index, range) })
                    break
                case 'highlight':
                    this.#showAnnotation({ index, range, value, pos })
                    break
                case 'print':
                    this.printRange(range.startContainer.ownerDocument, range)
                    break
                case 'speak-from-here':
                    this.#speakFromSelection(index, range).catch(console.error)
                    break
            }
        })
    }
    printRange(doc, range) {
        const iframe = document.createElement('iframe')
        // NOTE: it needs `allow-scripts` to remove the frame after printing
        // and `allow-modals` to show the print dialog
        iframe.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-modals')
        const css = getCSS(this.style)
        iframe.addEventListener('load', () => {
            const doc = iframe.contentDocument

            const beforeStyle = doc.createElement('style')
            beforeStyle.textContent = css[0]
            doc.head.prepend(beforeStyle)

            const afterStyle = doc.createElement('style')
            afterStyle.textContent = css[1]
            doc.head.append(afterStyle)

            if (range) {
                const frag = range.cloneContents()
                doc.body.replaceChildren()
                doc.body.appendChild(frag)
            }
            iframe.contentWindow.addEventListener('afterprint', () =>
                iframe.remove())
            iframe.contentWindow.print()
        }, { once: true })

        iframe.src = doc.defaultView.frameElement.src
        iframe.style.display = 'none'
        document.body.append(iframe)
    }
    print() {
        this.printRange(this.view.renderer.getContents()[0]?.doc)
    }
    async getCover() {
        try {
            const blob = await this.book.getCover?.()
            return blob ? blobToBase64(blob) : null
        } catch (e) {
            console.warn(e)
            console.warn('Failed to load cover')
            return null
        }
    }

    navigateFootnote([action, distance]) {
        if (!footnoteDialog.open) return
        const view = footnoteDialog.querySelector('foliate-view')
        const renderer = view?.renderer
        if (!renderer?.scrolled || !renderer.getContents().length) return
        const rtl = this.book.dir === 'rtl'
        const direction = action === 'reader.view.prev' ? -1
            : action === 'reader.view.next' ? 1
            : action === 'reader.view.goLeft' ? (rtl ? 1 : -1)
            : action === 'reader.view.goRight' ? (rtl ? -1 : 1) : 0
        // History, chapter jumps, and other background actions remain blocked
        // while the modal is open. At either end, never let a paginator turn
        // into the neighboring book section instead of the extracted note.
        if (!direction) return
        const available = direction > 0 ? renderer.viewSize - renderer.end : renderer.start
        if (available <= (direction > 0 ? 2 : 0)) return
        const amount = Math.min(available, Number.isFinite(distance) && distance > 0
            ? distance : renderer.size * 0.9)
        return direction > 0 ? renderer.next(amount) : renderer.prev(amount)
    }

    // wrap these renderer methods
    // because `FoliateWebView.exec()` can only pass one argument
    scrollBy([x, y]) {
        return this.view.renderer.scrollBy?.(x, y)
    }
    snap([x, y]) {
        return this.view.renderer.snap?.(x, y)
    }
}

globalThis.visualViewport.addEventListener('resize', () =>
    emit({ type: 'pinch-zoom', scale: globalThis.visualViewport.scale }))

const printf = (str, args) => {
    for (const arg of args) str = str.replace('%s', arg)
    return str
}

const open = async (file, Reader) => {
    try {
        const book = await makeBook(file)
        const reader = new Reader(book)
        globalThis.reader = reader
        await reader.init()
        emit({ type: 'book-ready', book, reader })
    }
    catch (e) {
        if (e instanceof NotFoundError)
            emit({ type: 'book-error', id: 'not-found' })
        else if (e instanceof UnsupportedTypeError)
            emit({ type: 'book-error', id: 'unsupported-type' })
        else throw e
    }
}

globalThis.loadFile = () => document.getElementById('file-input').click()

globalThis.init = ({ uiText }) => {
    globalThis.uiText = uiText

    format.loc = (a, b) => printf(uiText.loc, [a, b])
    format.page = (a, b) => b
        ? printf(uiText.page, [a, b])
        : printf(uiText.pageWithoutTotal, [a])

    footnoteDialog.querySelector('[value="close"]').innerText = uiText.close

    document.getElementById('file-input').onchange = e => open(e.target.files[0], Reader)
        .catch(({ message, stack }) => emit({ type: 'book-error', message, stack }))
    globalThis.loadFile()
}

globalThis.initImport = () => {
    const view = document.createElement('foliate-view')
    class Reader {
        constructor(book) {
            this.book = book
            if (book.metadata?.description)
                book.metadata.description = toPangoMarkup(book.metadata.description)
        }
        async init() {
            await view.open(this.book)
        }
        async getCover() {
            try {
                const blob = await this.book.getCover?.()
                return blob ? blobToBase64(blob) : null
            } catch (e) {
                console.warn(e)
                console.warn('Failed to load cover')
                return null
            }
        }
    }
    document.getElementById('file-input').onchange = e => open(e.target.files[0], Reader)
        .catch(({ message, stack }) => emit({ type: 'book-error', message, stack }))
}

emit({ type: 'ready' })
