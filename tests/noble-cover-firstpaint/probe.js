        {
            const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)), r=reader.view.renderer
            let sampling=true,label='initial',serial=0,frames=[],seen=new Set()
            const measure=()=>{
                const content=r.getContents()[0],doc=content?.doc,frame=doc?.defaultView?.frameElement
                if(!frame||!doc.body)return null
                const f=frame.getBoundingClientRect(),root=doc.documentElement,de=root.getBoundingClientRect(),container=frame.parentElement?.parentElement?.getBoundingClientRect()
                if(!container||getComputedStyle(frame).visibility!=='visible'||f.width<1||f.height<1)return null
                let visible=0,clips=0;const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT)
                for(let node;(node=walker.nextNode());){if(!node.nodeValue.trim())continue;const range=doc.createRange();range.selectNodeContents(node);for(const rect of range.getClientRects()){const l=f.left+rect.left,rr=f.left+rect.right;if(rr<=container.left+2||l>=container.right-2)continue;visible++;if(l<container.left-2||rr>container.right+2)clips++}}
                if(doc.title==='COVER'||!visible)return null
                const point={label,serial,index:content.index,title:doc.title,visible,clips,rootWidth:de.width,frameWidth:f.width,rootHeight:de.height,frameHeight:f.height,size:r.size,start:r.start,rootFont:doc.defaultView.getComputedStyle(doc.body).fontSize,first:!seen.has(serial)}
                seen.add(serial);return point
            }
            const sample=()=>{if(!sampling)return;try{const m=measure();if(m){frames.push(m);if(m.first)console.log('FIRSTPAINT_FIRST '+JSON.stringify(m))}}catch(e){console.error('FIRSTPAINT_FAILED '+String(e));sampling=false}requestAnimationFrame(sample)}
            requestAnimationFrame(sample)
            ;(async()=>{
                try{
                    for(let i=0;i<60&&r.getContents()[0]?.doc?.title!=='COVER';i++)await wait(100)
                    if(r.getContents()[0]?.doc?.title!=='COVER')await reader.view.goTo(0)
                    await wait(300);if(r.getContents()[0]?.doc?.title!=='COVER')throw Error('cover not reached')
                    for(let i=0;i<6;i++){
                        serial=i+1;label='cover-to-text-'+i;await reader.view.goTo(1);await wait(330)
                        if(r.getContents()[0]?.doc?.title!=='ALPHA CHAPTER')throw Error('chapter not reached')
                        if(!seen.has(serial))throw Error('no visible first frame')
                        label='return-cover-'+i;await reader.view.goTo(0);await wait(240)
                        if(r.getContents()[0]?.doc?.title!=='COVER')throw Error('cover return failed')
                    }
                    sampling=false;console.log('FIRSTPAINT_COMPLETE '+JSON.stringify(frames.filter(m=>m.title==='ALPHA CHAPTER'&&m.label.startsWith('cover-to-text'))))
                }catch(e){sampling=false;console.error('FIRSTPAINT_FAILED '+String(e.stack??e))}
            })()
        }
