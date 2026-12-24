import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive} from '../src/drive.js'
import {balance,cashKey,jobs} from '../src/freight.js'
import {buy,loadGarage,garageKey} from '../src/garage.js'
import {readTank,saveTank,togglePump,stepFuel,canFuel,depotFill} from '../src/fuel.js'
import {fuelSites} from '../src/route.js'
import {railKind} from '../src/rails.js'
import {roadWidth} from '../src/contact.js'

function wallet(t,amount){
  const storage=new Map([[cashKey,String(amount)]])
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const local={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))}
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:local})
  t.after(()=>{
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor)
    else delete globalThis.localStorage
  })
  return storage
}
function truck(){
  const s=new Drive()
  s.trafficEnabled=false
  s.upgrades=loadGarage()
  s.reset(0,'drive',jobs[2])
  return s
}

test('Fuel burns at a fixed rate for a given throttle, RPM and attached payload',()=>{
  function burn(throttle,rpm,mass,attached=true){
    const s=truck()
    Object.assign(s,{throttle,rpm,started:true})
    Object.assign(s.trailer,{cargoMass:mass,attached})
    for(let i=0;i<120;i++)stepFuel(s,1/120)
    return 100-s.fuel
  }
  const full=burn(1,2000,30000)
  assert.ok(full>burn(.5,2000,30000))
  assert.ok(full>burn(1,1200,30000))
  assert.ok(full>burn(1,2000,8000))
  assert.equal(burn(1,2000,30000,false),burn(1,2000,0))
  assert.equal(burn(0,1700,0),0)
})

test('Both shoulders are reachable and filling is metered below 2 km/h',t=>{
  wallet(t,100)
  const s=truck()
  for(const d of fuelSites){
    s.d=d;s.fuel=90;s.l=1.8
    assert.equal(canFuel(s),false)
    assert.equal(railKind(d,1),0)
    assert.ok(roadWidth(d,1)>9)
    assert.ok(roadWidth(d+55,1)<5)
    s.l=6.9;s.vel=2/3.6
    assert.equal(canFuel(s),false)
    s.vel=0
    assert.equal(togglePump(s),undefined)
    s.tick({},.5)
    assert.ok(Math.abs(s.fuel-95)<1e-6)
    s.tick({},.6)
    assert.equal(s.fuel,100)
    assert.equal(s.pump,null)
  }
  assert.equal(balance(),90)
})

test('Pumping stops on drive-off, on cancellation, or when the wallet empties',t=>{
  wallet(t,4)
  const s=truck()
  s.d=7000;s.l=6.9;s.fuel=10
  togglePump(s);s.tick({},.2);togglePump(s)
  assert.equal(s.pump,null)
  assert.equal(balance(),3)
  togglePump(s);s.tick({throttle:1})
  assert.equal(s.pump,null)
  assert.equal(balance(),3)
  s.tick({},.5)
  const start=s.fuel
  togglePump(s);s.tick({},1)
  assert.equal(s.pump,null)
  assert.equal(balance(),0)
  assert.ok(s.fuel<=start+6.0001)
  assert.match(depotFill(s),/Insufficient/)
})

test('Empty tank governs road speed until recovery and tank level survives a reload',t=>{
  wallet(t,100)
  const s=truck()
  s.fuel=.001
  s.tick({throttle:1},10)
  assert.equal(s.fuel,0)
  assert.ok(s.kmh>5&&s.kmh<=18.1)
  saveTank(s)
  assert.equal(readTank(),0)
  s.recover()
  assert.equal(s.fuel,25)
  depotFill(s)
  assert.equal(readTank(),100)
  assert.equal(balance(),62)
})

test('Garage purchases survive reset, never double-charge and restore the selected paint',t=>{
  const storage=wallet(t,9000)
  const g=loadGarage()
  assert.equal(truck().horsepower,420)
  assert.equal(buy(g,'engine'),'')
  assert.equal(truck().horsepower,540)
  for(const id of ['engine','air','retarder','cab-0','cab-1','cab-2','cab-3','cab-4'])assert.equal(buy(g,id),'')
  assert.equal(balance(),3800)
  assert.match(buy(g,'air'),/installed/)
  assert.match(buy(g,'engine'),/installed/)
  assert.equal(buy(g,'cab-0'),'')
  assert.equal(balance(),3800)
  const s=truck()
  assert.equal(s.horsepower,750)
  assert.deepEqual(s.tune,{engine:2,air:true,retarder:true,owned:Array(5).fill(true),paint:0})
  s.reset(0,'trial')
  assert.equal(s.tune,null)
  storage.set(garageKey,'{"engine":19,"paint":8,"air":"no"}')
  storage.set(cashKey,'0')
  const empty=loadGarage()
  assert.equal(empty.paint,-1)
  assert.match(buy(empty,'engine'),/Insufficient/)
  assert.equal(empty.engine,0)
  assert.equal(empty.air,false)
})

test('Fitted tunes change loaded acceleration, service response and downhill retarder force',t=>{
  wallet(t,6000)
  const stock=truck()
  const g=loadGarage()
  for(const id of ['engine','engine','air','retarder'])buy(g,id)
  const tuned=truck()
  for(const s of [stock,tuned])s.tick({throttle:1},6)
  assert.ok(tuned.kmh>stock.kmh*1.15)
  for(const s of [stock,tuned]){
    s.reset(0,'drive',jobs[2]);s.d=7000;s.vel=16
    s.tick({brake:1},.06)
  }
  assert.ok(tuned.brake>stock.brake&&tuned.vel<stock.vel)
  for(const s of [stock,tuned]){
    s.reset(0,'drive',jobs[2]);s.d=7000;s.vel=16;s.retarder=3
    s.tick({},1)
  }
  assert.ok(tuned.vel<stock.vel-.3)
})
