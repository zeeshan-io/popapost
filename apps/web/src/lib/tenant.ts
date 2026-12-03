import "server-only";
import {headers} from "next/headers";
import {resolveTenant} from "@popapost/core";
export async function currentTenant(){return resolveTenant((await headers()).get("host"),process.env.POPAPOST_TENANT_DOMAINS);}
