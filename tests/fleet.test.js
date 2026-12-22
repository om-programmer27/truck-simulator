import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {roadTypes,roadType,fetchFleet,fleetKey} from '../src/fleet.js'
import {resetTraffic,updateTraffic} from '../src/traffic.js'
import {buildRoadFleet} from '../src/road-fleet.js'
import {vehicleData} from '../src/motor.js'

test('both seeded road streams contain only everyday vehicles and about 20% box trucks',()=>{
  const counts=[new Map(),new Map()]
  for(let d=0;d<23100;d+=43){
    const a={},b={}
    resetTraffic(a,d);resetTraffic(b,d)
    assert.deepEqual(a.traffic,b.traffic)
    for(const t of a.traffic){
      const type=roadType(t),count=counts[Number(t.sign>0)]
      assert.equal(type.id,t.id)
      assert(fleetKey(t)>=3)
      assert.match(t.tint,/^#[0-9a-f]{6}$/)
      assert(t.desired<=(type.heavy?16.9:22.3))
      count.set(type,(count.get(type)??0)+1)
    }
  }
  for(const count of counts){
    const total=[...count.values()].reduce((a,b)=>a+b)
    for(const type of roadTypes){
      const share=count.get(type)/total
      assert(share>.16&&share<.24,type.label+' '+share)
    }
  }
})

test('road bodies match axle spacing, wheel radii, bumpers and working lamp tags',async()=>{
  const original=globalThis.fetch
  globalThis.fetch=async path=>new Response(await readFile(new URL('../public/'+path,import.meta.url)))
  let models
  try{models=await fetchFleet(vehicleData)}
  finally{globalThis.fetch=original}
  for(const m of buildRoadFleet(models)){
    const type=roadType(m)
    assert.equal(m.label,type.label)
    assert(m.lite&&Math.abs(m.rear-m.front-type.wb)<.01)
    m.wheel.computeBoundingBox()
    assert(Math.abs(m.wheel.boundingBox.max.y-m.radius)<.002)
    m.body.computeBoundingBox()
    const {min,max}=m.body.boundingBox
    assert(Math.abs(min.z+type.nose)<.03&&Math.abs(max.z-type.tail)<.03)
    const {position,finish}=m.body.attributes
    assert(position.array.every(Number.isFinite))
    for(const side of [-1,1]){
      const tags=new Set()
      for(let i=0;i<position.count;i++){
        if(position.getX(i)*side<.32)continue
        const tag=finish.getX(i)
        if(position.getZ(i)*(tag===10?-1:1)>1.4)tags.add(tag)
      }
      for(const tag of [8,9,10])assert(tags.has(tag),type.label+' missing lamp '+tag)
    }
    assert((m.body.index.count+4*m.wheel.index.count)/3<16000)
  }
})

test('ambient vehicles track both lanes through bends at bounded acceleration',()=>{
  const s={d:7500,l:1.4,vel:0,yaw:0,trafficEnabled:true,time:0}
  resetTraffic(s,s.d)
  for(let i=0;i<1200;i++){
    s.time+=1/60
    const before=new Map(s.traffic.map(t=>[t,t.speed]))
    updateTraffic(s,1/60)
    for(const t of s.traffic){
      assert(roadType(t)&&t.l*t.sign>1.45&&t.l*t.sign<3.1)
      if(before.has(t))assert((t.speed-before.get(t))*60<=(roadType(t).heavy?1.27:2.55))
    }
  }
})
