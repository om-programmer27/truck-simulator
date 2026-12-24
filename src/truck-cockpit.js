import {wingMirror} from './wing-mirrors.js'
import {selectorPose} from './shifter.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clamp,heading} from './route.js'
import {createTruckDisplays} from './truck-displays.js'
import {makeTruckWipers,bladeSpec,screen} from './truck-wipers.js'

const PI=Math.PI
const driverX=-.55,eyeY=2.695,eyeZ=-2.167

// Colour in display space, then surface type (resin, satin metal, hide, backlit).
const rubber=[0x0f1418,0],resin=[0x24292f,0],charcoal=[0x343a3e,2],leather=[0x23272a,2]
const trim=[0x414952,0],silver=[0x929da5,1],chrome=[0xbcc4cc,1],graphite=[0x444b53,1]
const amber=[0xffbc60,3],white=[0xcddce2,3],red=[0xd43b2c,0],blue=[0x1c425c,0]

function cabinMaterial(u){
  // The world pass has its own lighting and exposure. Share its environment
  // probe and write the same opaque, vehicle-relative motion tag as the dials.
  return new T.ShaderMaterial({
    name:'Cabin finishes',
    uniforms:{probe:u.probe,sun:u.sun,keyLight:u.keyLight,bounce:u.bounce,under:u.under},
    vertexShader:/*glsl*/`
      attribute vec4 finish;
      varying vec4 surface;
      varying vec3 N,ray,local;
      void main(){
        surface=finish;
        N=mat3(modelMatrix)*normal;
        local=position;
        ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:/*glsl*/`
      uniform samplerCube probe;
      uniform vec3 sun,keyLight,bounce;
      uniform float under;
      varying vec4 surface;
      varying vec3 N,ray,local;
      void main(){
        vec3 n=normalize(N),v=-normalize(ray);
        vec3 r=reflect(-v,n);
        float sky=.5+.5*n.y;
        float fresnel=pow(1.-clamp(dot(n,v),0.,1.),3.);
        vec3 ambient=vec3(.33)+bounce*(.45+1.2*sky);
        vec3 direct=keyLight*max(0.,dot(n,sun))*.42;
        vec3 light=mix(ambient+direct,vec3(.30,.31,.34)+sky*.32,under);
        vec3 col=surface.rgb*light;
        if(surface.a>2.5)col=surface.rgb;
        else if(surface.a>.5&&surface.a<1.5){
          vec3 env=textureLod(probe,r,3.2).rgb;
          col=col*.44+surface.rgb*env*.69+.14*fresnel;
          col+=keyLight*.36*pow(max(0.,dot(r,sun)),30.)*(1.-under);
        }else{
          float grain=fract(52.982*fract(dot(floor(local*910.),vec3(.067,.014,.043))));
          col+=vec3(.74,.85,1.)*(.098*fresnel+.068*pow(sky,8.))*(1.-under*.75);
          if(surface.a>1.5)col+=(grain-.5)*.035;
        }
        gl_FragColor=vec4(col,.04);
      }
    `
  })
}

// Merge the controls, seams and trim on each rigid assembly into one draw.
function fittings(parent,material,name){
  const pieces=[]
  function part(g,finish,x,y,z,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed()
    g.deleteAttribute('uv')
    g.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x,y,z)
    const [rgb,kind]=finish
    const colors=new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*4),4)
    for(let i=0;i<colors.count;i++)
      colors.setXYZW(i,(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255,kind)
    g.setAttribute('finish',colors)
    pieces.push(g)
  }
  function box(f,w,h,d,x,y,z,radius=0,rx=0,ry=0,rz=0){
    const g=radius?new RoundedBoxGeometry(w,h,d,1,radius):new T.BoxGeometry(w,h,d)
    part(g,f,x,y,z,rx,ry,rz)
  }
  function dial(f,r,d,x,y,z){
    part(new T.CylinderGeometry(r,r,d,24),f,x,y,z,PI/2)
  }
  function hoop(f,r,t,x,y,z){
    part(new T.TorusGeometry(r,t,10,48),f,x,y,z)
  }
  function build(){
    const obj=new T.Mesh(mergeGeometries(pieces),material)
    obj.name=name
    parent.add(obj)
    return obj
  }
  return {box,dial,hoop,part,build}
}

function group(parent,x,y,z,rx=0,ry=0){
  const pivot=new T.Group()
  pivot.position.set(x,y,z)
  pivot.rotation.set(rx,ry,0,'YXZ')
  parent.add(pivot)
  return pivot
}

function panel(parent,material,width,height,z=0){
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),material)
  mesh.position.z=z
  parent.add(mesh)
  return mesh
}

const rimRadius=.242
const wheelLimit=2.5*PI

// Grip anchors stay in wheel space. Sleeves and the shift reach use cabin space.
function driverArms(root,material,steeringWheel,selector){
  const rig=group(root,0,0,0),column=steeringWheel.parent
  rig.name='Driver arms'
  const fabric=[0x1b2633,2],hide=[0x262c33,2],panel=[0x39434e,2],piping=[0x668aa3,0]
  const up=new T.Vector3(0,1,0)
  const target=new T.Vector3(),wrist=new T.Vector3(),delta=new T.Vector3()
  const wheelToCab=new T.Matrix4()
  const wheelRotation=new T.Quaternion()
  const shoulder=new T.Vector3(),pole=new T.Vector3()
  const upperLength=.35,foreLength=.305
  function arm(side){
    const anchor=new T.Vector3(side*rimRadius,0,0)
    const hand=group(steeringWheel,anchor.x,0,0)
    hand.name=side>0?'Right glove':'Left glove'
    const palm=fittings(hand,material,'Glove and thumb')
    palm.box(hide,.083,.104,.051,side*.024,0,.038,.022)
    palm.box(hide,.056,.08,.012,side*.027,.003,.062,.006)
    for(let i=0;i<4;i++){
      const y=.034-i*.021
      palm.box(panel,.032,.018,.015,side*.037,y,.066,.007,0,side*.14,-side*.17)
    }
    palm.box(panel,.017,.064,.011,side*.008,0,.066,.005,0,0,side*.11)
    palm.box(hide,.035,.078,.034,-side*.019,.026,.033,.016,0,0,side*.54)
    palm.box(rubber,.032,.041,.030,-side*.036,.054,.022,.014,-.55)
    palm.box(piping,.004,.065,.004,side*.018,.002,.071,.002,0,0,side*.11)
    palm.build()
    const fingers=fittings(hand,material,'Curled fingers')
    for(let i=0;i<4;i++){
      const y=.035-.023*i,len=i===3?.045:.056
      fingers.box(hide,.029,.022,len,0,y,-.018,.010)
      fingers.box(panel,.028,.019,.024,side*.004,y,.003,.008)
      fingers.box(rubber,.054,.021,.023,-side*.016,y,-len+.014,.01,0,side*.15)
    }
    const curl=fingers.build()
    curl.position.set(side*.036,0,.019)
    const cloth=fittings(rig,material,'Jacket sleeve')
    cloth.part(new T.CylinderGeometry(.052,.079,1,10),fabric,0,.5,0)
    cloth.part(new T.CylinderGeometry(.055,.06,.13,10),rubber,0,.92,0)
    cloth.part(new T.CylinderGeometry(.058,.058,.018,10),piping,0,.87,0)
    cloth.part(new T.CylinderGeometry(.063,.064,.05,10),fabric,0,.8,0)
    const sleeve=cloth.build()
    const jacket=fittings(rig,material,side>0?'Right upper arm':'Left upper arm')
    jacket.part(new T.CylinderGeometry(.076,.09,upperLength,10),fabric,0,upperLength/2,0)
    jacket.part(new T.SphereGeometry(.078,10,7),fabric,0,upperLength,0)
    jacket.part(new T.CylinderGeometry(.081,.083,.021,10),hide,0,upperLength-.07,0)
    const upper=jacket.build()
    sleeve.scale.y=foreLength
    return (reach,visible)=>{
      hand.visible=visible
      if(reach>0){
        // Recompute the live rim endpoint even while the lever is held.
        if(hand.parent!==rig)rig.add(hand)
        hand.position.copy(anchor).applyMatrix4(wheelToCab)
        hand.quaternion.copy(wheelRotation)
        target.set(-.016,.042,-.023).applyQuaternion(selector.rotation).add(selector.grip)
        hand.position.lerp(target,reach)
        const arc=4*reach*(1-reach)
        hand.position.y+=.072*arc
        hand.position.z+=.108*arc
        hand.quaternion.slerp(selector.rotation,reach)
        curl.rotation.y=-.88*arc-.36*reach
      }else if(hand.parent!==steeringWheel){
        steeringWheel.add(hand)
        hand.position.copy(anchor)
        hand.quaternion.identity()
        curl.rotation.y=0
      }
      if(!visible)return
      wrist.set(side*.025,-.027,.061).applyQuaternion(hand.quaternion).add(hand.position)
      if(hand.parent===steeringWheel)wrist.applyMatrix4(wheelToCab)
      // Two fixed-length bones. Project the outward/downward bend direction
      // onto the circle of possible elbows between shoulder and wrist.
      shoulder.set(driverX+side*.208+.125*reach,2.425-.045*reach,-2.127-.128*reach)
      delta.subVectors(wrist,shoulder)
      const distance=delta.length()
      delta.normalize()
      // Let the shoulder follow a long reach, retaining a slight elbow bend.
      const span=Math.min(distance,upperLength+foreLength-.026)
      shoulder.addScaledVector(delta,distance-span)
      const along=(upperLength**2-foreLength**2+span**2)/(2*span)
      const bend=Math.sqrt(Math.max(0,upperLength**2-along**2))
      pole.set(side*(.48+.28*reach),-1,.36)
      pole.addScaledVector(delta,-pole.dot(delta)).normalize()
      sleeve.position.copy(shoulder).addScaledVector(delta,along).addScaledVector(pole,bend)
      upper.position.copy(shoulder)
      upper.quaternion.setFromUnitVectors(up,delta.subVectors(sleeve.position,shoulder).normalize())
      delta.subVectors(wrist,sleeve.position)
      sleeve.quaternion.setFromUnitVectors(up,delta.normalize())
    }
  }
  const left=arm(-1),right=arm(1)
  return (reach,visible)=>{
    rig.visible=visible
    column.updateMatrix()
    steeringWheel.updateMatrix()
    wheelToCab.multiplyMatrices(column.matrix,steeringWheel.matrix)
    wheelRotation.setFromRotationMatrix(wheelToCab)
    left(0,visible)
    right(visible?reach:0,visible)
  }
}

function steering(root,material){
  const column=group(root,driverX,2.322,-2.722,-.60)
  const steeringWheel=group(column,0,0,0)
  steeringWheel.name='steeringWheel'
  const wheel=fittings(steeringWheel,material,'Four-spoke wheel')
  const {box,hoop,dial}=wheel
  hoop(leather,rimRadius,.020,0,0,0)
  hoop(graphite,.227,.0024,0,0,.012)
  for(const side of [-1,1]){
    // Angled thumb pads, lower fork and brushed inserts.
    box(leather,.201,.066,.040,.14*side,.001,0,.016,0,0,.09*side)
    box(silver,.157,.010,.009,.138*side,-.028,.018,.004,0,0,.09*side)
    box(leather,.048,.184,.034,.102*side,-.122,-.004,.014,0,0,.49*side)
    box(silver,.015,.157,.008,.102*side,-.123,.013,.005,0,0,.49*side)
    box(rubber,.093,.047,.011,.145*side,.002,.02,.005)
    for(let j=-1;j<=1;j++){
      const x=.145*side+j*.029
      for(const k of [-1,1]){
        box(trim,.026,.018,.006,x,.002+.0105*k,.026,.002)
        box(j?white:amber,.012,.002,.002,x,.002+.0105*k,.030)
        if(k>0&&j===0)box(amber,.002,.010,.002,x,.0125,.030)
      }
    }
    box(leather,.035,.076,.044,side*.222,.052,0,.016,0,0,.21*side)
  }
  box(graphite,.207,.147,.044,0,-.014,.006,.021)
  box(leather,.199,.141,.036,0,-.012,.021,.017)
  // The diagonal shoulder runs behind the flush blue and chrome medallion.
  box(silver,.105,.006,.003,0,-.01,.040,0,0,0,.67)
  dial(rubber,.035,.003,0,-.01,.042)
  hoop(chrome,.032,.003,0,-.01,.044)
  box(blue,.060,.014,.004,0,-.01,.045,.002)
  box(silver,.031,.002,.001,0,-.01,.048)
  wheel.build()

  const stock=fittings(column,material,'Steering column')
  stock.dial(rubber,.062,.33,0,-.003,-.182)
  stock.build()
  const stalkL=fittings(column,material,'Indicator stalk')
  stalkL.box(resin,.263,.022,.025,-.148,0,0,.008)
  stalkL.box(leather,.091,.038,.042,-.247,0,0,.01)
  stalkL.box(silver,.006,.039,.043,-.241,0,0)
  const indicator=stalkL.build()
  indicator.position.z=-.107
  const stalk=fittings(column,material,'Retarder stalk')
  stalk.box(graphite,.274,.023,.023,.139,0,0,.006)
  stalk.box(resin,.099,.043,.046,.253,0,0,.013)
  stalk.box(silver,.008,.045,.047,.245,0,0,.003)
  stalk.box(amber,.014,.004,.002,.278,0,.024)
  const retarder=stalk.build()
  retarder.position.z=-.099
  return {steeringWheel,retarder,indicator}
}

function vent(box,x,y,z,w=.094){
  box(graphite,w+.014,.148,.043,x,y,z,.013)
  box(rubber,w,.136,.017,x,y,z+.021,.008)
  for(let i=-3;i<=3;i++)box(trim,w-.004,.008,.016,x,y+.017*i,z+.030,0,-.22)
  box(silver,.038,.012,.015,x,y,z+.042,.004)
}

function dashboard(root,material,displays){
  const dash=fittings(root,material,'Wraparound dash')
  const {box}=dash
  box(resin,2.42,.65,.758,0,1.642,-3.21,.068)
  box(charcoal,2.38,.18,.381,0,2.054,-3.448,.042)
  box(charcoal,.805,.221,.387,-.703,2.011,-3.192,.039)
  box(charcoal,.862,.208,.514,.758,2.014,-3.158,.042)
  for(const s of [-1,1]){
    box(rubber,.63,.009,.057,s*.618,2.144,-3.521,.004)
    for(let j=-1;j<=1;j++)box(trim,.604,.003,.004,s*.618,2.15,-3.521+.014*j)
  }
  box(graphite,.884,.042,.051,.741,2.031,-2.906,.014)
  box(silver,.876,.008,.023,.741,2.043,-2.877)
  box(resin,.746,.183,.026,.757,1.901,-2.87,.012)
  box(rubber,.142,.032,.027,.749,1.952,-2.853,.012)
  vent(box,.993,2.077,-2.886,.121)
  dash.build()

  const left=group(root,-.963,2.14,-3.018,-.37,.34)
  const wing=fittings(left,material,'Driver air vent')
  wing.box(resin,.263,.396,.256,0,-.063,-.107,.031)
  vent(wing.box,0,.046,.022,.154)
  wing.dial(silver,.046,.018,0,-.108,.032)
  wing.dial(rubber,.041,.023,0,-.108,.044)
  wing.box(amber,.005,.017,.002,0,-.081,.056)
  wing.build()

  const cluster=group(root,driverX,2.241,-3.18,-.42)
  const cowl=fittings(cluster,material,'Instrument binnacle')
  cowl.box(leather,.598,.276,.271,0,-.02,-.143,.040)
  cowl.box(graphite,.527,.195,.033,0,0,-.012,.016)
  cowl.box(rubber,.514,.183,.021,0,0,0,.01)
  cowl.box(charcoal,.575,.025,.128,0,.104,-.006,.012)
  cowl.box(silver,.481,.004,.009,0,-.084,.010)
  cowl.build()
  panel(cluster,displays.cluster,.472,.1475,.011)

  const center=group(root,.086,2.166,-3.080,-.382,-.538)
  const stack=fittings(center,material,'Navigation and climate controls')
  stack.box(charcoal,.641,.55,.228,0,-.092,-.119,.036)
  stack.box(graphite,.614,.51,.045,0,-.092,-.021,.02)
  stack.box(resin,.601,.502,.023,0,-.092,-.002,.011)
  stack.box(rubber,.369,.235,.019,0,0,.015,.009)
  const screenPanel=panel(center,displays.navigation,.340,.2125,.025)
  for(const s of [-1,1]){
    vent(stack.box,.241*s,.025,.015,.077)
    stack.dial(silver,.029,.016,.243*s,-.093,.024)
    stack.dial(rubber,.024,.019,.243*s,-.093,.038)
    stack.box(white,.005,.008,.002,.243*s,-.08,.048)
    stack.box(silver,.006,.444,.01,.301*s,-.084,.005)
  }
  for(let j=-4;j<=4;j++){
    const x=.051*j
    stack.box(j?rubber:red,.046,.041,.021,x,-.162,.017,.005)
    if(j)stack.box(j%3?white:amber,.016,.003,.002,x,-.163,.028)
  }
  for(let k=0;k<3;k++){
    const a=k*2*PI/3
    stack.box(white,.021,.002,.002,.006*Math.sin(a),-.162-.006*Math.cos(a),.029,0,0,0,a)
  }
  for(let j=-1;j<=1;j++){
    stack.dial(rubber,.053,.025,.134*j,-.257,.018)
    stack.dial(silver,.049,.022,.134*j,-.257,.033)
    stack.dial(resin,.043,.031,.134*j,-.257,.044)
    stack.box(amber,.006,.018,.002,.134*j,-.227,.06)
  }
  stack.build()
  return screenPanel
}

// Driver-facing I-Shift pod on the inboard edge of the passenger dash.
// The lower gaiter stays on the console. Its collar pivots with the shaft.
function gearSelector(root,material,displays){
  const pod=group(root,.354,2.082,-2.843,0,-.84)
  pod.name='I-Shift mount'
  const base=fittings(pod,material,'I-Shift console')
  base.box(charcoal,.253,.29,.248,0,-.117,-.019,.034)
  base.box(graphite,.244,.034,.234,0,.017,-.012,.016)
  base.box(silver,.214,.012,.20,0,.036,0,.006)
  base.box(rubber,.204,.015,.19,0,.04,0,.007)
  for(let i=0;i<3;i++){
    base.box(leather,.178-i*.026,.016,.168-i*.024,0,.054+i*.011,0,.007)
  }
  base.box(graphite,.10,.034,.011,0,-.02,.106,.005)
  base.box(blue,.093,.027,.012,0,-.02,.108,.004)
  base.box(chrome,.058,.002,.002,0,-.02,.115)
  base.build()

  const arm=group(pod,0,.078,0)
  arm.name='I-Shift lever'
  const shaft=fittings(arm,material,'Selector stem')
  shaft.box(leather,.102,.038,.092,0,.004,0,.018)
  shaft.box(graphite,.053,.137,.046,0,.05,0,.012)
  shaft.box(silver,.038,.112,.012,0,.05,.02,.005)
  shaft.box(rubber,.066,.06,.061,0,.102,0,.013)
  shaft.box(chrome,.071,.01,.065,0,.114,0,.005)
  shaft.build()

  // Cant the grip back toward the driver's eye so the readout remains
  // legible with the lever pulled into the rear row.
  const head=group(arm,0,.116,0,-.26)
  const lever=fittings(head,material,'Selector grip')
  lever.box(leather,.119,.128,.101,0,.060,0,.031)
  lever.box(graphite,.121,.096,.087,0,.069,.009,.024)
  lever.box(chrome,.11,.083,.037,0,.074,.039,.017)
  lever.box(resin,.103,.076,.037,0,.074,.042,.015)
  lever.box(rubber,.093,.062,.016,0,.074,.054,.007)
  lever.box(rubber,.032,.084,.033,-.059,.056,.032,.009)
  lever.box(graphite,.022,.071,.005,-.061,.056,.049,.002)
  lever.box(silver,.006,.046,.005,.05,.066,.052,.002)
  lever.build()
  const face=panel(head,displays.selector,.081,.051,.063)
  face.position.y=.074
  const faceCenter=face.position.clone().applyQuaternion(head.quaternion).add(head.position)
  const thumb=fittings(head,material,'High / low thumb switch')
  thumb.box(trim,.032,.032,.024,0,0,0,.006)
  for(let i=-1;i<=1;i++)thumb.box(i?silver:amber,.025,i?.003:.005,.004,0,i*.008,.012)
  const splitter=thumb.build()
  const grip=new T.Vector3(),rotation=new T.Quaternion()
  return {grip,rotation,update(p){
    arm.rotation.set(.36*p.y,0,-.245*p.x,'ZXY')
    splitter.position.set(-.061,.038+.036*p.split,.052)
    const range=p.manual&&Number(p.active)>0?(p.split>=.5?'H':'L'):''
    displays.showGate(p.active+range)
    // Photo mode focuses the moving grip in cabin-local coordinates.
    rotation.copy(pod.quaternion).multiply(arm.quaternion).multiply(head.quaternion)
    grip.copy(faceCenter).applyQuaternion(arm.quaternion).add(arm.position)
      .applyQuaternion(pod.quaternion).add(pod.position)
  }}
}

function surround(root,material){
  const body=fittings(root,material,'Door cards, headliner and overhead console')
  const {box}=body
  for(const side of [-1,1]){
    box(resin,.14,1.34,.142,side*1.133,2.615,-3.479,.034,.285,0,side*.024)
    box(rubber,.023,1.324,.09,side*1.063,2.623,-3.498,.009,.285,0,side*.024)
    box(trim,.057,1.15,.061,side*1.12,2.619,-3.405,.020,.285,0,side*.024)
    box(leather,.137,.931,2.31,side*1.177,1.693,-2.408,.055)
    box(charcoal,.12,.09,2.089,side*1.132,2.115,-2.344,.04)
    box(silver,.026,.019,1.139,side*1.102,2.048,-2.536,.008)
    box(resin,.267,.14,.88,side*1.114,1.912,-2.40,.046)
    box(graphite,.143,.018,.32,side*1.068,1.984,-2.592,.009)
    for(let i=0;i<3;i++)box(rubber,.092,.026,.072,side*1.068,1.992,-2.685+i*.097,.006)
    box(resin,.174,1.682,.543,side*1.158,2.488,-1.535,.046)
  }
  box(resin,2.405,.14,2.16,0,3.332,-2.358,.04)
  box(charcoal,2.334,.241,.636,0,3.255,-3.041,.042)
  box(rubber,2.265,.043,.148,0,3.143,-3.331,.015,.185)
  box(leather,.977,.186,.067,driverX,3.164,-3.228,.026,.32)
  box(trim,.155,.029,.042,driverX,3.097,-3.196,.012,.32)
  box(resin,.832,.192,.345,.456,3.158,-3.124,.030)
  box(graphite,.773,.031,.159,.456,3.058,-3.095,.013,.29)
  for(let j=0;j<7;j++){
    const x=.192+j*.088
    box(rubber,.074,.031,.099,x,3.041,-3.093,.011,.36)
    box(j===1?amber:white,.032,.003,.008,x,3.017,-3.076,0,.36)
  }
  body.build()
}

const paneVert=/*glsl*/`
  varying vec2 st;
  void main(){
    st=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`

function mirrors(root,material){
  const wings=[]
  for(const side of [-1,1]){
    const wing=wingMirror(side)
    wings.push(wing)
    const frame=group(root,1.405*side,2.636,-3.42,0,-side*(side<0?.39:.61))
    const shell=fittings(frame,material,'Wing mirror')
    for(const y of [-.249,.29])shell.box(rubber,.335,.033,.047,-side*.238,y,-.061,.014)
    shell.box(leather,.283,.727,.113,0,0,-.055,.044)
    for(const lower of [false,true]){
      const h=lower?.176:.45,y=lower?-.239:.093
      shell.box(rubber,.266,h+.03,.037,0,y,-.006,.018)
      const glass=new T.ShaderMaterial({
        name:'Convex mirror',
        uniforms:{rear:{value:wing.target.texture},crop:{value:wing.crop(lower)}},
        vertexShader:paneVert,
        fragmentShader:/*glsl*/`
          uniform sampler2D rear;
          uniform vec4 crop;
          varying vec2 st;
          void main(){
            vec2 p=st*2.-1.;
            vec2 q=max(abs(p)-vec2(.83,.90),0.);
            if(length(q)>.17)discard;
            vec3 road=texture2D(rear,p*crop.xy+crop.zw).rgb;
            // Use the dynamic surface history weight for moving reflections.
            gl_FragColor=vec4(road*vec3(.89,.93,.96)+vec3(.023,.032,.041),.78);
          }
        `
      })
      panel(frame,glass,.239,h,.014).position.y=y
    }
    shell.build()
  }
  return wings
}

const glassFrag=/*glsl*/`
  uniform float rainRate,wetClock,phase,cruise,under;
  uniform vec3 mist,keyLight;
  uniform float pivots[2];
  varying vec2 st;
  const float TAU=6.28318530718;
  float hash21(vec2 p){
    p=fract(p*vec2(234.34,435.345));
    p+=dot(p,p+34.23);
    return fract(p.x*p.y);
  }
  // Blade angles in the raked plane, measured up from the parked position.
  float wiperClear(vec2 xy,float pivot){
    const float offset=${bladeSpec.offset},arc=${bladeSpec.arc};
    vec2 p=xy-vec2(pivot,${bladeSpec.mount});
    float r=length(p);
    if(r<${Math.hypot(bladeSpec.heel,bladeSpec.offset)}||r>${Math.hypot(bladeSpec.tip,bladeSpec.offset)})return 0.;
    float a=atan(p.y,-p.x);
    float parked=asin(offset/r);
    float h=(a-parked)/arc;
    if(h<0.||h>1.)return 0.;
    float crossT=acos(1.-2.*h)/TAU;
    float elapsed=min(fract(phase-crossT),fract(phase+crossT));
    return (.92+.08*sin(r*460.))*(.96-.55*smoothstep(.05,.85,elapsed));
  }
  vec2 dropField(vec2 uv,float age){
    vec2 g=uv*vec2(26.,15.);
    vec2 id=floor(g),f=fract(g)-.5;
    float r1=hash21(id),r2=hash21(id+19.3);
    float t=fract(age*(.38+r1*.34)+r2);
    float trig=smoothstep(0.,.04,t)*(1.-smoothstep(.82,1.,t));
    float drift=t*t*t*(.38-cruise*.55);
    vec2 c=vec2((r1-.5)*.54+.02*sin(age*9.+r1*13.),(r2-.5)*.28-drift);
    vec2 d=(f-c)/max(.015,.038+.065*r2);
    float ball=(1.-smoothstep(.55,1.,dot(d,d)))*trig;
    float tail=(1.-smoothstep(.10,.32,abs(d.x)))*smoothstep(.25,1.25,d.y)*smoothstep(-.05,.18,drift)*trig;
    return vec2(ball,tail);
  }
  void main(){
    float tint=smoothstep(.78,.99,st.y);
    vec3 col=mix(vec3(.13,.18,.21),vec3(.02,.08,.11),tint);
    float alpha=.012+.118*tint;
    if(rainRate>.002){
      vec2 xy=vec2((st.x-.5)*${screen.width},st.y*${screen.height});
      float clear=0.;
      if(phase>0.){
        for(int i=0;i<2;i++)clear=max(clear,wiperClear(xy,pivots[i]));
      }
      float wet=clamp(rainRate*(.90-clear*.84),0.,1.);
      vec2 d=dropField(st,wetClock);
      float drop=clamp((d.x+.32*d.y)*wet,0.,1.);
      vec3 spec=mix(vec3(.04,.07,.10),mist*1.15+keyLight*.32,.68)*(1.-under*.6);
      col=mix(col,spec,drop*.92);
      alpha+=wet*.07+drop*.58;
    }
    gl_FragColor=vec4(col,min(alpha,.96));
  }
`

function windscreen(root,u,wipers){
  const wipe=makeTruckWipers(root,wipers)
  const uniforms={
    rainRate:u.rain,wetClock:u.clock,phase:{value:0},cruise:{value:0},
    under:u.under,mist:u.mist,keyLight:u.keyLight,
    pivots:{value:wipers.map(({pivot})=>pivot.x)}
  }
  const glass=new T.ShaderMaterial({
    name:'Clear windshield',vertexShader:paneVert,fragmentShader:glassFrag,
    uniforms,transparent:true,depthWrite:false
  })
  const pane=panel(root,glass,screen.width,screen.height)
  pane.position.set(0,screen.y,screen.z)
  pane.rotation.x=screen.rake
  pane.renderOrder=15
  return s=>{
    wipe(s.wiperSweep??0)
    uniforms.phase.value=s.wiperPhase??0
    uniforms.cruise.value=clamp(Math.abs(s.vel||0)/36,0,1)
  }
}

export function createTruckCockpit(u,wipers){
  const root=new T.Group()
  root.name='Truck interior cabin'
  root.visible=false
  const material=cabinMaterial(u)
  const displays=createTruckDisplays()
  const {steeringWheel,retarder,indicator}=steering(root,material)
  const shifter=gearSelector(root,material,displays)
  const driver=driverArms(root,material,steeringWheel,shifter)
  const radioScreen=dashboard(root,material,displays)
  const ray=new T.Raycaster()
  ray.layers.set(2)
  surround(root,material)
  const wings=mirrors(root,material)
  const rain=windscreen(root,u,wipers)
  // The dashboard and pillars cover much of the frame. Fill their depth
  // before shading the road, banks and trees hidden behind the cabin.
  root.traverse(o=>{
    o.layers.set(2)
    if(o.isMesh&&!o.material.transparent)o.renderOrder=-60
  })

  const look=new T.Euler(0,0,0,'YXZ')
  let lastTime=-1
  function update(s,cam,car,photo=null,glance=0){
    root.position.copy(car.shell.position).applyQuaternion(car.quaternion).add(car.position)
    root.quaternion.copy(car.quaternion).multiply(car.shell.quaternion)
    // Map the damped rack to 2.5 turns lock-to-lock without early saturation.
    steeringWheel.rotation.z=-wheelLimit*clamp((s.steer||0)/s.steeringLock,-1,1)
    const dt=(s.time??0)-lastTime
    const follow=lastTime<0||dt<0?1:1-Math.exp(-dt*14)
    const hands=!photo&&api.hands
    const pose=selectorPose(s,false,hands)
    shifter.update(pose)
    driver(pose.reach,hands)
    retarder.rotation.z+=((s.retarder||0)*-.064-retarder.rotation.z)*follow
    indicator.rotation.z+=((s.signalLeft?.12:s.signalRight?-.12:0)-indicator.rotation.z)*follow
    lastTime=s.time??0
    rain(s)
    displays.update(s,api.imperial,api.radio,pose.display)
    // Renderer disables automatic scene transforms for its multiple passes.
    root.updateMatrixWorld(true)

    cam.near=.04
    if(photo){
      cam.fov=clamp(photo.fov||60,18,80)
      cam.position.set(photo.seat===2?.36:driverX,eyeY,eyeZ)
      look.set(-(photo.pitch??.17),-(photo.azimuth??.107),0)
    }else{
      const bend=heading(s.d+16)-heading(s.d)
      const turn=clamp((s.camYaw??s.yaw??0)-(s.yaw||0),-.24,.24)
      const sway=clamp(s.ay||0,-12,12)*.0013
      const bob=clamp((s.shake||0)*.3-(s.heave||0)*.17,-.016,.016)
      cam.position.set(driverX-sway,eyeY+bob,eyeZ+clamp(s.ax||0,-12,12)*.001)
      // Keep the driver-facing controls in view on narrower displays.
      const narrow=clamp((1.72-cam.aspect)/.39,0,1)
      cam.fov=70+Math.max(8*narrow,clamp(1.5-cam.aspect,0,1)*10)
      const yaw=.134+.075*narrow+turn*.36+clamp(.22*bend,-.05,.05)+glance*.84
      // Counter a fraction of the cab's pitch and roll as the seat settles.
      look.set(-.17-(s.pitch||0)*.61-.04*Math.abs(glance),-yaw,-.68*(s.roll||0))
    }
    cam.position.applyQuaternion(root.quaternion).add(root.position)
    cam.quaternion.setFromEuler(look).premultiply(root.quaternion)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    u.eyePos.value.copy(cam.position)
  }
  const column=steeringWheel.parent
  const api={
    radioScreen,
    hitsRadio(camera,x,y){
      ray.setFromCamera({x,y},camera)
      return ray.intersectObject(radioScreen,false).length>0
    },
    root,wings,update,hands:true,imperial:false,pivot:column.position,selector:shifter.grip,
    reset(){lastTime=-1}
  }
  return api
}
