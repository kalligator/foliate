const log=[];const make=(language,definition,partOfSpeech='noun')=>({language,partOfSpeech,definitions:[{definition,examples:['original example']}]})
globalThis.fetch=async url=>{log.push(url);const word=decodeURIComponent(url.split('/definition/')[1]);const reply=(obj,ok=true)=>({ok,json:async()=>obj});if(word==='a/b?#')return reply({en:[make('English','word literal')]});if(word==='一')return reply({ja:[make('Japanese','JP only')],other:[make('Okinawan','OK only')]});if(word==='test')return reply({en:[make('English','EN only')],other:[make('Ladin','Ladin only'),make('Norwegian Bokmål','Bokmal only'),make('Norwegian Nynorsk','Nynorsk only'),make('Old French','Old French only')]});if(word==='TEST')return reply({},false);if(word==='unsafe')return reply({en:[make('English','<b>Safe bold</b><img src="https://invalid.example/track" onerror="window.wasInjected=true"><script>window.wasInjected=true<\/script><a href="javascript:window.wasInjected=true">bad link</a><a href="/wiki/test#Norwegian_Bokm%C3%A5l"><em>good nested link</em></a>')]});if(word==='slow'){await new Promise(r=>setTimeout(r,350));return reply({en:[make('English','STALE old')]})};if(word==='fast')return reply({en:[make('English','LATEST good')]});return reply({broken:'invalid'})}
const msg={footer:'From <a id="link">Wiktionary</a>',error:'No Definitions Found',errorAction:'Search on Wiktionary'}
const getState=()=>document.body.dataset.state
const run=async(text,lang)=>{globalThis.init({msg,text,lang});await new Promise(r=>setTimeout(r,70));return document.querySelector('main').innerText}
globalThis.runDictionaryRegression=async()=>{const checks={}
checks.direct=(await run('test','en')).includes('EN only')&&!document.querySelector('main').innerText.includes('Ladin only')
checks.other=(await run('test','nb')).includes('Bokmal only')&&!document.querySelector('main').innerText.includes('Nynorsk only')&&!document.querySelector('main').innerText.includes('Ladin only')
checks.cjk=(await run('一','zh')).includes('No Definitions Found')&&!document.querySelector('main').innerText.includes('JP only')&&getState()==='error'
checks.ja=(await run('一','ja')).includes('JP only')
checks.lower=(await run('TEST','nn')).includes('Nynorsk only')&&!document.querySelector('main').innerText.includes('Bokmal only')
checks.encoding=(await run('a/b?#','en')).includes('word literal')&&log.at(-1).endsWith('a%2Fb%3F%23')
await run('unsafe','en');const main=document.querySelector('main');checks.safe=!!main.querySelector('b')&&!main.querySelector('img,script,iframe,[onerror]')&&!main.querySelector('a[href^="javascript:"]')&&!window.wasInjected
main.querySelector('a[href^="/wiki/test"] em').click();await new Promise(r=>setTimeout(r,70));checks.link=main.innerText.includes('Bokmal only')&&!main.innerText.includes('Nynorsk only')
globalThis.init({msg,text:'slow',lang:'en'});globalThis.init({msg,text:'fast',lang:'en'});await new Promise(r=>setTimeout(r,430));checks.stale=main.innerText.includes('LATEST good')&&!main.innerText.includes('STALE old')
checks.malformed=(await run('missing','en')).includes('No Definitions Found')
return checks}
