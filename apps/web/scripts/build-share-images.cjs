// Public branding only. Never render private content or invitation credentials.
const fs=require('node:fs/promises');
const path=require('node:path');
const {createRequire}=require('node:module');
const sharp=createRequire(require.resolve('next/package.json'))('sharp');
async function main(){
 const branding=path.resolve(__dirname,'../public/branding');
 const directory=path.join(branding,'share');
 await fs.mkdir(directory,{recursive:true});
 const lockup=await fs.readFile(path.join(branding,'popapost/popapost-lockup.svg'));
 const mark=await fs.readFile(path.join(branding,'popapost/popapost-mark.svg'));
 const tenant=await sharp(await fs.readFile(path.join(branding,'masjid-khadijah.png'))).png().toBuffer();
 const data=(buffer,type)=>`data:${type};base64,${buffer.toString('base64')}`;
 for(const masjid of [false,true]){
  const badge=masjid?`<image href="${data(tenant,'image/png')}" x="88" y="472" width="56" height="56"/><text x="164" y="497" font-size="27" font-weight="700">Masjid Khadijah</text><text x="164" y="524" font-size="19" fill="#66716a">Publishing workspace</text>`:`<text x="92" y="509" font-size="27" font-weight="700">Made for your community</text>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
   <rect width="1200" height="630" fill="#f7faf7"/><rect x="0" y="0" width="1200" height="10" fill="#15803d"/>
   <image href="${data(lockup,'image/svg+xml')}" x="64" y="50" width="356.25" height="80"/>
   <g font-family="Arial, sans-serif" fill="#111311">
    <text x="64" y="241" font-size="67" font-weight="700">WhatsApp updates,</text><text x="64" y="319" font-size="67" font-weight="700">planned ahead.</text>
    <text x="66" y="377" font-size="27" fill="#57635b">Create content once. Plan your week or month.</text>
    <rect x="64" y="452" width="625" height="96" rx="16" fill="white" stroke="#dfe6df"/>${badge}
    <text x="66" y="590" font-size="22" fill="#57635b">${masjid?'masjidkhadijah.popapost.com':'popapost.com'}</text>
   </g>
   <g transform="translate(856 192)">
    <rect x="-18" y="-18" width="280" height="260" rx="32" fill="#e6f5e9"/>
    <rect x="0" y="0" width="244" height="198" rx="20" fill="white" stroke="#cbdccf" stroke-width="2"/>
    <path d="M0 54h244" stroke="#dfe8e1" stroke-width="2"/><rect x="22" y="22" width="93" height="10" rx="5" fill="#15803d"/>
    <g fill="#dfe8e1"><rect x="22" y="79" width="31" height="26" rx="5"/><rect x="77" y="79" width="31" height="26" rx="5"/><rect x="132" y="79" width="31" height="26" rx="5"/><rect x="187" y="79" width="31" height="26" rx="5"/><rect x="22" y="128" width="31" height="26" rx="5"/><rect x="132" y="128" width="31" height="26" rx="5"/></g>
    <rect x="77" y="128" width="31" height="26" rx="5" fill="#15803d"/><rect x="187" y="128" width="31" height="26" rx="5" fill="#15803d"/>
    <rect x="68" y="169" width="192" height="81" rx="18" fill="#15803d"/><path d="M215 240l23 25v-35" fill="#15803d"/>
    <path d="M93 195h135M93 218h94" stroke="white" stroke-width="7" stroke-linecap="round"/>
   </g>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(directory,masjid?'masjid-khadijah-v1.png':'popapost-v1.png'));
 }
 await sharp(mark).resize(32,32).png().toFile(path.join(directory,'icon-32.png'));
 const appleMark=await sharp(mark).resize(128,128).png().toBuffer();
 await sharp({create:{width:180,height:180,channels:4,background:'#ffffff'}}).composite([{input:appleMark,left:26,top:26}]).png().toFile(path.join(directory,'apple-icon-180.png'));
 console.log('Created public 1200x630 share cards, PNG favicon and Apple icon from approved brand assets.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
