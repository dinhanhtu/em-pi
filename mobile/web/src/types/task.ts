export interface Task {
  task_id: string;
  feature_slug: string;
  description: string;
  status: string;
  phase: string | null;
  project?: string; // set when every project is listed together
}

export interface TaskDetail {
  task_id: string;
  feature_slug: string;
  phase: string | null;
  file_path: string | null;
  status: string;
  notes: string | null;
  time_spent_mins: number | null;
  human_time_mins: number | null;
  total_tokens: number | null;
  tokens_estimated: boolean;
  implementer: string | null;
  lane: string | null;
  updated_at: string | null;
}
