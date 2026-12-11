export type Role = "lead" | "editor";
export type TaskStatus = "open" | "assigned" | "review" | "done";
export type TaskCategory = "design" | "ue" | "cpp";
export type EventCategory = "milestone" | "playtest" | "meeting" | "release" | "other";

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  discord_id: string | null;
  email: string | null;
  role: Role;
  status: "onboarding" | "pending" | "approved" | "rejected";
  full_name: string | null;
  skills: string[];
  bio: string;
  portfolio_url: string | null;
  onboarded_at: string | null;
  reject_reason: string | null;
  notify: Record<string, boolean>;
  ics_token: string;
  discord_tasks_channel_id?: string | null;
}

export interface Task {
  id: string;
  number: number;
  title: string;
  brief_html: string;
  category: TaskCategory;
  points: number;
  deadline: string | null;
  status: TaskStatus;
  assignee: string | null;
  period_id: string | null;
  figma_url: string | null;
  drive_folder_id: string | null;
  discord_channel_id: string | null;
  discord_message_id: string | null;
  discord_thread_id?: string | null;
  discord_thread_parent?: string | null;
  discord_last_msg?: string | null;
  created_by: string | null;
  created_at: string;
  claimed_at: string | null;
  submitted_at: string | null;
  done_at: string | null;
}

export interface Attachment {
  id: string;
  task_id: string;
  kind: "drive" | "link";
  name: string;
  mime: string | null;
  size_bytes: number | null;
  drive_file_id: string | null;
  url: string | null;
  preview_url: string | null;
  created_at: string;
}

export interface Period { id: string; name: string; created_at: string }
export interface Bonus { id: string; editor_id: string; period_id: string; points: number; reason: string; created_at: string }
export interface CalendarEvent { id: string; title: string; date: string; time: string | null; category: EventCategory; note: string }

export const CATEGORY: Record<TaskCategory, { label: string }> = {
  design: { label: "Design" },
  ue: { label: "Unreal Engine" },
  cpp: { label: "C++ kód" },
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  open: "Szabad",
  assigned: "Folyamatban",
  review: "Ellenőrzésre vár",
  done: "Kész",
};

export const EVENT_CATEGORY: Record<EventCategory, { label: string; color: string }> = {
  milestone: { label: "Milestone", color: "#6815ec" },
  playtest: { label: "Playtest", color: "#b0f700" },
  meeting: { label: "Meeting", color: "#ffffff" },
  release: { label: "Leadás / Release", color: "#ff4d4f" },
  other: { label: "Egyéb", color: "#9aa0a6" },
};

export interface TaskActivity {
  id: number;
  task_id: string;
  kind: "comment" | "event";
  source: "portal" | "discord" | "system";
  event: "created" | "claimed" | "assigned" | "submitted" | "rework" | "approved" | "released" | "attachment" | null;
  author_id: string | null;
  author_name: string | null;
  author_avatar: string | null;
  body: string;
  meta: { assignee?: string; from?: string; points?: number; url?: string; kind?: string; attachments?: { url: string; name: string }[] };
  discord_message_id: string | null;
  created_at: string;
}
