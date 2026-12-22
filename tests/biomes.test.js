import test from 'node:test'
import assert from 'node:assert/strict'
import {biomeAt,biomeWeights} from '../src/biomes.js'
import {LENGTH,CHUNK,bridges,tunnels,towns,ranges} from '../src/route.js'
import {LightRig} from '../src/light.js'
import {climate} from '../src/climate.js'
import {scatter,STRIDE} from '../src/scatter.js'
import {railKind,RailHistory,STONE,TIMBER} from '../src/rails.js'
import {palmSite} from '../src/palms.js'
import {freightPort} from '../src/harbor.js'

test('Biome labels change on the exact station in either direction and blends span 500 m',()=>{
  assert.equal(LENGTH,24000)
  assert.equal(biomeAt(LENGTH),3)
  assert.equal(biomeAt(-1),0)
  for(const [i,d] of [6000,13000,19000].entries()){
    assert.equal(biomeAt(d),i+1)
    assert.equal(biomeAt(d-.01),i)
    const w=x=>Object.values(biomeWeights(x))
    assert.equal(w(d-250)[i],1)
    assert.equal(w(d+250)[i+1],1)
    assert.equal(w(d)[i],.5)
    assert.equal(w(d)[i+1],.5)
    let prev=0
    for(let x=d-250;x<=d+250;x++){
      const a=w(x)
      assert.equal(a.reduce((p,q)=>p+q),1)
      assert(a[i+1]>=prev&&a[i+1]-prev<=.003)
      prev=a[i+1]
    }
  }
})

test('Fog and lighting stay continuous through every region in each weather mode',()=>{
  const rig=new LightRig({})
  for(const mode of [0,1,2,3])for(const style of ['journey','sunset','afternoon']){
    rig.weather=mode
    rig.style=style
    for(const d of [6000,13000,19000]){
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
  const pass=trees(240),forest=trees(6400),valley=trees(13440)
  assert(forest.total>pass.total*2&&forest.autumn>10&&forest.counts[3]>10)
  assert(valley.counts[4]>valley.total*.5)
  assert.equal(railKind(300,-1),STONE)
  assert.equal(new RailHistory().strike(300,-1,8,30),false)
  for(const s of [-1,1])assert.equal(railKind(6400,s),TIMBER)
  let count=0
  for(let d=0;d<=LENGTH;d+=16)if(palmSite(d)){
    count++
    assert(d>18750&&d<23880)
    assert(!ranges(d,bridges,24)&&!ranges(d,tunnels,18)&&!ranges(d,towns,10))
  }
  assert(count>80)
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
