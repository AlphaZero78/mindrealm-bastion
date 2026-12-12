import * as Run from './core/state.js';
import * as Rules from './core/rules.js';
import {makeEncounter,startBattle,stepBattle,itemPreview,useItem,currentResistance} from './core/battle.js';
import {items,inventoryStatus,discardUnits,discardItem} from './core/inventory.js';
import {inventoryBody,itemArt} from './inventory-view.js';
import {eventEffectRows,revealEvent,refreshEventScene} from './event-view.js';
import {developIllustration} from './view/event-illustration.js';
import {compassNames} from './view/terrain-survey.js';
import {controlIcon as mark} from './view/control-icons.js';
import {selectGift} from './nexus-view.js';
import {bindJourney} from './route-view.js';
import {bindChoicePreview} from './view/choice-preview.js';
import {bindWarehouse,bridgeFieldFrame,fadeDepartingPanel,filterArchive,finishInterfaceMotion,matchingControl,railPositions,rememberPage,restorePage,revealContent,syncRails} from './view/interface-motion.js';
import {playActEntry} from './act-transition-view.js';
import {unitEffectText} from './core/unit-details.js';
import * as Catalog from './core/content.js';
import * as Saves from './core/save.js';
import {normalizeDifficulty,difficultyProfile,xpRequirement,upgradeRequirement,CURRENT_DIFFICULTY_REVISION} from './core/difficulty.js';
import {Battlefield} from './view/battlefield.js';
import {AudioDirector} from './view/audio.js';
import {ScreenTransitions} from './view/transitions.js';
import {describeView,passageBetween,routePoint} from './view/scene-motion.js';
import {DialogTransitions} from './view/dialog-transitions.js';
import {normalizeResolution} from './view/display-settings.js';
import {createRunSeed} from './run-seed.js';
import * as Tutorial from './core/tutorial.js';
import {updateTutorialGuide,updateTutorialTargets} from './tutorial-view.js';
import {MetalFlowBackground} from './view/metal-flow.js';
import {PVPlayer,PV_ASSETS} from './pv-player.js';
import * as Screens from './screens.js';
import {updateOrder,orderDetails,preflight,reportLink,reportBody} from './field-report.js';
import {growthDialog,growthBranches,materialWarning,positionLabel} from './growth-view.js';
import {bindEntranceMarkers,enemyBrief} from './encounter-view.js';
import {ReadoutMotion,readout} from './view/readouts.js';
import {SpiritFeedback} from './view/spirit-feedback.js';
import {icon,contentIcon,escapeHTML as e,labels,n,sprite,historyLabel} from './ui.js';

const app=document.querySelector('#app'),canvas=document.querySelector('#battlefield'),modalRoot=document.querySelector('#modal-root'),toastNode=document.querySelector('#toast'),tutorialRoot=document.querySelector('#tutorial-root');
class MemoryStorage {data=new Map();getItem(k){return this.data.get(k)??null;}setItem(k,v){this.data.set(k,String(v));}removeItem(k){this.data.delete(k);}}
let volatileStorage=false;
let storage;
try{storage=localStorage;const key='mindrealm.web.storage-check';storage.setItem(key,'1');storage.removeItem(key);}catch{storage=new MemoryStorage();volatileStorage=true;}
const store=Saves.createSaveStore(storage,'mindrealm.web.v2');
let settings=store.loadSettings(),profile=store.loadProfile(),state=null,screen='menu';
let tutorialSession=null,tutorialReturn=null;
const metalFlow=new MetalFlowBackground(document.querySelector('#metal-background'),{reducedMotion:settings.reducedMotion});
let dialogCallbacks=new Map(),dialogFocus=null,pendingDialogFocus=null,eventConfirmation=null,toastTimer,lastTime=0,accumulator=0,lastHud=0;
const navigation=[];
const ctx={selectedUid:null,deployUid:null,warehouseTab:'stored',toolTab:'units',terrainTool:null,terrainArea:null,terrainCommands:[],terrainBatch:null,deployRotation:0,footerCollapsed:false,brush:'box',direction:0,rampAuto:true,hover:null,preview:null,speed:1,paused:false,tutorial:settings.tutorial,codexTab:'towers'};
const audio=new AudioDirector({onError:message=>toast(message,true)});
const motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
const numbers=new ReadoutMotion(),spiritFeedback=new SpiritFeedback();
const pvPlayer=new PVPlayer({volume:()=>settings.master,onOpenChange:active=>{audio.setMediaFocus(active);syncSceneMotion();}});
const field=new Battlefield(canvas,{onCell:cell=>cellClick(cell),onHover:cell=>hoverCell(cell),onEnemyHover:()=>updatePlacementStatus(),onAreaPreview:area=>previewTerrainArea(area),onArea:area=>commitTerrainArea(area),onCancel:()=>cancelSelection(),onError:message=>toast(message,true)});
let renderedScene=null,routeReader=null,pressureHover=null,entranceIntel=null,finishReading=null,finishActEntry=null,enteringAct=false;
let presentedView=null;
const districtPlates=['/assets/game/pv/chapter-frontier.jpg','/assets/game/pv/chapter-factory.jpg',PV_ASSETS.menuPoster];
let parkedField=null;
const transitions=new ScreenTransitions({app,canvas,modalRoot,onActiveChange:()=>updateInteraction()});
const dialogs=new DialogTransitions({root:modalRoot,reducedMotion:()=>settings.reducedMotion,onActiveChange:()=>updateInteraction()});
audio.setVolumes({master:settings.master,music:settings.music,sfx:settings.effects,ui:settings.ui});
const demo=Run.newRun('CLEAR-SIGNAL');Run.chooseNexus(demo,demo.nexus[0].options[0]);Run.enterNode(demo,Run.availableNodes(demo)[0].id);
// A static attract scene uses an isolated run; it never advances or writes a save.
for(const unit of demo.units){const preferred=Catalog.towers[unit.type].role==='ranged'?[[15,18],[24,18],[14,28]]:[[19,17],[21,18],[18,21],[22,28]];for(const [x,z]of preferred)if(Rules.deploy(demo,unit.uid,x,z).ok)break;}
field.setState(demo);

