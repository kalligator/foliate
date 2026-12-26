        setTimeout(async () => {
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
            const marker = document.getElementById('reading-marker')
            let passes = 0
            const check = (v, name) => { if (!v) throw Error(name); passes++; console.log('MARKER_PASS '+name) }
            try {
                const r = reader.view.renderer
                for (let i=0; i<20 && !r.getContents()[0]?.doc?.body; i++) await wait(100)
                await reader.view.initTTS()
                const tts = reader.view.tts
                let ssml = tts.start()
                await reader.followNarrationStart()
                check(marker.style.display === 'block', 'BEGIN without word marks draws current block')
                const position = () => ({x: marker.getBoundingClientRect().left, y:marker.getBoundingClientRect().top})
                const first = position()
                // Move to next real spoken block; this must work without any SSML marks.
                ssml = tts.next()
                await reader.followNarrationStart()
                check(marker.style.display==='block', 'next unmarked block draws marker')
                const second = position()
                check(first.x!==second.x || first.y!==second.y, 'unmarked block changes physical marker position')
                const marks = [...ssml.matchAll(/<mark name="([^"]+)"/g)].map(m=>m[1])
                const realMark = marks[Math.min(20, marks.length-1)]
                check(Boolean(realMark), 'actual SSML index available')
                await reader.setNarrationMark(realMark)
                check(marker.style.display==='block', 'actual word mark draws marker')
                const rect=tts.getSpeechRange(realMark).getClientRects()[0], frame=tts.doc.defaultView.frameElement.getBoundingClientRect(), mr=marker.getBoundingClientRect()
                const expected = frame.top+(rect.top+rect.bottom)/2
                check(Math.abs(mr.top+mr.height/2-expected) < 10, 'marker points to actual word line')
                reader.stopNarrationTracking()
                check(marker.style.display==='block', 'pause/stop leaves last reading point')
                await r.nextSection(); await wait(200)
                check(marker.style.display==='none', 'manual section turn clears old reading point')
                console.log('MARKER_COMPLETE '+passes)
            } catch(e) { console.error('MARKER_FAILED '+String(e.stack??e)) }
        }, 1400)
