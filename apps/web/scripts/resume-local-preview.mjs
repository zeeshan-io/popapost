// Resume only the local web preview against the already-running paired provider.
// No container recreation, database reset, hosted credentials or delivery worker.
import {spawn,spawnSync} from "node:child_process";
import {createServer} from "node:net";
import {once} from "node:events";
import {mkdirSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
const app=fileURLToPath(new URL("..",import.meta.url)),root=resolve(app,"../.."),windows=process.platform==="win32";
const status=windows?spawnSync("cmd.exe",["/d","/s","/c","npx --yes supabase@2.122.1 status -o json"],{cwd:root,encoding:"utf8",windowsHide:true}):spawnSync("npx",["--yes","supabase@2.122.1","status","-o","json"],{cwd:root,encoding:"utf8"});
if(status.status!==0)throw new Error("Local Supabase is not running.");
const local=JSON.parse(status.stdout),url=new URL(local.API_URL);
if(!["127.0.0.1","localhost"].includes(url.hostname)||url.port!=="55631")throw new Error("Refusing non-local database.");
const provider=spawnSync("docker",["inspect","popapost-whatsapp-test-waha-1","--format","{{json .Config.Env}}"],{encoding:"utf8",windowsHide:true});
if(provider.status!==0)throw new Error("The existing dedicated test provider is unavailable.");
const apiKey=JSON.parse(provider.stdout).find(value=>value.startsWith("WAHA_API_KEY="))?.slice("WAHA_API_KEY=".length);
if(!apiKey)throw new Error("Existing provider configuration unavailable.");
const probe=createServer();await new Promise((ready,reject)=>{probe.once("error",reject);probe.listen(3040,"127.0.0.1",ready);});await new Promise(done=>probe.close(done));
const environment={...process.env,NEXT_PUBLIC_SUPABASE_URL:local.API_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY:local.ANON_KEY,WAHA_BASE_URL:"http://127.0.0.1:55888",WAHA_API_KEY:apiKey,NEXT_TELEMETRY_DISABLED:"1"};
for(const name of ["SUPABASE_SERVICE_ROLE_KEY","SUPABASE_SECRET_KEY","POPAPOST_TEST_SERVICE_KEY","POPAPOST_TEST_WAHA_CONTROL","POPAPOST_TENANT_DOMAINS"])delete environment[name];
const web=spawn(process.execPath,[resolve(app,"node_modules/next/dist/bin/next"),"dev","--hostname","127.0.0.1","--port","3040"],{cwd:app,env:environment,stdio:"ignore",windowsHide:true});
const state=resolve(root,"deploy/run");mkdirSync(state,{recursive:true});writeFileSync(resolve(state,"local-preview.json"),JSON.stringify({launcherPid:process.pid,webPid:web.pid,port:3040,dispatch:"off"}),{mode:0o600});
let stopping=false;function stop(){if(stopping)return;stopping=true;web.kill("SIGTERM");}
process.once("SIGINT",stop);process.once("SIGTERM",stop);
console.log("Local preview resumed on 127.0.0.1:3040. Existing provider unchanged. Delivery worker OFF.");
const [code]=await once(web,"exit");process.exitCode=typeof code==="number"?code:0;