function toast(message,error=false){clearTimeout(toastTimer);if(toastNode.classList.contains('visible')&&toastNode.textContent!==message)revealContent(toastNode);toastNode.textContent=message;toastNode.className=`visible${error?' error':''}`;toastTimer=setTimeout(()=>toastNode.className='',error?6500:3500);}
function save(){if(!state||tutorialSession)return true;const result=store.save(state);if(!result.ok)toast(result.reason,true);return result.ok;}
function persistSettings(){if(tutorialSession)return true;const result=store.saveSettings(settings);if(!result.ok)toast(result.reason,true);return result.ok;}
function settle(){if(!tutorialSession&&state&&['won','lost'].includes(state.phase)){profile=Saves.settleProfile(profile,state);const result=store.saveProfile(profile);if(!result.ok)toast(result.reason,true);}}
function sync(message){settle();save();render(visibleBattle()&&state.phase==='prep');if(message)toast(message);}
function complete(result,message,sound='confirm'){if(!result?.ok){toast(result?.reason||'操作未完成',true);audio.play('error');return false;}if(result.events?.length)spiritFeedback.receive(result.events);if(sound)audio.play(sound);ctx.preview=null;sync(message??result.reason);return true;}
function completeActEntry(result){
 enteringAct=!!result.ok&&state.phase==='map';
 return complete(result,enteringAct?'':undefined);
}
function visibleBattle(){return screen==='run'&&state&&['prep','battle'].includes(state.phase);}
function currentEncounter(){return state?.phase==='battle'?state.battle:tutorialSession?Tutorial.tutorialEncounter(state):makeEncounter(state,state.currentNode);}
function tutorialPermit(action,payload={}){
 if(!tutorialSession)return true;
 const result=Tutorial.tutorialActionAllowed(tutorialSession,state,action,payload);
 if(!result.ok)toast(result.reason,true);
 return result.ok;
}
function progressTutorial(action=''){
 if(!tutorialSession)return false;
 const step=tutorialSession.step;
 const changed=Tutorial.advanceTutorial(tutorialSession,state,ctx,action);
 if(step!==tutorialSession.step){
  clearInput();ctx.footerCollapsed=false;
  if(['deploy-melee','deploy-ranged'].includes(tutorialSession.step)){ctx.toolTab='units';ctx.warehouseTab='stored';}
  if(tutorialSession.step==='terrain'){ctx.toolTab='terrain';ctx.terrainTool='raise';ctx.brush='single';}
  if(tutorialSession.step==='start'){ctx.toolTab='units';ctx.warehouseTab='all';}
  if(tutorialSession.step==='battle')ctx.footerCollapsed=true;
 }
 return changed;
}
function showTutorialGuide(){
 const visible=!!tutorialSession&&screen==='run';tutorialRoot.hidden=!visible;
 document.body.dataset.tutorial=String(!!tutorialSession);
 if(!visible){tutorialRoot.innerHTML='';return;}
 updateTutorialGuide(tutorialRoot,tutorialSession,state,ctx);
 updateTutorialTargets(tutorialRoot,tutorialSession,state,ctx,field);
}
function beginTutorial(){
 if(!tutorialSession)tutorialReturn={state,profile,settings:{...settings},context:Run.cloneState(ctx),navigation:[...navigation]};
 transitions.finish('tutorial-start');dialogs.finish();closeDialog();
 const lesson=Tutorial.createTutorialSession();state=lesson.state;tutorialSession=lesson.session;screen='run';navigation.length=0;
 clearInput();Object.assign(ctx,{toolTab:'units',warehouseTab:'stored',footerCollapsed:false,paused:false,speed:1,brush:'single'});accumulator=0;
 render();Object.assign(field.camera,{x:20,z:23,yaw:Math.PI/4});field.zoomLevel=1.4;field.updateScale();field.dirty=true;field.render(performance.now());
 updateTutorialTargets(tutorialRoot,tutorialSession,state,ctx,field,performance.now(),true);
}
function leaveTutorial(){
 if(!tutorialSession)return;
 transitions.finish('tutorial-exit');dialogs.finish();closeDialog();
 const saved=tutorialReturn;tutorialSession=null;tutorialReturn=null;
 state=saved.state;profile=saved.profile;settings=saved.settings;Object.assign(ctx,saved.context);navigation.splice(0,navigation.length,...saved.navigation);screen='menu';accumulator=0;
 audio.setVolumes({master:settings.master,music:settings.music,sfx:settings.effects,ui:settings.ui});
 render();app.querySelector('[data-action="tutorial"]')?.focus({preventScroll:true});
}
function interactionLocked(){return transitions.active||dialogs.active||!!finishActEntry;}
function syncSceneMotion(){
 const reduced=!!settings.reducedMotion||motionPreference.matches;
 if(numbers.reduced!==reduced&&app.firstElementChild)bindReadouts();
 if(reduced)finishActEntry?.(false);
 app.classList.toggle('reduce-motion',reduced);document.body.classList.toggle('reduce-motion',reduced);
 if(reduced||document.hidden){finishReading?.(true);pvPlayer.finishClose?.();finishInterfaceMotion();}
 const film=app.querySelector('[data-menu-film]');
 metalFlow.setReducedMotion(reduced||pvPlayer.isOpen||!!film||!!app.querySelector('.event-stage,.map-screen,.node-nexus'));
 if(!film)return;
 if(reduced||document.hidden||pvPlayer.isOpen||modalRoot.children.length){film.pause();film.classList.remove('is-playing');return;}
 if(!film.hasAttribute('src'))film.src=PV_ASSETS.menuLoop;
 if(film.paused)film.play().then(()=>{if(film.isConnected&&!film.paused)film.classList.add('is-playing');}).catch(()=>{});
}
motionPreference.addEventListener('change',syncSceneMotion);
function updateInteraction(){const locked=interactionLocked();app.inert=locked||modalRoot.children.length>0;modalRoot.inert=transitions.active||!!finishActEntry;if(app.inert)routeReader?.clearPreview();field.setInteractive(!!visibleBattle()&&!modalRoot.children.length&&!locked);if(!locked&&pendingDialogFocus){const target=pendingDialogFocus;pendingDialogFocus=null;const control=target.isConnected?target:matchingControl(app,target);(control?.disabled?app.querySelector('[data-shelf][aria-pressed="true"]'):control)?.focus?.({preventScroll:true});}if(screen==='menu')syncSceneMotion();}
function sceneIdentity(){
 if(screen!=='run')return screen==='codex'?`${screen}:${ctx.codexTab}`:screen;
 const reward=state?.rewardQueue?.[0],event=state?.phase==='node'?state.currentNode?.eventData:null;
 return JSON.stringify([screen,state?.seed,state?.phase,state?.act,state?.currentNode?.id,state?.stats.completedNodes,state?.phase==='reward'?[state.rewardQueue.length,reward?.kind,reward?.recoveryBatch===undefined?reward?.options:reward.reserves]:null,event?[event.id,event.outcome?.index??null]:null]);
}
function deploymentUnit(){const u=state?.units.find(u=>u.uid===ctx.deployUid);return u?{...u,rotation:ctx.deployRotation}:null;}
function displayState(){return ctx.terrainBatch?.trial||state;}
function terrainDirection(cell){
 if(ctx.terrainTool!=='ramp'||ctx.brush!=='single'||!ctx.rampAuto||!cell)return ctx.direction;
 const world=displayState(),dirs=Rules.rampDirections(world,cell.x,cell.z),existing=Rules.cellAt(world,cell.x,cell.z)?.ramp;
 return [cell.rampSide,existing,ctx.direction].find(d=>dirs.includes(d))??dirs[0]??ctx.direction;
}
function activeSelection(){return {unit:deploymentUnit(),practice:!!tutorialSession,selectedUid:ctx.selectedUid,terrainTool:ctx.terrainTool,brush:ctx.brush,direction:terrainDirection(ctx.hover),preview:ctx.preview,previewOrigin:modalRoot.children.length?ctx.hover:null,reducedMotion:settings.reducedMotion};}
function bindReadouts(previousKind){
 const reduced=settings.reducedMotion||motionPreference.matches;
 const scope=screen==='run'?state:profile;
 const previous=scope===numbers.scope?numbers.target('spirit'):null;
 numbers.bind([app.firstElementChild,modalRoot.querySelector('.modal')].filter(Boolean),scope,reduced);
 spiritFeedback.bind(app,scope,reduced);
 if(screen==='run'&&previous!=null&&state.spirit<previous&&(previousKind==='event'||previousKind==='nexus')){
  spiritFeedback.loss(previousKind==='event'?'event':'gift',previous-state.spirit);
 }
}
function updatePlayback(action,speed){
 if(action==='pause'){
  ctx.paused=!ctx.paused;
  const button=app.querySelector('[data-action="pause"]');
  if(button){button.innerHTML=`${icon(ctx.paused?'play':'pause')} ${ctx.paused?'继续战斗':'暂停战斗'}`;button.setAttribute('aria-pressed',String(ctx.paused));revealContent(button.querySelector('.icon'));}
 }else{
  ctx.speed=speed;
  for(const button of app.querySelectorAll('[data-action="speed"]')){
   const active=Number(button.dataset.speed)===speed;
   button.classList.toggle('active',active);
   button.setAttribute('aria-pressed',String(active));
  }
 }
 syncRails(app);updateHud();
 if(tutorialSession){
  if(progressTutorial(action))render();
  else showTutorialGuide();
 }
}
function render(fieldChanged=false){
 const wasBattle=document.body.dataset.screen==='battle';
 const priorRoute=routeReader?.snapshot(),priorRails=railPositions(app);
 const priorDrawer=app.querySelector('#footer-drawer:not([hidden])')?.dataset.contents;
 eventConfirmation=null;
 finishActEntry?.(false);
 const showChapter=enteringAct&&screen==='run'&&state?.phase==='map';
 enteringAct=false;
 if(tutorialSession&&screen==='run')progressTutorial();
 ctx.tutorial=settings.tutorial&&!tutorialSession;
 if(screen==='run'&&!state)screen='menu';
 const encounter=visibleBattle()?currentEncounter():null;
 const battle=visibleBattle(),sidePage=!battle&&['settings','help','codex','credits'].includes(screen);
 if(wasBattle&&sidePage){
  parkedField={state:field.state,phase:state?.phase,revision:state?.terrain.revision,buffer:field.bufferGeneration,zoom:field.zoomLevel,scale:field.camera.scale,tool:ctx.terrainTool,unit:ctx.selectedUid,hover:!!field.hover,reduced:settings.reducedMotion||motionPreference.matches};
 }else if(!sidePage&&!battle)parkedField=null;
 const nextScene=sceneIdentity(),changing=renderedScene!==null&&nextScene!==renderedScene;
 const previousView=presentedView,nextView=describeView(screen,state);
 const passage=changing?passageBetween(previousView,nextView,showChapter):null;
 const sameEncounter=nextView.event&&previousView?.event===nextView.event&&previousView.seed===nextView.seed&&previousView.act===nextView.act&&previousView.node===nextView.node;
 const heldStage=sameEncounter&&['event','outcome'].includes(nextView.kind)?app.querySelector('.event-stage'):null;
 if(passage){
  passage.to=nextView.kind;
  passage.from=previousView.kind;
  if(previousView.kind==='map')passage.point=routePoint(app,nextView.node||priorRoute?.id,window);
 }
 const oldPage=!changing&&renderedScene!==null?rememberPage(app):null;
 const ticket=changing?transitions.capture({reducedMotion:settings.reducedMotion,departingDialog:dialogs.layer,guide:tutorialRoot,stackOrder:showChapter?161:80,continueFromFrame:transitions.active,keepFieldLive:passage?.kind==='engage',readingStage:passage?.kind==='decision'?heldStage:null}):null;
 if(changing)finishInterfaceMotion();
 routeReader?.dispose();
 finishReading?.(true);finishReading=null;
 dialogs.finish();
 app.querySelector('[data-menu-film]')?.pause();
 if(!changing)transitions.finish('refresh');else{clearTimeout(toastTimer);toastNode.className='';}
 app.toggleAttribute('data-same-scene',!!oldPage);renderedScene=nextScene;
 if(screen==='menu'){
  const saved=store.load();
  app.innerHTML=Screens.menu(saved.ok,{...profile,maxPressure:profile.unlockedPressure},saved.state);
 }
 else if(screen==='codex')app.innerHTML=Screens.codexScreen(profile,ctx.codexTab);
 else if(screen==='settings')app.innerHTML=Screens.settingsScreen({...settings,sfx:settings.effects,scale:settings.uiScale,practice:!!tutorialSession});
 else if(screen==='help')app.innerHTML=Screens.helpScreen();
 else if(screen==='credits')app.innerHTML=Screens.creditsScreen();
 else if(screen==='run'){
  if(state.phase==='map')app.innerHTML=Screens.mapScreen(state,ctx.mapHover,!!tutorialSession);
  else if(['prep','battle'].includes(state.phase))app.innerHTML=Screens.battleScreen(state,{...ctx,encounter,guidedTutorial:!!tutorialSession});
  else if(state.phase==='reward')app.innerHTML=Screens.rewardScreen(state,!!tutorialSession);
  else if(state.phase==='node'){
   const markup=Screens.nodeScreen(state,ctx.shopShelf);
   if(heldStage)refreshEventScene(app.firstElementChild,markup);
   else app.innerHTML=markup;
  }
  else if(state.phase==='nexus')app.innerHTML=Screens.nexusScreen(state);
  else if(state.phase==='interlude')app.innerHTML=Screens.actTransitionScreen(state,settings.reducedMotion);
  else app.innerHTML=Screens.summaryScreen(state,profile);
 }
 document.body.dataset.screen=battle?'battle':screen;
 const main=app.firstElementChild;
 if(!previousView&&nextView.kind==='menu')main.classList.add('first-exposure');
 const place=sidePage?(previousView?.place||PV_ASSETS.menuPoster):screen==='run'?(districtPlates[state.act]||PV_ASSETS.menuPoster):PV_ASSETS.menuPoster;
 main.dataset.presentation=nextView.kind;
 main.style.setProperty('--place-plate',`url("${place}")`);
 presentedView={...nextView,place:app.querySelector('.event-cg,.nexus-cg')?.getAttribute('src')||place};
 const returning=battle&&parkedField?.state===displayState()&&parkedField.phase===state.phase;
 if(battle&&!returning)field.setState(displayState());
 else if(!battle&&!parkedField&&field.state!==demo)field.setState(demo);
 field.setEncounter?.(encounter);
 entranceIntel=bindEntranceMarkers(app.querySelector('.gate-markers'),field,changing?null:entranceIntel?.openId);
 field.hasEntranceMarkers=!!entranceIntel;
 field.setSelection(battle?activeSelection():{});
 updateInteraction();
 audio.setScene(screen==='run'?state.phase:screen);audio.update({danger:state?.battle?.danger||0,boss:state?.currentNode?.type==='boss',paused:state?.phase==='battle'&&(ctx.paused||screen!=='run')});
 applyScale(priorRails,battle&&!changing,fieldChanged===true);
 const drawer=app.querySelector('#footer-drawer:not([hidden])');
 bindWarehouse(drawer?.querySelector('.warehouse-row'));
 if(battle&&!changing&&drawer?.dataset.contents!==priorDrawer)revealContent(drawer||app.querySelector('.dock-toolbar'));
 routeReader=state?.phase==='map'&&screen==='run'?bindJourney(app,state,changing?null:priorRoute):null;
 restorePage(app,oldPage);bindReadouts(previousView?.kind);updateHud();updatePlacementStatus();
 if(battle){
  const sameFrame=returning&&!fieldChanged&&!parkedField.hover&&parkedField.buffer===field.bufferGeneration&&parkedField.reduced===(settings.reducedMotion||motionPreference.matches)&&parkedField.zoom===field.zoomLevel&&parkedField.scale===field.camera.scale&&parkedField.revision===state.terrain.revision&&parkedField.tool===ctx.terrainTool&&parkedField.unit===ctx.selectedUid;
  parkedField=null;
  if(!sameFrame)field.render(performance.now());
  entranceIntel?.position();
 }
 if(passage&&nextView.kind==='map')passage.point=routePoint(app,previousView.node,window);
 metalFlow.setMode(battle?'battle':screen==='run'?state.phase:screen);syncSceneMotion();
 const stage=app.querySelector('.event-stage');
 if(stage&&stage!==heldStage)developIllustration(stage);
 if(stage&&changing){
  const turn=previousView?.kind==='map'&&nextView.kind==='event';
  const start=()=>{
   stage.classList.remove('awaiting-print');
   if(!stage.isConnected||document.hidden)return;
   if(turn)audio.play('page');
   if(app.classList.contains('reduce-motion'))return;
   stage.classList.add('play-entrance');
   finishReading=revealEvent(stage,turn?{lead:Math.round(passage.duration*.31)}:{});
  };
  if(ticket&&passage){if(passage.kind==='open')stage.classList.add('awaiting-print');passage.onStart=start;}
  else start();
 }
 const presented=transitions.commit(ticket,passage);
 if(stage?.classList.contains('awaiting-print'))presented.then(()=>stage.classList.remove('awaiting-print'));
 if(showChapter&&!app.classList.contains('reduce-motion')&&!document.hidden){
  finishActEntry=playActEntry(state,app.querySelector('.map-screen'),()=>{finishActEntry=null;updateInteraction();});
  updateInteraction();
 }
 showTutorialGuide();
}
function applyScale(priorRails=null,glideField=false,fieldChanged=false){
 let finishResize;
 const requested=settings.uiScale||1,scale=Math.max(.75,Math.min(requested,innerWidth/850,innerHeight/520));
 document.documentElement.style.setProperty('--user-scale',scale);
 app.style.zoom=scale;app.style.width=`calc(100vw / ${scale})`;app.style.height=`calc(100dvh / ${scale})`;
 modalRoot.style.zoom=scale;
 // Commit the viewport before accepting pointer input; a deferred resize could
 // reinterpret a drag against the preceding menu or window dimensions.
 if(visibleBattle()){const area=document.querySelector('#battle-viewport').getBoundingClientRect();if(glideField)finishResize=bridgeFieldFrame(field,area,fieldChanged);modalRoot.style.setProperty('--preview-width',`${Math.max(0,area.left/scale-12)}px`);const sidebar=document.querySelector('.battle-sidebar').getBoundingClientRect();document.documentElement.style.setProperty('--battle-toast-top',`${sidebar.width?sidebar.top+8:area.top+8}px`);document.documentElement.style.setProperty('--battle-toast-width',`${sidebar.width?sidebar.width-16:250}px`);Object.assign(canvas.style,{left:`${area.left}px`,top:`${area.top}px`,width:`${area.width}px`,height:`${area.height}px`,right:'auto',bottom:'auto'});}else if(!parkedField)Object.assign(canvas.style,{left:'0',top:'0',width:'100%',height:'100%',right:'auto',bottom:'auto'});
 syncRails(app,priorRails);syncRails(modalRoot);field.setResolution(settings.resolution);field.resize();finishResize?.();updateResolutionInfo();
 if(tutorialSession&&screen==='run')updateTutorialTargets(tutorialRoot,tutorialSession,state,ctx,field,performance.now(),true);
}
 function filterCodex(){
 const search=app.querySelector('[data-codex-search]');if(!search)return;
 const query=search.value.trim().toLocaleLowerCase(),known=app.querySelector('[data-codex-known]').checked;
 const count=filterArchive(app.querySelector('.codex-grid'),entry=>(!known||entry.dataset.known==='true')&&(entry.textContent+' '+entry.dataset.keywords).toLocaleLowerCase().includes(query),transitions);
 numbers.set('catalog-count',count);
 app.querySelector('.archive-empty').hidden=count!==0;
}
function updateResolutionInfo(){const output=document.querySelector('#resolution-status');if(output)output.textContent=`当前画面 ${canvas.width} × ${canvas.height} · 界面文字保持清晰`;}
function closeDialog(){pressureHover=null;pendingDialogFocus=dialogFocus;dialogFocus=null;if(transitions.active){dialogs.finish();modalRoot.replaceChildren();}else dialogs.close();dialogCallbacks.clear();field.setSelection(visibleBattle()?activeSelection():{});updateInteraction();}
function modal(title,body,buttons=[{text:'关闭'}],wide=false){
 pendingDialogFocus=null;
 if(!modalRoot.childElementCount&&!modalRoot.contains(document.activeElement))dialogFocus=document.activeElement;
 const previous=dialogs.prepareReplacement();
 dialogCallbacks.clear();pressureHover=null;
 const footer=buttons.map((b,i)=>{const id=`dialog-${i}`;if(b.run)dialogCallbacks.set(id,b.run);return `<button class="btn ${b.primary?'primary':''} ${b.danger?'danger':''}" data-modal="${id}" ${b.disabled?'disabled':''}>${b.text}</button>`;}).join('');
 modalRoot.innerHTML=`<div class="modal-backdrop ${visibleBattle()&&ctx.preview?'field-preview-modal':''}"><section class="modal panel ${wide?'wide-modal':''}" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="modal-head"><h2 id="dialog-title">${title}</h2><button class="icon-btn" data-modal="close" aria-label="取消并关闭">${mark('close')}</button></div><div class="modal-body">${body}</div><div class="modal-footer">${footer}</div></section></div>`;
 bindReadouts();
 const pressureInput=modalRoot.querySelector('#pressure-input');
 if(pressureInput){
  const detail=modalRoot.querySelector('.difficulty-preview-info'),steps=[...modalRoot.querySelectorAll('[data-pressure-preview]')];
  let lastPreview='',readingLevel=Number(pressureInput.value);
  const explain=level=>{
   const key=level+'/'+pressureInput.value;if(key===lastPreview)return;lastPreview=key;
   detail.innerHTML=Screens.pressurePreview(level,normalizeDifficulty(profile.unlockedPressure),Number(pressureInput.value));
   detail.scrollTop=0;revealContent(detail.firstElementChild,3);
  };
  const update=()=>{
   const selected=Number(pressureInput.value),rules=difficultyProfile(selected);
   numbers.set('setup-pressure',selected);
   modalRoot.querySelector('.modal-footer .primary').textContent=`以压力 ${selected} 开始`;
   numbers.set('starting-spirit',rules.startingSpirit);numbers.set('starting-bandwidth',rules.startingBandwidth);
   for(const step of steps){
    const active=step.dataset.pressurePreview===pressureInput.value;
    step.setAttribute('aria-pressed',String(active));
    step.querySelector('.pressure-row-state').textContent=active?'已选':step.dataset.locked==='true'?'未解锁':'选择';
   }
   readingLevel=selected;explain(selected);syncRails(modalRoot);
  };
  const levels=modalRoot.querySelector('.pressure-steps');
  pressureHover=bindChoicePreview(levels,'[data-pressure-preview]','previewing',step=>explain(step?Number(step.dataset.pressurePreview):readingLevel));
  pressureInput.addEventListener('change',update);update();
  levels.addEventListener('keydown',event=>{
   const index=steps.indexOf(event.target);if(index<0)return;
   const next={ArrowRight:index+1,ArrowLeft:index-1,ArrowDown:index+4,ArrowUp:index-4,Home:0,End:steps.length-1}[event.key];
   if(next===undefined)return;event.preventDefault();steps[Math.max(0,Math.min(steps.length-1,next))].focus();
  });
  for(const step of steps){
   const level=Number(step.dataset.pressurePreview);
   step.addEventListener('click',()=>{
    if(pressureInput.options[level].disabled){readingLevel=level;explain(level);}
    else{pressureInput.value=String(level);update();}
   });
  }
 }
 field.setSelection(visibleBattle()?activeSelection():{});dialogs.open(previous,dialogFocus);updateInteraction();syncSceneMotion();const dialog=modalRoot.querySelector('.modal');requestAnimationFrame(()=>{if(!dialog?.isConnected)return;dialog.scrollTop=0;(dialog.querySelector('[data-pressure-preview][aria-pressed="true"]')||dialog.querySelector('input:not([type="hidden"]):not([hidden]), select:not([hidden])'))?.focus({preventScroll:true});if(!dialog.contains(document.activeElement))dialog.querySelector('[data-modal="close"]')?.focus({preventScroll:true});});
}
function confirm(title,body,run,text='确认'){modal(title,body,[{text:'取消'},{text,primary:true,run}]);}
function upgradeTarget(u){return `<div class="upgrade-target ${Rules.onField(u)?'is-deployed':''}">${sprite(u.type,'towers','small',u)}<div><span class="tag gold">当前选中 · ${Rules.onField(u)?'已部署':'仓库'}</span><h3>${Catalog.towers[u.type].name} T${u.tier}${u.branch||''}</h3><small>${u.uid}${Rules.onField(u)?` · 位置 ${u.x}, ${u.z}`:''} · 耐久 ${n(u.hp)}</small></div></div>`;}
function openInventory(){if(!state)return;modal('远征背包',inventoryBody(state),[{text:'返回'}],true);}
function eventPayload(index){return {index,uid:app.querySelector(`[data-event-unit="${index}"]`)?.value,itemUid:app.querySelector(`[data-event-item="${index}"]`)?.value};}
function setEventConfirmation(payload=null){
 eventConfirmation=payload;
 for(const card of app.querySelectorAll('.event-choice')){
  const armed=payload?.index===Number(card.dataset.eventCard),button=card.querySelector('.event-choice-button');
  const materials=card.querySelector('.event-materials');
  if(!armed&&materials?.contains(document.activeElement))button.focus({preventScroll:true});
  card.classList.toggle('is-armed',armed);
  button.dataset.action=armed?'event-confirm':'event-choice';
  button.setAttribute('aria-expanded',String(armed));
  button.querySelector('.event-fold').setAttribute('aria-hidden',String(!armed));
  if(materials)materials.inert=!armed;
 }
}
function chooseEvent(index,confirmChoice=false){
 const payload=eventPayload(index),preview=Run.eventPreview(state,index,payload);
 if(!preview?.canChoose){setEventConfirmation();render();toast('当前条件不足，请查看选项中的实际得失。',true);return;}
 const selection={...payload,preview:preview.details.join('\n')};
 if(!confirmChoice||JSON.stringify(eventConfirmation)!==JSON.stringify(selection)){setEventConfirmation(selection);return;}
 const result=Run.nodeAction(state,'event',payload);
 if(!result.ok)setEventConfirmation();
 complete(result,'');
}
function useItemDialog(uid){
 const entry=state.inventory?.items.find(item=>item.uid===uid),item=items[entry?.type];if(!item)return;
 const targets=state.units.filter(u=>u.hp>0&&u.hp<Rules.unitStats(state,u).maxHp&&(state.phase!=='battle'||Rules.onField(u)));
 let selected=targets[0]?.uid,preview=itemPreview(state,uid,selected);
 modal(item.name,`${itemArt(item.id)}<p>${item.description}</p>${item.target?`<label class="field">修复目标<select id="item-target">${targets.map(u=>`<option value="${u.uid}">${Catalog.towers[u.type].name} T${u.tier} · ${u.uid} · ${n(u.hp)} / ${n(Rules.unitStats(state,u).maxHp)}</option>`).join('')}</select></label>`:''}<div class="cost-line" id="item-use-preview">${e(preview.reason)}</div><small>确认消耗一瓶。取消则保留道具；战斗中退出游戏会回到战前，效果与消耗一并还原。</small>`,[{text:'取消'},{text:'确认使用',primary:true,disabled:!preview.ok,run:()=>complete(useItem(state,uid,selected))}]);
 modalRoot.querySelector('#item-target')?.addEventListener('change',event=>{selected=event.target.value;preview=itemPreview(state,uid,selected);const description=modalRoot.querySelector('#item-use-preview');description.textContent=preview.reason;revealContent(description);modalRoot.querySelector('[data-modal="dialog-1"]').disabled=!preview.ok;});
}
function buyDialog(action,key){
 const kind=action==='buy-unit'?'units':action==='buy-item'?'items':'relics',offer=state.currentNode.stock[kind].find(x=>x.key===key);if(!offer)return;
 const catalog=kind==='units'?Catalog.towers:kind==='items'?items:Catalog.relics,c=catalog[offer.id],cost=Run.shopPrice(state,kind,offer),bag=inventoryStatus(state);
 const previewUnit=kind==='units'?{type:offer.id,tier:offer.tier||1,branch:offer.branch||null,x:null,z:null,hp:Number.MAX_SAFE_INTEGER}:null,stats=previewUnit?Rules.unitStats(state,previewUnit):null;
 const full=kind==='items'&&bag.items.length>=bag.itemCapacity;let replaceUid=full?bag.items[0]?.uid:null;
 modal('确认购买',`${kind==='items'?itemArt(offer.id):kind==='relics'?contentIcon('relics',offer.id,'sticker-large'):''}<h3>${c.name}${kind==='units'?` T${offer.tier||1}${offer.branch||''}`:''}</h3><p>${previewUnit?unitEffectText(state,previewUnit):c.description}</p>${stats?`<p>最大耐久 ${n(stats.maxHp)} · 带宽占用 ${stats.bandwidth}${offer.branch?` · ${c.branches[offer.branch].name}`:''}</p>`:''}<div class="cost-line">消耗 ${cost} 专注 · 剩余 ${n(state.focus-cost)}</div>${full?`<label class="field">道具槽已满，选择替换<select id="buy-replace">${bag.items.map(item=>`<option value="${item.uid}">${items[item.type].name}</option>`).join('')}</select></label><p>确认后原道具丢弃。</p>`:''}`, [{text:'取消'},{text:'支付并购买',primary:true,disabled:state.focus<cost||offer.sold,run:()=>complete(Run.nodeAction(state,action,{id:key,replaceUid}))}]);
 modalRoot.querySelector('#buy-replace')?.addEventListener('change',event=>replaceUid=event.target.value);
}
function inventoryAction(action,d){
 if(action==='inventory'){openInventory();return true;}
 if(action==='item-use'){useItemDialog(d.uid);return true;}
 if(action==='item-discard'){const item=state.inventory.items.find(x=>x.uid===d.uid);if(item)confirm('丢弃道具',`<p>确认丢弃 ${items[item.type].name}，腾出一个道具槽。</p>`,()=>complete(discardItem(state,d.uid)),'丢弃');return true;}
 if(action==='bag-delete'){
   const ids=[...modalRoot.querySelectorAll('[data-discard-uid]:checked')].map(input=>input.dataset.discardUid),units=state.units.filter(u=>ids.includes(u.uid));
   if(!ids.length){toast('请先勾选要删除的构造。',true);return true;}
   confirm('确认删除构造',`<div class="danger-line">${units.map(u=>`${Catalog.towers[u.type].name} T${u.tier}${u.branch||''} · ${Rules.onField(u)?`已部署 (${u.x}, ${u.z})`:'仓库'} · 耐久 ${n(u.hp)}`).join('<br>')}</div>${units.some(Rules.onField)?"<p class=\"coral\">已部署的构造会一同从战场移除，防线和带宽随之更新。</p>":''}<p>删除 ${ids.length} 个构造后，背包 ${inventoryStatus(state).used-ids.length}/${inventoryStatus(state).capacity}。构造在本局内永久移除，取消则全部保留。</p>`,()=>{if(complete(discardUnits(state,ids))){openInventory();return false;}},'永久删除');return true;
 }
 if(action==='sell-unit'){const u=state.units.find(x=>x.uid===d.uid);if(u)confirm('确认回收库存',`${upgradeTarget(u)}<div class="cost-line">移除该构造，获得 ${u.tier*20} 专注。</div>`,()=>complete(Run.nodeAction(state,action,{uid:d.uid})),'回收');return true;}
 if(action==='shop-service'){
  const bag=inventoryStatus(state),details={capacity:[65,`背包容量 ${bag.capacity} → ${Math.min(20,bag.capacity+2)}`],pouch:[90,`道具槽 ${bag.itemCapacity} → ${Math.min(4,bag.itemCapacity+1)}`],heal:[40,`精神稳定恢复 ${n(Math.min(20,state.maxSpirit-state.spirit))}`]},detail=details[d.id];
  if(detail)confirm('确认节点服务',`<p>${detail[1]}</p><div class="cost-line">消耗 ${Run.servicePrice(state,detail[0])} 专注 · 本节点限一次</div>`,()=>complete(Run.nodeAction(state,action,{id:d.id})),'支付并完成');return true;
 }
 if(action==='item-replace'){const old=state.inventory.items.find(item=>item.uid===d.uid);if(old)confirm('确认替换道具',`<p>丢弃 ${items[old.type].name}，获得 ${items[d.id].name}。</p><div class="cost-line">${items[d.id].description}</div>`,()=>complete(Run.chooseReward(state,d.id,{replaceUid:d.uid})),'替换');return true;}
 if(action==='item-skip'){confirm('放弃本次道具',`<p>保留当前道具，继续处理后续奖励。</p>`,()=>complete(Run.chooseReward(state,'skip')),'放弃');return true;}
 return false;
}
function clearInput(){ctx.shopShelf='units';ctx.terrainCommands=[];ctx.terrainBatch=null;ctx.terrainArea=null;ctx.deployRotation=0;ctx.deployUid=null;ctx.terrainTool=null;ctx.hover=null;ctx.preview=null;ctx.selectedUid=null;field.setSelection({});updatePlacementStatus();}
function cancelSelection(){
 if(modalRoot.children.length){closeDialog();return;}
 const wasEditing=ctx.toolTab==='terrain';
 clearTimeout(toastTimer);toastNode.className='';clearInput();
 if(wasEditing)ctx.toolTab='units';
 if(visibleBattle()){
  for(const card of app.querySelectorAll('.unit-card.selected')){card.classList.remove('selected');card.setAttribute('aria-pressed','false');}
  fadeDepartingPanel(app.querySelector('.battle-sidebar:has(#inspector>*)'),transitions);
  if(wasEditing)renderDock();
  else{app.querySelector('#inspector').replaceChildren();applyScale(null,true);}
 }
 audio.play('cancel');
}
function renderDock(){fadeDepartingPanel(app.querySelector('.battle-dock'),transitions);render();}
function startNew(retry=null){
 const seed=retry?.seed||createRunSeed();
 const level=retry?Math.min(normalizeDifficulty(retry),normalizeDifficulty(profile.unlockedPressure)):0;
 const rules=difficultyProfile(level);
 modal(retry?'同种子再战':'开始新的远征',`<div class="expedition-setup"><div class="setup-level"><output data-pressure-value aria-hidden="true">${readout('setup-pressure',level,'two')}</output><div><span>本次远征</span><h3>控制压力</h3></div><select id="pressure-input" aria-label="控制压力" hidden>${Screens.pressureOptions(profile.unlockedPressure,level)}</select></div><p class="setup-resources">开局拥有 ${readout('starting-spirit',rules.startingSpirit)} 精神稳定、99 专注和 ${readout('starting-bandwidth',rules.startingBandwidth)} 带宽。</p>${Screens.pressurePreviewLevels(profile.unlockedPressure)}<div class="field"><label for="seed-input">远征种子</label><div class="seed-entry"><input id="seed-input" maxlength="64" value="${e(seed)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="seed-help"><button type="button" class="btn" data-random-seed>重新随机</button></div><small id="seed-help">可输入自己的种子，相同种子与规则会生成相同的战场和路线。</small></div>${store.has()?'<div class="danger-line">开始后将替换当前远征。图鉴、碎片和已解锁的难度会保留。</div>':''}</div>`,[{text:'取消'},{text:'开始远征',primary:true,run:()=>{const seed=document.querySelector('#seed-input').value.trim()||createRunSeed(),pressure=normalizeDifficulty(Number(document.querySelector('#pressure-input').value));if(pressure>normalizeDifficulty(profile.unlockedPressure)){toast('请先通关已开放的压力等级。',true);return false;}state=Run.newRun(seed,pressure,profile);clearInput();ctx.paused=false;ctx.speed=1;ctx.mapHover=null;screen='run';save();render();}}]);
 modalRoot.querySelector('[data-random-seed]').addEventListener('click',()=>{const input=modalRoot.querySelector('#seed-input');input.value=createRunSeed();input.focus();input.select();});
}
function selectUnit(uid,move=false,inspect=true,glideField=true){if(!tutorialPermit('select-unit',{uid}))return;const u=state?.units.find(x=>x.uid===uid);if(!u)return;if(ctx.terrainBatch){toast('先确认或取消地形草稿，再选择构造。',true);return;}ctx.selectedUid=uid;ctx.inspectUnit=inspect;ctx.deployRotation=u.rotation||0;ctx.terrainTool=null;ctx.toolTab='units';ctx.deployUid=state.phase==='prep'&&u.hp>0&&(u.x===null||move)?uid:null;ctx.preview=null;if(visibleBattle()){const panel=document.querySelector('#inspector'),prior=panel.querySelector('[data-unit-id]')?.dataset.unitId;panel.innerHTML=Screens.inspector(state,ctx);bindReadouts();applyScale(null,glideField);if(ctx.inspectUnit&&prior!==uid)revealContent(panel);field.setSelection(activeSelection());for(const card of app.querySelectorAll('.unit-card')){const selected=card.dataset.uid===uid;card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));}}updatePlacementStatus();audio.play('select');}
// Keep explanations outside the playfield; selection never changes its geometry.
const placementMarkup=new WeakMap();
function enemyVitals(enemy){
 const guard=enemy.shield>0?' · 护盾 '+n(enemy.shield):'';
 return `生命 ${n(enemy.hp)}/${n(enemy.maxHp)}${guard}`;
}
function updatePlacementStatus(){
 const status=document.querySelector('#placement-status');if(!status||!visibleBattle())return;
 document.querySelector('.battle-screen').dataset.placing=String(!!(ctx.deployUid||ctx.terrainTool));
 const unit=state.units.find(u=>u.uid===(ctx.deployUid||ctx.selectedUid)),p=ctx.preview;
 const pointed=state.phase==='battle'?field.hoveredEnemy:null;
 let portrait='',enemyName='';
 let detail=state.phase==='battle'?'防线已锁定 · 指向敌人查看能力，点击构造查看射程':'选择构造或拖到战场 · 滚轮缩放 · 右键单击 / Esc 取消';
 const guide=ctx.deployUid?field.placementSites:null;
 const unavailable=guide&&!guide.count;
 if(ctx.deployUid&&unit){
  const stats=Rules.unitStats(state,deploymentUnit()),size=stats.footprint.join('×'),name=Catalog.towers[unit.type].name;
  const ground=stats.role==='ranged'?'等高高台':stats.role==='melee'?'等高地面':'等高空地';
  const rotate=stats.footprint[0]!==stats.footprint[1];
  if(unavailable)detail=guide.reason||`没有可容纳 ${size} 的${ground}，可${rotate?'按 R 转向或':''}改造地形`;
  else if(p)detail=`${name} · ${p.reason} · ${p.ok?'部署后':''}带宽 ${p.used}/${p.cap}`;
  else detail=`${name} · ${size} ${ground} · ${guide?'点击青绿地格部署':'需要 '+stats.bandwidth+' 带宽'}${guide?' · 部署后带宽 '+guide.used+'/'+guide.cap:''}`;
 }
 else if(ctx.terrainTool){
  const hover=ctx.hover,terrain=displayState(),base=hover&&Rules.cellAt(terrain,hover.x,hover.z);
  const cost=p?.ok?` · ${p.cost} 专注`:'';
  if(ctx.terrainTool==='ramp'){
   if(base){
    const dir=terrainDirection(hover),d=Rules.DIRECTIONS[dir],high=Rules.cellAt(terrain,hover.x+d.x,hover.z+d.z);
    const levels=`${base.h} 级 → ${high?high.h+' 级':'场外'}（${compassNames[dir]}）`;
    detail=`${levels} · ${p?.ok?(base.ramp===dir?'拆除斜坡':'铺设斜坡'):p?.reason||'选择低侧地格'}${cost}`;
   }else detail=ctx.rampAuto&&ctx.brush==='single'?'点低侧地格自动连到高一级。相邻高台有两处时，指向要连的一侧。':'在低侧地格铺坡，箭头必须指向高一级。';
  }else if(base){
   const next=p?.cells?.find(c=>c.x===hover.x&&c.z===hover.z)?.after.h;
   detail=`地格 (${hover.x}, ${hover.z}) · 当前 ${base.h} 级${next!=null?' → '+next+' 级':''} · ${p?.reason||'选择改造范围'}`;
  }else detail=ctx.brush==='box'?'在战场拖动框选。地面数字对应高台等级。':'点击地格预览改造。地面数字对应高台等级。';
  if(ctx.terrainBatch)detail+=` · 草稿 ${ctx.terrainCommands.length} 笔，合计 ${ctx.terrainBatch.cost} 专注`;
 }
 else if(pointed){
  const spec=Catalog.enemies[pointed.type];
  portrait=sprite(pointed.type,'enemies','hover-portrait',pointed);
  enemyName=spec.name;
  const guard=pointed.tactics?.guard;
  const feature=guard?(pointed.shield<=0?'护盾已破，恢复正常索敌':`正面 ${guard.arc}° 直击减伤 ${Math.round(guard.reduction*100)}% · 从侧后攻击`):enemyBrief(spec,state).feature;
  detail=`${feature}${pointed.pressureMarked?' · 高压力目标':''}`;
 }
 else if(unit)detail=`${Catalog.towers[unit.type].name} · ${unit.hp<=0?'待维修':unit.x===null?'仓库':`已部署 · 坐标 ${unit.x}, ${unit.z}`}`;
 if((!unavailable||!guide?.reason)&&ctx.deployUid&&unit&&Catalog.towers[unit.type].footprint[0]!==Catalog.towers[unit.type].footprint[1])detail+=` · R 转向 ${ctx.deployRotation*90}°`;
 const auras=unit&&!pointed?Rules.unitAuras(state,unit):[];if(!unavailable&&auras.length&&(!ctx.deployUid||p?.ok))detail+=' · '+auras.map(a=>`${a.label}${a.radius==null?'：全场':`：${n(a.radius)} 格`}`).join(' / ');

 const showRange=!pointed&&unit?.hp>0&&(!ctx.deployUid||p?.ok)&&(unit.x!==null||ctx.hover);
 const hasCoverage=auras.some(a=>a.radius!=null);
 const rangeLegend=unit&&Catalog.towers[unit.type].attack_kind==='support'?(hasCoverage?'光环：带名称虚线':''):'攻击：青色实线 · 遮挡：橙色斜纹'+(hasCoverage?' · 光环：带名称虚线':'');
 const showSites=guide?.count>0&&p&&!p.ok;
 const hint=ctx.tutorial&&!ctx.footerCollapsed&&state.phase==='prep'&&!ctx.terrainTool&&!unit&&state.stats.completedNodes<5;
 if(hint)detail=['在下方选择构造，再点战场部署。近战放地面，远程放高台。','地形改造可查看高台等级，或用斜坡连通相邻高度。','提前击杀高压力敌人，可减轻火种附近的死亡压力。'][Math.min(2,state.stats.completedNodes)];
 const name=enemyName?`<strong class="hover-name">${e(enemyName)}</strong> <span id="enemy-vitals">${enemyVitals(pointed)}</span> · `:'';
 const html=`<div class="placement-status ${unavailable||p&&!p.ok?'invalid':''}">${portrait||icon(unavailable?'close':p?(p.ok?'check':'close'):unit?'range':'info')}<span>${name}${e(detail)}</span>${hint?'<button type="button" class="dismiss-hint" data-action="skip-tutorial" aria-label="跳过教学提示">关闭提示</button>':''}${showSites?'<span class="range-legend placement-key"><i></i>青绿地格可放置</span>':showRange&&rangeLegend?`<span class="range-legend"><i></i>${rangeLegend}</span>`:''}</div>`;
 if(placementMarkup.get(status)!==html){
  const subject=pointed?.id||ctx.deployUid||ctx.terrainTool||ctx.selectedUid||'idle';
  if(status.dataset.subject!==undefined&&status.dataset.subject!==String(subject))revealContent(status);
  status.dataset.subject=subject;
  status.innerHTML=html;
  placementMarkup.set(status,html);
 }
}
const dragImage=document.createElement('canvas');dragImage.width=dragImage.height=1;dragImage.setAttribute('aria-hidden','true');Object.assign(dragImage.style,{position:'fixed',left:'-10px',top:'0',pointerEvents:'none'});document.body.append(dragImage);
function hoverCell(cell){if(modalRoot.children.length&&!cell)return;ctx.hover=cell;if(!visibleBattle())return;let p=null;if(cell&&state.phase==='prep'){
 if(ctx.deployUid){const unit=deploymentUnit();if(unit)p=Rules.placement(state,unit,cell.x,cell.z);}
 else if(ctx.terrainTool)p=Rules.previewTerrain(displayState(),{...(ctx.terrainArea||cell),tool:ctx.terrainTool,brush:ctx.brush,direction:terrainDirection(cell)});
 }ctx.preview=p;updatePlacementStatus();field.selection={...activeSelection()};}
