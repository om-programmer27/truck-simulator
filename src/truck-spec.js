// The Blender model faces +Z. After a half turn and a uniform scale its
// 2.65 m body is 2.544 m across, leaving ~70 cm per side in a 3.94 m lane.
// Positions are relative to the simulation origin, forward along -Z.
export const TRUCK=Object.freeze({
  scale:.96,originZ:1.952,
  front:-2.24,rear:1.456,trailerAxles:Object.freeze([4.56,5.576]),
  fifthWheelHeight:1.10,maxArticulation:70*Math.PI/180,
  offset:1.0608,rearOffset:.8784,radius:.49536,
  nose:3.735,tail:7.648
})
