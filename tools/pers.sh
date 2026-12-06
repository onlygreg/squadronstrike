#!/bin/bash
# usage: tools/pers.sh Personality [seedsPerWorker]
n=${2:-5}
for i in 0 1 2 3; do npx tsx tools/pers-sim.ts $1 $((${3:-100}+i*n)) $n & done | node -e '
let L=require("fs").readFileSync(0,"utf8").trim().split("\n").map(JSON.parse);let w=0,t=0,per={};
for(const r of L){w+=r.w;t+=r.t;for(const[k,[a,b]]of Object.entries(r.per)){per[k]??=[0,0];per[k][0]+=a;per[k][1]+=b}}
console.log(L[0].P,(100*w/t).toFixed(0)+"%",t,Object.entries(per).map(([k,[a,b]])=>k+" "+(100*a/b).toFixed(0)).join(", "))'
wait
