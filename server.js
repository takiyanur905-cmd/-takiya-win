// SAFE CONFIG CHECK
if (pathname === "/config-check" && req.method === "GET") {
  return send(res, 200, {
    hasSupabaseUrl: Boolean(SUPABASE_URL),
    hasAnonKey: Boolean(SUPABASE_ANON_KEY)
  });
}