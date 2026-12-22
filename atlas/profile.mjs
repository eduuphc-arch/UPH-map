// Relative levels in metres. The main garden/court substrate is the local datum.
// These control values are editable visual estimates. No absolute height is implied.
export const levels={west:-.43,gate2:-.28,bazaar:-.36,field:-1.35,behindD:-.09,parking:-.24,northEmbankment:.18}
export const ease=(a,b,t)=>{const u=Math.min(1,Math.max(0,(t-a)/(b-a)));return u*u*(3-2*u)}
const zone=(a,b,c,d,v)=>ease(a,b,v)*ease(d,c,v)
export function grade(x,z){
 const w=ease(-161.7,-167.15,x)*ease(-176,-118,z)
 const west=levels.west+(levels.gate2-levels.west)*ease(-65,28,z)
 const south=ease(-52,30,z)
 let dz=west*w + levels.parking*south*(1-w)
 const low=zone(-65,-61,-23,-16,x)*zone(-55,-45,4,12,z)
 dz=dz*(1-low)+levels.bazaar*low
 let track=Math.hypot(x-124.25,Math.max(-86-z,z+6.4,0))
 let field=ease(65,49.5,track)
 dz=dz*(1-field)+levels.field*field
 dz+=levels.behindD*zone(40,53,61,71,x)*zone(-148,-119,-66,-45,z)
 dz+=levels.northEmbankment*ease(-204,-215,z)
 let fade=ease(338,265,Math.abs(x))*ease(340,245,Math.abs(z))
 return dz*fade
}
export function bridgeLift(x,z){
 // Diponegoro, layer 1. Deck crosses layer -1. Taper both approaches.
 return 6.35*ease(-30,76,x)*ease(-289,-243,z)
}

