// Read-only release check. No sign-in, invitation or WhatsApp requests.
import assert from "node:assert/strict";
const origin="https://masjidkhadijah.popapost.com";
for(const [path,status,redirect] of [
 ["/login",200,null],
 ["/api/health",200,null],
 ["/dashboard",307,`${origin}/login`],
 ["/auth/callback?next=/reset-password",307,`${origin}/auth/complete?next=%2Freset-password`],
 ["/auth/callback?next=https://example.com",307,`${origin}/auth/complete?next=%2Fdashboard`],
]){
 const response=await fetch(origin+path,{redirect:"manual",signal:AbortSignal.timeout(20000)});
 assert.equal(response.status,status,`Status for ${path}`);
 if(redirect)assert.equal(response.headers.get("location"),redirect,`Redirect for ${path}`);
 console.log(JSON.stringify({path,status:response.status,redirectChecked:!!redirect}));
}
