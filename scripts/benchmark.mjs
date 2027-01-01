// Simulation: compares Hamper Builder with simple hand-style packing.
// Run from the project folder: node scripts/benchmark.mjs
// Made-up shelves, NOT real food bank data. Random picks are not a real volunteer.
// To be fair, the baseline gets the same number of packages from each food group
// and follows the same stock-sharing rule. Fixed seed, so results repeat.
import {foods} from '../data/foods.js';
import {targets} from '../data/targets.js';
import {buildHamper,describe,dailyNeeds,fairShare} from '../src/hamper.js';
let s=42;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const fams={single:{"31 to 50":1},coupleToddler:{"19 to 30":2,"1 to 3":1},five:{"31 to 50":2,"4 to 8":1,"9 to 13":1,"14 to 18":1}};
for(const k of Object.values(fams))for(const l of Object.keys(k))if(!targets.some(t=>t.label===l))throw l;
const med=a=>{a=[...a].sort((x,y)=>x-y);const m=a.length>>1;return a.length%2?a[m]:(a[m-1]+a[m])/2};
const days=3,N=200,out={};
const shelves=Array.from({length:N},()=>{const p=.3+.5*R();return Object.fromEntries(foods.map(f=>[f.id,R()<p?1+Math.floor(R()*15):0]))});
for(const [name,people] of Object.entries(fams)){const r=[];const n=Object.values(people).reduce((a,b)=>a+b);const per=dailyNeeds(people,targets,false);
 for(const stock of shelves){const a=buildHamper({foods,stock,people,targets,days,familiesWaiting:5});if(a.problem)continue;
  const cnt=a.items.reduce((x,i)=>x+i.count,0);
  // baseline: same number of packages and the same number from each food group, random in-stock picks, same fair-share rule
  const q={};a.items.forEach(i=>q[i.food.group]=(q[i.food.group]||0)+i.count);
  const packs=[];for(const[g,k]of Object.entries(q)){let pool=foods.filter(f=>f.group===g).flatMap(f=>Array(fairShare(stock[f.id],5,n*days)).fill(f));for(let j=0;j<k&&pool.length;j++)packs.push(pool.splice(Math.floor(R()*pool.length),1)[0])}
  const m=new Map();packs.forEach(f=>m.set(f,(m.get(f)||0)+1));
  const b=describe([...m].map(([food,count])=>({food,count})),per,days);
  r.push({c:cnt,ad:a.daysCovered,bd:b.daysCovered,an:6-a.short.length,bn:6-b.short.length,ao:a.sodium.over,bo:b.sodium.over})}
 out[name]={cases:r.length,packs:med(r.map(x=>x.c)),appDays:med(r.map(x=>x.ad)).toFixed(2),handDays:med(r.map(x=>x.bd)).toFixed(2),appAll6:r.filter(x=>x.an===6).length,handAll6:r.filter(x=>x.bn===6).length,app3d:r.filter(x=>x.ad>=2.985).length,hand3d:r.filter(x=>x.bd>=2.985).length,appFewerNutrients:r.filter(x=>x.an<x.bn).length,sodOverApp:r.filter(x=>x.ao).length,sodOverHand:r.filter(x=>x.bo).length}}
console.table(out);
