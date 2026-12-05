import {describe,it,expect} from 'vitest';
import {findScheduleClashes,scheduleClashFingerprint,type ClashCandidate} from './schedule-clashes';
import {toScheduledInstant} from './validation';

const moment='2026-12-11T20:00';
const instant=toScheduledInstant(moment,'America/Toronto')!;
const groups=[{id:'selected-sender-channel',orgId:'org',groupKey:'same-private-group',name:'Community announcements'}];
const candidate:ClashCandidate={postId:'other-post',orgId:'org',groupKey:'same-private-group',scheduledAt:instant,
  title:'Basketball',senderLabel:'Second WhatsApp number',status:'scheduled'};
const find=(candidates:ClashCandidate[],extra={})=>findScheduleClashes({orgId:'org',groups,instants:[instant],candidates,...extra});

describe('schedule clash warnings',()=>{
  it('matches the same provider group across sender-specific channel records',()=>{
    expect(find([candidate])).toEqual([{postId:'other-post',title:'Basketball',groupName:'Community announcements',senderLabel:'Second WhatsApp number',scheduledAt:'2026-12-12T01:00:00.000Z'}]);
  });
  it('does not match another group with the same display name',()=>{
    expect(find([{...candidate,groupKey:'different-private-group'}])).toEqual([]);
  });
  it('requires the same instant, rather than just the same day or time',()=>{
    expect(find([{...candidate,scheduledAt:'2026-12-12T01:01:00Z'},{...candidate,scheduledAt:'2026-12-13T01:00:00Z'}])).toEqual([]);
    expect(find([{...candidate,scheduledAt:'2026-12-11T20:00:00-05:00'}])).toHaveLength(1);
  });
  it('handles timezone conversion and custom times for multiple dates',()=>{
    const summer=toScheduledInstant('2027-04-03T18:00','America/Toronto')!;
    expect(summer).toBe('2027-04-03T22:00:00Z');
    expect(findScheduleClashes({orgId:'org',groups,instants:[instant,summer],candidates:[candidate,{...candidate,postId:'summer',scheduledAt:summer}]})).toHaveLength(2);
  });
  it('excludes canceled posts, drafts, the edited post and this batch on retry',()=>{
    expect(find([{...candidate,status:'canceled'},{...candidate,status:'draft'}])).toEqual([]);
    expect(find([candidate],{excludePostId:'other-post'})).toEqual([]);
    expect(find([{...candidate,batchId:'same-request'}],{excludeBatchId:'same-request'})).toEqual([]);
  });
  it('never compares or discloses another organization’s posts',()=>{
    expect(find([{...candidate,orgId:'other-org'}])).toEqual([]);
    expect(find([candidate],{groups:[{...groups[0]!,orgId:'other-org'}]})).toEqual([]);
  });
  it('deduplicates repeated aliases but retains separate posts and groups',()=>{
    expect(find([candidate,{...candidate}, {...candidate,postId:'different-post'}])).toHaveLength(2);
    expect(findScheduleClashes({orgId:'org',groups:[...groups,{...groups[0]!,id:'g2',groupKey:'second-group',name:'Second group'}],instants:[instant],candidates:[candidate,{...candidate,groupKey:'second-group'}]})).toHaveLength(2);
  });
  it('returns safe presentation fields without provider identifiers',()=>{
    const warning=find([{...candidate,title:' ',senderLabel:null}])[0]!;
    expect(warning.title).toBe('Untitled post');expect(warning.senderLabel).toBe('Unavailable WhatsApp number');
    expect(JSON.stringify(warning)).not.toContain('same-private-group');
    expect(Object.keys(warning).sort()).toEqual(['groupName','postId','scheduledAt','senderLabel','title']);
  });
  it('requires a new acknowledgement when the conflict set or details change',()=>{
    const a=find([candidate,{...candidate,postId:'second'}]);
    expect(scheduleClashFingerprint(a)).toBe(scheduleClashFingerprint([...a].reverse()));
    expect(scheduleClashFingerprint(a)).not.toBe(scheduleClashFingerprint(find([candidate])));
    expect(scheduleClashFingerprint(a)).not.toBe(scheduleClashFingerprint(a.map(c=>({...c,senderLabel:'Renamed sender'}))));
  });
});
