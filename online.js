// Rooms, turns, timer, songs, chat and reactions
let conn=null,perMove=false,tracks=[];
const online=()=>conn&&conn.open, send=d=>{if(online())conn.send(d)};
const baseStart=startGame,baseMove=makeMove,baseDraw=drawBoard;
startGame=m=>{if(m==='lan'&&!host){if(gameOver){send({type:'rematch'});say('🔁','Rematch requested')}return}if(m!==mode||(m==='lan'&&!screens.game.classList.contains('active'))){score=[0,0,0];starter=1}else if(gameOver)starter=3-starter;perMove=$('timerMode').value==='move';closeModal('resultModal');SIZE=+$('sizeSetting').value;fitBoard();baseStart(m);started=false;stopClock();turn=starter;renderPlayers();updateStatus();showStart();sendState()};
makeMove=(r,c,p)=>{if(board[r][c]||gameOver)return;baseMove(r,c,p);if(perMove&&!gameOver){remaining=[settings.timer,settings.timer];updateTimers();startClock();sendState()}};
drawBoard=()=>{baseDraw();if(lastMove)$('board').children[lastMove[0]*SIZE+lastMove[1]]?.classList.add('last')};
play=(r,c)=>{if(!started||gameOver||board[r][c])return;if(mode==='lan'){if(turn!==(host?1:2)||!online())return;if(!host)return send({type:'move',r,c})}else if(mode==='ai'&&turn===2)return;makeMove(r,c,turn);if(!gameOver&&mode==='ai'&&turn===2)setTimeout(aiMove,350)};
startClock=()=>{stopClock();if(!settings.timer)return;clock=setInterval(()=>{if(gameOver)return;remaining[turn-1]=Math.max(0,remaining[turn-1]-1);updateTimers();if(!remaining[turn-1]&&(mode!=='lan'||host))finish(3-turn,'Time has run out.')},1000)};
sendState=()=>{if(host&&mode==='lan')send({type:'state',board,turn,gameOver,remaining,lastMove,settings,perMove,score,started,note:$('resultMessage').textContent,winner:gameOver?winnerState:null})};

// 6-character room codes (PeerJS handles the handshake)
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',ID='link5lexis-';
const status=t=>$('lanStatus').textContent=t;
function leave(){conn=null;peer?.destroy();peer=null;$('roomCode').textContent=''}
function wire(c){conn=c;c.on('open',()=>{closeModal('lanModal');if(host){startGame('lan');if(tracks[current])share()}});c.on('data',d=>receive(d));c.on('close',()=>{say('⚠️','Other player disconnected');stopClock()})}
$('createRoom').onclick=()=>{leave();host=true;const code=Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>ABC[n%32]).join('');status('Creating room…');peer=new Peer(ID+code);peer.on('open',()=>{$('roomCode').textContent=code;status('Share this code and wait for your friend.')});peer.on('connection',c=>{if(online())return c.close();wire(c)});peer.on('error',e=>status('Connection problem: '+e.type+'. Try again.'))};
$('joinRoom').onclick=()=>{const code=$('joinCode').value.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(code))return status('Enter the 6-character code.');leave();host=false;status('Joining…');peer=new Peer();peer.on('open',()=>wire(peer.connect(ID+code,{reliable:true})));peer.on('error',e=>status('Could not join: '+e.type))};
['backMenu','resultMenu'].forEach(i=>$(i).addEventListener('click',()=>{if(mode==='lan')leave();$('audio').pause()}));

