import {redirect} from "next/navigation";
export default async function DashboardPage({searchParams}:{searchParams:Promise<{created?:string;updated?:string}>}){const params=await searchParams;if(params.created==="1"||params.updated==="1")redirect(`/dashboard/history?${new URLSearchParams(params as Record<string,string>)}`);redirect("/dashboard/content");}
