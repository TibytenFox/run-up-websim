import { CHAPTER_TWO } from './chapter2.js';
import { CHAPTER_THREE } from './chapter3.js';
// All tuning lives here. World distances use the 320x180 art grid; one art pixel is 3 canvas pixels.
const CONFIG = {
  render: { pixelScale: 3, width: 960, height: 540, artWidth: 320, artHeight: 180 },
  physics: {
    baseRunSpeed: 42,
    maxSpeedMultiplier: 3,
    accelerationTime: 1.2,
    groundRelease: 34,
    reverseGround: 150,
    shiftBrake: 230,
    jumpVelocity: 158,
    gravity: 280,
    maxFallSpeed: 250,
    wallSlideSpeed: 58,
    wallSlideDeceleration: 520,
    airDragForward: 0.11,
    airDragNeutral: 0.145,
    airDragOpposite: 0.24,
    airSteerAcceleration: 4,
    airNudgeAcceleration: 28,
    playerWidth: 12,
    playerHeight: 20
  },
  trail: { threshold: 0.70, maxLife: 0.46, minInterval: 0.078, maxInterval: 0.105,
    colors: ['#59e9ff','#42e6d5','#39adff','#45d9f5'] }
};
CONFIG.physics.maxSpeed=CONFIG.physics.baseRunSpeed*CONFIG.physics.maxSpeedMultiplier;
CONFIG.physics.groundAcceleration=CONFIG.physics.maxSpeed/CONFIG.physics.accelerationTime;
const P=CONFIG.physics;

// The rooms retain their original order, routes, checkpoint and exit logic. A fourth platform value of 'grid' marks a drop-through grate.
const CHAPTER_ONE=[
  {name:'Короткий разбег',width:700,start:[28,145],exit:{x:642,dir:1},
    platforms:[[0,252,145],[350,700,145],[424,478,108,'grid']],paint:[232,252],signals:[80,190,350,490,625]},
  {name:'Точный прыжок',width:585,start:[28,145],exit:{x:564,dir:1},
    platforms:[[0,225,145],[315,470,145],[540,585,145],[82,145,111,'grid']],paint:[194,216],signals:[80,195,315,420,470,540,570]},
  {name:'Два пути',width:850,start:[28,145],exit:{x:785,dir:1},
    platforms:[[0,160,145],[202,300,145],[342,440,145],[482,642,145],[268,430,120],[515,658,120],[642,850,145],[370,412,110,'grid']],
    paint:[127,149],signals:[60,145,202,342,482,268,400,515,642,790]},
  {name:'Остановка',width:430,start:[28,145],exit:{x:28,dir:-1},
    platforms:[[0,170,145],[235,430,145],[280,350,114,'grid']],paint:[143,165],signals:[64,150,235,360]},
  {name:'Финальная трасса',width:2540,start:[28,145],exit:{x:455,dir:-1},
    platforms:[[0,790,145],[900,2540,145],[1120,1180,114,'grid'],[1410,1470,114,'grid']],paint:[758,780],
    checkpoint:1850,turn:[1860,1920],finalPaint:[908,930],signals:[100,320,540,760,900,1180,1450,1850,2080,2330]}
];

let ROOMS=CHAPTER_ONE;
const CHAPTERS=[{name:'Тюремный комплекс',rooms:CHAPTER_ONE},{name:'Технические шахты',rooms:CHAPTER_TWO},{name:'Последний рывок',rooms:CHAPTER_THREE}];
const canvas=document.querySelector('#game');
const ctx=canvas.getContext('2d',{alpha:false});
ctx.imageSmoothingEnabled=false;
ctx.setTransform(CONFIG.render.pixelScale,0,0,CONFIG.render.pixelScale,0,0);
const stage=document.querySelector('.stage');
const roomName=document.querySelector('#room-name');
const roomTitle=document.querySelector('#room-title');
const hintEl=document.querySelector('#hint');
const toastEl=document.querySelector('#toast');
const menuRoot=document.querySelector('#menu-screen');
const chapterProgressText=document.querySelector('#chapter-progress');
const chapterStatus=document.querySelector('#chapter-status');
const chapterCards=document.querySelector('#chapter-cards');
const chapterScroll=document.querySelector('#chapter-scroll');
const chapterScrollbar=document.querySelector('#chapter-scrollbar');
const chapterScrollThumb=document.querySelector('#chapter-scroll-thumb');
const completeTime=document.querySelector('#complete-time');
const completeTeaser=document.querySelector('#complete-teaser');
const creditsButton=document.querySelector('#credits-items');
const spriteNames=['idle','idle2','walk','run','run2','climb-a','climb-b','jump','fall','brake'];
const sprites={},tintedSprites={},redSprites={};
for(const name of spriteNames){const img=new Image();img.src='assets/prisoner-'+name+'.png';img.onload=()=>prepareTints(name,img);sprites[name]=img;}
function prepareTints(name,img){tintedSprites[name]=CONFIG.trail.colors.map(color=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(img,0,0);g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,c.width,c.height);return c;});const red=document.createElement('canvas');red.width=img.naturalWidth;red.height=img.naturalHeight;const rg=red.getContext('2d');rg.drawImage(img,0,0);rg.globalCompositeOperation='source-in';rg.fillStyle='#f3484d';rg.fillRect(0,0,red.width,red.height);redSprites[name]=red;}