function receive(d){
  if(d.type==='move'&&host&&turn===2&&Number.isInteger(d.r)&&Number.isInteger(d.c)&&board[d.r]?.[d.c]===0)makeMove(d.r,d.c,2);
  if(d.type==='rematch'&&host&&gameOver)startGame('lan');
  if(d.type==='start'&&host)begin();
  if(d.type==='chat')say('Friend',String(d.text));
  if(d.type==='emoji')fly(String(d.e).slice(0,4));
  if(host)return;
  if(d.type==='state'){
    const first=mode!=='lan'||!screens.game.classList.contains('active'),ended=gameOver;
    ({board,turn,gameOver,remaining,lastMove,settings,perMove,score,started}=d);if(board.length!==SIZE||$('board').querySelectorAll('.cell').length!==board.length**2){SIZE=board.length;fitBoard();if(!first)buildBoard()}mode='lan';
    if(first){buildBoard();showScreen('game');$('matchTitle').textContent='Online match'}
    drawBoard();renderPlayers();showScore();updateStatus();gameOver||!started?stopClock():startClock();showStart();
    if(!gameOver)closeModal('resultModal');
    else if(!ended){$('resultTitle').textContent=d.winner?`${d.winner===1?settings.name1:settings.name2} wins!`:'It’s a draw!';openModal('resultModal')}
  }
  if(d.type==='state'&&d.gameOver)$('resultMessage').textContent=d.note;
  if(d.type==='song'){load(new Blob([d.data],{type:d.mime}),d.name);if(d.playing)start()}
  if(d.type==='play')start();
  if(d.type==='pause')$('audio').pause();
}

// Song mode
let current=0;const audio=$('audio');
function load(blob,name){URL.revokeObjectURL(audio.src);audio.src=URL.createObjectURL(blob);$('playlist').textContent='♪ '+name}
function start(){audio.play().catch(()=>say('🎵','Press play to hear the song'))}
async function share(){const f=tracks[current];send({type:'song',name:f.name,mime:f.type,data:await f.arrayBuffer(),playing:!audio.paused})}
function pick(i){current=i;load(tracks[i],tracks[i].name);list();start();share()}
function list(){$('playlist').replaceChildren(...tracks.map((f,i)=>{const b=document.createElement('button');b.textContent=(i===current?'▶ ':'♪ ')+f.name;b.onclick=()=>pick(i);return b}))}
$('songs').onchange=e=>{if(online()&&!host)return say('🎵','Only the host can add songs');const ok=[...e.target.files].filter(f=>f.size<=15e6);if(ok.length<e.target.files.length)say('🎵','Songs over 15 MB were skipped');if(ok.length){tracks=ok;pick(0)}};
audio.onplay=()=>{if(host)send({type:'play'})};audio.onpause=()=>{if(host&&!audio.ended)send({type:'pause'})};
audio.onended=()=>{if(tracks.length&&(host||!online()))pick((current+1)%tracks.length)};
$('mute').onclick=()=>{audio.muted=!audio.muted;$('mute').textContent=audio.muted?'🔇 Unmute':'🔊 Mute'};

// Chat and reactions
function say(who,text){const p=document.createElement('div');p.textContent=who+': '+text;$('log').append(p);$('log').scrollTop=1e6}
function fly(e){const s=document.createElement('span');s.className='fly';s.textContent=e;s.style.left=10+Math.random()*75+'%';document.body.append(s);setTimeout(()=>s.remove(),2000)}
for(const e of ['😂','😍','🔥','👏','😮','😢','🎉','❤️']){const b=document.createElement('button');b.textContent=e;b.onclick=()=>{fly(e);send({type:'emoji',e})};$('emojis').append(b)}
function chat(){const t=$('msg').value.trim();if(!t)return;say('You',t);send({type:'chat',text:t});$('msg').value=''}
$('send').onclick=chat;$('msg').onkeydown=e=>{if(e.key==='Enter')chat()};

// Scoreboard (kept until you switch mode or join a new room)
let score=[0,0,0];
function showScore(){const n2=mode==='ai'?'Computer':settings.name2;$('scoreboard').textContent=`🏆 ${settings.name1} ${score[1]} – ${score[2]} ${n2}  •  Draws ${score[0]}`}
const baseFinish=finish,baseRender=renderPlayers;
finish=(p,msg)=>{if(gameOver)return;score[p]++;showScore();baseFinish(p,msg)};
renderPlayers=()=>{baseRender();showScore()};

// Soft move sound, plus sound and animation only for a new move
let soundOn=true,ac=null,lastKey='';
$('saveSettings').addEventListener('click',()=>soundOn=$('soundSetting').value==='on');
document.addEventListener('pointerdown',()=>{ac=ac||new AudioContext();ac.resume()});
function tick(){if(!soundOn||!ac)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.frequency.setValueAtTime(520,t);o.frequency.exponentialRampToValueAtTime(260,t+.12);g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.001,t+.15);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.16)}
const drawLast=drawBoard;
drawBoard=()=>{for(const c of $('board').children)c.classList.remove('last');drawLast();const key=lastMove?lastMove.join()+':'+board.flat().filter(Boolean).length:'';if(key&&key!==lastKey)tick();lastKey=key};

