"use client";

import {
  POST_CAPTION_MAX_LENGTH,
  POST_IMAGE_MAX_BYTES,
  POST_TITLE_MAX_LENGTH,
  type PublicationErrors,
  type WhatsAppSenderOption,
  validatePublication,
} from "@popapost/core";
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Label,
  Textarea,
  buttonVariants,
} from "@popapost/ui";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PostFormInput, PublishingChannelOption } from "@/lib/posts/types";
import { WhatsAppSenderPicker } from "@/components/whatsapp-sender-picker";
import { finalizePostAction, preparePostUploadAction } from "./actions";

export type { PublishingChannelOption } from "@/lib/posts/types";

import {ScheduleClashWarning} from "@/components/schedule-clash-warning";
import {useScheduleClashCheck} from "@/components/use-schedule-clash-check";

type SubmissionStage = "idle" | "preparing" | "uploading" | "finalizing" | "success";

export function CreatePostForm({
  submissionKey: initialSubmissionKey,
  timezone,
  channels,
  senders,
}: {
  submissionKey: string;
  timezone: string;
  channels: PublishingChannelOption[];
  senders: WhatsAppSenderOption[];
}) {
  const router = useRouter();
  // Action revalidation can rerender the server page. Keep this draft's identity
  // stable until the operator explicitly starts another post.
  const [submissionKey, setSubmissionKey] = useState(initialSubmissionKey);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState("");
  const [senderId, setSenderId] = useState("");
  const [caption, setCaption] = useState("");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [file, setFile] = useState<File>();
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<PublicationErrors>({});
  const [formError, setFormError] = useState<string>();
  const [stage, setStage] = useState<SubmissionStage>("idle");
  const clashCheck=useScheduleClashCheck({senderId,channelIds:selectedIds,
    slots:scheduledLocal?[{date:scheduledLocal.split('T')[0]??'',time:scheduledLocal.split('T')[1]??''}]:[],});
  const pending = clashCheck.checking || (stage !== "idle" && stage !== "success");

  useEffect(() => {
    if (!file) {
      setPreviewUrl(undefined);
      return;
    }

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const selectedChannels = useMemo(
    () => channels.filter((channel) => selectedIds.includes(channel.id)),
    [channels, selectedIds]
  );

  function clearFieldError(field: keyof PublicationErrors) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(undefined);
  }

  function toggleChannel(channelId: string, checked: boolean) {
    clearFieldError("channels");
    setSelectedIds((current) =>
      checked
        ? current.includes(channelId)
          ? current
          : [...current, channelId]
        : current.filter((id) => id !== channelId)
    );
  }

  function chooseFile(nextFile?: File) {
    if (nextFile && nextFile.type !== "image/jpeg") {
      setFile(undefined);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFieldErrors((current) => ({ ...current, image: "Choose a JPEG image." }));
      setFormError(undefined);
      return;
    }

    if (nextFile && nextFile.size > POST_IMAGE_MAX_BYTES) {
      setFile(undefined);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFieldErrors((current) => ({ ...current, image: "Image must be 6 MB or smaller." }));
      setFormError(undefined);
      return;
    }

    setFile(nextFile);
    if (!nextFile && fileInputRef.current) fileInputRef.current.value = "";
    clearFieldError("image");
  }

  function buildInput(): PostFormInput {
    return {
      submissionKey,
      senderId,
      title,
      caption,
      channelIds: selectedIds,
      scheduledLocal,
      media: { mimeType: file?.type ?? "", size: file?.size ?? 0 },
    };
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setFormError(undefined);
    const input = buildInput();
    const selectedFile = file;
    if (!senderId) { setFieldErrors({ sender: "Choose the WhatsApp number for this post." }); setFormError("Choose a sender before scheduling."); return; }

    const clientValidation = validatePublication({ ...input, timezone });
    if (!clientValidation.success) {
      setFieldErrors(clientValidation.errors);
      setFormError("Review the highlighted fields and try again.");
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }

    if (!selectedFile) {
      setFieldErrors({ image: "Choose a JPEG image." });
      setFormError("Review the highlighted fields and try again.");
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }

    if(!await clashCheck.check())return;
    setFieldErrors({});
    setStage("preparing");
    const prepared = await preparePostUploadAction(input);
    if (!prepared.success) {
      setStage("idle");
      setFieldErrors(prepared.fieldErrors ?? {});
      setFormError(prepared.error);
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }

    if (prepared.uploadRequired) {
      setStage("uploading");
      const { error: uploadError } = await createClient().storage
        .from("post-media")
        .uploadToSignedUrl(prepared.imagePath, prepared.uploadToken, selectedFile, {
          cacheControl: "3600",
          contentType: "image/jpeg",
        });

      if (uploadError) {
        setStage("idle");
        setFormError("The JPEG could not be uploaded. Try again.");
        setFieldErrors({ image: "The private upload did not complete." });
        requestAnimationFrame(() => errorSummaryRef.current?.focus());
        return;
      }
    }

    setStage("finalizing");
    const finalized = await finalizePostAction(prepared.postId, input);
    if (!finalized.success) {
      setStage("idle");
      setFieldErrors(finalized.fieldErrors ?? {});
      setFormError(finalized.error);
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }

    setStage("success");
  }

  if (stage === "success") {
    return (
      <section className="rounded-md border bg-card p-6" aria-labelledby="post-success-title">
        <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary-soft text-xl text-primary">
          ✓
        </div>
        <h2 id="post-success-title" className="mt-4 text-lg font-semibold">
          Post scheduled
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The private JPEG and caption are scheduled for {selectedChannels.length}{" "}
          {selectedChannels.length === 1 ? "group" : "groups"} in {timezone}.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Link href="/dashboard?created=1" className={buttonVariants({ className: "min-h-11 sm:min-h-9" })}>
            Back to posts
          </Link>
          <Button type="button" variant="secondary" size="mobile" onClick={() => {
            setSubmissionKey(crypto.randomUUID());
            setTitle(""); setCaption(""); setScheduledLocal(""); setSelectedIds([]); setSenderId("");
            setFile(undefined); setPreviewUrl(undefined); setFieldErrors({}); setFormError(undefined);
            setStage("idle"); router.refresh();
          }}>
            Create another
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form className="space-y-6" onSubmit={submit} noValidate>
      {formError ? (
        <Alert ref={errorSummaryRef} tone="error" className="outline-none" tabIndex={-1}>
          {formError}
        </Alert>
      ) : null}

      <section className="rounded-md border bg-card p-4" aria-labelledby="content-heading">
        <h2 id="content-heading" className="text-base font-semibold">Content</h2>
        <p className="mt-1 text-sm text-muted-foreground">Write the caption people will see in WhatsApp.</p>
        <div className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="post-title">Internal title <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <span className="text-xs text-muted-foreground">{title.length}/{POST_TITLE_MAX_LENGTH}</span>
            </div>
            <Input
              id="post-title"
              value={title}
              maxLength={POST_TITLE_MAX_LENGTH}
              onChange={(event) => {
                setTitle(event.target.value);
                clearFieldError("title");
              }}
              placeholder="Community dinner"
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? "post-title-error" : undefined}
              disabled={pending}
            />
            {fieldErrors.title ? <p id="post-title-error" className="text-xs text-destructive">{fieldErrors.title}</p> : null}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="post-caption">WhatsApp caption</Label>
              <span className="text-xs text-muted-foreground">{caption.length}/{POST_CAPTION_MAX_LENGTH}</span>
            </div>
            <Textarea
              id="post-caption"
              value={caption}
              maxLength={POST_CAPTION_MAX_LENGTH}
              onChange={(event) => {
                setCaption(event.target.value);
                clearFieldError("caption");
              }}
              placeholder="Share the event details, time, and location."
              aria-invalid={Boolean(fieldErrors.caption)}
              aria-describedby={fieldErrors.caption ? "post-caption-error" : "post-caption-help"}
              disabled={pending}
            />
            <p id="post-caption-help" className="text-xs text-muted-foreground">WhatsApp formatting characters are preserved.</p>
            {fieldErrors.caption ? <p id="post-caption-error" className="text-xs text-destructive">{fieldErrors.caption}</p> : null}
          </div>
        </div>
      </section>

      <section className="rounded-md border bg-card p-4" aria-labelledby="image-heading">
        <h2 id="image-heading" className="text-base font-semibold">Image</h2>
        <p className="mt-1 text-sm text-muted-foreground">One private JPEG, up to 6 MB.</p>
        <div className="mt-5 space-y-3">
          <input
            ref={fileInputRef}
            id="post-image"
            type="file"
            accept="image/jpeg,.jpg,.jpeg"
            hidden
            onChange={(event) => chooseFile(event.target.files?.[0])}
            disabled={pending}
          />
          {previewUrl && file ? (
            <div className="overflow-hidden rounded-md border bg-muted">
              <div className="relative aspect-video w-full">
                <Image src={previewUrl} alt="Selected post JPEG preview" fill unoptimized className="object-contain" />
              </div>
              <div className="flex flex-col gap-3 border-t bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" size="small" onClick={() => fileInputRef.current?.click()} disabled={pending}>Replace</Button>
                  <Button type="button" variant="ghost" size="small" onClick={() => chooseFile(undefined)} disabled={pending}>Remove</Button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="flex min-h-32 w-full flex-col items-center justify-center rounded-md border border-dashed bg-background p-6 text-center transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => fileInputRef.current?.click()}
              disabled={pending}
              aria-describedby="post-image-help"
            >
              <span className="text-sm font-medium text-foreground">Choose JPEG</span>
              <span id="post-image-help" className="mt-1 text-xs text-muted-foreground">JPG or JPEG, maximum 6 MB</span>
            </button>
          )}
          {fieldErrors.image ? <p className="text-xs text-destructive" role="alert">{fieldErrors.image}</p> : null}
        </div>
      </section>

      <WhatsAppSenderPicker value={senderId} options={senders} disabled={pending} error={fieldErrors.sender}
        onChange={value=>{setSenderId(value);setSelectedIds([]);clearFieldError("sender");clearFieldError("channels");}}/>
      <fieldset className="rounded-md border bg-card p-4" aria-describedby="channels-help">
        <legend className="px-1 text-base font-semibold">Publishing groups</legend>
        <p id="channels-help" className="mt-1 text-sm text-muted-foreground">Choose one or more approved WhatsApp groups.</p>
        <div className="mt-4 divide-y rounded-md border">
          {channels.filter(channel=>channel.senderId===senderId).map((channel) => {
            const checked = selectedIds.includes(channel.id);
            return (
              <label key={channel.id} className="flex min-h-14 cursor-pointer items-center gap-3 p-3 hover:bg-muted">
                <Checkbox
                  checked={checked}
                  onCheckedChange={(value) => toggleChannel(channel.id, value === true)}
                  disabled={pending}
                  aria-label={`Publish to ${channel.name}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{channel.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {typeof channel.participantCount === "number"
                      ? `${channel.participantCount} ${channel.participantCount === 1 ? "participant" : "participants"}`
                      : "Participant count unavailable"}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{selectedIds.length} selected</p>
        {fieldErrors.channels ? <p className="mt-1 text-xs text-destructive" role="alert">{fieldErrors.channels}</p> : null}
      </fieldset>

      <section className="rounded-md border bg-card p-4" aria-labelledby="schedule-heading">
        <h2 id="schedule-heading" className="text-base font-semibold">Schedule</h2>
        <p className="mt-1 text-sm text-muted-foreground">Time zone: {timezone}</p>
        <div className="mt-5 max-w-sm space-y-1.5">
          <Label htmlFor="post-schedule">Date and time</Label>
          <Input
            id="post-schedule"
            type="datetime-local"
            value={scheduledLocal}
            onChange={(event) => {
              setScheduledLocal(event.target.value);
              clearFieldError("schedule");
            }}
            aria-invalid={Boolean(fieldErrors.schedule)}
            aria-describedby={fieldErrors.schedule ? "post-schedule-error" : "post-schedule-help"}
            disabled={pending}
          />
          <p id="post-schedule-help" className="text-xs text-muted-foreground">Choose a future local time. Daylight-saving gaps or repeated times are rejected.</p>
          {fieldErrors.schedule ? <p id="post-schedule-error" className="text-xs text-destructive">{fieldErrors.schedule}</p> : null}
        </div>
      </section>

      {clashCheck.error&&<Alert tone="error">{clashCheck.error}</Alert>}
      <ScheduleClashWarning clashes={clashCheck.clashes} timezone={timezone} acknowledged={clashCheck.acknowledged} onAcknowledge={clashCheck.setAcknowledged} disabled={pending}/>

      <section className="rounded-md border bg-card p-4" aria-labelledby="review-heading">
        <h2 id="review-heading" className="text-base font-semibold">Review</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Image</dt>
            <dd className="mt-1 font-medium text-foreground">{file ? file.name : "Not selected"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Destinations</dt>
            <dd className="mt-1 font-medium text-foreground">{selectedIds.length} {selectedIds.length === 1 ? "group" : "groups"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Schedule</dt>
            <dd className="mt-1 font-medium text-foreground">{scheduledLocal || "Not selected"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Time zone</dt>
            <dd className="mt-1 font-medium text-foreground">{timezone}</dd>
          </div>
        </dl>
      </section>

      <div className="flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row sm:items-center sm:justify-end">
        <Link href="/dashboard" className={buttonVariants({ variant: "secondary", className: "min-h-11 sm:min-h-9" })}>
          Cancel
        </Link>
        <Button type="submit" size="mobile" disabled={pending}>
          {clashCheck.checking ? "Checking for clashes…" : stage === "preparing"
            ? "Preparing…"
            : stage === "uploading"
              ? "Uploading…"
              : stage === "finalizing"
                ? "Scheduling…"
                : "Schedule post"}
        </Button>
      </div>
    </form>
  );
}
