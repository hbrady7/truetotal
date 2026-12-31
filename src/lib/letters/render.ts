/**
 * Fills a letter or script with the case's values and what the person typed.
 * Anything still missing shows as its label in brackets, like "[Your full name]".
 */
import { FIELDS, isFieldKey, type FieldKey } from "./fields";
import type { TemplateDoc } from "./library";
import { renderTemplate, templateVariables, type TemplateVars } from "./template";

export function placeholderFor(name: string): string {
  return `[${isFieldKey(name) ? FIELDS[name].label.replace(/ \(optional\)$/, "") : name}]`;
}

export function renderDoc(doc: TemplateDoc, values: TemplateVars): { text: string; missing: string[] } {
  return renderTemplate(doc.body, values, { placeholder: placeholderFor });
}

/** The fields a template asks for, in order, so the form shows only what that letter needs. */
export function fieldsFor(doc: TemplateDoc): FieldKey[] {
  return templateVariables(doc.body).filter(isFieldKey);
}
