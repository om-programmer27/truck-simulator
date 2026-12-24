import {jobs,balance,cash} from './freight.js'
import {brand,icon} from './icons.js'
import {offers,engines} from './garage.js'
import {fillPrice} from './fuel.js'

export function garagePanel(g,notice,fuel){
  const funds=balance()
  const rows=offers(g).map(item=>{
    const price=item.installed?'Fitted':item.price?cash(item.price):'Apply'
    const swatch=item.color?'<i style="--cab:'+item.color+'"></i>':''
    const detail=item.detail?'<small>'+item.detail+'</small>':''
    return '<button class="row part" data-action="fit-'+item.id+'" data-fitted="'+item.installed+
      '" data-afford="'+(funds>=item.price)+'">'+swatch+'<span>'+item.name+detail+'</span><b>'+price+'</b></button>'
  })
  return `<section class="manifest workshopPanel" role="dialog" aria-modal="true" aria-labelledby="shopTitle">
    <header>${brand}<span>Balance <b>${cash(funds)}</b></span></header>
    <div class="routeStamp">Truck upgrades &nbsp; / &nbsp; ${engines[g.engine]} HP${g.engine===2?' V8':''}</div>
    <h1 id="shopTitle">Garage</h1>
    <p role="status">${notice||'Select a part to buy and fit it for solo drives.'}</p>
    <nav>${rows.slice(0,3).join('')}
    ${fuel==null?'':'<button class="row part" data-action="topUp"><span>Fuel · '+Math.ceil(fuel)+'%</span><b>'+(fuel===100?'Full':'Fill tank · '+cash(fillPrice(fuel)))+'</b></button>'}</nav>
    <div class="routeStamp">Cab paint</div>
    <div class="cabColors">${rows.slice(3).join('')}</div>
    <footer><button class="row skipJob" data-action="back">${icon('left',14)} Back to contracts</button>
    <span>↑ ↓ &nbsp; Choose &nbsp; · &nbsp; Enter &nbsp; Fit</span></footer>
  </section>`
}

const symbols=[
  '<path d="m9 11 13-6 13 6v16l-13 7-13-7zm0 0 13 7 13-7m-13 7v16M16 8l13 7v6M2 17h4m-6 6h6"/>',
  '<circle cx="12" cy="26" r="6"/><circle cx="25" cy="26" r="6"/><circle cx="18.5" cy="15" r="6"/><path d="m8 21 7-5m0-6 7-5a6 6 0 0 1 10 6v3a6 6 0 0 1 4 10l-7 6M11 26h2m11 0h2m-8-11h1"/>',
  '<circle cx="20" cy="20" r="16"/><circle cx="20" cy="20" r="4"/>'+
    Array.from({length:8},(_,i)=>'<path transform="rotate('+i*45+' 20 20)" d="M20 16q-4-6-1-12"/>').join('')
]
function choice(job,i){
  return `<button class="row offer" data-action="haul-${i}">
    <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">${symbols[i]}</svg>
    <span><b>${job.name}</b><small>${job.kg.toLocaleString('en-US')} kg · ${job.detail}</small></span>
    <strong>${cash(job.base)}</strong>${icon('arrow',16)}
  </button>`
}
function score(c){
  const r=c.receipt
  const lines=[['Base Pay',r.base],['Cargo Condition Bonus',r.condition],['Precision Parking Bonus',r.precision],['Total Cash Earned',r.total]]
  return `<p>${c.job.name} · ${Math.round(c.integrity)}% integrity</p>
    <dl>${lines.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+cash(value)+'</dd></div>').join('')}</dl>
    ${r.saved?'':'<p>Storage unavailable. Earnings could not be saved.</p>'}
    <button class="row nextJob" data-action="contracts">Take next contract ${icon('arrow',18)}</button>`
}
export function freightPanel(delivery,paused){
  return `<section class="manifest" role="dialog" aria-modal="true" aria-labelledby="freightTitle">
    <header>${brand}<span>Balance <b>${cash(balance())}</b></span></header>
    <div class="routeStamp">${delivery?'Porto Stella &nbsp; / &nbsp; Bay 01':'Passo Sera &nbsp; / &nbsp; 9 km &nbsp; / &nbsp; Porto Stella'}</div>
    <h1 id="freightTitle">${delivery?'Delivery complete':'Freight contracts'}</h1>
    ${delivery?score(delivery):`
      <p>${paused?'Choose a job to restart from the pass.':'Choose a load to start. Earn extra for condition and parking.'}</p>
      <nav>${jobs.map(choice).join('')}</nav>
      <footer><button class="row skipJob" data-action="upgrades">${icon('tune',14)} GARAGE</button>
      <button class="row skipJob" data-action="${paused?'back':'freeNow'}">${paused?'Back to pause':'Free drive'} ${icon('arrow',14)}</button>
      <span>↑ ↓ &nbsp; Choose &nbsp; · &nbsp; Enter &nbsp; Start</span></footer>`}
  </section>`
}
