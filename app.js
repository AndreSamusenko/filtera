const $=id=>document.getElementById(id);
const make=$('make'),model=$('model'),engine=$('engine'),results=$('results'),detail=$('detail'),status=$('status');
let catalog=[],revision=0;
const names=new Map();
const brandText=$('brandText');
function addBrands(rows){
 for(const [id,name] of rows){
 const key=name.toUpperCase();
 if(names.has(key)&&names.get(key)!==id)names.set(key+' · '+id.replace(/^0+/,''),id);
 else names.set(key,id);
 }
 $('brandList').replaceChildren(...[...names.keys()].sort().map(name=>new Option(name)));
}
brandText.oninput=()=>{
 const term=brandText.value.trim().toUpperCase();
 const exact=names.get(term);
 const matches=exact||!term?[]:[...names].filter(([name])=>name.includes(term));
 make.value=exact||(matches.length===1?matches[0][1]:'');
 make.onchange();
 if(term&&!make.value)status.textContent='Выберите марку из подсказок.';
};
const byKey=new Map();
const groups=[['oil','Масляные',r=>r.startsWith('Масляный фильтр')],['air','Воздушные',r=>r.startsWith('Воздушный фильтр')&&!r.includes('салона')],['fuel','Топливные',r=>r==='Топливный фильтр'],['cabin','Салонные',r=>r.includes('салона')]];
const norm=s=>s.toUpperCase().replace(/[^A-ZА-Я0-9]/g,'');
function options(select,label,rows=[]){
 select.replaceChildren(new Option(label,''));
 for(const [id,name] of rows)select.add(new Option(name,id));
 select.disabled=!rows.length;
}
function clear(){revision++;results.replaceChildren();status.replaceChildren()}
async function read(url){
 const response=await fetch(url);
 if(!response.ok)throw Error();
 return response.json();
}
function unavailable(){
 status.textContent='Не удалось получить данные. ';
 const retry=document.createElement('button');retry.textContent='Повторить';retry.onclick=()=>{if(engine.value)$('search').requestSubmit();else if(model.value)model.onchange();else if(make.value)make.onchange();else if(brandText.value)brandText.oninput();else location.reload()};status.append(retry,' · ');
 const link=document.createElement('a');link.href='https://filtron.eu/ru/catalog.html';link.textContent='Открыть FILTRON';link.style.textDecoration='underline';status.append(link);
}
function render(container,rows){
 container.replaceChildren();
 const count=document.createElement('p');count.className='summary';count.textContent=rows.length?'Найдено позиций: '+rows.length:'Совпадений нет.';container.append(count);
 let next=0;
 const more=document.createElement('button');more.className='more';more.textContent='Показать ещё';
 function append(){
 more.remove();
 for(const [part,family,key] of rows.slice(next,next+40)){
 const row=document.createElement('div');row.className='row';
 const label=document.createElement('span');label.textContent=family;
 const link=document.createElement('a');link.href='https://filtron.eu/ru/catalog/search-results/product.html/'+key+'.html';link.textContent=part;link.target='_blank';link.rel='noopener';
 row.append(label,link);container.append(row);
 }
 next+=40;if(next<rows.length)container.append(more);
 }
 more.onclick=append;append();
}
function browse(name,rows){
 const title=document.createElement('h2');title.textContent=name;
 const filter=document.createElement('input');filter.type='search';filter.placeholder='Поиск по артикулу или типу';filter.setAttribute('aria-label',filter.placeholder);
 const list=document.createElement('div');filter.oninput=()=>render(list,rows.filter(r=>norm(r[0]+' '+r[1]).includes(norm(filter.value))));
 $('inside').replaceChildren(title,filter,list);filter.oninput();detail.showModal();
}
let selectedModels=[];
function variants(){return selectedModels.find(row=>row[0]===model.value)?.[2]||[]}
const shards=new Map();
async function brandModels(id){
 const shard=Number(id)%16;
 if(!shards.has(shard)){
 const promise=(async()=>{
 const response=await fetch('data/vehicles-'+shard+'.gz');
 if(!response.ok)throw Error('Ошибка загрузки моделей');
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes[0]!==0x1f||bytes[1]!==0x8b)return JSON.parse(new TextDecoder().decode(bytes));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).json();
 })().catch(err=>{shards.delete(shard);throw err});
 shards.set(shard,promise);
 }
 return (await shards.get(shard))[id]||[];
}
make.onchange=async()=>{
 clear();const ticket=revision;selectedModels=[];
 options(model,'Выберите модель');options(engine,'Выберите двигатель');
 if(!make.value)return;
 status.textContent='Загрузка моделей…';
 try{
 const rows=await brandModels(make.value);
 if(ticket!==revision)return;
 selectedModels=rows;options(model,'Выберите модель',rows);status.textContent='';
 }catch{if(ticket===revision)unavailable()}
};
model.onchange=()=>{
 clear();options(engine,'Выберите двигатель',variants());
};
engine.onchange=clear;
function mode(byCode){
 clear();$('bycar').setAttribute('aria-pressed',String(!byCode));$('bycode').setAttribute('aria-pressed',String(byCode));
 [brandText,model,engine].forEach(s=>{s.parentElement.hidden=byCode;s.required=!byCode});
 $('codeLabel').hidden=!byCode;$('code').required=byCode;
 if(byCode)$('code').focus();else if(model.value&&!engine.options[1])model.onchange();else if(make.value&&!model.options[1])make.onchange();
}
$('bycar').onclick=()=>mode(false);$('bycode').onclick=()=>mode(true);
$('search').onsubmit=async e=>{
 e.preventDefault();clear();
 if(!$('codeLabel').hidden){const q=norm($('code').value);render(results,q?catalog.filter(r=>norm(r[0]).includes(q)):[]);return}
 if(!engine.value){status.textContent='Выберите марку, модель и двигатель.';return}
 const keys=variants().find(row=>row[0]===engine.value)?.[2]||[];
 render(results,keys.map(k=>byKey.get(k)).filter(Boolean));
};
$('all').onclick=()=>browse('Все фильтры',catalog);
document.querySelector('.close').onclick=()=>detail.close();
detail.onclick=e=>{if(e.target===detail)detail.close()};
try{
 const [rows,brands]=await Promise.all([read('catalog.json'),read('brands.json')]);
 catalog=rows.sort((a,b)=>a[0].localeCompare(b[0],'ru',{numeric:true}));for(const row of catalog)byKey.set(row[2],row);
 addBrands(brands);
 for(const [img,name,match] of groups){
 const card=document.createElement('button');card.className='card';card.innerHTML='<img alt="" src="'+img+'.png"><strong>'+name+' фильтры</strong>';
 card.onclick=()=>browse(name+' фильтры',catalog.filter(r=>match(r[1])));document.querySelector('.cards').append(card);
 }
}catch{unavailable()}
