import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Drive} from '../src/drive.js'
import {bay,tractorZone,tractorInside,jobs} from '../src/freight.js'
import {CHUNK,LENGTH,heading,roadPoint,terrainHeight,yard} from '../src/route.js'
import {roadData} from '../src/road.js'
import {yardPaving} from '../src/loading-bay.js'
import {Crinale} from '../src/crinale.js'
import {scatter,STRIDE} from '../src/scatter.js'

const origin=roadPoint(LENGTH),c=Math.cos(heading(LENGTH)),sn=Math.sin(heading(LENGTH))
function local(x,z){
  x-=origin.x;z-=origin.z
  return [x*c+z*sn,x*sn-z*c]
}

test('The paved terminal joins the crowned road and clears the streamed and distant terrain',()=>{
  const deck=yardPaving()
  const {inner,outer,entry,start,end,edge,y}=yard
  assert.ok(y>1&&bay.l-bay.width/2>inner&&tractorZone.l-bay.l>20)
  for(let i=0;i<deck.pos.length;i+=3){
    const [l,d]=deck.uv.slice(i/3*2,i/3*2+2)
    assert.equal(terrainHeight(d,l),y-.5)
    if(l>=inner)assert.equal(deck.pos[i+1],y)
    if(l===edge)assert.deepEqual(deck.pos.slice(i,i+3),roadPoint(d,l,-.00117*l*l).toArray())
  }
  // Bound each triangle in the finish tangent frame. Include both ends
  // of any crossing edge, even when its root sits outside the pavement.
  function check(position,index){
    let covered=0
    for(let i=0;i<index.length;i+=3){
      const tri=[index[i],index[i+1],index[i+2]].map(j=>j*3)
      const points=tri.map(j=>local(position[j],position[j+2]))
      // The skyline also bridges the two verges under the highway.
      // Its cross-road strip ends at l=4.54, inside the asphalt seam.
      if(points.some(([x])=>x<0))continue
      if(points.every(([x])=>x<edge-.1)||points.every(([x])=>x>outer+.2))continue
      if(points.every(([,d])=>d<entry-LENGTH-.4)||points.every(([,d])=>d>end-LENGTH+.4))continue
      if(points.every(([x])=>x>yard.flare+.2)&&points.every(([,d])=>d<start-LENGTH-.4))continue
      for(const j of tri)assert.ok(position[j+1]<=y-.5+1e-5,JSON.stringify(points))
      covered++
    }
    return covered
  }
  for(let base=8880;base<=8960;base+=CHUNK){
    const {packet}=roadData(base).find(t=>t.name==='hill')
    assert.ok(check(packet.position,packet.index)>0)
  }
  const data=readFileSync(new URL('../public/models/crinale.bin',import.meta.url))
  const {geometry}=new Crinale({terrainReach:{}},new Int16Array(data.buffer,data.byteOffset,data.length/2))
  assert.ok(check(geometry.attributes.position.array,geometry.index.array)>0)
  for(let index=110;index<=114;index++){
    const records=scatter(index)
    for(let i=0;i<records.length;i+=STRIDE){
      const [x,d]=local(records[i+12],records[i+14])
      assert.ok(x<3||x>outer+7||d<entry-LENGTH-7||d>end-LENGTH+7,'Scenery in terminal at '+[x,d])
    }
  }
})

test('Drive off the highway, reverse, disconnect and cross to the opposite slot without contact',()=>{
  const s=new Drive()
  s.reset(0,'drive',jobs[0])
  s.d=yard.entry-6
  s.sector=3
  const drive=(until,control)=>{
    for(let i=0;i<6000&&!until();i++)s.tick(control())
    assert.ok(until(),'Stalled at '+[s.d,s.l,s.yaw])
    assert.equal(s.contact,null)
  }
  const move=(turn=0)=>({turn,throttle:s.vel<2.6?1:0})
  const stop=()=>{drive(()=>s.vel<=.04,()=>({hand:1}));s.tick({},1)}
  drive(()=>s.d>=yard.entry+1,()=>move())
  drive(()=>s.yaw>=.52,()=>move(.55))
  drive(()=>s.l>=bay.l-1.3,()=>move())
  drive(()=>s.yaw<=.03,()=>move(-.55))
  drive(()=>s.d>=bay.d+6,()=>move((bay.l-s.l)*.07-s.yaw*1.4))
  stop()
  assert.ok(!s.finished&&s.trailer.attached)
  drive(()=>s.contract.longitudinal<.66,()=>({brake:1}))
  s.tick({},2)
  assert.ok(s.contract.aligned)
  assert.equal(s.ride.shoulder,0)
  assert.equal(s.toggleTrailer(),undefined)
  const pin=s.trailer.parked.position.clone()
  drive(()=>s.yaw>=1.32,()=>move(1))
  drive(()=>s.l>=tractorZone.l-2.6,()=>move())
  drive(()=>s.yaw<=.03,()=>move(-1))
  stop()
  assert.ok(tractorInside(s)&&!s.finished)
  s.toggleIgnition()
  s.tick()
  assert.ok(s.finished&&!s.engineOn)
  assert.deepEqual(s.trailer.parked.position,pin)
})

test('The fence separates the road from the yard except at the two-way apron',()=>{
  const s=new Drive()
  s.reset(0,'drive',jobs[0])
  s.sector=3
  s.d=LENGTH;s.l=2;s.yaw=.25;s.vel=5
  s.tick({throttle:1},2)
  assert.ok(s.contact&&!s.contact.traffic&&s.l<yard.edge)
  s.recover()
  assert.equal(s.d,bay.crawl)
  assert.ok(s.l<yard.edge&&!s.vel)
  // Leave through the flared opening with the trailer following behind.
  s.d=yard.entry+22;s.l=13;s.yaw=-2.65
  for(let i=0;i<3000&&s.l>2;i++)s.tick({throttle:s.vel<2.6?1:0})
  assert.ok(s.l<=2&&s.d>yard.entry)
  assert.equal(s.contact,null)
})

