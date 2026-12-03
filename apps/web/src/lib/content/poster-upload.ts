import {POST_IMAGE_MAX_BYTES} from '@popapost/core';

type PosterFile=Pick<File,'size'|'type'>;
const maximumMb=POST_IMAGE_MAX_BYTES/(1024*1024);
function selectedSize(bytes:number){
  const mb=bytes/(1024*1024);
  return bytes>POST_IMAGE_MAX_BYTES&&mb<maximumMb+0.05?`just over ${maximumMb} MB`:`${mb.toFixed(1)} MB`;
}
export function posterSizeError(bytes:number){
  return `This image is ${selectedSize(bytes)}. The maximum is ${maximumMb} MB. Choose a smaller JPEG or PNG.`;
}
export function validatePoster(file:PosterFile):string|null{
  if(file.size>POST_IMAGE_MAX_BYTES)return posterSizeError(file.size);
  if(!['image/jpeg','image/png'].includes(file.type))return 'Choose a JPEG or PNG image, no larger than 6 MB.';
  return null;
}
/** Classify errors without exposing provider URLs, tokens or response text. */
export function posterUploadFailure(error:unknown,file:PosterFile){
  const details=error&&typeof error==='object'?error as Record<string,unknown>:{};
  const status=Number(details.statusCode??details.status);
  const reason=[details.code,details.error,details.message].filter(value=>typeof value==='string').join(' ');
  if(file.size>POST_IMAGE_MAX_BYTES)return {message:posterSizeError(file.size),needsNewFile:true};
  if(status===413||/entity.?too.?large|payload.?too.?large|maximum allowed size|size limit|exceed(?:s|ed)?[\s\S]{0,60}(?:size|limit)/i.test(reason)){
    return {message:`The upload was rejected for size. Your image is ${selectedSize(file.size)}; the maximum is ${maximumMb} MB. Choose a smaller JPEG or PNG.`,needsNewFile:true};
  }
  if(/mime|content.?type/i.test(reason))return {message:'This image format was not accepted. Choose a JPEG or PNG, no larger than 6 MB.',needsNewFile:true};
  return {message:'The poster could not be uploaded. Check your connection and try again.',needsNewFile:false};
}
