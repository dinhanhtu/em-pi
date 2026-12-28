/** The JSON POST the dashboard sends (api.ts `post`), named here so logic modules and their tests take it as an argument and never import the DOM-bound api layer. */
export type Post = <T>(url: string, data?: unknown) => Promise<T>;
