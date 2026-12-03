import Image from "next/image";
import {cn} from "@popapost/ui";
/** Approved Spark-with-line artwork, preserved without redrawing or recoloring. */
export function ProductBrand({emerald=false,className}:{emerald?:boolean;className?:string}){
 return <Image src={`/branding/popapost/popapost-lockup-${emerald?"emerald":"verdant"}.svg`} alt="Popapost" width={285} height={64} unoptimized priority className={cn("h-10 w-auto",className)}/>;
}
