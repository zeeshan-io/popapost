'use server';
import {checkScheduleClashes,type ScheduleClashInput} from '@/lib/schedule/clashes';
export async function checkScheduleClashesAction(input:ScheduleClashInput){return checkScheduleClashes(input);}
