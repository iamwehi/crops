/** Authored dialogue, bundled as raw text (Vite and Vitest). Tools read the same files from disk. */
const files = import.meta.glob('./dialogue/*.dlg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const DIALOGUE: Record<string, string> = Object.fromEntries(Object.entries(files).map(([path, text]) => [path.replace('./dialogue/', ''), text]));
