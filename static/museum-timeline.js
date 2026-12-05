export const RUN_SECONDS=360;
export const stages=['Assemble ground primitives into connected levels','Install and arrange existing works','Apply spatial materials'];
export function museumTimeline(seconds){
 const elapsed=Math.max(0,Math.min(RUN_SECONDS,seconds));
 return {elapsed,remaining:RUN_SECONDS-elapsed,camera:0,stage:Math.min(3,Math.floor(elapsed/120)+1),complete:elapsed>=RUN_SECONDS};
}
