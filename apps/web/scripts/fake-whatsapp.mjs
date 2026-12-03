// In-memory, loopback-only provider used exclusively by the browser test harness.
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";

export async function startFakeWhatsApp() {
  const apiKey=randomBytes(24).toString("hex"),controlKey=randomBytes(24).toString("hex");
  const sessions=new Map(); const attempts=[];
  const groupIds=["100000000001@g.us","100000000002@g.us"];
  const names=["Shared announcements","Youth events"];
  const server=createServer(async(request,response)=>{
    const send=(status,data)=>{response.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});response.end(data===undefined?undefined:JSON.stringify(data));};
    const url=new URL(request.url,"http://localhost");
    const chunks=[];for await(const chunk of request)chunks.push(chunk);
    let body={};try{body=JSON.parse(Buffer.concat(chunks).toString()||"{}");}catch{send(400,{});return;}
    if(url.pathname.startsWith("/_control")){
      if(request.headers["x-control-key"]!==controlKey){send(403,{});return;}
      if(url.pathname==="/_control/stats"){send(200,{attempts});return;}
      const session=sessions.get(body.session);
      if(!session){send(404,{});return;}
      if(body.state)session.state=body.state;
      if(body.denyGroup!==undefined)session.denyGroup=body.denyGroup;
      if(body.failSend!==undefined)session.failSend=body.failSend;
      send(200,{ok:true});return;
    }
    if(request.headers["x-api-key"]!==apiKey){send(401,{});return;}
    if(url.pathname==="/api/server/version"){send(200,{version:"2026.10.1",engine:"GOWS"});return;}
    const parts=url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    if(url.pathname==="/api/sessions"&&request.method==="POST"){
      if(sessions.has(body.name)){send(409,{});return;}
      sessions.set(body.name,{state:body.start?"SCAN_QR_CODE":"STOPPED",config:body.config});send(201,{});return;
    }
    if(parts[0]==="api"&&parts[1]==="sessions"){
      const session=sessions.get(parts[2]);if(!session){send(404,{});return;}
      if(request.method==="DELETE"){sessions.delete(parts[2]);send(204);return;}
      if(parts[3]==="start"||parts[3]==="restart"){session.state="SCAN_QR_CODE";send(204);return;}
      if(parts[3]==="me"){send(200,{id:"10001@c.us",lid:"20001@lid"});return;}
      send(200,{status:session.state,config:session.config});return;
    }
    if(url.pathname==="/api/sendImage"&&request.method==="POST"){
      const session=sessions.get(body.session);if(!session||session.state!=="WORKING"){send(409,{});return;}
      attempts.push({session:body.session,destination:body.chatId});
      if(session.failSend){send(503,{error:"simulated_uncertain_outcome"});return;}
      send(201,{id:`synthetic_${randomUUID()}`});return;
    }
    const session=sessions.get(parts[1]);if(!session){send(404,{});return;}
    if(parts[2]==="auth"&&parts[3]==="qr"){
      send(200,{mimetype:"image/png",data:"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+rB3sAAAAASUVORK5CYII="});return;
    }
    if(parts[2]==="auth"&&parts[3]==="request-code"){send(201,{code:"TEST-1234"});return;}
    if(session.state!=="WORKING"){send(409,{});return;}
    if(parts[2]==="groups"){
      if(parts.length===3){send(200,groupIds.map((JID,i)=>({JID,Name:names[i],ParticipantCount:2})));return;}
      if(session.denyGroup===parts[3]){send(403,{});return;}
      if(parts[4]==="settings"){send(200,{adminsOnly:false});return;}
      if(parts[4]==="participants"){send(200,[{id:"20001@lid",pn:"10001@c.us",role:"admin"}]);return;}
      send(200,{id:parts[3]});return;
    }
    send(404,{});
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const url=`http://127.0.0.1:${server.address().port}`;
  return {url,apiKey,controlKey,close:()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);})};
}