function previewTerrainArea(area){ctx.terrainArea=area;if(!visibleBattle()||state.phase!=='prep'||!ctx.terrainTool)return;ctx.preview=area?Rules.previewTerrain(displayState(),{...area,tool:ctx.terrainTool,brush:'box',direction:ctx.direction}):null;updatePlacementStatus();field.selection={...activeSelection()};}
function commitTerrainArea(area){if(!visibleBattle()||state.phase!=='prep'||!ctx.terrainTool||modalRoot.children.length||interactionLocked())return;ctx.terrainArea=null;setTerrainDraft([...ctx.terrainCommands,{...area,tool:ctx.terrainTool,brush:'box',direction:ctx.direction}]);}
function cellClick(cell){if(!visibleBattle()||modalRoot.children.length||interactionLocked()||!cell)return;if(!tutorialPermit('cell',{cell,unit:deploymentUnit(),terrainTool:ctx.terrainTool}))return;if(state.phase==='prep'&&ctx.deployUid){const uid=ctx.deployUid,unit=deploymentUnit(),p=Rules.placement(state,unit,cell.x,cell.z);if(!p.ok){audio.play('error');return;}const deploy=()=>{const result=Rules.deploy(state,uid,cell.x,cell.z,unit.rotation);if(result.ok){ctx.deployUid=null;ctx.preview=null;}complete(result,'','deploy');};if(p.cost>0)confirm('确认维护与部署',`<p>${Catalog.towers[unit.type].name} → 坐标 ${cell.x}, ${cell.z}</p><div class="cost-line">消耗 ${p.cost} 专注 · 剩余 ${n(state.focus-p.cost)}<br>部署后带宽 ${p.used} / ${p.cap}</div><small>取消不扣费，构造保留当前位置。</small>`,deploy,'支付并部署');else deploy();return;}
 if(state.phase==='prep'&&ctx.terrainTool){const command={x:cell.x,z:cell.z,tool:ctx.terrainTool,brush:ctx.brush,direction:terrainDirection(cell)};setTerrainDraft([...ctx.terrainCommands,command]);return;}
 const u=state.units.find(u=>u.x!==null&&Rules.footprint(state,u).some(c=>c.x===cell.x&&c.z===cell.z));if(u)selectUnit(u.uid);else cancelSelection();
}
function setTerrainDraft(commands){
 const batch=commands.length?Rules.previewTerrainBatch(state,commands):null;
 if(batch&&!batch.ok){toast(batch.reason,true);audio.play('error');return false;}
 ctx.terrainCommands=commands;ctx.terrainBatch=batch;ctx.preview=null;render(true);return true;
}
function unitDialog(uid){const u=state.units.find(u=>u.uid===uid);if(!u)return;const t=Catalog.towers[u.type],s=Rules.unitStats(state,u);modal(`${t.name} · T${u.tier}${u.branch||''}`,`${sprite(u.type,'towers','big',u)}<p>${e(unitEffectText(state,u))}</p><div class="stats-grid"><div>耐久 ${n(u.hp)} / ${n(s.maxHp)}</div><div>攻击 ${n(s.attack)}</div><div>射程 ${n(s.range)}</div><div>带宽 ${s.bandwidth}</div></div><small>${u.branch?'当前分支：'+t.branches[u.branch].name:'T1 · 尚未选择分支'}</small>`);}
function upgradeDialog(uid,{free=false,fusion=false}={}){
 const u=state.units.find(unit=>unit.uid===uid);if(!u)return;
 const requirement=upgradeRequirement(state,u);
 if(!requirement.ok){toast(requirement.reason,true);return;}
 const materialIds=fusion?Rules.fusionCandidates(state,u).slice(0,2).map(unit=>unit.uid):undefined;
 if(fusion&&materialIds.length<2){toast('融合需要另外两座同类、同阶、同分支构造。',true);return;}
 const options={free,fusion,materialIds};
 modal(fusion?'三件融合':u.tier===1?'选择升级分支':'升级构造',growthDialog(state,u,options),[{text:'取消'}],true);
 const panel=modalRoot.querySelector('.growth-panel');
 panel.addEventListener('change',event=>{
  if(!event.target.matches('[name=material]'))return;
  const inputs=[...panel.querySelectorAll('[name=material]')];
  options.materialIds=inputs.filter(el=>el.checked).map(el=>el.value);
  for(const input of inputs)input.disabled=!input.checked&&options.materialIds.length===2;
  panel.querySelector('.material-warning').innerHTML=materialWarning(state,options.materialIds,inputs.length);
  panel.querySelector('.growth-branches').innerHTML=growthBranches(state,u,options);
 });
 panel.addEventListener('click',event=>{
  const button=event.target.closest('[data-dialog-upgrade]');
  if(!button||button.disabled||!panel.isConnected||interactionLocked())return;
  const branch=button.dataset.dialogUpgrade;
  const result=fusion?Rules.fuse(state,uid,branch,options.materialIds):state.phase==='node'?Run.nodeAction(state,'upgrade',{uid,branch}):Rules.upgrade(state,uid,branch,{free});
  if(result.ok){ctx.deployUid=null;ctx.hover=null;}
  if(complete(result,undefined,'upgrade'))closeDialog();
 });
}
function repairDialog(uid,free=false){const u=state.units.find(u=>u.uid===uid);if(!u)return;const s=Rules.unitStats(state,u),cost=free?0:Rules.repairCost(state,u);confirm('确认维修',`<p>${s.name}：耐久 ${n(u.hp)} → ${n(s.maxHp)}</p><div class="cost-line">${free?'本次维修免费':`消耗 ${cost} 专注 · 剩余 ${n(state.focus-cost)}`}</div><p>维修后将回到仓库，需要重新选择部署位置。</p>`,()=>complete(state.phase==='node'?Run.nodeAction(state,'repair',{uid}):Rules.repair(state,uid)),free?'免费维修并离开':'支付并维修');}
function campPick(action){
 const units=[...state.units].filter(u=>action==='repair'?u.hp<Rules.unitStats(state,u).maxHp:u.tier<3).sort((a,b)=>Number(Rules.onField(b))-Number(Rules.onField(a)));
 if(!units.length){toast(action==='repair'?'所有构造耐久已满。':'所有构造均已达到 T3。',true);return;}
 modal(action==='repair'?'选择免费维修的构造':'选择免费升阶的构造',`<p class="muted">高亮边框与“已部署”标记对应当前防线中的构造。</p><div class="service-units">${units.map(u=>{const requirement=upgradeRequirement(state,u),locked=action==='upgrade'&&!requirement.ok;return `<button class="option-button service-unit ${Rules.onField(u)?'is-deployed':''}" data-camp-uid="${u.uid}" ${locked?'disabled':''}><span class="service-status">${positionLabel(u)}</span>${sprite(u.type,'towers','small',u)}<span><strong>${Catalog.towers[u.type].name} T${u.tier}${u.branch||''}</strong><small>${u.uid} · 耐久 ${n(u.hp)} / ${n(Rules.unitStats(state,u).maxHp)}${locked?`<br>${e(requirement.reason)}`:''}</small></span></button>`;}).join('')}</div>`,[{text:'取消'}],true);
 for(const b of modalRoot.querySelectorAll('[data-camp-uid]'))b.addEventListener('click',()=>{ctx.selectedUid=b.dataset.campUid;action==='repair'?repairDialog(b.dataset.campUid,true):upgradeDialog(b.dataset.campUid,{free:true});});
}
function openBuild(){if(!state){toast('开始远征后可以查看当前构筑。');return;}const sorted=Object.entries(state.stats.damageByUnit).sort((a,b)=>b[1]-a[1]);modal('当前心智构筑',`${reportLink(state.lastReport,'build')}<h3>累计生命伤害</h3>${sorted.slice(0,6).map(([uid,damage])=>{
 const unit=state.units.find(u=>u.uid===uid);
 const name=state.unitOrigins?.[uid]?.name||Catalog.towers[unit?.type]?.name||'构造';
 return `<div class="damage-row"><span>${e(name)} #${e(uid.slice(1))} <small>${unit?positionLabel(unit):'已离队'}</small></span><span>${n(damage)}</span></div>`;
}).join('')||'<p>战斗开始后记录每个构造的贡献。</p>'}<hr><h3>收藏品 · ${state.relics.length}</h3>${state.relics.map(id=>`<p style="margin-top:12px">${contentIcon('relics',id,'sticker-inline')}<strong class="gold">${Catalog.relics[id].name}</strong><br>${Catalog.relics[id].description}</p>`).join('')||'<p>尚未获得收藏品</p>'}<hr><h3>天赋 · ${state.talents.length}</h3>${state.talents.map(id=>`<p style="margin-top:12px">${contentIcon('talents',id,'sticker-inline')}<strong class="mint">${Catalog.talents[id].name}</strong><br>${Catalog.talents[id].description}</p>`).join('')||'<p>到达偶数精神深度时获得天赋选择</p>'}<hr><small>${state.depth>=12?'已达到最大精神深度':'经验 '+state.xp+' / '+xpRequirement(state)} · 基础抗性 ${n(state.resistance)} · 当前有效抗性 ${n(currentResistance(state))}</small>`,[{text:'返回'}]);}
function openLog(){if(!state){toast('远征开始后才会产生战斗记录。');return;}const logs=state.stats.pressureLog||[],damage=Run.spiritDamage(state.stats);modal('战斗与精神压力记录',`${reportLink(state.lastReport,'log')}<div class="row spread"><span class="coral">突破伤害 ${n(state.stats.breachDamage)}</span><span class="gold">死亡压力 ${n(damage.pressure)}</span>${damage.drainDamage?`<span>精神征收 ${n(damage.drainDamage)}</span>`:''}</div><hr><div class="scroll-panel">${logs.slice(-150).reverse().map(log=>`<div class="log-line">${e(log.name||log.source||log.enemy||'异常信号')}<br>原始 ${n(log.raw??log.original)} · 距离 ${n(log.distance)} · 传入 ${n((log.modified??log.raw)-(log.distanceReduction??0))}<br>抗性吸收 ${n(Math.min(log.resistance,(log.modified??log.raw)-(log.distanceReduction??0)))} · 枢纽屏障 ${n(log.nexusAbsorbed||0)} · 道具吸收 ${n(log.itemAbsorbed||0)} → 最终伤害 ${n(log.damage??log.final)}</div>`).join('')||'<p>尚未记录死亡压力。</p>'}</div><hr><div class="scroll-panel">${state.stats.history.slice(-60).reverse().map(h=>`<div class="log-line">${e(historyLabel(h))}</div>`).join('')}</div>`,[{text:'返回'}],true);}
function catalogInfo(kind,id,encounterState=null){
 const c=Catalog[kind]?.[id];if(!c)return;
 if(kind==='enemies'){modal(c.name,Screens.enemyDetails(encounterState,c),[{text:'了解'}],true);return;}
 if(kind==='towers'){const unit={type:id,tier:1,branch:null,hp:c.hp,x:null,z:null};modal(c.name,`${sprite(id,kind,'big')}<p>${e(unitEffectText(null,unit))}</p><div class="stats-grid"><div>耐久 ${c.hp}</div><div>攻击 ${c.attack}</div><div>射程 ${c.range}</div><div>带宽 ${c.bandwidth}</div></div>${['A','B'].map(branch=>`<div class="cost-line"><strong>T2${branch} · ${c.branches[branch].name}</strong><p>${e(unitEffectText(null,{...unit,tier:2,branch}))}</p></div>`).join('')}`);return;}
 modal(c.name,`${contentIcon(kind,id,'sticker-large')}<p>${e(c.description||c.theme||'')}</p>`);
}
function openEncounter(){const encounter=currentEncounter();modal('本场敌群情报',`${Screens.difficultyDetails(state)}<p>${encounter.total} 个计划敌人 · 增援总预算 ${encounter.reinforcementBudget}</p><div class="scroll-panel">${encounter.groups.map(g=>`<div class="log-line"><strong class="gold">敌群 ${g.index+1} · ${n(g.at)} 秒起</strong><br>${g.count} 个敌人 · ${g.entries.map(id=>Rules.entriesOf(state).find(x=>x.id===id)?.name||id).join(' / ')}<br>${g.types.map(id=>Catalog.enemies[id]?.name||id).join(' · ')}</div>`).join('')}<hr>${encounter.queue.map(q=>`<div class="log-line">${n(q.at)} 秒 · ${Catalog.enemies[q.type].name} · ${Rules.entriesOf(state).find(x=>x.id===q.entry)?.name}</div>`).join('')}</div>`,[{text:'了解'}]);}

async function dispatch(action,target){
 if(interactionLocked())return;
 // A nested dialog can retire and sanitize the originating button before confirmation.
 const d={...target?.dataset};
 if(action==='pv'&&screen==='menu'){pvPlayer.open(target);return;}
 if(action==='tutorial'){beginTutorial();return;}
 if(tutorialSession&&action==='menu'){leaveTutorial();return;}
 if(!tutorialPermit(action,d))return;
 if(inventoryAction(action,d))return;
 if(action==='new'){startNew();return;}
 if(action==='retry-seed'&&['won','lost'].includes(state?.phase)){startNew(state);return;}
 if(action==='continue'){const loaded=store.load();if(!loaded.ok){toast(loaded.reason,true);return;}state=loaded.state;screen='run';navigation.length=0;clearInput();ctx.footerCollapsed=false;ctx.paused=false;settle();render();if(loaded.recovered)toast(loaded.reason,true);else if(difficultyProfile(state).revision<CURRENT_DIFFICULTY_REVISION)toast('这次远征沿用旧难度规则；新建远征将采用新的敌人强度与机制。');return;}
 if(action==='menu'){if(screen==='run'&&state?.phase==='battle'){confirm('返回主菜单',`<p>本场战斗的部署已保存。下次继续将回到开战前，重新开始本场战斗。</p>`,()=>{save();ctx.paused=true;screen='menu';clearInput();render();},'保存并返回');}else{save();screen='menu';clearInput();render();}return;}
 if(['settings','help','credits','codex'].includes(action)){if(screen!==action)navigation.push(screen);screen=action;render();return;}
 if(action==='back'){screen=navigation.pop()||'menu';render();return;}
 if(action==='refresh'){render();return;}
 if(action==='nexus-recap'){const room=state.nexus?.[state.act],gift=Catalog.relics[room?.choice],m=Catalog.messengers[room?.messenger];modal('心神枢纽 · '+(room?.choice&&m?m.name:'本幕入口'),gift?`${contentIcon('relics',gift.id,'sticker-large')}<h3>${gift.name}</h3><p>${e(gift.description)}</p><small>本幕入口已选择的赠礼，持续到本局结束。</small>`:'<p>这份旧存档已越过本幕入口。后续转幕时将遇见新的精神使者。</p>');return;}
 if(action==='boss-intel'){modal('控制信号情报',Screens.bossIntel(state));return;}
 if(action==='build'){openBuild();return;}
 if(action==='log'){openLog();return;}
 if(action==='field-report'&&state?.lastReport){
  const parent=target.dataset.returnTo;
  const back=parent==='build'?openBuild:parent==='log'?openLog:null;
  modal('单场战报',reportBody(state.lastReport),[{text:'返回',run:back}],true);return;
 }
 if(action==='recovery-info'&&visibleBattle()){
  const details=orderDetails(state);if(details)modal('战地回收 · 可选目标',details);return;
 }
 if(action==='codex-tab'){ctx.codexTab=d.tab;render();return;}
 if(action==='catalog-info'){catalogInfo(d.kind,d.id);return;}
 if(action==='enemy-info'){catalogInfo('enemies',d.id,d.bossPreview?{...state,floor:Catalog.acts[state.act].floors-1}:state);return;}
 if(action==='unit-info'){unitDialog(d.uid);return;}
 if(action==='map-node'){routeReader?.select(target,target.matches(':focus-visible'));return;}
 if(action==='enter'){if(routeReader?.selectedId!==d.id)return;clearInput();const result=Run.enterNode(state,d.id);if(result.ok){ctx.mapHover=null;ctx.footerCollapsed=false;ctx.warehouseTab='stored';ctx.toolTab='units';field.setState(state);field.frameBoard();}complete(result,'',state.currentNode?.eventData?null:'confirm');return;}
 if(action==='select-unit'){selectUnit(d.uid);return;}
 if(action==='clear-selection'){cancelSelection();return;}
 if(action==='move'){selectUnit(d.uid,true);return;}
 if(action==='withdraw'){const u=state.units.find(u=>u.uid===d.uid),cost=Rules.moveCost(state,u);confirm('确认撤回构造',`<p>${Catalog.towers[u.type].name} 将返回仓库。</p><div class="cost-line">消耗 ${cost} 专注 · 剩余 ${n(state.focus-cost)}</div>`,()=>complete(Rules.withdraw(state,d.uid)),'支付并撤回');return;}
 if(action==='repair'){repairDialog(d.uid);return;}
 if(action==='upgrade'||action==='fuse'){upgradeDialog(d.uid,{fusion:action==='fuse'});return;}
 if(action==='tab-units'){if(ctx.terrainBatch){toast('先确认或取消地形草稿。',true);return;}ctx.toolTab='units';ctx.footerCollapsed=false;ctx.terrainTool=null;ctx.preview=null;renderDock();return;}
 if(action==='tab-terrain'){fadeDepartingPanel(app.querySelector('.battle-sidebar:has(#inspector>*)'),transitions);ctx.selectedUid=null;ctx.deployUid=null;ctx.preview=null;ctx.toolTab='terrain';ctx.footerCollapsed=false;ctx.terrainTool='raise';renderDock();return;}
 if(action==='warehouse-tab'){if(ctx.warehouseTab!==d.tab){ctx.warehouseTab=d.tab;renderDock();}return;}
 if(action==='terrain-tool'){if(d.tool==='ramp'&&ctx.terrainTool!=='ramp')ctx.brush='single';ctx.terrainTool=d.tool;ctx.selectedUid=null;ctx.deployUid=null;ctx.preview=null;renderDock();return;}
 if(action==='undo'){if(ctx.terrainCommands.length)setTerrainDraft(ctx.terrainCommands.slice(0,-1));else complete(Rules.undoTerrain(state),'已撤销上次地形操作并退还专注。');return;}
 if(action==='terrain-cancel'){setTerrainDraft([]);toast('草稿已取消，地形和专注保持原样。');return;}
 if(action==='terrain-commit'){const batch=Rules.previewTerrainBatch(state,ctx.terrainCommands);if(!batch.ok){toast(batch.reason,true);return;}const commands=ctx.terrainCommands.map(c=>({...c}));confirm('确认整批地形改造',`<p>${commands.length} 笔 · ${batch.count} 格次，合并修改 ${batch.cells.length} 格。</p><div class="cost-line">合计 ${batch.cost} 专注 · 确认后剩余 ${n(state.focus-batch.cost)}<br>本场累计 ${batch.trial.terrainEdits} 格次 · 下一格 ${Rules.terrainCost(batch.trial,1)} 专注</div><p>草稿中的地形与路径将一次生效。返回后可继续编辑。</p>`,()=>{const result=Rules.applyTerrainBatch(state,commands);if(result.ok){ctx.terrainCommands=[];ctx.terrainBatch=null;ctx.preview=null;}complete(result,'整批地形已确认。','terrain');},'支付并确认全部');return;}
 if(action==='toggle-footer'){ctx.footerCollapsed=!ctx.footerCollapsed;renderDock();return;}
 if(action==='camera'){if(d.dir==='focus')field.focus(true);else if(d.dir==='left'||d.dir==='right')field.rotate((d.dir==='left'?-1:1)*Math.PI/4,true);else field.zoom(d.dir,true);return;}
 if(action==='enemy-intel'){entranceIntel?.toggle(target);if(state.phase==='battle')entranceIntel?.updateClock(state.battle);return;}
 if(action==='encounter'){openEncounter();return;}
 if(action==='start'){if(ctx.terrainBatch){toast('先确认或取消地形草稿，再开始战斗。',true);return;}confirm('锁定防线并开始战斗',preflight(state,currentEncounter()),()=>{clearInput();if(!save())return;const result=tutorialSession?Tutorial.startTutorialBattle(state):startBattle(state);if(result.ok){ctx.paused=false;ctx.footerCollapsed=true;ctx.toolTab='units';ctx.warehouseTab='deployed';save();render();audio.play('heavy');}else toast(result.reason,true);},'开始战斗');return;}
 if(action==='pause'||action==='speed'){updatePlayback(action,Number(d.speed));return;}
 if(action==='skip-tutorial'){settings.tutorial=false;persistSettings();render();return;}
 if(action==='nexus-gift'){
  const room=target.closest('.nexus-room');if(state.phase==='nexus'&&room)selectGift(room,d.id);return;
 }
 if(action==='accept-gift'){
  const selected=app.querySelector('.nexus-gift[aria-pressed="true"]');
  if(state.phase==='nexus'&&selected&&selected.dataset.id===d.id)completeActEntry(Run.chooseNexus(state,d.id));
  return;
 }
 if(action==='reward-batch'){
  const index=Number(d.index);if(index===state.rewardQueue[0]?.recoveryBatch)return;
  const result=Run.selectRecoveryBatch(state,index);
  if(!result.ok){toast(result.reason,true);return;}
  const keyboard=target.matches(':focus-visible');
  save();render();
  if(keyboard)app.querySelector('[data-action=reward-batch][aria-pressed=true]')?.focus({preventScroll:true});
  revealContent(app.querySelector('.reward-screen .choice-grid'));return;
 }
 if(action==='pass-unit'&&Run.canPassUnit(state)){
  confirm('放弃本次构造奖励','<p>不领取这份奖励，背包里的构造保持不变。其余奖励仍可领取。</p>',()=>complete(Run.chooseReward(state,'skip')),'确认放弃');return;
 }
 if(action==='reward'){clearInput();complete(Run.chooseReward(state,d.id));return;}
 if(action==='camp-heal'){confirm('在营地休息','<p>恢复精神后会离开营地，本节点其他服务不再可用。</p>',()=>complete(Run.nodeAction(state,'heal')),'休息并离开');return;}
 if(action==='camp-repair'||action==='camp-upgrade'){campPick(action==='camp-repair'?'repair':'upgrade');return;}
 if(action==='shop-shelf'){
  const catalog=target.closest('.node-shop');if(!catalog)return;
  if(ctx.shopShelf===d.shelf)return;
  ctx.shopShelf=d.shelf;
  for(const tab of catalog.querySelectorAll('[data-shelf]'))tab.setAttribute('aria-pressed',String(tab===target));
  for(const panel of catalog.querySelectorAll('[data-shelf-panel]')){panel.inert=panel.dataset.shelfPanel!==ctx.shopShelf;panel.hidden=panel.inert;}
  syncRails(catalog);
  return;
 }
 if(action==='node-leave'){complete(Run.nodeAction(state,'leave'));return;}
 if(['buy-unit','buy-relic','buy-item'].includes(action)){buyDialog(action,d.id);return;}
 if(action==='treasure'){confirm('选择这件收藏品',`${contentIcon('relics',d.id,'sticker-large')}<p>${Catalog.relics[d.id].name}</p><p>${Catalog.relics[d.id].description}</p><small>带走后离开宝库。</small>`,()=>complete(Run.nodeAction(state,'treasure',{id:d.id})),'带走并离开');return;}
 if(action==='empty-treasure'){complete(Run.nodeAction(state,'treasure'));return;}
 if(action==='event-choice'){chooseEvent(Number(d.index));return;}
 if(action==='event-confirm'){chooseEvent(Number(d.index),true);return;}
 if(action==='event-skip'){finishReading?.('skip');return;}
 if(action==='event-decline'){complete(Run.nodeAction(state,'event-decline'));return;}
 if(action==='event-continue'){complete(Run.nodeAction(state,'event-continue'),'');return;}
 if(action==='act-continue'){completeActEntry(Run.continueAct(state));return;}
 if(action==='fullscreen'){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('浏览器未允许全屏，可使用 F11。',true);}return;}
 if(action==='unlock-content'){const draft=Run.cloneState(profile),result=Saves.unlockContent(draft,d.id);if(result.ok){const saved=store.saveProfile(draft);if(saved.ok){profile=draft;render();toast(result.reason);}else toast(saved.reason,true);}else toast(result.reason,true);return;}
}
tutorialRoot.addEventListener('click',event=>{
 const button=event.target.closest('[data-tutorial-action]');
 if(!tutorialSession||!button||interactionLocked()||modalRoot.children.length)return;
 audio.unlock();audio.play('click');
 if(['exit','finish'].includes(button.dataset.tutorialAction))leaveTutorial();
 else if(button.dataset.tutorialAction==='restart')beginTutorial();
 else if(button.dataset.tutorialAction==='next'){progressTutorial('next');render();}
});
// Let native buttons activate on release. A touch hold on a choice must not open the browser callout.
document.addEventListener('contextmenu',event=>{
 if(event.target.closest?.('.nexus-gift,.map-node,.route-nexus,.shop-product,.choice-card,.event-choice-button,[data-pressure-preview]')&&!event.target.closest('input,select,textarea,a'))event.preventDefault();
});
app.addEventListener('click',event=>{
 if(event.target.closest('.event-material select'))return;
 const button=event.target.closest('[data-action]')||event.target.closest('.event-card')?.querySelector('.event-choice-button'),action=button?.dataset.action;
 if(eventConfirmation&&!['event-choice','event-confirm'].includes(action))setEventConfirmation();
 if(!button&&event.target.closest('.event-stage'))finishReading?.(true);
 if(interactionLocked()||!button||button.disabled||button.tagName==='SELECT'||button.tagName==='INPUT')return;
 audio.unlock();if(!['select-unit','move','clear-selection','enter','reward','undo','node-leave','empty-treasure'].includes(action))audio.play('click');
 dispatch(action,button).catch(reportError);
});
// Start the title score and load the click sample on the first deliberate input.
for(const name of ['pointerdown','keydown'])document.addEventListener(name,()=>audio.unlock(),{capture:true,once:true});
document.addEventListener('pointerdown',event=>{if(!modalRoot.children.length&&!event.target.closest?.('.entry-intel'))entranceIntel?.close();},true);
app.addEventListener('change',event=>{const t=event.target,d=t.dataset;try{
 if(d.action&&!tutorialPermit(d.action,{...d,value:t.value})){render();return;}
 if(d.eventUnit!==undefined||d.eventItem!==undefined){
  const index=Number(d.eventUnit??d.eventItem),payload=eventPayload(index),preview=Run.eventPreview(state,index,payload);
  const card=t.closest('[data-event-card]'),details=card.querySelector('.event-result'),hint=card.querySelector('.event-choice-hint');
  details.innerHTML=eventEffectRows(preview.details,preview.failures);revealContent(details);
  card.querySelector('.event-choice-button').disabled=!preview.canChoose;
  card.classList.toggle('unavailable',!preview.canChoose);
  hint.textContent=preview.failures.join(' · ')||'条件不足';hint.hidden=preview.canChoose;
  setEventConfirmation(preview.canChoose?{...payload,preview:preview.details.join('\n')}:null);
  return;
 }
 if(d.action==='priority')complete(Rules.setPriority(state,d.uid,t.value));
 else if(d.action==='brush'){ctx.brush=t.value;ctx.preview=null;renderDock();}
 else if(d.action==='direction'){if(ctx.terrainTool==='ramp'&&ctx.brush==='single')ctx.rampAuto=t.value==='auto';if(t.value!=='auto')ctx.direction=Number(t.value);ctx.preview=null;field.setSelection(activeSelection());hoverCell(ctx.hover);}
 else if(d.action==='tutorial-setting'){settings.tutorial=t.checked;persistSettings();}
 else if(d.action==='motion-setting'){settings.reducedMotion=t.checked;persistSettings();if(settings.reducedMotion){transitions.finish('reduced-motion');dialogs.finish();}field.setSelection(activeSelection());syncSceneMotion();}
 else if(d.action==='resolution-setting'){const draft={...settings,resolution:normalizeResolution(t.value)},result=tutorialSession?{ok:true}:store.saveSettings(draft);if(result.ok){settings=draft;applyScale();revealContent(app.querySelector('#resolution-status'));}else{t.value=settings.resolution;toast(result.reason,true);}}
 else if(d.action==='ui-scale'){const ticket=transitions.capture({reducedMotion:settings.reducedMotion});settings.uiScale=Number(t.value);persistSettings();applyScale();transitions.commit(ticket).then(()=>{if(t.isConnected&&document.activeElement===document.body)t.focus({preventScroll:true});});}
 }catch(error){reportError(error);}});
app.addEventListener('input',event=>{const t=event.target,d=t.dataset;if(t.matches('[data-codex-search],[data-codex-known]')){filterCodex();return;}if(d.action==='volume'){const key=d.key==='sfx'?'effects':d.key;settings[key]=Number(t.value)/100;numbers.set('volume-'+d.key,Number(t.value));audio.setVolumes({master:settings.master,music:settings.music,sfx:settings.effects,ui:settings.ui});persistSettings();}});

app.addEventListener('dragstart',event=>{const card=event.target.closest('.unit-card');if(interactionLocked()||!card||state?.phase!=='prep'){event.preventDefault();return;}if(!tutorialPermit('select-unit',{uid:card.dataset.uid})){event.preventDefault();return;}selectUnit(card.dataset.uid,true,!!app.querySelector('#inspector>*'),false);event.dataTransfer.setData('text/plain',card.dataset.uid);event.dataTransfer.effectAllowed='move';event.dataTransfer.setDragImage(dragImage,0,0);});
// Native HTML dragging can suspend requestAnimationFrame in Chromium. Draw the
// current preview from dragover as well, so its footprint and range track input.
canvas.addEventListener('dragover',event=>{if(interactionLocked()||!ctx.deployUid)return;event.preventDefault();field.pointer=field.pointerPosition(event);field.updateHover();field.render(performance.now());});
canvas.addEventListener('dragleave',()=>field.clearHover());
canvas.addEventListener('drop',event=>{event.preventDefault();field.pointer=field.pointerPosition(event);field.updateHover();if(ctx.hover)cellClick(ctx.hover);});
app.addEventListener('dragend',()=>{if(ctx.deployUid&&!modalRoot.children.length){ctx.deployUid=null;ctx.preview=null;ctx.hover=null;field.setSelection(activeSelection());updatePlacementStatus();}});
modalRoot.addEventListener('click',event=>{const action=event.target.closest('[data-action]');if(action&&!interactionLocked()){Promise.resolve(dispatch(action.dataset.action,action)).catch(reportError);return;}const t=event.target.closest('[data-modal]');if(transitions.active||!t)return;const callback=dialogCallbacks.get(t.dataset.modal);if(callback){const previous=t.closest('.modal'),result=callback();if(result!==false&&modalRoot.contains(previous))closeDialog();}else closeDialog();});
document.addEventListener('keydown',event=>{
 if(pvPlayer.isOpen)return;
 if(finishActEntry){
  if(event.key==='Escape'){event.preventDefault();finishActEntry();}
  if(event.key==='Tab'){event.preventDefault();document.querySelector('.entry-skip')?.focus();}
  return;
 }
 const editing=/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
 if(event.repeat&&!editing&&(event.key==='Enter'||event.code==='Space')){event.preventDefault();return;}
 if(event.key==='Escape'&&!modalRoot.children.length&&screen==='run'&&state?.phase==='nexus'){
  const chosen=app.querySelector('.nexus-gift[aria-pressed="true"]');
  if(chosen){selectGift(chosen.closest('.nexus-room'),null);chosen.focus({preventScroll:true});event.preventDefault();return;}
 }
 if(event.key==='Escape'){
  event.preventDefault();
  if(transitions.skipNarrative())return;
  if(modalRoot.children.length){closeDialog();return;}
  if(dialogs.active||entranceIntel?.close(true)||routeReader?.dismiss()||finishReading?.('skip'))return;
  if(eventConfirmation)setEventConfirmation();
  else if(visibleBattle()){if(!transitions.active)cancelSelection();}
  else if(tutorialSession&&screen==='run')leaveTutorial();
  else if(screen!=='menu'){screen=navigation.pop()||'menu';render();}
  return;
 }
 if(interactionLocked())return;
 if(modalRoot.children.length){if(event.key==='Tab'){const focusable=[...modalRoot.querySelectorAll('button:not(:disabled),input,select,a,[tabindex="0"]')],first=focusable[0],last=focusable.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}return;}
 if(editing||event.target.closest?.('.gate-markers')&&(event.code==='Space'||event.key==='Enter'))return;if(visibleBattle()&&state.phase==='prep'&&event.key.toLowerCase()==='r'&&(ctx.deployUid||ctx.selectedUid)){event.preventDefault();const selected=state.units.find(u=>u.uid===(ctx.deployUid||ctx.selectedUid));if(ctx.terrainBatch){toast('先确认或取消地形草稿。',true);return;}if(!selected||selected.hp<=0||Catalog.towers[selected.type].footprint[0]===Catalog.towers[selected.type].footprint[1])return;if(!ctx.deployUid)selectUnit(selected.uid,true);const u=deploymentUnit(),fp=Catalog.towers[u.type].footprint;if(fp[0]!==fp[1]){ctx.deployRotation=(ctx.deployRotation+1)%4;ctx.preview=null;field.setSelection(activeSelection());if(ctx.hover)hoverCell(ctx.hover);else updatePlacementStatus();field.render(performance.now());}return;}if(visibleBattle()&&state.phase==='battle'&&event.code==='Space'){event.preventDefault();if(!event.repeat)updatePlayback('pause');}else if(visibleBattle()&&state.phase==='battle'&&['1','2','3'].includes(event.key)){updatePlayback('speed',Number(event.key));}
});
function clearTransientPreviews(){routeReader?.clearPreview();pressureHover?.clear();field.clearHover();}
window.addEventListener('blur',clearTransientPreviews);
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTransientPreviews();finishActEntry?.(false);}syncSceneMotion();if(document.hidden&&state?.phase==='battle'){ctx.paused=true;save();if(visibleBattle())render();}});
window.addEventListener('beforeunload',()=>save());
window.addEventListener('pagehide',()=>{finishActEntry?.(false);pvPlayer.close({restoreFocus:false});transitions.finish('pagehide');dialogs.finish();metalFlow.setReducedMotion(true);app.querySelector('[data-menu-film]')?.pause();});
window.addEventListener('pageshow',syncSceneMotion);
window.addEventListener('resize',()=>applyScale());
document.addEventListener('fullscreenchange',()=>revealContent(app.querySelector('.settings-grid')));
function setHudText(id,value){
 const node=document.getElementById(id),text=String(value);
 if(node&&node.textContent!==text)node.textContent=text;
}

function updateItemStatus(battle){
 const status=document.getElementById('item-status');
 if(!status)return;
 const entries=(battle.itemBuffs||[]).map(buff=>({key:buff.type,label:items[buff.type].name,value:Math.ceil(Math.max(0,buff.until-battle.time)),time:true}));
 if(battle.itemShield>0)entries.push({key:'item-shield',label:'火种护膜',value:battle.itemShield});
 if(battle.nexusShield>0)entries.push({key:'nexus-shield',label:'枢纽屏障',value:battle.nexusShield});
 const signature=entries.map(entry=>entry.key).join('/');
 if((status.dataset.items||'')!==signature){
  status.dataset.items=signature;
  status.innerHTML=entries.map(entry=>e(entry.label)+' '+readout(entry.key,entry.value,entry.time?'integer':'decimal')+(entry.time?' 秒':'')).join(' · ');
  bindReadouts();
 }
 for(const entry of entries)numbers.set(entry.key,entry.value);
}

function updateHud(){
 if(!visibleBattle())return;
 const byId=id=>document.getElementById(id);
 const maxDepth=state.depth>=12,needed=maxDepth?1:xpRequirement(state);
 const progress=byId('hud-xp-bar'),xp=maxDepth?1:Math.min(state.xp,needed);
 const xpText=maxDepth?'已满级':`${n(state.xp)} / ${needed}`;
 if(progress){
  if(progress.max!==needed)progress.max=needed;
  if(maxDepth&&progress.value!==xp)progress.value=xp;
  const description=maxDepth?'已达到最大精神深度':`${xpText} 经验`;
  if(progress.getAttribute('aria-valuetext')!==description)progress.setAttribute('aria-valuetext',description);
 }
 if(maxDepth)setHudText('hud-xp-value',xpText);
 else {
  const oldDepth=numbers.target('depth');
  numbers.set('xp',state.xp,performance.now(),oldDepth!=null&&state.depth>oldDepth?0:undefined);
  numbers.set('xp-needed',needed);
 }
 numbers.set('depth',state.depth);
 numbers.set('spirit',state.spirit);
 numbers.set('spirit-max',state.maxSpirit);
 const meter=byId('hud-spirit');
 if(meter&&(meter.getAttribute('aria-valuenow')!==String(state.spirit)||meter.getAttribute('aria-valuemax')!==String(state.maxSpirit))){
  const reading=Screens.spiritDialReading(state.spirit,state.maxSpirit);
  meter.setAttribute('aria-valuemax',state.maxSpirit);
  meter.setAttribute('aria-valuenow',state.spirit);
  if(!numbers.moving('spirit'))meter.style.setProperty('--hud-sweep',reading.sweep);
  meter.dataset.low=String(reading.low);
  meter.dataset.wide=String(reading.wide);
 }
 numbers.set('echo',state.echo||0);
 numbers.set('focus',state.focus);
 const bw=Rules.bandwidthState(state);
 numbers.set('band-used',bw.used);
 numbers.set('band-cap',bw.cap);
 const band=byId('hud-bandwidth'),overloaded=bw.disabled.length>0;
 if(band&&band.dataset.overloaded!==String(overloaded)){
  band.dataset.overloaded=String(overloaded);
  setHudText('hud-band-label',overloaded?'带宽过载':'已用 / 有效带宽');
 }
 const overload=byId('overload')?.firstElementChild;
 if(overload){
  const disabled=bw.disabled.length>0;
  if(overload.hidden===disabled)overload.hidden=!disabled;
  if(disabled){
   const names=bw.disabled.map(uid=>Catalog.towers[state.units.find(unit=>unit.uid===uid).type].name);
   const message=`⚠ ${bw.sources.join(' / ')} · 需恢复 ${bw.shortfall} 带宽\n已禁用：${names.join('、')}`;
   if(overload.textContent!==message)overload.textContent=message;
  }
 }
 const selected=state.units.find(unit=>unit.uid===ctx.selectedUid);
 if(selected){
  const stats=Rules.unitStats(state,selected);
  numbers.set(selected.uid+'-hp',selected.hp);numbers.set(selected.uid+'-max-hp',stats.maxHp);
  numbers.set(selected.uid+'-attack',stats.attack);numbers.set(selected.uid+'-rate',stats.rate);
 }
 if(state.phase!=='battle')return;
 const b=state.battle;
 if(field.hoveredEnemy)setHudText('enemy-vitals',enemyVitals(field.hoveredEnemy));
 updateOrder(app.querySelector('.field-order'),state);
 for(const card of app.querySelectorAll('.unit-card[data-hp]')){
  const u=state.units.find(unit=>unit.uid===card.dataset.uid);
  if(!u||Number(card.dataset.hp)===u.hp)continue;
  const stats=Rules.unitStats(state,u),hp=stats.maxHp,t=Catalog.towers[u.type];
  card.dataset.hp=String(u.hp);
  card.setAttribute('aria-label',`${t.name} · ${labels[t.role]} · 耐久 ${n(u.hp)}/${n(hp)} · 带宽 ${stats.bandwidth}`);
  card.querySelector('.hpbar i').style.width=Math.max(0,100*u.hp/hp)+'%';
  card.classList.toggle('broken',u.hp<=0);
  if(u.hp<=0)card.querySelector('.deployed-mark').textContent='损毁';
 }
 updateItemStatus(b);
 numbers.set('battle-time',b.time);
 numbers.set('active-enemies',b.enemies.filter(enemy=>!enemy.dead).length);
 numbers.set('waiting-enemies',Math.max(0,b.total-b.spawned));
 const arrivals=byId('arrival-progress');
 if(arrivals){
  if(arrivals.value!==b.spawned)arrivals.value=b.spawned;
  numbers.set('arrived',b.spawned);
  numbers.set('scheduled',b.queue.length);
  entranceIntel?.updateClock(b);
 }
 const wave=byId('hud-wave');
 if(wave&&wave.hidden===!!b.bossKilled)wave.hidden=!b.bossKilled;
 setHudText('hud-wave',b.bossKilled?'首领已击败 · 清理余敌':'');
}
function frame(time){const dt=Math.min(.1,(time-lastTime)/1000||0);lastTime=time;let events=[];
 try{if(screen==='run'&&state?.phase==='battle'&&!ctx.paused&&!modalRoot.children.length&&!interactionLocked()){accumulator+=dt*ctx.speed;let steps=0;while(accumulator>=.05&&steps++<12){accumulator-=.05;const result=stepBattle(state,.05);events.push(...(result.events||[]));if(result.finished){Run.finishBattle(state,{won:result.finished==='won'});clearInput();settle();save();render();audio.play(state.phase==='lost'?'defeat':'victory');break;}}}else if(state?.phase!=='battle')accumulator=0;
 const spiritHit=events.length&&visibleBattle()&&spiritFeedback.receive(events,time);
 if(visibleBattle()&&state.phase==='battle'&&!ctx.paused&&!modalRoot.children.length&&!interactionLocked())field.setInterpolation(accumulator/.05);
 if(visibleBattle()&&!transitions.active){field.render(time,events);entranceIntel?.position();}if(tutorialSession&&screen==='run')updateTutorialTargets(tutorialRoot,tutorialSession,state,ctx,field,time);for(const event of events)audio.play(event);audio.update({danger:state?.battle?.danger||0,boss:state?.currentNode?.type==='boss',paused:state?.phase==='battle'&&(ctx.paused||screen!=='run'||!!modalRoot.children.length||interactionLocked())});if(visibleBattle()&&state.phase==='battle'&&!ctx.paused&&!modalRoot.children.length&&(spiritHit||time-lastHud>200)){lastHud=time;updateHud();}
 numbers.tick(time);spiritFeedback.tick(time);
 }catch(error){ctx.paused=true;reportError(error);}requestAnimationFrame(frame);}
let lastError='';function reportError(error){const message=error?.stack||String(error);if(lastError===message)return;lastError=message;console.error(error);toast(`游戏运行遇到问题：${error?.message||error}。当前安全存档仍保留。`,true);}
window.addEventListener('error',event=>reportError(event.error||event.message));
render();requestAnimationFrame(frame);const migration=store.migrationNotice?.();if(migration)toast(migration);if(volatileStorage)toast('浏览器拒绝本地存储，本次仅临时运行。请允许此站点存储后再开始正式远征。',true);
