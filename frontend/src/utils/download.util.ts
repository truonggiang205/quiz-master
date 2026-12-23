/**
 * Saves a blob to the user's device under the given name. The object URL is
 * released only after the browser has had time to read it: revoking it right
 * after the click can lose the file name, or the download itself.
 */
export function downloadBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(url), 10_000);
}
