import {required,sonosConfigError,checkOrigin,readJson,error,sonosRequest,groupsArray,json,apiError,encodePath} from '../_lib/core.js';

// Volume van de geselecteerde Sonos-groep. Alleen op pagina-init, kamerwissel
// en bewuste schuifbediening aangeroepen. Geen nieuwe polling of opslag.
function identifiers(householdId,groupId){
  return [householdId,groupId].every(v=>typeof v==='string'&&v.length>0&&v.length<=160);
}
async function groupAvailable(env,householdId,groupId){
  const groups=await sonosRequest(env,'GET','/households/'+encodePath(householdId)+'/groups');
  return groupsArray(groups).some(group=>group.id===groupId);
}
function details(raw){
  const result=raw?.groupVolume||raw?.groupVolumeStatus||raw;
  const volume=Number(result?.volume);
  return {
    volume:Number.isInteger(volume)&&volume>=0&&volume<=100?volume:null,
    muted:result?.muted===true,
    fixed:result?.fixed===true
  };
}
export async function onRequestGet(context){
  const auth=await required(context);if(auth)return auth;
  const cfg=sonosConfigError(context.env);if(cfg)return cfg;
  const params=new URL(context.request.url).searchParams;
  const householdId=params.get('householdId')||'',groupId=params.get('groupId')||'';
  if(!identifiers(householdId,groupId))return error('Ongeldige Sonos-kamer.',400);
  try{
    if(!await groupAvailable(context.env,householdId,groupId))return error('Sonos-groep niet beschikbaar. Vernieuw de kamers.',404);
    const raw=await sonosRequest(context.env,'GET','/groups/'+encodePath(groupId)+'/groupVolume');
    const info=details(raw);
    if(info.volume===null)return error('Sonos heeft geen geldig volumeniveau doorgegeven.',502);
    return json(info);
  }catch(e){return apiError(e)}
}
export async function onRequestPost(context){
  const origin=checkOrigin(context.request);if(origin)return origin;
  const auth=await required(context);if(auth)return auth;
  const cfg=sonosConfigError(context.env);if(cfg)return cfg;
  const data=await readJson(context.request);
  const {householdId,groupId,volume}=data||{};
  if(!identifiers(householdId,groupId)||!Number.isInteger(volume)||volume<0||volume>100){
    return error('Ongeldige Sonos-groep of volume (0 tot 100).',400);
  }
  try{
    if(!await groupAvailable(context.env,householdId,groupId))return error('Sonos-groep niet beschikbaar. Vernieuw de kamers.',404);
    await sonosRequest(context.env,'POST','/groups/'+encodePath(groupId)+'/groupVolume',{volume});
    return json({ok:true,volume});
  }catch(e){return apiError(e)}
}
