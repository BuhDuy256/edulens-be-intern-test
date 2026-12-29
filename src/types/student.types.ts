import type { ErrorCode, ErrorDetail } from "../errors/app.error.js";

export type { ErrorCode, ErrorDetail } from "../errors/app.error.js";

export type Category = "skills" | "interests" | "experiences" | "goals";

export type ChangeAction = "added" | "updated" | "removed";

export type ExtractedFact = {
  action: "add" | "remove";
  category: Category;
  value: string;
};

export type ExtractionResult = {
  facts: ExtractedFact[];
};

export type ProfileItem = {
  value: string;
  sourceNoteId: string;
  updatedAt: string;
};

export type StudentProfile = {
  skills: ProfileItem[];
  interests: ProfileItem[];
  experiences: ProfileItem[];
  goals: ProfileItem[];
};

export type ChangeSummary = {
  id: string;
  action: ChangeAction;
  category: Category;
  oldValue: string | null;
  newValue: string | null;
};

export type ChangeLogEntry = ChangeSummary & {
  sourceNoteId: string;
  sourceNoteText: string;
  createdAt: string;
};

export type UpdateCreatedResponse = {
  noteId: string;
  duplicate: false;
  changes: ChangeSummary[];
};

export type UpdateNoOpResponse = {
  noteId: null;
  duplicate: boolean;
  changes: [];
};

export type StudentProfileResponse = {
  studentId: string;
  profile: StudentProfile;
  recentChanges: ChangeLogEntry[];
};

export type ErrorResponse = {
  error: {
    code: ErrorCode;
    message: string;
    details?: ErrorDetail[];
  };
};

export type UpdateResponse = UpdateCreatedResponse | UpdateNoOpResponse;

export type ActiveProfileItem = {
  id: string;
  category: Category;
  normalizedKey: string;
  displayValue: string;
  sourceNoteId: string;
  updatedAt: string;
};

export type ProfileMutation =
  | {
      kind: "insert";
      itemId: string;
      category: Category;
      normalizedKey: string;
      displayValue: string;
    }
  | {
      kind: "update";
      itemId: string;
      category: Category;
      normalizedKey: string;
      displayValue: string;
    }
  | {
      kind: "delete";
      itemId: string;
    };

export type CommitProfileUpdateInput = {
  studentId: string;
  noteId: string;
  rawNote: string;
  normalizedNote: string;
  timestamp: string;
  mutations: ProfileMutation[];
  changes: ChangeSummary[];
};
