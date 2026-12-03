// Real pairing preview, isolated from hosted databases and production credentials.
// This launcher never starts a delivery worker or sends a message.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const app=fileURLToPath(new URL("..",import.meta.url)),root=resolve(app,"../..");
const windows=process.platform==="win32";
const status=windows
  ?spawnSync("cmd.exe",["/d","/s","/c","npx --yes supabase@2.122.1 status -o json"],{cwd:root,encoding:"utf8",windowsHide:true})
  :spawnSync("npx",["--yes","supabase@2.122.1","status","-o","json"],{cwd:root,encoding:"utf8"});
if(status.status!==0)throw new Error("Start popapost-local using docs/LOCAL_DEVELOPMENT.md first.");
const local=JSON.parse(status.stdout),url=new URL(local.API_URL);
if(!["127.0.0.1","localhost"].includes(url.hostname)||url.port!=="55631"||!local.ANON_KEY)throw new Error("Refusing a non-local test database.");
// Fail before starting Docker if the preview port is already occupied.
const probe=createServer();
await new Promise((ready,reject)=>{probe.once("error",reject);probe.listen(3040,"127.0.0.1",ready);});
await new Promise(done=>probe.close(done));
const apiKey=randomBytes(32).toString("hex");
const dockerEnv={...process.env,POPAPOST_TEST_WAHA_API_KEY:apiKey};
const compose=["compose","--project-name","popapost-whatsapp-test","-f",resolve(root,"deploy/compose.whatsapp-test.yaml")];
let web,stopping=false,started=false;
function stop(){
  if(stopping)return;stopping=true;
  if(web?.pid){
    if(windows)spawnSync("taskkill.exe",["/PID",String(web.pid),"/T","/F"],{stdio:"ignore",windowsHide:true});
    else web.kill("SIGTERM");
  }
  if(started)spawnSync("docker",[...compose,"stop"],{cwd:root,env:dockerEnv,stdio:"ignore",windowsHide:true,timeout:30_000});
}
process.once("SIGINT",()=>{stop();process.exit(0);});
process.once("SIGTERM",()=>{stop();process.exit(0);});
try{
  console.log("Starting the dedicated WhatsApp test service. The first run downloads its image.");
  started=true;
  const docker=spawn("docker",[...compose,"up","-d"],{cwd:root,env:dockerEnv,stdio:["ignore","pipe","pipe"],windowsHide:true});
  // Pull/start output is intentionally not echoed: credentials and device data stay private.
  docker.stdout.resume();docker.stderr.resume();
  const [code]=await once(docker,"exit");if(code!==0)throw new Error("The dedicated test service could not start. Check Docker Desktop and port 55888.");
  const deadline=Date.now()+60_000;let ready=false;
  while(Date.now()<deadline){
    try{
      const result=await fetch("http://127.0.0.1:55888/api/server/version",{headers:{"X-Api-Key":apiKey},signal:AbortSignal.timeout(3000)});
      if(result.ok){const info=await result.json();ready=info.engine==="GOWS"&&info.version==="2026.10.1";}
    }catch{/* Startup only. */}
    if(ready)break;await new Promise(done=>setTimeout(done,500));
  }
  if(!ready)throw new Error("The pinned private-session provider did not become ready.");
  const environment={...process.env,NEXT_PUBLIC_SUPABASE_URL:local.API_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY:local.ANON_KEY,
    WAHA_BASE_URL:"http://127.0.0.1:55888",WAHA_API_KEY:apiKey,NEXT_TELEMETRY_DISABLED:"1"};
  for(const name of ["SUPABASE_SERVICE_ROLE_KEY","SUPABASE_SECRET_KEY","POPAPOST_TEST_SERVICE_KEY","POPAPOST_TEST_WAHA_CONTROL"])delete environment[name];
  web=spawn(process.execPath,[resolve(app,"node_modules/next/dist/bin/next"),"dev","--hostname","127.0.0.1","--port","3040"],{
    cwd:app,env:environment,stdio:["ignore","pipe","pipe"],windowsHide:true,
  });
  web.stdout.resume();web.stderr.resume();
  console.log("Preview: http://127.0.0.1:3040 — use a local test account and your dedicated test number/group.");
  console.log("Delivery worker OFF. No messages will send. Ctrl+C stops this preview and its WhatsApp test container.");
  const [webCode]=await once(web,"exit");process.exitCode=typeof webCode==="number"?webCode:1;
}finally{stop();}
