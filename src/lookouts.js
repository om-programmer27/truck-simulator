import {stageAt,sections} from './route.js'

// Each station gives the driver a short approach to the subject. World
// distance is always metres, including when the HUD displays miles.
export const lookouts=[
  [1168,'Gondola line','Watch the cabins cross above the snowy pass.'],
  [2160,'Observatory','Look left at the moving telescope inside the zinc dome.'],
  [4068,'Forest falls','The cascade drops into the creek on the right, beyond the timber rail.'],
  [5068,'High viaduct','Take the long crossing above Val di Rocca.'],
  [7470,'Sunset crossing','Take the elevated curve along Costa d’Oro.'],
  [8540,'Porto Stella','Watch the container cranes on the left as you cross the harbor.'],
  [8910,'Punta Stella','Roll into the final bend beside the lighthouse and its turning beacon.']
].map(([d,name,description])=>({d,name,description,section:sections[stageAt(d)].name}))
