        setTimeout(async () => {
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
            const r = reader.view.renderer
            const measure = label => {
                const content = r.getContents()[0]
                const doc = content?.doc
                const frame = doc?.defaultView?.frameElement
                const root = doc?.documentElement
                const f = frame?.getBoundingClientRect()
                const de = root?.getBoundingClientRect()
                const point = {label, index:content?.index, size:r.size, start:r.start, pages:r.pages, page:r.page,
                    frameWidth:f?.width, rootWidth:de?.width, frameHeight:f?.height, rootHeight:de?.height,
                    bodyWidth:doc?.body?.getBoundingClientRect().width, dpr:window.devicePixelRatio,
                    rootDpr:doc?.defaultView?.devicePixelRatio, scale:window.visualViewport?.scale,
                    columnWidth:root && doc.defaultView.getComputedStyle(root).columnWidth}
                const container = frame?.parentElement?.parentElement?.getBoundingClientRect()
                let textClips = 0, visibleLines = 0
                if (container && doc?.body) {
                    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
                    for (let node; (node = walker.nextNode());) {
                        if (!node.nodeValue.trim()) continue
                        const range = doc.createRange()
                        range.selectNodeContents(node)
                        for (const rect of range.getClientRects()) {
                            const left = f.left + rect.left, right = f.left + rect.right
                            if (right <= container.left + 2 || left >= container.right - 2) continue
                            visibleLines++
                            if (left < container.left - 2 || right > container.right + 2) textClips++
                        }
                    }
                }
                point.visibleLines = visibleLines
                point.clippedLines = textClips
                console.log('PAGINATION_METRIC ' + JSON.stringify(point))
            }
            try {
                for (let i=0; i<20 && !r.getContents()[0]?.doc?.body; i++) await wait(100)
                measure('initial')
                for(let i=0; i<7; i++) { await r.next(); await wait(180); measure('next-'+i) }
                await r.nextSection(); await wait(500); measure('chapter-2')
                for(let i=0; i<4; i++) { await r.next(); await wait(180); measure('chapter-2-next-'+i) }
                await r.nextSection(); await wait(500); measure('chapter-3')
                await r.prevSection(); await wait(500); measure('back-chapter')
                r.setAttribute('max-column-count', '3')
                await wait(600); measure('three-columns')
                r.setAttribute('max-column-count', '2')
                await wait(600); measure('two-columns-restored')
                reader.view.style.width = '78%'
                await wait(600); measure('narrower')
                reader.view.style.width = '100%'
                await wait(600); measure('wider')
                console.log('PAGINATION_COMPLETE')
            } catch(e) { console.error('PAGINATION_FAILED '+String(e.stack??e)) }
        }, 1400)
