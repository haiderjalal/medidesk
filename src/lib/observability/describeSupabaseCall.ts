const FIXED_NAME = /^(?:v\d|[a-z]+(?:[_-][a-z]+)*)$/;

/** Says which part of Supabase a request is for, without its filters, IDs or file names. */
export function describeSupabaseCall(url: string): string {
  const [service = "", , ...rest] = new URL(url).pathname.split("/").filter(Boolean);
  return [service, ...rest.map((segment) => (FIXED_NAME.test(segment) ? segment : ":id"))].join("/");
}
