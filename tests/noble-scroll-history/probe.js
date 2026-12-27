        const stage = GLib.getenv('SCROLL_TEST_STAGE')
        const snap = async label => {
            await utils.wait(450)
            const m = await this._view.webView.eval(`(() => {
                const r=reader.view.renderer, doc=r.getContents()[0]?.doc, f=doc.defaultView.frameElement,
                  frame=f.getBoundingClientRect(), container=f.parentElement.parentElement.getBoundingClientRect(), root=doc.documentElement.getBoundingClientRect()
                let clips=0, lines=0, images=0, visibleImages=0
                const walker=doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
                for(let n; n=walker.nextNode();){ if(!n.nodeValue.trim())continue; let range=doc.createRange();range.selectNodeContents(n)
                  for(let rect of range.getClientRects()){let l=frame.left+rect.left,rr=frame.left+rect.right,t=frame.top+rect.top,b=frame.top+rect.bottom;if(rr<=container.left+2||l>=container.right-2||b<=container.top+2||t>=container.bottom-2)continue; lines++; if(l<container.left-2||rr>container.right+2)clips++}
                }
                for(let img of doc.images){if(img.naturalWidth)images++;let x=img.getBoundingClientRect();if(frame.top+x.bottom>container.top&&frame.top+x.top<container.bottom&&frame.left+x.right>container.left&&frame.left+x.left<container.right){visibleImages++;if(frame.left+x.left<container.left-2||frame.left+x.right>container.right+2)clips++}}
                return {scrolled:r.scrolled,index:r.getContents()[0]?.index,cfi:reader.view.lastLocation?.cfi,width:container.width,frameWidth:frame.width,rootWidth:root.width,clips,lines,images,visibleImages,scroll:r.start}
            })()`)
            console.log('SCROLL_METRIC '+label+' '+JSON.stringify(m))
            if(m.clips || !(m.lines||m.visibleImages) || m.images!==2 || (m.scrolled && m.frameWidth>m.width+2.5))throw Error('geometry '+label)
            return m
        }
        try {
            await utils.wait(1000)
            if(stage==='initial') {
                await snap('initial-page')
                await this._view.goTo(1); await snap('page-go-1')
                await this._view.goTo(2); await snap('page-go-2')
                await this._view.webView.eval(' (reader.view.history.back(), true)'); await snap('page-history-back')
                await this._view.webView.eval(' (reader.view.history.forward(), true)'); await snap('page-history-forward')
                this._view.viewSettings.scrolled = true
                await utils.wait(600)
                await snap('scroll-switch')
                await this._view.goTo(0); await snap('scroll-go-0')
                await this._view.goTo(1); await snap('scroll-go-1')
                await this._view.webView.eval(' (reader.view.history.back(), true)'); await snap('scroll-history-back')
                await this._view.webView.eval(' (reader.view.history.forward(), true)'); await snap('scroll-history-forward')
                await this._view.next(); await this._view.next(); await snap('scroll-before-close')
            } else {
                const m=await snap('scroll-restored')
                if(!m.scrolled || m.index!==1)throw Error('restoration mismatch')
                await this._view.next(); await snap('scroll-next-reopened')
                await this._view.goTo(2); await snap('scroll-next-chapter')
                await this._view.webView.eval(' (reader.view.history.back(), true)'); await snap('scroll-back-reopened')
            }
            console.log('SCROLL_COMPLETE')
        } catch(e) {console.error('SCROLL_FAILED '+String(e.stack??e))}
        this.root.close()
