import type {
  ActiveProfileItem,
  Category,
  ChangeAction,
  ExtractedFact,
} from "../types/student.types.js";

export type ProfileChangeDraft = {
  action: ChangeAction;
  category: Category;
  oldValue: string | null;
  newValue: string | null;
};

export type ProfileMutationDraft =
  | {
      kind: "insert";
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

export type ProfileDiffResult = {
  changes: ProfileChangeDraft[];
  mutations: ProfileMutationDraft[];
  isDuplicate: boolean;
};

type InsertMutation = Extract<ProfileMutationDraft, { kind: "insert" }>;
type UpdateMutation = Extract<ProfileMutationDraft, { kind: "update" }>;

type WorkingItem = {
  id: string | null;
  category: Category;
  normalizedKey: string;
  displayValue: string;
  pendingInsert?: InsertMutation;
  pendingUpdate?: UpdateMutation;
  pendingChange?: ProfileChangeDraft;
  originalNormalizedKey?: string;
  originalDisplayValue?: string;
};

export function normalizeKey(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeNoteText(note: string): string {
  return note.trim().replace(/\s+/g, " ").toLowerCase();
}

function cleanDisplayValue(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function removeItem<T>(items: T[], target: T): void {
  const index = items.indexOf(target);
  if (index >= 0) {
    items.splice(index, 1);
  }
}

function appendInsert(
  working: WorkingItem[],
  changes: ProfileChangeDraft[],
  mutations: ProfileMutationDraft[],
  category: Category,
  normalizedKey: string,
  displayValue: string,
): void {
  const insert: InsertMutation = { kind: "insert", category, normalizedKey, displayValue };
  const change: ProfileChangeDraft = {
    action: "added",
    category,
    oldValue: null,
    newValue: displayValue,
  };
  mutations.push(insert);
  changes.push(change);
  working.push({
    id: null,
    category,
    normalizedKey,
    displayValue,
    pendingInsert: insert,
    pendingChange: change,
  });
}

export function computeProfileDiff(
  activeItems: ActiveProfileItem[],
  facts: ExtractedFact[],
): ProfileDiffResult {
  const working: WorkingItem[] = activeItems.map((item) => ({
    id: item.id,
    category: item.category,
    normalizedKey: item.normalizedKey,
    displayValue: item.displayValue,
  }));
  const changes: ProfileChangeDraft[] = [];
  const mutations: ProfileMutationDraft[] = [];
  let matchedExisting = false;

  for (const fact of facts) {
    const displayValue = cleanDisplayValue(fact.value);
    const normalizedKey = normalizeKey(fact.value);
    if (displayValue.length === 0 || normalizedKey.length === 0) {
      continue;
    }

    const existing = working.find(
      (item) => item.category === fact.category && item.normalizedKey === normalizedKey,
    );

    if (fact.action === "add") {
      if (fact.category === "goals") {
        const activeGoal = working.find((item) => item.category === "goals");
        if (!activeGoal) {
          appendInsert(working, changes, mutations, "goals", normalizedKey, displayValue);
          continue;
        }

        if (activeGoal.normalizedKey === normalizedKey) {
          matchedExisting = true;
          continue;
        }

        const oldValue = activeGoal.displayValue;
        if (activeGoal.id === null && activeGoal.pendingInsert) {
          activeGoal.pendingInsert.normalizedKey = normalizedKey;
          activeGoal.pendingInsert.displayValue = displayValue;
          if (activeGoal.pendingChange) activeGoal.pendingChange.newValue = displayValue;
          activeGoal.normalizedKey = normalizedKey;
          activeGoal.displayValue = displayValue;
          continue;
        }

        if (activeGoal.id !== null) {
          if (activeGoal.pendingUpdate) {
            const originalKey = activeGoal.originalNormalizedKey;
            if (originalKey !== undefined && normalizedKey === originalKey) {
              removeItem(mutations, activeGoal.pendingUpdate);
              if (activeGoal.pendingChange) removeItem(changes, activeGoal.pendingChange);
              activeGoal.normalizedKey = originalKey;
              if (activeGoal.originalDisplayValue !== undefined) {
                activeGoal.displayValue = activeGoal.originalDisplayValue;
              }
              activeGoal.pendingUpdate = undefined;
              activeGoal.pendingChange = undefined;
              matchedExisting = true;
              continue;
            }
            activeGoal.pendingUpdate.normalizedKey = normalizedKey;
            activeGoal.pendingUpdate.displayValue = displayValue;
            if (activeGoal.pendingChange) activeGoal.pendingChange.newValue = displayValue;
            activeGoal.normalizedKey = normalizedKey;
            activeGoal.displayValue = displayValue;
            continue;
          }

          const update: UpdateMutation = {
            kind: "update",
            itemId: activeGoal.id,
            category: "goals",
            normalizedKey,
            displayValue,
          };
          const change: ProfileChangeDraft = {
            action: "updated",
            category: "goals",
            oldValue,
            newValue: displayValue,
          };
          mutations.push(update);
          changes.push(change);
          activeGoal.originalNormalizedKey = activeGoal.normalizedKey;
          activeGoal.originalDisplayValue = activeGoal.displayValue;
          activeGoal.pendingUpdate = update;
          activeGoal.pendingChange = change;
          activeGoal.normalizedKey = normalizedKey;
          activeGoal.displayValue = displayValue;
          continue;
        }
        continue;
      }

      if (existing) {
        matchedExisting = true;
        continue;
      }

      appendInsert(
        working,
        changes,
        mutations,
        fact.category,
        normalizedKey,
        displayValue,
      );
      continue;
    }

    if (!existing) {
      continue;
    }

    if (existing.id === null && existing.pendingInsert) {
      removeItem(mutations, existing.pendingInsert);
      if (existing.pendingChange) removeItem(changes, existing.pendingChange);
      removeItem(working, existing);
      continue;
    }

    let oldValue = existing.displayValue;
    if (existing.id !== null) {
      if (existing.pendingUpdate) {
        removeItem(mutations, existing.pendingUpdate);
        if (existing.pendingChange) removeItem(changes, existing.pendingChange);
        oldValue = existing.originalDisplayValue ?? existing.displayValue;
      }
      mutations.push({ kind: "delete", itemId: existing.id });
    }
    removeItem(working, existing);
    changes.push({ action: "removed", category: fact.category, oldValue, newValue: null });
  }

  return {
    changes,
    mutations,
    isDuplicate: changes.length === 0 && matchedExisting,
  };
}
