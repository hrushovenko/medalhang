// A text field's value, "" if the field is missing. FormData values can also be files, and
// String(file) would silently send "[object File]".
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
