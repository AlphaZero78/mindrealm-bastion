function recipes(source){return Object.freeze(Object.fromEntries(Object.entries(source).map(([id,value])=>{
 const [motif,palette,badge]=value.split(' ');return[id,Object.freeze({motif,palette,badge:badge||null})];
})));}
export const CONTENT_STICKERS=Object.freeze({
 relics:recipes({
  elevated_lens:'lens sky up',clear_horizon:'sunrise ice spark',skyhook_rounds:'rocket gold wing',calibrated_scope:'target steel check',overlook_protocol:'eye indigo down',
  impact_lattice:'grid coral burst',return_current:'coil sky loop',cheap_relocation:'base mint arrow',repair_reserve:'toolkit mint plus',lasting_anchor:'anchor steel shield',
  mesh_network:'network sky link',shared_clock:'clock violet twin',maintenance_loop:'loop mint plus',redundant_relay:'relay gold twin',local_shield:'shield violet heart',
  distant_silence:'bell ice wave',resistance_prism:'crystal violet shield',slow_decay:'hourglass mint wave',clean_kill:'feather ice spark',pulse_absorber:'cushion sky bolt',
  redline_amplifier:'speaker coral bolt',crisis_focus:'battery coral target',pain_filter:'filter rose heart',final_resolve:'flame coral shield',volatile_clarity:'bomb gold star',
  wide_channel:'plug sky plus',compact_encoding:'chip indigo layers',overload_buffer:'cushion rose shield',signal_dividend:'coin gold wave',relay_efficiency:'relay mint bolt',
  nexus_horizon:'eye sky spark',nexus_lens:'telescope ice target',nexus_terraces:'base violet up',nexus_watchline:'compass sky eye',nexus_floating_stairs:'stairs ice wing',nexus_target_notes:'book steel target',
  nexus_bastion:'shieldwall steel flag',nexus_thorns:'crown coral bolt',nexus_sentinel:'helmet gold eye',nexus_shared_burden:'handshake mint shield',nexus_rebuke:'sword indigo burst',nexus_watch_rotation:'flag gold clock',
  nexus_second_skin:'shield mint leaf',nexus_stitch:'needle rose heart',nexus_aftercare:'toolkit coral sun',nexus_patchwork:'cloak rose plus',nexus_calm_pulse:'heartpulse mint wave',nexus_suture:'syringe ice plus',
  nexus_credit:'lamp gold clock',nexus_blueprint:'scroll sky gear',nexus_small_voices:'speech violet music',nexus_portable_archive:'archive indigo wing',nexus_study_credit:'book gold star',nexus_thrifty:'book steel coin',
  nexus_crown:'mountain gold crown',nexus_skyfire:'furnace coral wing',nexus_airlock:'gate indigo wing',nexus_crossfire:'mountain sky twin',nexus_survey_wings:'wings ice target',nexus_moving_terrace:'base violet arrow',
  nexus_choir:'music violet link',nexus_clock:'starclock gold music',nexus_open_channel:'relay sky music',nexus_harmonic_bridge:'bridge rose wave',nexus_auxiliary_bus:'plug violet plus',nexus_resonant_workshop:'wrenchgear mint music',
  nexus_stillness:'gate ice snow',nexus_silence:'bell ice snow',nexus_distance:'ruler ice flag',nexus_quiet_margin:'shield ice snow',nexus_distant_snow:'flag sky snow',nexus_slow_echo:'echo violet snow',
  nexus_red_tide:'gemheart coral wave',nexus_lifeline:'lifebuoy rose shield',nexus_sacrifice:'coin indigo heart',nexus_deep_reserve:'archive sky wave',nexus_survival_pulse:'heartpulse coral bolt',nexus_return_tide:'wave mint plus',
  nexus_verdict:'scale steel bolt',nexus_precision:'target indigo eye',nexus_quiet_end:'music steel shield',nexus_decree_breaker:'target coral burst',nexus_last_measure:'ruler gold eye',nexus_signal_dam:'shieldwall indigo wave',
  nexus_ensemble:'three coral music',nexus_few:'chair violet star',nexus_many:'speech sky twin',nexus_open_ensemble:'music rose wing',nexus_soloist:'chair gold music',nexus_first_notes:'music gold seed',
  nexus_legacy:'archiveflame coral book',nexus_reserve:'plug ice shield',nexus_home:'home mint heart',nexus_last_blueprint:'scroll gold gear',nexus_unspent_signal:'wave violet shield',nexus_archive_cart:'cart steel book',
  nexus_last_stand:'sword coral sun',nexus_rebirth:'seed gold flame',nexus_final_charge:'battery gold bolt',nexus_daybreak_guard:'shieldwall gold sun',nexus_ember_return:'flame rose loop',nexus_dawn_overclock:'clock coral bolt',
 }),
 talents:recipes({
  height_mastery:'mountain violet up',target_solution:'chip sky target',clear_line:'telescope sky arrow',mortar_math:'rocket coral target',
  unbroken_line:'shieldwall violet heart',counter_rhythm:'loop coral sword',hardened_footing:'base steel shield',field_patch:'bandage mint plus',
  linked_support:'network mint link',triage_logic:'toolkit sky eye',shield_memory:'shield sky book',distributed_clock:'clock mint plus',
  distance_doctrine:'ruler violet arrow',resistance_memory:'archive violet shield',early_warning:'bell gold eye',soft_impact:'cushion ice burst',
  crisis_accuracy:'target rose heart',calm_aftershock:'wave rose plus',risk_conversion:'coin coral heart',wakeful_rage:'gemheart rose bolt',
  expanded_bus:'plug gold plus',graceful_overload:'fusebox violet shield',priority_channel:'relay indigo star',relay_feedback:'loop gold bolt',
 }),
 items:recipes({clarity:'potion mint heart',repair_foam:'potion coral plus',focus_cell:'battery gold spark',stasis:'potion ice snow',overclock:'syringe coral bolt',barrier:'potion violet shield',insulator:'potion gold shield',pulse_bomb:'bomb rose burst',cleanser:'potion sky wave',fortify:'potion steel armor'}),
 messengers:recipes({far_watcher:'telescope sky star',oath_keeper:'shield steel flag',seed_healer:'seed mint plus',archive_child:'book violet star',crystal_cartographer:'compass ice mountain',chorus_weaver:'music rose link',winter_listener:'snow ice bell',pulse_diver:'lifebuoy indigo wave',star_judge:'scale gold star',foreign_voice:'speech coral music',gate_archivist:'archive steel key',scarred_dawn:'flame gold shield'}),
});

