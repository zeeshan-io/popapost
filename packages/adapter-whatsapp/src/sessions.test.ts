import { describe, expect, it, vi } from "vitest";
import { WahaClient, WahaHttpError } from "./client";
import { getSessionState, startSession, enableGroupMetadata, deleteSession, getPairingQr } from "./sessions";
import { checkGroupAccess } from "./groups";

const version={version:"2026.10.1",engine:"GOWS"};
const privacy={config:{debug:false,webhooks:[],ignore:{status:true,groups:true,channels:true,broadcast:true},gows:{storage:{messages:false,groups:false,chats:false,labels:false,contacts:false,messageSecrets:false}}}};
const metadataPrivacy={config:{...privacy.config,gows:{storage:{...privacy.config.gows.storage,groups:true}}}};
function client(responses: Array<unknown|number>) {
  const fetchImplementation=vi.fn<typeof fetch>().mockImplementation(async()=>{
    const response=responses.shift();
    return typeof response === "number" ? new Response(response===204?null:"private provider payload",{status:response})
      :new Response(JSON.stringify(response),{status:200,headers:{"content-type":"application/json"}});
  });
  return {client:new WahaClient({baseUrl:"http://provider.test",apiKey:"fake-test-key",session:"pp_test_sender",fetchImplementation}),fetchImplementation};
}
describe("private WhatsApp sessions",()=>{
  it("starts only after the provider confirms all incoming storage is disabled",async()=>{
    const fixture=client([404,version,{},privacy,204]);
    await startSession(fixture.client);
    expect(fixture.fetchImplementation.mock.calls.map(call=>call[1]?.method)).toEqual(["GET","GET","POST","GET","POST"]);
    expect(JSON.parse(String(fixture.fetchImplementation.mock.calls[2][1]?.body))).toMatchObject({start:false,config:privacy.config});
  });
  it("rejects unsupported privacy settings before starting a session",async()=>{
    const fixture=client([404,version,{}, {config:{}},204]);
    await expect(startSession(fixture.client)).rejects.toThrow("private_storage_unavailable");
    expect(fixture.fetchImplementation.mock.calls.some(call=>String(call[0]).endsWith("/start"))).toBe(false);
    expect(fixture.fetchImplementation.mock.calls.at(-1)?.[1]?.method).toBe("DELETE");
  });
  it("does not accept WORKING alone as a safe session",async()=>{
    await expect(getSessionState(client([{status:"WORKING"}]).client)).resolves.toBe("failed");
    await expect(getSessionState(client([{status:"WORKING",...privacy},version]).client)).resolves.toBe("working");
    await expect(getSessionState(client([404]).client)).resolves.toBe("new");
  });
  it("enables only group metadata while retaining session and message privacy",async()=>{
    const fixture=client([privacy,version,{},metadataPrivacy]);
    await enableGroupMetadata(fixture.client);
    expect(fixture.fetchImplementation.mock.calls.map(call=>call[1]?.method)).toEqual(["GET","GET","PUT","GET"]);
    expect(JSON.parse(String(fixture.fetchImplementation.mock.calls[2][1]?.body))).toEqual(metadataPrivacy);
    await expect(getSessionState(client([{status:"WORKING",...metadataPrivacy},version]).client)).resolves.toBe("working");
    const unsafe={config:{...metadataPrivacy.config,gows:{storage:{...metadataPrivacy.config.gows.storage,messages:true}}}};
    await expect(getSessionState(client([{status:"WORKING",...unsafe}]).client)).resolves.toBe("failed");
    await expect(enableGroupMetadata(client([unsafe]).client)).rejects.toThrow("private_storage_unavailable");
  });
  it("refuses older providers before linking or dispatching",async()=>{
    await expect(startSession(client([404,{version:"2026.7.2",engine:"GOWS"}]).client)).rejects.toThrow("unsupported_private_session_provider");
    await expect(getSessionState(client([{status:"WORKING",...privacy},{version:"2026.10.1",engine:"WEBJS"}]).client)).rejects.toThrow("unsupported_private_session_provider");
  });
  it("treats already-deleted sessions as cleaned up and accepts empty 204 responses",async()=>{
    await expect(deleteSession(client([404]).client)).resolves.toBeUndefined();
    await expect(deleteSession(client([204]).client)).resolves.toBeUndefined();
  });
  it("never includes provider response bodies, identifiers or credentials in HTTP errors",async()=>{
    const fixture=client([500]);
    await expect(fixture.client.request("GET","/private/account-id")).rejects.toEqual(expect.objectContaining({message:"whatsapp_request_failed",status:500}));
    expect(new WahaHttpError(500).message).not.toMatch(/provider payload|account-id|fake-test-key/);
  });
  it("accepts only a bounded PNG pairing payload",async()=>{
    await expect(getPairingQr(client([{mimetype:"image/png",data:"YQ=="}]).client)).resolves.toEqual({data:"YQ==",expiresInSeconds:20});
    await expect(getPairingQr(client([{mimetype:"text/html",data:"private"}]).client)).rejects.toThrow("invalid_pairing_response");
  });
});
describe("group posting authority",()=>{
  it("recognizes the linked account through its LID and enforces admin-only groups",async()=>{
    const groupId="100000000001@g.us";
    for(const [role,expected] of [["participant","denied"],["admin","allowed"],["left","denied"]] as const){
      const fixture=client([{}, {adminsOnly:true}, {id:"10001@c.us",lid:"20001@lid"}, [{id:"20001@lid",role}]]);
      await expect(checkGroupAccess(fixture.client,groupId)).resolves.toBe(expected);
    }
  });
  it("fails closed on unknown membership, malformed settings and transport errors",async()=>{
    await expect(checkGroupAccess(client([{}, {adminsOnly:false}, {id:"10001@c.us"}, []]).client,"100000000001@g.us")).resolves.toBe("denied");
    await expect(checkGroupAccess(client([500]).client,"100000000001@g.us")).resolves.toBe("unknown");
    await expect(checkGroupAccess(client([403]).client,"100000000001@g.us")).resolves.toBe("denied");
  });
});
