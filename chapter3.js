// Chapter three: one continuous exterior route across the prison rooftops.
export const CHAPTER_THREE = [
  {
    name:'Последний рывок',width:3200,start:[28,145],exit:{x:3035,dir:1},exteriorStartX:2828,exteriorEndX:3010,
    platforms:[[0,260,145],[420,760,120],[1210,1540,120],[1600,1900,100],[2120,2150,170],[2120,2210,50],[2120,2210,-25],[2120,2320,-105],[2250,2700,145],[2865,3200,145]],
    boostZones:[[40,245],[1615,1865],[2390,2680]],
    anchors:[[850,35],[1020,35],[1990,15]],
    walls:[{x:2040,w:18,top:50,bottom:130},{x:2828,w:18,top:107,bottom:145,fence:true}],
    checkpoints:[{x:680,spawnX:630,feet:120},{x:1370,spawnX:1320,feet:120},{x:2385,spawnX:2300,feet:145}],
    segments:[{x:0,name:'КРЫШИ'},{x:760,name:'ДВОЙНОЙ ЗАЦЕП'},{x:1540,name:'ВНЕШНИЕ ВЫШКИ'},{x:2280,name:'ПОСЛЕДНИЙ РЫВОК'}],
    signals:[80,420,760,850,1020,1210,1370,1540,1600,1900,1990,2040,2150,2320,2385,2680,2828,2865,3035]
  }
];