// Board style (each player picks their own)
const THEMES={wood:['#d9b47c','#b98a50','#805c37','#7a5a32'],walnut:['#8a5a3b','#6b4129','#3f2517','#4a2c1a'],green:['#3f8f68','#2c6b4d','#1b4532','#1f5139'],ocean:['#4b89b8','#306690','#1d4263','#234d72'],slate:['#3d4a5f','#2b3546','#161d29','#8494ab'],marble:['#e8e6e1','#cbc8c1','#8f8b84','#97938b']};
function applyBoard(){const t=THEMES[$('boardSetting').value];['--board','--board-pad','--frame','--grid'].forEach((v,i)=>document.documentElement.style.setProperty(v,t[i]))}
$('saveSettings').addEventListener('click',applyBoard);
applyBoard();

// Start button and alternating first player
var started=false,starter=1;
function showStart(){$('startBtn').hidden=started||gameOver}
function begin(){if(started||gameOver)return;if(mode==='lan'&&!online())return say('⚠️','Not connected');if(mode==='lan'&&!host)return send({type:'start'});started=true;showStart();updateStatus();startClock();sendState();if(mode==='ai'&&turn===2)setTimeout(aiMove,500)}
$('startBtn').onclick=begin;
const baseStatus=updateStatus,baseAi=aiMove;
updateStatus=()=>{baseStatus();if(!started&&!gameOver)$('statusText').textContent='Tap Start. '+(turn===1?settings.name1:mode==='ai'?'Computer':settings.name2)+' goes first'};
aiMove=()=>{if(started)baseAi()};

// Chat / music tabs and app theme
const social=document.querySelector('.social');
document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>social.dataset.tab=b.dataset.t);
function applyTheme(t){document.documentElement.dataset.theme=t;try{localStorage.setItem('theme',t)}catch(e){}}
$('theme').onchange=e=>applyTheme(e.target.value);
try{const t=localStorage.getItem('theme');if(t){$('theme').value=t;applyTheme(t)}}catch(e){}

// Winning link animation and winner banner
$('startBtn').after($('resultModal'));
const drawWin=drawBoard;
drawBoard=()=>{drawWin();const el=$('board');el.querySelector('.winline')?.remove();if(!gameOver)return;
  const [r,c]=lastMove||[],line=lastMove&&winningLine(r,c,board[r][c]);
  $('resultMessage').textContent=line?'Five connected in a row.':board.flat().every(Boolean)?'The board is full.':'Time has run out.';
  if(!line)return;
  line.sort((a,b)=>a[0]-b[0]||a[1]-b[1]).forEach(([a,b],i)=>{const cell=el.children[a*SIZE+b];cell.classList.add('winning');cell.style.setProperty('--i',i)});
  const [y1,x1]=line[0],[y2,x2]=line[line.length-1];
  el.insertAdjacentHTML('beforeend',`<svg class="winline" viewBox="0 0 ${SIZE} ${SIZE}" aria-hidden="true"><line x1="${x1+.5}" y1="${y1+.5}" x2="${x2+.5}" y2="${y2+.5}" pathLength="1"/></svg>`)};

