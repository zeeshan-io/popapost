import type { MembershipRole, PublicationErrors } from "@popapost/core";

export interface PublishingChannelOption {
  id: string;
  senderId: string;
  name: string;
  participantCount: number | null;
}

export interface PostFormInput {
  senderId: string;
  submissionKey: string;
  title: string;
  caption: string;
  channelIds: string[];
  scheduledLocal: string;
  media: {
    mimeType: string;
    size: number;
  };
}

export type PreparePostResult =
  | {
      success: true;
      postId: string;
      imagePath: string;
      uploadRequired: false;
    }
  | {
      success: true;
      postId: string;
      imagePath: string;
      uploadRequired: true;
      uploadToken: string;
    }
  | {
      success: false;
      error: string;
      fieldErrors?: PublicationErrors;
    };

export type FinalizePostResult =
  | { success: true; postId: string }
  | {
      success: false;
      error: string;
      fieldErrors?: PublicationErrors;
    };

export interface PostEditFormInput {
  senderId: string;
  editKey: string;
  expectedUpdatedAt: string;
  title: string;
  caption: string;
  channelIds: string[];
  scheduledLocal: string;
  media: {
    mimeType: string;
    size: number;
  };
}

export type PreparePostEditMediaResult =
  | {
      success: true;
      imagePath: string;
      uploadRequired: false;
    }
  | {
      success: true;
      imagePath: string;
      uploadRequired: true;
      uploadToken: string;
    }
  | {
      success: false;
      error: string;
      fieldErrors?: PublicationErrors;
    };

export type UpdateScheduledPostResult =
  | { success: true; postId: string; updatedAt: string }
  | {
      success: false;
      error: string;
      fieldErrors?: PublicationErrors;
    };

export interface CurrentPostContext {
  userId: string;
  orgId: string;
  timezone: string;
  role: MembershipRole;
}
