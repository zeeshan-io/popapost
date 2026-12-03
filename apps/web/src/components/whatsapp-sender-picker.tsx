import type { WhatsAppSenderOption } from "@popapost/core";
import { Label } from "@popapost/ui";

export function WhatsAppSenderPicker({ value, options, disabled, error, onChange }: {
  value:string;options:WhatsAppSenderOption[];disabled:boolean;error?:string;onChange:(value:string)=>void;
}) {
  return <section className="space-y-2 rounded-md border bg-card p-4">
    <Label htmlFor="post-sender">Send from</Label>
    <select id="post-sender" value={value} disabled={disabled} required aria-invalid={!!error} aria-describedby="sender-help"
      className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onChange={event=>onChange(event.target.value)}>
      <option value="" disabled>Choose a WhatsApp number</option>
      {value&&!options.some(option=>option.id===value)&&<option value={value} disabled>Original sender unavailable — choose another</option>}
      {options.map(option=><option key={option.id} value={option.id}>{option.label}{option.state!=="working"?" · Currently disconnected":""}</option>)}
    </select>
    <p id="sender-help" className="text-xs text-muted-foreground">This post keeps the sender you choose. Only that number’s approved groups appear below.</p>
    {error&&<p role="alert" className="text-xs text-destructive">{error}</p>}
  </section>;
}
