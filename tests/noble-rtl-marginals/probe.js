        setTimeout(async () => {
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
            const r = reader.view.renderer
            const measure = label => {
                const doc = r.getContents()[0]?.doc
                const dir = doc.defaultView.getComputedStyle(doc.documentElement).direction
                const get = el => ({text:el.innerText, x:el.getBoundingClientRect().x, w:el.getBoundingClientRect().width, direction:getComputedStyle(el.parentElement.parentElement).direction})
                const m = {label,dir,bookDir:r.bookDir,head:r.heads.map(get),foot:r.feet.map(get),page:r.page,location:reader.view.lastLocation?.cfi}
                console.log('MARGINAL_METRIC '+JSON.stringify(m))
            }
            try {
                for(let i=0;i<5;i++){measure('spread-'+i);await r.next();await wait(300)}
                await r.nextSection();await wait(500);measure('chapter-2')
                r.setAttribute('max-column-count','1');await wait(500);measure('one')
                r.setAttribute('max-column-count','2');await wait(500);measure('two-restored')
                console.log('MARGINAL_COMPLETE')
            } catch(e) {console.error('MARGINAL_FAILED '+String(e.stack??e))}
        }, 1400)
