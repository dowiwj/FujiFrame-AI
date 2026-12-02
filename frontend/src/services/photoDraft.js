import { JOURNAL_FIELDS } from "./journal.js";
import { RECIPE_FIELDS } from "./filmRecipe.js";

export function draftFields(kind) {
  if (kind === "journal") return JOURNAL_FIELDS;
  if (kind === "recipe") return RECIPE_FIELDS;
  throw new Error("Loại bản nháp không hợp lệ.");
}

// Drafts preserve unfinished text, including whitespace and explicitly cleared fields.
export function draftValues(kind, values) {
  const fields = draftFields(kind);
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    throw new Error("Bản nháp phải là một bộ thông tin.");
  }
  const result = {};
  for (const { key, label, maxLength = 80 } of fields) {
    const value = values[key] ?? "";
    if (typeof value !== "string") throw new Error(`${label} phải là văn bản.`);
    if (value.length > maxLength) throw new Error(`${label} tối đa ${maxLength} ký tự.`);
    result[key] = value;
  }
  return result;
}
