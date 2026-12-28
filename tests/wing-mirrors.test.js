import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,LinearFilter,PerspectiveCamera,Vector3} from 'three'
import {mirrorTrailer,wingMirror} from '../src/wing-mirrors.js'
import {PalmView} from '../src/palm-view.js'
import {palmSite} from '../src/palms.js'
import {Renderer} from '../src/renderer.js'
import {profiles} from '../src/fidelity.js'
import {resolutionPlan,nextScale} from '../src/driving-resolution.js'
import {LENGTH} from '../src/route.js'

test('Wing glass uses the correct inboard edge, FOV and aspect on a banked turn',()=>{
  const cab=new Group()
  cab.position.set(145,47,-5001)
  cab.rotation.set(.067,1.08,.047,'YXZ')
  cab.updateMatrixWorld()
  for(const side of [-1,1]){
    const wing=wingMirror(side)
    wing.follow(cab)
    const {camera,target}=wing
    assert.deepEqual([target.width,target.height],[256,512])
    assert(!camera.layers.isEnabled(2)&&camera.layers.isEnabled(5)&&camera.layers.isEnabled(10))
    assert.equal(target.texture.minFilter,LinearFilter)
    assert.equal(target.texture.magFilter,LinearFilter)
    assert.equal(target.texture.generateMipmaps,false)
    for(const lower of [false,true]){
      const crop=wing.crop(lower)
      assert(crop.x<0&&crop.y>0)
      assert(crop.z+crop.x>=0&&crop.z-crop.x<=1&&crop.w-crop.y>=0&&crop.w+crop.y<=1)
      const aspect=-crop.x*camera.aspect/crop.y
      assert(Math.abs(aspect-.239/(lower?.176:.45))<1e-8)
      const panel=new Vector3(side*1.24,1.48,1.27).applyMatrix4(cab.matrixWorld).project(camera)
      const x=((panel.x+1)*.5-crop.z)/crop.x
      assert(Math.abs(x)<1&&x*side<0)
    }
    target.dispose()
  }
  const trailer=mirrorTrailer({})
  assert(trailer.layers.isEnabled(10)&&!trailer.layers.isEnabled(2))
  assert(trailer.geometry.index.count/3<700)
})

test('Palm tiles instance the original sites and select lower detail for reflections and distant views',()=>{
  const stage=new Group()
  const palms=new PalmView(stage)
  let sites=0
  for(let d=0;d<LENGTH;d+=16)if(palmSite(d))sites++
  assert(sites>0)
  assert.equal(stage.children.reduce((n,m)=>n+m.count,0),sites)
  for(const {mesh,start,full,low} of palms.tiles){
    assert(mesh.isInstancedMesh&&mesh.frustumCulled)
    assert(low.index.count<full.index.count)
    palms.select(start,140,900,false)
    assert(mesh.visible&&mesh.geometry===full)
    palms.select(start,140,6,true)
    assert(mesh.visible&&mesh.geometry===low)
    palms.select(start-500,140,900,false)
    assert(mesh.visible&&mesh.geometry===low)
    palms.select(0,140,900,false)
    assert(!mesh.visible)
  }
})

test('High-DPI presentation and scene buffers cap at 1.25x without limiting photo export',t=>{
  const previous=globalThis.window
  globalThis.window={devicePixelRatio:3}
  t.after(()=>{if(previous===undefined)delete globalThis.window
    else globalThis.window=previous})
  const sizes={},record=key=>(w,h)=>{sizes[key]=[w,h]}
  const host={canvas:{clientWidth:800,clientHeight:480},camera:new PerspectiveCamera(),
    u:{planarRoad:{}},r:{getPixelRatio:()=>sizes.ratio,setPixelRatio:d=>{sizes.ratio=d},
      setSize:(w,h)=>{sizes.out=[w*sizes.ratio,h*sizes.ratio]}},mainTarget:{setSize:record('main')},mirrorTex:{setSize:record('wet')},
    cockpit:{wings:[{target:{setSize:record('wing')}}]},optics:{resize(){}},
    adaptive:false,scale:1.17,view:profiles.at(-1),mirrorScale:.4}
  Renderer.prototype.resize.call(host)
  assert.deepEqual(sizes.out,[1000,600])
  assert.deepEqual(sizes.main,sizes.out)
  assert.equal(sizes.ratio,1.25)
  assert.deepEqual(sizes.wing,[256,512])
  Renderer.prototype.resize.call(host,800*480*4)
  assert.deepEqual(sizes.out,[1600,960])
  assert.deepEqual(sizes.wing,[256,512])
  for(const [index,width,height] of [[1,128,256],[2,256,384],[3,256,512]]){
    host.view=profiles[index]
    host.mirrorScale=host.view.mirror
    Renderer.prototype.resize.call(host)
    assert.deepEqual(sizes.wing,[width,height])
    assert.equal(host.u.planarRoad.value,index!==1)
  }
})

test('Mobile presets render at full 1.5x, with a 95% floor even on large touch screens',async t=>{
  const previous=globalThis.window
  globalThis.window={devicePixelRatio:3,innerWidth:390}
  t.after(()=>{if(previous===undefined)delete globalThis.window
    else globalThis.window=previous})
  const phone=await import('../src/fidelity.js?phone')
  const sizes={},record=key=>(w,h)=>{sizes[key]=[w,h]}
  const host={handheld:true,canvas:{clientWidth:1200,clientHeight:800},camera:new PerspectiveCamera(),
    u:{planarRoad:{}},r:{getPixelRatio:()=>sizes.ratio,setPixelRatio:d=>{sizes.ratio=d},
      setSize:(w,h)=>{sizes.out=[w*sizes.ratio,h*sizes.ratio]}},mainTarget:{setSize:record('main')},
    mirrorTex:{setSize:record('wet')},cockpit:{wings:[{target:{setSize:record('wing')}}]},
    optics:{resize(){}},adaptive:true}
  assert.equal(phone.profiles[phone.defaultQuality].label,'Mobile Performance')
  for(const [index,view] of phone.profiles.entries()){
    const plan=resolutionPlan(view,1200,800,1.5)
    assert.deepEqual(plan,{floor:.95,initial:1,maxScale:1})
    assert.equal(nextScale(1,plan,{seconds:1,steady:28},60,50),.95)
    assert.equal(nextScale(.95,plan,{seconds:1,steady:60},60,6),1)
    assert.equal(view.forest,250)
    for(const [input,parked,dynamic,expected] of [
      [1,false,true,1],[.3,false,true,.95],[.3,true,true,1],[.3,false,false,1]
    ]){
      const budget=phone.pixelBudget(index,input,parked,dynamic)
      assert.equal(budget.scale,expected)
      Object.assign(host,budget,{adaptive:budget.driving})
      Renderer.prototype.resize.call(host)
      assert.equal(sizes.ratio,1.5)
      assert.deepEqual(sizes.main,[1800*expected,1200*expected])
      assert.deepEqual(sizes.out,sizes.main)
      assert.deepEqual(sizes.wing,[128,256])
      assert(sizes.wet[0]<=1200&&sizes.wet[1]<=800)
    }
  }
})
