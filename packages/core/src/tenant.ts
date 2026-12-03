import {isUuid} from "./validation";
export type TenantResolution={kind:"unbound"}|{kind:"bound";orgId:string}|{kind:"denied"};
/** An explicit hostname registry; never infer access from a slug or forwarded header. */
export function resolveTenant(host:string|null,registry:string|undefined):TenantResolution {
 if(registry===undefined||registry.trim()==="")return {kind:"unbound"};
 try {
  const entries:unknown=JSON.parse(registry);
  if(!entries||typeof entries!=="object"||Array.isArray(entries)||Object.keys(entries).length<1||Object.keys(entries).length>50)return {kind:"denied"};
  const map=entries as Record<string,unknown>;
  const hostname=/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
  for(const [name,id] of Object.entries(map))if(!hostname.test(name)||name.includes("..")||typeof id!=="string"||!isUuid(id))return {kind:"denied"};
  if(!host||!/^[a-z0-9.-]+(?::[0-9]{1,5})?$/i.test(host))return {kind:"denied"};
  const name=host.toLowerCase().replace(/:[0-9]+$/,"");
  if(!Object.hasOwn(map,name))return {kind:"denied"};
  return {kind:"bound",orgId:map[name] as string};
 }catch{return {kind:"denied"};}
}