export const UI_STICKERS=recipes({
 heart:'heart rose',repair:'toolkit mint',snow:'snow ice',attack:'bolt coral',resistance:'shield violet',burst:'burst coral',armor:'armor steel',
 battle:'swordpair coral',elite:'crown gold',boss:'crownshield rose',camp:'tent gold',workshop:'wrench steel',shop:'shop gold',treasure:'chest gold',event:'diamond violet',unknown:'question violet',
 spirit:'gemheart rose',focus:'bolt gold',bandwidth:'plug sky',depth:'layers violet',map:'map ice',settings:'gear steel',book:'book sky',
 play:'play mint',pause:'pause gold',close:'close coral',check:'check mint',arrow:'arrow sky',lock:'lock steel',shield:'shield sky',ranged:'telescope sky',melee:'sword coral',support:'toolkit mint',
 undo:'undo violet',raise:'up sky',lower:'down rose',ramp:'ramp gold',flatten:'flatten ice',sound:'speaker violet',
 info:'info sky',range:'range ice',warning:'question coral',tutorial:'book violet star',gift:'chest rose',talent:'head violet',relic:'crystal gold',fragments:'shard rose',fragment:'shard rose',
 inventory:'basket steel',capacity:'basket sky',upgrade:'stairs violet up',move:'compass ice',speed:'arrows sky',time:'clock gold',xp:'star violet',fullscreen:'range steel',save:'archive sky',refresh:'loop mint',
});


export function iconAssetPath(group, id) {
  return `/assets/game/icons/${group}--${id}.webp`;
}

export function imageGlyph(group, id, cls, extraClass = '') {
  const safeClass = String(extraClass).replace(/[^A-Za-z0-9_\s-]/g, '').trim();
  return `<svg class="icon ${cls} ${safeClass}" viewBox="0 0 48 48" fill="none" stroke="none" data-sticker-key="${group}:${id}" aria-hidden="true" focusable="false"><image href="${iconAssetPath(group, id)}" width="48" height="48"/></svg>`;
}

export function stickerIcon(name, cls = '') {
  const key = Object.hasOwn(UI_STICKERS, name) ? name : 'unknown';
  return imageGlyph('ui', key, 'sticker-icon', cls);
}

const aliases = { relic: 'relics', talent: 'talents', item: 'items', messenger: 'messengers' };

export function contentIcon(kind, id, cls = '') {
  const group = Object.hasOwn(aliases, kind) ? aliases[kind] : kind;
  if (!Object.hasOwn(CONTENT_STICKERS, group) || !Object.hasOwn(CONTENT_STICKERS[group], id)) {
    return stickerIcon('unknown', cls);
  }
  return imageGlyph(group, id, 'sticker-icon', cls);
}
