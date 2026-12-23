import test from 'node:test'
import assert from 'node:assert/strict'
import {biomeAt,biomeWeights} from '../src/biomes.js'
import {Drive,TICK} from '../src/drive.js'
import {LENGTH,CHUNK,roadPoint,grade,curve,sections,stageAt,bridges,tunnels,towns,ranges} from '../src/route.js'
import {LightRig} from '../src/light.js'
import {climate} from '../src/climate.js'
import {scatter,STRIDE} from '../src/scatter.js'
import {railKind,RailHistory,STONE,TIMBER} from '../src/rails.js'
import {palmSite} from '../src/palms.js'
import {freightPort} from '../src/harbor.js'

test('Biome labels change on the exact station in either direction and blends span 250 m',()=>{
  assert.equal(LENGTH,9000)
  assert.equal(biomeAt(LENGTH),3)
  assert.equal(biomeAt(-1),0)
  for(const [i,d] of [2250,4500,6750].entries()){
    assert.equal(biomeAt(d),i+1)
    assert.equal(biomeAt(d-.01),i)
    const w=x=>Object.values(biomeWeights(x))
    assert.equal(w(d-125)[i],1)
    assert.equal(w(d+125)[i+1],1)
    assert.equal(w(d)[i],.5)
    assert.equal(w(d)[i+1],.5)
    let prev=0
    for(let x=d-125;x<=d+125;x++){
      const a=w(x)
      assert.equal(a.reduce((p,q)=>p+q),1)
      assert(a[i+1]>=prev&&a[i+1]-prev<=.006)
      prev=a[i+1]
    }
  }
})

test('Fog and lighting stay continuous through every region in each weather mode',()=>{
  const rig=new LightRig({})
  for(const mode of [0,1,2,3])for(const style of ['journey','sunset','afternoon']){
    rig.weather=mode
    rig.style=style
    for(const d of [2250,4500,6750]){
      let previous
      for(let at=d-251;at<=d+251;at++){
        rig.update(at,0)
        const u=rig.u
        const values=[...u.mist.value,...u.keyLight.value,...u.bounce.value,u.forest.value,u.seaGate.value]
        if(previous)values.forEach((v,i)=>assert(Math.abs(v-previous[i])<.012))
        previous=values
        assert.equal(u.rain.value,climate({},mode,at).rain)
      }
    }
  }
})

test('Forest, canyon and coast select distinct species, rail materials and safe palm sites',()=>{
  const trees=d=>{
    const counts=[0,0,0,0,0]
    let autumn=0
    for(let k=0;k<4;k++){
      const chunk=scatter(Math.floor(d/CHUNK)+k)
      for(let j=0;j<chunk.length;j+=STRIDE){
        const id=chunk[j+19]
        if(id>4)continue
        counts[id]++
        if(chunk[j+16]>1.6*chunk[j+17])autumn++
      }
    }
    return {counts,autumn,total:counts.reduce((a,b)=>a+b)}
  }
  const pass=trees(240),forest=trees(3200),valley=trees(4640)
  assert(forest.total>pass.total*2&&forest.autumn>10&&forest.counts[3]>10)
  assert(valley.counts[4]>valley.total*.5)
  assert.equal(railKind(940,-1),STONE)
  assert.equal(new RailHistory().strike(940,-1,8,30),false)
  for(const s of [-1,1])assert.equal(railKind(3200,s),TIMBER)
  let count=0
  for(let d=0;d<=LENGTH;d+=16)if(palmSite(d)){
    count++
    assert(d>6625&&d<8880)
    assert(!ranges(d,bridges,24)&&!ranges(d,tunnels,18)&&!ranges(d,towns,10))
  }
  assert(count>42)
})

test('The freight yard appears on the water reflection layer beside the last crossing',()=>{
  const port=freightPort()
  assert.equal(port.layers.mask,1<<6)
  port.geometry.computeBoundingBox()
  const bounds=port.geometry.boundingBox
  assert(bounds.min.y<0&&bounds.max.y>60)
  assert(port.geometry.attributes.position.array.every(Number.isFinite))
  assert(port.geometry.index.count/3<20000)
})

test('The surveyed centreline runs for 9 km and the loaded truck finishes in 6–8 minutes',()=>{
  let length=0
  for(let d=0;d<LENGTH;d++){
    length+=roadPoint(d).distanceTo(roadPoint(d+1))
    assert(Math.abs(grade(d))<.13)
    assert(Math.abs(curve(d))<.02)
    assert.equal(stageAt(d),biomeAt(d))
  }
  assert(Math.abs(length-9000)<.001)
  const events=[]
  const truck=new Drive(kind=>events.push(kind))
  truck.weather=0
  truck.reset()
  truck.toggleCruise()
  for(let i=0;i<480/TICK&&!truck.finished;i++)truck.tick()
  assert(truck.finished)
  assert.equal(truck.d,LENGTH)
  assert(!events.includes('impact'))
  assert.equal(truck.sectorTimes.length,sections.length)
  assert(truck.runTime>=360&&truck.runTime<=480)
})