const SAVE_KEY='razbeg-progress-v1';
function blankProgress(){return {currentChapter:0,chapter2Unlocked:false,chapter3Unlocked:false,gameCompleted:false,chapters:[{started:false,room:0,completed:false,checkpoint:-1},{started:false,room:0,completed:false,checkpoint:-1},{started:false,room:0,completed:false,checkpoint:-1}]};}
function readProgress(){try{const value=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(value&&value.chapters&&value.chapters[0]){const chapters=CHAPTERS.map((c,i)=>{const v=value.chapters[i]||{};return {started:!!v.started,room:Math.max(0,Math.min(c.rooms.length-1,Number(v.room)||0)),completed:!!v.completed,checkpoint:Number.isInteger(v.checkpoint)?v.checkpoint:-1};});return {currentChapter:Math.max(0,Math.min(CHAPTERS.length-1,Number(value.currentChapter)||0)),chapter2Unlocked:!!value.chapter2Unlocked||!!chapters[0].completed||!!chapters[1].started||!!chapters[1].completed,chapter3Unlocked:!!value.chapter3Unlocked||!!chapters[1].completed||!!chapters[2].started||!!chapters[2].completed,gameCompleted:!!value.gameCompleted||!!chapters[2].completed,chapters};}}catch{}return blankProgress();}
let progress=readProgress();
let activeChapter=0,selectedChapter=0,roomIndex=0,room=CHAPTER_ONE[0],player=null,cameraX=0,cameraY=0,keys=new Set(),time=0,visualClock=0;
let roomOrientation=1,roomOrigin=0,roomEntryX=0,lockBoundaryWorld=null,lockWorldDirection=1,roomPlacements=[{origin:0,orientation:1}],closedDoors=[];
let roomTransition=0,cameraBlend=0,titleTimer=0,hintTimer=0,toastTimer=0,trail=[];
let gameOver=false,heldBrake=false,checkpointReached=false,checkpointIndex=-1,roomExitArmed=true,lastFrame=performance.now(),finalRunout=null,creditsElapsed=0,creditsReady=false,segmentIndex=-1;
let uiMode='main',menuPanel='main-panel',menuSelection=0,menuItems=[],confirmReturn='pause',confirmDestination='main',hintSeen={move:false,jump:false,brake:false,drop:false,restart:false};
const CLIMB={max:3.4,drain:0.48,recover:0.62,regrab:0.65,speed:42,grabRange:5,redFlash:0.42};
const HOOK={maxLength:210,reelInSpeed:48,reelOutSpeed:34,gravity:280,shotSpeed:430,captureRadius:7,swingAcceleration:76,airDrag:0.025};
const BOOST={maxSpeed:230,acceleration:155,coastDeceleration:24};
let hook=null,mouseArt={x:160,y:90},stamina=1,climbWall=null,redFlash=0,hookHintSeen=false,leftMouseDown=false;
function resize(){const scale=Math.min(innerWidth/CONFIG.render.width,innerHeight/CONFIG.render.height);const cssScale=scale>=1?Math.floor(scale):scale;stage.style.width=Math.round(CONFIG.render.width*cssScale)+'px';stage.style.height=Math.round(CONFIG.render.height*cssScale)+'px';}
addEventListener('resize',resize);resize();
function newPlayer(x=room.start[0],feet=room.start[1]){return {x,y:feet-P.playerHeight,vx:0,vy:0,onGround:true,face:1,braking:false,runTime:0,climbTime:0,climbMoving:false,wallJumpLock:0,groundPlatform:0,dropPlatform:null,trailClock:0,trailColorCursor:0};}
player=newPlayer();
function worldX(localX,placement=roomPlacements[roomIndex]){return placement.origin+placement.orientation*localX;}
function buildPlacements(targetIndex){const out=[{origin:0,orientation:1}],doors=[];for(let i=0;i<targetIndex;i++){const previous=ROOMS[i],place=out[i],boundary=place.origin+place.orientation*previous.exit.x,nextOrientation=place.orientation*previous.exit.dir;out.push({origin:boundary-nextOrientation*ROOMS[i+1].start[0],orientation:nextOrientation});if(nextOrientation!==place.orientation)doors.length=0;doors.push({x:boundary-nextOrientation*11,direction:nextOrientation,age:1,closing:true});}return {placements:out,doors};}
function nextPlacement(){if(roomIndex>=ROOMS.length-1)return null;const b=worldX(room.exit.x),d=roomOrientation*room.exit.dir;return {origin:b-d*ROOMS[roomIndex+1].start[0],orientation:d};}
function saveProgress(roomNo=roomIndex,completed=progress.chapters[activeChapter].completed){const chapter=progress.chapters[activeChapter];progress.currentChapter=activeChapter;chapter.started=true;chapter.room=Math.max(0,Math.min(ROOMS.length-1,roomNo));chapter.completed=!!completed;if(activeChapter===2)chapter.checkpoint=checkpointIndex;try{localStorage.setItem(SAVE_KEY,JSON.stringify(progress));}catch{}}
function showTitle(){document.querySelector('.room-info .chapter').textContent='ГЛАВА 0'+(activeChapter+1);roomTitle.classList.remove('visible');void roomTitle.offsetWidth;roomTitle.classList.add('visible');titleTimer=2.2;}
function flashHint(key,html){if(hintSeen[key])return;hintSeen[key]=true;hintEl.innerHTML=html;hintEl.classList.add('show');hintTimer=2.5;}
function toast(text,duration=1.3){toastEl.textContent=text;toastEl.classList.add('show');toastTimer=duration;}
function formatTime(s){const m=Math.floor(s/60),sec=Math.floor(s%60),hund=Math.floor((s%1)*100);return String(m).padStart(2,'0')+':'+String(sec).padStart(2,'0')+'.'+String(hund).padStart(2,'0');}
function supportIndex(p){return room.platforms.findIndex(([a,b,y])=>Math.abs(p.y+P.playerHeight-y)<1.5&&p.x+P.playerWidth>a+1&&p.x<b-1);}
function onBoostSurface(p){return activeChapter===2&&(room.boostZones||[]).some(([a,b])=>p.x+P.playerWidth>a&&p.x<b);}
function dropThrough(){if(player.onGround){const id=supportIndex(player),platform=room.platforms[id];if(platform&&platform[3]==='grid'){player.dropPlatform=id;player.groundPlatform=id;player.onGround=false;player.vy=0;player.y+=1;}}}
function chapterUnlocked(i){return i===0||(i===1&&(progress.chapter2Unlocked||progress.chapters[0].completed))||(i===2&&(progress.chapter3Unlocked||progress.chapters[1].completed));}
function chapterMenuDefault(){const current=progress.chapters[progress.currentChapter];if(current&&current.started&&chapterUnlocked(progress.currentChapter))return progress.currentChapter;for(let i=progress.chapters.length-1;i>=0;i--)if(progress.chapters[i].started&&chapterUnlocked(i))return i;const first=CHAPTERS.findIndex((_,i)=>chapterUnlocked(i));return first<0?0:first;}
function updateChapterCard(){chapterCards.replaceChildren();CHAPTERS.forEach((chapter,i)=>{const saved=progress.chapters[i],unlocked=chapterUnlocked(i),status=saved.completed?'Пройдена':saved.started?'Начата':unlocked?'Доступна':'Закрыта',state=saved.completed?'completed':saved.started?'started':unlocked?'available':'locked',card=document.createElement('button');card.type='button';card.className='chapter-card';card.dataset.state=state;card.dataset.chapterIndex=String(i);card.disabled=!unlocked;card.setAttribute('aria-pressed',i===selectedChapter?'true':'false');const art=document.createElement('canvas');art.width=159;art.height=90;art.setAttribute('aria-hidden','true');const copy=document.createElement('span');copy.className='chapter-copy';const number=document.createElement('span');number.className='chapter-number';number.textContent='ГЛАВА 0'+(i+1);const title=document.createElement('strong');title.textContent=chapter.name;const stateText=document.createElement('span');stateText.className='chapter-status';stateText.textContent=status;copy.append(number,title,stateText);let location='';if(saved.started){const cps=chapter.rooms[0]?.checkpoints||[];const cp=saved.checkpoint;if(i===2&&Number.isInteger(cp)&&cp>=0&&cp<cps.length)location='Чекпоинт '+(cp+1)+' из '+cps.length+' · Комната '+(saved.room+1)+' из '+chapter.rooms.length;else location='Комната '+(saved.room+1)+' из '+chapter.rooms.length;const loc=document.createElement('span');loc.className='chapter-location';loc.textContent=location;copy.append(loc);}if(!unlocked){const req=document.createElement('span');req.className='chapter-unlock';req.textContent=i===1?'Откроется после прохождения главы 1':'Откроется после прохождения главы 2';copy.append(req);}card.setAttribute('aria-label','Глава 0'+(i+1)+'. '+chapter.name+'. '+status+(location?'. '+location:'')+(!unlocked?'. '+(i===1?'Откроется после прохождения главы 1':'Откроется после прохождения главы 2'):''));card.append(art,copy);card.addEventListener('focus',()=>{selectedChapter=i;updateChapterSelection({scroll:false});});card.addEventListener('click',()=>selectChapterFromCard(i));chapterCards.append(card);drawChapterArt(art,i);});updateChapterScrollbar();}
function updateChapterSelection({scroll=true,focus=false}={}){const cards=chapterCards.querySelectorAll('.chapter-card');cards.forEach((card,i)=>{const selected=i===selectedChapter;card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',selected?'true':'false');});const card=cards[selectedChapter];if(scroll&&card)card.scrollIntoView({block:'nearest',behavior:'smooth'});if(focus){if(card&&!card.disabled)card.focus({preventScroll:true});else chapterScroll.focus({preventScroll:true});}updateChapterScrollbar();}
function updateChapterScrollbar(){if(!chapterScroll||!chapterScrollbar||!chapterScrollThumb)return;const overflow=chapterScroll.scrollHeight>chapterScroll.clientHeight+1;chapterScrollbar.hidden=!overflow;if(!overflow)return;const track=chapterScrollbar.clientHeight,thumbHeight=Math.min(track,Math.max(38,track*chapterScroll.clientHeight/chapterScroll.scrollHeight)),travel=Math.max(0,track-thumbHeight),range=chapterScroll.scrollHeight-chapterScroll.clientHeight,top=range?chapterScroll.scrollTop/range*travel:0;chapterScrollThumb.style.height=thumbHeight+'px';chapterScrollThumb.style.transform='translateY('+top+'px)';chapterScrollbar.setAttribute('aria-valuenow',String(range?Math.round(chapterScroll.scrollTop/range*100):0));}
let chapterScrollbarDrag=null;chapterScroll.addEventListener('scroll',updateChapterScrollbar,{passive:true});window.addEventListener('resize',updateChapterScrollbar);chapterScrollbar.addEventListener('pointerdown',e=>{if(e.target===chapterScrollThumb)return;const rect=chapterScrollbar.getBoundingClientRect(),travel=Math.max(1,rect.height-chapterScrollThumb.offsetHeight),range=chapterScroll.scrollHeight-chapterScroll.clientHeight;chapterScroll.scrollTop=Math.max(0,Math.min(range,((e.clientY-rect.top-chapterScrollThumb.offsetHeight/2)/travel)*range));});chapterScrollThumb.addEventListener('pointerdown',e=>{e.preventDefault();chapterScrollbarDrag={y:e.clientY,top:chapterScroll.scrollTop};chapterScrollThumb.setPointerCapture(e.pointerId);});chapterScrollThumb.addEventListener('pointermove',e=>{if(!chapterScrollbarDrag)return;const travel=Math.max(1,chapterScrollbar.clientHeight-chapterScrollThumb.offsetHeight),range=chapterScroll.scrollHeight-chapterScroll.clientHeight;chapterScroll.scrollTop=chapterScrollbarDrag.top+(e.clientY-chapterScrollbarDrag.y)*range/travel;});chapterScrollThumb.addEventListener('pointerup',()=>{chapterScrollbarDrag=null;});chapterScrollThumb.addEventListener('pointercancel',()=>{chapterScrollbarDrag=null;});
function selectChapterFromCard(i){selectedChapter=i;updateChapterSelection({scroll:false});if(!chapterUnlocked(i))return;if(progress.chapters[i].started)setChapterActions();else openChapterAt(0,true,i);}
function renderList(listId,items,selected=0){const list=document.querySelector('#'+listId);list.replaceChildren();menuItems=items;menuSelection=items.findIndex((item,i)=>i>=selected&&!item.disabled);if(menuSelection<0)menuSelection=items.findIndex(item=>!item.disabled);if(menuSelection<0)menuSelection=0;items.forEach((item,index)=>{const button=document.createElement('button');button.type='button';button.className='menu-item'+(index===menuSelection?' selected':'');button.textContent=item.label;button.disabled=!!item.disabled;button.addEventListener('mouseenter',()=>{if(!item.disabled){menuSelection=index;updateListHighlight();}});button.addEventListener('click',()=>{if(item.disabled)return;menuSelection=index;updateListHighlight();activateMenuItem(item.action);});list.append(button);});}
function updateListHighlight(){const buttons=document.querySelectorAll('#'+menuPanel+' .menu-item');buttons.forEach((button,index)=>button.classList.toggle('selected',index===menuSelection));}
function showPanel(id,mode,items=[],selected=0){menuPanel=id;uiMode=mode;menuRoot.hidden=false;menuRoot.dataset.mode=mode;document.querySelectorAll('.menu-panel').forEach(panel=>panel.hidden=panel.id!==id);const listId={ 'main-panel':'main-items','chapters-panel':'chapter-items','chapter-actions-panel':'chapter-action-items','controls-panel':'controls-items','pause-panel':'pause-items','confirm-panel':'confirm-items','complete-panel':'complete-items','credits-panel':'credits-items'}[id];if(listId)renderList(listId,items,selected);}
function closeMenus(){menuRoot.hidden=true;}
function setMainMenu(){showPanel('main-panel','main',[{label:'Продолжить',action:'continue',disabled:!progress.chapters.some(c=>c.started&&!c.completed)},{label:'Выбор главы',action:'chapters'},{label:'Управление',action:'controls'}]);}
function setChapters(preserveSelection=false){if(!preserveSelection)selectedChapter=chapterMenuDefault();updateChapterCard();showPanel('chapters-panel','chapters',[{label:'Назад',action:'back-main'}]);requestAnimationFrame(()=>updateChapterSelection({scroll:true,focus:true}));}
function setChapterActions(){const c=progress.chapters[selectedChapter],label=CHAPTERS[selectedChapter].name;document.querySelector('#chapter-actions-panel h2').textContent='ГЛАВА 0'+(selectedChapter+1);document.querySelector('#chapter-actions-panel .menu-subtitle').textContent=label;const items=c.started?[{label:'Продолжить прохождение',action:'continue-chapter'},{label:'Начать заново',action:'confirm-restart'},{label:'Назад',action:'back-chapters'}]:[{label:'Начать главу',action:'start-chapter'},{label:'Назад',action:'back-chapters'}];showPanel('chapter-actions-panel','chapterActions',items);}
function setControls(){showPanel('controls-panel','controls',[{label:'Назад',action:'back-main'}]);}
function setPause(){saveProgress();showPanel('pause-panel','pause',[{label:'Продолжить',action:'resume'},{label:'Начать комнату заново',action:'restart-room'},{label:'Выбор главы',action:'ask-chapters'},{label:'Главное меню',action:'ask-main'}]);}
function showExitConfirm(destination,returnMode='pause'){confirmDestination=destination;confirmReturn=returnMode;document.querySelector('#confirm-title').textContent='Выйти из главы?';document.querySelector('#confirm-copy').textContent='Прогресс прохождения главы будет сохранён, однако прогресс текущей комнаты может быть утерян.';showPanel('confirm-panel','confirmExit',[{label:'Выйти',action:'confirm-exit'},{label:'Отмена',action:'cancel-exit'}],1);}
function showRestartConfirm(){document.querySelector('#confirm-title').textContent='Начать главу заново?';document.querySelector('#confirm-copy').textContent='Прогресс прохождения этой главы будет сброшен.';showPanel('confirm-panel','confirmRestart',[{label:'Сбросить прогресс',action:'confirm-restart'},{label:'Отмена',action:'cancel-restart'}],1);}
function showComplete(){gameOver=true;saveProgress(ROOMS.length-1,true);if(activeChapter===0){progress.currentChapter=1;progress.chapter2Unlocked=true;}if(activeChapter===1){progress.currentChapter=2;progress.chapter3Unlocked=true;}if(activeChapter===2){progress.currentChapter=2;progress.chapter3Unlocked=true;progress.gameCompleted=true;}try{localStorage.setItem(SAVE_KEY,JSON.stringify(progress));}catch{}if(activeChapter===2){showCredits();return;}completeTime.textContent=formatTime(time);completeTeaser.hidden=activeChapter!==1;showPanel('complete-panel','complete',[{label:'Сыграть главу снова',action:'replay'},{label:'Выбор главы',action:'ask-chapters-complete'},{label:'Главное меню',action:'ask-main-complete'}]);}
function showCredits(){creditsElapsed=0;creditsReady=false;showPanel('credits-panel','credits',[{label:'В главное меню',action:'credits-menu',disabled:true}]);creditsButton.hidden=true;}
function openChapterAt(roomNo=0,reset=false,chapterNo=activeChapter){activeChapter=chapterNo;ROOMS=CHAPTERS[activeChapter].rooms;if(reset){progress.chapters[activeChapter]={started:false,room:0,completed:false,checkpoint:-1};}const setup=buildPlacements(roomNo);roomPlacements=setup.placements;closedDoors=setup.doors;roomIndex=roomNo;room=ROOMS[roomNo];const place=roomPlacements[roomNo];roomOrigin=place.origin;roomOrientation=place.orientation;roomEntryX=roomNo?room.start[0]:0;lockBoundaryWorld=roomNo?worldX(roomEntryX):null;lockWorldDirection=roomOrientation;roomExitArmed=roomNo!==3;checkpointIndex=activeChapter===2&&!reset?progress.chapters[2].checkpoint:-1;const savedPoint=room.checkpoints&&checkpointIndex>=0?room.checkpoints[checkpointIndex]:null;if(!savedPoint)checkpointIndex=-1;player=newPlayer(savedPoint?savedPoint.spawnX:room.start[0],savedPoint?savedPoint.feet:room.start[1]);cameraX=roomNo?worldX(player.x)-160:0;cameraY=room.vertical?player.y+P.playerHeight/2-145:0;cameraBlend=0;trail=[];roomTransition=0;checkpointReached=!!savedPoint;gameOver=false;finalRunout=null;creditsReady=false;heldBrake=false;time=0;segmentIndex=-1;roomName.textContent=room.name;hintSeen={move:false,jump:false,brake:false,drop:false,restart:false,climb:false,hook:false};hook=null;leftMouseDown=false;hookHintSeen=false;climbWall=null;stamina=CLIMB.max;redFlash=0;if(room.segments)room.segments.forEach((segment,i)=>{if(player.x>=segment.x)segmentIndex=i;});closeMenus();uiMode='playing';saveProgress(roomNo,progress.chapters[activeChapter].completed);showTitle();if(activeChapter===1&&roomNo===2&&!hookHintSeen){flashHint('hook','Удерживай <kbd>ЛКМ</kbd>, чтобы подтянуть трос к минимуму. Отпусти, чтобы выпустить больше троса. <kbd>ПКМ</kbd> — отцепиться.');hookHintSeen=true;}}
function resetCurrentRoom(){const savedPoint=activeChapter===2&&room.checkpoints&&checkpointIndex>=0?room.checkpoints[checkpointIndex]:null;const x=savedPoint?savedPoint.spawnX:checkpointReached&&room.checkpoint?room.checkpoint:room.start[0];const base=savedPoint?savedPoint.feet:checkpointReached&&room.checkpoint?room.platforms.find(([a,b])=>x>=a&&x<=b)?.[2]??room.start[1]:room.start[1];hook=null;climbWall=null;player=newPlayer(x,base);player.groundPlatform=supportIndex(player);if(player.groundPlatform<0)player.groundPlatform=0;trail=[];heldBrake=false;roomExitArmed=roomIndex!==3;finalRunout=null;if(activeChapter===2)stamina=CLIMB.max;cameraX=worldX(x)-160;cameraY=room.vertical?player.y+P.playerHeight/2-145:0;cameraBlend=0;segmentIndex=-1;if(room.segments)room.segments.forEach((segment,i)=>{if(x>=segment.x)segmentIndex=i;});}
function leaveTo(destination){saveProgress();if(destination==='chapters')setChapters();else setMainMenu();}
function activateMenuItem(action){switch(action){case'continue':{const c=progress.chapters.findIndex(x=>x.started&&!x.completed);const idx=c>=0?c:progress.currentChapter;openChapterAt(progress.chapters[idx].room,false,idx);break;}case'chapters':setChapters();break;case'controls':setControls();break;case'chapter-one':selectedChapter=0;setChapterActions();break;case'chapter-two':if(chapterUnlocked(1)){selectedChapter=1;setChapterActions();}break;case'chapter-three':if(chapterUnlocked(2)){selectedChapter=2;setChapterActions();}break;case'continue-chapter':openChapterAt(progress.chapters[selectedChapter].room,false,selectedChapter);break;case'start-chapter':openChapterAt(0,true,selectedChapter);break;case'confirm-restart':if(uiMode==='confirmRestart'){openChapterAt(0,true,selectedChapter);}else showRestartConfirm();break;case'cancel-restart':setChapterActions();break;case'back-chapters':setChapters(true);break;case'back-main':setMainMenu();break;case'resume':closeMenus();uiMode='playing';break;case'restart-room':resetCurrentRoom();closeMenus();uiMode='playing';break;case'ask-chapters':showExitConfirm('chapters','pause');break;case'ask-main':showExitConfirm('main','pause');break;case'confirm-exit':leaveTo(confirmDestination);break;case'cancel-exit':if(confirmReturn==='complete')showPanel('complete-panel','complete',[{label:'Сыграть главу снова',action:'replay'},{label:'Выбор главы',action:'ask-chapters-complete'},{label:'Главное меню',action:'ask-main-complete'}]);else setPause();break;case'replay':openChapterAt(0,true);break;case'ask-chapters-complete':showExitConfirm('chapters','complete');break;case'ask-main-complete':showExitConfirm('main','complete');break;case'credits-menu':setMainMenu();break;}}
function handleMenuKey(k){if(k==='escape'){if(uiMode==='pause'){closeMenus();uiMode='playing';}else if(uiMode==='confirmExit'){if(confirmReturn==='complete')showPanel('complete-panel','complete',[{label:'Сыграть главу снова',action:'replay'},{label:'Выбор главы',action:'ask-chapters-complete'},{label:'Главное меню',action:'ask-main-complete'}]);else setPause();}else if(uiMode==='confirmRestart')setChapterActions();else if(uiMode==='chapters'||uiMode==='controls')setMainMenu();else if(uiMode==='chapterActions')setChapters(true);else if(uiMode==='complete')showExitConfirm('main','complete');else if(uiMode==='credits'&&creditsReady)activateMenuItem('credits-menu');return;}if(uiMode==='chapters'){if(k==='arrowup'||k==='w'){moveChapterSelection(-1);return;}if(k==='arrowdown'||k==='s'){moveChapterSelection(1);return;}if(k==='enter'||k===' '){if(document.activeElement?.closest('#chapter-items'))activateMenuItem(menuItems[menuSelection]?.action);else selectChapterFromCard(selectedChapter);return;}return;}if(k==='arrowup'||k==='w'){moveSelection(-1);return;}if(k==='arrowdown'||k==='s'){moveSelection(1);return;}if(k==='enter'||k===' '){if(menuItems[menuSelection]&&!menuItems[menuSelection].disabled)activateMenuItem(menuItems[menuSelection].action);}}
function moveChapterSelection(delta){selectedChapter=(selectedChapter+delta+CHAPTERS.length)%CHAPTERS.length;updateChapterSelection({scroll:true,focus:true});}
function moveSelection(delta){if(!menuItems.length)return;let next=menuSelection;for(let i=0;i<menuItems.length;i++){next=(next+delta+menuItems.length)%menuItems.length;if(!menuItems[next].disabled){menuSelection=next;updateListHighlight();return;}}}
function axis(){const right=keys.has('d')||keys.has('arrowright'),left=keys.has('a')||keys.has('arrowleft');return right===left?0:right?1:-1;}
function approach(v,target,amount){return v<target?Math.min(target,v+amount):Math.max(target,v-amount);}
function findWallAt(x,y){if(activeChapter===0)return null;return (room.walls||[]).find(w=>{const ww=w.w||3;return x+P.playerWidth>=w.x-CLIMB.grabRange&&x<=w.x+ww+CLIMB.grabRange&&y+P.playerHeight>w.top&&y<w.bottom;})||null;}
function hookPathClear(tx,ty,target){const ox=player.x+P.playerWidth/2,oy=player.y+P.playerHeight/2,dist=Math.hypot(tx-ox,ty-oy),steps=Math.max(2,Math.ceil(dist*2));for(let i=1;i<steps-1;i++){const t=i/steps,x=ox+(tx-ox)*t,y=oy+(ty-oy)*t;for(const wall of room.walls||[]){if(wall===target.wall)continue;const right=wall.x+(wall.w||3);if(x>wall.x+.15&&x<right-.15&&y>wall.top+.15&&y<wall.bottom-.15)return false;}for(let j=0;j<room.platforms.length;j++){if(j===target.platform)continue;const [a,b,top,type='solid']=room.platforms[j];if(type==='grid')continue;if(x>a+.1&&x<b-.1&&y>top+.2&&y<top+3)return false;}}return true;}
function findHookTarget(){if(activeChapter===0||hook||climbWall)return null;const ox=player.x+P.playerWidth/2,oy=player.y+P.playerHeight/2,worldTarget=mouseArt.x+cameraX,localTarget=(worldTarget-roomOrigin)/roomOrientation,dx=localTarget-ox,dy=mouseArt.y+cameraY-oy,len=Math.hypot(dx,dy);if(len<.1)return null;const ux=dx/len,uy=dy/len;for(let d=.75;d<=HOOK.maxLength;d+=.75){const sx=ox+ux*d,sy=oy+uy*d;for(const [ax,ay] of room.anchors||[]){if(Math.hypot(sx-ax,sy-ay)<=HOOK.captureRadius){const target={x:ax,y:ay,type:'anchor'};target.length=Math.hypot(ax-ox,ay-oy);if(target.length<=HOOK.maxLength&&hookPathClear(ax,ay,target))return target;}}for(const wall of room.walls||[]){const w=wall.w||3;if(sx<wall.x-HOOK.captureRadius||sx>wall.x+w+HOOK.captureRadius||sy<wall.top-HOOK.captureRadius||sy>wall.bottom+HOOK.captureRadius)continue;let x=Math.max(wall.x,Math.min(wall.x+w,sx)),y=Math.max(wall.top,Math.min(wall.bottom,sy));if(sx>=wall.x&&sx<=wall.x+w&&sy>=wall.top&&sy<=wall.bottom){const edge=[[Math.abs(sx-wall.x),wall.x,sy],[Math.abs(sx-wall.x-w),wall.x+w,sy],[Math.abs(sy-wall.top),sx,wall.top],[Math.abs(sy-wall.bottom),sx,wall.bottom]].sort((a,b)=>a[0]-b[0])[0];x=edge[1];y=edge[2];}if(Math.hypot(sx-x,sy-y)>HOOK.captureRadius)continue;const target={x,y,type:'wall',wall};target.length=Math.hypot(x-ox,y-oy);if(target.length<=HOOK.maxLength&&hookPathClear(x,y,target))return target;}for(let j=0;j<room.platforms.length;j++){const [a,b,top,type='solid']=room.platforms[j];if(type==='grid'||sx<a-HOOK.captureRadius||sx>b+HOOK.captureRadius||Math.abs(sy-top)>HOOK.captureRadius)continue;const target={x:Math.max(a,Math.min(b,sx)),y:top,type:'platform',platform:j};target.length=Math.hypot(target.x-ox,target.y-oy);if(target.length<=HOOK.maxLength&&hookPathClear(target.x,target.y,target))return target;}}return null;}
function castHook(){if(hook||climbWall)return;flashHint('hook','Удерживай <kbd>ЛКМ</kbd>, чтобы подтянуть трос к минимуму. Отпусти, чтобы выпустить больше троса. <kbd>ПКМ</kbd> — отцепиться.');hookHintSeen=true;const target=findHookTarget();if(!target)return;hook={x:target.x,y:target.y,length:target.length,minCandidate:target.length,minimumLength:null,extendedOnce:false,extending:false};player.onGround=false;player.groundPlatform=-1;toast('КРЮК ЗАЦЕПИЛСЯ',.65);}
function constrainRope(){if(!hook)return;const cx=player.x+P.playerWidth/2,cy=player.y+P.playerHeight/2,dx=cx-hook.x,dy=cy-hook.y,d=Math.hypot(dx,dy);if(d<=hook.length)return;const nx=dx/d,ny=dy/d;player.x=hook.x+nx*hook.length-P.playerWidth/2;player.y=hook.y+ny*hook.length-P.playerHeight/2;const radial=player.vx*nx+player.vy*ny;if(radial>0){player.vx-=radial*nx;player.vy-=radial*ny;}}
function collideClimbWalls(oldX){if(activeChapter===0||climbWall)return false;for(const w of room.walls||[]){const ww=w.w||3;if(player.y+P.playerHeight<=w.top||player.y>=w.bottom)continue;if(oldX+P.playerWidth<=w.x&&player.x+P.playerWidth>w.x){player.x=w.x-P.playerWidth;player.vx=0;return true;}if(oldX>=w.x+ww&&player.x<w.x+ww){player.x=w.x+ww;player.vx=0;return true;}}return false;}
function wallSideContact(p,tolerance=1){if(activeChapter===0)return null;for(const w of room.walls||[]){const ww=w.w||3;if(p.y+P.playerHeight<=w.top||p.y>=w.bottom)continue;if(Math.abs(p.x+P.playerWidth-w.x)<=tolerance||Math.abs(p.x-(w.x+ww))<=tolerance)return w;}return null;}
addEventListener('keydown',e=>{
 const k=e.key.toLowerCase();if([' ','arrowleft','arrowright','arrowup','arrowdown','a','d','w','s','shift','r','enter','escape'].includes(k))e.preventDefault();
 if(uiMode!=='playing'){if(!e.repeat)handleMenuKey(k);return;}
 const fresh=!keys.has(k);keys.add(k);
 if(k==='escape'&&fresh){setPause();keys.clear();return;}
 if(k==='r'&&fresh){flashHint('restart','<kbd>R</kbd> — ПЕРЕЗАПУСК КОМНАТЫ');resetCurrentRoom();return;}
 if((k==='w'||k==='arrowup')&&fresh&&activeChapter>0){flashHint('climb','<kbd>SHIFT</kbd> + <kbd>W</kbd>/<kbd>↑</kbd> — КАРАБКАТЬСЯ');}
 if((k===' '||k==='spacebar')&&fresh){const jumpWall=activeChapter>0&&!hook&&!player.onGround?(climbWall||wallSideContact(player)):null;if(jumpWall){const away=player.x+P.playerWidth/2<jumpWall.x?-1:1;climbWall=null;player.onGround=false;player.groundPlatform=-1;player.vx=away*82;player.vy=-P.jumpVelocity;player.face=away;player.braking=false;player.wallJumpLock=.28;player.climbMoving=false;flashHint('wallJump','<kbd>SPACE</kbd> — ОТТАЛКИВАНИЕ ОТ СТЕНЫ');}else if(player.onGround){flashHint('jump','<kbd>SPACE</kbd> — ПРЫЖОК');player.vy=-P.jumpVelocity;player.onGround=false;player.runTime=0;}}
 if((k==='s'||k==='arrowdown')&&fresh){if(!(activeChapter>0&&climbWall)){flashHint('drop','<kbd>S</kbd> / <kbd>↓</kbd> — СПУСТИТЬСЯ С РЕШЁТКИ');dropThrough();}}
 if(k==='shift'){flashHint('brake','<kbd>SHIFT</kbd> — ТОРМОЗ НА ЗЕМЛЕ');heldBrake=true;}
});
addEventListener('keyup',e=>{const k=e.key.toLowerCase();keys.delete(k);if(k==='shift')heldBrake=false;});
function updateMouse(e){const r=canvas.getBoundingClientRect();mouseArt={x:(e.clientX-r.left)/r.width*320,y:(e.clientY-r.top)/r.height*180};}
canvas.addEventListener('mousemove',updateMouse);canvas.addEventListener('contextmenu',e=>{if(activeChapter>0)e.preventDefault();});
canvas.addEventListener('mousedown',e=>{if(uiMode!=='playing'||activeChapter===0)return;updateMouse(e);if(e.button===2){if(hook){hook=null;toast('КРЮК ОТПУЩЕН',.7);}return;}if(e.button===0){leftMouseDown=true;if(hook){hook.extending=false;}else{castHook();if(!hook)leftMouseDown=false;}}});
addEventListener('mouseup',e=>{if(e.button===0){leftMouseDown=false;if(hook)hook.extending=true;}});
addEventListener('blur',()=>{keys.clear();heldBrake=false;if(leftMouseDown){leftMouseDown=false;if(hook)hook.extending=true;}});
function animationFor(p){
  if(!p.onGround)return p.vy<-20?'jump':'fall';
  if(p.braking&&Math.abs(p.vx)>10)return 'brake';
  const v=Math.abs(p.vx);if(v<7)return Math.sin(time*1.3)>0.85?'idle2':'idle';
  if(v<P.maxSpeed*.55)return 'walk';
  const ratio=Math.min(1,v/P.maxSpeed);return Math.floor(p.runTime*(1.5+ratio*1.2))%2?'run2':'run';
}
function transitionRoom(){
  if(roomIndex>=ROOMS.length-1){showComplete();return;}
  const old=room,exit=old.exit,boundary=worldX(exit.x),nextDirection=roomOrientation*exit.dir,nextIndex=roomIndex+1,next=ROOMS[nextIndex];
  const overshoot=(player.x-exit.x)*exit.dir;
  const newOrigin=boundary-nextDirection*next.start[0];
  if(hook){const hookWorld=worldX(hook.x);hook.x=(hookWorld-newOrigin)/nextDirection;}
  roomPlacements[nextIndex]={origin:newOrigin,orientation:nextDirection};
  if(nextDirection!==roomOrientation)closedDoors=[];
  closedDoors.push({x:boundary-nextDirection*11,direction:nextDirection,age:0,closing:false});
  roomIndex=nextIndex;room=next;roomOrigin=newOrigin;roomOrientation=nextDirection;
  player.x=next.start[0]+overshoot;player.dropPlatform=null;player.groundPlatform=supportIndex(player);
  roomEntryX=next.start[0];lockBoundaryWorld=boundary;lockWorldDirection=nextDirection;checkpointReached=false;roomExitArmed=nextIndex!==3;
  cameraBlend=.5;saveProgress(roomIndex);roomName.textContent=room.name;document.querySelector('.room-info .chapter').textContent='ГЛАВА 0'+(activeChapter+1);showTitle();if(activeChapter===1&&roomIndex===2&&!hookHintSeen){flashHint('hook','Удерживай <kbd>ЛКМ</kbd>, чтобы подтянуть трос к минимуму. Отпусти, чтобы выпустить больше троса. <kbd>ПКМ</kbd> — отцепиться.');hookHintSeen=true;}toast('КОМНАТА '+String(roomIndex+1).padStart(2,'0'),1.05);
}
function currentBounds(){let min=Infinity,max=-Infinity;for(const item of placementsForView()){const a=item.place.origin,b=item.place.origin+item.place.orientation*item.room.width;min=Math.min(min,a,b);max=Math.max(max,a,b);}return {min:Number.isFinite(min)?min:0,max:Number.isFinite(max)?max:320};}
function beginFinalRunout(){if(finalRunout)return;keys.clear();heldBrake=false;hook=null;climbWall=null;player.vy=0;player.onGround=true;player.face=1;finalRunout={elapsed:0,cameraX,cameraY};}
function update(dt){
  if(uiMode!=='playing'||gameOver)return;
  time+=dt;
  if(finalRunout){finalRunout.elapsed+=dt;player.vx=150;player.vy=0;player.onGround=true;player.runTime+=dt*(.5+Math.abs(player.vx)/P.maxSpeed*2.4);player.x+=player.vx*roomOrientation*dt;cameraX=finalRunout.cameraX;cameraY=finalRunout.cameraY;if(finalRunout.elapsed>=1.35)showComplete();return;}
  if(hook){const d=Math.hypot(player.x+P.playerWidth/2-hook.x,player.y+P.playerHeight/2-hook.y);if(hook.minimumLength===null)hook.minCandidate=Math.min(hook.minCandidate??d,d);if(leftMouseDown){hook.extending=false;const floor=hook.minimumLength===null?hook.minCandidate:hook.minimumLength;hook.length=Math.max(floor,hook.length-HOOK.reelInSpeed*dt);}else if(hook.extending){const before=hook.length;hook.length=Math.min(HOOK.maxLength,hook.length+HOOK.reelOutSpeed*dt);if(hook.length>before)hook.extendedOnce=true;}}
  const p=player,dir=axis(),oldY=p.y,wasGround=p.onGround;p.climbMoving=false;p.wallJumpLock=Math.max(0,p.wallJumpLock-dt);
  if(climbWall&&!heldBrake)climbWall=null;
  if(activeChapter>0&&!hook&&!climbWall&&heldBrake&&stamina>=CLIMB.regrab&&p.wallJumpLock<=0){const wall=findWallAt(p.x,p.y);if(wall&&(keys.has('w')||keys.has('arrowup')||!p.onGround)){climbWall=wall;p.climbTime=0;p.onGround=false;p.vx=0;p.vy=0;p.face=(p.x+P.playerWidth/2<wall.x)?1:-1;p.x=p.face>0?wall.x-P.playerWidth:wall.x+wall.w;flashHint('climb','<kbd>SHIFT</kbd> + <kbd>W</kbd>/<kbd>↑</kbd> — КАРАБКАТЬСЯ');}}
  const climbing=!!climbWall;
  if(climbing){const w=climbWall;p.x=p.face>0?w.x-P.playerWidth:w.x+(w.w||3);p.vx=0;p.vy=0;p.onGround=false;const vertical=(keys.has('w')||keys.has('arrowup')? -1:0)+(keys.has('s')||keys.has('arrowdown')?1:0),oldClimbY=p.y,nextClimbY=Math.max(w.top-P.playerHeight,Math.min(w.bottom-P.playerHeight,p.y+vertical*CLIMB.speed*dt));p.climbMoving=Math.abs(nextClimbY-oldClimbY)>.001;if(p.climbMoving)p.climbTime+=dt;p.y=nextClimbY;stamina=Math.max(0,stamina-CLIMB.drain*dt);if(stamina<=0){climbWall=null;redFlash=CLIMB.redFlash;p.vy=8;toast('ХВАТ СОРВАЛСЯ',.9);}else if(p.y<=w.top-P.playerHeight+.1){climbWall=null;p.onGround=supportIndex(p)>=0;}}
  else if(activeChapter>0&&p.onGround&&!hook)stamina=Math.min(CLIMB.max,stamina+CLIMB.recover*dt);
  if(dir!==0){p.face=dir;flashHint('move','<kbd>A</kbd>/<kbd>←</kbd> НАЗАД &nbsp; <kbd>D</kbd>/<kbd>→</kbd> ВПЕРЁД');}
  if(climbing){p.braking=false;}
  else if(p.onGround){
    if(heldBrake){p.vx=approach(p.vx,0,CONFIG.physics.shiftBrake*dt);p.braking=Math.abs(p.vx)>4;}
    else if(dir){if(Math.abs(p.vx)<.1)p.vx=dir*P.groundAcceleration*dt;else if(Math.sign(p.vx)!==dir)p.vx=approach(p.vx,0,P.reverseGround*dt);else if(onBoostSurface(p)&&dir>0)p.vx=approach(p.vx,dir*BOOST.maxSpeed,(P.groundAcceleration+BOOST.acceleration)*dt);else if(Math.abs(p.vx)>P.maxSpeed)p.vx=approach(p.vx,Math.sign(p.vx)*P.maxSpeed,BOOST.coastDeceleration*dt);else p.vx=approach(p.vx,dir*P.maxSpeed,P.groundAcceleration*dt);p.braking=false;}
    else{p.vx=approach(p.vx,0,Math.abs(p.vx)>P.maxSpeed?BOOST.coastDeceleration*dt:CONFIG.physics.groundRelease*dt);p.braking=false;}
  }else if(hook){p.braking=heldBrake;p.vx*=Math.exp(-HOOK.airDrag*dt);}
  else{
    p.braking=heldBrake;const drag=dir===0?CONFIG.physics.airDragNeutral:(Math.sign(p.vx)===dir?CONFIG.physics.airDragForward:CONFIG.physics.airDragOpposite);p.vx*=Math.exp(-drag*dt);
    if(dir){if(Math.abs(p.vx)<P.baseRunSpeed*.5)p.vx+=dir*CONFIG.physics.airNudgeAcceleration*dt;else p.vx+=dir*CONFIG.physics.airSteerAcceleration*dt;}
  }
  if(hook){const cx=p.x+P.playerWidth/2,cy=p.y+P.playerHeight/2,rx=cx-hook.x,ry=cy-hook.y,r=Math.hypot(rx,ry);if(r>=hook.length-.9){const nx=rx/r,ny=ry/r,tx=-ny,ty=nx,worldDir=dir*roomOrientation,drive=worldDir*(tx*roomOrientation);p.vx+=tx*drive*HOOK.swingAcceleration*dt;p.vy+=ty*drive*HOOK.swingAcceleration*dt;}}
  const speedRatio=Math.abs(p.vx)/P.maxSpeed;
  const priorSideWall=!p.onGround&&!climbing?wallSideContact(p,.05):null;
  const previousX=p.x;let wallHit=false;if(!climbing){p.x+=p.vx*roomOrientation*dt;p.x=Math.max(0,Math.min(room.width-P.playerWidth,p.x));wallHit=collideClimbWalls(previousX);if(wallHit&&hook)hook=null;}
  if(activeChapter===0&&roomIndex===3&&p.x>=235)roomExitArmed=true;
  const crossedRoom=(room.exit.dir>0&&p.x>=room.exit.x&&p.vx*roomOrientation>0)||(room.exit.dir<0&&p.x<=room.exit.x&&p.vx*roomOrientation<0&&(activeChapter!==0||roomIndex!==3||roomExitArmed));
  let transitioned=false;if(crossedRoom&&roomIndex<ROOMS.length-1){transitionRoom();transitioned=true;}
  if(roomEntryX>0&&p.x<roomEntryX){p.x=roomEntryX;if(p.vx*roomOrientation<0)p.vx=0;}
  if(wasGround&&supportIndex(p)<0)p.onGround=false;
  const sideWall=!p.onGround&&!climbing?wallSideContact(p):null;
  if(!p.onGround&&!climbing){p.vy=Math.min(P.maxFallSpeed,p.vy+P.gravity*dt);if(sideWall&&p.vy>=0&&!(wallHit&&priorSideWall!==sideWall)){if(p.vy>P.wallSlideSpeed)p.vy=approach(p.vy,P.wallSlideSpeed,P.wallSlideDeceleration*dt);else p.vy=Math.min(P.wallSlideSpeed,p.vy);}p.y+=p.vy*dt;}
  if(hook){constrainRope();const tetherDistance=Math.hypot(p.x+P.playerWidth/2-hook.x,p.y+P.playerHeight/2-hook.y);if(hook.minimumLength===null)hook.minCandidate=Math.min(hook.minCandidate??tetherDistance,tetherDistance);if(leftMouseDown&&hook.extendedOnce&&hook.minimumLength===null&&hook.length<=hook.minCandidate+.03&&tetherDistance<=hook.minCandidate+.5){hook.minimumLength=hook.minCandidate;hook.length=Math.max(hook.length,hook.minimumLength);}}
  const newFeet=p.y+P.playerHeight;
  if(!wasGround&&p.vy>=0){let landing=-1,bestTop=Infinity;for(let i=0;i<room.platforms.length;i++){const [a,b,top]=room.platforms[i];if(i===p.dropPlatform)continue;if(oldY+P.playerHeight<=top+1&&newFeet>=top&&p.x+P.playerWidth>a+1&&p.x<b-1&&top<bestTop){landing=i;bestTop=top;}}if(landing>=0){p.y=bestTop-P.playerHeight;p.vy=0;p.onGround=true;p.groundPlatform=landing;p.runTime=0;if(heldBrake)p.braking=true;if(hook)hook=null;climbWall=null;}}
  if(p.dropPlatform!==null){const d=room.platforms[p.dropPlatform];if(d&&p.y+P.playerHeight>d[2]+4)p.dropPlatform=null;}
  if(redFlash>0)redFlash=Math.max(0,redFlash-dt);
  if(p.onGround&&Math.abs(p.vx)>1)p.runTime+=dt*(.5+speedRatio*2.4);
  const pose=animationFor(p),ratio=Math.abs(p.vx)/P.maxSpeed;
  if(ratio>=CONFIG.trail.threshold){p.trailClock-=dt;if(p.trailClock<=0){const r=Math.max(0,Math.min(1,(ratio-CONFIG.trail.threshold)/(1-CONFIG.trail.threshold)));const interval=CONFIG.trail.maxInterval+(CONFIG.trail.minInterval-CONFIG.trail.maxInterval)*r;const life=.28+r*(CONFIG.trail.maxLife-.28);trail.push({x:worldX(p.x),y:p.y,face:p.face,frame:pose,life,maxLife:life,colorIndex:p.trailColorCursor++%CONFIG.trail.colors.length,bob:0});p.trailClock=interval;}}else p.trailClock=0;
  for(const t of trail)t.life-=dt;trail=trail.filter(t=>t.life>0);
  const worldCenter=worldX(p.x)+P.playerWidth/2;for(const gate of closedDoors){if(!gate.closing){const passed=gate.direction>0?worldCenter>gate.x+(P.playerWidth/2+3):worldCenter<gate.x-(P.playerWidth/2+3);if(passed)gate.closing=true;}if(gate.closing)gate.age=Math.min(.55,gate.age+dt);}
  if(room.segments){for(let i=segmentIndex+1;i<room.segments.length;i++){if(p.x+P.playerWidth/2>=room.segments[i].x){segmentIndex=i;toast(room.segments[i].name,1.05);break;}}}
  if(room.checkpoints){for(let i=checkpointIndex+1;i<room.checkpoints.length;i++){const cp=room.checkpoints[i];if(p.onGround&&p.x+P.playerWidth/2>=cp.x){checkpointIndex=i;checkpointReached=true;saveProgress(roomIndex);toast('ЧЕКПОИНТ АКТИВИРОВАН',1.7);break;}}}else if(room.checkpoint&&!checkpointReached&&p.x+P.playerWidth/2>=room.checkpoint){checkpointReached=true;toast('ЧЕКПОИНТ АКТИВИРОВАН',1.7);}
  if(p.y>205){resetCurrentRoom();return;}
  if(!transitioned&&roomIndex===ROOMS.length-1){const finished=(room.exit.dir>0&&p.x>=room.exit.x&&p.vx*roomOrientation>0)||(room.exit.dir<0&&p.x<=room.exit.x&&p.vx*roomOrientation<0);if(finished){if(activeChapter===2)beginFinalRunout();else showComplete();}}
  const worldPlayer=worldX(player.x),worldDirection=Math.sign(player.vx)||lockWorldDirection;
  const lead=(58+Math.min(1,Math.abs(player.vx)/P.maxSpeed)*28)*worldDirection;
  let target=worldPlayer+lead-160;const bounds=currentBounds();let minCamera=bounds.min,maxCamera=Math.max(bounds.min,bounds.max-320);
  if(lockBoundaryWorld!==null){if(lockWorldDirection>0)minCamera=Math.max(minCamera,lockBoundaryWorld-160);else maxCamera=Math.min(maxCamera,lockBoundaryWorld+160);}
  target=Math.max(minCamera,Math.min(maxCamera,target));
  const follow=cameraBlend>0?1-Math.pow(.01,dt/.5):1-Math.exp(-dt*5);cameraX+=(target-cameraX)*follow;const verticalLead=room.vertical&&player.x<160&&player.y>-20&&player.y<35?80:player.vy<-8?145:player.vy>10?70:145;const targetY=room.vertical?player.y+P.playerHeight/2-verticalLead:0;cameraY+=(targetY-cameraY)*follow;if(cameraBlend>0)cameraBlend=Math.max(0,cameraBlend-dt);
  if(titleTimer>0){titleTimer-=dt;if(titleTimer<=0)roomTitle.classList.remove('visible');}if(hintTimer>0){hintTimer-=dt;if(hintTimer<=0)hintEl.classList.remove('show');}if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)toastEl.classList.remove('show');}
}

function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function cloud(x,y,scale=1){x=Math.round(x);y=Math.round(y);rect(x+4*scale,y,11*scale,3*scale,'#c7edee');rect(x,y+3*scale,22*scale,4*scale,'#e3f6e7');rect(x+5*scale,y+7*scale,14*scale,2*scale,'#acdce4');}
function drawBackground(){
  rect(0,0,320,180,'#368ac2');
  rect(0,0,320,32,'#2f78b1');rect(0,32,320,32,'#3888bf');rect(0,64,320,38,'#4598c9');rect(0,102,320,30,'#367fae');
  // Puffy block-clouds drift against the camera at a much slower rate.
  const cloudShift=(cameraX*.11)%420;
  for(let i=0;i<5;i++){const x=((i*104-cloudShift+450)%450)-50;cloud(x,18+(i%3)*13,i%2?1:.8);}
  // distant prison-city silhouettes (slow parallax)
  const far=(cameraX*.18)%270;
  for(let i=-1;i<3;i++){
    const x=i*270-far;
    rect(x+14,87,50,42,'#386b8d');rect(x+21,78,34,9,'#3b7194');rect(x+28,70,19,8,'#315e7d');
    for(let wx=x+21;wx<x+60;wx+=11)for(let wy=94;wy<121;wy+=10)rect(wx,wy,4,5,'#75aec1');
    rect(x+84,91,78,39,'#2f6284');rect(x+94,82,55,9,'#376d8d');rect(x+105,75,32,7,'#285675');
    for(let wx=x+94;wx<x+155;wx+=13)for(let wy=98;wy<124;wy+=11)rect(wx,wy,5,5,'#69a0b3');
  }
  // towers, antennae and distant floodlights
  const towerShift=(cameraX*.31)%210;
  for(let i=-1;i<3;i++){
    const x=i*210-towerShift+24;
    rect(x+10,86,4,42,'#355f79');rect(x,77,25,15,'#4c809b');rect(x+2,74,21,4,'#8dc4ca');rect(x+4,79,5,4,'#f5cb70');rect(x+15,79,6,4,'#f5cb70');
    rect(x+1,93,3,35,'#557d91');rect(x+18,93,3,35,'#557d91');rect(x-3,128,31,3,'#31546b');
    rect(x-4,73,34,2,'#779eb0');rect(x+11,64,2,10,'#527c91');rect(x+9,63,6,2,'#f6ca6c');
  }
  // high prison wall and industrial roofline
  rect(0,126,320,13,'#446b7e');rect(0,126,320,2,'#7ea6ab');rect(0,138,320,12,'#2e5067');
  const wallShift=(cameraX*.55)%96;
  for(let x=-96-wallShift;x<340;x+=96){rect(x,117,70,23,'#587d8d');rect(x+4,112,62,7,'#6f919a');rect(x+12,120,10,8,'#324f65');rect(x+39,120,10,8,'#324f65');rect(x+56,121,7,15,'#7899a0');rect(x+2,133,66,2,'#91adb0');}
  // fence mesh, posts, razor-wire shapes and ventilation ducts
  const fenceShift=(cameraX*.68)%38;
  for(let x=-38-fenceShift;x<340;x+=38){rect(x,106,2,35,'#92b3b3');rect(x+4,110,1,25,'#799da5');rect(x+13,110,1,25,'#799da5');rect(x+22,110,1,25,'#799da5');rect(x+31,110,1,25,'#799da5');}
  rect(0,109,320,2,'#a3c1b8');rect(0,135,320,2,'#73979e');
  const ductShift=(cameraX*.82)%150;
  for(let x=-150-ductShift;x<350;x+=150){rect(x+19,101,60,4,'#263f54');rect(x+24,97,45,4,'#4c7484');rect(x+30,94,3,3,'#c0d0b7');rect(x+70,95,3,7,'#253f53');rect(x+6,104,2,7,'#395b6d');}
  // overhead utility pipes and vertical drops
  rect(0,72,320,2,'#587f98');rect(0,75,320,1,'#9ac0c5');
  const pipe=(cameraX*.38)%126;for(let x=-126-pipe;x<340;x+=126){rect(x+15,73,3,22,'#718f9c');rect(x+13,92,7,3,'#d4b66e');rect(x+86,73,3,14,'#718f9c');rect(x+82,85,11,3,'#547588');}
}
function placementsForView(){const list=[];for(let i=Math.max(0,roomIndex-1);i<=roomIndex;i++)if(roomPlacements[i])list.push({room:ROOMS[i],place:roomPlacements[i],index:i});const preview=nextPlacement();if(preview)list.push({room:ROOMS[roomIndex+1],place:preview,index:roomIndex+1});return list;}
function worldPlatformSpans(){const spans=[];for(const item of placementsForView()){for(const [a,b,y,type='solid'] of item.room.platforms){const x1=item.place.origin+item.place.orientation*a,x2=item.place.origin+item.place.orientation*b;spans.push({left:Math.min(x1,x2),right:Math.max(x1,x2),y,type});}}
  spans.sort((a,b)=>a.y-b.y||a.type.localeCompare(b.type)||a.left-b.left);const merged=[];for(const span of spans){const last=merged[merged.length-1];if(last&&last.y===span.y&&last.type===span.type&&span.left<=last.right+1)last.right=Math.max(last.right,span.right);else merged.push({...span});}return merged;}
function drawPlatforms(){
  for(const span of worldPlatformSpans()){
    const sx=Math.round(span.left-cameraX),ex=Math.round(span.right-cameraX);if(ex<=0||sx>=320||ex-sx<1)continue;const y=Math.round(span.y-cameraY),w=ex-sx;if(y>185||y+32<0)continue;
    if(span.type==='grid'){
      rect(sx,y,w,2,'#d9c879');rect(sx,y+2,w,4,'#273f52');rect(sx,y+2,w,1,'#66c5ce');
      const first=Math.ceil(span.left/4)*4;for(let wx=first;wx+3<span.right;wx+=4){const x=Math.round(wx-cameraX);if(x>=sx&&x+3<=ex){rect(x,y+2,1,4,'#7da4a6');rect(x+2,y+4,1,2,'#426879');}}
      rect(sx,y+6,w,2,'#1b3143');if(w>=4){rect(sx,y-2,2,2,'#ffc451');rect(ex-4,y-2,2,2,'#ffc451');}
    }else{
      rect(sx,y,w,3,'#597c91');rect(sx,y,w,1,'#d4ddbc');rect(sx,y+3,w,8,'#34576d');rect(sx,y+4,w,2,'#52778a');rect(sx,y+11,w,17,'#29485d');rect(sx,y+28,w,2,'#76a1a5');
      const braceStart=Math.ceil(span.left/24)*24;for(let wx=braceStart;wx+7<span.right;wx+=24){const x=Math.round(wx-cameraX);if(x>=sx&&x+7<=ex){rect(x+4,y+11,3,17,'#365b70');rect(x+2,y+6,2,2,'#d1c77f');rect(x+5,y+6,2,2,'#d1c77f');}}
      const rivetStart=Math.ceil(span.left/16)*16;for(let wx=rivetStart;wx+4<=span.right;wx+=16){const x=Math.round(wx-cameraX);if(x>=sx&&x+4<=ex)rect(x,y+1,4,1,'#a7c4bb');}
    }
  }
  const p=room,place=roomPlacements[roomIndex];
  function marker(x,y,color,w=3,h=2){const screen=Math.round(place.origin+place.orientation*x-cameraX);rect(screen,y-cameraY,w,h,color);}
  if(p.paint)for(let x=p.paint[0];x<p.paint[1];x+=5)marker(x,143,'#f2ae59');if(p.finalPaint)for(let x=p.finalPaint[0];x<p.finalPaint[1];x+=5)marker(x,143,'#f2ae59');
  if(p.checkpoint){const x=Math.round(place.origin+place.orientation*p.checkpoint-cameraX),baseY=p.checkpointY??145,y=baseY-21-cameraY;rect(x,y,2,21,'#c3f1cf');rect(x+2,y+2,8,6,checkpointReached?'#ffda67':'#64d6bb');rect(x+4,y+4,3,2,'#fff2b6');rect(x-3,baseY-1-cameraY,8,2,'#a7c6b9');}if(p.checkpoints)p.checkpoints.forEach((cp,i)=>{const x=Math.round(place.origin+place.orientation*cp.x-cameraX),y=cp.feet-21-cameraY,lit=i<=checkpointIndex;rect(x,y,2,21,'#c3f1cf');rect(x+2,y+2,8,6,lit?'#ffda67':'#64d6bb');rect(x+4,y+4,3,2,'#fff2b6');rect(x-3,cp.feet-1-cameraY,8,2,'#a7c6b9');});
  if(p.turn){const x=Math.round(place.origin+place.orientation*((p.turn[0]+p.turn[1])/2)-cameraX);rect(x,138-cameraY,3,7,'#d3ac61');rect(x-5,135-cameraY,12,3,'#f4d48a');rect(x-2,136-cameraY,5,1,'#33566a');}
}
function drawSignals(){const seen=new Set();for(const item of placementsForView())for(const lx of item.room.signals){const wx=item.place.origin+item.place.orientation*lx,key=Math.round(wx);if(seen.has(key))continue;seen.add(key);const x=Math.round(wx-cameraX);if(x< -10||x>330)continue;rect(x,129-cameraY,3,16,'#567a89');rect(x-3,124-cameraY,9,8,'#24475b');const pulse=Math.floor(visualClock*3+wx)%2;rect(x-2,125-cameraY,7,5,pulse?'#ff604f':'#ffad4b');rect(x,126-cameraY,3,2,'#fff2a0');rect(x-5,144-cameraY,13,2,'#aac2b3');}}
function drawClosedDoors(){for(const gate of closedDoors){const x=Math.round(gate.x-cameraX);if(x< -14||x>334)continue;const t=Math.min(1,gate.age/.55),panel=Math.round(21*t);rect(x-5,102-cameraY,2,44,'#244357');rect(x+4,102-cameraY,2,44,'#244357');rect(x-3,103-cameraY,6,panel,'#6d8990');rect(x-3,145-panel-cameraY,6,panel,'#587883');for(let y=108;y<102+panel;y+=5)rect(x-2,y-cameraY,4,1,'#a9c4bd');for(let y=145-panel;y<142;y+=5)rect(x-2,y-cameraY,4,1,'#a9c4bd');rect(x-7,143-cameraY,16,2,'#e6c874');}}
function spritePosition(obj){const center=Math.round(obj.x+P.playerWidth/2);return {cx:center,top:Math.round(obj.y+P.playerHeight-22),left:center-9};}
function drawSprite(obj,frame,alpha=1,tintIndex=-1,bob=0){
  const img=tintIndex===-2?redSprites[frame]:tintIndex>=0?(tintedSprites[frame]&&tintedSprites[frame][tintIndex]):sprites[frame];
  if(!img)return;
  if(img instanceof HTMLImageElement&&(!img.complete||!img.naturalWidth))return;
  if(img instanceof HTMLCanvasElement&&!img.width)return;
  const {cx,top}=spritePosition(obj);ctx.save();ctx.globalAlpha=alpha;
  if(obj.face<0){ctx.translate(cx,0);ctx.scale(-1,1);ctx.drawImage(img,-9,top+bob,18,22);}
  else ctx.drawImage(img,cx-9,top+bob,18,22);
  ctx.restore();
}
function drawTrail(){for(const ghost of trail){const age=ghost.life/ghost.maxLife;const alpha=.74*Math.pow(age,1.25);drawSprite({...ghost,x:Math.round(ghost.x-cameraX),y:ghost.y-cameraY},ghost.frame,alpha,ghost.colorIndex,ghost.bob);}}
function drawPlayer(){const p=player,pose=climbWall?(Math.floor(p.climbTime*8)%2?'climb-b':'climb-a'):animationFor(p),pos={...p,x:Math.round(worldX(p.x)-cameraX),y:p.y-cameraY},runPose=pose==='run'||pose==='run2',bob=p.onGround&&runPose?Math.round(Math.sin(p.runTime*3.2)*.35):0;drawSprite(pos,pose,1,redFlash>0?-2:-1,bob);}
function drawChapterDetails(){if(activeChapter===0)return;for(const item of placementsForView()){for(const w of item.room.walls||[]){const x=Math.round(item.place.origin+item.place.orientation*w.x-cameraX),ww=w.w||3,top=w.top-cameraY;rect(x,top,ww,w.bottom-w.top,'#4b7787');rect(x-2,top,ww+4,2,'#f2c86c');for(let y=w.top+4;y<w.bottom;y+=6){rect(x,y-cameraY,ww,1,'#87bcc0');rect(x-2,y+2-cameraY,2,2,'#2b5267');}}for(const [ax,ay] of item.room.anchors||[]){const x=Math.round(item.place.origin+item.place.orientation*ax-cameraX),sy=ay-cameraY;rect(x-3,sy-1,7,3,'#8abac0');rect(x-1,sy-3,3,2,'#ffcf65');rect(x,sy,2,3,'#ffc45b');}}if(hook){const sx=worldX(player.x+P.playerWidth/2)-cameraX,sy=player.y+P.playerHeight/2-cameraY,ax=worldX(hook.x)-cameraX,ay=hook.y-cameraY,dist=Math.hypot(ax-sx,ay-sy),sag=Math.min(18,Math.max(0,hook.length-dist)*.22);ctx.strokeStyle='#d8e8cf';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(Math.round(sx)+.5,Math.round(sy)+.5);if(sag>1)ctx.quadraticCurveTo(Math.round((sx+ax)/2)+.5,Math.round((sy+ay)/2+sag)+.5,Math.round(ax)+.5,Math.round(ay)+.5);else ctx.lineTo(Math.round(ax)+.5,Math.round(ay)+.5);ctx.stroke();rect(ax-1,ay-1,3,3,'#ffe28a');}if(activeChapter>0&&(climbWall||stamina<CLIMB.max-.02)){const x=Math.round(worldX(player.x+P.playerWidth/2)-cameraX)-7,y=Math.round(player.y-5-cameraY),w=14;rect(x-1,y-1,w+2,4,'#18394a');rect(x,y,w,2,'#405866');rect(x,y,Math.max(0,Math.round(w*stamina/CLIMB.max)),2,stamina<.8?'#ff7961':'#87e4c8');}}
function drawShaftBackground(){rect(0,0,320,180,'#17364b');for(let i=0;i<8;i++){const x=Math.round(((i*52-cameraX*.28)%420+420)%420)-50;rect(x,0,3,138,'#244b60');rect(x+4,0,1,138,'#4c7381');rect(x+8,20,2,103,'#315b6d');rect(x+13,48,7,3,'#527787');rect(x+15,40,2,8,'#527787');const lamp=Math.floor(visualClock*3+i)%4;rect(x+1,67,5,4,lamp===0?'#ff5f50':'#a64643');}for(let y=28;y<132;y+=32){rect(0,y,320,2,'#315569');rect(0,y+3,320,1,'#537888');}const pipe=Math.round(cameraX*.38)%96;for(let x=-96-pipe;x<340;x+=96){rect(x+20,0,4,42,'#496c7b');rect(x+18,39,8,3,'#91aeb0');rect(x+63,80,5,55,'#345c6f');rect(x+60,80,11,2,'#7597a1');}}
function verticalReveal(){if(!room.vertical)return 0;return Math.max(0,Math.min(1,(room.outroStartY-player.y)/(room.outroStartY-room.outroEndY)));}
function drawFinalRouteBackdrop(){const drift=Math.round(cameraX*.08)%96;rect(0,123,320,57,'#24506a');for(let i=-1;i<5;i++){const x=i*88-drift;rect(x+5,106,54,38,'#315d78');rect(x,101,66,7,'#50758a');rect(x+12,113,5,8,'#78a0a6');rect(x+36,113,5,8,'#78a0a6');rect(x+6,140,64,3,'#1d425c');}rect(0,96,320,4,'#6f9ba0');rect(16,89,288,2,'#92b8b1');for(let x=16;x<320;x+=24){rect(x,90,2,9,'#628b94');}const bridge=Math.round(cameraX*.14)%170;for(let i=-1;i<3;i++){const x=i*170-bridge;rect(x+27,79,88,4,'#789ba0');rect(x+34,72,3,7,'#6d8d96');rect(x+105,72,3,7,'#6d8d96');rect(x+31,83,3,12,'#385c71');rect(x+108,83,3,12,'#385c71');}for(const x of [34,270]){rect(x,75,5,38,'#40657a');rect(x-5,69,15,8,'#668b98');rect(x-2,66,9,3,'#c5d2ac');rect(x+1,71,3,3,'#ffbd5c');}rect(246,91,40,3,'#d6c474');rect(250,84,3,9,'#74949a');rect(279,84,3,9,'#74949a');}
function drawVerticalShaftOverlay(){const alpha=1-verticalReveal();if(alpha<=.015)return;ctx.save();ctx.globalAlpha=alpha;rect(0,0,320,180,'#102b3c');rect(0,0,15,180,'#20475a');rect(305,0,15,180,'#20475a');rect(15,0,3,180,'#5c7f89');rect(302,0,3,180,'#5c7f89');rect(21,0,4,180,'#294e61');rect(295,0,4,180,'#294e61');for(let y=Math.floor(cameraY/44)*44-44;y<cameraY+200;y+=44){const sy=Math.round(y-cameraY);rect(15,sy,290,3,'#355c6e');rect(18,sy+4,284,1,'#71939a');rect(28,sy+7,6,2,'#547987');rect(281,sy+7,8,2,'#547987');}for(let i=0;i<4;i++){const x=50+i*72,offset=Math.round(((visualClock*12+i*37)%150));rect(x,offset-50,4,78,'#31596c');rect(x+5,offset-48,2,56,'#587986');rect(x-3,offset+24,11,3,'#7e9ca0');rect(x+1,offset+9,3,3,Math.floor(visualClock*3+i)%3===0?'#ff6853':'#a14543');}ctx.restore();}
function drawBoostStrips(){if(activeChapter!==2)return;const place=roomPlacements[roomIndex];for(const [a,b] of room.boostZones||[]){const mid=(a+b)/2,ground=room.platforms.find(([x1,x2])=>mid>=x1&&mid<=x2),worldA=place.origin+place.orientation*a,worldB=place.origin+place.orientation*b,sx=Math.max(0,Math.round(Math.min(worldA,worldB)-cameraX)),ex=Math.min(320,Math.round(Math.max(worldA,worldB)-cameraX));if(ex<=sx)continue;const y=(ground?.[2]??145)-cameraY,w=ex-sx;rect(sx,y-3,w,2,'#fff3a1');rect(sx,y-1,w,3,'#ff8c36');rect(sx,y+2,w,2,'#ffdb68');for(let x=sx+7;x<ex-3;x+=12){rect(x,y-2,3,1,'#fff8cf');rect(x+3,y,4,1,'#ffbd58');}rect(sx,y-5,3,9,'#fff0a0');rect(ex-3,y-5,3,9,'#fff0a0');rect(sx+3,y-4,2,7,'#f6b842');rect(ex-5,y-4,2,7,'#f6b842');}}
function drawFenceDetails(){if(activeChapter!==2)return;for(const wall of room.walls||[]){if(!wall.fence)continue;const x=Math.round(worldX(wall.x)-cameraX),top=wall.top-cameraY,w=wall.w||3,h=wall.bottom-wall.top;rect(x,top,w,h,'#34576a');for(let bx=x+2;bx<x+w;bx+=4){rect(bx,top+2,1,h-4,'#a4c2b9');rect(bx+1,top+2,1,h-4,'#597c87');}for(let y=top+5;y<top+h;y+=8){rect(x,y,w,2,'#d1c980');rect(x+1,y+2,w-2,1,'#203e55');}rect(x-2,top,w+4,3,'#e5d382');rect(x-2,top+h-3,w+4,3,'#e5d382');}}
function drawExteriorRoad(){if(activeChapter!==2)return;const alpha=Math.max(0,Math.min(1,(player.x-room.exteriorStartX)/(room.exteriorEndX-room.exteriorStartX)));if(alpha<=.01)return;ctx.save();ctx.globalAlpha=alpha;rect(0,0,320,180,'#78bed0');rect(0,0,320,28,'#7ac7d5');rect(0,28,320,42,'#8fd2d5');rect(0,70,320,35,'#a6d6c5');rect(0,105,320,40,'#829c79');for(let i=-1;i<5;i++){const x=i*91-Math.round(cameraX*.08)%91;rect(x+6,87,74,40,'#58775e');rect(x,81,88,8,'#739067');rect(x+15,75,52,8,'#829a70');rect(x+21,96,7,8,'#bed09d');rect(x+52,96,7,8,'#bed09d');}rect(0,123,320,10,'#546a62');rect(0,128,320,2,'#d0bd79');for(let x=8;x<320;x+=24)rect(x,138,10,2,'#e6d68b');const gateX=Math.round(40-Math.max(0,cameraX-room.exteriorStartX)*.18);rect(gateX,67,5,58,'#344d5c');rect(gateX-7,62,19,7,'#526d76');rect(gateX-3,68,2,52,'#bdc7a0');rect(gateX+4,68,2,52,'#bdc7a0');rect(gateX-8,118,22,4,'#d7ca83');rect(0,143,320,2,'#e0d294');ctx.restore();}
function drawGameWorld(){drawBackground();if(activeChapter===1){if(room.vertical){drawFinalRouteBackdrop();drawVerticalShaftOverlay();}else drawShaftBackground();}if(activeChapter===2)drawExteriorRoad();drawPlatforms();drawBoostStrips();drawChapterDetails();drawFenceDetails();drawClosedDoors();drawSignals();drawTrail();drawPlayer();}
function drawMenuBackdrop(){const previous=cameraX;cameraX=(visualClock*7)%280;drawBackground();cameraX=previous;rect(0,145,320,3,'#d4ddbc');rect(0,148,320,9,'#34576d');rect(0,157,320,20,'#29485d');for(let x=8;x<320;x+=24){rect(x,159,3,16,'#365b70');rect(x+3,143,2,3,'#f2c767');}for(let x=28;x<320;x+=96){rect(x,128,3,17,'#567a89');rect(x-3,123,9,8,'#24475b');const flash=Math.floor(visualClock*3+x)%2;rect(x-2,124,7,5,flash?'#ff5d50':'#ffbd4c');}const hero={x:34+Math.round(Math.sin(visualClock*1.5)*2),y:125,face:1};drawSprite(hero,Math.floor(visualClock*1.2)%5===0?'idle2':'idle',1,-1);}
function drawReticle(){const x=Math.round(mouseArt.x),y=Math.round(mouseArt.y),valid=!!findHookTarget(),color=valid?'#56ffe1':'#edf2dc',shadow='#173647';rect(x-5,y-1,11,3,shadow);rect(x-1,y-5,3,11,shadow);rect(x-4,y,9,1,color);rect(x,y-4,1,9,color);rect(x-1,y-1,3,3,valid?'#56ffe1':'#ffe7a1');rect(x,y,1,1,'#152b38');}
function drawScene(){if(uiMode==='main'||uiMode==='chapters'||uiMode==='chapterActions'||uiMode==='controls'||uiMode==='confirmRestart')drawMenuBackdrop();else drawGameWorld();if(activeChapter>0&&uiMode==='playing')drawReticle();canvas.style.cursor=activeChapter>0&&uiMode==='playing'?'none':'';}
function drawChapterArt(c,index){const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.setTransform(3,0,0,3,0,0);g.fillStyle=index?'#173f58':'#3b92c9';g.fillRect(0,0,53,30);if(!index){g.fillStyle='#d3f1ed';g.fillRect(8,4,12,2);g.fillRect(5,6,19,2);g.fillStyle='#2d6688';g.fillRect(2,11,14,11);g.fillRect(20,8,18,14);g.fillRect(40,12,12,10);g.fillStyle='#4a8097';g.fillRect(22,5,14,3);g.fillRect(25,3,8,2);g.fillRect(44,8,5,4);g.fillStyle='#f6ce68';for(let x=4;x<14;x+=4)g.fillRect(x,14,2,2);}else if(index===1){g.fillStyle='#254d62';g.fillRect(0,0,53,30);for(let x=5;x<51;x+=12){g.fillStyle='#486d7b';g.fillRect(x,3,5,24);g.fillStyle='#82a7a7';g.fillRect(x+1,4,1,20);g.fillStyle='#ffbc57';g.fillRect(x+2,8+(x%3)*3,2,3);}g.fillStyle='#82b7bc';g.fillRect(7,26,39,2);g.fillStyle='#d48c42';g.fillRect(25,19,5,7);g.fillRect(26,16,3,3);}else{g.fillStyle='#86c5d1';g.fillRect(0,0,53,15);g.fillStyle='#e6efcf';g.fillRect(39,4,6,6);g.fillStyle='#365c74';g.fillRect(0,16,13,12);g.fillRect(14,12,12,16);g.fillRect(27,18,11,10);g.fillRect(40,14,13,14);g.fillStyle='#6d98a4';g.fillRect(0,15,14,2);g.fillRect(14,11,12,2);g.fillRect(39,13,14,2);g.fillStyle='#d2c27c';g.fillRect(12,18,30,2);g.fillStyle='#4c7180';g.fillRect(16,20,2,6);g.fillRect(37,20,2,6);g.fillStyle='#e55a17';g.fillRect(25,20,3,6);g.fillRect(26,18,2,2);}g.fillStyle='#a5c5c1';g.fillRect(0,22,53,1);for(let x=0;x<53;x+=7){g.fillRect(x,20,1,10);g.fillRect(x+3,24,1,6);}g.fillStyle='#435e6f';g.fillRect(0,27,53,3);}
function frame(now){const dt=Math.min(.034,Math.max(.001,(now-lastFrame)/1000));lastFrame=now;if(uiMode==='playing'){update(dt);visualClock+=dt;}else if(uiMode==='credits'){visualClock+=dt;creditsElapsed+=dt;if(!creditsReady&&creditsElapsed>=4.4){creditsReady=true;const item=menuItems.find(x=>x.action==='credits-menu');if(item)item.disabled=false;creditsButton.hidden=false;const button=creditsButton.querySelector('button');if(button){button.disabled=false;button.focus();}updateListHighlight();}}else if(uiMode!=='pause'&&uiMode!=='confirmExit')visualClock+=dt;drawScene();requestAnimationFrame(frame);}
setMainMenu();requestAnimationFrame(frame);