// Bluetooth play (Android app only, works without data)
const btStatus=t=>$('btStatus').textContent=t;
const btConn={open:false,send(d){if(d.type==='song'){if(d.data.byteLength>5e6)return say('🎵','Over Bluetooth, songs must be under 5 MB');let s='';new Uint8Array(d.data).forEach(n=>s+=String.fromCharCode(n));d={...d,data:btoa(s)}}AndroidBT.send(JSON.stringify(d))}};
const baseLeave=leave;
leave=()=>{if(window.AndroidBT){btConn.open=false;AndroidBT.close()}$('btList').replaceChildren();baseLeave()};
function btReady(){if(window.AndroidBT)return true;btStatus('Bluetooth works only in the installed Android app.');return false}
$('btHost').onclick=()=>{if(!btReady())return;leave();host=true;AndroidBT.host()};
$('btJoin').onclick=()=>{if(!btReady())return;leave();host=false;const list=JSON.parse(AndroidBT.paired());if(list.length)btStatus('Pick the host phone:');$('btList').replaceChildren(...list.map(d=>{const b=document.createElement('button');b.className='secondary-btn';b.textContent=d.name;b.onclick=()=>AndroidBT.join(d.address);return b}))};
function btEvent(type,data){
  if(type==='status')btStatus(data);
  if(type==='open'){conn=btConn;btConn.open=true;closeModal('infoModal');say('📶','Bluetooth connected');if(host){startGame('lan');if(tracks[current])share()}}
  if(type==='data'){const d=JSON.parse(data);if(d.type==='song')d.data=Uint8Array.from(atob(d.data),c=>c.charCodeAt(0));receive(d)}
  if(type==='closed'){btConn.open=false;say('⚠️','Bluetooth disconnected');stopClock()}
}

// Install as an app from the browser
if('serviceWorker' in navigator&&!window.AndroidBT)navigator.serviceWorker.register('sw.js').catch(()=>{});
let installEvent=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('installBtn').hidden=false});
$('installBtn').onclick=async()=>{await installEvent?.prompt();installEvent=null;$('installBtn').hidden=true};

// Board size (applies when the next game starts)
function fitBoard(){document.documentElement.style.setProperty('--n',SIZE)}
$('saveSettings').addEventListener('click',()=>{if(+$('sizeSetting').value!==SIZE&&$('gameScreen').classList.contains('active'))say('📐','New board size starts with the next game')});

// Request reset / request draw: the other player accepts or declines
let pending=null,asked=null;
const inPlay=()=>started&&!gameOver;
$('restartBtn').insertAdjacentHTML('afterend',`<button id="drawBtn" class="${$('restartBtn').className}">🤝 Request draw</button>`);
document.body.insertAdjacentHTML('beforeend','<div class="modal-backdrop" id="askModal"><section class="modal"><h2 id="askTitle"></h2><p id="askText"></p><div class="modal-actions"><button class="primary-btn" id="yes">Accept</button><button class="secondary-btn" id="no">Decline</button></div></section></div>');
function syncButtons(){const on=inPlay();$('restartBtn').textContent=on&&mode!=='ai'?'↻ Request reset':'↻ Restart';$('drawBtn').hidden=!on||mode==='ai';if(!on){pending=asked=null;closeModal('askModal')}}
const apply=what=>{pending=asked=null;if(what==='reset')startGame(mode);else finish(0,'Both players agreed to a draw.')};
function prompt2(what,who){asked=what;$('askTitle').textContent=what==='reset'?'Reset the match?':'Agree to a draw?';$('askText').textContent=who;openModal('askModal')}
function request(what){
  if(!inPlay()||mode==='ai'){if(what==='reset')startGame(mode);return}
  if(mode==='lan'){if(!online())return say('⚠️','Not connected');pending=what;send({type:'ask',what});say('✋',(what==='reset'?'Reset':'Draw')+' request sent')}
  else prompt2(what,`${turn===1?settings.name1:settings.name2} is asking. ${turn===1?settings.name2:settings.name1}, do you accept?`)}
$('restartBtn').onclick=()=>request('reset');
$('drawBtn').onclick=()=>request('draw');
function answer(ok){const what=asked;asked=null;closeModal('askModal');if(!what||!inPlay())return;if(mode==='lan')send({type:'answer',what,ok});if(ok&&(mode!=='lan'||host))apply(what)}
$('yes').onclick=()=>answer(true);
$('no').onclick=()=>answer(false);
const baseReceive=receive;
receive=d=>{
  if(d.type==='ask'){if(inPlay()&&['reset','draw'].includes(d.what))prompt2(d.what,'The other player is asking. Do you accept?');return}
  if(d.type==='answer'){if(pending!==d.what||!inPlay())return;pending=null;say('✋',d.ok?'Request accepted':'Request declined');if(d.ok&&host)apply(d.what);return}
  baseReceive(d)};
const baseShow=showStart,drawAsk=drawBoard;
showStart=()=>{baseShow();syncButtons()};
drawBoard=()=>{drawAsk();if(gameOver)syncButtons()};
