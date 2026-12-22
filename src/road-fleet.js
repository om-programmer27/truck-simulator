import {BoxGeometry,BufferAttribute} from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {roadTypes} from './fleet.js'

// Retain the Livia pressings, axle centres, lamp tags and wheel openings.
// Move only the upper rear glazing and roof forward to form the saloon boot.
function sedan(source){
  const body=source.body.clone(),p=body.attributes.position
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i),y=p.getY(i)
    if(z<=.34||y<=1.025)continue
    const inset=Math.min(1,(z-.34)/1.38)*Math.sqrt(Math.min(1,(y-1.025)/.37))
    p.setZ(i,z-.79*inset)
    p.setY(i,y-.044*inset)
  }
  body.computeVertexNormals()
  body.computeBoundingSphere()
  return {...source,body}
}

function compact(src){
  const k=.92,scale=g=>g.clone().scale(k,k,k)
  // Shorten the overhang behind the rear tyre without moving the hub.
  const body=scale(src.body),p=body.attributes.position
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i)
    if(z>1.68)p.setZ(i,1.68+(z-1.68)*.64)
  }
  body.computeVertexNormals()
  body.computeBoundingSphere()
  return {...src,body,wheel:scale(src.wheel),offset:k*src.offset,
    front:k*src.front,rear:k*src.rear,tail:1.94,radius:k*src.radius,frontRadius:k*src.frontRadius}
}

// Cab-over rigid delivery truck. Merge all fixed parts into one indexed
// shell using the same finish codes as the Viaggio exports and Motor.
function boxTruck(van){
  const parts=[]
  function panel(tag,x,y,z,w,h,d,r=0,tilt=0){
    const g=r?new RoundedBoxGeometry(w,h,d,1,r):new BoxGeometry(w,h,d)
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
    g.deleteAttribute('uv')
    g.rotateX(tilt).translate(x,y,z)
    const finish=new Uint8Array(g.attributes.position.count*2)
    for(let i=0;i<finish.length;i+=2){
      finish[i]=tag
      finish[i+1]=Math.min(252,167+g.attributes.position.getY(i/2)*65)
    }
    g.setAttribute('finish',new BufferAttribute(finish,2))
    parts.push(g)
  }
  panel(3,0,.62,0,1.62,.44,5.86)
  panel(0,0,1.82,-2.04,2.16,1.74,1.97,.13)
  panel(0,0,.78,-2.77,2.13,.71,.5,.07)
  panel(2,0,.44,-2.84,2.18,.28,.41,.05)
  panel(2,0,1.01,-3.023,1.32,.53,.045,.02)
  for(let i=0;i<5;i++)panel(17,0,.81+i*.095,-3.05,1.23,.023,.012)
  panel(5,0,1.1,-3.063,.19,.135,.022,.01)
  panel(1,0,2.04,-3.018,1.99,.823,.094,.045,-.065)
  for(const side of [-1,1]){
    panel(2,.48*side,1.69,-3.087,.831,.022,.021)
    panel(2,.62*side,1.647,-3.09,.471,.026,.018)
  }
  panel(2,0,2.5,-3.017,2.11,.092,.162,.035)
  panel(0,0,2.83,-1.73,2.06,.5,1.25,.16,-.31)
  panel(11,0,.54,-3.056,.51,.125,.03)
  // Cargo body, aluminium corner extrusions, split rear doors and lift.
  panel(11,0,2.12,1.07,2.31,2.25,4.15,.052)
  panel(6,0,.916,1.07,2.32,.154,4.19)
  panel(4,0,.408,2.994,2.19,.13,.28)
  panel(11,0,.637,3.081,.52,.125,.025)
  for(const side of [-1,1]){
    const add=(tag,x,...rest)=>panel(tag,x*side,...rest)
    add(1,1.078,2.043,-2.15,.04,.77,1.49,.019)
    add(2,1.102,2.04,-2.53,.018,.77,.045)
    add(2,1.083,1.46,-1.48,.036,.055,.23)
    add(2,1.14,2.36,-2.79,.34,.042,.046)
    add(2,1.284,2.14,-2.79,.123,.47,.16,.047)
    add(5,1.284,2.14,-2.705,.104,.43,.023)
    add(2,.874,.799,-3.015,.452,.299,.055,.025)
    add(10,.858,.816,-3.05,.311,.152,.03,.014)
    add(13,1.032,.82,-3.042,.048,.18,.024)
    add(10,.858,.487,-3.052,.184,.051,.02)
    add(6,1.01,.827,-1.299,.19,.244,.43)
    add(4,1.01,.48,-1.299,.19,.104,.43)
    add(4,.936,.605,.34,.26,.47,1.69,.062)
    add(2,.999,.47,2.464,.319,.665,.056)
    for(const y of [1.055,3.189])add(4,1.151,y,1.07,.037,.1,4.19)
    for(const z of [-.947,3.09])add(4,1.15,2.13,z,.039,2.21,.098)
    for(const z of [-.87,.6,2.97])add(13,1.166,.94,z,.024,.052,.108)
    add(4,.555,2.117,3.141,1.102,2.147,.042)
    add(11,.555,2.117,3.164,1.032,2.063,.017)
    add(17,.354,2.112,3.181,.034,2.02,.032)
    add(6,.417,1.56,3.197,.182,.055,.039)
    for(const y of [1.3,2.1,2.9])add(4,1.006,y,3.18,.222,.077,.029)
    add(2,.81,.697,3.058,.564,.255,.105)
    add(9,.829,.67,3.118,.345,.065,.028)
    add(8,.829,.759,3.118,.345,.081,.028)
    add(13,1.037,.718,3.118,.067,.151,.027)
    add(9,1.035,3.185,3.162,.112,.051,.027)
  }
  const body=mergeGeometries(parts)
  body.computeBoundingSphere()
  const radius=.456,k=radius/van.radius
  return {lite:true,body,wheel:van.wheel.clone().scale(k,k,k),offset:.963,
    front:-1.91,rear:1.77,radius,frontRadius:radius,tail:3.22}
}

// Build once per scene. Pooled Motors share buffers and the lite shader.
export function buildRoadFleet(models){
  const bodies=[compact(models[3]),models[4],models[5],sedan(models[3]),boxTruck(models[5])]
  return roadTypes.map(({variant,id,label},i)=>({...bodies[i],variant,id,label}))
}
