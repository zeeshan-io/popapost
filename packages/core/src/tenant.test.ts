import {describe,it,expect} from "vitest";
import {resolveTenant} from "./tenant";
const one="13000000-0000-4000-8000-000000000001",two="13000000-0000-4000-8000-000000000002";
const registry=JSON.stringify({"masjidkhadijah.popapost.com":one,"rowdah.popapost.com":two});
describe("hostname-to-workspace binding",()=>{
 it("keeps generic local development when unset",()=>expect(resolveTenant("localhost:3040",undefined)).toEqual({kind:"unbound"}));
 it("selects the explicit organization for each hostname",()=>{expect(resolveTenant("MasjidKhadijah.popapost.com:443",registry)).toEqual({kind:"bound",orgId:one});expect(resolveTenant("rowdah.popapost.com",registry)).toEqual({kind:"bound",orgId:two});});
 it("denies unknown/missing/malformed hosts instead of falling back",()=>{for(const host of [null,"localhost:3040","unlisted.popapost.com","masjidkhadijah.popapost.com.evil.invalid","masjidkhadijah.popapost.com, rowdah.popapost.com","https://masjidkhadijah.popapost.com"])expect(resolveTenant(host,registry)).toEqual({kind:"denied"});});
 it("fails closed for invalid or empty registries",()=>{for(const value of ["oops","{}","[]",JSON.stringify({"masjidkhadijah.popapost.com":"bad-id"}),JSON.stringify({"../bad":one})])expect(resolveTenant("masjidkhadijah.popapost.com",value)).toEqual({kind:"denied"});});
});
