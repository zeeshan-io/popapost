'use client';
import {useEffect,useRef,useState} from 'react';
import {scheduleClashFingerprint,type ScheduleClash} from '@popapost/core';
import {checkScheduleClashesAction} from '@/app/dashboard/schedule/actions';
import type {ScheduleClashInput} from '@/lib/schedule/clashes';

/** Recheck on each submission, and require fresh acknowledgement after changes. */
export function useScheduleClashCheck(input:ScheduleClashInput){
  const key=JSON.stringify(input),latest=useRef(key);latest.current=key;
  const [clashes,setClashes]=useState<ScheduleClash[]>([]),[acknowledged,setAcknowledged]=useState(false);
  const [checking,setChecking]=useState(false),[error,setError]=useState('');
  const checkingRef=useRef(false);
  useEffect(()=>{setClashes([]);setAcknowledged(false);setError('');},[key]);
  async function check(){
    if(checkingRef.current)return false;
    checkingRef.current=true;setChecking(true);setError('');
    try{
      const result=await checkScheduleClashesAction(input);
      if(latest.current!==key)return false;
      if(!result.success){setError(result.error);return false;}
      if(result.clashes.length&&(!acknowledged||scheduleClashFingerprint(result.clashes)!==scheduleClashFingerprint(clashes))){
        setClashes(result.clashes);setAcknowledged(false);return false;
      }
      setClashes(result.clashes);return true;
    }catch{setError('Schedule clashes could not be checked. Try again before saving.');return false;}
    finally{checkingRef.current=false;setChecking(false);}
  }
  return {clashes,acknowledged,setAcknowledged,checking,error,check};
}
