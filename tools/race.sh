#!/bin/bash
n=${1:-5}
for i in 0 1 2 3; do npx tsx tools/race-sim.ts $((200+i*n)) $n $2 & done | node -e '
let L=require("fs").readFileSync(0,"utf8").trim().split("\n").map(JSON.parse);let per={};
for(const r of L)for(const[k,[a,b]]of Object.entries(r)){per[k]??=[0,0];per[k][0]+=a;per[k][1]+=b}
console.log(Object.entries(per).map(([k,[a,b]])=>k+" "+(100*a/b).toFixed(0)+"% ("+b+")").join(", "))'
wait
